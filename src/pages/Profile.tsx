import { useState } from 'react';
import { Card, Button, Badge, ProgressBar } from '@/components/ui';
import { Icon, Avatar, IconBox } from '@/components/Icon';
import type { PlayerContext } from '@/lib/usePlayer';
import { GAMES, getGame } from '@/lib/games';
import { formatNumber, timeAgo } from '@/lib/utils';
import { RANK_INFO, RANK_ORDER, type RankTier } from '@/lib/types';
import { haptic } from '@/lib/telegram';

const TITLES = ['Rookie', 'Operator', 'Veteran', 'Phantom', 'Voidwalker', 'Eclipse Lord', 'Neon Specter', 'Cipher'];
const FRAMES = [
  { id: 'default', label: 'Default', cost: 0 },
  { id: 'silver', label: 'Silver', cost: 200 },
  { id: 'gold', label: 'Gold', cost: 500 },
  { id: 'neon', label: 'Neon', cost: 800 },
  { id: 'legend', label: 'Legend', cost: 2000 },
];
const BGS = ['default', 'cyber', 'nebula', 'grid', 'void'];

export function Profile({ ctx, onPlay }: { ctx: PlayerContext; onPlay: (id: string) => void }) {
  const { player, levelInfo, bestScores, matchHistory, allAchievements, unlockedAchievements, notifications, markNotificationRead, clearNotifications, updateProfile } = ctx;
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState(player.username);
  const [purchasing, setPurchasing] = useState<string | null>(null);

  const rankIdx = RANK_ORDER.indexOf(player.rank_tier);
  const nextRank = RANK_ORDER[rankIdx + 1];
  const rankInfo = RANK_INFO[player.rank_tier];
  const rankProgress = nextRank ? (player.rating - rankInfo.min) / (RANK_INFO[nextRank].min - rankInfo.min) : 1;

  const achCount = unlockedAchievements.length;
  const achTotal = allAchievements.length || 35;

  const ownedFrames = new Set(['default', player.avatar_frame]);

  const buyFrame = (id: string, cost: number) => {
    if (ownedFrames.has(id)) {
      updateProfile({ avatar_frame: id });
      haptic('success');
      return;
    }
    if (player.dark_tokens < cost) { haptic('error'); return; }
    setPurchasing(id);
    updateProfile({ avatar_frame: id, dark_tokens: player.dark_tokens - cost });
    setPurchasing(null);
    haptic('success');
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Profile header */}
      <Card glow="purple" className="relative overflow-hidden p-5">
        <div className="absolute inset-0 bg-grid-faint bg-grid opacity-20" />
        <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-accent-purple/20 blur-3xl" />
        <div className="relative flex flex-col items-center text-center">
          <Avatar name={player.username} url={player.avatar_url} size={88} frame={player.avatar_frame} />
          <h1 className="text-xl font-extrabold mt-3">{player.username}</h1>
          <div className="flex items-center gap-2 mt-1">
            <Badge color="cyan">{player.title}</Badge>
            <span className="text-xs" style={{ color: rankColor(player.rank_tier) }}>{RANK_INFO[player.rank_tier].label}</span>
          </div>
          <div className="mt-3 w-full max-w-xs">
            <div className="flex justify-between text-[10px] text-white/40 mb-1">
              <span>Level {player.level}</span>
              <span>{levelInfo.expInto}/{levelInfo.expForNext} EXP</span>
            </div>
            <ProgressBar value={levelInfo.expInto} max={levelInfo.expForNext} />
          </div>
        </div>
      </Card>

      {/* Rank progress */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Competitive Rank</span>
          <span className="text-sm font-mono font-bold" style={{ color: rankColor(player.rank_tier) }}>{player.rating} RP</span>
        </div>
        <div className="flex items-center gap-2">
          <IconBox name="Shield" size={20} glow="purple" />
          <div className="flex-1">
            <div className="flex justify-between text-xs mb-1">
              <span style={{ color: rankColor(player.rank_tier) }} className="font-semibold">{RANK_INFO[player.rank_tier].label}</span>
              {nextRank && <span style={{ color: rankColor(nextRank) }} className="text-white/50">{RANK_INFO[nextRank].label}</span>}
            </div>
            <ProgressBar value={player.rating - rankInfo.min} max={nextRank ? RANK_INFO[nextRank].min - rankInfo.min : 1} color="cyan" />
          </div>
        </div>
      </Card>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard icon="Gamepad2" label="Games" value={player.games_played} color="purple" />
        <StatCard icon="Trophy" label="Wins" value={player.wins} color="cyan" />
        <StatCard icon="Coins" label="DT" value={formatNumber(player.dark_tokens)} color="gold" />
        <StatCard icon="Award" label="Awards" value={`${achCount}/${achTotal}`} color="purple" />
        <StatCard icon="Zap" label="Total EXP" value={formatNumber(player.exp)} color="cyan" />
        <StatCard icon="Flame" label="Rank" value={RANK_INFO[player.rank_tier].label} color="gold" />
      </div>

      {/* Best scores */}
      <div>
        <div className="text-xs uppercase tracking-widest text-white/40 font-bold mb-2">Personal Bests</div>
        <Card className="p-3 divide-y divide-white/5">
          {GAMES.map((g) => {
            const best = bestScores.find((b) => b.game_id === g.id)?.best_score ?? 0;
            return (
              <div key={g.id} className="flex items-center gap-3 py-2">
                <IconBox name={g.icon} size={20} glow={g.accent} />
                <span className="flex-1 text-sm">{g.title}</span>
                <span className="font-mono font-bold text-yellow-400">{best > 0 ? formatNumber(best) : '—'}</span>
              </div>
            );
          })}
        </Card>
      </div>

      {/* Customization */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Customization</span>
          <Button size="sm" variant="ghost" onClick={() => { setEditing(!editing); setUsername(player.username); }}>
            <span className="flex items-center gap-1"><Icon name="Pencil" size={12} />{editing ? 'Close' : 'Edit'}</span>
          </Button>
        </div>
        {editing && (
          <Card className="p-3 mb-2 space-y-3 animate-slide-down">
            <div>
              <label className="text-[10px] uppercase text-white/40 font-bold">Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.slice(0, 20))}
                className="w-full mt-1 px-3 py-2 rounded-lg bg-bg-elevated border border-white/10 text-sm focus:border-accent-purple outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase text-white/40 font-bold">Title</label>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {TITLES.map((t) => (
                  <button key={t} onClick={() => { updateProfile({ title: t }); haptic('light'); }} className={`px-2.5 py-1 text-xs rounded-lg border ${player.title === t ? 'bg-accent-purple/20 border-accent-purple text-white' : 'bg-bg-elevated border-white/10 text-white/60'}`}>{t}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[10px] uppercase text-white/40 font-bold">Profile Background</label>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {BGS.map((b) => (
                  <button key={b} onClick={() => { updateProfile({ profile_bg: b }); haptic('light'); }} className={`px-2.5 py-1 text-xs rounded-lg border capitalize ${player.profile_bg === b ? 'bg-accent-cyan/20 border-accent-cyan text-white' : 'bg-bg-elevated border-white/10 text-white/60'}`}>{b}</button>
                ))}
              </div>
            </div>
            <Button size="sm" onClick={() => { if (username.trim()) updateProfile({ username: username.trim() }); setEditing(false); haptic('success'); }}>Save</Button>
          </Card>
        )}
        <div className="text-[10px] uppercase text-white/40 font-bold mb-1.5">Avatar Frames</div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {FRAMES.map((f) => {
            const owned = ownedFrames.has(f.id);
            const equipped = player.avatar_frame === f.id;
            return (
              <Card key={f.id} className={`p-3 shrink-0 w-24 text-center ${equipped ? 'border-accent-purple' : ''}`}>
                <div className="flex justify-center"><Avatar name={player.username} url={player.avatar_url} size={44} frame={f.id} /></div>
                <div className="text-[10px] font-semibold mt-1.5">{f.label}</div>
                <button
                  onClick={() => buyFrame(f.id, f.cost)}
                  disabled={purchasing === f.id}
                  className={`mt-1.5 w-full text-[10px] py-1 rounded-lg font-semibold ${equipped ? 'bg-accent-purple/20 text-accent-purple' : owned ? 'bg-bg-elevated text-white/80' : player.dark_tokens >= f.cost ? 'bg-accent-cyan/20 text-accent-cyan' : 'bg-white/5 text-white/30'}`}
                >
                  {equipped ? 'Equipped' : owned ? 'Equip' : f.cost > 0 ? `${f.cost} DT` : 'Free'}
                </button>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Notifications */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Notifications</span>
          {notifications.length > 0 && <button onClick={clearNotifications} className="text-[10px] text-white/40 hover:text-white/70">Clear all</button>}
        </div>
        <div className="space-y-1.5">
          {notifications.length === 0 && <Card className="p-3 text-sm text-white/40">No notifications.</Card>}
          {notifications.slice(0, 8).map((n) => (
            <Card key={n.id} className={`p-3 flex items-start gap-2 ${!n.read ? 'border-accent-purple/30' : ''}`} >
              {!n.read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-accent-purple shrink-0" />}
              <div className="flex-1 min-w-0" onClick={() => !n.read && markNotificationRead(n.id)}>
                <div className="text-sm font-semibold">{n.title}</div>
                {n.body && <div className="text-xs text-white/50 mt-0.5">{n.body}</div>}
                <div className="text-[10px] text-white/30 mt-1">{timeAgo(n.created_at)}</div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Recent matches */}
      <div>
        <div className="text-xs uppercase tracking-widest text-white/40 font-bold mb-2">Match History</div>
        <Card className="p-3 divide-y divide-white/5">
          {matchHistory.length === 0 && <div className="text-sm text-white/40 py-2">No matches yet.</div>}
          {matchHistory.slice(0, 10).map((m) => {
            const g = getGame(m.game_id);
            return (
              <div key={m.id} className="flex items-center gap-3 py-2">
                <IconBox name={g?.icon ?? 'Gamepad2'} size={20} glow={g?.accent ?? 'purple'} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{g?.title ?? m.game_id}</div>
                  <div className="text-[10px] text-white/40">{timeAgo(m.played_at)}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-mono font-bold">{formatNumber(m.score)}</div>
                  <div className={`text-[10px] ${m.result === 'win' ? 'text-green-400' : 'text-white/40'}`}>{m.result}</div>
                </div>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: string; label: string; value: React.ReactNode; color: 'purple' | 'cyan' | 'gold' }) {
  const c = color === 'cyan' ? 'text-accent-cyan' : color === 'gold' ? 'text-yellow-400' : 'text-accent-purple';
  return (
    <Card className="p-3 text-center">
      <Icon name={icon} size={20} className={`mx-auto ${c}`} />
      <div className={`text-lg font-extrabold mt-1 ${c}`}>{value}</div>
      <div className="text-[9px] uppercase tracking-wide text-white/40">{label}</div>
    </Card>
  );
}

function rankColor(t: RankTier): string {
  return { iron: '#8B8B8B', silver: '#C0C0C0', gold: '#FFD700', platinum: '#7FFFD4', diamond: '#22D3EE', master: '#A855F7', grandmaster: '#FF3D71' }[t];
}
