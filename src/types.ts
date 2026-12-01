export type NavSection =
  | 'home'
  | 'chat'
  | 'memory'
  | 'character'
  | 'skills'
  | 'settings';

export type VoiceState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'ended';

export type HologramThemeId =
  | 'cyber-cyan'
  | 'neon-violet'
  | 'aurora-teal'
  | 'solar-gold'
  | 'crimson-pulse';

export type HairStyleId = 'flowing-wave' | 'sleek-bob' | 'celestial-crown';

export type HudRingStyle = 'precision-ticks' | 'orbital-arcs' | 'minimal';

export type PerformanceMode = 'eco' | 'balanced' | 'ultra';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  error?: boolean;
}

export interface MemoryItem {
  id: string;
  title: string;
  content: string;
  category: 'Personal' | 'Work' | 'Preference' | 'Goal';
  createdAt: number;
  source?: 'manual' | 'learned';
}

export type GeminiVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface CharacterConfig {
  name: string;
  themeId: HologramThemeId;
  hairStyle: HairStyleId;
  hudStyle: HudRingStyle;
  particleDensity: 'low' | 'medium' | 'high';
  personality: string;
  voiceStyle: string;
  voiceName: string;
  ttsVoice: GeminiVoiceName;
  voiceBoost: boolean;
  speechRate: number;
  speechPitch: number;
}

export interface SkillItem {
  id: string;
  name: string;
  description: string;
  category: 'Productivity' | 'Creative' | 'Coding' | 'Daily';
  enabled: boolean;
  quickPrompt: string;
  learned?: boolean;
}

export interface LearningProfile {
  enabled: boolean;
  totalInteractions: number;
  knowledgePoints: number;
  communicationStyle: string;
  adaptationRules: string[];
  topicCounts: Record<string, number>;
  lastLearnedSummary: string;
  lastUpdatedAt: number;
}

export interface ActivityItem {
  id: string;
  title: string;
  prompt: string;
  iconType: 'chat' | 'idea' | 'search' | 'memory' | 'skill';
  timestamp: number;
}

export type GeminiModelId = 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';

export interface AppSettings {
  userName: string;
  autoSpeak: boolean;
  voiceEngine: 'studio-hd' | 'instant-browser';
  performanceMode: PerformanceMode;
  waveformSensitivity: number;
  recognitionLang: string;
  model: GeminiModelId;
}
