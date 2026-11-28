import { useEffect, useState } from 'react';
import { GameShell, GameIntro, GameResultScreen, type GameProps } from '@/components/GameShell';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import type { GameResult } from '@/lib/types';

type Phase = 'intro' | 'playing' | 'paused' | 'over' | 'won';
type CellT = 'floor' | 'wall' | 'door' | 'objective' | 'exit' | 'key';

interface Guard { x: number; y: number; path: { x: number; y: number }[]; idx: number; dir: 1 | -1; }
interface Camera { x: number; y: number; cone: 'up' | 'down' | 'left' | 'right'; }
interface Mission {
  name: string;
  ap: number;
  size: { w: number; h: number };
  grid: CellT[][];
  start: { x: number; y: number };
  guards: Guard[];
  cameras: Camera[];
  objective: { x: number; y: number };
  exit: { x: number; y: number };
}

const M: Mission[] = [
  {
    name: 'The Vault',
    ap: 20,
    size: { w: 8, h: 7 },
    start: { x: 0, y: 6 },
    objective: { x: 7, y: 0 },
    exit: { x: 0, y: 6 },
    grid: [
      ['floor','floor','floor','wall','floor','floor','floor','objective'],
      ['floor','wall','floor','wall','floor','wall','floor','wall'],
      ['floor','wall','floor','floor','floor','wall','floor','floor'],
      ['floor','wall','wall','wall','floor','floor','floor','wall'],
      ['floor','floor','floor','floor','floor','wall','wall','floor'],
      ['wall','wall','floor','wall','floor','floor','floor','floor'],
      ['exit','floor','floor','wall','floor','floor','floor','floor'],
    ],
    guards: [
      { x: 4, y: 2, path: [{ x: 4, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 4 }, { x: 4, y: 4 }], idx: 0, dir: 1 },
      { x: 2, y: 4, path: [{ x: 2, y: 4 }, { x: 0, y: 4 }, { x: 0, y: 5 }], idx: 0, dir: 1 },
    ],
    cameras: [{ x: 5, y: 0, cone: 'down' }],
  },
  {
    name: 'Data Heist',
    ap: 16,
    size: { w: 8, h: 7 },
    start: { x: 0, y: 0 },
    objective: { x: 4, y: 3 },
    exit: { x: 0, y: 0 },
    grid: [
      ['exit','floor','wall','floor','floor','floor','wall','floor'],
      ['floor','wall','floor','floor','wall','floor','wall','floor'],
      ['floor','wall','floor','wall','floor','floor','floor','floor'],
      ['floor','floor','floor','wall','objective','wall','wall','floor'],
      ['wall','wall','floor','floor','floor','floor','floor','floor'],
      ['floor','floor','floor','wall','wall','wall','wall','floor'],
      ['floor','floor','floor','floor','floor','floor','floor','floor'],
    ],
    guards: [
      { x: 6, y: 2, path: [{ x: 6, y: 2 }, { x: 6, y: 4 }, { x: 7, y: 4 }], idx: 0, dir: 1 },
      { x: 2, y: 5, path: [{ x: 2, y: 5 }, { x: 0, y: 5 }], idx: 0, dir: 1 },
    ],
    cameras: [{ x: 4, y: 6, cone: 'up' }, { x: 1, y: 1, cone: 'right' }],
  },
];

export function ShadowHeist({ onExit, onFinish }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [missionIdx, setMissionIdx] = useState(0);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ap, setAp] = useState(0);
  const [hasObj, setHasObj] = useState(false);
  const [detected, setDetected] = useState(false);
  const [moves, setMoves] = useState(0);
  const [guardStates, setGuardStates] = useState<Guard[]>([]);
  const [completed, setCompleted] = useState(0);
  const [result, setResult] = useState<{ score: number; dt: number; exp: number; leveledUp: boolean; newAchs: { code: string; title: string; description: string; rarity: string; icon: string }[]; best: number; won: boolean; duration: number } | null>(null);
  const [startTime, setStartTime] = useState(0);

  const mission = M[missionIdx];

  const startMission = (idx: number) => {
    setMissionIdx(idx);
    setPos(M[idx].start);
    setAp(M[idx].ap);
    setHasObj(false);
    setDetected(false);
    setMoves(0);
    setGuardStates(M[idx].guards.map((g) => ({ ...g })));
    setPhase('playing');
    setStartTime(performance.now());
  };
  const startGame = () => startMission(0);

  const isDetected = (px: number, py: number, guards: Guard[], cams: Camera[], grid: CellT[][]): boolean => {
    for (const g of guards) {
      if (Math.abs(g.x - px) + Math.abs(g.y - py) <= 2 && hasLineOfSight(g.x, g.y, px, py, grid)) return true;
    }
    for (const c of cams) {
      // cone 3 tiles
      const cells = coneCells(c, 3, grid);
      if (cells.some((cc) => cc.x === px && cc.y === py)) return true;
    }
    return false;
  };

  const hasLineOfSight = (x1: number, y1: number, x2: number, y2: number, grid: CellT[][]): boolean => {
    // simple Bresenham
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    const sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1;
    let err = dx - dy, cx = x1, cy = y1;
    while (true) {
      if (cx === x2 && cy === y2) return true;
      if (!(cx === x1 && cy === y1) && grid[cy]?.[cx] === 'wall') return false;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
  };

  const coneCells = (c: Camera, range: number, grid: CellT[][]): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = [];
    let dx = 0, dy = 0;
    if (c.cone === 'up') dy = -1;
    if (c.cone === 'down') dy = 1;
    if (c.cone === 'left') dx = -1;
    if (c.cone === 'right') dx = 1;
    for (let i = 1; i <= range; i++) {
      const nx = c.x + dx * i, ny = c.y + dy * i;
      if (grid[ny]?.[nx] === 'wall') break;
      out.push({ x: nx, y: ny });
    }
    return out;
  };

  const moveGuards = (guards: Guard[]): Guard[] => {
    return guards.map((g) => {
      const next = g.dir > 0 ? (g.idx + 1) % g.path.length : (g.idx - 1 + g.path.length) % g.path.length;
      const np = g.path[next];
      // bounce at ends
      let dir = g.dir;
      if (next === g.path.length - 1) dir = -1;
      else if (next === 0) dir = 1;
      return { ...g, x: np.x, y: np.y, idx: next, dir };
    });
  };

  const tryMove = (dx: number, dy: number) => {
    if (phase !== 'playing' || ap <= 0 || detected) return;
    const nx = pos.x + dx, ny = pos.y + dy;
    if (nx < 0 || ny < 0 || nx >= mission.size.w || ny >= mission.size.h) return;
    const c = mission.grid[ny][nx];
    if (c === 'wall') return;
    setPos({ x: nx, y: ny });
    setAp((a) => a - 1);
    setMoves((m) => m + 1);
    if (c === 'objective') setHasObj(true);
    // move guards
    const newGuards = moveGuards(guardStates);
    setGuardStates(newGuards);
    // check detection
    if (isDetected(nx, ny, newGuards, mission.cameras, mission.grid)) {
      setDetected(true);
      setTimeout(() => finish(false), 800);
      return;
    }
    // check exit
    if (c === 'exit' && hasObj) {
      finish(true);
    }
    // out of AP
    if (ap - 1 <= 0 && !(c === 'exit' && hasObj)) {
      setTimeout(() => finish(false), 300);
    }
  };

  const finish = async (won: boolean) => {
    const dur = Math.floor((performance.now() - startTime) / 1000);
    const newCompleted = won ? completed + 1 : completed;
    if (won) setCompleted(newCompleted);
    const undetected = !detected;
    let score = 0;
    if (won) {
      score = 300 + ap * 15 + (undetected ? 200 : 0);
      if (missionIdx + 1 < M.length) {
        // next mission
        const totalScore = score + newCompleted * 100;
        const gameResult: GameResult = {
          gameId: 'shadow_heist',
          score: totalScore,
          expEarned: 40 + newCompleted * 25,
          dtEarned: 30 + newCompleted * 12,
          durationSec: dur,
          won: false,
          meta: { undetected, missionsCompleted: newCompleted },
        };
        await onFinish(gameResult);
        setTimeout(() => startMission(missionIdx + 1), 600);
        return;
      }
    }
    score = won ? 300 + ap * 15 + (undetected ? 200 : 0) : completed * 100;
    const finalWon = won && missionIdx + 1 >= M.length;
    const gameResult: GameResult = {
      gameId: 'shadow_heist',
      score,
      expEarned: 30 + newCompleted * 25,
      dtEarned: 25 + newCompleted * 10,
      durationSec: dur,
      won: finalWon,
      meta: { undetected, missionsCompleted: newCompleted },
    };
    const res = await onFinish(gameResult);
    setResult({
      score,
      dt: gameResult.dtEarned,
      exp: gameResult.expEarned,
      leveledUp: res.leveledUp,
      newAchs: res.newAchievements as never,
      best: score,
      won: finalWon,
      duration: dur,
    });
    setPhase(finalWon ? 'won' : 'over');
  };

  const cellSize = 36;

  return (
    <GameShell gameId="shadow_heist" phase={phase} onExit={onExit}>
      {phase === 'intro' && (
        <GameIntro
          gameId="shadow_heist"
          onStart={startGame}
          onExit={onExit}
          accent="cyan"
          instructions={
            <ul className="space-y-1.5 text-sm text-white/70">
              <li className="flex gap-2"><span className="text-accent-cyan">•</span> Move with the D-pad or WASD / arrows. Each step costs 1 Action Point.</li>
              <li className="flex gap-2"><span className="text-accent-cyan">•</span> Guards patrol set routes and see in a 2-tile line of sight.</li>
              <li className="flex gap-2"><span className="text-accent-cyan">•</span> Cameras scan a 3-tile cone. Stay out of the red zones.</li>
              <li className="flex gap-2"><span className="text-accent-cyan">•</span> Reach the objective, then return to the exit to escape.</li>
              <li className="flex gap-2"><span className="text-accent-cyan">•</span> Clear all {M.length} missions undetected for the best score.</li>
            </ul>
          }
        />
      )}
      {phase === 'playing' && (
        <div className="h-full flex flex-col">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="glass rounded-lg px-3 py-1.5 text-xs font-mono">
              <span className="text-accent-cyan font-bold">{mission.name}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-white/50">AP </span><span className={ap > 5 ? 'text-accent-cyan' : 'text-orange-400'}>{ap}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-white/50">Mission </span><span className="text-white">{missionIdx + 1}/{M.length}</span>
            </div>
            <div className="flex gap-2">
              {hasObj && <span className="glass rounded-lg px-2 py-1.5 text-xs text-green-400 flex items-center gap-1 animate-pulse"><Icon name="Briefcase" size={12} />Got it</span>}
              <button onClick={() => setPhase('paused')} className="glass rounded-lg w-9 h-9 flex items-center justify-center">
                <Icon name="Pause" size={16} />
              </button>
            </div>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-4 pb-4 overflow-auto">
            <div className="relative p-2 rounded-xl glass">
              {/* detection overlay */}
              <DetectionOverlay mission={mission} guards={guardStates} cellSize={cellSize} />
              {mission.grid.map((row, y) => row.map((c, x) => {
                const isPlayer = pos.x === x && pos.y === y;
                return (
                  <div
                    key={`${x}-${y}`}
                    className="absolute rounded-sm flex items-center justify-center"
                    style={{
                      left: 8 + x * (cellSize + 2),
                      top: 8 + y * (cellSize + 2),
                      width: cellSize, height: cellSize,
                      background: c === 'wall' ? 'rgba(168,85,247,0.3)' : c === 'objective' ? 'rgba(74,222,128,0.2)' : c === 'exit' ? 'rgba(34,211,238,0.2)' : 'rgba(255,255,255,0.04)',
                      border: c === 'wall' ? '1px solid rgba(168,85,247,0.4)' : '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    {c === 'objective' && !hasObj && <Icon name="Briefcase" size={16} className="text-green-400" />}
                    {c === 'exit' && <Icon name="DoorOpen" size={16} className="text-accent-cyan" />}
                  </div>
                );
              }))}
              {/* cameras */}
              {mission.cameras.map((c, i) => (
                <div key={`cam-${i}`} className="absolute" style={{ left: 8 + c.x * (cellSize + 2), top: 8 + c.y * (cellSize + 2), width: cellSize, height: cellSize }}>
                  <Icon name="Camera" size={16} className="text-orange-400" />
                </div>
              ))}
              {/* guards */}
              {guardStates.map((g, i) => (
                <div key={`g-${i}`} className="absolute transition-all duration-300" style={{ left: 8 + g.x * (cellSize + 2), top: 8 + g.y * (cellSize + 2), width: cellSize, height: cellSize }}>
                  <Icon name="User" size={18} className="text-red-400" />
                </div>
              ))}
              {/* player */}
              <div className="absolute transition-all duration-150" style={{ left: 8 + pos.x * (cellSize + 2), top: 8 + pos.y * (cellSize + 2), width: cellSize, height: cellSize }}>
                <div className="w-full h-full rounded-full bg-white/90 shadow-[0_0_12px_rgba(34,211,238,0.8)] flex items-center justify-center">
                  <Icon name="User" size={16} className="text-bg-base" />
                </div>
              </div>
              <div style={{ width: 8 + mission.size.w * (cellSize + 2), height: 8 + mission.size.h * (cellSize + 2) }} />
            </div>
            {detected && <div className="mt-3 text-red-400 font-bold animate-pulse flex items-center gap-2"><Icon name="AlertTriangle" size={16} /> DETECTED</div>}
            <DPad onMove={tryMove} />
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="glass rounded-2xl p-5 w-full max-w-xs text-center">
            <Icon name="Pause" size={32} className="mx-auto text-accent-cyan mb-3" />
            <div className="text-lg font-extrabold mb-4">Paused</div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => finish(false)} className="flex-1">Quit</Button>
              <Button variant="cyan" onClick={() => setPhase('playing')} className="flex-[2]">Resume</Button>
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

function DetectionOverlay({ mission, guards, cellSize }: { mission: Mission; guards: Guard[]; cellSize: number }) {
  const cells = new Set<string>();
  for (const g of guards) {
    // 2-tile LOS
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= 2) {
          // simple: mark tiles around guard
          cells.add(`${g.x + dx},${g.y + dy}`);
        }
      }
    }
  }
  for (const c of mission.cameras) {
    let dx = 0, dy = 0;
    if (c.cone === 'up') dy = -1; if (c.cone === 'down') dy = 1; if (c.cone === 'left') dx = -1; if (c.cone === 'right') dx = 1;
    for (let i = 1; i <= 3; i++) {
      cells.add(`${c.x + dx * i},${c.y + dy * i}`);
    }
  }
  return (
    <>
      {[...cells].map((k) => {
        const [x, y] = k.split(',').map(Number);
        if (x < 0 || y < 0 || x >= mission.size.w || y >= mission.size.h) return null;
        if (mission.grid[y]?.[x] === 'wall') return null;
        return <div key={k} className="absolute rounded-sm bg-red-500/15 border border-red-500/20" style={{ left: 8 + x * (cellSize + 2), top: 8 + y * (cellSize + 2), width: cellSize, height: cellSize }} />;
      })}
    </>
  );
}

function DPad({ onMove }: { onMove: (dx: number, dy: number) => void }) {
  const btn = "w-12 h-12 rounded-xl glass flex items-center justify-center active:bg-accent-cyan/30 transition-colors";
  return (
    <div className="mt-4 grid grid-cols-3 gap-1.5 w-fit">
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
