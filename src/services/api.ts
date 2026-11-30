import type { CharacterConfig, ChatMessage, MemoryItem } from '../types';

export interface ServerHealthResponse {
  ok: boolean;
  configured: boolean;
  model: string;
}

export interface ChatApiRequest {
  message: string;
  model?: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  memories: Array<{ title: string; content: string; category: string }>;
  character: {
    name: string;
    personality: string;
    voiceStyle: string;
  };
  activeSkills: string[];
  userName: string;
  conciseForVoice?: boolean;
}

export async function checkServerHealth(): Promise<ServerHealthResponse> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Unable to reach NOVA AI backend.');
  }
  return (await res.json()) as ServerHealthResponse;
}

export async function transcribeAudio(
  audioBase64: string,
  mimeType: string,
): Promise<string> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType }),
  });

  const data = (await res.json()) as { transcript?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Transcription error (${res.status})`);
  }
  return (data.transcript || '').trim();
}

export async function sendChatMessage(params: {
  message: string;
  model?: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  character: CharacterConfig;
  activeSkills: string[];
  userName: string;
  conciseForVoice?: boolean;
}): Promise<string> {
  const payload: ChatApiRequest = {
    message: params.message,
    model: params.model,
    history: params.history
      .filter((m) => !m.error)
      .slice(-16)
      .map((m) => ({ role: m.role, text: m.text })),
    memories: params.memories.map((m) => ({
      title: m.title,
      content: m.content,
      category: m.category,
    })),
    character: {
      name: params.character.name,
      personality: params.character.personality,
      voiceStyle: params.character.voiceStyle,
    },
    activeSkills: params.activeSkills,
    userName: params.userName,
    conciseForVoice: params.conciseForVoice,
  };

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Server error (${res.status})`);
  }
  if (!data.reply) {
    throw new Error('No reply received from NOVA AI.');
  }
  return data.reply;
}
