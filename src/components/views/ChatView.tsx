import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { MarkdownMessage } from '../MarkdownMessage';
import type { ChatMessage, VoiceState } from '../../types';

interface ChatViewProps {
  messages: ChatMessage[];
  isSending: boolean;
  voiceState: VoiceState;
  interimText: string;
  onSendMessage: (text: string) => void;
  onStopGenerating: () => void;
  onToggleMic: () => void;
  onSaveMemory: (title: string, content: string) => void;
  onClearChat: () => void;
}

const SUGGESTED_PROMPTS = [
  'Explain quantum computing with a clear example',
  'Write a clean Python script to organize files',
  'Compare React vs Next.js in a structured table',
  'Help me plan my focus tasks today',
];

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  isSending,
  voiceState,
  interimText,
  onSendMessage,
  onStopGenerating,
  onToggleMic,
  onSaveMemory,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [input]);

  const submitCurrentInput = () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCurrentInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitCurrentInput();
    }
  };

  const handleBookmark = (msg: ChatMessage) => {
    const title =
      msg.text.replace(/[#*`>]/g, '').split(/[.!?\n]/)[0].slice(0, 48).trim() ||
      'Saved Insight';
    onSaveMemory(title, msg.text.slice(0, 260));
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const handleCopy = (msg: ChatMessage) => {
    void navigator.clipboard?.writeText(msg.text).then(() => {
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === msg.id ? null : curr));
      }, 1600);
    });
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
            Text-only Gemini &amp; ChatGPT style responses with rich formatting and code
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#141925] border border-white/[0.08] text-sky-300 whitespace-nowrap">
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>Text Mode</span>
          </div>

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
        className="nova-scroll flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5 text-sky-300" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              What would you like to explore?
            </h2>
            <p className="text-sm text-slate-400 mt-1 mb-5">
              Ask any question for detailed text, tables, step-by-step explanations, or code. For spoken voice replies, talk on the Home screen.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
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
            const isLastAssistant = !isUser && idx === messages.length - 1;
            const prevUserMsg =
              !isUser && idx > 0
                ? [...messages.slice(0, idx)]
                    .reverse()
                    .find((m) => m.role === 'user')
                : undefined;

            if (isUser) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[82%] sm:max-w-[74%] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-relaxed bg-[#1D3557] border border-sky-400/25 text-white">
                    <div dir="auto" className="whitespace-pre-wrap">
                      {msg.text}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-3 justify-start">
                <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                </div>

                <div
                  className={`flex-1 min-w-0 max-w-[90%] rounded-xl px-4 py-3 ${
                    msg.error
                      ? 'bg-rose-950/50 border border-rose-400/35 text-rose-100 text-sm'
                      : 'bg-[#131824] border border-white/[0.08] text-slate-100'
                  }`}
                >
                  {msg.error ? (
                    <div className="whitespace-pre-wrap text-sm">{msg.text}</div>
                  ) : msg.text ? (
                    <MarkdownMessage text={msg.text} />
                  ) : (
                    <div className="text-xs text-slate-400">Thinking...</div>
                  )}

                  {(msg.text || msg.error) && (
                    <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex items-center justify-between gap-4 text-[11px] text-slate-400">
                      <span className="font-mono-tabular">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      <div className="flex items-center gap-3">
                        {msg.error && prevUserMsg && (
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

                        {!msg.error && msg.text && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg)}
                              className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-300">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            {isLastAssistant && !isSending && prevUserMsg && (
                              <button
                                type="button"
                                onClick={() => onSendMessage(prevUserMsg.text)}
                                className="inline-flex items-center gap-1 text-slate-300 hover:text-sky-300 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Regenerate</span>
                              </button>
                            )}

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
                  )}
                </div>
              </div>
            );
          })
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
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={voiceState === 'listening' ? 'Stop voice input' : 'Start voice input'}
            title="Dictate into text chat"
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

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message NOVA AI... (Enter to send, Shift+Enter for new line)"
            className="flex-1 min-h-[40px] max-h-[136px] py-2.5 px-3.5 rounded-lg bg-[#151A26] border border-white/[0.09] focus:border-sky-400/50 text-sm text-white placeholder:text-slate-500 focus:outline-none resize-none nova-scroll leading-snug"
          />

          {isSending ? (
            <button
              type="button"
              onClick={onStopGenerating}
              className="h-10 px-4 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="h-10 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-35 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
