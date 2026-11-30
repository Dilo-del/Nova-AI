import React, { useEffect, useState } from 'react';
import type { VoiceState } from '../types';

interface AudioWaveformProps {
  voiceState: VoiceState;
  audioLevel: number;
  sensitivity?: number;
}

const BAR_COUNT = 38;

export const AudioWaveform: React.FC<AudioWaveformProps> = ({
  voiceState,
  audioLevel,
  sensitivity = 1,
}) => {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let rafId = 0;
    let last = 0;
    const loop = (now: number) => {
      if (now - last > 55) {
        last = now;
        setTick(now * 0.005);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const isActiveVoice = voiceState === 'listening' || voiceState === 'speaking';
  const energy =
    voiceState === 'ended' || voiceState === 'muted'
      ? 0.14
      : voiceState === 'speaking'
        ? 0.85
        : voiceState === 'listening'
          ? Math.max(0.35, Math.min(1, audioLevel * 1.3 * sensitivity))
          : voiceState === 'thinking'
            ? 0.55
            : 0.28;

  return (
    <div
      className="relative flex items-center justify-center gap-[5px] h-12 px-4 select-none"
      aria-hidden="true"
    >
      {/* Subtle horizontal glow line behind waveform */}
      <div
        className="absolute left-6 right-6 h-[2px] rounded-full opacity-60 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, #38bdf8 30%, #a855f7 70%, transparent 100%)',
        }}
      />

      {Array.from({ length: BAR_COUNT }).map((_, i) => {
        const norm = i / (BAR_COUNT - 1); // 0..1
        const centerDist = Math.abs(norm - 0.5) * 2; // 0 at center, 1 at edges
        const envelope = Math.pow(Math.max(0.08, 1 - centerDist * 0.92), 1.35);

        const wave =
          Math.abs(
            Math.sin(tick * (isActiveVoice ? 2.1 : 0.95) + i * 0.48) * 0.65 +
              Math.cos(tick * 1.4 - i * 0.27) * 0.35,
          );

        const heightPx = Math.round(4 + envelope * (6 + wave * 34 * energy));

        // Transition smoothly from cyan/blue on left-center to neon magenta/purple on right
        const bgColor =
          norm < 0.42
            ? 'linear-gradient(180deg, #67e8f9 0%, #2563eb 100%)'
            : norm < 0.62
              ? 'linear-gradient(180deg, #93c5fd 0%, #6366f1 100%)'
              : 'linear-gradient(180deg, #e879f9 0%, #9333ea 100%)';

        const glow =
          norm < 0.52
            ? '0 0 10px rgba(56, 189, 248, 0.75)'
            : '0 0 10px rgba(192, 38, 211, 0.75)';

        return (
          <span
            key={i}
            className="w-[4px] rounded-full transition-[height] duration-75 ease-out"
            style={{
              height: `${heightPx}px`,
              background: bgColor,
              boxShadow: glow,
              opacity: voiceState === 'ended' ? 0.35 : 0.92,
            }}
          />
        );
      })}
    </div>
  );
};
