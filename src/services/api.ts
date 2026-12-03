import type {
  CharacterConfig,
  ChatMessage,
  LearningProfile,
  MemoryItem,
  SkillItem,
} from '../types';

export interface ServerHealthResponse {
  ok: boolean;
  configured: boolean;
  model: string;
}

export interface LearningContextPayload {
  communicationStyle?: string;
  adaptationRules?: string[];
  topTopics?: string[];
}

export interface ChatApiRequest {
  message: string;
  model?: string;
  language?: string;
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
  learningContext?: LearningContextPayload;
}

function buildLearningContext(
  learning?: LearningProfile,
): LearningContextPayload | undefined {
  if (!learning) return undefined;
  const topTopics = Object.entries(learning.topicCounts || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([topic]) => topic);
  return {
    communicationStyle: learning.communicationStyle,
    adaptationRules: learning.adaptationRules.slice(0, 8),
    topTopics,
  };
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
  language?: string,
): Promise<string> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType, language }),
  });

  const data = (await res.json()) as { transcript?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Transcription error (${res.status})`);
  }
  return (data.transcript || '').trim();
}

export async function synthesizeSpeech(
  text: string,
  voiceName: string,
  style?: string,
  ttsModel?: string,
): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch('/api/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voiceName, style, ttsModel }),
  });

  const data = (await res.json()) as {
    audioBase64?: string;
    mimeType?: string;
    error?: string;
  };
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || `Speech synthesis error (${res.status})`);
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
  };
}

export async function streamSpeech(params: {
  text: string;
  voiceName: string;
  ttsModel?: string;
  style?: string;
  lang?: string;
  signal?: AbortSignal;
  onPcmChunk: (pcmBase64: string) => void;
  onMp3Chunk?: (mp3Base64: string) => void;
}): Promise<void> {
  const res = await fetch('/api/speak/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      voiceName: params.voiceName,
      ttsModel: params.ttsModel,
      style: params.style,
      lang: params.lang,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Speech stream error (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let receivedAudio = false;

  const processBlock = (block: string) => {
    const dataLine = block
      .split('\n')
      .find((l) => l.startsWith('data: '));
    if (!dataLine) return;
    try {
      const parsed = JSON.parse(dataLine.slice(6)) as {
        pcmBase64?: string;
        mp3Base64?: string;
        done?: boolean;
        error?: string;
      };
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.pcmBase64) {
        receivedAudio = true;
        params.onPcmChunk(parsed.pcmBase64);
      }
      if (parsed.mp3Base64 && params.onMp3Chunk) {
        receivedAudio = true;
        params.onMp3Chunk(parsed.mp3Base64);
      }
    } catch (e) {
      if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
        throw e;
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      processBlock(block);
    }
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }

  if (!receivedAudio) {
    throw new Error('No audio chunks received.');
  }
}

export async function streamChatMessage(params: {
  message: string;
  model?: string;
  language?: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  character: CharacterConfig;
  activeSkills: string[];
  userName: string;
  conciseForVoice?: boolean;
  learningProfile?: LearningProfile;
  signal?: AbortSignal;
  onChunk: (partialFullText: string) => void;
}): Promise<string> {
  const payload: ChatApiRequest = {
    message: params.message,
    model: params.model,
    language: params.language,
    history: params.history
      .filter((m) => !m.error)
      .slice(params.conciseForVoice ? -6 : -12)
      .map((m) => ({ role: m.role, text: m.text })),
    memories: params.memories.slice(0, 6).map((m) => ({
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
    learningContext: buildLearningContext(params.learningProfile),
  };

  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    let errText = `Server error (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errText = data.error;
    } catch {
      // Ignore
    }
    throw new Error(errText);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  const processChatBlock = (block: string) => {
    const dataLine = block
      .split('\n')
      .find((l) => l.startsWith('data: '));
    if (!dataLine) return;
    const jsonStr = dataLine.slice(6);
    try {
      const parsed = JSON.parse(jsonStr) as {
        chunk?: string;
        done?: boolean;
        text?: string;
        error?: string;
      };
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.chunk) {
        accumulated += parsed.chunk;
        params.onChunk(accumulated);
      }
      if (parsed.done && parsed.text) {
        accumulated = parsed.text;
      }
    } catch (e) {
      if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
        throw e;
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n\n');
    buffer = lines.pop() || '';

    for (const block of lines) {
      processChatBlock(block);
    }
  }

  if (buffer.trim()) {
    processChatBlock(buffer);
  }

  if (!accumulated.trim()) {
    throw new Error('No reply received from NOVA AI.');
  }
  return accumulated.trim();
}

export async function streamVoiceChat(params: {
  audioBase64: string;
  mimeType: string;
  model?: string;
  language?: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  character: CharacterConfig;
  activeSkills: string[];
  userName: string;
  conciseForVoice?: boolean;
  learningProfile?: LearningProfile;
  signal?: AbortSignal;
  onTranscript: (transcript: string) => void;
  onChunk: (partialReply: string) => void;
}): Promise<{ transcript: string; reply: string; silent: boolean }> {
  const concise = params.conciseForVoice ?? true;
  const res = await fetch('/api/voice-chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: params.audioBase64,
      mimeType: params.mimeType,
      model: params.model,
      language: params.language,
      history: params.history
        .filter((m) => !m.error)
        .slice(concise ? -6 : -12)
        .map((m) => ({ role: m.role, text: m.text })),
      memories: params.memories.slice(0, 6).map((m) => ({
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
      conciseForVoice: concise,
      learningContext: buildLearningContext(params.learningProfile),
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    let errText = `Server error (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errText = data.error;
    } catch {
      // Ignore
    }
    throw new Error(errText);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';
  let fullRaw = '';
  let transcriptSent = false;
  let extractedTranscript = '';
  let isSilent = false;

  const novaRegex = /(?:^|\n|\s)\*{0,2}NOVA:\*{0,2}\s*/i;
  const userPrefixRegex = /^\s*\*{0,2}USER:\*{0,2}\s*/i;

  const parseAndEmit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed.toUpperCase() === 'SILENT' || trimmed.toUpperCase() === 'SILENT.') {
      isSilent = true;
      return;
    }
    isSilent = false;
    const match = novaRegex.exec(raw);
    if (match) {
      const novaIdx = match.index;
      if (!transcriptSent) {
        const userPart = raw
          .slice(0, novaIdx)
          .replace(userPrefixRegex, '')
          .trim();
        extractedTranscript = userPart || 'Voice question';
        transcriptSent = true;
        params.onTranscript(extractedTranscript);
      }
      const afterNova = raw
        .slice(novaIdx + match[0].length)
        .trimStart();
      if (afterNova) {
        params.onChunk(afterNova);
      }
    }
  };

  const processVoiceBlock = (block: string) => {
    const dataLine = block
      .split('\n')
      .find((l) => l.startsWith('data: '));
    if (!dataLine) return;
    try {
      const parsed = JSON.parse(dataLine.slice(6)) as {
        chunk?: string;
        done?: boolean;
        text?: string;
        error?: string;
      };
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.chunk) {
        fullRaw += parsed.chunk;
        parseAndEmit(fullRaw);
      }
      if (parsed.done && parsed.text) {
        fullRaw = parsed.text;
        parseAndEmit(fullRaw);
      }
    } catch (e) {
      if (e instanceof Error && e.message !== 'Unexpected end of JSON input') {
        throw e;
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });

    const blocks = sseBuffer.split('\n\n');
    sseBuffer = blocks.pop() || '';

    for (const block of blocks) {
      processVoiceBlock(block);
    }
  }

  if (sseBuffer.trim()) {
    processVoiceBlock(sseBuffer);
  }

  const trimmedFinal = fullRaw.trim().toUpperCase();
  if (isSilent || trimmedFinal === 'SILENT' || trimmedFinal === 'SILENT.') {
    return { transcript: '', reply: '', silent: true };
  }

  const finalMatch = novaRegex.exec(fullRaw);
  if (finalMatch) {
    const reply = fullRaw.slice(finalMatch.index + finalMatch[0].length).trim();
    if (!transcriptSent) {
      extractedTranscript =
        fullRaw
          .slice(0, finalMatch.index)
          .replace(userPrefixRegex, '')
          .trim() || 'Voice question';
      params.onTranscript(extractedTranscript);
    }
    if (reply) {
      return { transcript: extractedTranscript, reply, silent: false };
    }
  }

  // Fallback if model omitted labels
  const cleanFallback = fullRaw
    .replace(/^\s*\*{0,2}(?:USER|NOVA):\*{0,2}\s*/i, '')
    .trim();
  if (!cleanFallback) {
    throw new Error('No reply received from NOVA AI.');
  }
  if (!transcriptSent) {
    extractedTranscript = 'Voice question';
    params.onTranscript(extractedTranscript);
  }
  params.onChunk(cleanFallback);
  return { transcript: extractedTranscript, reply: cleanFallback, silent: false };
}

export interface SelfLearnResponse {
  topic: string;
  summary: string;
  updatedStyle?: string;
  shouldSaveMemory: boolean;
  memoryTitle?: string;
  memoryContent?: string;
  memoryCategory?: MemoryItem['category'];
  shouldAddRule: boolean;
  newRule?: string;
  shouldBuildSkill: boolean;
  skillName?: string;
  skillDescription?: string;
  skillCategory?: SkillItem['category'];
  skillQuickPrompt?: string;
}

export async function runSelfLearningStep(params: {
  userMessage: string;
  assistantReply: string;
  existingMemories: MemoryItem[];
  existingSkills: SkillItem[];
  existingRules: string[];
  userName: string;
}): Promise<SelfLearnResponse> {
  const res = await fetch('/api/learn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userMessage: params.userMessage,
      assistantReply: params.assistantReply,
      existingMemories: params.existingMemories.slice(0, 12).map((m) => ({
        title: m.title,
        content: m.content,
        category: m.category,
      })),
      existingSkills: params.existingSkills.map((s) => s.name),
      existingRules: params.existingRules.slice(0, 8),
      userName: params.userName,
    }),
  });

  if (!res.ok) {
    throw new Error(`Learning step skipped (${res.status})`);
  }
  return (await res.json()) as SelfLearnResponse;
}
