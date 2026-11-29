import { h, haptic, dprCap } from '../ui.js';
import { settings } from '../settings.js';

// VOID DRIFT — steer an inertial ship through falling debris. Orbs give energy, near-misses give style points.
// The server limits orbs/graze/time to what is physically possible and recomputes the score.
function hashSeed(s) { let a = 2166136261; for (const c of String(s)) { a ^= c.charCodeAt(0); a = Math.imul(a, 16777619); } return a >>> 0; }
function prng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function mount(ctx) {
  const canvas = h('canvas');
  const hud = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  ctx.root.append(canvas, hud);
  const g = canvas.getContext('2d');
  const rand = prng(hashSeed(ctx.config.seed));
  let W = 0, H = 0;
  function resize() { const dpr = dprCap(); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const stars = Array.from({ length: 70 }, () => ({ x: rand(), y: rand(), z: 0.3 + rand() }));
  const s = { x: 0.5, y: 0.78, tx: 0.5, ty: 0.78, rocks: [], orbs: [], parts: [], t: 0, active: 0, orbsGot: 0, graze: 0, nextRock: 2.0, nextOrb: 2, over: false, paused: false, trail: [], shake: 0, floaters: [] };
  const score = () => Math.floor(s.active / 1000 * 25) + s.orbsGot * 40 + s.graze * 8;

  const toTarget = (e) => { const r = canvas.getBoundingClientRect(); s.tx = Math.max(0.05, Math.min(0.95, (e.clientX - r.left) / r.width)); s.ty = Math.max(0.35, Math.min(0.92, (e.clientY - r.top) / r.height - 0.08)); };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); toTarget(e); });
  canvas.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') toTarget(e); });
  const keys = {};
  const kd = (e) => { keys[e.key] = true; }, ku = (e) => { keys[e.key] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  const vis = () => { if (document.hidden) s.paused = true; };
  document.addEventListener('visibilitychange', vis);
  canvas.addEventListener('click', () => { if (s.paused && !s.over) { s.paused = false; last = performance.now(); } });
  ctx.onPause((p) => { s.paused = p; last = performance.now(); });

  const burst = (x, y, c, n = 12) => { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 0.1 + Math.random() * 0.3; s.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c }); } };
  let last = performance.now(), raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!s.paused && !s.over) {
      s.t += dt; s.active += dt * 1000;
      const k = 0.9 * dt;
      if (keys.ArrowLeft || keys.a || keys.A) s.tx = Math.max(0.05, s.tx - k);
      if (keys.ArrowRight || keys.d || keys.D) s.tx = Math.min(0.95, s.tx + k);
      if (keys.ArrowUp || keys.w || keys.W) s.ty = Math.max(0.35, s.ty - k);
      if (keys.ArrowDown || keys.s || keys.S) s.ty = Math.min(0.92, s.ty + k);
      s.x += (s.tx - s.x) * Math.min(1, dt * 7); s.y += (s.ty - s.y) * Math.min(1, dt * 7);
      s.trail.push({ x: s.x, y: s.y, life: 1 });
      s.nextRock -= dt; s.nextOrb -= dt;
      if (s.nextRock <= 0) { s.rocks.push({ x: 0.05 + rand() * 0.9, y: -0.08, r: 0.026 + rand() * 0.04, v: 0.28 + s.t * 0.006 + rand() * 0.18, drift: (rand() - 0.5) * 0.08, rot: rand() * 6, g: false }); s.nextRock = Math.max(0.42, 0.95 - s.t * 0.011) * (0.8 + rand() * 0.5); }
      if (s.nextOrb <= 0) { s.orbs.push({ x: 0.08 + rand() * 0.84, y: -0.05, v: 0.22 }); s.nextOrb = 1.8 + rand() * 1.6; }
      const asp = H / W, px = s.x, py = s.y * asp;
      for (const r of s.rocks) {
        r.y += r.v * dt; r.x += r.drift * dt; r.rot += dt;
        const dx = r.x - px, dy = r.y * asp - py, d = Math.hypot(dx, dy);
        if (d < r.r * 0.86 + 0.018) { return die(); }
        if (!r.g && d < r.r + 0.075) { r.g = true; s.graze++; s.floaters.push({ x: s.x, y: s.y, t: '+8', life: 1 }); haptic('light'); }
      }
      for (const o of s.orbs) {
        o.y += o.v * dt;
        if (!o.got && Math.hypot(o.x - px, o.y * asp - py) < 0.055) { o.got = true; s.orbsGot++; burst(o.x, o.y, '#22e5ff'); s.floaters.push({ x: o.x, y: o.y, t: '+40', life: 1 }); haptic('medium'); }
      }
      s.rocks = s.rocks.filter((r) => r.y < 1.15); s.orbs = s.orbs.filter((o) => o.y < 1.1 && !o.got);
      ctx.setScore(score());
      hud.children[0].textContent = `${(s.active / 1000).toFixed(1)} c · энергия ${s.orbsGot}`;
      hud.children[1].textContent = `near-miss ${s.graze}`;
      ctx.setSub('держись в пустоте');
    }
    draw(now);
  }
  function draw() {
    g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#05030d'); bg.addColorStop(1, '#0d0620'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (const st of stars) { st.y += (s.paused || s.over ? 0 : 0.0035 * st.z); if (st.y > 1) st.y = 0; g.fillStyle = `rgba(255,255,255,${0.3 + st.z * 0.5})`; g.fillRect(st.x * W, st.y * H, st.z * 1.6, st.z * 3.2); }
    if (s.shake > 0 && settings.effects) { g.save(); g.translate((Math.random() - 0.5) * 12 * s.shake, (Math.random() - 0.5) * 12 * s.shake); s.shake -= 0.06; }
    for (const o of s.orbs) { g.fillStyle = '#22e5ff'; g.shadowColor = '#22e5ff'; g.shadowBlur = 20; g.beginPath(); g.arc(o.x * W, o.y * H, W * 0.022, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#d9fbff'; g.beginPath(); g.arc(o.x * W, o.y * H, W * 0.009, 0, 7); g.fill(); }
    for (const r of s.rocks) {
      g.save(); g.translate(r.x * W, r.y * H); g.rotate(r.rot);
      g.fillStyle = '#1b1030'; g.strokeStyle = r.g ? '#ffc94d' : '#ff5d5d'; g.lineWidth = 3; g.shadowColor = r.g ? '#ffc94d' : '#ff5d5d'; g.shadowBlur = 14;
      g.beginPath(); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283, rr = r.r * W * (0.82 + ((i * 37) % 5) * 0.06); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    g.shadowBlur = 0;
    for (const t of s.trail) { g.fillStyle = `rgba(34,229,255,${t.life * 0.35})`; g.beginPath(); g.arc(t.x * W, t.y * H, 5 * t.life, 0, 7); g.fill(); t.life -= 0.08; }
    s.trail = s.trail.filter((t) => t.life > 0);
    for (const p of s.parts) { p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.life -= 0.04; g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c; g.fillRect(p.x * W, p.y * H, 4, 4); }
    g.globalAlpha = 1; s.parts = s.parts.filter((p) => p.life > 0);
    if (!s.over) {
      g.save(); g.translate(s.x * W, s.y * H); g.shadowColor = '#22e5ff'; g.shadowBlur = 20; g.fillStyle = '#071a22'; g.strokeStyle = '#22e5ff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, -W * 0.04); g.lineTo(W * 0.03, W * 0.035); g.lineTo(0, W * 0.02); g.lineTo(-W * 0.03, W * 0.035); g.closePath(); g.fill(); g.stroke(); g.restore(); g.shadowBlur = 0;
    }
    g.font = '800 18px Manrope'; g.textAlign = 'center';
    for (const f of s.floaters) { g.globalAlpha = f.life; g.fillStyle = f.t === '+40' ? '#22e5ff' : '#ffc94d'; g.fillText(f.t, f.x * W, f.y * H - (1 - f.life) * 40 - 20); f.life -= 0.03; }
    g.globalAlpha = 1; s.floaters = s.floaters.filter((f) => f.life > 0);
    if (s.shake > 0 && settings.effects) g.restore();
    if (s.paused && !s.over) { g.fillStyle = 'rgba(5,5,10,.7)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = '800 24px Manrope'; g.fillText('ПАУЗА — коснись, чтобы продолжить', W / 2, H / 2); }
  }
  async function die() {
    if (s.over) return;
    s.over = true; s.shake = 1; burst(s.x, s.y, '#ff5d5d', 30); haptic('error'); ctx.setScore(score());
    for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 30));
    try { await ctx.act({ type: 'submit', claim: { durationMs: Math.round(s.active), orbs: s.orbsGot, graze: s.graze } }); } catch (e) { ctx.fail(e.message); }
  }
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', vis); };
}
