import { useState } from 'react';
import { Card, Badge, ProgressBar } from '@/components/ui';
import { Icon } from '@/components/Icon';
import type { PlayerContext } from '@/lib/usePlayer';
import { cn } from '@/lib/utils';

const CATEGORIES = ['all', 'gameplay', 'progression', 'highscore', 'activity', 'streak', 'secret'] as const;
type Cat = (typeof CATEGORIES)[number];

export function Achievements({ ctx }: { ctx: PlayerContext }) {
  const { allAchievements, unlockedAchievements } = ctx;
  const [cat, setCat] = useState<Cat>('all');

  const filtered = cat === 'all' ? allAchievements : allAchievements.filter((a) => a.category === cat);
  const unlocked = filtered.filter((a) => unlockedAchievements.includes(a.code));
  const locked = filtered.filter((a) => !unlockedAchievements.includes(a.code));
  const total = allAchievements.length;
  const totalUnlocked = unlockedAchievements.length;

  return (
    <div className="space-y-4 pb-4">
      <header className="pt-2">
        <h1 className="text-2xl font-extrabold flex items-center gap-2"><Icon name="Award" className="text-yellow-400" /> Achievements</h1>
        <div className="flex items-center justify-between mt-2 text-sm text-white/50">
          <span>{totalUnlocked} / {total} unlocked</span>
          <span className="text-xs">{Math.round((totalUnlocked / Math.max(1, total)) * 100)}%</span>
        </div>
        <ProgressBar value={totalUnlocked} max={total} className="mt-1.5" />
      </header>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={cn(
              'px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all capitalize',
              cat === c ? 'bg-accent-purple text-white shadow-neon' : 'bg-bg-card text-white/50 hover:text-white/80 border border-white/8',
            )}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-2">
        {unlocked.map((a) => (
          <Card key={a.code} className="p-3 flex items-center gap-3 border-rarity/20" style={{ borderColor: rarityBorder(a.rarity) }}>
            <div className="shrink-0 w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: rarityBg(a.rarity), color: rarityColor(a.rarity), boxShadow: `0 0 14px ${rarityColor(a.rarity)}40` }}>
              <Icon name={a.icon} size={24} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm truncate">{a.title}</span>
                <span className="text-[9px] uppercase tracking-wide font-bold" style={{ color: rarityColor(a.rarity) }}>{a.rarity}</span>
              </div>
              <div className="text-xs text-white/55 mt-0.5">{a.description}</div>
              <div className="flex items-center gap-2 mt-1 text-[10px]">
                <span className="text-accent-purple">+{a.exp_reward} EXP</span>
                {a.dt_reward > 0 && <span className="text-yellow-400">+{a.dt_reward} DT</span>}
              </div>
            </div>
            <Icon name="Check" size={20} className="text-green-400 shrink-0" />
          </Card>
        ))}
        {locked.map((a) => (
          <Card key={a.code} className="p-3 flex items-center gap-3 opacity-60">
            <div className="shrink-0 w-12 h-12 rounded-xl flex items-center justify-center bg-white/5 text-white/30">
              {a.rarity === 'secret' ? <Icon name="HelpCircle" size={24} /> : <Icon name="Lock" size={22} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm truncate">{a.rarity === 'secret' ? '???' : a.title}</span>
                <span className="text-[9px] uppercase tracking-wide font-bold" style={{ color: rarityColor(a.rarity) }}>{a.rarity}</span>
              </div>
              <div className="text-xs text-white/45 mt-0.5">{a.rarity === 'secret' ? 'Hidden — discover it to reveal.' : a.description}</div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function rarityColor(r: string): string {
  return { common: '#9CA3AF', rare: '#3B82F6', epic: '#A855F7', legendary: '#FFD700', secret: '#FF3D71' }[r] ?? '#9CA3AF';
}
function rarityBg(r: string): string {
  return `rgba(${r === 'legendary' ? '255,215,0' : r === 'epic' ? '168,85,247' : r === 'rare' ? '59,130,246' : r === 'secret' ? '255,61,113' : '156,163,175'},0.15)`;
}
function rarityBorder(r: string): string {
  return `rgba(${r === 'legendary' ? '255,215,0' : r === 'epic' ? '168,85,247' : r === 'rare' ? '59,130,246' : r === 'secret' ? '255,61,113' : '156,163,175'},0.3)`;
}
