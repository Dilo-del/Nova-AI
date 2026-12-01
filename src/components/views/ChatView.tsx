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
import type { ChatMessage, VoiceState } from '../../types';

interface ChatViewProps {
  messages: ChatMessage[];
  isSending: boolean;
  voiceState: VoiceState;
  autoSpeak: boolean;
  interimText: string;
  onSendMessage: (text: string) => void;
  onSpeakMessage: (text: string) => void;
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
  onSendMessage,
  onSpeakMessage,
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
    const title = msg.text.split(/[.!?\n]/)[0].slice(0, 48).trim() || 'Saved Insight';
    onSaveMemory(title, msg.text.slice(0, 260));
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  return (
    <div className="nova-panel rounded-xl flex-1 h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-base font-semibold text-white">
            Conversation
          </h1>
          <p className="text-xs text-slate-400">
            Streaming Gemini responses with your active memories and skills
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              autoSpeak
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-[#141925] border-white/[0.08] text-slate-300'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{autoSpeak ? 'Voice On' : 'Voice Off'}</span>
          </button>

          <button
            type="button"
            onClick={onClearChat}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#141925] border border-white/[0.08] text-slate-300 hover:text-rose-300 hover:border-rose-400/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="nova-scroll flex-1 overflow-y-auto px-6 py-5 space-y-4"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <h2 className="font-display text-lg font-semibold text-white">
              How can I help today?
            </h2>
            <p className="text-sm text-slate-400 mt-1 mb-5">
              Type a question or use your microphone. Replies stream immediately and can be spoken aloud.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="nova-action-btn px-3.5 py-2.5 rounded-lg text-xs text-left text-slate-200 cursor-pointer"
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
                  className={`max-w-[78%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#1D3557] border border-sky-400/25 text-white'
                      : msg.error
                        ? 'bg-rose-950/50 border border-rose-400/35 text-rose-100'
                        : 'bg-[#151A26] border border-white/[0.08] text-slate-100'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  <div className="mt-2 flex items-center justify-between gap-4 text-[11px] text-slate-400">
                    <span className="font-mono-tabular">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <div className="flex items-center gap-3">
                      {!isUser && msg.error && prevUserMsg && (
                        <button
                          type="button"
                          disabled={isSending}
                          onClick={() => onSendMessage(prevUserMsg.text)}
                          className="inline-flex items-center gap-1 text-rose-200 hover:text-white disabled:opacity-45 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Retry</span>
                        </button>
                      )}
                      {!isUser && !msg.error && msg.text && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSpeakMessage(msg.text)}
                            className="inline-flex items-center gap-1 text-slate-300 hover:text-sky-300 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Speak</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookmark(msg)}
                            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            <span>{savedIds[msg.id] ? 'Saved' : 'Save Memory'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {isSending && messages[messages.length - 1]?.role === 'user' && (
          <div className="flex justify-start">
            <div className="rounded-xl px-4 py-3 bg-[#151A26] border border-white/[0.08] text-xs text-slate-300">
              NOVA is responding...
            </div>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-white/[0.08] bg-[#0C0F16]"
      >
        {interimText && (
          <div className="mb-2 text-xs text-sky-300 px-1 truncate">
            {interimText}
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={voiceState === 'listening' ? 'Stop voice input' : 'Start voice input'}
            className={`w-10 h-10 rounded-lg flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
              voiceState === 'listening'
                ? 'bg-sky-500 border-sky-400 text-slate-950'
                : 'bg-[#151A26] border-white/[0.09] text-slate-300 hover:text-white'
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
            className="flex-1 h-10 px-3.5 rounded-lg bg-[#151A26] border border-white/[0.09] focus:border-sky-400/50 text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!input.trim() || isSending}
            className="h-10 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-35 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </div>
  );
};
