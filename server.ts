import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, type Content } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_CHAT_MODEL = 'gemini-4-hydrogen';
const LITE_CHAT_MODEL = 'gemini-3.1-flash-lite';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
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
  attempts = 3,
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
      await sleep(550 * Math.pow(2, i));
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
        'Free-tier daily quota reached for your API key. Upgrade to a paid tier or select a billing-enabled API key in Settings > Secrets.',
    };
  }

  if (isTransientError(err)) {
    return {
      statusCode: 503,
      message:
        'Gemini models are briefly experiencing high demand. Please tap Retry in a few seconds.',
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
        'Gemini API key was rejected. Please check or update your API key in Settings > Secrets.',
    };
  }

  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return { statusCode: 500, message: parsed.error.message.split('\n')[0] };
    }
  } catch {
    // Not JSON
  }

  return { statusCode: 500, message: raw };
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

interface ChatRequestBody {
  message?: string;
  model?: string;
  history?: ChatMessageInput[];
  memories?: MemoryInput[];
  character?: CharacterInput;
  activeSkills?: string[];
  userName?: string;
  conciseForVoice?: boolean;
}

function buildSystemInstruction(body: ChatRequestBody): string {
  const userName = body.userName?.trim() || 'Daniel';
  const charName = body.character?.name?.trim() || 'NOVA AI';
  const personality =
    body.character?.personality?.trim() ||
    'warm, perceptive, calm, and intelligent holographic desktop companion';
  const voiceStyle = body.character?.voiceStyle?.trim() || 'natural and clear';
  const skills =
    Array.isArray(body.activeSkills) && body.activeSkills.length > 0
      ? body.activeSkills.join(', ')
      : 'General Assistance, Conversation, Creative Brainstorming';

  const memoryLines =
    Array.isArray(body.memories) && body.memories.length > 0
      ? body.memories
          .slice(0, 20)
          .map((m) => `- [${m.category}] ${m.title}: ${m.content}`)
          .join('\n')
      : 'No saved personal memories yet.';

  const voiceRule = body.conciseForVoice
    ? 'Keep your response concise (2-4 natural spoken sentences, under 70 words) unless the user explicitly asks for deep detail, avoiding markdown symbols like asterisks or backticks so it reads smoothly aloud.'
    : 'Format responses cleanly and legibly. Be genuinely helpful, structured when appropriate, and avoid filler.';

  return [
    `You are ${charName}, "Your AI Companion" — a ${personality}.`,
    `You are speaking with ${userName}. Adopt a ${voiceStyle} tone.`,
    `Currently enabled skills: ${skills}.`,
    `User's saved personal memories (use subtly and naturally when relevant):\n${memoryLines}`,
    voiceRule,
  ].join('\n\n');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: DEFAULT_CHAT_MODEL,
    });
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
          'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const requestedModel =
      body.model === LITE_CHAT_MODEL ? LITE_CHAT_MODEL : DEFAULT_CHAT_MODEL;
    const fallbackModel =
      requestedModel === DEFAULT_CHAT_MODEL ? LITE_CHAT_MODEL : DEFAULT_CHAT_MODEL;

    const historyContents: Content[] = Array.isArray(body.history)
      ? body.history
          .slice(-16)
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
      { role: 'user', parts: [{ text: message }] },
    ];
    const systemInstruction = buildSystemInstruction(body);

    const runChat = (model: string) =>
      retryWithBackoff(
        () =>
          ai.models.generateContent({
            model,
            contents,
            config: { systemInstruction },
          }),
        3,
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
          'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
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
                  text: 'Transcribe the spoken words accurately. Return only the spoken text, or an empty response if there is only silence or background noise.',
                },
              ],
            },
          }),
        2,
      );

    const modelsToTry = [DEFAULT_CHAT_MODEL, LITE_CHAT_MODEL];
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
