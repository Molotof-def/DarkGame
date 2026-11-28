import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { haptic } from '@/lib/telegram';
import { cn } from '@/lib/utils';

export type Tab = 'home' | 'games' | 'leaderboard' | 'achievements' | 'profile';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'Home' },
  { id: 'games', label: 'Games', icon: 'Gamepad2' },
  { id: 'leaderboard', label: 'Ranks', icon: 'Trophy' },
  { id: 'achievements', label: 'Awards', icon: 'Award' },
  { id: 'profile', label: 'Profile', icon: 'User' },
];

export function BottomNav({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 safe-bottom">
      <div className="mx-auto max-w-md px-3 pb-2">
        <div className="glass rounded-2xl flex items-center justify-around p-1.5 shadow-card">
          {TABS.map((t) => {
            const isActive = active === t.id;
            return (
              <button
                key={t.id}
                onClick={() => { haptic('light'); onChange(t.id); }}
                className={cn(
                  'relative flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-all duration-200 flex-1',
                  isActive ? 'text-accent-purple' : 'text-white/45 hover:text-white/70',
                )}
              >
                {isActive && (
                  <div className="absolute inset-0 rounded-xl bg-accent-purple/12 animate-fade-in" />
                )}
                <Icon name={t.icon} size={20} className="relative" />
                <span className="text-[10px] font-semibold relative">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

export function useTab() {
  const [tab, setTab] = useState<Tab>('home');
  useEffect(() => {
    const hash = window.location.hash.slice(1) as Tab;
    if (TABS.some((t) => t.id === hash)) setTab(hash);
  }, []);
  useEffect(() => {
    window.location.hash = tab;
  }, [tab]);
  return [tab, setTab] as const;
}
