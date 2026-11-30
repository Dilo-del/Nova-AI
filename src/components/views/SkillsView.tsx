import React from 'react';
import { Play, Zap } from 'lucide-react';
import type { PerformanceMode, SkillItem } from '../../types';

interface SkillsViewProps {
  skills: SkillItem[];
  performanceMode: PerformanceMode;
  onToggleSkill: (id: string) => void;
  onRunSkill: (skill: SkillItem) => void;
}

export const SkillsView: React.FC<SkillsViewProps> = ({
  skills,
  performanceMode,
  onToggleSkill,
  onRunSkill,
}) => {
  const enabledCount = skills.filter((s) => s.enabled).length;

  return (
    <div
      className={`nova-panel ${
        performanceMode !== 'eco' ? 'nova-panel-blur' : ''
      } rounded-2xl flex-1 h-full flex flex-col overflow-hidden`}
    >
      <div className="px-5 py-3.5 border-b border-sky-400/15 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-lg font-bold text-white">
            NOVA Skills Dashboard
          </h1>
          <p className="text-xs text-slate-300/80">
            Enable specialized companion capabilities or launch any skill directly into chat
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-sky-300 shrink-0">
          {enabledCount} / {skills.length} Active
        </div>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5 content-start">
        {skills.map((skill) => (
          <div
            key={skill.id}
            className={`rounded-2xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
              skill.enabled
                ? 'bg-[#081333]/90 border-sky-400/35'
                : 'bg-[#060c22]/70 border-slate-700/50 opacity-75'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-sky-300 font-medium mb-0.5">
                    {skill.category}
                  </div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    {skill.name}
                  </h2>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={skill.enabled}
                  onClick={() => onToggleSkill(skill.id)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                    skill.enabled ? 'bg-sky-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      skill.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <p className="text-xs text-slate-300/85 mt-2 leading-relaxed">
                {skill.description}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-sky-400/10">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Zap className="w-3 h-3 text-amber-300" />
                <span>{skill.enabled ? 'Included in Gemini context' : 'Disabled'}</span>
              </span>
              <button
                type="button"
                onClick={() => onRunSkill(skill)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-medium text-sky-100 transition-colors cursor-pointer"
              >
                <Play className="w-3 h-3" />
                <span>Run</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
