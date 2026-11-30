import React from 'react';

interface NovaLogoProps {
  compact?: boolean;
}

export const NovaLogo: React.FC<NovaLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 select-none shrink-0">
      <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
        <div
          className="absolute inset-0 rounded-full opacity-75 blur-md"
          style={{
            background:
              'radial-gradient(circle, rgba(56,189,248,0.75) 0%, rgba(168,85,247,0.45) 60%, transparent 100%)',
          }}
        />
        <svg
          viewBox="0 0 64 64"
          className="relative w-10 h-10 drop-shadow-[0_0_12px_rgba(56,189,248,0.8)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="nova-swirl-a" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="50%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <linearGradient id="nova-swirl-b" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="55%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="rgba(8, 17, 45, 0.9)"
            stroke="url(#nova-swirl-a)"
            strokeWidth="2.5"
          />
          <path
            d="M32 9 C44 9, 53 19, 50 31 C47 22, 39 18, 30 20 C22 22, 18 31, 22 39 C13 33, 13 18, 23 12 C26 10, 29 9, 32 9 Z"
            fill="url(#nova-swirl-b)"
            opacity="0.92"
          />
          <path
            d="M32 55 C20 55, 11 45, 14 33 C17 42, 25 46, 34 44 C42 42, 46 33, 42 25 C51 31, 51 46, 41 52 C38 54, 35 55, 32 55 Z"
            fill="url(#nova-swirl-a)"
            opacity="0.92"
          />
          <path
            d="M12 24 C17 14, 31 11, 41 18 C32 16, 24 21, 23 30 C22 38, 28 44, 36 44 C26 49, 13 43, 11 32 C10 29, 11 26, 12 24 Z"
            fill="#38bdf8"
            opacity="0.55"
          />
          <circle cx="32" cy="32" r="5.5" fill="#e0f7ff" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="font-display text-[22px] leading-tight font-bold tracking-tight text-white whitespace-nowrap">
            NOVA <span className="text-sky-300 font-semibold">AI</span>
          </div>
          <div className="text-[12px] leading-tight text-slate-300/85 whitespace-nowrap">
            Your AI Companion
          </div>
        </div>
      )}
    </div>
  );
};
