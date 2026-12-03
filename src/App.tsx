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
  LANGUAGE_OPTIONS,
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

function extractReadySpeechChunk(
  unspoken: string,
  isFirstChunk: boolean,
): { chunk: string; consumed: number } | null {
  if (!unspoken) return null;

  const sentenceMatch =
    /^([\s\S]*?(?:[.!?](?=\s)|[۔؟।。？！]|\n))/.exec(unspoken);
  if (sentenceMatch) {
    const candidate = sentenceMatch[1].trim();
    const minLen = isFirstChunk ? 4 : 24;
    if (candidate.length >= minLen) {
      return { chunk: candidate, consumed: sentenceMatch[1].length };
    }
  }

  if (isFirstChunk && unspoken.length >= 85) {
    const clauseMatch = /^([\s\S]{35,}?[,;،:—–])(?=\s)/.exec(unspoken);
    if (clauseMatch) {
      return {
        chunk: clauseMatch[1].trim(),
        consumed: clauseMatch[1].length,
      };
    }
  }

  return null;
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
          model: 'gemini-3.5-flash-lite',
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

  const handleSendRef = React.useRef<
    (text: string, fromVoice?: boolean, forceMode?: 'voice' | 'chat') => void
  >(() => {});
  const handleVoiceAudioRef = React.useRef<
    (audioBase64: string, mimeType: string) => Promise<boolean>
  >(async () => false);
  const activeAbortRef = React.useRef<AbortController | null>(null);
  const activeRequestIdRef = React.useRef(0);
  const isSendingRef = React.useRef(false);
  const activeNavRef = React.useRef<NavSection>(activeNav);
  activeNavRef.current = activeNav;

  const interruptActiveResponse = useCallback(() => {
    activeRequestIdRef.current += 1;
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    isSendingRef.current = false;
    setIsSending(false);
  }, []);

  const activeLang = settings.responseLang || settings.recognitionLang || 'auto';

  const voice = useVoiceAssistant({
    character,
    autoSpeak: settings.autoSpeak,
    voiceEngine: settings.voiceEngine || 'studio-hd',
    muted: muted || callEnded,
    lang: activeLang,
    sensitivity: settings.waveformSensitivity,
    onFinalTranscript: (transcript) => {
      handleSendRef.current(
        transcript,
        true,
        activeNavRef.current === 'chat' ? 'chat' : 'voice',
      );
    },
    onAudioCaptured: (audioBase64, mimeType) =>
      handleVoiceAudioRef.current(audioBase64, mimeType),
  });

  const lastLearnAtRef = React.useRef(0);
  const learnTurnRef = React.useRef(0);

  const triggerSelfLearning = useCallback(
    (userMessage: string, assistantReply: string) => {
      learnTurnRef.current += 1;
      const turn = learnTurnRef.current;

      setLearningProfile((prev) => ({
        ...prev,
        totalInteractions: prev.totalInteractions + 1,
        knowledgePoints: prev.knowledgePoints + 2,
        lastUpdatedAt: Date.now(),
      }));

      if (!learningProfile.enabled) return;

      const hasExplicitLearningCue =
        /\b(remember|my name|i am|i'm|i like|i love|i prefer|i work|my job|my goal|always|never|urdu|english|shorter|longer|tone)\b/i.test(
          userMessage,
        );
      const now = Date.now();
      const cooldownOk = now - lastLearnAtRef.current >= 45_000;
      const shouldRunRemoteLearn =
        (hasExplicitLearningCue && cooldownOk) ||
        (turn % 5 === 0 && now - lastLearnAtRef.current >= 60_000);

      if (!shouldRunRemoteLearn) return;
      lastLearnAtRef.current = now;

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
    async (
      rawText: string,
      fromVoice = false,
      forceMode?: 'voice' | 'chat',
    ) => {
      const text = rawText.trim();
      if (!text || isSendingRef.current) return;

      if (callEnded) {
        setCallEnded(false);
      }

      const mode: 'voice' | 'chat' =
        forceMode ?? (activeNavRef.current === 'chat' ? 'chat' : 'voice');
      const isVoiceMode = mode === 'voice';
      const shouldSpeak = isVoiceMode && !muted && settings.autoSpeak;

      if (shouldSpeak) {
        voice.unlockAudio();
      } else {
        voice.stopSpeaking();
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

      const controller = new AbortController();
      activeAbortRef.current = controller;
      const reqId = ++activeRequestIdRef.current;
      isSendingRef.current = true;
      setIsSending(true);
      pushActivity(text, text, fromVoice || isVoiceMode ? 'chat' : 'search');

      let speechSeq = 0;
      let spokenCursor = 0;
      let queuedFirstSpeech = false;

      const flushReadySpeech = (partialText: string) => {
        if (!shouldSpeak) return;
        const normalized = partialText.trimStart();
        while (true) {
          const ready = extractReadySpeechChunk(
            normalized.slice(spokenCursor),
            !queuedFirstSpeech,
          );
          if (!ready) break;
          if (!speechSeq) {
            speechSeq = voice.startSpeechStream(false);
          }
          if (speechSeq > 0) {
            voice.enqueueSpeechSentence(ready.chunk, speechSeq);
            queuedFirstSpeech = true;
          }
          spokenCursor += ready.consumed;
        }
      };

      try {
        const finalReply = await streamChatMessage({
          message: text,
          model: settings.model,
          language: activeLang,
          history: historySnapshot,
          memories,
          character,
          activeSkills: activeSkillNames,
          userName: settings.userName,
          conciseForVoice: isVoiceMode,
          learningProfile,
          signal: controller.signal,
          onChunk: (partial) => {
            if (reqId !== activeRequestIdRef.current) return;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: partial } : m,
              ),
            );
            flushReadySpeech(partial);
          },
        });

        if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
          if (speechSeq > 0) voice.stopSpeaking();
          return;
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: finalReply } : m,
          ),
        );

        triggerSelfLearning(text, finalReply);

        if (shouldSpeak) {
          const remaining = finalReply.trimStart().slice(spokenCursor).trim();
          if (!speechSeq) {
            speechSeq = voice.startSpeechStream(false);
          }
          if (speechSeq > 0) {
            if (remaining) {
              voice.enqueueSpeechSentence(remaining, speechSeq);
            }
            voice.finishSpeechStream(speechSeq);
          }
        }
      } catch (err: unknown) {
        if (speechSeq > 0) voice.stopSpeaking();
        const aborted =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        if (aborted) {
          setMessages((prev) =>
            prev.filter((m) => !(m.id === assistantId && !m.text.trim())),
          );
          return;
        }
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
        if (activeRequestIdRef.current === reqId) {
          activeAbortRef.current = null;
          isSendingRef.current = false;
          setIsSending(false);
        }
      }
    },
    [
      callEnded,
      messages,
      settings.model,
      settings.userName,
      settings.autoSpeak,
      activeLang,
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
      if (isSendingRef.current) {
        interruptActiveResponse();
      }
      if (callEnded) {
        setCallEnded(false);
      }

      const isChatMode = activeNavRef.current === 'chat';
      const shouldSpeak = !isChatMode && !muted && settings.autoSpeak;

      if (shouldSpeak) {
        voice.unlockAudio();
      } else {
        voice.stopSpeaking();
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

      const controller = new AbortController();
      activeAbortRef.current = controller;
      const reqId = ++activeRequestIdRef.current;
      isSendingRef.current = true;
      setIsSending(true);

      let gotTranscript = false;
      let speechSeq = 0;
      let spokenCursor = 0;
      let queuedFirstSpeech = false;

      const flushReadySpeech = (partialText: string) => {
        if (!shouldSpeak) return;
        const normalized = partialText.trimStart();
        while (true) {
          const ready = extractReadySpeechChunk(
            normalized.slice(spokenCursor),
            !queuedFirstSpeech,
          );
          if (!ready) break;
          if (!speechSeq) {
            speechSeq = voice.startSpeechStream(false);
          }
          if (speechSeq > 0) {
            voice.enqueueSpeechSentence(ready.chunk, speechSeq);
            queuedFirstSpeech = true;
          }
          spokenCursor += ready.consumed;
        }
      };

      try {
        const result = await streamVoiceChat({
          audioBase64,
          mimeType,
          model: settings.model,
          language: activeLang,
          history: historySnapshot,
          memories,
          character,
          activeSkills: activeSkillNames,
          userName: settings.userName,
          conciseForVoice: !isChatMode,
          learningProfile,
          signal: controller.signal,
          onTranscript: (transcript) => {
            if (reqId !== activeRequestIdRef.current) return;
            gotTranscript = true;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === userId ? { ...m, text: transcript } : m,
              ),
            );
            pushActivity(transcript, transcript, 'chat');
          },
          onChunk: (partial) => {
            if (reqId !== activeRequestIdRef.current) return;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: partial } : m,
              ),
            );
            flushReadySpeech(partial);
          },
        });

        if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
          if (speechSeq > 0) voice.stopSpeaking();
          return true;
        }

        if (result.silent) {
          if (speechSeq > 0) voice.stopSpeaking();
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

        if (shouldSpeak) {
          const remaining = result.reply.trimStart().slice(spokenCursor).trim();
          if (!speechSeq) {
            speechSeq = voice.startSpeechStream(false);
          }
          if (speechSeq > 0) {
            if (remaining) {
              voice.enqueueSpeechSentence(remaining, speechSeq);
            }
            voice.finishSpeechStream(speechSeq);
          }
        }
        return true;
      } catch (err: unknown) {
        if (speechSeq > 0) voice.stopSpeaking();
        const aborted =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        if (aborted) {
          setMessages((prev) =>
            prev.filter((m) => {
              if (!gotTranscript && m.id === userId) return false;
              if (m.id === assistantId && !m.text.trim()) return false;
              return true;
            }),
          );
          return true;
        }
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
        if (activeRequestIdRef.current === reqId) {
          activeAbortRef.current = null;
          isSendingRef.current = false;
          setIsSending(false);
        }
      }
    },
    [
      callEnded,
      messages,
      settings.model,
      settings.userName,
      settings.autoSpeak,
      activeLang,
      memories,
      character,
      activeSkillNames,
      learningProfile,
      muted,
      pushActivity,
      triggerSelfLearning,
      interruptActiveResponse,
      voice,
    ],
  );

  handleVoiceAudioRef.current = handleVoiceAudio;

  const voiceState: VoiceState = callEnded
    ? 'ended'
    : muted
      ? 'muted'
      : isSending || voice.isTranscribing || voice.isPreparingSpeech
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
            : voice.isPreparingSpeech
              ? 'Preparing voice...'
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
    if (activeNav === 'home') {
      voice.unlockAudio();
      if (!settings.autoSpeak) {
        setSettings((prev) => ({ ...prev, autoSpeak: true }));
      }
    }
    if (voice.isListening) {
      voice.stopListening(false);
    } else if (!voice.isTranscribing) {
      interruptActiveResponse();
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
      interruptActiveResponse();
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

  const handleSelectNav = useCallback(
    (nav: NavSection) => {
      if (nav === 'chat') {
        voice.stopSpeaking();
      }
      setActiveNav(nav);
    },
    [voice],
  );

  const handleRunSkill = (skill: SkillItem) => {
    handleSelectNav('chat');
    void handleSendMessage(skill.quickPrompt, false, 'chat');
  };

  const handleSelectActivity = (act: ActivityItem) => {
    handleSelectNav('chat');
    void handleSendMessage(act.prompt, false, 'chat');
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
          onSelectNav={handleSelectNav}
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
              aria-label="Select Language"
              value={activeLang}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  recognitionLang: e.target.value,
                  responseLang: e.target.value,
                }))
              }
              className="h-8 px-2.5 rounded-lg bg-[#141925] border border-white/[0.08] text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((langOpt) => (
                <option key={langOpt.code} value={langOpt.code}>
                  {langOpt.code === 'auto'
                    ? 'Lang: Auto'
                    : `${langOpt.label} (${langOpt.nativeLabel})`}
                </option>
              ))}
            </select>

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
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite · Ultra-Fast</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite · Fast</option>
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
            </select>

            {activeNav === 'home' && (
              <button
                type="button"
                onClick={() =>
                  setSettings((prev) => ({ ...prev, autoSpeak: !prev.autoSpeak }))
                }
                title={settings.autoSpeak ? 'Disable spoken replies on Home' : 'Enable spoken replies on Home'}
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
            )}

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
                    onQuickSend={(text) => void handleSendMessage(text, true, 'voice')}
                    interimText={voice.interimText}
                  />
                </div>
              </div>
            ) : activeNav === 'chat' ? (
              <ChatView
                messages={messages}
                isSending={isSending}
                voiceState={voiceState}
                interimText={voice.interimText}
                onSendMessage={(text) => void handleSendMessage(text, false, 'chat')}
                onStopGenerating={interruptActiveResponse}
                onToggleMic={handleToggleMic}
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
                    activeLang === 'ur-PK'
                      ? `السلام علیکم ${settings.userName || 'Daniel'}، میں نووا ہوں۔ آج میں آپ کی کیا مدد کر سکتی ہوں؟`
                      : `Hello ${settings.userName || 'Daniel'}, I am NOVA AI. How can I help you today?`,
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
                onStartChat={() => handleSelectNav('chat')}
                onVoiceTalk={() => {
                  handleSelectNav('home');
                  setMuted(false);
                  setCallEnded(false);
                  interruptActiveResponse();
                  void voice.startListening(true);
                }}
                onChangeCharacter={() => handleSelectNav('character')}
                onExploreSkills={() => handleSelectNav('skills')}
                onSelectActivity={handleSelectActivity}
                onViewAllActivity={() => handleSelectNav('chat')}
                onNavigate={handleSelectNav}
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
                onClick={() => handleSelectNav(nav)}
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
