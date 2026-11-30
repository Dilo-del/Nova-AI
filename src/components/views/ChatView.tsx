import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChatMessage, PerformanceMode, VoiceState } from '../../types';

interface ChatViewProps {
  messages: ChatMessage[];
  isSending: boolean;
  voiceState: VoiceState;
  autoSpeak: boolean;
  interimText: string;
  performanceMode: PerformanceMode;
  onSendMessage: (text: string) => void;
  onToggleMic: () => void;
  onToggleAutoSpeak: () => void;
  onSaveMemory: (title: string, content: string) => void;
  onClearChat: () => void;
}

const SUGGESTED_PROMPTS = [
  'Explain AI in simple words',
  'Give me 3 YouTube story ideas',
  'Summarize latest desktop AI trends',
  'Help me plan my focus tasks today',
];

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  isSending,
  voiceState,
  autoSpeak,
  interimText,
  performanceMode,
  onSendMessage,
  onToggleMic,
  onToggleAutoSpeak,
  onSaveMemory,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleBookmark = (msg: ChatMessage) => {
    const title = msg.text.split(/[.!?\n]/)[0].slice(0, 48).trim() || 'Saved Chat Insight';
    onSaveMemory(title, msg.text.slice(0, 260));
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  return (
    <div
      className={`nova-panel ${
        performanceMode !== 'eco' ? 'nova-panel-blur' : ''
      } rounded-2xl flex-1 h-full flex flex-col overflow-hidden`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-sky-400/15">
        <div>
          <h1 className="font-display text-lg font-bold text-white">
            Conversation with NOVA AI
          </h1>
          <p className="text-xs text-slate-300/80">
            Powered by Gemini AI with your personal memories and active skills
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              autoSpeak
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                : 'bg-slate-900/60 border-slate-700 text-slate-300'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{autoSpeak ? 'Voice On' : 'Voice Off'}</span>
          </button>

          <button
            type="button"
            onClick={onClearChat}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900/60 border border-sky-400/20 text-slate-300 hover:text-rose-300 hover:border-rose-400/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="nova-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center mb-3 text-sky-300 font-display font-bold text-lg">
              N
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              Start a conversation
            </h2>
            <p className="text-sm text-slate-300/80 mt-1 mb-5">
              Ask anything by typing or using your microphone. NOVA remembers your preferences and speaks back naturally.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="nova-action-btn px-3.5 py-2.5 rounded-xl text-xs text-left text-slate-100 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const prevUserMsg =
              msg.error && idx > 0
                ? [...messages.slice(0, idx)]
                    .reverse()
                    .find((m) => m.role === 'user')
                : undefined;
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-gradient-to-br from-blue-600/85 to-sky-500/80 border border-sky-300/40 text-white'
                      : msg.error
                        ? 'bg-rose-950/60 border border-rose-400/45 text-rose-100'
                        : 'bg-[#0b173d]/90 border border-sky-400/25 text-slate-100'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  <div className="mt-2 flex items-center justify-between gap-4 text-[11px] text-slate-300/70">
                    <span className="font-mono-tabular">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {!isUser && msg.error && prevUserMsg && (
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => onSendMessage(prevUserMsg.text)}
                        className="inline-flex items-center gap-1 text-rose-200 hover:text-white disabled:opacity-45 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                    {!isUser && !msg.error && (
                      <button
                        type="button"
                        onClick={() => handleBookmark(msg)}
                        className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>{savedIds[msg.id] ? 'Saved to Memory' : 'Save Memory'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-3 bg-[#0b173d]/90 border border-sky-400/25 text-sm text-sky-200">
              NOVA is thinking...
            </div>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-sky-400/15 bg-[#060d24]/70"
      >
        {interimText && (
          <div className="mb-2 text-xs text-cyan-300 px-2 truncate">
            Listening: “{interimText}”
          </div>
        )}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={voiceState === 'listening' ? 'Stop voice input' : 'Start voice input'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all shrink-0 cursor-pointer ${
              voiceState === 'listening'
                ? 'bg-cyan-500 border-cyan-300 text-white shadow-[0_0_16px_rgba(34,211,238,0.65)]'
                : 'bg-[#0b173d] border-sky-400/30 text-sky-300 hover:border-sky-300'
            }`}
          >
            {voiceState === 'listening' ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message NOVA AI..."
            className="flex-1 h-10 px-4 rounded-xl bg-[#09122d] border border-sky-400/25 focus:border-sky-400/65 text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!input.trim() || isSending}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-40 text-white text-sm font-medium flex items-center gap-2 transition-all cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </div>
  );
};
