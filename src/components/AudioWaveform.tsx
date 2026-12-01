import React, { useEffect, useState } from 'react';
import type { VoiceState } from '../types';

interface AudioWaveformProps {
  voiceState: VoiceState;
  audioLevel: number;
  sensitivity?: number;
}

const BAR_COUNT = 30;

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
      ? 0.08
      : voiceState === 'speaking'
        ? Math.max(0.38, Math.min(1, audioLevel * 1.4 + 0.25))
        : voiceState === 'listening'
          ? Math.max(0.28, Math.min(1, audioLevel * 1.3 * sensitivity))
          : voiceState === 'thinking'
            ? 0.48
            : 0.16;

  return (
    <div
      className="flex items-center justify-center gap-[4px] h-9 px-4 select-none"
      aria-hidden="true"
    >
      {Array.from({ length: BAR_COUNT }).map((_, i) => {
        const norm = i / (BAR_COUNT - 1);
        const centerDist = Math.abs(norm - 0.5) * 2;
        const envelope = Math.pow(Math.max(0.1, 1 - centerDist * 0.9), 1.35);

        const wave = Math.abs(
          Math.sin(tick * (isActiveVoice ? 2.1 : 0.9) + i * 0.48) * 0.65 +
            Math.cos(tick * 1.4 - i * 0.28) * 0.35,
        );

        const heightPx = Math.round(3 + envelope * (4 + wave * 24 * energy));

        return (
          <span
            key={i}
            className="w-[3px] rounded-full transition-[height] duration-75 ease-out"
            style={{
              height: `${heightPx}px`,
              backgroundColor: isActiveVoice ? '#38BDF8' : '#64748B',
              opacity: voiceState === 'ended' ? 0.25 : isActiveVoice ? 0.9 : 0.45,
            }}
          />
        );
      })}
    </div>
  );
};
