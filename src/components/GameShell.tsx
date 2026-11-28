import { type ReactNode } from 'react';
import { Icon } from './Icon';
import { Button, Card } from './ui';
import { getGame } from '@/lib/games';
import type { GameResult } from '@/lib/types';
import { haptic, setBackButton } from '@/lib/telegram';

export interface GameProps {
  onExit: () => void;
  onFinish: (result: GameResult) => Promise<{ dtEarned: number; expEarned: number; leveledUp: boolean; newAchievements: { code: string; title: string; description: string; rarity: string; icon: string }[] }>;
}

export function GameShell({ gameId, phase, onExit, children }: { gameId: string; phase: 'intro' | 'playing' | 'paused' | 'over' | 'won'; onExit: () => void; children: ReactNode }) {
  const g = getGame(gameId)!;
  return (
    <div className="fixed inset-0 z-50 bg-bg-base flex flex-col animate-fade-in">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-white/8 safe-top bg-bg-secondary/80 backdrop-blur">
        <button onClick={() => { haptic('light'); onExit(); }} className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors">
          <Icon name="ArrowLeft" size={18} />
        </button>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Icon name={g.icon} size={18} className={g.accent === 'cyan' ? 'text-accent-cyan' : 'text-accent-purple'} />
          <span className="font-bold truncate">{g.title}</span>
        </div>
        {phase === 'playing' && <span className="text-[10px] uppercase tracking-widest text-accent-cyan font-mono animate-pulse">Live</span>}
      </div>
      <div className="flex-1 overflow-hidden relative">{children}</div>
    </div>
  );
}

export function GameIntro({ gameId, onStart, onExit, instructions, accent }: {
  gameId: string;
  onStart: () => void;
  onExit: () => void;
  instructions: ReactNode;
  accent: 'purple' | 'cyan';
}) {
  const g = getGame(gameId)!;
  return (
    <div className="h-full overflow-y-auto p-5 flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center text-center max-w-sm mx-auto">
        <div className="relative mb-6">
          <div className={`absolute inset-0 rounded-3xl blur-2xl ${accent === 'cyan' ? 'bg-accent-cyan/30' : 'bg-accent-purple/30'} animate-pulse-glow`} />
          <div className={`relative w-20 h-20 rounded-3xl flex items-center justify-center ${accent === 'cyan' ? 'bg-accent-cyan/15 text-accent-cyan' : 'bg-accent-purple/15 text-accent-purple'} animate-float`}>
            <Icon name={g.icon} size={40} />
          </div>
        </div>
        <h1 className="text-3xl font-extrabold">{g.title}</h1>
        <p className="text-white/55 mt-2 text-sm">{g.tagline}</p>
        <Card className="mt-6 p-4 w-full text-left">
          <div className="text-[10px] uppercase tracking-widest text-white/40 font-bold mb-2">How to Play</div>
          {instructions}
        </Card>
        <div className="flex gap-3 mt-6 w-full">
          <Button variant="secondary" onClick={onExit} className="flex-1">Back</Button>
          <Button variant={accent === 'cyan' ? 'cyan' : 'primary'} onClick={() => { haptic('medium'); onStart(); }} className="flex-[2]">
            <span className="flex items-center justify-center gap-2"><Icon name="Play" size={16} /> Start</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function GameResultScreen({ won, score, dt, exp, best, leveledUp, newAchievements, onReplay, onExit }: {
  won: boolean;
  score: number;
  dt: number;
  exp: number;
  best: number;
  leveledUp: boolean;
  newAchievements: { code: string; title: string; description: string; rarity: string; icon: string }[];
  onReplay: () => void;
  onExit: () => void;
}) {
  return (
    <div className="h-full overflow-y-auto p-5 flex flex-col animate-fade-in">
      <div className="flex-1 flex flex-col items-center justify-center text-center max-w-sm mx-auto">
        <div className={`text-5xl mb-3 animate-pop ${won ? 'text-yellow-400' : 'text-accent-purple'}`}>
          <Icon name={won ? 'Trophy' : 'Flag'} size={56} />
        </div>
        <h1 className="text-2xl font-extrabold">{won ? 'Victory' : 'Run Complete'}</h1>
        {leveledUp && <div className="mt-2 text-accent-cyan text-sm font-semibold animate-pulse-glow flex items-center gap-1"><Icon name="TrendingUp" size={14} /> Level Up!</div>}

        <Card className="mt-5 w-full p-4">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div>
              <div className="text-2xl font-extrabold font-mono">{score}</div>
              <div className="text-[10px] uppercase text-white/40">Score</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold font-mono text-yellow-400">{best}</div>
              <div className="text-[10px] uppercase text-white/40">Best</div>
            </div>
            <div>
              <div className="text-lg font-bold text-accent-purple">+{dt}</div>
              <div className="text-[10px] uppercase text-white/40">DarkTokens</div>
            </div>
            <div>
              <div className="text-lg font-bold text-accent-cyan">+{exp}</div>
              <div className="text-[10px] uppercase text-white/40">EXP</div>
            </div>
          </div>
        </Card>

        {newAchievements.length > 0 && (
          <div className="w-full mt-3 space-y-2">
            {newAchievements.map((a) => (
              <Card key={a.code} className="p-3 flex items-center gap-3 animate-slide-up border-accent-purple/30">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: 'rgba(168,85,247,0.15)', color: a.rarity === 'legendary' ? '#FFD700' : a.rarity === 'epic' ? '#A855F7' : '#22D3EE' }}>
                  <Icon name={a.icon} size={20} />
                </div>
                <div className="text-left flex-1 min-w-0">
                  <div className="text-sm font-bold truncate">{a.title}</div>
                  <div className="text-[10px] text-white/50 truncate">{a.description}</div>
                </div>
                <Icon name="Sparkles" size={16} className="text-accent-purple" />
              </Card>
            ))}
          </div>
        )}

        <div className="flex gap-3 mt-6 w-full">
          <Button variant="secondary" onClick={onExit} className="flex-1">Exit</Button>
          <Button variant="primary" onClick={() => { haptic('medium'); onReplay(); }} className="flex-[2]">
            <span className="flex items-center justify-center gap-2"><Icon name="RotateCcw" size={16} /> Play Again</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function useGameBackButton(visible: boolean) {
  setBackButton(visible);
}
