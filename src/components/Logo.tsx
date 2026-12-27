import React from 'react';

export function TrizhaxLogo({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}): React.ReactElement {
  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <div className="relative w-7 h-7 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 64 64" className="w-7 h-7 drop-shadow-[0_0_8px_rgba(0,229,255,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="txLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00f0ff" />
              <stop offset="52%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor="#9333ea" />
            </linearGradient>
            <linearGradient id="txHexFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
          <path
            d="M32 3L57 17.5V46.5L32 61L7 46.5V17.5L32 3Z"
            fill="url(#txHexFill)"
            stroke="url(#txLogoGrad)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path d="M23 23L14 32L23 41" stroke="#00f0ff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M41 23L50 32L41 41" stroke="#a855f7" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M36 19L28 45" stroke="url(#txLogoGrad)" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
      {!compact && (
        <span className="font-extrabold tracking-tight text-[15px] leading-none whitespace-nowrap">
          <span className="text-white">TRIZHAX</span>{' '}
          <span className="tx-brand-gradient">IDE</span>
        </span>
      )}
    </div>
  );
}
