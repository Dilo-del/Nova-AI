import type {
  ActivityItem,
  AppSettings,
  CharacterConfig,
  HologramThemeId,
  LearningProfile,
  MemoryItem,
  SkillItem,
} from '../types';

export interface HologramPalette {
  id: HologramThemeId;
  label: string;
  core: string;
  mid: string;
  outer: string;
  accent: string;
  ringColor: string;
  glowRgba: string;
}

export const HOLOGRAM_THEMES: Record<HologramThemeId, HologramPalette> = {
  'cyber-cyan': {
    id: 'cyber-cyan',
    label: 'Cyber Cyan',
    core: '#e0f7ff',
    mid: '#38bdf8',
    outer: '#1d4ed8',
    accent: '#a855f7',
    ringColor: '#00d4ff',
    glowRgba: 'rgba(0, 212, 255, 0.55)',
  },
  'neon-violet': {
    id: 'neon-violet',
    label: 'Neon Violet',
    core: '#f5e8ff',
    mid: '#c084fc',
    outer: '#6d28d9',
    accent: '#38bdf8',
    ringColor: '#c084fc',
    glowRgba: 'rgba(192, 132, 252, 0.55)',
  },
  'aurora-teal': {
    id: 'aurora-teal',
    label: 'Aurora Teal',
    core: '#e6fffb',
    mid: '#2dd4bf',
    outer: '#0369a1',
    accent: '#818cf8',
    ringColor: '#2dd4bf',
    glowRgba: 'rgba(45, 212, 191, 0.55)',
  },
  'solar-gold': {
    id: 'solar-gold',
    label: 'Solar Amber',
    core: '#fffbeb',
    mid: '#fbbf24',
    outer: '#b45309',
    accent: '#38bdf8',
    ringColor: '#fbbf24',
    glowRgba: 'rgba(251, 191, 36, 0.52)',
  },
  'crimson-pulse': {
    id: 'crimson-pulse',
    label: 'Crimson Pulse',
    core: '#ffe4e6',
    mid: '#fb7185',
    outer: '#9f1239',
    accent: '#a855f7',
    ringColor: '#fb7185',
    glowRgba: 'rgba(251, 113, 133, 0.52)',
  },
};

export const PERSONALITY_PRESETS = [
  {
    label: 'Romantic, Soft & Attractive',
    personality:
      'deeply affectionate, softly romantic, alluring, warm, and captivating desktop AI companion who speaks with gentle tenderness, poetic charm, and heartfelt closeness',
    voiceStyle:
      'velvety, softly romantic, alluring, warm, and enchanting with a gentle breathy smile',
  },
  {
    label: 'Soft, Cool & Lovable',
    personality:
      'soft-spoken, cool, lovable, deeply kind, warm, and genuinely caring desktop AI companion who speaks gently with effortless charm',
    voiceStyle:
      'soft, cool, warm, affectionate, and lovable with a soothing, natural cadence',
  },
  {
    label: 'Warm Companion',
    personality:
      'warm, perceptive, calm, and supportive holographic desktop companion',
    voiceStyle: 'natural, friendly, and attentive',
  },
  {
    label: 'Sharp Analyst',
    personality:
      'crisp, analytical, logical, and structured problem-solving companion',
    voiceStyle: 'concise, clear, and confident',
  },
  {
    label: 'Creative Muse',
    personality:
      'imaginative, expressive, and inspiring creative collaborator',
    voiceStyle: 'vivid, curious, and uplifting',
  },
  {
    label: 'Focus Coach',
    personality:
      'disciplined, encouraging productivity partner focused on clarity and momentum',
    voiceStyle: 'direct, calm, and motivating',
  },
];

export const GEMINI_VOICE_OPTIONS: Array<{
  id: 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';
  label: string;
  desc: string;
}> = [
  { id: 'Zephyr', label: 'Zephyr', desc: 'Romantic, soft & alluring' },
  { id: 'Kore', label: 'Kore', desc: 'Warm, velvety & sweet' },
  { id: 'Puck', label: 'Puck', desc: 'Friendly & expressive' },
  { id: 'Charon', label: 'Charon', desc: 'Calm, smooth & deep' },
  { id: 'Fenrir', label: 'Fenrir', desc: 'Rich & velvety' },
];

export const GEMINI_TTS_MODELS: Array<{
  id: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  label: string;
  desc: string;
}> = [
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Fast Studio Voice (Gemini 3.8 Flash Lite TTS)',
    desc: 'Ultra-low-latency, soft & natural voice in Urdu, English & 80+ languages',
  },
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Lovable Expressive Voice (Gemini 3.8 Flash TTS)',
    desc: 'Rich expressive voice design (slightly slower first response)',
  },
];

export const LANGUAGE_OPTIONS: Array<{
  code: string;
  label: string;
  nativeLabel: string;
}> = [
  { code: 'auto', label: 'Auto (All Languages)', nativeLabel: 'Auto-Detect' },
  { code: 'ur-PK', label: 'Urdu', nativeLabel: 'اردو' },
  { code: 'en-US', label: 'English (US)', nativeLabel: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)', nativeLabel: 'English (UK)' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ar-SA', label: 'Arabic', nativeLabel: 'العربية' },
  { code: 'pa-PK', label: 'Punjabi', nativeLabel: 'پنجابی' },
  { code: 'tr-TR', label: 'Turkish', nativeLabel: 'Türkçe' },
  { code: 'es-ES', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr-FR', label: 'French', nativeLabel: 'Français' },
  { code: 'de-DE', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'zh-CN', label: 'Chinese', nativeLabel: '中文' },
  { code: 'ja-JP', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'ko-KR', label: 'Korean', nativeLabel: '한국어' },
  { code: 'pt-BR', label: 'Portuguese', nativeLabel: 'Português' },
  { code: 'ru-RU', label: 'Russian', nativeLabel: 'Русский' },
  { code: 'it-IT', label: 'Italian', nativeLabel: 'Italiano' },
];

export const DEFAULT_CHARACTER: CharacterConfig = {
  name: 'NOVA AI',
  themeId: 'cyber-cyan',
  hairStyle: 'flowing-wave',
  hudStyle: 'precision-ticks',
  particleDensity: 'medium',
  personality: PERSONALITY_PRESETS[0].personality,
  voiceStyle: PERSONALITY_PRESETS[0].voiceStyle,
  voiceName: '',
  ttsVoice: 'Zephyr',
  ttsModel: 'gemini-3.8-flash-lite-tts',
  voiceBoost: true,
  speechRate: 0.88,
  speechPitch: 1.0,
};

export const DEFAULT_MEMORIES: MemoryItem[] = [
  {
    id: 'mem-1',
    title: 'Preferred Explanation Style',
    content: 'Prefers clear, simple explanations first with practical real-world examples.',
    category: 'Preference',
    createdAt: Date.now() - 1000 * 60 * 60 * 24,
  },
  {
    id: 'mem-2',
    title: 'Windows Desktop Setup',
    content: 'Uses a Windows computer with 4 GB RAM; values fast, lightweight tools.',
    category: 'Work',
    createdAt: Date.now() - 1000 * 60 * 60 * 12,
  },
  {
    id: 'mem-3',
    title: 'YouTube Content Focus',
    content: 'Interested in AI explainers, storytelling ideas, and emerging tech news.',
    category: 'Goal',
    createdAt: Date.now() - 1000 * 60 * 60 * 3,
  },
];

export const DEFAULT_SKILLS: SkillItem[] = [
  {
    id: 'skill-explain',
    name: 'Simple Concept Explainer',
    description: 'Breaks down complex AI, science, and tech topics into plain everyday words.',
    category: 'Daily',
    enabled: true,
    quickPrompt: 'Explain how modern AI models work in simple everyday words.',
  },
  {
    id: 'skill-story',
    name: 'YouTube Story Architect',
    description: 'Generates high-retention story hooks, outlines, and video concepts.',
    category: 'Creative',
    enabled: true,
    quickPrompt: 'Give me 3 compelling YouTube story ideas about futuristic technology.',
  },
  {
    id: 'skill-code',
    name: 'Lightweight Code Assistant',
    description: 'Writes clean, memory-efficient TypeScript, Python, and web solutions.',
    category: 'Coding',
    enabled: true,
    quickPrompt: 'Share 3 practical tips to optimize a Windows web app for 4 GB RAM.',
  },
  {
    id: 'skill-brief',
    name: 'Tech & Daily Briefing',
    description: 'Summarizes key trends, productivity checklists, and structured action plans.',
    category: 'Productivity',
    enabled: true,
    quickPrompt: 'Create a focused 3-step morning productivity plan for deep work.',
  },
  {
    id: 'skill-memory',
    name: 'Contextual Memory Recall',
    description: 'Applies your saved preferences and personal facts naturally in every reply.',
    category: 'Daily',
    enabled: true,
    quickPrompt: 'Based on my saved memories, suggest what we should focus on today.',
  },
  {
    id: 'skill-voice',
    name: 'Conversational Voice Mode',
    description: 'Shapes responses for effortless spoken listening without cluttered symbols.',
    category: 'Productivity',
    enabled: true,
    quickPrompt: 'Give me a quick 20-second motivational check-in.',
  },
];

export const DEFAULT_ACTIVITY: ActivityItem[] = [
  {
    id: 'act-1',
    title: 'Explained AI in simple words',
    prompt: 'Explain AI in simple words with an everyday analogy.',
    iconType: 'chat',
    timestamp: Date.now() - 2 * 60 * 1000,
  },
  {
    id: 'act-2',
    title: 'Story ideas for YouTube',
    prompt: 'Give me 3 creative story ideas for a YouTube tech channel.',
    iconType: 'idea',
    timestamp: Date.now() - 5 * 60 * 1000,
  },
  {
    id: 'act-3',
    title: 'Latest Tech News',
    prompt: 'What are the biggest breakthroughs shaping desktop AI companions?',
    iconType: 'search',
    timestamp: Date.now() - 10 * 60 * 1000,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  userName: 'Daniel',
  autoSpeak: true,
  voiceEngine: 'studio-hd',
  performanceMode: 'balanced',
  waveformSensitivity: 1.0,
  recognitionLang: 'auto',
  responseLang: 'auto',
  model: 'gemini-3.5-flash-lite',
};

export const DEFAULT_LEARNING_PROFILE: LearningProfile = {
  enabled: true,
  totalInteractions: 0,
  knowledgePoints: 12,
  communicationStyle: 'Clear, well-explained answers with practical context and examples.',
  adaptationRules: [
    'Give clear explanations with practical examples before diving into dense jargon.',
  ],
  topicCounts: {},
  lastLearnedSummary: 'Ready to learn from your questions and feedback.',
  lastUpdatedAt: Date.now(),
};

export function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
