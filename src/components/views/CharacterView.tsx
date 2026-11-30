import React from 'react';
import { Volume2 } from 'lucide-react';
import { HOLOGRAM_THEMES, PERSONALITY_PRESETS } from '../../data/defaults';
import type {
  CharacterConfig,
  HairStyleId,
  HologramThemeId,
  HudRingStyle,
  PerformanceMode,
  VoiceState,
} from '../../types';
import { HologramCanvas } from '../HologramCanvas';

interface CharacterViewProps {
  character: CharacterConfig;
  voiceState: VoiceState;
  audioLevel: number;
  performanceMode: PerformanceMode;
  availableVoices: SpeechSynthesisVoice[];
  onChangeCharacter: (patch: Partial<CharacterConfig>) => void;
  onTestVoice: () => void;
}

const HAIR_OPTIONS: Array<{ id: HairStyleId; label: string }> = [
  { id: 'flowing-wave', label: 'Flowing Wave' },
  { id: 'sleek-bob', label: 'Sleek Bob' },
  { id: 'celestial-crown', label: 'Celestial Crown' },
];

const HUD_OPTIONS: Array<{ id: HudRingStyle; label: string }> = [
  { id: 'precision-ticks', label: 'Precision Ticks' },
  { id: 'orbital-arcs', label: 'Orbital Arcs' },
  { id: 'minimal', label: 'Minimal' },
];

const DENSITY_OPTIONS: Array<{ id: CharacterConfig['particleDensity']; label: string }> = [
  { id: 'low', label: 'Light (4GB RAM)' },
  { id: 'medium', label: 'Balanced' },
  { id: 'high', label: 'High Detail' },
];

export const CharacterView: React.FC<CharacterViewProps> = ({
  character,
  voiceState,
  audioLevel,
  performanceMode,
  availableVoices,
  onChangeCharacter,
  onTestVoice,
}) => {
  return (
    <div
      className={`nova-panel ${
        performanceMode !== 'eco' ? 'nova-panel-blur' : ''
      } rounded-2xl flex-1 h-full flex flex-col overflow-hidden`}
    >
      <div className="px-5 py-3.5 border-b border-sky-400/15">
        <h1 className="font-display text-lg font-bold text-white">
          Character & Hologram Studio
        </h1>
        <p className="text-xs text-slate-300/80">
          Customize NOVA&apos;s particle aura, silhouette, HUD geometry, personality, and spoken voice
        </p>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Live Hologram Preview */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center py-2">
          <HologramCanvas
            character={character}
            voiceState={voiceState}
            audioLevel={audioLevel}
            performanceMode={performanceMode}
            size={280}
          />
          <div className="mt-2 font-display text-lg font-bold text-white">
            {character.name}
          </div>
          <div className="text-xs text-sky-300">
            {HOLOGRAM_THEMES[character.themeId].label} · {HAIR_OPTIONS.find((h) => h.id === character.hairStyle)?.label}
          </div>
        </div>

        {/* Customization Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* Hologram Color Theme */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              Hologram Particle Palette
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(Object.keys(HOLOGRAM_THEMES) as HologramThemeId[]).map((id) => {
                const theme = HOLOGRAM_THEMES[id];
                const active = character.themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeCharacter({ themeId: id })}
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border text-xs transition-all cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-300 text-white'
                        : 'bg-[#07102a]/80 border-sky-400/20 text-slate-300 hover:border-sky-400/45'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-white/40"
                      style={{
                        background: `linear-gradient(135deg, ${theme.core}, ${theme.mid}, ${theme.accent})`,
                      }}
                    />
                    <span className="truncate w-full text-center text-[11px]">
                      {theme.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hair Style & HUD Style */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Hair Silhouette
              </label>
              <div className="flex flex-col gap-1.5">
                {HAIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCharacter({ hairStyle: opt.id })}
                    className={`px-3 py-2 rounded-lg text-xs font-medium text-left border transition-colors cursor-pointer ${
                      character.hairStyle === opt.id
                        ? 'bg-sky-500/25 border-sky-400/60 text-white'
                        : 'bg-[#07102a]/75 border-sky-400/15 text-slate-300 hover:border-sky-400/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Circular HUD Ring
              </label>
              <div className="flex flex-col gap-1.5">
                {HUD_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCharacter({ hudStyle: opt.id })}
                    className={`px-3 py-2 rounded-lg text-xs font-medium text-left border transition-colors cursor-pointer ${
                      character.hudStyle === opt.id
                        ? 'bg-sky-500/25 border-sky-400/60 text-white'
                        : 'bg-[#07102a]/75 border-sky-400/15 text-slate-300 hover:border-sky-400/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Particle Density & Personality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Particle Density
              </label>
              <div className="flex gap-1.5">
                {DENSITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCharacter({ particleDensity: opt.id })}
                    className={`flex-1 py-2 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      character.particleDensity === opt.id
                        ? 'bg-sky-500/25 border-sky-400/60 text-white'
                        : 'bg-[#07102a]/75 border-sky-400/15 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Personality Mode
              </label>
              <select
                value={
                  PERSONALITY_PRESETS.find((p) => p.personality === character.personality)
                    ?.label || PERSONALITY_PRESETS[0].label
                }
                onChange={(e) => {
                  const found = PERSONALITY_PRESETS.find((p) => p.label === e.target.value);
                  if (found) {
                    onChangeCharacter({
                      personality: found.personality,
                      voiceStyle: found.voiceStyle,
                    });
                  }
                }}
                className="w-full h-9 px-3 rounded-lg bg-[#091536] border border-sky-400/25 text-xs text-white focus:outline-none"
              >
                {PERSONALITY_PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Voice Selection & Rate/Pitch */}
          <div className="rounded-xl bg-[#07102a]/80 border border-sky-400/20 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Voice Synthesis</span>
              <button
                type="button"
                onClick={onTestVoice}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-xs text-sky-200 hover:bg-sky-500/30 transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Test Voice</span>
              </button>
            </div>

            {availableVoices.length > 0 && (
              <select
                value={character.voiceName}
                onChange={(e) => onChangeCharacter({ voiceName: e.target.value })}
                className="w-full h-8 px-2.5 rounded-lg bg-[#091536] border border-sky-400/20 text-xs text-slate-100 focus:outline-none"
              >
                <option value="">Auto-select clearest English voice</option>
                {availableVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Speed</span>
                  <span className="font-mono-tabular">{character.speechRate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.75"
                  max="1.35"
                  step="0.05"
                  value={character.speechRate}
                  onChange={(e) =>
                    onChangeCharacter({ speechRate: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Pitch</span>
                  <span className="font-mono-tabular">{character.speechPitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.75"
                  max="1.35"
                  step="0.05"
                  value={character.speechPitch}
                  onChange={(e) =>
                    onChangeCharacter({ speechPitch: parseFloat(e.target.value) })
                  }
                  className="w-full accent-purple-400"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
