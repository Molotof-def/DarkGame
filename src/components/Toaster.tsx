import { useEffect, useState, useCallback } from 'react';
import { Icon } from './Icon';
import type { Achievement } from '@/lib/types';

interface Toast {
  id: string;
  kind: 'achievement' | 'levelup' | 'reward' | 'info';
  title: string;
  body?: string;
  icon?: string;
  rarity?: string;
}

let pushToastFn: ((t: Omit<Toast, 'id'>) => void) | null = null;

export function pushToast(t: Omit<Toast, 'id'>) {
  pushToastFn?.(t);
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remove = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    pushToastFn = (t) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev, { ...t, id }]);
      setTimeout(() => remove(id), 4200);
    };
    return () => { pushToastFn = null; };
  }, [remove]);

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)] safe-top">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto animate-slide-down glass rounded-xl p-3 pr-4 flex items-start gap-3 min-w-[260px] max-w-sm shadow-glow"
          style={{
            borderColor:
              t.kind === 'achievement' ? 'var(--toast-color, rgba(168,85,247,0.5))' : undefined,
          }}
        >
          <div
            className="shrink-0 w-10 h-10 rounded-lg flex items-center justify-center"
            style={{
              background:
                t.rarity === 'legendary' ? 'rgba(255,215,0,0.15)' :
                t.rarity === 'epic' ? 'rgba(168,85,247,0.15)' :
                t.rarity === 'rare' ? 'rgba(59,130,246,0.15)' :
                t.rarity === 'secret' ? 'rgba(255,61,113,0.15)' :
                'rgba(34,211,238,0.15)',
              color:
                t.rarity === 'legendary' ? '#FFD700' :
                t.rarity === 'epic' ? '#A855F7' :
                t.rarity === 'rare' ? '#3B82F6' :
                t.rarity === 'secret' ? '#FF3D71' :
                '#22D3EE',
            }}
          >
            <Icon name={t.icon ?? 'Sparkles'} size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs uppercase tracking-wide text-white/50 font-semibold">
              {t.kind === 'achievement' ? 'Achievement Unlocked' : t.kind === 'levelup' ? 'Level Up' : t.kind === 'reward' ? 'Reward' : 'Notice'}
            </div>
            <div className="text-sm font-bold truncate">{t.title}</div>
            {t.body && <div className="text-xs text-white/60 line-clamp-2">{t.body}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function toastAchievement(a: Achievement) {
  pushToast({
    kind: 'achievement',
    title: a.title,
    body: a.description,
    icon: a.icon,
    rarity: a.rarity,
  });
}

export function toastLevelUp(level: number) {
  pushToast({
    kind: 'levelup',
    title: `Level ${level}`,
    body: 'Your operator rank has increased.',
    icon: 'TrendingUp',
  });
}

export function toastReward(dt: number, exp: number) {
  pushToast({
    kind: 'reward',
    title: `+${dt} DT  +${exp} EXP`,
    body: 'Match rewards secured.',
    icon: 'Coins',
  });
}
