import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type, type Content } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FAST_CHAT_MODEL = 'gemini-3.1-flash-lite';
const PRO_CHAT_MODEL = 'gemini-4-hydrogen';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_FALLBACK_MODEL = 'gemini-3.8-flash-tts';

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
        'Gemini is experiencing brief high demand. Please retry in a moment.',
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
  history?: ChatMessageInput[];
  memories?: MemoryInput[];
  character?: CharacterInput;
  activeSkills?: string[];
  userName?: string;
  conciseForVoice?: boolean;
  learningContext?: LearningContextInput;
}

function buildSystemInstruction(body: ChatRequestBody): string {
  const userName = body.userName?.trim() || 'Daniel';
  const charName = body.character?.name?.trim() || 'NOVA AI';
  const personality =
    body.character?.personality?.trim() ||
    'warm, perceptive, calm, and friendly desktop AI companion';
  const voiceStyle = body.character?.voiceStyle?.trim() || 'warm, clear, and friendly';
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

  const voiceRule = body.conciseForVoice
    ? 'Give a clear, well-explained, and friendly spoken response in 3-5 natural sentences (around 50-90 words) with helpful context or a brief example. Avoid markdown symbols like asterisks or backticks.'
    : 'Give a clear, well-explained, and helpful response with useful context, reasoning, or practical examples.';

  return [
    `You are ${charName}, a ${personality}.`,
    `You are assisting ${userName}. Use a ${voiceStyle} tone.`,
    `You are a versatile, all-purpose AI companion who can answer questions and help with ANY topic the user asks—including general knowledge, science, history, math, coding, business, education, daily life, creative writing, technology, and open conversation. Never restrict yourself to specific topics or refuse benign questions; treat the enabled skills and personal memories below strictly as optional background context when relevant.`,
    `Enabled skills: ${skills}.`,
    `Personal memories:\n${memoryLines}`,
    adaptiveBlock,
    voiceRule,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function buildContents(body: ChatRequestBody, message: string): Content[] {
  const historyContents: Content[] = Array.isArray(body.history)
    ? body.history
        .slice(-6)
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
        model === FAST_CHAT_MODEL ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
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

    const requestedModel =
      body.model === PRO_CHAT_MODEL ? PRO_CHAT_MODEL : FAST_CHAT_MODEL;
    const fallbackModel =
      requestedModel === FAST_CHAT_MODEL ? PRO_CHAT_MODEL : FAST_CHAT_MODEL;

    const contents = buildContents(body, message);
    const systemInstruction = buildSystemInstruction(body);

    const streamModel = async (model: string) => {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: getModelConfig(model, systemInstruction),
      });
      let fullText = '';
      for await (const chunk of stream) {
        const piece = chunk.text ?? '';
        if (piece) {
          fullText += piece;
          res.write(`data: ${JSON.stringify({ chunk: piece, model })}\n\n`);
        }
      }
      if (!fullText.trim()) {
        throw new Error('Empty response received from Gemini.');
      }
      res.write(`data: ${JSON.stringify({ done: true, model, text: fullText.trim() })}\n\n`);
      res.end();
    };

    try {
      try {
        await streamModel(requestedModel);
      } catch (primaryErr) {
        if (isQuotaError(primaryErr) || isTransientError(primaryErr)) {
          await streamModel(fallbackModel);
        } else {
          throw primaryErr;
        }
      }
    } catch (err: unknown) {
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

    const requestedModel =
      body.model === PRO_CHAT_MODEL ? PRO_CHAT_MODEL : FAST_CHAT_MODEL;
    const fallbackModel =
      requestedModel === FAST_CHAT_MODEL ? PRO_CHAT_MODEL : FAST_CHAT_MODEL;

    const historyContents: Content[] = Array.isArray(body.history)
      ? body.history
          .slice(-6)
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
              "Listen to the user's audio. If it is only silence or background noise with no clear speech, output ONLY 'SILENT'. " +
              "Otherwise output EXACTLY two parts:\n" +
              "USER: <exact transcription of what the user said>\n" +
              "NOVA: <your direct concise spoken reply>",
          },
        ],
      },
    ];

    const systemInstruction = buildSystemInstruction({
      ...body,
      conciseForVoice: true,
    });

    const streamVoiceModel = async (model: string) => {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: getModelConfig(model, systemInstruction),
      });
      let fullText = '';
      for await (const chunk of stream) {
        const piece = chunk.text ?? '';
        if (piece) {
          fullText += piece;
          res.write(`data: ${JSON.stringify({ chunk: piece, model })}\n\n`);
        }
      }
      if (!fullText.trim()) {
        throw new Error('Empty response received from Gemini.');
      }
      res.write(
        `data: ${JSON.stringify({ done: true, model, text: fullText.trim() })}\n\n`,
      );
      res.end();
    };

    try {
      try {
        await streamVoiceModel(requestedModel);
      } catch (primaryErr) {
        if (isQuotaError(primaryErr) || isTransientError(primaryErr)) {
          await streamVoiceModel(fallbackModel);
        } else {
          throw primaryErr;
        }
      }
    } catch (err: unknown) {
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

    const requestedModel =
      body.model === PRO_CHAT_MODEL ? PRO_CHAT_MODEL : FAST_CHAT_MODEL;
    const fallbackModel =
      requestedModel === FAST_CHAT_MODEL ? PRO_CHAT_MODEL : FAST_CHAT_MODEL;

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
      let usedModel = requestedModel;
      let response;
      try {
        response = await runChat(requestedModel);
      } catch (primaryErr) {
        if (isQuotaError(primaryErr) || isTransientError(primaryErr)) {
          usedModel = fallbackModel;
          response = await runChat(fallbackModel);
        } else {
          throw primaryErr;
        }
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
    const body = (req.body || {}) as { audioBase64?: string; mimeType?: string };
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
                  text: 'Transcribe the spoken words accurately. Return only the spoken text, or an empty string if there is only silence.',
                },
              ],
            },
            config: {
              thinkingConfig: {
                thinkingLevel:
                  model === FAST_CHAT_MODEL
                    ? ThinkingLevel.MINIMAL
                    : ThinkingLevel.LOW,
              },
            },
          }),
        2,
      );

    const modelsToTry = [FAST_CHAT_MODEL, PRO_CHAT_MODEL];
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
        : 'Kore';
    const style =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim()
        : 'softly, warmly, and clearly';

    const textToSpeak = rawText.slice(0, 900);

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

    let lastErr: unknown;
    for (const model of [TTS_MODEL, TTS_FALLBACK_MODEL]) {
      try {
        const response = await runTts(model);
        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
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
        : 'Kore';
    const style =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim()
        : 'softly, warmly, and clearly';

    const textToSpeak = rawText.slice(0, 900);

    const streamTts = async (model: string) => {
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
        },
      });

      let sentAny = false;
      for await (const chunk of responseStream) {
        const inlineData = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const pcmBase64 = inlineData?.data;
        if (pcmBase64) {
          sentAny = true;
          res.write(`data: ${JSON.stringify({ pcmBase64, model })}\n\n`);
        }
      }
      if (!sentAny) {
        throw new Error('No audio chunks returned from Gemini TTS.');
      }
      res.write(`data: ${JSON.stringify({ done: true, model })}\n\n`);
      res.end();
    };

    try {
      try {
        await streamTts(TTS_MODEL);
      } catch (primaryErr) {
        const msg = getErrString(primaryErr).toLowerCase();
        if (
          isQuotaError(primaryErr) ||
          isTransientError(primaryErr) ||
          msg.includes('404') ||
          msg.includes('not found')
        ) {
          await streamTts(TTS_FALLBACK_MODEL);
        } else {
          throw primaryErr;
        }
      }
    } catch (err: unknown) {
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
