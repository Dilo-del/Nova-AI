import React from 'react';
import {
  ArrowUpRight,
  Brain,
  Clock,
  Lightbulb,
  MessageSquare,
  Mic,
  Search,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { formatRelativeTime } from '../data/defaults';
import type {
  ActivityItem,
  LearningProfile,
  MemoryItem,
  NavSection,
} from '../types';

interface RightSidebarProps {
  activities: ActivityItem[];
  memories: MemoryItem[];
  learningProfile: LearningProfile;
  onStartChat: () => void;
  onVoiceTalk: () => void;
  onChangeCharacter: () => void;
  onExploreSkills: () => void;
  onSelectActivity: (item: ActivityItem) => void;
  onViewAllActivity: () => void;
  onNavigate: (nav: NavSection) => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  activities,
  memories,
  learningProfile,
  onStartChat,
  onVoiceTalk,
  onChangeCharacter,
  onExploreSkills,
  onSelectActivity,
  onViewAllActivity,
  onNavigate,
}) => {
  const level = Math.max(1, Math.floor(learningProfile.knowledgePoints / 25) + 1);

  const renderActivityIcon = (type: ActivityItem['iconType']) => {
    switch (type) {
      case 'idea':
        return <Lightbulb className="w-3.5 h-3.5 text-amber-400" />;
      case 'search':
        return <Search className="w-3.5 h-3.5 text-indigo-300" />;
      case 'memory':
        return <Brain className="w-3.5 h-3.5 text-emerald-400" />;
      case 'skill':
        return <Zap className="w-3.5 h-3.5 text-sky-400" />;
      default:
        return <MessageSquare className="w-3.5 h-3.5 text-sky-400" />;
    }
  };

  return (
    <aside className="w-[272px] shrink-0 bg-[#0C0F16] border-l border-white/[0.08] p-4 flex flex-col gap-5 overflow-y-auto nova-scroll">
      {/* Quick Actions */}
      <section>
        <h2 className="font-display text-xs font-semibold text-slate-400 tracking-wide mb-2.5">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onStartChat}
            className="nova-action-btn p-2.5 rounded-lg flex flex-col gap-1.5 text-left cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-medium text-slate-200">New Chat</span>
          </button>

          <button
            type="button"
            onClick={onVoiceTalk}
            className="nova-action-btn p-2.5 rounded-lg flex flex-col gap-1.5 text-left cursor-pointer"
          >
            <Mic className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-medium text-slate-200">Voice Talk</span>
          </button>

          <button
            type="button"
            onClick={onChangeCharacter}
            className="nova-action-btn p-2.5 rounded-lg flex flex-col gap-1.5 text-left cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-indigo-400" />
            <span className="text-xs font-medium text-slate-200">Voice &amp; Look</span>
          </button>

          <button
            type="button"
            onClick={onExploreSkills}
            className="nova-action-btn p-2.5 rounded-lg flex flex-col gap-1.5 text-left cursor-pointer"
          >
            <Zap className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-medium text-slate-200">Skills</span>
          </button>
        </div>
      </section>

      {/* Recent Activity */}
      <section className="pt-4 border-t border-white/[0.06]">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 className="font-display text-xs font-semibold text-slate-400 tracking-wide flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Recent Activity</span>
          </h2>
          <button
            type="button"
            onClick={onViewAllActivity}
            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            <span>Open Chat</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>

        <div className="flex flex-col gap-1">
          {activities.slice(0, 4).map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => onSelectActivity(act)}
              className="w-full flex items-start gap-2.5 px-2 py-2 rounded-lg hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
            >
              <span className="mt-0.5 shrink-0">{renderActivityIcon(act.iconType)}</span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-200 truncate">
                  {act.title}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-tabular">
                  {formatRelativeTime(act.timestamp)}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Self-Learning & Active Context */}
      <section className="pt-4 border-t border-white/[0.06]">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 className="font-display text-xs font-semibold text-slate-400 tracking-wide flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>Adaptive Growth</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('memory')}
            className="text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            Inspect
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('memory')}
          className="w-full text-left p-2.5 rounded-lg bg-sky-500/[0.07] border border-sky-400/20 hover:border-sky-400/40 transition-colors mb-2.5 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span className="text-sky-300">
              Lv.{level} · {learningProfile.enabled ? 'Learning On' : 'Paused'}
            </span>
            <span className="font-mono-tabular text-slate-400">
              {learningProfile.totalInteractions} turns
            </span>
          </div>
          <p className="text-[11px] text-slate-300 line-clamp-2 mt-1 leading-snug">
            {learningProfile.lastLearnedSummary}
          </p>
        </button>

        <div className="space-y-2">
          {memories.slice(0, 2).map((mem) => (
            <div
              key={mem.id}
              className="p-2.5 rounded-lg bg-white/[0.025] border border-white/[0.06]"
            >
              <div className="text-[11px] font-medium text-slate-200 truncate">
                {mem.title}
              </div>
              <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                {mem.content}
              </div>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
};
