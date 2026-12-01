import React from 'react';
import { Play, Sparkles, Trash2, Zap } from 'lucide-react';
import type { PerformanceMode, SkillItem } from '../../types';

interface SkillsViewProps {
  skills: SkillItem[];
  performanceMode: PerformanceMode;
  onToggleSkill: (id: string) => void;
  onRunSkill: (skill: SkillItem) => void;
  onDeleteSkill?: (id: string) => void;
}

export const SkillsView: React.FC<SkillsViewProps> = ({
  skills,
  onToggleSkill,
  onRunSkill,
  onDeleteSkill,
}) => {
  const enabledCount = skills.filter((s) => s.enabled).length;
  const learnedCount = skills.filter((s) => s.learned).length;

  return (
    <div className="nova-panel rounded-xl flex-1 h-full flex flex-col overflow-hidden">
      <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-base font-semibold text-white">
            Skills &amp; Capabilities
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            NOVA automatically builds new specialized skills from your conversations, or you can toggle and run any skill anytime
          </p>
        </div>
        <div className="text-xs font-mono-tabular text-slate-400 shrink-0">
          {enabledCount} / {skills.length} active
          {learnedCount > 0 ? ` · ${learnedCount} self-built` : ''}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto nova-scroll p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5 content-start">
        {skills.map((skill) => (
          <div
            key={skill.id}
            className={`rounded-xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
              skill.enabled
                ? 'nova-surface-elevated'
                : 'bg-[#0C0F16] border-white/[0.05] opacity-65'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-medium mb-0.5">
                    <span className="text-sky-400">{skill.category}</span>
                    {skill.learned && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <Sparkles className="w-3 h-3" />
                          <span>Self-built</span>
                        </span>
                      </>
                    )}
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
                  className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                    skill.enabled ? 'bg-sky-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      skill.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                {skill.description}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.06]">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Zap className="w-3 h-3 text-amber-400" />
                <span>{skill.enabled ? 'Active in context' : 'Disabled'}</span>
              </span>
              <div className="flex items-center gap-1.5">
                {skill.learned && onDeleteSkill && (
                  <button
                    type="button"
                    onClick={() => onDeleteSkill(skill.id)}
                    aria-label={`Delete ${skill.name}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRunSkill(skill)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-medium text-sky-300 transition-colors cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Run</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
