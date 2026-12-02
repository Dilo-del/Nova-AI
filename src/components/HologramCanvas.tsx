import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HOLOGRAM_THEMES } from '../data/defaults';
import type {
  CharacterConfig,
  HologramThemeId,
  PerformanceMode,
  VoiceState,
} from '../types';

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
  const [motionFrame, setMotionFrame] = useState({
    amp: 0,
    phase: 0,
    breath: 0,
  });

  const audioLevelRef = useRef(audioLevel);
  audioLevelRef.current = audioLevel;

  const palette = HOLOGRAM_THEMES[character.themeId];
  const isSpeaking = voiceState === 'speaking';
  const isListening = voiceState === 'listening';

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setMotionFrame({
        amp: isSpeaking ? 0.35 : 0,
        phase: 0,
        breath: 0,
      });
      return;
    }

    let rafId = 0;
    let smoothedAmp = 0;
    let lastRender = 0;
    const minIntervalMs = performanceMode === 'eco' ? 50 : 24;

    const tick = (now: number) => {
      if (now - lastRender >= minIntervalMs) {
        lastRender = now;
        const t = now * 0.001;
        const liveAudio = audioLevelRef.current;

        // Combine real PCM voice amplitude with a gentle natural vocal cadence
        // so the portrait stays visibly expressive through soft syllables too.
        const speakingFloor = isSpeaking
          ? 0.18 + Math.abs(Math.sin(t * 7.4)) * 0.16 + Math.abs(Math.cos(t * 11.2)) * 0.08
          : isListening
            ? Math.min(0.45, liveAudio * 0.55)
            : 0;

        const targetAmp = isSpeaking
          ? Math.min(1, Math.max(speakingFloor, liveAudio * 1.35))
          : speakingFloor;

        smoothedAmp += (targetAmp - smoothedAmp) * (targetAmp > smoothedAmp ? 0.42 : 0.2);

        setMotionFrame({
          amp: smoothedAmp,
          phase: t,
          breath: Math.sin(t * 1.8),
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isSpeaking, isListening, performanceMode]);

  const portraitTransform = useMemo(() => {
    const { amp, phase, breath } = motionFrame;
    if (voiceState === 'ended') {
      return 'translate3d(0px, 2px, 0) scale(0.96)';
    }
    if (isSpeaking) {
      const swayX = Math.sin(phase * 2.6) * (2.2 + amp * 3.4);
      const nodY =
        Math.sin(phase * 5.8) * (1.2 + amp * 3.2) - amp * 2.5 + breath * 1.2;
      const headTiltDeg = Math.sin(phase * 2.2) * (1.1 + amp * 2.1);
      const pulseScaleX = 1.035 + amp * 0.055;
      const pulseScaleY = 1.035 + amp * 0.068 + breath * 0.008;
      return `translate3d(${swayX.toFixed(2)}px, ${nodY.toFixed(2)}px, 0) rotate(${headTiltDeg.toFixed(2)}deg) scale(${pulseScaleX.toFixed(4)}, ${pulseScaleY.toFixed(4)})`;
    }
    if (isListening) {
      const leanScale = 1.02 + Math.min(0.04, amp * 0.05);
      return `translate3d(0px, ${(breath * 1.5).toFixed(2)}px, 0) scale(${leanScale.toFixed(4)})`;
    }
    // Gentle living idle breathing
    const idleY = breath * 2.2;
    const idleScale = 1.0 + (breath + 1) * 0.007;
    return `translate3d(0px, ${idleY.toFixed(2)}px, 0) scale(${idleScale.toFixed(4)})`;
  }, [motionFrame, voiceState, isSpeaking, isListening]);

  const reactiveBrightness = useMemo(() => {
    if (voiceState === 'ended') return 0.6;
    if (isSpeaking) {
      return 1.08 + motionFrame.amp * 0.24;
    }
    if (isListening) {
      return 1.06 + Math.min(0.18, motionFrame.amp * 0.2);
    }
    if (voiceState === 'thinking') return 1.08;
    return 1 + (motionFrame.breath + 1) * 0.018;
  }, [voiceState, isSpeaking, isListening, motionFrame]);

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
  const amp = motionFrame.amp;
  const mouthOpenRy = isSpeaking ? 1.8 + amp * 8.5 : 0;
  const mouthWidthRx = isSpeaking ? 7.5 + amp * 6.5 : 0;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {/* Subtle reactive studio backlight behind reticle */}
      <div
        className="absolute inset-6 rounded-full pointer-events-none transition-opacity duration-200"
        style={{
          background: `radial-gradient(circle, ${palette.glowRgba.replace(/0\.\d+/, isSpeaking ? (0.3 + amp * 0.28).toFixed(2) : '0.24')} 0%, transparent 72%)`,
          opacity:
            isListening || isSpeaking
              ? 0.98
              : voiceState === 'ended'
                ? 0.25
                : 0.65,
          transform: isSpeaking ? `scale(${(1 + amp * 0.08).toFixed(3)})` : undefined,
        }}
      />

      {/* Center Circular Companion Portrait */}
      <div
        className="relative z-10 rounded-full overflow-hidden border border-white/10 bg-[#050c10] transition-[box-shadow] duration-150"
        style={{
          width: size - apertureInset * 2,
          height: size - apertureInset * 2,
          transform: `translate3d(${tilt.x}px, ${tilt.y}px, 0)`,
          boxShadow: isSpeaking
            ? `0 0 ${(26 + amp * 26).toFixed(0)}px ${palette.glowRgba.replace(/0\.\d+/, (0.34 + amp * 0.28).toFixed(2))}`
            : isListening
              ? `0 0 28px ${palette.glowRgba.replace(/0\.\d+/, '0.28')}`
              : '0 0 18px rgba(0, 0, 0, 0.55)',
        }}
      >
        {/* Girl Portrait Image with expressive speaking motion */}
        <img
          src="/assets/aistudio/her-waves-ylpSr2Zz_5c83a259.webp"
          alt="NOVA AI Companion"
          draggable={false}
          className="w-full h-full object-cover object-[52%_20%] will-change-transform"
          style={{
            transform: portraitTransform,
            filter: `${THEME_IMAGE_FILTERS[character.themeId]} brightness(${reactiveBrightness.toFixed(3)}) saturate(${isSpeaking ? (1.1 + amp * 0.2).toFixed(2) : '1'})`,
          }}
        />

        {/* Living Speaking Shimmer & Vocal Articulation Waves inside the Girl Circle */}
        {isSpeaking && (
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 w-full h-full pointer-events-none mix-blend-screen"
            style={{ transform: portraitTransform }}
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="nova-vocal-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={palette.core} stopOpacity="0.92" />
                <stop offset="45%" stopColor={palette.mid} stopOpacity="0.48" />
                <stop offset="100%" stopColor={palette.outer} stopOpacity="0" />
              </radialGradient>
              <radialGradient id="nova-lip-core" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="55%" stopColor={palette.core} stopOpacity="0.65" />
                <stop offset="100%" stopColor={palette.mid} stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Expanding vocal ripples radiating from her face/throat contour */}
            <circle
              cx="111"
              cy="78"
              r={18 + ((motionFrame.phase * 38) % 44)}
              fill="none"
              stroke={palette.core}
              strokeWidth="1.2"
              strokeOpacity={Math.max(
                0,
                (1 - ((motionFrame.phase * 38) % 44) / 44) * (0.28 + amp * 0.42),
              )}
            />
            <circle
              cx="111"
              cy="78"
              r={18 + ((motionFrame.phase * 38 + 22) % 44)}
              fill="none"
              stroke={palette.mid}
              strokeWidth="1"
              strokeOpacity={Math.max(
                0,
                (1 - ((motionFrame.phase * 38 + 22) % 44) / 44) * (0.24 + amp * 0.36),
              )}
            />

            {/* Soft luminous aura brightening her face silhouette as she speaks */}
            <ellipse
              cx="111"
              cy="74"
              rx={16 + amp * 10}
              ry={20 + amp * 12}
              fill="url(#nova-vocal-glow)"
              opacity={0.25 + amp * 0.42}
            />

            {/* Articulating luminous mouth/voice resonance contour synced to syllables */}
            <ellipse
              cx="111.5"
              cy="79"
              rx={mouthWidthRx}
              ry={mouthOpenRy}
              fill="url(#nova-lip-core)"
              opacity={0.45 + amp * 0.55}
            />
            <path
              d={`M ${(111.5 - mouthWidthRx * 0.95).toFixed(1)} 79 Q 111.5 ${(79 - mouthOpenRy * 0.7).toFixed(1)} ${(111.5 + mouthWidthRx * 0.95).toFixed(1)} 79`}
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeOpacity={0.4 + amp * 0.55}
            />
            <path
              d={`M ${(111.5 - mouthWidthRx * 0.85).toFixed(1)} 79 Q 111.5 ${(79 + mouthOpenRy * 0.95).toFixed(1)} ${(111.5 + mouthWidthRx * 0.85).toFixed(1)} 79`}
              fill="none"
              stroke={palette.core}
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeOpacity={0.35 + amp * 0.6}
            />

            {/* Flowing throat/drapery light-wave shimmer */}
            <path
              d={`M 68 ${(124 + Math.sin(motionFrame.phase * 4.5) * (2 + amp * 4)).toFixed(1)} Q 104 ${(114 - amp * 8).toFixed(1)} 140 ${(122 + Math.cos(motionFrame.phase * 4.1) * (2 + amp * 4)).toFixed(1)}`}
              fill="none"
              stroke={palette.core}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity={0.14 + amp * 0.34}
            />
          </svg>
        )}

        {/* Inner Circle Live Speaking Wave Ring */}
        {isSpeaking && (
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            {Array.from({ length: 28 }).map((_, idx) => {
              const angle = (idx / 28) * Math.PI * 2;
              const wave =
                0.35 +
                0.65 *
                  Math.abs(
                    Math.sin(motionFrame.phase * 8.5 + idx * 0.65),
                  );
              const barLen = 2 + amp * 9.5 * wave;
              const rInner = 95.5 - barLen;
              const rOuter = 96.5;
              const x1 = 100 + Math.cos(angle) * rInner;
              const y1 = 100 + Math.sin(angle) * rInner;
              const x2 = 100 + Math.cos(angle) * rOuter;
              const y2 = 100 + Math.sin(angle) * rOuter;
              return (
                <line
                  key={idx}
                  x1={x1.toFixed(1)}
                  y1={y1.toFixed(1)}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  stroke={palette.core}
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeOpacity={(0.28 + amp * 0.62).toFixed(2)}
                />
              );
            })}
          </svg>
        )}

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
          strokeOpacity={isSpeaking ? (0.24 + amp * 0.3).toFixed(2) : '0.2'}
          strokeWidth={isSpeaking ? (1 + amp * 1.2).toFixed(2) : '1'}
        />
        <circle
          cx="200"
          cy="200"
          r="177"
          fill="none"
          stroke={palette.ringColor}
          strokeOpacity={
            isListening || isSpeaking ? (0.52 + amp * 0.35).toFixed(2) : '0.35'
          }
          strokeWidth={isSpeaking ? (1.4 + amp * 1.1).toFixed(2) : '1.25'}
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
              strokeOpacity={isSpeaking ? (0.36 + amp * 0.32).toFixed(2) : '0.32'}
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
            r={isSpeaking ? (2 + amp * 1.4).toFixed(1) : '2'}
            fill={palette.ringColor}
            opacity={isSpeaking ? (0.6 + amp * 0.35).toFixed(2) : '0.6'}
          />
        ))}
      </svg>
    </div>
  );
};
