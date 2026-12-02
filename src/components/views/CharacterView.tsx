import React from 'react';
import { Volume2 } from 'lucide-react';
import {
  GEMINI_TTS_MODELS,
  GEMINI_VOICE_OPTIONS,
  HOLOGRAM_THEMES,
  PERSONALITY_PRESETS,
} from '../../data/defaults';
import type {
  CharacterConfig,
  GeminiTtsModelId,
  GeminiVoiceName,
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
    <div className="nova-panel rounded-xl flex-1 h-full flex flex-col overflow-hidden">
      <div className="px-6 py-4 border-b border-white/[0.08]">
        <h1 className="font-display text-base font-semibold text-white">
          Character &amp; Voice Studio
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Customize NOVA&apos;s visual theme, personality, HD voice persona, and speaking style
        </p>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Live Hologram Preview */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center py-2">
          <HologramCanvas
            character={character}
            voiceState={voiceState}
            audioLevel={audioLevel}
            performanceMode={performanceMode}
            size={270}
          />
          <div className="mt-2 font-display text-base font-semibold text-white">
            {character.name}
          </div>
          <div className="text-xs text-slate-400">
            {HOLOGRAM_THEMES[character.themeId].label} · {HAIR_OPTIONS.find((h) => h.id === character.hairStyle)?.label}
          </div>
        </div>

        {/* Customization Controls */}
        <div className="lg:col-span-7 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-2">
              Presence Palette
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
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/15 border-sky-400/60 text-white'
                        : 'bg-[#151A26] border-white/[0.08] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-white/30"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Silhouette Style
              </label>
              <div className="flex flex-col gap-1.5">
                {HAIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCharacter({ hairStyle: opt.id })}
                    className={`px-3 py-2 rounded-lg text-xs font-medium text-left border transition-colors cursor-pointer ${
                      character.hairStyle === opt.id
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-[#151A26] border-white/[0.08] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Reticle Style
              </label>
              <div className="flex flex-col gap-1.5">
                {HUD_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCharacter({ hudStyle: opt.id })}
                    className={`px-3 py-2 rounded-lg text-xs font-medium text-left border transition-colors cursor-pointer ${
                      character.hudStyle === opt.id
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-[#151A26] border-white/[0.08] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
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
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-[#151A26] border-white/[0.08] text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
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
                className="w-full h-9 px-3 rounded-lg bg-[#151A26] border border-white/[0.1] text-xs text-white focus:outline-none"
              >
                {PERSONALITY_PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="nova-surface rounded-xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white">
                Voice Persona &amp; Speech Clarity
              </span>
              <button
                type="button"
                onClick={onTestVoice}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-xs font-medium text-sky-300 hover:bg-sky-500/25 transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Test Voice</span>
              </button>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1.5">
                Speaking Voice Model
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-3">
                {GEMINI_TTS_MODELS.map((m) => {
                  const active =
                    (character.ttsModel || 'gemini-3.8-flash-tts') === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onChangeCharacter({
                          ttsModel: m.id as GeminiTtsModelId,
                        })
                      }
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/15 border-sky-400/50 text-white'
                          : 'bg-[#151A26] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="text-xs font-medium">{m.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {m.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <label className="block text-[11px] text-slate-400 mb-1.5">
                AI Voice Persona
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {GEMINI_VOICE_OPTIONS.map((v) => {
                  const active = (character.ttsVoice || 'Zephyr') === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        onChangeCharacter({ ttsVoice: v.id as GeminiVoiceName })
                      }
                      className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/15 border-sky-400/50 text-white'
                          : 'bg-[#151A26] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="text-xs font-medium">{v.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {v.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-3">
              <div>
                <div className="text-xs font-medium text-white">
                  Vocal Clarity Filter
                </div>
                <div className="text-[11px] text-slate-400">
                  Reduces low-end rumble and levels volume for clear laptop speech
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={character.voiceBoost !== false}
                onClick={() =>
                  onChangeCharacter({
                    voiceBoost: character.voiceBoost === false,
                  })
                }
                className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  character.voiceBoost !== false ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    character.voiceBoost !== false
                      ? 'translate-x-5'
                      : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {availableVoices.length > 0 && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  System Voice (Instant Mode &amp; Offline Fallback)
                </label>
                <select
                  value={character.voiceName}
                  onChange={(e) => onChangeCharacter({ voiceName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#151A26] border border-white/[0.1] text-xs text-slate-100 focus:outline-none"
                >
                  <option value="">Auto-select clearest voice for language</option>
                  {availableVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Speaking Rate</span>
                  <span className="font-mono-tabular">{character.speechRate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.65"
                  max="1.20"
                  step="0.02"
                  value={character.speechRate}
                  onChange={(e) =>
                    onChangeCharacter({ speechRate: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>System Voice Pitch</span>
                  <span className="font-mono-tabular">{character.speechPitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.85"
                  max="1.15"
                  step="0.02"
                  value={character.speechPitch}
                  onChange={(e) =>
                    onChangeCharacter({ speechPitch: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
