import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import type { VoiceState } from '../types';

interface BottomControlsProps {
  voiceState: VoiceState;
  muted: boolean;
  onToggleMute: () => void;
  onToggleMic: () => void;
  onStopSpeaking: () => void;
  onEndOrRestartCall: () => void;
  onQuickSend: (text: string) => void;
  interimText?: string;
}

export const BottomControls: React.FC<BottomControlsProps> = ({
  voiceState,
  muted,
  onToggleMute,
  onToggleMic,
  onStopSpeaking,
  onEndOrRestartCall,
  onQuickSend,
  interimText,
}) => {
  const [quickInput, setQuickInput] = useState('');
  const isListening = voiceState === 'listening';
  const isSpeaking = voiceState === 'speaking';
  const isEnded = voiceState === 'ended';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickInput.trim();
    if (!trimmed) return;
    onQuickSend(trimmed);
    setQuickInput('');
  };

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col items-center gap-2.5 select-none">
      {interimText && (
        <div className="px-3.5 py-1 rounded-md bg-sky-500/10 border border-sky-400/30 text-xs text-sky-200 max-w-full truncate">
          {interimText}
        </div>
      )}

      {/* Executive Command Dock */}
      <form
        onSubmit={handleSubmit}
        className="w-full flex items-center gap-2 p-2 rounded-xl bg-[#111622] border border-white/[0.1] focus-within:border-sky-400/50 transition-colors"
      >
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={isListening ? 'Stop listening and send' : 'Speak to NOVA'}
          className={`h-9 px-3.5 rounded-lg flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
            isListening
              ? 'bg-sky-500 text-slate-950 font-semibold'
              : 'bg-[#192133] hover:bg-[#212b42] text-slate-100 border border-white/[0.08]'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span>{isListening ? 'Send Voice' : 'Speak'}</span>
        </button>

        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder="Ask NOVA anything, or click Speak..."
          className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none px-2 min-w-0"
          aria-label="Ask NOVA"
        />

        {isSpeaking && (
          <button
            type="button"
            onClick={onStopSpeaking}
            title="Stop speaking"
            aria-label="Stop speaking"
            className="h-9 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Square className="w-3 h-3 fill-current" />
            <span className="hidden sm:inline">Stop</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute microphone & audio' : 'Mute microphone & audio'}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`h-9 px-2.5 rounded-lg flex items-center justify-center gap-1.5 border text-xs font-medium transition-colors cursor-pointer shrink-0 ${
            muted
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
              : 'bg-[#161c2a] border-white/[0.08] text-slate-300 hover:text-white'
          }`}
        >
          {muted ? (
            <>
              <MicOff className="w-4 h-4" />
              <span className="hidden sm:inline">Unmute</span>
            </>
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onEndOrRestartCall}
          title={isEnded ? 'Reconnect session' : 'Pause session'}
          aria-label={isEnded ? 'Reconnect session' : 'End session'}
          className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
            isEnded
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              : 'bg-[#161c2a] border-white/[0.08] text-slate-300 hover:text-rose-300 hover:border-rose-400/40'
          }`}
        >
          {isEnded ? <Phone className="w-4 h-4" /> : <PhoneOff className="w-4 h-4" />}
        </button>

        <button
          type="submit"
          disabled={!quickInput.trim()}
          aria-label="Send message"
          className="h-9 px-3.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-35 disabled:hover:bg-sky-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};
