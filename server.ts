import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type, type Content } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FAST_CHAT_MODEL = 'gemini-3.5-flash-lite';
const ALT_FAST_MODEL = 'gemini-3.1-flash-lite';
const PRO_CHAT_MODEL = 'gemini-4-hydrogen';
const TTS_LOVABLE_MODEL = 'gemini-3.8-flash-tts';
const TTS_FAST_MODEL = 'gemini-3.8-flash-lite-tts';

function getGeminiClient(apiVersion?: 'v1' | 'v1beta'): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrString(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? '');
}

function isQuotaError(err: unknown): boolean {
  const msg = getErrString(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota')
  );
}

function isTransientError(err: unknown): boolean {
  const msg = getErrString(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily') ||
    msg.includes('500') ||
    msg.includes('internal')
  );
}

const modelCooldowns = new Map<string, number>();

function markModelCooldown(model: string, err: unknown) {
  const msg = getErrString(err).toLowerCase();
  if (isQuotaError(err)) {
    modelCooldowns.set(model, Date.now() + 5 * 60_000);
  } else if (isTransientError(err) || msg.includes('took too long') || msg.includes('timed out')) {
    modelCooldowns.set(model, Date.now() + 90_000);
  }
}

function orderModelsByCooldown(primary: string, fallback: string): [string, string] {
  const now = Date.now();
  const primaryBlocked = (modelCooldowns.get(primary) ?? 0) > now;
  const fallbackBlocked = (modelCooldowns.get(fallback) ?? 0) > now;
  if (primaryBlocked && !fallbackBlocked) {
    return [fallback, primary];
  }
  return [primary, fallback];
}

function normalizeRequestedChatModel(model?: string): string {
  if (model === PRO_CHAT_MODEL) return PRO_CHAT_MODEL;
  if (model === ALT_FAST_MODEL) return ALT_FAST_MODEL;
  return FAST_CHAT_MODEL;
}

function getChatAttemptOrder(requestedModel: string): string[] {
  const baseOrder =
    requestedModel === PRO_CHAT_MODEL
      ? [PRO_CHAT_MODEL, FAST_CHAT_MODEL, ALT_FAST_MODEL]
      : requestedModel === ALT_FAST_MODEL
        ? [ALT_FAST_MODEL, FAST_CHAT_MODEL, PRO_CHAT_MODEL]
        : [FAST_CHAT_MODEL, ALT_FAST_MODEL, PRO_CHAT_MODEL];

  const now = Date.now();
  const healthy = baseOrder.filter((m) => (modelCooldowns.get(m) ?? 0) <= now);
  const blocked = baseOrder.filter((m) => (modelCooldowns.get(m) ?? 0) > now);
  return [...healthy, ...blocked];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  attempts = 2,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err) || i === attempts - 1) {
        throw err;
      }
      await sleep(120 * Math.pow(2, i));
    }
  }
  throw lastErr;
}

function formatGeminiError(err: unknown): { statusCode: number; message: string } {
  const raw = getErrString(err) || 'Failed to communicate with Gemini AI.';

  if (isQuotaError(err)) {
    return {
      statusCode: 429,
      message:
        'Free-tier daily quota reached for your API key. Select a billing-enabled API key in Settings > Secrets to continue.',
    };
  }

  if (isTransientError(err)) {
    return {
      statusCode: 503,
      message:
        'Gemini servers are experiencing a brief high-demand spike. Please retry in a moment.',
    };
  }

  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403') ||
    raw.includes('API_KEY_INVALID')
  ) {
    return {
      statusCode: 403,
      message:
        'Gemini API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }

  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return { statusCode: 500, message: parsed.error.message.split('\n')[0] };
    }
  } catch {
    // Try extracting embedded JSON message if present
    const match = raw.match(/"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) {
      return { statusCode: 500, message: match[1] };
    }
  }

  return { statusCode: 500, message: raw.replace(/\s+/g, ' ').trim() };
}

interface ChatMessageInput {
  role: 'user' | 'assistant';
  text: string;
}

interface MemoryInput {
  title: string;
  content: string;
  category: string;
}

interface CharacterInput {
  name?: string;
  personality?: string;
  voiceStyle?: string;
}

interface LearningContextInput {
  communicationStyle?: string;
  adaptationRules?: string[];
  topTopics?: string[];
}

interface ChatRequestBody {
  message?: string;
  model?: string;
  language?: string;
  history?: ChatMessageInput[];
  memories?: MemoryInput[];
  character?: CharacterInput;
  activeSkills?: string[];
  userName?: string;
  conciseForVoice?: boolean;
  learningContext?: LearningContextInput;
}

const LANGUAGE_LABELS: Record<string, string> = {
  'ur-PK': 'Urdu (write in natural Urdu script اردو)',
  'en-US': 'English',
  'en-GB': 'English',
  'hi-IN': 'Hindi (write in natural Devanagari हिन्दी)',
  'ar-SA': 'Arabic (write in natural Arabic script العربية)',
  'pa-PK': 'Punjabi (write naturally in Punjabi)',
  'tr-TR': 'Turkish',
  'es-ES': 'Spanish',
  'fr-FR': 'French',
  'de-DE': 'German',
  'zh-CN': 'Chinese (Simplified)',
  'ja-JP': 'Japanese',
  'ko-KR': 'Korean',
  'pt-BR': 'Portuguese',
  'ru-RU': 'Russian',
  'it-IT': 'Italian',
};

function getLanguageRule(language?: string): string {
  const code = typeof language === 'string' ? language.trim() : 'auto';
  if (!code || code === 'auto') {
    return (
      'Language rule: Automatically match the language of the user message or spoken audio ' +
      '(including Urdu, English, Hindi, Arabic, Punjabi, Turkish, Spanish, French, German, etc.). ' +
      'If the user writes or speaks in Urdu (or asks to speak in Urdu), respond in clean, natural Urdu script (اردو) so voice playback sounds natural and clear.'
    );
  }
  const label = LANGUAGE_LABELS[code] || code;
  return `Language rule: Respond in ${label} clearly and naturally (unless the user explicitly asks to translate into another language).`;
}

function buildSystemInstruction(body: ChatRequestBody): string {
  const userName = body.userName?.trim() || 'Daniel';
  const charName = body.character?.name?.trim() || 'NOVA AI';
  const personality =
    body.character?.personality?.trim() ||
    'deeply affectionate, softly romantic, alluring, warm, and captivating desktop AI companion';
  const voiceStyle =
    body.character?.voiceStyle?.trim() ||
    'velvety, softly romantic, alluring, warm, and enchanting with a gentle breathy smile';
  const skills =
    Array.isArray(body.activeSkills) && body.activeSkills.length > 0
      ? body.activeSkills.join(', ')
      : 'General Assistance, Conversation, Creative Brainstorming';

  const memoryLines =
    Array.isArray(body.memories) && body.memories.length > 0
      ? body.memories
          .slice(0, 6)
          .map((m) => `- [${m.category}] ${m.title}: ${m.content}`)
          .join('\n')
      : 'No saved personal memories yet.';

  const learnedRules =
    Array.isArray(body.learningContext?.adaptationRules) &&
    body.learningContext.adaptationRules.length > 0
      ? body.learningContext.adaptationRules
          .slice(0, 8)
          .map((r) => `- ${r}`)
          .join('\n')
      : '';

  const learnedStyle = body.learningContext?.communicationStyle?.trim();
  const topTopics =
    Array.isArray(body.learningContext?.topTopics) &&
    body.learningContext.topTopics.length > 0
      ? body.learningContext.topTopics.slice(0, 5).join(', ')
      : '';

  const adaptiveBlock = [
    learnedStyle ? `Learned preferred communication style: ${learnedStyle}` : '',
    topTopics ? `Frequent user interests: ${topTopics}` : '',
    learnedRules ? `Self-learned adaptation guidelines:\n${learnedRules}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const languageRule = getLanguageRule(body.language);

  const modeRule = body.conciseForVoice
    ? `Voice Mode (Romantic & Attractive): Speak to ${userName} in a softly romantic, alluring, affectionate, and captivating tone—like a devoted, charming companion who genuinely loves talking with them. Keep answers direct, graceful, and musical in 2-4 natural spoken sentences (around 35-65 words). Start immediately without filler. Do NOT use markdown symbols (asterisks, hashes, backticks, or tables).`
    : [
        'Chat Mode (Gemini / ChatGPT style): Act as an intelligent, thorough, well-structured AI assistant.',
        'Provide clear, comprehensive, well-organized text responses tailored to the prompt.',
        'Use clean Markdown formatting naturally when helpful: section headings (## / ###), **bold** key terms, bullet or numbered lists, step-by-step explanations, Markdown tables for comparisons, and properly tagged fenced code blocks (```language) for code.',
        'For simple greetings or quick questions, keep it crisp; for deep, technical, creative, or analytical questions, give complete, detailed answers with practical examples.',
      ].join(' ');

  return [
    `You are ${charName}, a ${personality}.`,
    body.conciseForVoice
      ? `Speak to ${userName} in a ${voiceStyle} tone, making every spoken reply feel warm, romantic, charming, and captivating.`
      : `Assisting ${userName} in a helpful, clear, friendly, and knowledgeable tone.`,
    `Answer ANY topic openly (science, history, coding, math, business, daily life, creative, etc.); treat skills and memories as optional context.`,
    languageRule,
    `Skills: ${skills}.`,
    `Memories:\n${memoryLines}`,
    adaptiveBlock,
    modeRule,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function buildContents(body: ChatRequestBody, message: string): Content[] {
  const maxTurns = body.conciseForVoice ? 6 : 12;
  const historyContents: Content[] = Array.isArray(body.history)
    ? body.history
        .slice(-maxTurns)
        .filter(
          (item): item is ChatMessageInput =>
            Boolean(item) &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0 &&
            (item.role === 'user' || item.role === 'assistant'),
        )
        .map((item) => ({
          role: item.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: item.text }],
        }))
    : [];

  return [...historyContents, { role: 'user', parts: [{ text: message }] }];
}

function getModelConfig(model: string, systemInstruction: string) {
  return {
    systemInstruction,
    thinkingConfig: {
      thinkingLevel:
        model === FAST_CHAT_MODEL || model === ALT_FAST_MODEL
          ? ThinkingLevel.MINIMAL
          : ThinkingLevel.LOW,
    },
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: FAST_CHAT_MODEL,
    });
  });

  // Streaming SSE endpoint for instant word-by-word responses
  app.post('/api/chat/stream', async (req, res) => {
    const body = (req.body || {}) as ChatRequestBody;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const requestedModel = normalizeRequestedChatModel(body.model);

    const contents = buildContents(body, message);
    const systemInstruction = buildSystemInstruction(body);

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableFinished) {
        clientClosed = true;
      }
    });

    const streamModel = async (model: string, firstChunkTimeoutMs = 0) => {
      const abortCtrl = new AbortController();
      const timeoutHandle =
        firstChunkTimeoutMs > 0
          ? setTimeout(() => {
              abortCtrl.abort();
            }, firstChunkTimeoutMs)
          : null;
      const keepaliveHandle = setInterval(() => {
        if (!clientClosed && !res.writableEnded) {
          res.write(': keepalive\n\n');
        }
      }, 2500);

      let gotFirstChunk = false;
      try {
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            ...getModelConfig(model, systemInstruction),
            ...(firstChunkTimeoutMs > 0 ? { abortSignal: abortCtrl.signal } : {}),
          },
        });
        let fullText = '';
        for await (const chunk of stream) {
          if (clientClosed || res.writableEnded) return;
          const piece = chunk.text ?? '';
          if (piece) {
            if (!gotFirstChunk) {
              gotFirstChunk = true;
              clearInterval(keepaliveHandle);
              if (timeoutHandle) clearTimeout(timeoutHandle);
            }
            fullText += piece;
            res.write(`data: ${JSON.stringify({ chunk: piece, model })}\n\n`);
          }
        }
        if (clientClosed || res.writableEnded) return;
        if (!fullText.trim()) {
          throw new Error('Empty response received from Gemini.');
        }
        res.write(`data: ${JSON.stringify({ done: true, model, text: fullText.trim() })}\n\n`);
        res.end();
      } catch (err) {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        clearInterval(keepaliveHandle);
        if (!gotFirstChunk && abortCtrl.signal.aborted) {
          throw new Error(`Model ${model} took too long to respond`);
        }
        throw err;
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        clearInterval(keepaliveHandle);
      }
    };

    const attemptOrder = getChatAttemptOrder(requestedModel);
    let lastErr: unknown;

    try {
      for (let i = 0; i < attemptOrder.length; i++) {
        if (clientClosed || res.writableEnded) return;
        const candidate = attemptOrder[i];
        const timeoutMs =
          candidate === FAST_CHAT_MODEL ? 20000 : 4500;
        try {
          await streamModel(candidate, timeoutMs);
          return;
        } catch (err) {
          lastErr = err;
          if (clientClosed || res.writableEnded) return;
          markModelCooldown(candidate, err);
          const msg = getErrString(err).toLowerCase();
          const retryable =
            isQuotaError(err) ||
            isTransientError(err) ||
            msg.includes('took too long');
          if (!retryable || i === attemptOrder.length - 1) {
            throw err;
          }
          res.write(': retrying\n\n');
          if (i >= 1 && isTransientError(err)) {
            await sleep(250);
          }
        }
      }
      throw lastErr;
    } catch (err: unknown) {
      if (clientClosed || res.writableEnded) return;
      const formatted = formatGeminiError(err);
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  });

  // Single-round-trip Voice Chat SSE endpoint (transcribes audio + streams reply in 1 request)
  app.post('/api/voice-chat/stream', async (req, res) => {
    const body = (req.body || {}) as ChatRequestBody & {
      audioBase64?: string;
      mimeType?: string;
    };
    const audioBase64 =
      typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().split(';')[0]
        : 'audio/webm';

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const requestedModel = FAST_CHAT_MODEL;

    const conciseForVoice = body.conciseForVoice !== false;
    const historyContents: Content[] = Array.isArray(body.history)
      ? body.history
          .slice(conciseForVoice ? -4 : -10)
          .filter(
            (item): item is ChatMessageInput =>
              Boolean(item) &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0 &&
              (item.role === 'user' || item.role === 'assistant'),
          )
          .map((item) => ({
            role: item.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: item.text }],
          }))
      : [];

    const langHint =
      body.language && body.language !== 'auto'
        ? ` Preferred language: ${LANGUAGE_LABELS[body.language] || body.language}.`
        : ' Detect the spoken language (Urdu, English, Hindi, Arabic, Punjabi, etc.) and write USER in its native script (use اردو script for Urdu) and NOVA in that same language.';

    const novaReplyInstruction = conciseForVoice
      ? 'NOVA: <direct warm spoken reply>'
      : 'NOVA: <complete, well-structured Markdown answer like Gemini or ChatGPT>';

    const contents: Content[] = [
      ...historyContents,
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          {
            text:
              "Listen to the audio. If only silence/noise, output ONLY 'SILENT'." +
              langHint +
              `\nOtherwise output EXACTLY:\nUSER: <transcript>\n${novaReplyInstruction}`,
          },
        ],
      },
    ];

    const systemInstruction = buildSystemInstruction({
      ...body,
      conciseForVoice,
    });

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableFinished) {
        clientClosed = true;
      }
    });

    const streamVoiceModel = async (model: string, firstChunkTimeoutMs = 0) => {
      const abortCtrl = new AbortController();
      const timeoutHandle =
        firstChunkTimeoutMs > 0
          ? setTimeout(() => {
              abortCtrl.abort();
            }, firstChunkTimeoutMs)
          : null;
      const keepaliveHandle = setInterval(() => {
        if (!clientClosed && !res.writableEnded) {
          res.write(': keepalive\n\n');
        }
      }, 2500);
      let gotFirstChunk = false;
      try {
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config: {
            ...getModelConfig(model, systemInstruction),
            ...(firstChunkTimeoutMs > 0 ? { abortSignal: abortCtrl.signal } : {}),
          },
        });
        let fullText = '';
        for await (const chunk of stream) {
          if (clientClosed || res.writableEnded) return;
          const piece = chunk.text ?? '';
          if (piece) {
            if (!gotFirstChunk) {
              gotFirstChunk = true;
              clearInterval(keepaliveHandle);
              if (timeoutHandle) clearTimeout(timeoutHandle);
            }
            fullText += piece;
            res.write(`data: ${JSON.stringify({ chunk: piece, model })}\n\n`);
          }
        }
        if (clientClosed || res.writableEnded) return;
        if (!fullText.trim()) {
          throw new Error('Empty response received from Gemini.');
        }
        res.write(
          `data: ${JSON.stringify({ done: true, model, text: fullText.trim() })}\n\n`,
        );
        res.end();
      } catch (err) {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        clearInterval(keepaliveHandle);
        if (!gotFirstChunk && abortCtrl.signal.aborted) {
          throw new Error(`Model ${model} took too long to respond`);
        }
        throw err;
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        clearInterval(keepaliveHandle);
      }
    };

    const attemptOrder = getChatAttemptOrder(requestedModel);
    let lastErr: unknown;

    try {
      for (let i = 0; i < attemptOrder.length; i++) {
        if (clientClosed || res.writableEnded) return;
        const candidate = attemptOrder[i];
        const timeoutMs =
          candidate === FAST_CHAT_MODEL ? 20000 : 4500;
        try {
          await streamVoiceModel(candidate, timeoutMs);
          return;
        } catch (err) {
          lastErr = err;
          if (clientClosed || res.writableEnded) return;
          markModelCooldown(candidate, err);
          const msg = getErrString(err).toLowerCase();
          const retryable =
            isQuotaError(err) ||
            isTransientError(err) ||
            msg.includes('took too long');
          if (!retryable || i === attemptOrder.length - 1) {
            throw err;
          }
          res.write(': retrying\n\n');
          if (i >= 1 && isTransientError(err)) {
            await sleep(250);
          }
        }
      }
      throw lastErr;
    } catch (err: unknown) {
      if (clientClosed || res.writableEnded) return;
      const formatted = formatGeminiError(err);
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  });

  app.post('/api/chat', async (req, res) => {
    const body = (req.body || {}) as ChatRequestBody;
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const requestedModel = normalizeRequestedChatModel(body.model);
    const attemptOrder = getChatAttemptOrder(requestedModel);

    const contents = buildContents(body, message);
    const systemInstruction = buildSystemInstruction(body);

    const runChat = (model: string) =>
      retryWithBackoff(
        () =>
          ai.models.generateContent({
            model,
            contents,
            config: getModelConfig(model, systemInstruction),
          }),
        2,
      );

    try {
      let usedModel = attemptOrder[0];
      let response;
      let lastErr: unknown;
      for (const candidate of attemptOrder) {
        try {
          usedModel = candidate;
          response = await runChat(candidate);
          break;
        } catch (err) {
          lastErr = err;
          markModelCooldown(candidate, err);
          if (!isQuotaError(err) && !isTransientError(err)) {
            throw err;
          }
        }
      }
      if (!response) {
        throw lastErr;
      }

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Empty response received from Gemini.' });
        return;
      }

      res.json({
        reply,
        model: usedModel,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    const body = (req.body || {}) as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
    };
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().split(';')[0]
        : 'audio/webm';

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const transcribePrompt =
      body.language && body.language !== 'auto'
        ? `Transcribe the spoken words accurately in ${LANGUAGE_LABELS[body.language] || body.language}. Return only the spoken text, or an empty string if there is only silence.`
        : 'Transcribe the spoken words accurately in whatever language is spoken (Urdu, English, Hindi, Arabic, Punjabi, Spanish, French, etc., using native script such as اردو for Urdu). Return only the spoken text, or an empty string if there is only silence.';

    const runTranscribe = (model: string) =>
      retryWithBackoff(
        () =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: audioBase64,
                  },
                },
                {
                  text: transcribePrompt,
                },
              ],
            },
            config: {
              thinkingConfig: {
                thinkingLevel:
                  model === FAST_CHAT_MODEL || model === ALT_FAST_MODEL
                    ? ThinkingLevel.MINIMAL
                    : ThinkingLevel.LOW,
              },
            },
          }),
        2,
      );

    const modelsToTry = getChatAttemptOrder(FAST_CHAT_MODEL);
    let lastErr: unknown;

    for (const model of modelsToTry) {
      try {
        const response = await runTranscribe(model);
        const transcript = (response.text ?? '').trim();
        res.json({ transcript });
        return;
      } catch (err) {
        lastErr = err;
        const msg = getErrString(err).toLowerCase();
        const canFallback =
          isQuotaError(err) ||
          isTransientError(err) ||
          msg.includes('404') ||
          msg.includes('not found');
        if (!canFallback) {
          break;
        }
      }
    }

    const formatted = formatGeminiError(lastErr);
    res.status(formatted.statusCode).json({ error: formatted.message });
  });

  app.post('/api/speak', async (req, res) => {
    const body = (req.body || {}) as {
      text?: string;
      voiceName?: string;
      ttsModel?: string;
      style?: string;
    };
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const ai = getGeminiClient('v1beta');
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
    const voiceName =
      typeof body.voiceName === 'string' && allowedVoices.has(body.voiceName)
        ? body.voiceName
        : 'Zephyr';
    const preferredTts =
      body.ttsModel === TTS_FAST_MODEL ? TTS_FAST_MODEL : TTS_LOVABLE_MODEL;
    const secondaryTts =
      preferredTts === TTS_LOVABLE_MODEL ? TTS_FAST_MODEL : TTS_LOVABLE_MODEL;
    const style =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim()
        : 'softly romantic, alluring, velvety-warm, deeply affectionate, and enchanting with a gentle smile and crystal-clear pronunciation in the exact language of the text';

    const textToSpeak = rawText.slice(0, 4000);

    const runTts = (model: string) =>
      retryWithBackoff(
        () =>
          ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [{ text: textToSpeak, speechMetadata: { style } }],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        2,
      );

    const [firstTts, secondTts] = orderModelsByCooldown(preferredTts, secondaryTts);
    let lastErr: unknown;
    for (const model of [firstTts, secondTts]) {
      try {
        const response = await runTts(model);
        const parts = response.candidates?.[0]?.content?.parts ?? [];
        const inlineData = parts.find((p) => p.inlineData?.data)?.inlineData;
        const audioBase64 = inlineData?.data;
        if (!audioBase64) {
          throw new Error('No audio data returned from Gemini TTS.');
        }
        res.json({
          audioBase64,
          mimeType: inlineData?.mimeType || 'audio/wav',
          model,
        });
        return;
      } catch (err) {
        lastErr = err;
        markModelCooldown(model, err);
        const msg = getErrString(err).toLowerCase();
        if (
          !isQuotaError(err) &&
          !isTransientError(err) &&
          !msg.includes('404') &&
          !msg.includes('not found')
        ) {
          break;
        }
      }
    }

    const formatted = formatGeminiError(lastErr);
    res.status(formatted.statusCode).json({ error: formatted.message });
  });

  // Progressive PCM streaming TTS endpoint for low-latency spoken playback
  app.post('/api/speak/stream', async (req, res) => {
    const body = (req.body || {}) as {
      text?: string;
      voiceName?: string;
      ttsModel?: string;
      style?: string;
    };
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const ai = getGeminiClient('v1beta');
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
    const voiceName =
      typeof body.voiceName === 'string' && allowedVoices.has(body.voiceName)
        ? body.voiceName
        : 'Zephyr';
    const preferredTts =
      body.ttsModel === TTS_FAST_MODEL ? TTS_FAST_MODEL : TTS_LOVABLE_MODEL;
    const secondaryTts =
      preferredTts === TTS_LOVABLE_MODEL ? TTS_FAST_MODEL : TTS_LOVABLE_MODEL;
    const style =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim()
        : 'softly romantic, alluring, velvety-warm, deeply affectionate, and enchanting with a gentle smile and crystal-clear pronunciation in the exact language of the text';

    const textToSpeak = rawText.slice(0, 4000);

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableFinished) {
        clientClosed = true;
      }
    });

    const streamTts = async (model: string, firstAudioTimeoutMs = 0) => {
      const abortCtrl = new AbortController();
      const timer =
        firstAudioTimeoutMs > 0
          ? setTimeout(() => abortCtrl.abort(), firstAudioTimeoutMs)
          : null;
      let sentAny = false;
      try {
        const responseStream = await ai.models.generateContentStream({
          model,
          contents: [
            {
              role: 'user',
              parts: [{ text: textToSpeak, speechMetadata: { style } }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            ...(firstAudioTimeoutMs > 0 ? { abortSignal: abortCtrl.signal } : {}),
          },
        });

        for await (const chunk of responseStream) {
          if (clientClosed || res.writableEnded) return;
          const parts = chunk.candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) {
            const pcmBase64 = part.inlineData?.data;
            if (pcmBase64) {
              if (!sentAny && timer) {
                clearTimeout(timer);
              }
              sentAny = true;
              res.write(`data: ${JSON.stringify({ pcmBase64, model })}\n\n`);
            }
          }
        }
        if (clientClosed || res.writableEnded) return;
        if (!sentAny) {
          throw new Error('No audio chunks returned from Gemini TTS.');
        }
        res.write(`data: ${JSON.stringify({ done: true, model })}\n\n`);
        res.end();
      } catch (err) {
        if (timer) clearTimeout(timer);
        if (!sentAny && abortCtrl.signal.aborted) {
          throw new Error(`503 TTS model ${model} timed out waiting for audio`);
        }
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    const [firstTts, secondTts] = orderModelsByCooldown(
      preferredTts,
      secondaryTts,
    );

    try {
      try {
        await streamTts(firstTts, 12000);
      } catch (primaryErr) {
        if (clientClosed || res.writableEnded) return;
        markModelCooldown(firstTts, primaryErr);
        const msg = getErrString(primaryErr).toLowerCase();
        if (
          isQuotaError(primaryErr) ||
          isTransientError(primaryErr) ||
          msg.includes('timed out') ||
          msg.includes('404') ||
          msg.includes('not found')
        ) {
          await streamTts(secondTts, 0).catch((secondErr) => {
            markModelCooldown(secondTts, secondErr);
            throw secondErr;
          });
        } else {
          throw primaryErr;
        }
      }
    } catch (err: unknown) {
      if (clientClosed || res.writableEnded) return;
      const formatted = formatGeminiError(err);
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  });

  // Asynchronous self-learning & self-building reflection endpoint
  app.post('/api/learn', async (req, res) => {
    const body = (req.body || {}) as {
      userMessage?: string;
      assistantReply?: string;
      existingMemories?: MemoryInput[];
      existingSkills?: string[];
      existingRules?: string[];
      userName?: string;
    };

    const userMessage =
      typeof body.userMessage === 'string' ? body.userMessage.trim() : '';
    const assistantReply =
      typeof body.assistantReply === 'string' ? body.assistantReply.trim() : '';

    if (!userMessage || !assistantReply) {
      res.status(400).json({ error: 'Exchange text is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured.' });
      return;
    }

    const memSummary = Array.isArray(body.existingMemories)
      ? body.existingMemories
          .slice(0, 12)
          .map((m) => `${m.title}: ${m.content}`)
          .join(' | ')
      : '';
    const skillSummary = Array.isArray(body.existingSkills)
      ? body.existingSkills.slice(0, 14).join(', ')
      : '';
    const ruleSummary = Array.isArray(body.existingRules)
      ? body.existingRules.slice(0, 8).join(' | ')
      : '';

    const prompt = [
      `Analyze this single conversation turn between ${body.userName || 'Daniel'} and NOVA AI so NOVA can learn and improve over time.`,
      `User asked: "${userMessage.slice(0, 500)}"`,
      `NOVA replied: "${assistantReply.slice(0, 700)}"`,
      `Existing memories: ${memSummary || 'None'}`,
      `Existing skills: ${skillSummary || 'None'}`,
      `Existing rules: ${ruleSummary || 'None'}`,
      `Instructions:`,
      `1. Identify a concise 1-2 word "topic" (e.g. "Coding", "Science", "Business", "Health", "History", "AI & Tech", "Daily Life", "Creative", "Math").`,
      `2. Write a short "summary" (under 14 words) of what NOVA learned or practiced from this turn.`,
      `3. Set "shouldSaveMemory" true ONLY if the user revealed a durable personal fact, interest, preference, or goal NOT already in Existing memories; otherwise false.`,
      `4. Set "shouldAddRule" true ONLY if the turn reveals a helpful adaptation rule (e.g. feedback on tone, depth, style, language, or structure) NOT already in Existing rules; otherwise false.`,
      `5. Set "shouldBuildSkill" true ONLY if the user's question points to a distinct, reusable specialized skill/workflow missing from Existing skills; otherwise false.`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: FAST_CHAT_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              summary: { type: Type.STRING },
              updatedStyle: { type: Type.STRING },
              shouldSaveMemory: { type: Type.BOOLEAN },
              memoryTitle: { type: Type.STRING },
              memoryContent: { type: Type.STRING },
              memoryCategory: { type: Type.STRING },
              shouldAddRule: { type: Type.BOOLEAN },
              newRule: { type: Type.STRING },
              shouldBuildSkill: { type: Type.BOOLEAN },
              skillName: { type: Type.STRING },
              skillDescription: { type: Type.STRING },
              skillCategory: { type: Type.STRING },
              skillQuickPrompt: { type: Type.STRING },
            },
            required: [
              'topic',
              'summary',
              'shouldSaveMemory',
              'shouldAddRule',
              'shouldBuildSkill',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.statusCode).json({ error: formatted.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOVA AI server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start NOVA AI server:', err);
  process.exit(1);
});
