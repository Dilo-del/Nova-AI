import React from 'react';
import { CheckCircle2, Cpu, RefreshCw, ShieldCheck, Trash2, Volume2 } from 'lucide-react';
import type { ServerHealthResponse } from '../../services/api';
import type { AppSettings, PerformanceMode } from '../../types';

interface SettingsViewProps {
  settings: AppSettings;
  serverHealth: ServerHealthResponse | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRefreshHealth: () => void;
  onResetAll: () => void;
}

const PERF_OPTIONS: Array<{
  id: PerformanceMode;
  title: string;
  desc: string;
}> = [
  {
    id: 'eco',
    title: 'Eco (4 GB RAM Optimized)',
    desc: 'Caps particle count, disables backdrop blur, 1x canvas scale.',
  },
  {
    id: 'balanced',
    title: 'Balanced',
    desc: 'Crisp holographic glow with smooth 60fps memory usage.',
  },
  {
    id: 'ultra',
    title: 'Ultra Glow',
    desc: 'Full bloom filters and high-DPI holographic rendering.',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  serverHealth,
  onUpdateSettings,
  onRefreshHealth,
  onResetAll,
}) => {
  return (
    <div
      className={`nova-panel ${
        settings.performanceMode !== 'eco' ? 'nova-panel-blur' : ''
      } rounded-2xl flex-1 h-full flex flex-col overflow-hidden`}
    >
      <div className="px-5 py-3.5 border-b border-sky-400/15">
        <h1 className="font-display text-lg font-bold text-white">Settings</h1>
        <p className="text-xs text-slate-300/80">
          Configure desktop performance, voice preferences, profile, and server AI status
        </p>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-5 space-y-5">
        {/* Profile & Voice */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#07102a]/85 border border-sky-400/20 p-4 space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Companion Profile
            </h2>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Your Name</label>
              <input
                type="text"
                value={settings.userName}
                onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                placeholder="Daniel"
                className="w-full h-9 px-3 rounded-lg bg-[#091536] border border-sky-400/25 focus:border-sky-400/70 text-sm text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Voice Recognition Language
              </label>
              <select
                value={settings.recognitionLang}
                onChange={(e) =>
                  onUpdateSettings({ recognitionLang: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg bg-[#091536] border border-sky-400/25 text-xs text-white focus:outline-none"
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
                <option value="de-DE">German</option>
                <option value="hi-IN">Hindi</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl bg-[#07102a]/85 border border-sky-400/20 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-sky-300" />
              <h2 className="font-display text-sm font-semibold text-white">
                Audio & Speech
              </h2>
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-xs font-medium text-white">
                  Auto-Speak Responses
                </div>
                <div className="text-[11px] text-slate-400">
                  Read NOVA&apos;s replies aloud automatically
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoSpeak}
                onClick={() =>
                  onUpdateSettings({ autoSpeak: !settings.autoSpeak })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  settings.autoSpeak ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.autoSpeak ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Waveform Sensitivity</span>
                <span className="font-mono-tabular">
                  {settings.waveformSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={settings.waveformSensitivity}
                onChange={(e) =>
                  onUpdateSettings({
                    waveformSensitivity: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-sky-400"
              />
            </div>
          </div>
        </div>

        {/* Performance Mode for Windows 4GB RAM */}
        <div className="rounded-2xl bg-[#07102a]/85 border border-sky-400/20 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Cpu className="w-4 h-4 text-sky-300" />
            <h2 className="font-display text-sm font-semibold text-white">
              Desktop Memory & Graphics Profile
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PERF_OPTIONS.map((opt) => {
              const active = settings.performanceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ performanceMode: opt.id })}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 border-sky-400/65 text-white'
                      : 'bg-[#091536]/80 border-sky-400/15 text-slate-300 hover:border-sky-400/40'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Server-side AI connection status & data reset */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#07102a]/85 border border-sky-400/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <span>Server-Side Gemini AI</span>
                    {serverHealth?.configured && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300/80 mt-0.5">
                    {serverHealth === null
                      ? 'Checking backend connection...'
                      : serverHealth.configured
                        ? `Connected (${settings.model}) · Key managed securely on server`
                        : 'Server running · Add GEMINI_API_KEY in Settings > Secrets'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshHealth}
                aria-label="Refresh server status"
                className="p-2 rounded-lg bg-[#091536] border border-sky-400/25 text-sky-300 hover:border-sky-400/60 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] text-slate-300 mb-1">
                AI Model (auto-falls back to Flash Lite if quota is reached)
              </label>
              <select
                value={settings.model || 'gemini-4-hydrogen'}
                onChange={(e) =>
                  onUpdateSettings({
                    model: e.target.value as AppSettings['model'],
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-[#091536] border border-sky-400/25 text-xs text-white focus:outline-none"
              >
                <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Default)</option>
                <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (High Quota)</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl bg-[#07102a]/85 border border-sky-400/20 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-white">
                Reset Local Workspace
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Restore default memories, character, and chat history
              </div>
            </div>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-medium text-rose-200 transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
