import React from 'react';

interface NovaLogoProps {
  compact?: boolean;
}

export const NovaLogo: React.FC<NovaLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none shrink-0">
      <div className="w-9 h-9 rounded-xl bg-[#151B28] border border-white/10 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-5 h-5" aria-hidden="true">
          <defs>
            <linearGradient id="nova-mark" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          <path
            d="M7 24V8l10 12V8h4v16h-3.2L11 12.8V24H7z"
            fill="url(#nova-mark)"
          />
          <circle cx="24" cy="9" r="2.2" fill="#38BDF8" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="font-display text-[15px] leading-tight font-bold tracking-tight text-slate-100 whitespace-nowrap">
            NOVA AI
          </div>
          <div className="text-[11px] leading-tight text-slate-400 whitespace-nowrap">
            Your AI Companion
          </div>
        </div>
      )}
    </div>
  );
};
