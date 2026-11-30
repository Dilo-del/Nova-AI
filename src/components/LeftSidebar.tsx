import React from 'react';
import {
  Brain,
  Home,
  LayoutGrid,
  MessageCircle,
  Settings,
  User,
} from 'lucide-react';
import type { NavSection, PerformanceMode, VoiceState } from '../types';

interface LeftSidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  userName: string;
  voiceState: VoiceState;
  performanceMode: PerformanceMode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'character', label: 'Character', icon: User },
  { id: 'skills', label: 'Skills', icon: LayoutGrid },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeNav,
  onSelectNav,
  userName,
  voiceState,
  performanceMode,
}) => {
  const isOnline = voiceState !== 'ended';
  const statusSubtext =
    voiceState === 'listening'
      ? 'Listening to you'
      : voiceState === 'thinking'
        ? 'Processing reply'
        : voiceState === 'speaking'
          ? 'Speaking aloud'
          : voiceState === 'muted'
            ? 'Mic muted'
            : voiceState === 'ended'
              ? 'Session paused'
              : 'Ready to help!';

  return (
    <aside
      className={`nova-panel ${
        performanceMode !== 'eco' ? 'nova-panel-blur' : ''
      } rounded-2xl w-[212px] shrink-0 flex flex-col justify-between py-4 px-3`}
      aria-label="Primary Navigation"
    >
      {/* Nav List */}
      <nav className="flex flex-col gap-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              className={`flex items-center gap-3.5 px-4 py-2.5 rounded-xl text-left text-[15px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'nova-nav-active text-white font-semibold'
                  : 'text-slate-200/85 hover:text-white hover:bg-sky-500/10 border border-transparent hover:border-sky-400/20'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  active ? 'text-white' : 'text-slate-300'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile & Status */}
      <div className="pt-4 mt-4 border-t border-sky-400/15 flex flex-col gap-3.5">
        <button
          type="button"
          onClick={() => onSelectNav('settings')}
          className="flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-sky-500/10 transition-colors text-left cursor-pointer"
        >
          <div className="w-10 h-10 rounded-full overflow-hidden border border-sky-400/45 bg-gradient-to-br from-sky-500/40 to-indigo-700/60 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
              <defs>
                <linearGradient id="user-av-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1e3a8a" />
                  <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
              </defs>
              <rect width="40" height="40" fill="url(#user-av-bg)" />
              <circle cx="20" cy="15" r="7" fill="#bae6fd" opacity="0.9" />
              <path
                d="M8 36 C10 27, 30 27, 32 36"
                fill="#38bdf8"
                opacity="0.75"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">
              {userName || 'Daniel'}
            </div>
            <div className="text-xs text-sky-400 font-medium truncate">
              Premium User
            </div>
          </div>
        </button>

        <div className="pt-3 border-t border-sky-400/15 px-2 flex items-start gap-2.5">
          <span
            className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
              isOnline
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                : 'bg-slate-500'
            }`}
          />
          <div className="min-w-0">
            <div
              className={`text-sm font-semibold leading-tight ${
                isOnline ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {isOnline ? 'Online' : 'Offline'}
            </div>
            <div className="text-xs text-slate-300/80 truncate mt-0.5">
              {statusSubtext}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
