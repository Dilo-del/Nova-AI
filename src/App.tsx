import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioWaveform } from './components/AudioWaveform';
import { BottomControls } from './components/BottomControls';
import { HologramCanvas } from './components/HologramCanvas';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { CharacterView } from './components/views/CharacterView';
import { ChatView } from './components/views/ChatView';
import { MemoryView } from './components/views/MemoryView';
import { SettingsView } from './components/views/SettingsView';
import { SkillsView } from './components/views/SkillsView';
import {
  DEFAULT_ACTIVITY,
  DEFAULT_CHARACTER,
  DEFAULT_LEARNING_PROFILE,
  DEFAULT_MEMORIES,
  DEFAULT_SETTINGS,
  DEFAULT_SKILLS,
  loadStored,
  saveStored,
} from './data/defaults';
import { useVoiceAssistant } from './hooks/useVoiceAssistant';
import {
  checkServerHealth,
  runSelfLearningStep,
  streamChatMessage,
  streamVoiceChat,
  type ServerHealthResponse,
} from './services/api';
import type {
  ActivityItem,
  AppSettings,
  CharacterConfig,
  ChatMessage,
  LearningProfile,
  MemoryItem,
  NavSection,
  SkillItem,
  VoiceState,
} from './types';

function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const SECTION_TITLES: Record<NavSection, string> = {
  home: 'Companion Studio',
  chat: 'Conversation',
  memory: 'Personal Memory',
  character: 'Character & Voice',
  skills: 'Skills & Capabilities',
  settings: 'Settings',
};

export const App: React.FC = () => {
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [showUtilityPanel, setShowUtilityPanel] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() =>
    loadStored('nova_settings_v2', DEFAULT_SETTINGS),
  );
  const [character, setCharacter] = useState<CharacterConfig>(() => {
    const v2 = loadStored<CharacterConfig | null>('nova_character_v2', null);
    if (v2) return v2;
    return DEFAULT_CHARACTER;
  });
  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadStored('nova_memories_v1', DEFAULT_MEMORIES),
  );
  const [skills, setSkills] = useState<SkillItem[]>(() =>
    loadStored('nova_skills_v1', DEFAULT_SKILLS),
  );
  const [activities, setActivities] = useState<ActivityItem[]>(() =>
    loadStored('nova_activity_v1', DEFAULT_ACTIVITY),
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadStored('nova_messages_v1', []),
  );
  const [learningProfile, setLearningProfile] = useState<LearningProfile>(() =>
    loadStored('nova_learning_v1', DEFAULT_LEARNING_PROFILE),
  );

  const [muted, setMuted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [serverHealth, setServerHealth] = useState<ServerHealthResponse | null>(null);
  const [hologramSize, setHologramSize] = useState(() =>
    typeof window !== 'undefined'
      ? Math.max(240, Math.min(340, Math.floor(window.innerHeight * 0.41)))
      : 300,
  );

  useEffect(() => saveStored('nova_settings_v2', settings), [settings]);
  useEffect(() => saveStored('nova_character_v2', character), [character]);
  useEffect(() => saveStored('nova_memories_v1', memories), [memories]);
  useEffect(() => saveStored('nova_skills_v1', skills), [skills]);
  useEffect(() => saveStored('nova_activity_v1', activities), [activities]);
  useEffect(() => saveStored('nova_messages_v1', messages.slice(-40)), [messages]);
  useEffect(() => saveStored('nova_learning_v1', learningProfile), [learningProfile]);

  useEffect(() => {
    const onResize = () => {
      setHologramSize(
        Math.max(240, Math.min(340, Math.floor(window.innerHeight * 0.41))),
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (callEnded) return;
    const timer = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callEnded]);

  const refreshHealth = useCallback(() => {
    checkServerHealth()
      .then(setServerHealth)
      .catch(() =>
        setServerHealth({
          ok: false,
          configured: false,
          model: 'gemini-3.1-flash-lite',
        }),
      );
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const activeSkillNames = useMemo(
    () => skills.filter((s) => s.enabled).map((s) => s.name),
    [skills],
  );

  const pushActivity = useCallback(
    (title: string, prompt: string, iconType: ActivityItem['iconType']) => {
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          title: title.length > 34 ? `${title.slice(0, 32)}…` : title,
          prompt,
          iconType,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 11),
      ]);
    },
    [],
  );

  const handleSendRef = React.useRef<(text: string, fromVoice?: boolean) => void>(() => {});
  const handleVoiceAudioRef = React.useRef<
    (audioBase64: string, mimeType: string) => Promise<boolean>
  >(async () => false);

  const voice = useVoiceAssistant({
    character,
    autoSpeak: settings.autoSpeak,
    voiceEngine: settings.voiceEngine || 'studio-hd',
    muted: muted || callEnded,
    lang: settings.recognitionLang,
    sensitivity: settings.waveformSensitivity,
    onFinalTranscript: (transcript) => {
      handleSendRef.current(transcript, true);
    },
    onAudioCaptured: (audioBase64, mimeType) =>
      handleVoiceAudioRef.current(audioBase64, mimeType),
  });

  const triggerSelfLearning = useCallback(
    (userMessage: string, assistantReply: string) => {
      setLearningProfile((prev) => ({
        ...prev,
        totalInteractions: prev.totalInteractions + 1,
        knowledgePoints: prev.knowledgePoints + 2,
        lastUpdatedAt: Date.now(),
      }));

      if (!learningProfile.enabled) return;

      void runSelfLearningStep({
        userMessage,
        assistantReply,
        existingMemories: memories,
        existingSkills: skills,
        existingRules: learningProfile.adaptationRules,
        userName: settings.userName,
      })
        .then((learned) => {
          const cleanTopic = (learned.topic || 'General').trim();
          let bonusPoints = 0;

          if (
            learned.shouldSaveMemory &&
            learned.memoryTitle?.trim() &&
            learned.memoryContent?.trim()
          ) {
            const title = learned.memoryTitle.trim();
            const content = learned.memoryContent.trim();
            const validCats = new Set(['Personal', 'Work', 'Preference', 'Goal']);
            const category = (
              validCats.has(learned.memoryCategory || '')
                ? learned.memoryCategory
                : 'Preference'
            ) as MemoryItem['category'];

            setMemories((prev) => {
              const dup = prev.some(
                (m) => m.title.toLowerCase() === title.toLowerCase(),
              );
              if (dup) return prev;
              bonusPoints += 8;
              return [
                {
                  id: `mem-${Date.now()}-l`,
                  title,
                  content,
                  category,
                  createdAt: Date.now(),
                  source: 'learned',
                },
                ...prev,
              ];
            });
            pushActivity(`Learned: ${title}`, content, 'memory');
          }

          if (
            learned.shouldBuildSkill &&
            learned.skillName?.trim() &&
            learned.skillDescription?.trim() &&
            learned.skillQuickPrompt?.trim()
          ) {
            const skillName = learned.skillName.trim();
            const skillDesc = learned.skillDescription.trim();
            const skillPrompt = learned.skillQuickPrompt.trim();
            const validSkillCats = new Set([
              'Productivity',
              'Creative',
              'Coding',
              'Daily',
            ]);
            const skillCategory = (
              validSkillCats.has(learned.skillCategory || '')
                ? learned.skillCategory
                : 'Daily'
            ) as SkillItem['category'];

            setSkills((prev) => {
              const dup = prev.some(
                (s) => s.name.toLowerCase() === skillName.toLowerCase(),
              );
              if (dup || prev.length >= 14) return prev;
              bonusPoints += 12;
              return [
                {
                  id: `skill-${Date.now()}-l`,
                  name: skillName,
                  description: skillDesc,
                  category: skillCategory,
                  enabled: true,
                  quickPrompt: skillPrompt,
                  learned: true,
                },
                ...prev,
              ];
            });
            pushActivity(`Built skill: ${skillName}`, skillPrompt, 'skill');
          }

          setLearningProfile((prev) => {
            const nextTopics = { ...prev.topicCounts };
            if (cleanTopic) {
              nextTopics[cleanTopic] = (nextTopics[cleanTopic] || 0) + 1;
            }
            let nextRules = [...prev.adaptationRules];
            if (learned.shouldAddRule && learned.newRule?.trim()) {
              const rule = learned.newRule.trim();
              const exists = nextRules.some(
                (r) => r.toLowerCase() === rule.toLowerCase(),
              );
              if (!exists) {
                nextRules = [rule, ...nextRules].slice(0, 10);
                bonusPoints += 6;
              }
            }
            return {
              ...prev,
              knowledgePoints: prev.knowledgePoints + bonusPoints,
              communicationStyle:
                learned.updatedStyle?.trim() || prev.communicationStyle,
              adaptationRules: nextRules,
              topicCounts: nextTopics,
              lastLearnedSummary:
                learned.summary?.trim() || prev.lastLearnedSummary,
              lastUpdatedAt: Date.now(),
            };
          });
        })
        .catch(() => {
          // Silent background skip if offline or quota reached
        });
    },
    [
      learningProfile.enabled,
      learningProfile.adaptationRules,
      memories,
      skills,
      settings.userName,
      pushActivity,
    ],
  );

  const handleSendMessage = useCallback(
    async (rawText: string, fromVoice = false) => {
      const text = rawText.trim();
      if (!text || isSending) return;

      if (callEnded) {
        setCallEnded(false);
      }

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}-u`,
        role: 'user',
        text,
        timestamp: Date.now(),
      };
      const assistantId = `msg-${Date.now()}-a`;
      const placeholderAssistant: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        timestamp: Date.now(),
      };

      const historySnapshot = [...messages];
      setMessages([...historySnapshot, userMsg, placeholderAssistant]);
      setIsSending(true);
      pushActivity(text, text, fromVoice ? 'chat' : 'search');

      try {
        const finalReply = await streamChatMessage({
          message: text,
          model: settings.model,
          history: historySnapshot,
          memories,
          character,
          activeSkills: activeSkillNames,
          userName: settings.userName,
          conciseForVoice: fromVoice,
          learningProfile,
          onChunk: (partial) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: partial } : m,
              ),
            );
          },
        });

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: finalReply } : m,
          ),
        );

        triggerSelfLearning(text, finalReply);

        if (settings.autoSpeak && !muted) {
          void voice.speak(finalReply);
        }
      } catch (err: unknown) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Could not reach NOVA AI server.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: errMsg, error: true } : m,
          ),
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      isSending,
      callEnded,
      messages,
      settings.model,
      settings.userName,
      settings.autoSpeak,
      memories,
      character,
      activeSkillNames,
      learningProfile,
      muted,
      pushActivity,
      triggerSelfLearning,
      voice,
    ],
  );

  handleSendRef.current = handleSendMessage;

  const handleVoiceAudio = useCallback(
    async (audioBase64: string, mimeType: string): Promise<boolean> => {
      if (isSending) return true;
      if (callEnded) {
        setCallEnded(false);
      }

      const now = Date.now();
      const userId = `msg-${now}-u`;
      const assistantId = `msg-${now}-a`;
      const historySnapshot = [...messages];

      setMessages([
        ...historySnapshot,
        { id: userId, role: 'user', text: 'Voice message...', timestamp: now },
        { id: assistantId, role: 'assistant', text: '', timestamp: now + 1 },
      ]);
      setIsSending(true);

      let gotTranscript = false;
      try {
        const result = await streamVoiceChat({
          audioBase64,
          mimeType,
          model: settings.model,
          history: historySnapshot,
          memories,
          character,
          activeSkills: activeSkillNames,
          userName: settings.userName,
          learningProfile,
          onTranscript: (transcript) => {
            gotTranscript = true;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === userId ? { ...m, text: transcript } : m,
              ),
            );
            pushActivity(transcript, transcript, 'chat');
          },
          onChunk: (partial) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: partial } : m,
              ),
            );
          },
        });

        if (result.silent) {
          setMessages((prev) =>
            prev.filter((m) => m.id !== userId && m.id !== assistantId),
          );
          return false;
        }

        setMessages((prev) =>
          prev.map((m) => {
            if (m.id === userId) return { ...m, text: result.transcript };
            if (m.id === assistantId) return { ...m, text: result.reply };
            return m;
          }),
        );

        triggerSelfLearning(result.transcript, result.reply);

        if (settings.autoSpeak && !muted) {
          void voice.speak(result.reply);
        }
        return true;
      } catch (err: unknown) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Could not reach NOVA AI server.';
        setMessages((prev) =>
          prev
            .filter((m) => (gotTranscript ? true : m.id !== userId))
            .map((m) =>
              m.id === assistantId ? { ...m, text: errMsg, error: true } : m,
            ),
        );
        return true;
      } finally {
        setIsSending(false);
      }
    },
    [
      isSending,
      callEnded,
      messages,
      settings.model,
      settings.userName,
      settings.autoSpeak,
      memories,
      character,
      activeSkillNames,
      learningProfile,
      muted,
      pushActivity,
      triggerSelfLearning,
      voice,
    ],
  );

  handleVoiceAudioRef.current = handleVoiceAudio;

  const voiceState: VoiceState = callEnded
    ? 'ended'
    : muted
      ? 'muted'
      : isSending || voice.isTranscribing
        ? 'thinking'
        : voice.isSpeaking
          ? 'speaking'
          : voice.isListening
            ? 'listening'
            : 'idle';

  const statusLabel =
    voiceState === 'ended'
      ? 'Session Paused'
      : voiceState === 'muted'
        ? 'Mic Muted'
        : voice.isTranscribing
          ? 'Transcribing...'
          : isSending
            ? 'Responding...'
            : voiceState === 'speaking'
              ? 'Speaking'
              : voiceState === 'listening'
                ? 'Listening'
                : 'Mic Ready';

  const handleToggleMic = () => {
    if (callEnded) {
      setCallEnded(false);
    }
    if (muted) {
      setMuted(false);
    }
    if (voice.isListening) {
      voice.stopListening(false);
    } else if (!voice.isTranscribing) {
      void voice.startListening(true);
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => !prev);
  };

  const handleEndOrRestartCall = () => {
    if (callEnded) {
      setCallEnded(false);
      setSessionSeconds(0);
    } else {
      voice.stopListening(true);
      voice.stopSpeaking();
      setCallEnded(true);
    }
  };

  const handleAddMemory = (item: Omit<MemoryItem, 'id' | 'createdAt'>) => {
    const created: MemoryItem = {
      ...item,
      id: `mem-${Date.now()}`,
      createdAt: Date.now(),
    };
    setMemories((prev) => [created, ...prev]);
    pushActivity(`Saved: ${item.title}`, item.content, 'memory');
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleToggleSkill = (id: string) => {
    setSkills((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    );
  };

  const handleDeleteSkill = (id: string) => {
    setSkills((prev) => prev.filter((s) => s.id !== id));
  };

  const handleRunSkill = (skill: SkillItem) => {
    setActiveNav('chat');
    void handleSendMessage(skill.quickPrompt, false);
  };

  const handleSelectActivity = (act: ActivityItem) => {
    setActiveNav('chat');
    void handleSendMessage(act.prompt, false);
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleResetAll = () => {
    setSettings(DEFAULT_SETTINGS);
    setCharacter(DEFAULT_CHARACTER);
    setMemories(DEFAULT_MEMORIES);
    setSkills(DEFAULT_SKILLS);
    setActivities(DEFAULT_ACTIVITY);
    setMessages([]);
    setLearningProfile(DEFAULT_LEARNING_PROFILE);
    setSessionSeconds(0);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden nova-backdrop text-slate-100 flex">
      <div className="absolute inset-0 nova-grid-bokeh pointer-events-none" />

      {/* Left Workspace Rail */}
      <div className="hidden md:flex relative z-10">
        <LeftSidebar
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          userName={settings.userName}
          voiceState={voiceState}
          performanceMode={settings.performanceMode}
          sessionTimer={formatTimer(sessionSeconds)}
        />
      </div>

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0">
        {/* Clean Executive Top Bar */}
        <header className="h-14 px-5 border-b border-white/[0.08] bg-[#0B0E14]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 hidden sm:inline">Workspace</span>
            <span className="text-slate-600 hidden sm:inline">/</span>
            <span className="font-display font-semibold text-slate-100 truncate">
              {SECTION_TITLES[activeNav]}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="Select Gemini Model"
              value={settings.model}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  model: e.target.value as AppSettings['model'],
                }))
              }
              className="h-8 px-2.5 rounded-lg bg-[#141925] border border-white/[0.08] text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite · Fast</option>
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }))
              }
              title={settings.autoSpeak ? 'Disable spoken replies' : 'Enable spoken replies'}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                settings.autoSpeak
                  ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                  : 'bg-[#141925] border-white/[0.08] text-slate-400'
              }`}
            >
              {settings.autoSpeak ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {settings.autoSpeak ? 'Voice On' : 'Voice Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowUtilityPanel((s) => !s)}
              title="Toggle Utility Panel"
              aria-label="Toggle Utility Panel"
              className="hidden lg:flex w-8 h-8 rounded-lg bg-[#141925] border border-white/[0.08] items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {showUtilityPanel ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title="Toggle Fullscreen"
              aria-label="Toggle Fullscreen"
              className="w-8 h-8 rounded-lg bg-[#141925] border border-white/[0.08] flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Center + Optional Right Utility Panel */}
        <div className="flex-1 flex min-h-0">
          <main className="flex-1 min-w-0 min-h-0 p-4 sm:p-5 flex flex-col">
            {activeNav === 'home' ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-3">
                {/* Centered Companion Presence */}
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center">
                  <HologramCanvas
                    character={character}
                    voiceState={voiceState}
                    audioLevel={voice.audioLevel}
                    performanceMode={settings.performanceMode}
                    size={hologramSize}
                  />

                  <div className="text-center mt-1">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          voiceState === 'ended'
                            ? 'bg-rose-400'
                            : voiceState === 'muted'
                              ? 'bg-amber-400'
                              : voiceState === 'listening' || voiceState === 'speaking'
                                ? 'bg-sky-400'
                                : 'bg-emerald-400'
                        }`}
                      />
                      <span>{statusLabel}</span>
                    </div>
                  </div>

                  <AudioWaveform
                    voiceState={voiceState}
                    audioLevel={voice.audioLevel}
                    sensitivity={settings.waveformSensitivity}
                  />
                </div>

                {/* Notices & Bottom Command Dock */}
                <div className="w-full flex flex-col items-center gap-2 shrink-0">
                  {voice.voiceError && (
                    <div className="px-3.5 py-1.5 rounded-lg bg-amber-950/60 border border-amber-400/35 text-xs text-amber-100 flex items-center gap-2">
                      <span>{voice.voiceError}</span>
                      <button
                        type="button"
                        onClick={voice.clearVoiceError}
                        className="text-amber-300 hover:text-white cursor-pointer"
                        aria-label="Dismiss notice"
                      >
                        ×
                      </button>
                    </div>
                  )}

                  <BottomControls
                    voiceState={voiceState}
                    muted={muted}
                    onToggleMute={handleToggleMute}
                    onToggleMic={handleToggleMic}
                    onStopSpeaking={voice.stopSpeaking}
                    onEndOrRestartCall={handleEndOrRestartCall}
                    onQuickSend={(text) => void handleSendMessage(text, false)}
                    interimText={voice.interimText}
                  />
                </div>
              </div>
            ) : activeNav === 'chat' ? (
              <ChatView
                messages={messages}
                isSending={isSending}
                voiceState={voiceState}
                autoSpeak={settings.autoSpeak}
                interimText={voice.interimText}
                onSendMessage={(text) => void handleSendMessage(text, false)}
                onSpeakMessage={(text) => void voice.speak(text, true)}
                onToggleMic={handleToggleMic}
                onToggleAutoSpeak={() =>
                  setSettings((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }))
                }
                onSaveMemory={(title, content) =>
                  handleAddMemory({ title, content, category: 'Personal' })
                }
                onClearChat={() => setMessages([])}
              />
            ) : activeNav === 'memory' ? (
              <MemoryView
                memories={memories}
                learningProfile={learningProfile}
                performanceMode={settings.performanceMode}
                onAddMemory={handleAddMemory}
                onDeleteMemory={handleDeleteMemory}
                onToggleLearning={() =>
                  setLearningProfile((prev) => ({
                    ...prev,
                    enabled: !prev.enabled,
                  }))
                }
                onDeleteRule={(idx) =>
                  setLearningProfile((prev) => ({
                    ...prev,
                    adaptationRules: prev.adaptationRules.filter(
                      (_, i) => i !== idx,
                    ),
                  }))
                }
              />
            ) : activeNav === 'character' ? (
              <CharacterView
                character={character}
                voiceState={voiceState}
                audioLevel={voice.audioLevel}
                performanceMode={settings.performanceMode}
                availableVoices={voice.availableVoices}
                onChangeCharacter={(patch) =>
                  setCharacter((prev) => ({ ...prev, ...patch }))
                }
                onTestVoice={() =>
                  void voice.speak(
                    `Hello ${settings.userName || 'Daniel'}, I am NOVA AI. How can I help you today?`,
                    true,
                  )
                }
              />
            ) : activeNav === 'skills' ? (
              <SkillsView
                skills={skills}
                performanceMode={settings.performanceMode}
                onToggleSkill={handleToggleSkill}
                onRunSkill={handleRunSkill}
                onDeleteSkill={handleDeleteSkill}
              />
            ) : (
              <SettingsView
                settings={settings}
                serverHealth={serverHealth}
                onUpdateSettings={(patch) =>
                  setSettings((prev) => ({ ...prev, ...patch }))
                }
                onRefreshHealth={refreshHealth}
                onResetAll={handleResetAll}
              />
            )}
          </main>

          {showUtilityPanel && activeNav === 'home' && (
            <div className="hidden lg:flex">
              <RightSidebar
                activities={activities}
                memories={memories}
                learningProfile={learningProfile}
                onStartChat={() => setActiveNav('chat')}
                onVoiceTalk={() => {
                  setActiveNav('home');
                  setMuted(false);
                  setCallEnded(false);
                  void voice.startListening(true);
                }}
                onChangeCharacter={() => setActiveNav('character')}
                onExploreSkills={() => setActiveNav('skills')}
                onSelectActivity={handleSelectActivity}
                onViewAllActivity={() => setActiveNav('chat')}
                onNavigate={setActiveNav}
              />
            </div>
          )}
        </div>

        {/* Mobile Bottom Nav */}
        <nav
          className="md:hidden border-t border-white/[0.08] bg-[#0C0F16] px-2 py-1.5 flex items-center justify-around gap-1 shrink-0"
          aria-label="Mobile Navigation"
        >
          {(['home', 'chat', 'memory', 'character', 'skills', 'settings'] as NavSection[]).map(
            (nav) => (
              <button
                key={nav}
                type="button"
                onClick={() => setActiveNav(nav)}
                className={`px-2.5 py-1 rounded-lg text-xs capitalize font-medium cursor-pointer ${
                  activeNav === nav
                    ? 'nova-nav-active text-white'
                    : 'text-slate-400'
                }`}
              >
                {nav}
              </button>
            ),
          )}
        </nav>
      </div>
    </div>
  );
};

export default App;
