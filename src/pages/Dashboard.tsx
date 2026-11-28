import { useEffect, useState } from 'react';
import { Card, Button, ProgressBar, Badge } from '@/components/ui';
import { Icon, IconBox, Avatar, StatPill } from '@/components/Icon';
import type { PlayerContext } from '@/lib/usePlayer';
import { GAMES, getGame } from '@/lib/games';
import { supabase } from '@/lib/supabase';
import { formatNumber, timeAgo } from '@/lib/utils';
import { RANK_INFO, type RankTier } from '@/lib/types';
import { haptic, shareTelegram } from '@/lib/telegram';

export function Dashboard({ ctx, onPlay, onNavigate }: { ctx: PlayerContext; onPlay: (id: string) => void; onNavigate: (t: 'games' | 'leaderboard' | 'achievements' | 'profile') => void }) {
  const { player, levelInfo, notifications, tasks, playerTasks, bestScores, matchHistory, allAchievements, unlockedAchievements } = ctx;
  const featured = GAMES[0];
  const popular = GAMES.slice(1);
  const dailyTasks = tasks.filter((t) => t.kind === 'daily').slice(0, 3);
  const todayKey = new Date().toISOString().slice(0, 10);
  const recentAch = allAchievements
    .filter((a) => unlockedAchievements.includes(a.code))
    .slice(-4)
    .reverse();
  const [leaders, setLeaders] = useState<{ id: string; username: string; avatar_url: string | null; rating: number; level: number; rank_tier: RankTier }[]>([]);
  const [season, setSeason] = useState<{ name: string; ends_at: string; theme: string } | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('players').select('id, username, avatar_url, rating, level, rank_tier').order('rating', { ascending: false }).limit(5);
      if (data) setLeaders(data as never);
      const { data: s } = await supabase.from('seasons').select('name, ends_at, theme').eq('active', true).maybeSingle();
      if (s) setSeason(s as never);
    })();
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const playerTaskFor = (code: string) => playerTasks.find((pt) => pt.task_code === code && pt.period_key === todayKey);
  const bestFor = (gid: string) => bestScores.find((b) => b.game_id === gid)?.best_score ?? 0;

  return (
    <div className="space-y-5 pb-4">
      {/* Header */}
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2">
          <svg width="34" height="34" viewBox="0 0 64 64">
            <defs>
              <linearGradient id="hgrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#A855F7" />
                <stop offset="1" stopColor="#22D3EE" />
              </linearGradient>
            </defs>
            <path d="M20 44 L32 18 L44 44 M25 36 H39" stroke="url(#hgrad)" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <div className="text-lg font-extrabold tracking-[0.2em] leading-none">DARK<span className="shimmer-text">GAMES</span></div>
            <div className="text-[10px] text-white/40 font-mono tracking-wider">v0.2 · NEON ECLIPSE</div>
          </div>
        </div>
        <button onClick={() => onNavigate('profile')} className="relative">
          <Avatar name={player.username} url={player.avatar_url} size={40} frame={player.avatar_frame} />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-accent-cyan text-bg-base text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>
      </header>

      {/* Player card */}
      <Card glow="purple" className="p-4">
        <div className="flex items-center gap-3">
          <Avatar name={player.username} url={player.avatar_url} size={56} frame={player.avatar_frame} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg truncate">{player.username}</span>
              <Badge color="cyan" className="shrink-0">{player.title}</Badge>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs text-white/50">Level {player.level}</span>
              <span className="text-white/20">·</span>
              <span className="text-xs" style={{ color: rankColor(player.rank_tier) }}>{RANK_INFO[player.rank_tier].label}</span>
              <span className="text-white/20">·</span>
              <span className="text-xs text-white/50 font-mono">{player.rating} RP</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-4">
          <StatPill icon={<Icon name="Coins" size={16} />} value={formatNumber(player.dark_tokens)} label="DarkTokens" />
          <StatPill icon={<Icon name="Zap" size={16} />} value={formatNumber(levelInfo.expInto)} label={`EXP / ${levelInfo.expForNext}`} color="cyan" />
          <StatPill icon={<Icon name="Trophy" size={16} />} value={formatNumber(player.rating)} label="Rating" />
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-[10px] text-white/40 mb-1">
            <span>EXP to Level {player.level + 1}</span>
            <span>{levelInfo.expInto} / {levelInfo.expForNext}</span>
          </div>
          <ProgressBar value={levelInfo.expInto} max={levelInfo.expForNext} />
        </div>
      </Card>

      {/* Seasonal banner */}
      {season && (
        <div className="relative overflow-hidden rounded-2xl p-4 animate-slide-up" style={{ background: 'linear-gradient(110deg, rgba(168,85,247,0.25), rgba(34,211,238,0.18))', border: '1px solid rgba(34,211,238,0.3)' }}>
          <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-accent-cyan/20 blur-2xl" />
          <div className="absolute right-10 -bottom-8 w-20 h-20 rounded-full bg-accent-purple/30 blur-xl" />
          <div className="relative flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-accent-cyan font-bold">Season Event</div>
              <div className="text-xl font-extrabold">{season.name}</div>
              <div className="text-xs text-white/60 mt-1">Ends {new Date(season.ends_at).toLocaleDateString()}</div>
            </div>
            <IconBox name="Sparkles" size={28} glow="cyan" className="animate-float" />
          </div>
        </div>
      )}

      {/* Featured game */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Featured</span>
          <button onClick={() => onNavigate('games')} className="text-xs text-accent-cyan hover:underline">View all →</button>
        </div>
        <button onClick={() => onPlay(featured.id)} className="block w-full text-left group">
          <Card glow="purple" className="relative overflow-hidden p-0">
            <div className="absolute inset-0 bg-grid-faint bg-grid opacity-30" />
            <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-accent-purple/25 blur-3xl group-hover:bg-accent-purple/40 transition-all" />
            <div className="relative p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <Badge color="purple">Featured</Badge>
                  <h3 className="text-2xl font-extrabold mt-2">{featured.title}</h3>
                  <p className="text-sm text-white/60 mt-1 max-w-xs">{featured.tagline}</p>
                  <div className="flex items-center gap-3 mt-3 text-xs text-white/50">
                    <span className="flex items-center gap-1"><Icon name="Tag" size={12} />{featured.genre}</span>
                    <span className="flex items-center gap-1"><Icon name="Gauge" size={12} />{featured.difficulty}</span>
                    {bestFor(featured.id) > 0 && <span className="flex items-center gap-1 text-yellow-400"><Icon name="Star" size={12} />PB {formatNumber(bestFor(featured.id))}</span>}
                  </div>
                </div>
                <IconBox name={featured.icon} size={36} glow="purple" className="animate-float" />
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button size="sm" onClick={() => { haptic('medium'); onPlay(featured.id); }} className="group-hover:shadow-neon">
                  <span className="flex items-center gap-1.5"><Icon name="Play" size={14} /> Play Now</span>
                </Button>
              </div>
            </div>
          </Card>
        </button>
      </div>

      {/* Popular games */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Popular</span>
          <button onClick={() => onNavigate('games')} className="text-xs text-accent-cyan hover:underline">All games →</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {popular.map((g) => (
            <button key={g.id} onClick={() => onPlay(g.id)} className="text-left group">
              <Card glow={g.accent} className="p-3 h-full">
                <div className="flex items-center justify-between mb-2">
                  <IconBox name={g.icon} size={22} glow={g.accent} />
                  {bestFor(g.id) > 0 && <span className="text-[10px] text-yellow-400 font-mono">PB {formatNumber(bestFor(g.id))}</span>}
                </div>
                <div className="font-bold text-sm leading-tight">{g.title}</div>
                <div className="text-[10px] text-white/45 mt-0.5">{g.genre}</div>
              </Card>
            </button>
          ))}
        </div>
      </div>

      {/* Daily missions */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Daily Missions</span>
        </div>
        <div className="space-y-2">
          {dailyTasks.length === 0 && <Card className="p-3 text-sm text-white/40">No daily missions loaded.</Card>}
          {dailyTasks.map((t) => {
            const pt = playerTaskFor(t.code);
            const progress = pt?.progress ?? 0;
            const completed = pt?.completed ?? false;
            const claimed = pt?.claimed ?? false;
            return (
              <Card key={t.code} className="p-3">
                <div className="flex items-center gap-3">
                  <IconBox name="Target" size={20} glow="cyan" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm truncate">{t.title}</span>
                      <span className="text-xs text-white/50 font-mono">{Math.min(progress, t.target)}/{t.target}</span>
                    </div>
                    <div className="text-[10px] text-white/45 mt-0.5 mb-1.5">{t.description}</div>
                    <ProgressBar value={progress} max={t.target} color="cyan" className="h-1.5" />
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[10px] text-accent-purple font-semibold">+{t.dt_reward} DT  +{t.exp_reward} EXP</span>
                      {completed && !claimed && (
                        <Button size="sm" variant="cyan" className="px-3 py-1 text-xs" onClick={() => ctx.claimTask(t.code)}>Claim</Button>
                      )}
                      {claimed && <span className="text-[10px] text-green-400 flex items-center gap-1"><Icon name="Check" size={12} />Claimed</span>}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Recent achievements + leaderboard preview */}
      <div className="grid grid-cols-1 gap-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Recent Awards</span>
            <button onClick={() => onNavigate('achievements')} className="text-xs text-accent-cyan hover:underline">All →</button>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {recentAch.length === 0 && <Card className="p-3 text-sm text-white/40 shrink-0">No achievements yet — play a game!</Card>}
            {recentAch.map((a) => (
              <Card key={a.code} className="p-3 shrink-0 w-32 text-center">
                <div className="mx-auto w-10 h-10 rounded-xl flex items-center justify-center mb-1.5" style={{ background: rarityBg(a.rarity), color: rarityColor(a.rarity) }}>
                  <Icon name={a.icon} size={20} />
                </div>
                <div className="text-[11px] font-bold leading-tight truncate">{a.title}</div>
                <div className="text-[9px] uppercase tracking-wide mt-0.5" style={{ color: rarityColor(a.rarity) }}>{a.rarity}</div>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Top Operators</span>
            <button onClick={() => onNavigate('leaderboard')} className="text-xs text-accent-cyan hover:underline">Full board →</button>
          </div>
          <Card className="p-2 divide-y divide-white/5">
            {leaders.map((l, i) => (
              <div key={l.id} className="flex items-center gap-3 p-2">
                <span className={`w-5 text-center font-bold text-sm ${i === 0 ? 'text-yellow-400' : i === 1 ? 'text-white/70' : i === 2 ? 'text-orange-400' : 'text-white/40'}`}>{i + 1}</span>
                <Avatar name={l.username} url={l.avatar_url} size={32} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{l.username}</div>
                  <div className="text-[10px] text-white/45">L{l.level} · {RANK_INFO[l.rank_tier as RankTier].label}</div>
                </div>
                <span className="text-sm font-mono font-bold text-accent-cyan">{formatNumber(l.rating)}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>

      {/* Recent matches */}
      {matchHistory.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-widest text-white/40 font-bold">Recent Matches</span>
          </div>
          <Card className="p-2 divide-y divide-white/5">
            {matchHistory.slice(0, 5).map((m) => {
              const g = getGame(m.game_id);
              return (
                <div key={m.id} className="flex items-center gap-3 p-2">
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
      )}

      {/* Share */}
      <div className="flex justify-center pt-2">
        <Button variant="secondary" size="sm" onClick={() => shareTelegram('Join me on DARKGAMES — premium mini-games on Telegram!')}>
          <span className="flex items-center gap-2"><Icon name="Share2" size={14} /> Share DARKGAMES</span>
        </Button>
      </div>
    </div>
  );
}

function rankColor(t: RankTier): string {
  return { iron: '#8B8B8B', silver: '#C0C0C0', gold: '#FFD700', platinum: '#7FFFD4', diamond: '#22D3EE', master: '#A855F7', grandmaster: '#FF3D71' }[t];
}
function rarityColor(r: string): string {
  return { common: '#9CA3AF', rare: '#3B82F6', epic: '#A855F7', legendary: '#FFD700', secret: '#FF3D71' }[r] ?? '#9CA3AF';
}
function rarityBg(r: string): string {
  return `rgba(${r === 'legendary' ? '255,215,0' : r === 'epic' ? '168,85,247' : r === 'rare' ? '59,130,246' : r === 'secret' ? '255,61,113' : '156,163,175'},0.15)`;
}
