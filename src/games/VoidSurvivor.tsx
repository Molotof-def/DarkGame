import { useEffect, useRef, useState } from 'react';
import { GameShell, GameIntro, GameResultScreen, type GameProps } from '@/components/GameShell';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import type { GameResult } from '@/lib/types';

type Phase = 'intro' | 'playing' | 'paused' | 'over';
type Vec = { x: number; y: number };

interface Entity { x: number; y: number; r: number; vx: number; vy: number; hp: number; type: string; }

export function VoidSurvivor({ onExit, onFinish }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [result, setResult] = useState<{ score: number; dt: number; exp: number; leveledUp: boolean; newAchs: GameResult['meta'] extends never ? never : { code: string; title: string; description: string; rarity: string; icon: string }[]; best: number; won: boolean; duration: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState | null>(null);
  const rafRef = useRef<number>(0);
  const phaseRef = useRef<Phase>('intro');
  phaseRef.current = phase;

  const startGame = () => {
    setPhase('playing');
    setResult(null);
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const gs = initGame(canvas);
    stateRef.current = gs;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      update(gs, dt);
      render(ctx, gs);
      if (gs.gameOver) {
        finishGame(gs);
        return;
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const finishGame = async (gs: GameState) => {
    const duration = Math.floor((performance.now() - gs.startTime) / 1000);
    const won = duration >= 60;
    const gameResult: GameResult = {
      gameId: 'void_survivor',
      score: gs.score,
      expEarned: Math.floor(gs.score / 10) + Math.floor(duration / 5) * 5,
      dtEarned: 20 + Math.floor(gs.score / 50),
      durationSec: duration,
      won,
      meta: { bossKilled: gs.bossKilled, noDamage: gs.noDamage, maxCombo: 0 },
    };
    const res = await onFinish(gameResult);
    setResult({
      score: gs.score,
      dt: gameResult.dtEarned,
      exp: gameResult.expEarned,
      leveledUp: res.leveledUp,
      newAchs: res.newAchievements as never,
      best: gs.score,
      won,
      duration,
    });
    setPhase('over');
  };

  return (
    <GameShell gameId="void_survivor" phase={phase} onExit={onExit}>
      {phase === 'intro' && (
        <GameIntro
          gameId="void_survivor"
          onStart={startGame}
          onExit={onExit}
          accent="purple"
          instructions={
            <ul className="space-y-1.5 text-sm text-white/70">
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Move with the joystick (mobile) or WASD / arrow keys (desktop).</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Your drone auto-fires at the nearest enemy. Just stay alive.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Collect glowing XP orbs to level up and pick a temporary upgrade.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Survive 60 seconds for a victory. Bosses appear every 90s.</li>
            </ul>
          }
        />
      )}
      {(phase === 'playing' || phase === 'paused') && (
        <div className="relative w-full h-full">
          <canvas ref={canvasRef} className="w-full h-full block touch-none" />
          <Hud gs={stateRef} onPause={() => setPhase(phase === 'playing' ? 'paused' : 'playing')} paused={phase === 'paused'} />
          {phase === 'paused' && <PauseOverlay onResume={() => setPhase('playing')} onQuit={() => { if (stateRef.current) finishGame(stateRef.current); }} />}
          <Joystick onMove={(v) => { if (stateRef.current) stateRef.current.joystick = v; }} />
          <UpgradePicker gs={stateRef} />
        </div>
      )}
      {phase === 'over' && result && (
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

interface GameState {
  canvas: HTMLCanvasElement;
  w: number; h: number;
  player: { x: number; y: number; r: number; speed: number; hp: number; maxHp: number; fireRate: number; fireCd: number; dmg: number; projectileSpeed: number; pierce: number; };
  enemies: Entity[];
  orbs: { x: number; y: number; r: number; value: number }[];
  projectiles: { x: number; y: number; vx: number; vy: number; r: number; dmg: number; pierce: number; hit: Set<number> }[];
  particles: { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }[];
  keys: Set<string>;
  joystick: Vec | null;
  score: number;
  xp: number;
  level: number;
  xpNeeded: number;
  startTime: number;
  spawnCd: number;
  wave: number;
  bossKilled: boolean;
  noDamage: boolean;
  gameOver: boolean;
  upgradePending: boolean;
  time: number;
}

function initGame(canvas: HTMLCanvasElement): GameState {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const w = rect.width, h = rect.height;
  const keys = new Set<string>();
  const kd = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  return {
    canvas, w, h,
    player: { x: w / 2, y: h / 2, r: 12, speed: 200, hp: 100, maxHp: 100, fireRate: 0.5, fireCd: 0, dmg: 20, projectileSpeed: 380, pierce: 0 },
    enemies: [], orbs: [], projectiles: [], particles: [],
    keys, joystick: null,
    score: 0, xp: 0, level: 1, xpNeeded: 5,
    startTime: performance.now(), spawnCd: 1, wave: 0, bossKilled: false, noDamage: true, gameOver: false, upgradePending: false, time: 0,
  };
}

function update(gs: GameState, dt: number) {
  if (gs.gameOver || gs.upgradePending) return;
  gs.time += dt;
  // Player movement
  let dx = 0, dy = 0;
  if (gs.keys.has('w') || gs.keys.has('arrowup')) dy -= 1;
  if (gs.keys.has('s') || gs.keys.has('arrowdown')) dy += 1;
  if (gs.keys.has('a') || gs.keys.has('arrowleft')) dx -= 1;
  if (gs.keys.has('d') || gs.keys.has('arrowright')) dx += 1;
  if (gs.joystick) { dx = gs.joystick.x; dy = gs.joystick.y; }
  const len = Math.hypot(dx, dy);
  if (len > 0.01) {
    dx /= len; dy /= len;
    gs.player.x += dx * gs.player.speed * dt;
    gs.player.y += dy * gs.player.speed * dt;
  }
  gs.player.x = Math.max(gs.player.r, Math.min(gs.w - gs.player.r, gs.player.x));
  gs.player.y = Math.max(gs.player.r, Math.min(gs.h - gs.player.r, gs.player.y));

  // Spawn enemies
  gs.spawnCd -= dt;
  if (gs.spawnCd <= 0) {
    const elapsed = gs.time;
    const interval = Math.max(0.3, 1.2 - elapsed * 0.01);
    gs.spawnCd = interval;
    const count = 1 + Math.floor(elapsed / 20);
    for (let i = 0; i < count; i++) spawnEnemy(gs);
    // Boss every 90s
    if (elapsed > 0 && Math.floor(elapsed / 90) > Math.floor((elapsed - dt) / 90)) {
      spawnBoss(gs);
    }
  }

  // Auto-fire
  gs.player.fireCd -= dt;
  if (gs.player.fireCd <= 0 && gs.enemies.length > 0) {
    let nearest: Entity | null = null;
    let nd = Infinity;
    for (const e of gs.enemies) {
      const d = Math.hypot(e.x - gs.player.x, e.y - gs.player.y);
      if (d < nd) { nd = d; nearest = e; }
    }
    if (nearest) {
      const ang = Math.atan2(nearest.y - gs.player.y, nearest.x - gs.player.x);
      gs.projectiles.push({ x: gs.player.x, y: gs.player.y, vx: Math.cos(ang) * gs.player.projectileSpeed, vy: Math.sin(ang) * gs.player.projectileSpeed, r: 4, dmg: gs.player.dmg, pierce: gs.player.pierce, hit: new Set() });
      gs.player.fireCd = gs.player.fireRate;
    }
  }

  // Projectiles
  for (let i = gs.projectiles.length - 1; i >= 0; i--) {
    const p = gs.projectiles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < -20 || p.x > gs.w + 20 || p.y < -20 || p.y > gs.h + 20) { gs.projectiles.splice(i, 1); continue; }
    for (let j = gs.enemies.length - 1; j >= 0; j--) {
      const e = gs.enemies[j];
      if (p.hit.has(j)) continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) < p.r + e.r) {
        e.hp -= p.dmg;
        p.hit.add(j);
        spawnParticles(gs, e.x, e.y, '#A855F7', 4);
        if (e.hp <= 0) {
          gs.score += e.type === 'boss' ? 500 : e.type === 'fast' ? 20 : 10;
          gs.enemies.splice(j, 1);
          // drop orb
          gs.orbs.push({ x: e.x, y: e.y, r: 6, value: e.type === 'boss' ? 10 : 1 });
          if (e.type === 'boss') gs.bossKilled = true;
          spawnParticles(gs, e.x, e.y, e.type === 'boss' ? '#FFD700' : '#22D3EE', e.type === 'boss' ? 30 : 8);
        }
        if (p.pierce <= 0) { gs.projectiles.splice(i, 1); break; }
        p.pierce--;
      }
    }
  }

  // Enemies
  for (const e of gs.enemies) {
    const ang = Math.atan2(gs.player.y - e.y, gs.player.x - e.x);
    const sp = e.type === 'fast' ? 130 : e.type === 'boss' ? 60 : 80;
    e.x += Math.cos(ang) * sp * dt;
    e.y += Math.sin(ang) * sp * dt;
    if (Math.hypot(e.x - gs.player.x, e.y - gs.player.y) < e.r + gs.player.r) {
      const dmg = e.type === 'boss' ? 25 : 15;
      gs.player.hp -= dmg * dt * 2;
      gs.noDamage = false;
      spawnParticles(gs, gs.player.x, gs.player.y, '#FF3D71', 2);
      if (gs.player.hp <= 0) gs.gameOver = true;
    }
  }

  // Orbs
  for (let i = gs.orbs.length - 1; i >= 0; i--) {
    const o = gs.orbs[i];
    const d = Math.hypot(o.x - gs.player.x, o.y - gs.player.y);
    if (d < 60) {
      // attract
      o.x += (gs.player.x - o.x) * 6 * dt;
      o.y += (gs.player.y - o.y) * 6 * dt;
    }
    if (d < gs.player.r + o.r) {
      gs.xp += o.value;
      gs.orbs.splice(i, 1);
      if (gs.xp >= gs.xpNeeded) {
        gs.xp -= gs.xpNeeded;
        gs.level++;
        gs.xpNeeded = Math.floor(gs.xpNeeded * 1.4);
        gs.upgradePending = true;
      }
    }
  }

  // Particles
  for (let i = gs.particles.length - 1; i >= 0; i--) {
    const p = gs.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) gs.particles.splice(i, 1);
  }
}

function spawnEnemy(gs: GameState) {
  const side = Math.floor(Math.random() * 4);
  const m = 30;
  let x = 0, y = 0;
  if (side === 0) { x = Math.random() * gs.w; y = -m; }
  else if (side === 1) { x = gs.w + m; y = Math.random() * gs.h; }
  else if (side === 2) { x = Math.random() * gs.w; y = gs.h + m; }
  else { x = -m; y = Math.random() * gs.h; }
  const type = Math.random() < 0.25 ? 'fast' : 'normal';
  gs.enemies.push({ x, y, r: type === 'fast' ? 8 : 11, vx: 0, vy: 0, hp: type === 'fast' ? 15 : 30, type });
}

function spawnBoss(gs: GameState) {
  gs.enemies.push({ x: gs.w / 2, y: -40, r: 28, vx: 0, vy: 0, hp: 400, type: 'boss' });
}

function spawnParticles(gs: GameState, x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 120;
    gs.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.3, color, r: 2 + Math.random() * 2 });
  }
}

function render(ctx: CanvasRenderingContext2D, gs: GameState) {
  ctx.fillStyle = '#080910';
  ctx.fillRect(0, 0, gs.w, gs.h);
  // grid
  ctx.strokeStyle = 'rgba(168,85,247,0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < gs.w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, gs.h); ctx.stroke(); }
  for (let y = 0; y < gs.h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(gs.w, y); ctx.stroke(); }

  // orbs
  for (const o of gs.orbs) {
    ctx.fillStyle = '#22D3EE';
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;

  // enemies
  for (const e of gs.enemies) {
    const col = e.type === 'boss' ? '#FF3D71' : e.type === 'fast' ? '#FFA500' : '#A855F7';
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = e.type === 'boss' ? 24 : 10;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    if (e.type === 'boss') {
      ctx.strokeStyle = '#FFD700'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;

  // projectiles
  ctx.fillStyle = '#22D3EE';
  ctx.shadowColor = '#22D3EE';
  ctx.shadowBlur = 8;
  for (const p of gs.projectiles) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  ctx.shadowBlur = 0;

  // player
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#A855F7';
  ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(gs.player.x, gs.player.y, gs.player.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#A855F7'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(gs.player.x, gs.player.y, gs.player.r + 3, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;

  // particles
  for (const p of gs.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function Hud({ gs, onPause, paused }: { gs: React.MutableRefObject<GameState | null>; onPause: () => void; paused: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    let id = setInterval(() => tick((t) => t + 1), 100);
    return () => clearInterval(id);
  }, []);
  const s = gs.current;
  if (!s) return null;
  const elapsed = Math.floor(s.time);
  return (
    <>
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
        <div className="glass rounded-lg px-3 py-1.5 text-xs font-mono">
          <span className="text-accent-cyan">{String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}</span>
          <span className="text-white/30 mx-2">|</span>
          <span className="text-yellow-400">{s.score}</span>
        </div>
        <button onClick={onPause} className="pointer-events-auto glass rounded-lg w-9 h-9 flex items-center justify-center">
          <Icon name={paused ? 'Play' : 'Pause'} size={16} />
        </button>
      </div>
      <div className="absolute top-14 left-3 right-3 pointer-events-none">
        <div className="flex items-center gap-2 text-[10px] text-white/50 mb-0.5">
          <span>HP</span><span className="ml-auto font-mono">{Math.ceil(Math.max(0, s.player.hp))}/{s.player.maxHp}</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-red-500 to-accent-purple transition-all" style={{ width: `${Math.max(0, s.player.hp / s.player.maxHp * 100)}%` }} />
        </div>
        <div className="flex items-center gap-2 text-[10px] text-white/50 mt-1.5 mb-0.5">
          <span>XP L{s.level}</span><span className="ml-auto font-mono">{s.xp}/{s.xpNeeded}</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-accent-cyanDim to-accent-cyan transition-all" style={{ width: `${(s.xp / s.xpNeeded) * 100}%` }} />
        </div>
      </div>
    </>
  );
}

function UpgradePicker({ gs }: { gs: React.MutableRefObject<GameState | null> }) {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState<{ name: string; desc: string; apply: () => void }[]>([]);
  useEffect(() => {
    const id = setInterval(() => {
      if (gs.current?.upgradePending && !open) {
        const pool = [
          { name: 'Rapid Fire', desc: '+25% fire rate', apply: () => { gs.current!.player.fireRate *= 0.75; } },
          { name: 'Power Shot', desc: '+50% damage', apply: () => { gs.current!.player.dmg *= 1.5; } },
          { name: 'Swift', desc: '+20% move speed', apply: () => { gs.current!.player.speed *= 1.2; } },
          { name: 'Pierce', desc: 'Shots pierce +1 enemy', apply: () => { gs.current!.player.pierce += 1; } },
          { name: 'Repair', desc: 'Restore 40 HP', apply: () => { gs.current!.player.hp = Math.min(gs.current!.player.maxHp, gs.current!.player.hp + 40); } },
          { name: 'Fast Projectiles', desc: '+30% projectile speed', apply: () => { gs.current!.player.projectileSpeed *= 1.3; } },
        ];
        const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
        setOpts(picked);
        setOpen(true);
      }
    }, 100);
    return () => clearInterval(id);
  }, [gs, open]);

  if (!open) return null;
  return (
    <div className="absolute inset-0 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-5 animate-fade-in">
      <div className="glass rounded-2xl p-5 w-full max-w-sm">
        <div className="text-center mb-4">
          <div className="text-[10px] uppercase tracking-widest text-accent-purple font-bold">Level Up</div>
          <div className="text-lg font-extrabold">Choose an Upgrade</div>
        </div>
        <div className="space-y-2">
          {opts.map((o) => (
            <button key={o.name} onClick={() => { o.apply(); gs.current!.upgradePending = false; setOpen(false); }} className="w-full text-left p-3 rounded-xl bg-bg-elevated hover:bg-accent-purple/20 border border-white/8 hover:border-accent-purple/50 transition-all">
              <div className="font-bold text-sm">{o.name}</div>
              <div className="text-xs text-white/50">{o.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PauseOverlay({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <div className="absolute inset-0 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-5 animate-fade-in">
      <div className="glass rounded-2xl p-5 w-full max-w-xs text-center">
        <Icon name="Pause" size={32} className="mx-auto text-accent-purple mb-3" />
        <div className="text-lg font-extrabold mb-4">Paused</div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onQuit} className="flex-1">Quit</Button>
          <Button variant="primary" onClick={onResume} className="flex-[2]">Resume</Button>
        </div>
      </div>
    </div>
  );
}

function Joystick({ onMove }: { onMove: (v: Vec | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [knob, setKnob] = useState<Vec>({ x: 0, y: 0 });
  const origin = useRef<Vec>({ x: 0, y: 0 });
  const touchId = useRef<number | null>(null);

  const start = (x: number, y: number, id: number | null) => {
    origin.current = { x, y };
    setActive(true);
    touchId.current = id;
  };
  const move = (x: number, y: number) => {
    const dx = x - origin.current.x;
    const dy = y - origin.current.y;
    const max = 50;
    const len = Math.hypot(dx, dy);
    const cl = Math.min(max, len);
    const a = Math.atan2(dy, dx);
    const kx = Math.cos(a) * cl;
    const ky = Math.sin(a) * cl;
    setKnob({ x: kx, y: ky });
    onMove({ x: kx / max, y: ky / max });
  };
  const end = () => {
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(null);
    touchId.current = null;
  };

  return (
    <div
      ref={ref}
      className="absolute bottom-6 left-6 w-32 h-32 touch-none md:hidden"
      onTouchStart={(e) => { const t = e.changedTouches[0]; start(t.clientX, t.clientY, t.identifier); }}
      onTouchMove={(e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === touchId.current) move(t.clientX, t.clientY);
        }
      }}
      onTouchEnd={end}
      onTouchCancel={end}
    >
      <div className={`absolute inset-0 rounded-full border-2 transition-opacity ${active ? 'border-accent-purple/50 bg-accent-purple/5 opacity-100' : 'border-white/10 opacity-40'}`} />
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-14 h-14 rounded-full bg-accent-purple/30 border border-accent-purple/50 shadow-neon transition-transform" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
    </div>
  );
}
