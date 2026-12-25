import React from 'react';

interface Props {
  size?: number;
  showWordmark?: boolean;
}

export const NexusLogo: React.FC<Props> = ({ size = 38, showWordmark = true }) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_4px_14px_rgba(99,102,241,0.35)]"
        aria-label="NexusBridge AI Logo"
      >
        <defs>
          <linearGradient id="nb-ui-bg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="55%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#090E1D" />
          </linearGradient>
          <linearGradient id="nb-ui-arc1" x1="12" y1="46" x2="52" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
          <linearGradient id="nb-ui-arc2" x1="14" y1="18" x2="50" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill="url(#nb-ui-bg)"
          stroke="#6366F1"
          strokeOpacity="0.42"
          strokeWidth="2"
        />
        <path
          d="M16 44V22C16 19.8 18.6 18.6 20.3 20L43.7 44C45.4 45.4 48 44.2 48 42V20"
          stroke="url(#nb-ui-arc1)"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 28C22 17 42 17 48 28"
          stroke="url(#nb-ui-arc2)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
        <circle cx="16" cy="44" r="4.2" fill="#10B981" stroke="#090E1D" strokeWidth="1.6" />
        <circle cx="16" cy="20" r="4.2" fill="#F59E0B" stroke="#090E1D" strokeWidth="1.6" />
        <circle cx="48" cy="20" r="4.2" fill="#3B82F6" stroke="#090E1D" strokeWidth="1.6" />
        <circle cx="48" cy="44" r="4.2" fill="#8B5CF6" stroke="#090E1D" strokeWidth="1.6" />
        <circle cx="32" cy="32" r="4.4" fill="#F8FAFC" stroke="#6366F1" strokeWidth="2" />
      </svg>

      {showWordmark && (
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold tracking-tight text-white">NexusBridge AI</h1>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-400/25">
              OS
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            ChatGPT • Claude • Gemini • Antigravity Bridge
          </p>
        </div>
      )}
    </div>
  );
};
