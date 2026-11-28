import { useEffect, useState } from 'react';
import { GameShell, GameIntro, GameResultScreen, type GameProps } from '@/components/GameShell';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import type { GameResult } from '@/lib/types';

type Phase = 'intro' | 'playing' | 'paused' | 'over' | 'won';
type Cell = 'empty' | 'wall-a' | 'wall-b' | 'goal' | 'key' | 'door' | 'teleport' | 'gate';

interface Level {
  name: string;
  par: number;
  gridA: Cell[][];
  gridB: Cell[][];
  start: { x: number; y: number };
  size: { w: number; h: number };
}

const LEVELS: Level[] = [
  {
    name: 'Threshold',
    par: 6,
    size: { w: 6, h: 6 },
    start: { x: 0, y: 0 },
    gridA: [
      ['empty','empty','empty','wall-a','empty','goal'],
      ['empty','wall-a','empty','wall-a','empty','empty'],
      ['empty','wall-a','empty','empty','empty','empty'],
      ['empty','wall-a','wall-a','wall-a','wall-a','empty'],
      ['empty','empty','empty','empty','empty','empty'],
      ['empty','empty','empty','empty','empty','empty'],
    ],
    gridB: [
      ['empty','wall-b','empty','empty','empty','goal'],
      ['empty','wall-b','empty','empty','empty','empty'],
      ['empty','wall-b','empty','wall-b','wall-b','empty'],
      ['empty','empty','empty','empty','empty','empty'],
      ['empty','wall-b','wall-b','wall-b','wall-b','empty'],
      ['empty','empty','empty','empty','empty','empty'],
    ],
  },
  {
    name: 'Keyed In',
    par: 10,
    size: { w: 7, h: 6 },
    start: { x: 0, y: 2 },
    gridA: [
      ['empty','empty','empty','empty','empty','door','goal'],
      ['empty','wall-a','wall-a','wall-a','empty','door','empty'],
      ['empty','empty','empty','wall-a','empty','empty','empty'],
      ['wall-a','wall-a','empty','wall-a','empty','wall-a','empty'],
      ['empty','empty','empty','empty','empty','wall-a','empty'],
      ['empty','key','wall-a','wall-a','wall-a','wall-a','empty'],
    ],
    gridB: [
      ['empty','empty','empty','wall-b','empty','door','goal'],
      ['empty','empty','empty','wall-b','empty','door','empty'],
      ['empty','wall-b','empty','empty','empty','empty','empty'],
      ['empty','wall-b','empty','wall-b','empty','empty','empty'],
      ['empty','wall-b','empty','empty','empty','wall-b','empty'],
      ['empty','empty','empty','wall-b','empty','wall-b','empty'],
    ],
  },
  {
    name: 'Gateways',
    par: 12,
    size: { w: 7, h: 7 },
    start: { x: 0, y: 0 },
    gridA: [
      ['empty','empty','wall-a','empty','empty','empty','goal'],
      ['empty','wall-a','wall-a','empty','wall-a','wall-a','empty'],
      ['empty','empty','empty','empty','empty','wall-a','empty'],
      ['wall-a','wall-a','wall-a','gate','wall-a','wall-a','empty'],
      ['empty','empty','empty','empty','empty','empty','empty'],
      ['empty','wall-a','wall-a','wall-a','wall-a','wall-a','empty'],
      ['empty','empty','empty','empty','empty','empty','empty'],
    ],
    gridB: [
      ['empty','empty','empty','empty','empty','wall-b','goal'],
      ['empty','empty','empty','empty','empty','wall-b','empty'],
      ['empty','wall-b','wall-b','wall-b','empty','wall-b','empty'],
      ['empty','wall-b','empty','gate','empty','wall-b','empty'],
      ['empty','wall-b','empty','empty','empty','wall-b','empty'],
      ['empty','empty','empty','wall-b','empty','empty','empty'],
      ['empty','empty','empty','wall-b','empty','empty','empty'],
    ],
  },
];

export function QuantumShift({ onExit, onFinish }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [levelIdx, setLevelIdx] = useState(0);
  const [dim, setDim] = useState<'a' | 'b'>('a');
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [moves, setMoves] = useState(0);
  const [hasKey, setHasKey] = useState(false);
  const [result, setResult] = useState<{ score: number; dt: number; exp: number; leveledUp: boolean; newAchs: { code: string; title: string; description: string; rarity: string; icon: string }[]; best: number; won: boolean; duration: number } | null>(null);
  const [startTime, setStartTime] = useState(0);
  const [completed, setCompleted] = useState(0);

  const level = LEVELS[levelIdx];

  const startLevel = (idx: number) => {
    setLevelIdx(idx);
    setPos(LEVELS[idx].start);
    setDim('a');
    setMoves(0);
    setHasKey(false);
    setPhase('playing');
    setStartTime(performance.now());
  };

  const startGame = () => startLevel(0);

  const grid = dim === 'a' ? level.gridA : level.gridB;
  const cell = (x: number, y: number): Cell => {
    if (y < 0 || y >= level.size.h || x < 0 || x >= level.size.w) return 'wall-a';
    return grid[y][x];
  };

  const tryMove = (dx: number, dy: number) => {
    if (phase !== 'playing') return;
    const nx = pos.x + dx, ny = pos.y + dy;
    const c = cell(nx, ny);
    if (c === 'wall-a' || c === 'wall-b') return;
    if (c === 'door' && !hasKey) return;
    if (c === 'gate' && dim === 'a') return; // gate blocks in dim A only
    setPos({ x: nx, y: ny });
    setMoves((m) => m + 1);
    if (c === 'key') { setHasKey(true); }
    if (c === 'goal') {
      // level complete
      const dur = Math.floor((performance.now() - startTime) / 1000);
      const underPar = moves + 1 <= level.par;
      const scoreGained = 200 + Math.max(0, (level.par - (moves + 1))) * 30 + (underPar ? 100 : 0);
      const newCompleted = completed + 1;
      setCompleted(newCompleted);
      if (levelIdx + 1 < LEVELS.length) {
        // next level
        setTimeout(() => startLevel(levelIdx + 1), 500);
      } else {
        // all done
        finishAll(scoreGained, dur, underPar, newCompleted);
      }
    }
  };

  const finishAll = async (scoreGained: number, dur: number, underPar: boolean, completedCount: number) => {
    const totalScore = scoreGained + completed * 100;
    const won = true;
    const gameResult: GameResult = {
      gameId: 'quantum_shift',
      score: totalScore,
      expEarned: 50 + completedCount * 30,
      dtEarned: 25 + completedCount * 10,
      durationSec: dur,
      won,
      meta: { underPar, levelsCompleted: completedCount },
    };
    const res = await onFinish(gameResult);
    setResult({
      score: totalScore,
      dt: gameResult.dtEarned,
      exp: gameResult.expEarned,
      leveledUp: res.leveledUp,
      newAchs: res.newAchievements as never,
      best: totalScore,
      won,
      duration: dur,
    });
    setPhase('won');
  };

  const quit = async () => {
    const dur = Math.floor((performance.now() - startTime) / 1000);
    const gameResult: GameResult = {
      gameId: 'quantum_shift',
      score: completed * 100,
      expEarned: completed * 20,
      dtEarned: completed * 8,
      durationSec: dur,
      won: false,
      meta: { levelsCompleted: completed },
    };
    const res = await onFinish(gameResult);
    setResult({
      score: completed * 100,
      dt: gameResult.dtEarned,
      exp: gameResult.expEarned,
      leveledUp: res.leveledUp,
      newAchs: res.newAchievements as never,
      best: completed * 100,
      won: false,
      duration: dur,
    });
    setPhase('over');
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') { e.preventDefault(); tryMove(0, -1); }
      else if (k === 's' || k === 'arrowdown') { e.preventDefault(); tryMove(0, 1); }
      else if (k === 'a' || k === 'arrowleft') { e.preventDefault(); tryMove(-1, 0); }
      else if (k === 'd' || k === 'arrowright') { e.preventDefault(); tryMove(1, 0); }
      else if (k === ' ' || k === 'shift') { e.preventDefault(); setDim((d) => d === 'a' ? 'b' : 'a'); }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, pos, dim, hasKey]);

  return (
    <GameShell gameId="quantum_shift" phase={phase} onExit={onExit}>
      {phase === 'intro' && (
        <GameIntro
          gameId="quantum_shift"
          onStart={startGame}
          onExit={onExit}
          accent="purple"
          instructions={
            <ul className="space-y-1.5 text-sm text-white/70">
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Move with WASD / arrows or the on-screen D-pad.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Press SPACE or the Shift button to flip between Dimension A and B.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Walls differ between dimensions — switch to pass through.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Grab the key to open doors. Reach the glowing goal to advance.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Solve all {LEVELS.length} levels under par moves for a bonus.</li>
            </ul>
          }
        />
      )}
      {phase === 'playing' && (
        <div className="h-full flex flex-col">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="glass rounded-lg px-3 py-1.5 text-xs font-mono">
              <span className="text-accent-purple font-bold">{level.name}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-white/50">Moves </span><span className={moves <= level.par ? 'text-accent-cyan' : 'text-orange-400'}>{moves}/{level.par}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-white/50">Level </span><span className="text-white">{levelIdx + 1}/{LEVELS.length}</span>
            </div>
            <div className="flex gap-2">
              {hasKey && <span className="glass rounded-lg px-2 py-1.5 text-xs text-yellow-400 flex items-center gap-1"><Icon name="Key" size={12} />Key</span>}
              <button onClick={() => setPhase('paused')} className="glass rounded-lg w-9 h-9 flex items-center justify-center">
                <Icon name="Pause" size={16} />
              </button>
            </div>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-4 pb-4 overflow-auto">
            <div className="relative mb-3">
              <div className={`text-center text-xs uppercase tracking-widest font-bold mb-2 ${dim === 'a' ? 'text-accent-purple' : 'text-accent-cyan'}`}>
                Dimension {dim.toUpperCase()}
              </div>
              <div className="grid gap-0.5 p-2 rounded-xl glass" style={{ gridTemplateColumns: `repeat(${level.size.w}, 1fr)` }}>
                {grid.map((row, y) => row.map((c, x) => {
                  const isPlayer = pos.x === x && pos.y === y;
                  const wall = c === 'wall-a' || c === 'wall-b';
                  const isAWall = c === 'wall-a';
                  const isBWall = c === 'wall-b';
                  const visible = (isAWall && dim === 'a') || (isBWall && dim === 'b') || (!wall);
                  return (
                    <div
                      key={`${x}-${y}`}
                      className="w-9 h-9 sm:w-11 sm:h-11 rounded-md flex items-center justify-center text-xs"
                      style={{
                        background: !visible ? 'rgba(255,255,255,0.03)' :
                          c === 'goal' ? 'rgba(74,222,128,0.25)' :
                          c === 'key' ? 'rgba(255,215,0,0.25)' :
                          c === 'door' ? (hasKey ? 'rgba(255,215,0,0.15)' : 'rgba(255,61,113,0.25)') :
                          c === 'gate' ? (dim === 'a' ? 'rgba(255,61,113,0.25)' : 'rgba(34,211,238,0.1)') :
                          c === 'teleport' ? 'rgba(96,165,250,0.25)' :
                          'rgba(255,255,255,0.04)',
                        border: isPlayer ? '2px solid #fff' : c === 'goal' ? '1px solid rgba(74,222,128,0.5)' : '1px solid rgba(255,255,255,0.06)',
                        boxShadow: isPlayer ? '0 0 14px rgba(168,85,247,0.7)' : c === 'goal' ? '0 0 10px rgba(74,222,128,0.4)' : 'none',
                        opacity: visible ? 1 : 0.3,
                      }}
                    >
                      {isPlayer ? <div className="w-3 h-3 rounded-full bg-white shadow-neon" /> :
                        c === 'goal' ? <Icon name="Flag" size={14} className="text-green-400" /> :
                        c === 'key' ? <Icon name="Key" size={14} className="text-yellow-400" /> :
                        c === 'door' ? <Icon name="Lock" size={14} className={hasKey ? 'text-yellow-400' : 'text-red-400'} /> :
                        c === 'gate' ? <Icon name="Zap" size={14} className={dim === 'a' ? 'text-red-400' : 'text-cyan-400'} /> :
                        c === 'teleport' ? <Icon name="Waves" size={14} className="text-blue-400" /> :
                        (isAWall && dim === 'a') ? <div className="w-full h-full rounded-sm bg-accent-purple/40" /> :
                        (isBWall && dim === 'b') ? <div className="w-full h-full rounded-sm bg-accent-cyan/40" /> : null}
                    </div>
                  );
                }))}
              </div>
            </div>
            <div className="flex gap-2 items-center">
              <Button size="sm" variant={dim === 'a' ? 'primary' : 'secondary'} onClick={() => setDim('a')}><span className="flex items-center gap-1"><Icon name="Layers" size={12} />Dim A</span></Button>
              <Button size="sm" variant={dim === 'b' ? 'cyan' : 'secondary'} onClick={() => setDim('b')}><span className="flex items-center gap-1"><Icon name="Layers" size={12} />Dim B</span></Button>
            </div>
            <DPad onMove={tryMove} />
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="glass rounded-2xl p-5 w-full max-w-xs text-center">
            <Icon name="Pause" size={32} className="mx-auto text-accent-purple mb-3" />
            <div className="text-lg font-extrabold mb-4">Paused</div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={quit} className="flex-1">Quit</Button>
              <Button variant="primary" onClick={() => setPhase('playing')} className="flex-[2]">Resume</Button>
            </div>
          </div>
        </div>
      )}
      {(phase === 'over' || phase === 'won') && result && (
        <GameResultScreen
          won={result.won}
          score={result.score}
          dt={result.dt}
          exp={result.exp}
          best={result.best}
          leveledUp={result.leveledUp}
          newAchievements={result.newAchs ?? []}
          onReplay={startGame}
          onExit={onExit}
        />
      )}
    </GameShell>
  );
}

function DPad({ onMove }: { onMove: (dx: number, dy: number) => void }) {
  const btn = "w-12 h-12 rounded-xl glass flex items-center justify-center active:bg-accent-purple/30 transition-colors";
  return (
    <div className="mt-4 grid grid-cols-3 gap-1.5 w-fit md:hidden">
      <div />
      <button className={btn} onClick={() => onMove(0, -1)} onTouchStart={(e) => { e.preventDefault(); onMove(0, -1); }}><Icon name="ChevronUp" size={20} /></button>
      <div />
      <button className={btn} onClick={() => onMove(-1, 0)} onTouchStart={(e) => { e.preventDefault(); onMove(-1, 0); }}><Icon name="ChevronLeft" size={20} /></button>
      <div />
      <button className={btn} onClick={() => onMove(1, 0)} onTouchStart={(e) => { e.preventDefault(); onMove(1, 0); }}><Icon name="ChevronRight" size={20} /></button>
      <div />
      <button className={btn} onClick={() => onMove(0, 1)} onTouchStart={(e) => { e.preventDefault(); onMove(0, 1); }}><Icon name="ChevronDown" size={20} /></button>
      <div />
    </div>
  );
}
