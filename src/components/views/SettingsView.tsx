import React from 'react';
import { CheckCircle2, Cpu, RefreshCw, ShieldCheck, Trash2, Volume2 } from 'lucide-react';
import { LANGUAGE_OPTIONS } from '../../data/defaults';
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
    desc: 'Caps particle count and disables extra effects.',
  },
  {
    id: 'balanced',
    title: 'Balanced',
    desc: 'Crisp studio presence with light memory footprint.',
  },
  {
    id: 'ultra',
    title: 'High Detail',
    desc: 'Maximum particle resolution and high-DPI canvas.',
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
    <div className="nova-panel rounded-xl flex-1 h-full flex flex-col overflow-hidden">
      <div className="px-6 py-4 border-b border-white/[0.08]">
        <h1 className="font-display text-base font-semibold text-white">Settings</h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure AI speed, voice engine, desktop memory usage, and profile preferences
        </p>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="nova-surface-elevated rounded-xl p-4 space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Workspace Profile
            </h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Your Name</label>
              <input
                type="text"
                value={settings.userName}
                onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                placeholder="Daniel"
                className="w-full h-9 px-3 rounded-lg bg-[#0C0F16] border border-white/[0.1] focus:border-sky-400/60 text-sm text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Voice &amp; Reply Language
              </label>
              <select
                value={settings.responseLang || settings.recognitionLang || 'auto'}
                onChange={(e) =>
                  onUpdateSettings({
                    recognitionLang: e.target.value,
                    responseLang: e.target.value,
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-[#0C0F16] border border-white/[0.1] text-xs text-white focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((langOpt) => (
                  <option key={langOpt.code} value={langOpt.code}>
                    {langOpt.label} · {langOpt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="nova-surface-elevated rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-sky-400" />
              <h2 className="font-display text-sm font-semibold text-white">
                Voice Output &amp; Latency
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
                className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  settings.autoSpeak ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    settings.autoSpeak ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Voice Engine
              </label>
              <select
                value={settings.voiceEngine || 'studio-hd'}
                onChange={(e) =>
                  onUpdateSettings({
                    voiceEngine: e.target.value as AppSettings['voiceEngine'],
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-[#0C0F16] border border-white/[0.1] text-xs text-white focus:outline-none"
              >
                <option value="studio-hd">Studio HD Voice (Natural Gemini Audio)</option>
                <option value="instant-browser">Instant System Voice (0ms Delay)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Performance Mode */}
        <div className="nova-surface-elevated rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <Cpu className="w-4 h-4 text-sky-400" />
            <h2 className="font-display text-sm font-semibold text-white">
              Desktop Memory Profile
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
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/15 border-sky-400/50 text-white'
                      : 'bg-[#0C0F16] border-white/[0.08] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Server AI & Reset */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="nova-surface-elevated rounded-xl p-4 space-y-3">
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
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {serverHealth === null
                      ? 'Checking backend connection...'
                      : serverHealth.configured
                        ? `Connected (${settings.model}) · Key secured on server`
                        : 'Server active · Add GEMINI_API_KEY in Settings > Secrets'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshHealth}
                aria-label="Refresh server status"
                className="p-2 rounded-lg bg-[#0C0F16] border border-white/[0.1] text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Response Model
              </label>
              <select
                value={settings.model || 'gemini-3.5-flash-lite'}
                onChange={(e) =>
                  onUpdateSettings({
                    model: e.target.value as AppSettings['model'],
                  })
                }
                className="w-full h-9 px-3 rounded-lg bg-[#0C0F16] border border-white/[0.1] text-xs text-white focus:outline-none"
              >
                <option value="gemini-3.5-flash-lite">
                  Gemini 3.5 Flash Lite (Ultra-Fast & Reliable)
                </option>
                <option value="gemini-3.1-flash-lite">
                  Gemini 3.1 Flash Lite (Fast)
                </option>
                <option value="gemini-4-hydrogen">
                  Gemini 4 Hydrogen (Low-Latency Reasoning)
                </option>
              </select>
            </div>
          </div>

          <div className="nova-surface-elevated rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-white">
                Reset Workspace Data
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Restore default memories, character, and chat history
              </div>
            </div>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-medium text-rose-200 transition-colors cursor-pointer shrink-0"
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
