import React, { useState } from 'react';
import { AudioLines, Mic, MicOff, Phone, PhoneOff, Send } from 'lucide-react';
import type { VoiceState } from '../types';

interface BottomControlsProps {
  voiceState: VoiceState;
  muted: boolean;
  onToggleMute: () => void;
  onToggleMic: () => void;
  onEndOrRestartCall: () => void;
  onQuickSend: (text: string) => void;
  interimText?: string;
}

export const BottomControls: React.FC<BottomControlsProps> = ({
  voiceState,
  muted,
  onToggleMute,
  onToggleMic,
  onEndOrRestartCall,
  onQuickSend,
  interimText,
}) => {
  const [quickInput, setQuickInput] = useState('');
  const isListening = voiceState === 'listening';
  const isEnded = voiceState === 'ended';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    onQuickSend(trimmed);
    setQuickInput('');
  };

  return (
    <div className="relative flex flex-col items-center w-full max-w-[540px] mx-auto select-none">
      {/* Interim transcript or quick ask bar */}
      {interimText ? (
        <div className="mb-2.5 px-4 py-1.5 rounded-full bg-sky-950/85 border border-cyan-400/50 text-xs text-cyan-100 max-w-full truncate shadow-[0_0_16px_rgba(34,211,238,0.25)]">
          {interimText}
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mb-2.5 flex items-center gap-2 w-full max-w-[400px] px-3 py-1.5 rounded-full bg-[#09122d]/85 border border-sky-400/25 focus-within:border-sky-400/65 transition-colors"
        >
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Ask NOVA anything or tap mic to speak..."
            className="flex-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none px-1.5"
            aria-label="Ask NOVA"
          />
          <button
            type="submit"
            disabled={!quickInput.trim()}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-sky-500/80 hover:bg-sky-400 disabled:opacity-35 disabled:hover:bg-sky-500/80 text-white transition-colors shrink-0"
            aria-label="Send message"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Glowing elliptical neon blue/purple platform rings + controls */}
      <div className="relative flex items-center justify-center w-full py-3">
        <svg
          viewBox="0 0 520 130"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="platform-grad-1" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.15" />
              <stop offset="35%" stopColor="#38bdf8" stopOpacity="0.85" />
              <stop offset="65%" stopColor="#a855f7" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#c026d3" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id="platform-grad-2" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#60a5fa" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <ellipse
            cx="260"
            cy="68"
            rx="240"
            ry="52"
            fill="none"
            stroke="url(#platform-grad-1)"
            strokeWidth="2.5"
          />
          <ellipse
            cx="260"
            cy="68"
            rx="212"
            ry="42"
            fill="none"
            stroke="url(#platform-grad-2)"
            strokeWidth="1.5"
            strokeDasharray="18 10 42 12"
          />
          <ellipse
            cx="260"
            cy="72"
            rx="168"
            ry="32"
            fill="none"
            stroke="#38bdf8"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
        </svg>

        <div className="relative z-10 flex items-center justify-center gap-4 sm:gap-5">
          {/* Left: Mute button */}
          <button
            type="button"
            onClick={onToggleMute}
            className={`flex items-center gap-2.5 px-5 py-2.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              muted
                ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.3)]'
                : 'bg-[#0b173d]/90 border border-sky-400/40 text-slate-100 hover:border-sky-300 shadow-[0_0_18px_rgba(14,165,233,0.22)]'
            }`}
          >
            {muted ? (
              <MicOff className="w-4 h-4 text-amber-300" />
            ) : (
              <AudioLines className="w-4 h-4 text-sky-300" />
            )}
            <span>{muted ? 'Unmute' : 'Mute'}</span>
          </button>

          {/* Center: Prominent Glowing Microphone Button */}
          <button
            type="button"
            onClick={onToggleMic}
            disabled={isEnded}
            aria-label={isListening ? 'Stop listening' : 'Start voice input'}
            className={`relative w-[72px] h-[72px] rounded-full flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 disabled:opacity-45 disabled:hover:scale-100 cursor-pointer shrink-0 ${
              isListening
                ? 'bg-gradient-to-b from-cyan-300 via-sky-500 to-blue-600 shadow-[0_0_34px_rgba(34,211,238,0.88)]'
                : 'bg-gradient-to-b from-sky-400 via-blue-600 to-indigo-700 shadow-[0_0_26px_rgba(56,189,248,0.65)]'
            }`}
          >
            <span
              className="absolute -inset-2 rounded-full border-2 border-cyan-300/60 pointer-events-none"
              style={{
                boxShadow: isListening
                  ? '0 0 22px rgba(34, 211, 238, 0.8), inset 0 0 12px rgba(255,255,255,0.4)'
                  : '0 0 14px rgba(56, 189, 248, 0.4)',
              }}
            />
            <Mic className="w-8 h-8 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]" />
          </button>

          {/* Right: End Call / Reconnect */}
          <button
            type="button"
            onClick={onEndOrRestartCall}
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-full text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isEnded
                ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30 shadow-[0_0_18px_rgba(16,185,129,0.28)]'
                : 'bg-[#0b173d]/90 border border-sky-400/35 text-slate-100 hover:border-rose-400/70 shadow-[0_0_18px_rgba(14,165,233,0.18)]'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                isEnded ? 'bg-emerald-500' : 'bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.75)]'
              }`}
            >
              {isEnded ? (
                <Phone className="w-3.5 h-3.5 text-white" />
              ) : (
                <PhoneOff className="w-3.5 h-3.5 text-white" />
              )}
            </span>
            <span>{isEnded ? 'Reconnect' : 'End Call'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
