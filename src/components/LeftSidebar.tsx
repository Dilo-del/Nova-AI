import React from 'react';
import {
  Brain,
  Home,
  LayoutGrid,
  MessageSquare,
  Settings,
  User,
} from 'lucide-react';
import type { NavSection, PerformanceMode, VoiceState } from '../types';
import { NovaLogo } from './NovaLogo';

interface LeftSidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  userName: string;
  voiceState: VoiceState;
  performanceMode: PerformanceMode;
  sessionTimer: string;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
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
  sessionTimer,
}) => {
  const isOnline = voiceState !== 'ended';
  const initials = (userName || 'Daniel').trim().slice(0, 2).toUpperCase();
  const statusLabel =
    voiceState === 'listening'
      ? 'Listening'
      : voiceState === 'thinking'
        ? 'Responding'
        : voiceState === 'speaking'
          ? 'Speaking'
          : voiceState === 'muted'
            ? 'Muted'
            : voiceState === 'ended'
              ? 'Paused'
              : 'Ready';

  return (
    <aside
      className="w-[232px] shrink-0 bg-[#0C0F16] border-r border-white/[0.08] flex flex-col justify-between py-4 px-3.5 select-none"
      aria-label="Primary Navigation"
    >
      <div>
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="w-full px-2 pb-4 mb-3 border-b border-white/[0.06] text-left cursor-pointer"
        >
          <NovaLogo />
        </button>

        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`flex items-center gap-3 px-3 py-2 rounded-lg text-left text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'nova-nav-active text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-sky-400' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Workspace Footer */}
      <div className="pt-3 border-t border-white/[0.06] flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isOnline ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            <span>{statusLabel}</span>
          </div>
          <span className="text-[11px] font-mono-tabular text-slate-400">
            {sessionTimer}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelectNav('settings')}
          className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-full bg-[#192234] border border-white/10 flex items-center justify-center text-xs font-semibold text-sky-300 shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100 truncate">
              {userName || 'Daniel'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Desktop Workspace
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
};
