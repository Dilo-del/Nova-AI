import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Maximize2, Minimize2, Minus, Settings as SettingsIcon, X } from 'lucide-react';
import { AudioWaveform } from './components/AudioWaveform';
import { BottomControls } from './components/BottomControls';
import { HologramCanvas } from './components/HologramCanvas';
import { LeftSidebar } from './components/LeftSidebar';
import { NovaLogo } from './components/NovaLogo';
import { RightSidebar } from './components/RightSidebar';
import { CharacterView } from './components/views/CharacterView';
import { ChatView } from './components/views/ChatView';
import { MemoryView } from './components/views/MemoryView';
import { SettingsView } from './components/views/SettingsView';
import { SkillsView } from './components/views/SkillsView';
import {
  DEFAULT_ACTIVITY,
  DEFAULT_CHARACTER,
  DEFAULT_MEMORIES,
  DEFAULT_SETTINGS,
  DEFAULT_SKILLS,
  loadStored,
  saveStored,
} from './data/defaults';
import { useVoiceAssistant } from './hooks/useVoiceAssistant';
import {
  checkServerHealth,
  sendChatMessage,
  type ServerHealthResponse,
} from './services/api';
import type {
  ActivityItem,
  AppSettings,
  CharacterConfig,
  ChatMessage,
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

export const App: React.FC = () => {
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [compactSidebars, setCompactSidebars] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() =>
    loadStored('nova_settings_v1', DEFAULT_SETTINGS),
  );
  const [character, setCharacter] = useState<CharacterConfig>(() =>
    loadStored('nova_character_v1', DEFAULT_CHARACTER),
  );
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

  const [muted, setMuted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(9);
  const [serverHealth, setServerHealth] = useState<ServerHealthResponse | null>(null);
  const [latestBubbleText, setLatestBubbleText] = useState(
    'Your personal AI companion!',
  );
  const [hologramSize, setHologramSize] = useState(() =>
    typeof window !== 'undefined'
      ? Math.max(240, Math.min(370, Math.floor(window.innerHeight * 0.41)))
      : 340,
  );

  // Persist user data locally (lightweight for 4GB RAM Windows desktops)
  useEffect(() => saveStored('nova_settings_v1', settings), [settings]);
  useEffect(() => saveStored('nova_character_v1', character), [character]);
  useEffect(() => saveStored('nova_memories_v1', memories), [memories]);
  useEffect(() => saveStored('nova_skills_v1', skills), [skills]);
  useEffect(() => saveStored('nova_activity_v1', activities), [activities]);
  useEffect(() => saveStored('nova_messages_v1', messages.slice(-40)), [messages]);

  // Responsive hologram sizing
  useEffect(() => {
    const onResize = () => {
      setHologramSize(
        Math.max(240, Math.min(370, Math.floor(window.innerHeight * 0.41))),
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Session duration timer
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
      .catch(() => setServerHealth({ ok: false, configured: false, model: 'gemini-4-hydrogen' }));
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

  const voice = useVoiceAssistant({
    character,
    autoSpeak: settings.autoSpeak,
    muted: muted || callEnded,
    lang: settings.recognitionLang,
    sensitivity: settings.waveformSensitivity,
    onFinalTranscript: (transcript) => {
      handleSendRef.current(transcript, true);
    },
  });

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

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setIsSending(true);
      pushActivity(text, text, fromVoice ? 'chat' : 'search');

      try {
        const reply = await sendChatMessage({
          message: text,
          model: settings.model,
          history: messages,
          memories,
          character,
          activeSkills: activeSkillNames,
          userName: settings.userName,
          conciseForVoice: activeNav === 'home' || fromVoice,
        });

        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-a`,
          role: 'assistant',
          text: reply,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setLatestBubbleText(reply);

        if (settings.autoSpeak && !muted) {
          voice.speak(reply);
        }
      } catch (err: unknown) {
        const errMsg =
          err instanceof Error
            ? err.message
            : 'Could not reach NOVA AI server.';
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-e`,
            role: 'assistant',
            text: errMsg,
            timestamp: Date.now(),
            error: true,
          },
        ]);
        setLatestBubbleText(errMsg);
      } finally {
        setIsSending(false);
      }
    },
    [
      isSending,
      callEnded,
      messages,
      memories,
      character,
      activeSkillNames,
      settings.userName,
      settings.autoSpeak,
      activeNav,
      muted,
      pushActivity,
      voice,
    ],
  );

  handleSendRef.current = handleSendMessage;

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
      ? 'Call Ended'
      : voiceState === 'muted'
        ? 'Muted'
        : voice.isTranscribing
          ? 'Transcribing voice...'
          : isSending
            ? 'Thinking...'
            : voiceState === 'speaking'
              ? 'Speaking...'
              : voiceState === 'listening'
                ? 'Listening...'
                : 'Listening Ready';

  const handleToggleMic = () => {
    if (callEnded) {
      setCallEnded(false);
      return;
    }
    if (muted) {
      setMuted(false);
    }
    if (voice.isListening) {
      voice.stopListening(false);
    } else if (!voice.isTranscribing) {
      void voice.startListening();
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => !prev);
  };

  const handleEndOrRestartCall = () => {
    if (callEnded) {
      setCallEnded(false);
      setSessionSeconds(0);
      setLatestBubbleText('Welcome back! Ready whenever you are.');
    } else {
      voice.stopListening(true);
      voice.stopSpeaking();
      setCallEnded(true);
      setLatestBubbleText('Session paused. Tap Reconnect anytime.');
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
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleResetAll = () => {
    setSettings(DEFAULT_SETTINGS);
    setCharacter(DEFAULT_CHARACTER);
    setMemories(DEFAULT_MEMORIES);
    setSkills(DEFAULT_SKILLS);
    setActivities(DEFAULT_ACTIVITY);
    setMessages([]);
    setLatestBubbleText('Your personal AI companion!');
    setSessionSeconds(0);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden nova-backdrop text-slate-100 flex flex-col">
      {/* Subtle futuristic grid-bokeh atmospheric layer */}
      <div className="absolute inset-0 nova-grid-bokeh pointer-events-none" />

      {/* Outer Desktop Frame */}
      <div className="relative z-10 flex-1 flex flex-col max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-3.5 min-h-0">
        {/* Top Bar */}
        <header className="flex items-start justify-between gap-4 mb-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveNav('home')}
            className="text-left cursor-pointer"
          >
            <NovaLogo />
          </button>

          {/* Top-right Window Controls + Timer & Settings Pill */}
          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-slate-300/80">
              <button
                type="button"
                onClick={() => setCompactSidebars((c) => !c)}
                title={compactSidebars ? 'Show Sidebars' : 'Focus Center Mode'}
                aria-label={compactSidebars ? 'Show Sidebars' : 'Focus Center Mode'}
                className="w-7 h-7 rounded-lg hover:bg-sky-500/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                title="Toggle Fullscreen"
                aria-label="Toggle Fullscreen"
                className="w-7 h-7 rounded-lg hover:bg-sky-500/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                {compactSidebars ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleEndOrRestartCall}
                title={callEnded ? 'Reconnect Session' : 'End Session'}
                aria-label={callEnded ? 'Reconnect Session' : 'End Session'}
                className="w-7 h-7 rounded-lg hover:bg-rose-500/20 hover:text-rose-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="nova-panel rounded-xl px-3.5 py-1.5 flex items-center gap-3">
              <div className="flex items-center gap-2 text-sm font-mono-tabular text-white">
                <Clock className="w-4 h-4 text-sky-300" />
                <span>{formatTimer(sessionSeconds)}</span>
              </div>
              <span className="h-4 w-px bg-sky-400/25" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setActiveNav('settings')}
                aria-label="Open Settings"
                className="text-slate-200 hover:text-sky-300 transition-colors cursor-pointer"
              >
                <SettingsIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main 3-Column Body */}
        <div className="flex-1 flex items-stretch gap-5 min-h-0">
          {/* Left Navigation Rail */}
          {!compactSidebars && (
            <div className="hidden md:flex">
              <LeftSidebar
                activeNav={activeNav}
                onSelectNav={setActiveNav}
                userName={settings.userName}
                voiceState={voiceState}
                performanceMode={settings.performanceMode}
              />
            </div>
          )}

          {/* Center Stage */}
          <main className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-between">
            {activeNav === 'home' ? (
              <div className="w-full h-full flex flex-col items-center justify-between py-1">
                {/* Holographic Portrait + Circular HUD */}
                <div className="flex flex-col items-center justify-center flex-1 min-h-0">
                  <HologramCanvas
                    character={character}
                    voiceState={voiceState}
                    audioLevel={voice.audioLevel}
                    performanceMode={settings.performanceMode}
                    size={hologramSize}
                  />

                  {/* Title & Listening Status */}
                  <div className="text-center -mt-2">
                    <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-tight text-white leading-none">
                      NOVA <span className="text-sky-300 font-semibold">AI</span>
                    </h1>
                    <div className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-slate-200">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          voiceState === 'ended'
                            ? 'bg-rose-400'
                            : voiceState === 'muted'
                              ? 'bg-amber-400'
                              : 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.95)]'
                        }`}
                      />
                      <span>{statusLabel}</span>
                    </div>
                  </div>
                </div>

                {/* Animated Audio Waveform */}
                <div className="w-full flex flex-col items-center gap-2 shrink-0">
                  <AudioWaveform
                    voiceState={voiceState}
                    audioLevel={voice.audioLevel}
                    sensitivity={settings.waveformSensitivity}
                  />

                  {voice.voiceError && (
                    <div className="px-3.5 py-1.5 rounded-lg bg-amber-950/70 border border-amber-400/40 text-xs text-amber-100 flex items-center gap-2">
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

                  {/* Bottom Microphone, Mute & End Call Platform */}
                  <BottomControls
                    voiceState={voiceState}
                    muted={muted}
                    onToggleMute={handleToggleMute}
                    onToggleMic={handleToggleMic}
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
                performanceMode={settings.performanceMode}
                onSendMessage={(text) => void handleSendMessage(text, false)}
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
                performanceMode={settings.performanceMode}
                onAddMemory={handleAddMemory}
                onDeleteMemory={handleDeleteMemory}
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
                  voice.speak(
                    `Hello ${settings.userName || 'Daniel'}, I am NOVA AI, your personal companion.`,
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

          {/* Right Quick Actions, Recent Activity & Speech Bubble */}
          {!compactSidebars && (
            <div className="hidden lg:flex">
              <RightSidebar
                activities={activities}
                latestBubbleText={latestBubbleText}
                performanceMode={settings.performanceMode}
                onStartChat={() => setActiveNav('chat')}
                onVoiceTalk={() => {
                  setActiveNav('home');
                  setMuted(false);
                  setCallEnded(false);
                  void voice.startListening();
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

        {/* Mobile Bottom Nav Switcher (visible only on small screens) */}
        <nav
          className="md:hidden mt-2 nova-panel rounded-xl px-2 py-1.5 flex items-center justify-around gap-1 shrink-0"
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
                    : 'text-slate-300'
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
