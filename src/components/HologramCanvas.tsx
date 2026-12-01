import React, { useMemo, useState } from 'react';
import { HOLOGRAM_THEMES } from '../data/defaults';
import type { CharacterConfig, HologramThemeId, PerformanceMode, VoiceState } from '../types';

interface HologramCanvasProps {
  character: CharacterConfig;
  voiceState: VoiceState;
  audioLevel: number;
  performanceMode: PerformanceMode;
  size?: number;
}

const THEME_IMAGE_FILTERS: Record<HologramThemeId, string> = {
  'cyber-cyan': 'hue-rotate(0deg) saturate(1.08)',
  'neon-violet': 'hue-rotate(85deg) saturate(1.22)',
  'aurora-teal': 'hue-rotate(-18deg) saturate(1.12)',
  'solar-gold': 'hue-rotate(195deg) saturate(1.25) brightness(1.05)',
  'crimson-pulse': 'hue-rotate(155deg) saturate(1.3)',
};

export const HologramCanvas: React.FC<HologramCanvasProps> = ({
  character,
  voiceState,
  audioLevel,
  performanceMode,
  size = 390,
}) => {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const palette = HOLOGRAM_THEMES[character.themeId];

  const reactiveScale = useMemo(() => {
    if (voiceState === 'ended') return 0.97;
    if (voiceState === 'speaking') return 1.025 + Math.min(0.035, audioLevel * 0.04);
    if (voiceState === 'listening') return 1.015 + Math.min(0.04, audioLevel * 0.045);
    if (voiceState === 'thinking') return 1.01;
    return 1;
  }, [voiceState, audioLevel]);

  const reactiveBrightness = useMemo(() => {
    if (voiceState === 'ended') return 0.6;
    if (voiceState === 'speaking' || voiceState === 'listening') {
      return 1.06 + Math.min(0.18, audioLevel * 0.22);
    }
    if (voiceState === 'thinking') return 1.08;
    return 1;
  }, [voiceState, audioLevel]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (performanceMode === 'eco') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({ x: nx * 4, y: ny * 4 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const apertureInset = Math.round(size * 0.105);

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {/* Subtle reactive studio backlight behind reticle */}
      <div
        className="absolute inset-6 rounded-full pointer-events-none transition-opacity duration-300"
        style={{
          background: `radial-gradient(circle, ${palette.glowRgba.replace(/0\.\d+/, '0.24')} 0%, transparent 72%)`,
          opacity:
            voiceState === 'listening' || voiceState === 'speaking'
              ? 0.95
              : voiceState === 'ended'
                ? 0.25
                : 0.65,
        }}
      />

      {/* Center Circular Companion Portrait */}
      <div
        className="relative z-10 rounded-full overflow-hidden border border-white/10 bg-[#050c10] transition-transform duration-150 ease-out"
        style={{
          width: size - apertureInset * 2,
          height: size - apertureInset * 2,
          transform: `translate3d(${tilt.x}px, ${tilt.y}px, 0) scale(${reactiveScale})`,
          boxShadow:
            voiceState === 'listening' || voiceState === 'speaking'
              ? `0 0 28px ${palette.glowRgba.replace(/0\.\d+/, '0.28')}`
              : '0 0 18px rgba(0, 0, 0, 0.55)',
        }}
      >
        <img
          src="/assets/aistudio/her-waves-ylpSr2Zz_5c83a259.webp"
          alt="NOVA AI Companion"
          draggable={false}
          className="w-full h-full object-cover object-[52%_20%] transition-[filter] duration-150"
          style={{
            filter: `${THEME_IMAGE_FILTERS[character.themeId]} brightness(${reactiveBrightness})`,
          }}
        />
        {/* Soft circular edge vignette */}
        <div
          className="absolute inset-0 pointer-events-none rounded-full"
          style={{
            background:
              'radial-gradient(circle, transparent 54%, rgba(9, 11, 16, 0.78) 100%)',
          }}
        />
      </div>

      {/* Precision Hairline Reticle SVG */}
      <svg
        viewBox="0 0 400 400"
        className="absolute inset-0 z-20 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <circle
          cx="200"
          cy="200"
          r="186"
          fill="none"
          stroke={palette.ringColor}
          strokeOpacity="0.2"
          strokeWidth="1"
        />
        <circle
          cx="200"
          cy="200"
          r="177"
          fill="none"
          stroke={palette.ringColor}
          strokeOpacity={
            voiceState === 'listening' || voiceState === 'speaking' ? '0.58' : '0.35'
          }
          strokeWidth="1.25"
          strokeDasharray="115 36 78 40"
        />

        {character.hudStyle !== 'minimal' && (
          <g
            className="animate-hud-slow origin-center"
            style={{ transformOrigin: '200px 200px' }}
          >
            <circle
              cx="200"
              cy="200"
              r="164"
              fill="none"
              stroke={palette.ringColor}
              strokeOpacity="0.32"
              strokeWidth={character.hudStyle === 'precision-ticks' ? '5' : '1.5'}
              strokeDasharray={
                character.hudStyle === 'precision-ticks'
                  ? '1.5 8'
                  : '64 26 24 26'
              }
            />
          </g>
        )}

        <g
          className="animate-hud-reverse origin-center"
          style={{ transformOrigin: '200px 200px' }}
        >
          <circle
            cx="200"
            cy="200"
            r="153"
            fill="none"
            stroke="#94a3b8"
            strokeOpacity="0.22"
            strokeWidth="1"
            strokeDasharray="36 18 12 18"
          />
        </g>

        {[
          [200, 14],
          [386, 200],
          [200, 386],
          [14, 200],
        ].map(([nx, ny], idx) => (
          <circle
            key={idx}
            cx={nx}
            cy={ny}
            r="2"
            fill={palette.ringColor}
            opacity="0.6"
          />
        ))}
      </svg>
    </div>
  );
};
