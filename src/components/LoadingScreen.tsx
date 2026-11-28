import { useEffect, useState } from 'react';

export function LoadingScreen({ message = 'Initializing' }: { message?: string }) {
  const [dots, setDots] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setDots((d) => (d % 3) + 1), 400);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="app-bg fixed inset-0 flex flex-col items-center justify-center z-50">
      <div className="relative mb-8">
        <div className="absolute inset-0 rounded-2xl bg-accent-purple/30 blur-2xl animate-pulse-glow" />
        <svg width="72" height="72" viewBox="0 0 64 64" className="relative animate-float">
          <defs>
            <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#A855F7" />
              <stop offset="1" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <path d="M20 44 L32 18 L44 44 M25 36 H39" stroke="url(#lg)" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="text-2xl font-extrabold tracking-[0.3em] shimmer-text">DARKGAMES</div>
      <div className="mt-3 text-sm text-white/40 font-mono">
        {message}
        <span className="inline-block w-5 text-left">{'.'.repeat(dots)}</span>
      </div>
      <div className="mt-8 w-40 h-1 rounded-full bg-white/8 overflow-hidden">
        <div className="h-full w-1/3 bg-gradient-to-r from-accent-purple to-accent-cyan animate-[shimmer_1.5s_linear_infinite]" style={{ backgroundSize: '200% 100%' }} />
      </div>
    </div>
  );
}
