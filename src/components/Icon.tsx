import { type ReactNode } from 'react';
import * as Icons from 'lucide-react';

type IconName = keyof typeof Icons;

export function Icon({ name, size = 20, className, strokeWidth = 2 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  const Cmp = (Icons as unknown as Record<IconName, React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>>)[name as IconName] ?? Icons.Circle;
  return <Cmp size={size} className={className} strokeWidth={strokeWidth} />;
}

export function IconBox({ name, size = 20, className, glow }: { name: string; size?: number; className?: string; glow?: 'purple' | 'cyan' }) {
  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl ${glow === 'cyan' ? 'bg-accent-cyan/10 text-accent-cyan' : glow === 'purple' ? 'bg-accent-purple/10 text-accent-purple' : 'bg-white/5 text-white/80'} ${className ?? ''}`}
      style={{ width: size + 16, height: size + 16 }}
    >
      <Icon name={name} size={size} />
    </div>
  );
}

export function Avatar({ name, url, size = 44, frame = 'default' }: { name: string; url?: string | null; size?: number; frame?: string }) {
  const initial = name?.[0]?.toUpperCase() ?? '?';
  const frameRing =
    frame === 'legend' ? 'ring-2 ring-yellow-400/70 shadow-[0_0_18px_rgba(255,215,0,0.5)]'
    : frame === 'gold' ? 'ring-2 ring-yellow-500/60'
    : frame === 'neon' ? 'ring-2 ring-accent-purple/70 shadow-neon'
    : frame === 'silver' ? 'ring-2 ring-white/40'
    : 'ring-1 ring-white/15';
  return (
    <div className={`relative rounded-full ${frameRing}`} style={{ width: size, height: size }}>
      {url ? (
        <img src={url} alt={name} className="w-full h-full rounded-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <div
          className="w-full h-full rounded-full flex items-center justify-center font-bold text-white"
          style={{
            background: 'linear-gradient(135deg, #A855F7, #22D3EE)',
            fontSize: size * 0.4,
          }}
        >
          {initial}
        </div>
      )}
    </div>
  );
}

export function StatPill({ icon, value, label, color = 'purple' }: { icon: ReactNode; value: ReactNode; label: string; color?: 'purple' | 'cyan' }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-bg-elevated/60 border border-white/8">
      <span className={color === 'cyan' ? 'text-accent-cyan' : 'text-accent-purple'}>{icon}</span>
      <div className="leading-tight">
        <div className="text-sm font-bold">{value}</div>
        <div className="text-[10px] text-white/50 uppercase tracking-wide">{label}</div>
      </div>
    </div>
  );
}
