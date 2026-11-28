import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, children, glow, style }: { className?: string; children: ReactNode; glow?: 'purple' | 'cyan' | 'none'; style?: React.CSSProperties }) {
  return (
    <div
      className={cn(
        'glass rounded-2xl shadow-card transition-all duration-300',
        glow === 'purple' && 'hover:shadow-neon',
        glow === 'cyan' && 'hover:shadow-neonCyan',
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'cyan';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const variants = {
    primary: 'bg-accent-purple/90 hover:bg-accent-purple text-white shadow-neon',
    cyan: 'bg-accent-cyan/90 hover:bg-accent-cyan text-bg-base shadow-neonCyan font-semibold',
    secondary: 'bg-bg-elevated hover:bg-bg-cardHover text-white border border-white/10',
    ghost: 'bg-transparent hover:bg-white/5 text-white/80 hover:text-white',
    danger: 'bg-red-500/90 hover:bg-red-500 text-white',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-sm rounded-lg',
    md: 'px-5 py-2.5 text-sm rounded-xl',
    lg: 'px-7 py-3.5 text-base rounded-xl',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'font-semibold transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:pointer-events-none',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function ProgressBar({ value, max, className, color = 'purple' }: { value: number; max: number; className?: string; color?: 'purple' | 'cyan' }) {
  const pct = Math.min(100, Math.max(0, (value / Math.max(1, max)) * 100));
  return (
    <div className={cn('h-2 rounded-full bg-white/8 overflow-hidden', className)}>
      <div
        className={cn(
          'h-full rounded-full transition-all duration-500 ease-out',
          color === 'purple' ? 'bg-gradient-to-r from-accent-purpleDim to-accent-purple' : 'bg-gradient-to-r from-accent-cyanDim to-accent-cyan',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Badge({ children, color = 'purple', className }: { children: ReactNode; color?: 'purple' | 'cyan' | 'gray' | 'gold' | 'red'; className?: string }) {
  const colors = {
    purple: 'bg-accent-purple/15 text-accent-purple border-accent-purple/30',
    cyan: 'bg-accent-cyan/15 text-accent-cyan border-accent-cyan/30',
    gray: 'bg-white/8 text-white/70 border-white/15',
    gold: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
    red: 'bg-red-500/15 text-red-400 border-red-500/30',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border', colors[color], className)}>
      {children}
    </span>
  );
}

export function Spinner({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <div
      className={cn('animate-spin rounded-full border-2 border-white/10 border-t-accent-purple', className)}
      style={{ width: size, height: size }}
    />
  );
}

export function SectionTitle({ title, action, icon }: { title: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-lg font-bold flex items-center gap-2">
        {icon && <span className="text-accent-purple">{icon}</span>}
        {title}
      </h2>
      {action}
    </div>
  );
}
