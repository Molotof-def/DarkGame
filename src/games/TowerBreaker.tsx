import { useEffect, useRef, useState } from 'react';
import { GameShell, GameIntro, GameResultScreen, type GameProps } from '@/components/GameShell';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import type { GameResult } from '@/lib/types';

type Phase = 'intro' | 'playing' | 'paused' | 'over';

interface Block { x: number; y: number; w: number; h: number; vx: number; vy: number; hp: number; maxHp: number; material: 'wood' | 'stone' | 'glass'; onGround: boolean; angle: number; av: number; }
interface Projectile { x: number; y: number; vx: number; vy: number; r: number; active: boolean; }

const LEVELS = [
  { name: 'Tower 1', ammo: 4, blocks: () => buildTower(6, 3) },
  { name: 'Tower 2', ammo: 5, blocks: () => buildTower(8, 4) },
  { name: 'Fortress', ammo: 6, blocks: () => buildFortress() },
];

function buildTower(rows: number, cols: number): Block[] {
  const out: Block[] = [];
  const bw = 30, bh = 30;
  const baseX = 320;
  const baseY = 380;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        x: baseX + c * bw, y: baseY - (r + 1) * bh, w: bw, h: bh,
        vx: 0, vy: 0, hp: 40, maxHp: 40,
        material: r % 2 === 0 ? 'wood' : 'stone', onGround: false, angle: 0, av: 0,
      });
    }
  }
  // glass top
  out.push({ x: baseX, y: baseY - (rows + 1) * bh, w: bw * cols, h: bh, vx: 0, vy: 0, hp: 20, maxHp: 20, material: 'glass', onGround: false, angle: 0, av: 0 });
  return out;
}

function buildFortress(): Block[] {
  const out: Block[] = [];
  const bw = 30, bh = 30;
  const baseY = 380;
  // walls
  for (let r = 0; r < 5; r++) {
    out.push({ x: 280, y: baseY - (r + 1) * bh, w: bw, h: bh, vx: 0, vy: 0, hp: 60, maxHp: 60, material: 'stone', onGround: false, angle: 0, av: 0 });
    out.push({ x: 430, y: baseY - (r + 1) * bh, w: bw, h: bh, vx: 0, vy: 0, hp: 60, maxHp: 60, material: 'stone', onGround: false, angle: 0, av: 0 });
  }
  // roof
  out.push({ x: 280, y: baseY - 6 * bh, w: 180, h: bh, vx: 0, vy: 0, hp: 30, maxHp: 30, material: 'wood', onGround: false, angle: 0, av: 0 });
  // interior
  for (let r = 0; r < 3; r++) {
    out.push({ x: 340, y: baseY - (r + 1) * bh, w: bw, h: bh, vx: 0, vy: 0, hp: 25, maxHp: 25, material: 'glass', onGround: false, angle: 0, av: 0 });
  }
  return out;
}

export function TowerBreaker({ onExit, onFinish }: GameProps) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [levelIdx, setLevelIdx] = useState(0);
  const [result, setResult] = useState<{ score: number; dt: number; exp: number; leveledUp: boolean; newAchs: { code: string; title: string; description: string; rarity: string; icon: string }[]; best: number; won: boolean; duration: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<TBState | null>(null);
  const rafRef = useRef<number>(0);
  const [hud, setHud] = useState({ ammo: 0, score: 0, combo: 0, level: 0 });

  const startLevel = (idx: number) => {
    setLevelIdx(idx);
    setPhase('playing');
    setResult(null);
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const lvl = LEVELS[levelIdx];
    const gs: TBState = {
      canvas, ctx, w: rect.width, h: rect.height,
      blocks: lvl.blocks(),
      ammo: lvl.ammo, maxAmmo: lvl.ammo,
      score: 0, combo: 0, comboTimer: 0, maxCombo: 0,
      projectile: null,
      aiming: true, aimAngle: -Math.PI / 4, aimPower: 0.5,
      launcher: { x: 60, y: rect.height - 80 },
      groundY: rect.height - 50,
      particles: [], startTime: performance.now(), gameOver: false, won: false,
      blocksDestroyed: 0, oneShot: false, levelName: lvl.name, levelIdx,
    };
    stateRef.current = gs;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(32, now - last) / 1000;
      last = now;
      update(gs, dt);
      render(ctx, gs);
      setHud({ ammo: gs.ammo, score: gs.score, combo: gs.combo, level: gs.levelIdx + 1 });
      if (gs.gameOver) { finishGame(gs); return; }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      gs.aimAngle = Math.atan2(my - gs.launcher.y, mx - gs.launcher.x);
      gs.aimPower = Math.min(1, Math.hypot(mx - gs.launcher.x, my - gs.launcher.y) / 200);
    };
    const onUp = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      if (gs.aiming && gs.ammo > 0 && gs.projectile === null) {
        const ang = Math.atan2(my - gs.launcher.y, mx - gs.launcher.x);
        const power = Math.min(1, Math.hypot(mx - gs.launcher.x, my - gs.launcher.y) / 200);
        const speed = 200 + power * 500;
        gs.projectile = { x: gs.launcher.x, y: gs.launcher.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 8, active: true };
        gs.ammo--;
        gs.aiming = false;
        gs.combo = 0;
      }
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    return () => {
      cancelAnimationFrame(rafRef.current);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, levelIdx]);

  const finishGame = async (gs: TBState) => {
    const duration = Math.floor((performance.now() - gs.startTime) / 1000);
    const remainingBlocks = gs.blocks.filter((b) => b.hp > 0).length;
    const won = remainingBlocks === 0 || (gs.ammo === 0 && !gs.projectile?.active);
    const allCleared = gs.blocks.every((b) => b.hp <= 0);
    const finalWon = allCleared;
    const bonus = allCleared ? 300 + gs.ammo * 50 : 0;
    const score = gs.score + bonus;
    const gameResult: GameResult = {
      gameId: 'tower_breaker',
      score,
      expEarned: Math.floor(score / 8),
      dtEarned: 20 + Math.floor(score / 80),
      durationSec: duration,
      won: finalWon,
      meta: { maxCombo: gs.maxCombo, oneShot: gs.oneShot },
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
      duration,
    });
    setPhase('over');
  };

  return (
    <GameShell gameId="tower_breaker" phase={phase} onExit={onExit}>
      {phase === 'intro' && (
        <GameIntro
          gameId="tower_breaker"
          onStart={() => startLevel(0)}
          onExit={onExit}
          accent="purple"
          instructions={
            <ul className="space-y-1.5 text-sm text-white/70">
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Drag from the launcher (bottom-left) to aim. Release to fire.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Destroy blocks to score. Stone is tough, glass shatters fast, wood is in between.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Each hit within 2s of the last adds to your combo multiplier.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Knock every block off the tower to clear the level. You have limited ammo.</li>
              <li className="flex gap-2"><span className="text-accent-purple">•</span> Clear all {LEVELS.length} structures for a big bonus.</li>
            </ul>
          }
        />
      )}
      {phase === 'playing' && (
        <div className="relative w-full h-full">
          <canvas ref={canvasRef} className="w-full h-full block touch-none cursor-crosshair" />
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
            <div className="glass rounded-lg px-3 py-1.5 text-xs font-mono">
              <span className="text-accent-purple font-bold">{LEVELS[levelIdx].name}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-white/50">Ammo </span><span className={hud.ammo > 1 ? 'text-accent-cyan' : 'text-orange-400'}>{hud.ammo}</span>
              <span className="text-white/30 mx-2">|</span>
              <span className="text-yellow-400">{hud.score}</span>
              {hud.combo > 1 && <span className="text-accent-purple ml-2">{hud.combo}x</span>}
            </div>
            <button onClick={() => setPhase('paused')} className="pointer-events-auto glass rounded-lg w-9 h-9 flex items-center justify-center">
              <Icon name="Pause" size={16} />
            </button>
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="glass rounded-2xl p-5 w-full max-w-xs text-center">
            <Icon name="Pause" size={32} className="mx-auto text-accent-purple mb-3" />
            <div className="text-lg font-extrabold mb-4">Paused</div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { if (stateRef.current) { stateRef.current.gameOver = true; } }} className="flex-1">Quit</Button>
              <Button variant="primary" onClick={() => setPhase('playing')} className="flex-[2]">Resume</Button>
            </div>
          </div>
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
          onReplay={() => startLevel(0)}
          onExit={onExit}
        />
      )}
    </GameShell>
  );
}

interface TBState {
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; w: number; h: number;
  blocks: Block[]; ammo: number; maxAmmo: number;
  score: number; combo: number; comboTimer: number; maxCombo: number;
  projectile: Projectile | null;
  aiming: boolean; aimAngle: number; aimPower: number;
  launcher: { x: number; y: number };
  groundY: number;
  particles: { x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }[];
  startTime: number; gameOver: boolean; won: boolean;
  blocksDestroyed: number; oneShot: boolean; levelName: string; levelIdx: number;
}

function update(gs: TBState, dt: number) {
  if (gs.gameOver) return;
  // combo timer
  if (gs.comboTimer > 0) { gs.comboTimer -= dt; if (gs.comboTimer <= 0) gs.combo = 0; }

  // projectile
  if (gs.projectile?.active) {
    const p = gs.projectile;
    p.vy += 600 * dt; // gravity
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y > gs.groundY) { p.active = false; gs.projectile = null; gs.aiming = true; checkEnd(gs); return; }
    if (p.x > gs.w + 20 || p.x < -20) { p.active = false; gs.projectile = null; gs.aiming = true; checkEnd(gs); return; }
    // collision with blocks
    for (const b of gs.blocks) {
      if (b.hp <= 0) continue;
      if (p.x + p.r > b.x && p.x - p.r < b.x + b.w && p.y + p.r > b.y && p.y - p.r < b.y + b.h) {
        hitBlock(gs, b, p.vx, p.vy);
        p.active = false; gs.projectile = null; gs.aiming = true;
        checkEnd(gs);
        break;
      }
    }
  }

  // blocks physics
  for (const b of gs.blocks) {
    if (b.hp <= 0) continue;
    if (!b.onGround) {
      b.vy += 500 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.angle += b.av * dt;
      b.vx *= 0.98; b.av *= 0.95;
      if (b.y + b.h >= gs.groundY) {
        b.y = gs.groundY - b.h; b.vy = 0; b.vx *= 0.5; b.av = 0; b.onGround = true;
      }
      // block-block simple collision (resting)
      for (const o of gs.blocks) {
        if (o === b || o.hp <= 0) continue;
        if (b.x + b.w > o.x && b.x < o.x + o.w && b.y + b.h > o.y && b.y < o.y + o.h) {
          // resolve: push up if falling
          if (b.vy > 0 && b.y + b.h - b.vy * dt <= o.y + 4) {
            b.y = o.y - b.h; b.vy = 0; b.vx *= 0.5; b.av = 0; b.onGround = true;
          }
        }
      }
    }
  }

  // particles
  for (let i = gs.particles.length - 1; i >= 0; i--) {
    const p = gs.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; p.life -= dt;
    if (p.life <= 0) gs.particles.splice(i, 1);
  }
}

function hitBlock(gs: TBState, b: Block, vx: number, vy: number) {
  const dmg = Math.min(b.maxHp, Math.abs(vx + vy) * 0.08);
  b.hp -= dmg;
  b.vx += vx * 0.05; b.vy -= 30; b.av += (Math.random() - 0.5) * 8;
  b.onGround = false;
  gs.combo++; gs.comboTimer = 2;
  if (gs.combo > gs.maxCombo) gs.maxCombo = gs.combo;
  const gain = Math.floor(10 * (1 + gs.combo * 0.3));
  gs.score += gain;
  const color = b.material === 'glass' ? '#22D3EE' : b.material === 'stone' ? '#9CA3AF' : '#A855F7';
  spawnParts(gs, b.x + b.w / 2, b.y + b.h / 2, color, 6);
  if (b.hp <= 0) {
    gs.blocksDestroyed++;
    gs.score += 20;
    spawnParts(gs, b.x + b.w / 2, b.y + b.h / 2, color, 14);
  }
}

function spawnParts(gs: TBState, x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 100;
    gs.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.5 + Math.random() * 0.4, color, r: 2 + Math.random() * 2 });
  }
}

function checkEnd(gs: TBState) {
  if (gs.ammo <= 0 && !gs.projectile?.active) {
    // wait a moment for physics to settle
    setTimeout(() => { gs.gameOver = true; }, 1500);
  }
  // all blocks destroyed — next level or win
  if (gs.blocks.every((b) => b.hp <= 0)) {
    if (gs.levelIdx + 1 < LEVELS.length) {
      setTimeout(() => {
        const next = LEVELS[gs.levelIdx + 1];
        gs.blocks = next.blocks();
        gs.ammo = next.ammo; gs.maxAmmo = next.ammo;
        gs.levelIdx++; gs.levelName = next.name;
        gs.aiming = true; gs.projectile = null;
        gs.oneShot = gs.maxAmmo === next.ammo;
      }, 1000);
    } else {
      gs.gameOver = true; gs.won = true;
    }
  }
}

function render(ctx: CanvasRenderingContext2D, gs: TBState) {
  ctx.fillStyle = '#080910';
  ctx.fillRect(0, 0, gs.w, gs.h);
  // grid
  ctx.strokeStyle = 'rgba(168,85,247,0.05)';
  for (let x = 0; x < gs.w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, gs.h); ctx.stroke(); }
  // ground
  ctx.fillStyle = 'rgba(168,85,247,0.15)';
  ctx.fillRect(0, gs.groundY, gs.w, gs.h - gs.groundY);
  ctx.strokeStyle = 'rgba(168,85,247,0.4)';
  ctx.beginPath(); ctx.moveTo(0, gs.groundY); ctx.lineTo(gs.w, gs.groundY); ctx.stroke();

  // blocks
  for (const b of gs.blocks) {
    if (b.hp <= 0) continue;
    const alpha = b.hp / b.maxHp;
    const col = b.material === 'glass' ? `rgba(34,211,238,${0.3 + alpha * 0.4})` : b.material === 'stone' ? `rgba(156,163,175,${0.3 + alpha * 0.4})` : `rgba(168,85,247,${0.3 + alpha * 0.4})`;
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    ctx.rotate(b.angle);
    ctx.fillStyle = col;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = b.material === 'glass' ? 'rgba(34,211,238,0.6)' : b.material === 'stone' ? 'rgba(156,163,175,0.6)' : 'rgba(168,85,247,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.restore();
  }

  // projectile
  if (gs.projectile?.active) {
    ctx.fillStyle = '#FFD700';
    ctx.shadowColor = '#FFD700'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(gs.projectile.x, gs.projectile.y, gs.projectile.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }

  // launcher
  ctx.fillStyle = 'rgba(168,85,247,0.3)';
  ctx.fillRect(gs.launcher.x - 18, gs.launcher.y - 10, 36, 30);
  ctx.strokeStyle = '#A855F7'; ctx.lineWidth = 2;
  ctx.strokeRect(gs.launcher.x - 18, gs.launcher.y - 10, 36, 30);

  // aim guide
  if (gs.aiming && gs.ammo > 0) {
    const len = 60 + gs.aimPower * 80;
    const ex = gs.launcher.x + Math.cos(gs.aimAngle) * len;
    const ey = gs.launcher.y + Math.sin(gs.aimAngle) * len;
    ctx.strokeStyle = 'rgba(34,211,238,0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(gs.launcher.x, gs.launcher.y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    // arrow head
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath(); ctx.arc(ex, ey, 4, 0, Math.PI * 2); ctx.fill();
  }

  // particles
  for (const p of gs.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
