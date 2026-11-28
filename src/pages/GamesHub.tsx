import { Card, Button, Badge } from '@/components/ui';
import { Icon, IconBox } from '@/components/Icon';
import { GAMES } from '@/lib/games';
import { haptic } from '@/lib/telegram';
import type { PlayerContext } from '@/lib/usePlayer';
import { formatNumber } from '@/lib/utils';

export function GamesHub({ ctx, onPlay }: { ctx: PlayerContext; onPlay: (id: string) => void }) {
  const { bestScores, player } = ctx;
  const bestFor = (pid: string) => bestScores.find((b) => b.game_id === pid)?.best_score ?? 0;

  return (
    <div className="space-y-5 pb-4">
      <header className="pt-2">
        <h1 className="text-2xl font-extrabold">Game Library</h1>
        <p className="text-sm text-white/50 mt-1">Five original experiences. Pick your battle.</p>
      </header>

      <div className="space-y-3">
        {GAMES.map((g, i) => (
          <button key={g.id} onClick={() => { haptic('medium'); onPlay(g.id); }} className="block w-full text-left group animate-slide-up" style={{ animationDelay: `${i * 60}ms` }}>
            <Card glow={g.accent} className="relative overflow-hidden p-0">
              <div className="absolute inset-0 bg-grid-faint bg-grid opacity-20" />
              <div className={`absolute -right-10 -top-10 w-40 h-40 rounded-full blur-3xl transition-all group-hover:scale-110 ${g.accent === 'cyan' ? 'bg-accent-cyan/20' : 'bg-accent-purple/25'}`} />
              <div className="relative p-4 flex items-center gap-4">
                <IconBox name={g.icon} size={32} glow={g.accent} className="animate-float shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-lg leading-tight">{g.title}</h3>
                    <Badge color={g.accent === 'cyan' ? 'cyan' : 'purple'} className="shrink-0">{g.difficulty}</Badge>
                  </div>
                  <p className="text-xs text-white/55 mt-1 line-clamp-2">{g.description}</p>
                  <div className="flex items-center gap-3 mt-2 text-[10px] text-white/45">
                    <span className="flex items-center gap-1"><Icon name="Tag" size={11} />{g.genre}</span>
                    {bestFor(g.id) > 0 && <span className="flex items-center gap-1 text-yellow-400"><Icon name="Star" size={11} />PB {formatNumber(bestFor(g.id))}</span>}
                    <span className="flex items-center gap-1"><Icon name="Coins" size={11} />+{rewardFor(g.id)} DT</span>
                  </div>
                </div>
                <div className="shrink-0 w-9 h-9 rounded-xl bg-accent-purple/15 text-accent-purple flex items-center justify-center group-hover:bg-accent-purple group-hover:text-white transition-all">
                  <Icon name="ChevronRight" size={20} />
                </div>
              </div>
            </Card>
          </button>
        ))}
      </div>

      <Card className="p-4 text-center">
        <div className="text-xs text-white/40 uppercase tracking-widest mb-1">Lifetime Stats</div>
        <div className="grid grid-cols-3 gap-3 mt-2">
          <div>
            <div className="text-xl font-extrabold text-accent-purple">{player.games_played}</div>
            <div className="text-[10px] text-white/45 uppercase">Games</div>
          </div>
          <div>
            <div className="text-xl font-extrabold text-accent-cyan">{player.wins}</div>
            <div className="text-[10px] text-white/45 uppercase">Wins</div>
          </div>
          <div>
            <div className="text-xl font-extrabold text-yellow-400">{formatNumber(player.dark_tokens)}</div>
            <div className="text-[10px] text-white/45 uppercase">DT</div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function rewardFor(id: string): number {
  return { void_survivor: 30, echo_arena: 25, quantum_shift: 35, shadow_heist: 40, tower_breaker: 30 }[id] ?? 20;
}
