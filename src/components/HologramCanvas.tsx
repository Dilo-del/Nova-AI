import React, { useEffect, useMemo, useRef } from 'react';
import { HOLOGRAM_THEMES } from '../data/defaults';
import type { CharacterConfig, PerformanceMode, VoiceState } from '../types';

interface HologramCanvasProps {
  character: CharacterConfig;
  voiceState: VoiceState;
  audioLevel: number;
  performanceMode: PerformanceMode;
  size?: number;
}

interface Particle {
  bx: number;
  by: number;
  bz: number;
  size: number;
  tone: 0 | 1 | 2 | 3; // 0=core white-cyan, 1=mid, 2=outer deep, 3=accent violet
  alpha: number;
  phase: number;
  region: 'face' | 'mouth' | 'eye' | 'hair' | 'body' | 'aura';
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createGlowSprite(color: string, size = 28): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, color);
  grad.addColorStop(0.65, `${color}55`);
  grad.addColorStop(1, `${color}00`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function generatePortraitParticles(
  count: number,
  hairStyle: CharacterConfig['hairStyle'],
): Particle[] {
  const rand = seededRandom(4219);
  const particles: Particle[] = [];

  const push = (
    bx: number,
    by: number,
    bz: number,
    size: number,
    tone: 0 | 1 | 2 | 3,
    alpha: number,
    region: Particle['region'],
  ) => {
    particles.push({
      bx,
      by,
      bz,
      size,
      tone,
      alpha,
      phase: rand() * Math.PI * 2,
      region,
    });
  };

  // Allocate proportions so silhouette is unmistakable and balanced
  const faceCount = Math.floor(count * 0.34);
  const featureCount = Math.floor(count * 0.12);
  const hairCount = Math.floor(count * 0.3);
  const bodyCount = Math.floor(count * 0.18);
  const auraCount = Math.max(40, count - faceCount - featureCount - hairCount - bodyCount);

  // 1. Sculpted Female Face & Cranium (y: -0.52 top of head to +0.08 chin)
  for (let i = 0; i < faceCount; i++) {
    const u = rand() * 2 - 1; // vertical -1..1
    const theta = (rand() - 0.5) * Math.PI * 1.18; // front hemisphere slightly angled
    // Taper jaw below cheek level
    const jawTaper = u > 0.15 ? 1 - (u - 0.15) * 0.52 : 1 - Math.abs(u) * 0.12;
    const rx = 0.245 * jawTaper;
    const ry = 0.32;
    const rz = 0.24 * (u > 0.2 ? 0.85 : 1);

    let x = Math.sin(theta) * Math.sqrt(Math.max(0.05, 1 - u * u * 0.72)) * rx;
    const y = -0.22 + u * ry;
    let z = Math.cos(theta) * Math.sqrt(Math.max(0.05, 1 - u * u * 0.72)) * rz;

    // Cheekbone & nose relief
    const cheekHighlight = Math.exp(-Math.pow((u - 0.05) * 4.5, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.11) * 9, 2));
    z += cheekHighlight * 0.032;

    // Slight gaze angle toward viewer's right (like reference portrait)
    const rim = Math.abs(Math.sin(theta));
    const tone: 0 | 1 | 2 | 3 =
      rim > 0.74 || cheekHighlight > 0.45
        ? 0
        : rand() > 0.92
          ? 3
          : rand() > 0.45
            ? 1
            : 2;

    x += (rand() - 0.5) * 0.012;
    push(x, y, z, 1.3 + rand() * 1.6, tone, 0.58 + rim * 0.38, 'face');
  }

  // 2. Facial Features: Brows, Serene Eyes, Nose Bridge, Sculpted Lips
  for (let i = 0; i < featureCount; i++) {
    const pick = rand();
    if (pick < 0.24) {
      // Nose bridge & tip
      const t = rand();
      const x = (rand() - 0.5) * (0.022 + t * 0.024);
      const y = -0.27 + t * 0.14;
      const z = 0.235 + Math.sin(t * Math.PI * 0.7) * 0.045;
      push(x, y, z, 1.5 + rand() * 1.4, 0, 0.88, 'face');
    } else if (pick < 0.56) {
      // Eyes & arched brows (serene downward-looking almond eyes like reference)
      const side = rand() < 0.5 ? -1 : 1;
      const isBrow = rand() < 0.32;
      const t = rand() * 2 - 1;
      const ex = side * (0.088 + t * 0.036);
      const ey = isBrow
        ? -0.305 + t * t * 0.014 - 0.01 * (1 - t * t)
        : -0.252 + (1 - t * t) * 0.012 * (rand() < 0.5 ? -1 : 0.7);
      const ez = 0.218 - Math.abs(t) * 0.018;
      push(ex, ey, ez, 1.4 + rand() * 1.3, 0, 0.92, 'eye');
    } else {
      // Sculpted upper & lower lips
      const t = (rand() - 0.5) * 2;
      const isUpper = rand() < 0.5;
      const lx = t * 0.068;
      const cupid = isUpper ? -Math.cos(t * Math.PI * 1.6) * 0.008 : (1 - t * t) * 0.016;
      const ly = -0.072 + (isUpper ? -0.006 : 0.01) + cupid;
      const lz = 0.228 + (1 - Math.abs(t)) * 0.022;
      push(lx, ly, lz, 1.5 + rand() * 1.4, isUpper ? 0 : 1, 0.9, 'mouth');
    }
  }

  // 3. Neck, Collarbones & Graceful Shoulders
  for (let i = 0; i < bodyCount; i++) {
    const isNeck = rand() < 0.34;
    if (isNeck) {
      const t = rand(); // 0 top neck -> 1 base
      const angle = (rand() - 0.5) * Math.PI * 1.1;
      const r = 0.115 + t * 0.038;
      const x = Math.sin(angle) * r;
      const y = 0.05 + t * 0.22;
      const z = Math.cos(angle) * r * 0.88 - 0.03;
      const tone: 0 | 1 | 2 | 3 = Math.abs(Math.sin(angle)) > 0.65 ? 0 : rand() > 0.5 ? 1 : 2;
      push(x, y, z, 1.3 + rand() * 1.6, tone, 0.62 + rand() * 0.3, 'body');
    } else {
      // Sloping shoulders & upper bust fading gracefully downward
      const side = rand() * 2 - 1;
      const depthT = rand();
      const y = 0.24 + depthT * 0.34;
      const maxW = 0.22 + Math.pow(depthT, 0.65) * 0.44;
      const x = side * maxW * (0.4 + rand() * 0.6);
      const shoulderCurve = Math.abs(x) * 0.22;
      const finalY = y + shoulderCurve;
      const z = (rand() - 0.35) * 0.24 * (1 - Math.abs(side) * 0.35);
      const edgeBright = Math.abs(x) / maxW > 0.8 || depthT < 0.18;
      const tone: 0 | 1 | 2 | 3 = edgeBright ? 0 : rand() > 0.88 ? 3 : rand() > 0.45 ? 1 : 2;
      const fadeBottom = Math.max(0.15, 1 - depthT * 0.78);
      push(x, finalY, z, 1.3 + rand() * 1.8, tone, (0.45 + rand() * 0.45) * fadeBottom, 'body');
    }
  }

  // 4. Flowing Particle Hair (matches reference cascading wave on viewer's left!)
  for (let i = 0; i < hairCount; i++) {
    const strand = rand();
    if (hairStyle === 'flowing-wave') {
      if (strand < 0.68) {
        // Lush cascading wave sweeping across crown and flowing down viewer's left shoulder
        const t = rand(); // 0=crown -> 1=shoulder tip
        const wave = Math.sin(t * Math.PI * 3.1 + rand() * 0.5) * (0.045 + t * 0.05);
        const x = -0.05 - Math.pow(t, 0.75) * 0.36 + wave + (rand() - 0.5) * 0.11;
        const y = -0.54 + t * 1.04 + (rand() - 0.5) * 0.045;
        const z = -0.05 + Math.sin(t * Math.PI) * 0.18 + (rand() - 0.5) * 0.14;
        const tone: 0 | 1 | 2 | 3 = rand() < 0.38 ? 0 : rand() < 0.82 ? 1 : rand() < 0.93 ? 2 : 3;
        push(x, y, z, 1.5 + rand() * 2.2, tone, 0.55 + rand() * 0.45, 'hair');
      } else {
        // Crown & gentle right-side silhouette halo
        const angle = -Math.PI * 0.9 + rand() * Math.PI * 1.45;
        const r = 0.255 + rand() * 0.095;
        const x = Math.cos(angle) * r;
        const y = -0.28 + Math.sin(angle) * (r * 1.18) + (rand() > 0.5 ? rand() * 0.18 : 0);
        const z = (rand() - 0.55) * 0.22;
        const tone: 0 | 1 | 2 | 3 = rand() < 0.35 ? 0 : rand() < 0.85 ? 1 : 3;
        push(x, y, z, 1.4 + rand() * 2.0, tone, 0.48 + rand() * 0.42, 'hair');
      }
    } else if (hairStyle === 'sleek-bob') {
      const side = rand() < 0.5 ? -1 : 1;
      const t = rand();
      const x = side * (0.21 + Math.sin(t * Math.PI) * 0.08 + (rand() - 0.5) * 0.05);
      const y = -0.52 + t * 0.62;
      const z = (rand() - 0.5) * 0.22;
      const tone: 0 | 1 | 2 | 3 = rand() < 0.35 ? 0 : rand() < 0.85 ? 1 : 3;
      push(x, y, z, 1.5 + rand() * 1.9, tone, 0.55 + rand() * 0.4, 'hair');
    } else {
      // Celestial crown: upward luminous halo strands & swept hair
      const t = rand();
      const angle = rand() * Math.PI * 2;
      const r = 0.27 + t * 0.17;
      const x = Math.cos(angle) * r;
      const y = -0.34 + Math.sin(angle) * r * 0.95 - t * 0.09;
      const z = Math.sin(angle * 2) * 0.14;
      const tone: 0 | 1 | 2 | 3 = rand() < 0.45 ? 0 : rand() < 0.8 ? 1 : 3;
      push(x, y, z, 1.4 + rand() * 2.2, tone, 0.5 + rand() * 0.45, 'hair');
    }
  }

  // 5. Floating Ambient Stardust Particles inside HUD sphere
  for (let i = 0; i < auraCount; i++) {
    const angle = rand() * Math.PI * 2;
    const rad = 0.32 + rand() * 0.42;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad * 0.92 - 0.04;
    const z = (rand() - 0.5) * 0.38;
    const tone: 0 | 1 | 2 | 3 = rand() < 0.25 ? 0 : rand() < 0.72 ? 1 : 3;
    push(x, y, z, 1.1 + rand() * 1.9, tone, 0.28 + rand() * 0.55, 'aura');
  }

  return particles;
}

export const HologramCanvas: React.FC<HologramCanvasProps> = ({
  character,
  voiceState,
  audioLevel,
  performanceMode,
  size = 390,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });
  const voiceRef = useRef({ voiceState, audioLevel });
  voiceRef.current = { voiceState, audioLevel };

  const palette = HOLOGRAM_THEMES[character.themeId];

  const particleCount = useMemo(() => {
    const base =
      character.particleDensity === 'low'
        ? 1450
        : character.particleDensity === 'high'
          ? 3400
          : 2350;
    return performanceMode === 'eco' ? Math.min(base, 1450) : base;
  }, [character.particleDensity, performanceMode]);

  const particles = useMemo(
    () => generatePortraitParticles(particleCount, character.hairStyle),
    [particleCount, character.hairStyle],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const dpr = performanceMode === 'eco' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const sprites = [
      createGlowSprite(palette.core, 26),
      createGlowSprite(palette.mid, 26),
      createGlowSprite(palette.outer, 26),
      createGlowSprite(palette.accent, 26),
    ];

    let rafId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const t = (now - startTime) * 0.001;
      const { voiceState: vs, audioLevel: lvl } = voiceRef.current;
      const speakingAmp =
        vs === 'speaking'
          ? 0.45 + 0.45 * Math.abs(Math.sin(t * 9.5) * Math.cos(t * 4.3))
          : vs === 'listening'
            ? Math.max(0.18, lvl)
            : vs === 'thinking'
              ? 0.32 + 0.16 * Math.sin(t * 5.2)
              : 0.06;

      // Smooth pointer parallax
      pointerRef.current.cx += (pointerRef.current.tx - pointerRef.current.cx) * 0.06;
      pointerRef.current.cy += (pointerRef.current.ty - pointerRef.current.cy) * 0.06;

      // Subtle hologram head turn (slightly angled right like reference + gentle hover)
      const yaw = -0.2 + Math.sin(t * 0.7) * 0.065 + pointerRef.current.cx * 0.18;
      const pitch = 0.04 + Math.sin(t * 0.5) * 0.03 + pointerRef.current.cy * 0.12;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      // Soft inner hologram bloom
      const cx = size / 2;
      const cy = size / 2 + size * 0.03;
      const scale = size * 0.62;

      const bgGrad = ctx.createRadialGradient(cx, cy - size * 0.05, 8, cx, cy, size * 0.44);
      bgGrad.addColorStop(0, palette.glowRgba);
      bgGrad.addColorStop(0.5, 'rgba(30, 64, 175, 0.16)');
      bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = 'lighter';

      const breatheY = Math.sin(t * 1.4) * 0.008;
      const energyBoost = vs === 'ended' ? 0.35 : 1 + speakingAmp * 0.25;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        let x = p.bx;
        let y = p.by + breatheY;
        let z = p.bz;

        if (p.region === 'hair') {
          const sway = Math.sin(t * 1.9 + p.phase + y * 3.5) * (0.012 + speakingAmp * 0.016);
          x += sway;
          z += Math.cos(t * 1.5 + p.phase) * 0.009;
        } else if (p.region === 'aura') {
          const orbit = t * 0.35 + p.phase;
          x += Math.cos(orbit) * 0.018;
          y += Math.sin(orbit * 1.2) * 0.018;
        } else if (p.region === 'mouth' && (vs === 'speaking' || vs === 'listening')) {
          y += Math.sin(t * 14 + p.phase) * speakingAmp * 0.012;
        }

        // Rotate Y then X
        const rx = x * cosY + z * sinY;
        const rz1 = -x * sinY + z * cosY;
        const ry = y * cosP - rz1 * sinP;
        const rz = y * sinP + rz1 * cosP;

        const persp = 1.65 / (1.65 - rz * 0.65);
        const sx = cx + rx * scale * persp;
        const sy = cy + ry * scale * persp;

        // Clip cleanly inside the circular HUD aperture
        const dx = sx - size / 2;
        const dy = sy - size / 2;
        if (dx * dx + dy * dy > (size * 0.455) * (size * 0.455)) continue;

        const twinkle = 0.72 + 0.28 * Math.sin(t * 2.8 + p.phase);
        const alpha = Math.min(1, p.alpha * twinkle * energyBoost * (0.65 + (rz + 0.3) * 0.7));
        if (alpha <= 0.04) continue;

        const drawSize = p.size * persp * (1 + speakingAmp * 0.14) * 3.1;
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[p.tone], sx - drawSize * 0.5, sy - drawSize * 0.5, drawSize, drawSize);
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [particles, palette, size, performanceMode]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current.tx = nx;
    pointerRef.current.ty = ny;
  };

  const handleMouseLeave = () => {
    pointerRef.current.tx = 0;
    pointerRef.current.ty = 0;
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      {/* Ambient neon blue/purple halo behind HUD */}
      <div
        className="absolute inset-4 rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${palette.glowRgba} 0%, rgba(139, 92, 246, 0.22) 52%, transparent 74%)`,
          filter: performanceMode === 'eco' ? 'none' : 'blur(18px)',
        }}
      />

      {/* Circular Glowing HUD SVG */}
      <svg
        viewBox="0 0 400 400"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="hud-rim-glow" cx="50%" cy="50%" r="50%">
            <stop offset="78%" stopColor={palette.ringColor} stopOpacity="0" />
            <stop offset="93%" stopColor={palette.ringColor} stopOpacity="0.45" />
            <stop offset="100%" stopColor={palette.accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="200" cy="200" r="190" fill="url(#hud-rim-glow)" />

        {/* Outer bright double-arc ring */}
        <circle
          cx="200"
          cy="200"
          r="182"
          fill="none"
          stroke={palette.ringColor}
          strokeOpacity="0.42"
          strokeWidth="1.5"
        />
        <circle
          cx="200"
          cy="200"
          r="176"
          fill="none"
          stroke={palette.ringColor}
          strokeOpacity="0.72"
          strokeWidth="2.2"
          strokeDasharray="110 38 72 42"
        />

        {/* Rotating Precision Tick Ring */}
        {character.hudStyle !== 'minimal' && (
          <g className="animate-hud-slow origin-center" style={{ transformOrigin: '200px 200px' }}>
            <circle
              cx="200"
              cy="200"
              r="164"
              fill="none"
              stroke={palette.ringColor}
              strokeOpacity="0.65"
              strokeWidth={character.hudStyle === 'precision-ticks' ? '7' : '2.5'}
              strokeDasharray={
                character.hudStyle === 'precision-ticks' ? '2 7.5' : '64 26 24 26'
              }
            />
          </g>
        )}

        {/* Inner counter-rotating calibration ring */}
        <g className="animate-hud-reverse origin-center" style={{ transformOrigin: '200px 200px' }}>
          <circle
            cx="200"
            cy="200"
            r="152"
            fill="none"
            stroke={palette.accent}
            strokeOpacity="0.38"
            strokeWidth="1.2"
            strokeDasharray="36 18 10 18"
          />
        </g>

        {/* Cardinal Glowing Nodes */}
        {[
          [200, 18],
          [382, 200],
          [200, 382],
          [18, 200],
        ].map(([nx, ny], idx) => (
          <g key={idx}>
            <circle cx={nx} cy={ny} r="6" fill={palette.ringColor} opacity="0.35" />
            <circle cx={nx} cy={ny} r="2.6" fill="#e0f7ff" />
          </g>
        ))}
      </svg>

      {/* Holographic Particle Canvas */}
      <canvas
        ref={canvasRef}
        className="relative z-10 w-full h-full rounded-full"
        aria-label="NOVA AI Holographic Companion"
      />
    </div>
  );
};
