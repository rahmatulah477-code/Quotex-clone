'use client';
import { Zap } from 'lucide-react';

// Multi-color alphabetic "TRADING LITE" logo. Each letter has its own color
// pulled from the brand palette (greens / blues / golds / reds / purples).
// `compact` shrinks the icon + text for tight headers; `iconOnly` hides the
// wordmark for very small spaces.
export default function TradingLiteLogo({ className = '', compact = false, iconOnly = false }) {
  const palette = ['#00b97a', '#1a8eff', '#f0b90b', '#ff5555', '#a855f7', '#22d3ee', '#ff8a3d'];
  const word1 = ['T', 'R', 'A', 'D', 'I', 'N', 'G'];
  const word2 = ['L', 'I', 'T', 'E'];

  const txtSize = compact ? 'text-sm' : 'text-xl';
  const iconBox = compact ? 'w-7 h-7' : 'w-9 h-9';
  const iconInner = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div className={`flex items-center gap-2 select-none ${className}`}>
      <div className={`relative ${iconBox} rounded-lg bg-gradient-to-br from-[#00b97a] via-[#1a8eff] to-[#a855f7] flex items-center justify-center shadow-lg shadow-[#1a8eff]/30 overflow-hidden`}>
        <span className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/30" />
        <Zap className={`${iconInner} text-white relative z-10 drop-shadow`} strokeWidth={2.5} />
      </div>
      {!iconOnly && (
        <div className={`font-extrabold tracking-tight ${txtSize} flex items-baseline gap-1`}>
          <span className="flex">
            {word1.map((c, i) => (
              <span key={'a' + i} style={{ color: palette[i % palette.length] }}>{c}</span>
            ))}
          </span>
          <span className="flex">
            {word2.map((c, i) => (
              <span key={'b' + i} style={{ color: palette[(i + 3) % palette.length] }}>{c}</span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}
