'use client';
import { TrendingUp } from 'lucide-react';

export default function QuotexLogo({ className = '' }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-[#00b97a] to-[#008a5b] flex items-center justify-center shadow-lg shadow-[#00b97a]/20">
        <TrendingUp className="w-4 h-4 text-white" strokeWidth={3} />
      </div>
      <span className="text-xl font-extrabold tracking-tight text-white">QUOTEX</span>
    </div>
  );
}
