import React from 'react';
import {
  ArrowRight,
  Brain,
  Clock,
  Image as ImageIcon,
  Lightbulb,
  MessageCircle,
  Mic,
  Search,
  Zap,
} from 'lucide-react';
import { formatRelativeTime } from '../data/defaults';
import type { ActivityItem, NavSection, PerformanceMode } from '../types';

interface RightSidebarProps {
  activities: ActivityItem[];
  latestBubbleText: string;
  performanceMode: PerformanceMode;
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
  latestBubbleText,
  performanceMode,
  onStartChat,
  onVoiceTalk,
  onChangeCharacter,
  onExploreSkills,
  onSelectActivity,
  onViewAllActivity,
  onNavigate,
}) => {
  const renderActivityIcon = (type: ActivityItem['iconType']) => {
    switch (type) {
      case 'idea':
        return <Lightbulb className="w-4 h-4 text-amber-300" />;
      case 'search':
        return <Search className="w-4 h-4 text-fuchsia-300" />;
      case 'memory':
        return <Brain className="w-4 h-4 text-emerald-300" />;
      case 'skill':
        return <Zap className="w-4 h-4 text-sky-300" />;
      default:
        return <MessageCircle className="w-4 h-4 text-sky-300" />;
    }
  };

  return (
    <aside className="w-[260px] shrink-0 flex flex-col justify-between gap-3.5">
      <div className="flex flex-col gap-3.5">
        {/* Quick Actions Card */}
        <section
          className={`nova-panel ${
            performanceMode !== 'eco' ? 'nova-panel-blur' : ''
          } rounded-2xl p-4`}
        >
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-[15px] font-semibold text-white">
              Quick Actions
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onStartChat}
              className="nova-action-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <span className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4 text-sky-300" />
              </span>
              <span>Start Chat</span>
            </button>

            <button
              type="button"
              onClick={onVoiceTalk}
              className="nova-action-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <span className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4 text-cyan-300" />
              </span>
              <span>Voice Talk</span>
            </button>

            <button
              type="button"
              onClick={onChangeCharacter}
              className="nova-action-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <span className="w-7 h-7 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/35 flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4 text-fuchsia-300" />
              </span>
              <span>Change Character</span>
            </button>

            <button
              type="button"
              onClick={onExploreSkills}
              className="nova-action-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <span className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-400/35 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4 text-amber-300" />
              </span>
              <span>Explore Skills</span>
            </button>
          </div>
        </section>

        {/* Recent Activity Card */}
        <section
          className={`nova-panel ${
            performanceMode !== 'eco' ? 'nova-panel-blur' : ''
          } rounded-2xl p-4`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-slate-300 shrink-0" />
              <h2 className="font-display text-[15px] font-semibold text-white truncate">
                Recent Activity
              </h2>
            </div>
            <button
              type="button"
              onClick={onViewAllActivity}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            {activities.slice(0, 3).map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => onSelectActivity(act)}
                className="w-full flex items-start gap-2.5 p-2 rounded-xl hover:bg-sky-500/10 border border-transparent hover:border-sky-400/20 transition-all text-left cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-slate-900/80 border border-sky-400/25 flex items-center justify-center shrink-0 mt-0.5">
                  {renderActivityIcon(act.iconType)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-slate-100 truncate">
                    {act.title}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                    {formatRelativeTime(act.timestamp)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom-Right Glowing Speech Bubble */}
      <button
        type="button"
        onClick={() => onNavigate('chat')}
        className="nova-speech-bubble relative rounded-2xl px-4 py-3 text-left transition-transform hover:scale-[1.02] cursor-pointer"
      >
        <div className="font-display text-[16px] font-bold text-white leading-snug">
          I&apos;m NOVA AI
        </div>
        <div className="text-xs text-indigo-100/90 mt-0.5 line-clamp-2 pr-3">
          {latestBubbleText || 'Your personal AI companion!'}
        </div>
        <span
          className="absolute right-3 bottom-2 text-violet-200/80 text-xs"
          aria-hidden="true"
        >
          ♥
        </span>
        {/* Speech bubble tail */}
        <div
          className="absolute -bottom-2 left-5 w-4 h-4 rotate-45 border-r border-b border-violet-300/45"
          style={{ background: 'rgba(65, 37, 146, 0.94)' }}
          aria-hidden="true"
        />
      </button>
    </aside>
  );
};
