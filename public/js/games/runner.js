import { h, haptic, dprCap } from '../ui.js';
import { settings } from '../settings.js';

// NEON RUNNER — three lanes, perspective road, coin chains (combo) and shields.
// The server re-validates distance/coins/combo against the elapsed session time.
function hashSeed(s) { let a = 2166136261; for (const c of String(s)) { a ^= c.charCodeAt(0); a = Math.imul(a, 16777619); } return a >>> 0; }
function prng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function mount(ctx) {
  const canvas = h('canvas');
  const hud = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  ctx.root.append(canvas, hud);
  const g = canvas.getContext('2d');
  const rand = prng(hashSeed(ctx.config.seed));
  const VIEW = 70;            // metres of visible track
  const COIN_GAP = 10;        // metres between coins (keeps the pickup rate under the server cap)
  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = dprCap();
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const s = {
    lane: 1, x: 1, dist: 0, coins: 0, combo: 1, chain: 0, lastCoinAt: -99, maxCombo: 1, comboPoints: 0,
    shield: false, obs: [], pick: [], nextObs: 60, nextCoin: 30, nextShield: 220, t: 0, over: false, paused: false,
    flash: 0, floaters: [], startedAt: 0, active: 0, shake: 0, parts: [],
  };
  const speed = () => Math.min(28, 12 + s.t * 0.22);

  function spawn() {
    while (s.nextObs < s.dist + VIEW) {
      const d = s.nextObs;
      const blocked = rand() < 0.35 ? 2 : 1;
      const lanes = [0, 1, 2];
      const free = lanes[Math.floor(rand() * 3)];
      for (const l of lanes) if (blocked === 2 ? l !== free : l === free) s.obs.push({ lane: l, d });
      s.nextObs += Math.max(16, 34 - s.t * 0.25) + rand() * 10;
    }
    while (s.nextCoin < s.dist + VIEW) {
      const d = s.nextCoin;
      const busy = new Set(s.obs.filter((o) => Math.abs(o.d - d) < 7).map((o) => o.lane));
      const open = [0, 1, 2].filter((l) => !busy.has(l));
      if (open.length) s.pick.push({ lane: open[Math.floor(rand() * open.length)], d, type: 'coin' });
      s.nextCoin += COIN_GAP;
    }
    if (s.nextShield < s.dist + VIEW) {
      const d = s.nextShield + 5;
      const busy = new Set(s.obs.filter((o) => Math.abs(o.d - d) < 8).map((o) => o.lane));
      const open = [0, 1, 2].filter((l) => !busy.has(l));
      if (open.length) s.pick.push({ lane: open[0], d, type: 'shield' });
      s.nextShield += 260 + rand() * 120;
    }
  }

  function move(dir) {
    if (s.over || s.paused) return;
    const n = Math.max(0, Math.min(2, s.lane + dir));
    if (n !== s.lane) { s.lane = n; haptic('light'); }
  }
  function keydown(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') move(-1);
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') move(1);
  }
  let tx = null, ty = null;
  const pdown = (e) => { tx = e.clientX; ty = e.clientY; };
  const pup = (e) => {
    if (tx === null) return;
    const dx = e.clientX - tx, dy = e.clientY - ty;
    if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1);
    else if (Math.abs(dx) < 12) { const r = canvas.getBoundingClientRect(); move(e.clientX < r.left + r.width / 2 ? -1 : 1); }
    tx = null;
  };
  window.addEventListener('keydown', keydown);
  canvas.addEventListener('pointerdown', pdown);
  canvas.addEventListener('pointerup', pup);
  const vis = () => { if (document.hidden) s.paused = true; };
  document.addEventListener('visibilitychange', vis);
  ctx.onPause((p) => { s.paused = p; last = performance.now(); });

  const horizon = () => H * 0.2;
  function proj(d, lane) {
    const f = Math.max(0, 1 - d / VIEW);
    const k = Math.pow(f, 2.2);
    const y = horizon() + (H * 0.86 - horizon()) * k;
    const roadW = W * (0.06 + 0.84 * k);
    const x = W / 2 + (lane - 1) * roadW / 3;
    return { x, y, sc: 0.12 + 0.88 * k, roadW };
  }

  function hit() {
    if (s.shield) { s.shield = false; s.flash = 1; s.shake = 1; floater('ЩИТ', '#22e5ff'); haptic('warning'); return false; }
    return true;
  }
  function floater(text, color) { s.floaters.push({ text, color, life: 1 }); }

  let last = performance.now(), raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!s.paused && !s.over) {
      s.active += dt * 1000;
      s.t += dt;
      const v = speed();
      s.dist += v * dt;
      s.x += (s.lane - s.x) * Math.min(1, dt * 16);
      spawn();
      const pd = 0.9;
      for (const o of s.obs) {
        const rel = o.d - s.dist;
        if (!o.done && rel < pd && rel > -1.4 && Math.abs(s.x - o.lane) < 0.62) { o.done = true; if (hit()) return gameOver(); }
      }
      for (const p of s.pick) {
        const rel = p.d - s.dist;
        if (!p.got && rel < pd && rel > -1.4 && Math.abs(s.x - p.lane) < 0.62) {
          p.got = true;
          if (p.type === 'shield') { s.shield = true; floater('+ЩИТ', '#9d4dff'); haptic('medium'); }
          else {
            s.coins++; for (let i = 0; i < 8; i++) s.parts.push({ x: W / 2 + (s.lane - 1) * W * 0.18, y: H * 0.8, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 5, life: 1 });
            if (s.t - s.lastCoinAt <= 1.8) s.chain++; else s.chain = 0;
            s.lastCoinAt = s.t;
            s.combo = Math.min(8, 1 + Math.floor(s.chain / 2));
            s.maxCombo = Math.max(s.maxCombo, s.combo);
            s.comboPoints += 20 * (s.combo - 1);
            floater(s.combo > 1 ? `x${s.combo}` : '+20', s.combo > 1 ? '#ff4fa3' : '#ffc94d');
            haptic('light');
          }
        }
      }
      if (s.t - s.lastCoinAt > 1.8 && s.combo > 1) { s.combo = 1; s.chain = 0; }
      s.obs = s.obs.filter((o) => o.d > s.dist - 3);
      s.pick = s.pick.filter((p) => p.d > s.dist - 3 && !p.got);
      ctx.setScore(score());
      hud.children[0].textContent = `${Math.floor(s.dist)} м · монет ${s.coins}`;
      hud.children[1].textContent = `комбо x${s.combo}${s.shield ? ' · щит' : ''}`;
      ctx.setSub(`скорость ${Math.round(v * 3.6)} км/ч`);
    }
    draw(now);
  }
  const score = () => Math.floor(s.dist) + s.coins * 20 + s.comboPoints;

  function draw(now) {
    g.clearRect(0, 0, W, H);
    g.save(); if (s.shake > 0 && settings.effects) { g.translate((Math.random() - 0.5) * 14 * s.shake, (Math.random() - 0.5) * 14 * s.shake); s.shake = Math.max(0, s.shake - 0.06); }
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0a0614'); sky.addColorStop(0.2, '#16082e'); sky.addColorStop(1, '#05050a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // sun
    const sy = horizon();
    const sun = g.createRadialGradient(W / 2, sy, 0, W / 2, sy, W * 0.35);
    sun.addColorStop(0, 'rgba(255,79,163,.55)'); sun.addColorStop(1, 'rgba(255,79,163,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, sy + 10);
    // road
    const top = proj(VIEW, 1), bot = proj(0, 1);
    g.beginPath();
    g.moveTo(W / 2 - top.roadW / 2, top.y); g.lineTo(W / 2 + top.roadW / 2, top.y);
    g.lineTo(W / 2 + bot.roadW / 2, bot.y); g.lineTo(W / 2 - bot.roadW / 2, bot.y); g.closePath();
    const rg = g.createLinearGradient(0, top.y, 0, bot.y);
    rg.addColorStop(0, '#120a24'); rg.addColorStop(1, '#1b0f36');
    g.fillStyle = rg; g.fill();
    // scrolling grid lines
    g.lineWidth = 1.5;
    const off = s.dist % 6;
    for (let d = -off; d < VIEW; d += 6) {
      const p = proj(Math.max(0, d), 1);
      g.strokeStyle = `rgba(34,229,255,${0.05 + 0.35 * (1 - d / VIEW)})`;
      g.beginPath(); g.moveTo(W / 2 - p.roadW / 2, p.y); g.lineTo(W / 2 + p.roadW / 2, p.y); g.stroke();
    }
    for (const lane of [-0.5, 0.5, 1.5, 2.5]) {
      const edge = lane === -0.5 || lane === 2.5;
      g.strokeStyle = edge ? 'rgba(157,77,255,.9)' : 'rgba(34,229,255,.35)';
      g.lineWidth = edge ? 3 : 1.5;
      g.beginPath();
      g.moveTo(W / 2 + (lane - 1) * top.roadW / 3, top.y);
      g.lineTo(W / 2 + (lane - 1) * bot.roadW / 3, bot.y);
      g.stroke();
    }
    // objects far -> near
    const items = [];
    for (const o of s.obs) { const d = o.d - s.dist; if (d > -2 && d < VIEW) items.push({ k: 'o', d, lane: o.lane }); }
    for (const p of s.pick) { const d = p.d - s.dist; if (d > -2 && d < VIEW) items.push({ k: p.type, d, lane: p.lane }); }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      const p = proj(Math.max(0, it.d), it.lane);
      const w = p.roadW / 3 * 0.62, hh = w * 0.8;
      if (it.k === 'o') {
        g.shadowColor = '#ff4d6a'; g.shadowBlur = 18 * p.sc;
        g.fillStyle = '#2a0b18'; g.strokeStyle = '#ff4d6a'; g.lineWidth = 2.5 * p.sc + 0.5;
        g.beginPath(); g.roundRect(p.x - w / 2, p.y - hh, w, hh, 6 * p.sc); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(p.x - w / 2 + 4, p.y - hh + 4); g.lineTo(p.x + w / 2 - 4, p.y - 4); g.stroke();
        g.shadowBlur = 0;
      } else if (it.k === 'coin') {
        const r = w * 0.28, bob = Math.sin(now / 160 + it.d) * 3 * p.sc;
        g.shadowColor = '#ffc94d'; g.shadowBlur = 16 * p.sc;
        g.fillStyle = '#ffc94d'; g.beginPath(); g.arc(p.x, p.y - hh * 0.5 + bob, r, 0, 7); g.fill();
        g.fillStyle = '#7a5a00'; g.beginPath(); g.arc(p.x, p.y - hh * 0.5 + bob, r * 0.55, 0, 7); g.fill();
        g.shadowBlur = 0;
      } else {
        const r = w * 0.32;
        g.shadowColor = '#9d4dff'; g.shadowBlur = 20 * p.sc;
        g.strokeStyle = '#c8a0ff'; g.lineWidth = 3 * p.sc + 1;
        g.beginPath(); g.moveTo(p.x, p.y - hh * 0.5 - r); g.lineTo(p.x + r, p.y - hh * 0.5 - r * 0.3); g.lineTo(p.x + r * 0.6, p.y - hh * 0.5 + r); g.lineTo(p.x - r * 0.6, p.y - hh * 0.5 + r); g.lineTo(p.x - r, p.y - hh * 0.5 - r * 0.3); g.closePath(); g.stroke();
        g.shadowBlur = 0;
      }
    }
    // player
    const pp = proj(0, s.x);
    const pw = pp.roadW / 3 * 0.42;
    g.save(); g.translate(pp.x, pp.y - 8);
    g.shadowColor = '#22e5ff'; g.shadowBlur = 24;
    g.fillStyle = '#071a22'; g.strokeStyle = '#22e5ff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -pw * 1.5); g.lineTo(pw, 0); g.lineTo(pw * 0.45, pw * 0.3); g.lineTo(-pw * 0.45, pw * 0.3); g.lineTo(-pw, 0); g.closePath(); g.fill(); g.stroke();
    if (s.shield) { g.strokeStyle = '#9d4dff'; g.lineWidth = 3; g.beginPath(); g.arc(0, -pw * 0.5, pw * 1.5, 0, 7); g.stroke(); }
    g.restore(); g.shadowBlur = 0;
    // flash + floaters
    if (s.flash > 0) { g.fillStyle = `rgba(34,229,255,${s.flash * 0.35})`; g.fillRect(0, 0, W, H); s.flash = Math.max(0, s.flash - 0.05); }
    g.font = '800 22px Manrope, sans-serif'; g.textAlign = 'center';
    for (const f of s.floaters) { g.fillStyle = f.color; g.globalAlpha = f.life; g.fillText(f.text, W / 2, H * 0.62 - (1 - f.life) * 60); f.life -= 0.025; }
    g.globalAlpha = 1; s.floaters = s.floaters.filter((f) => f.life > 0);
    for (const p of s.parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.2; p.life -= 0.035; g.globalAlpha = Math.max(0, p.life); g.fillStyle = '#ffc94d'; g.fillRect(p.x, p.y, 4, 4); }
    g.globalAlpha = 1; s.parts = s.parts.filter((p) => p.life > 0);
    // speed streaks
    g.strokeStyle = 'rgba(34,229,255,.18)'; g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { const sx = ((i * 97 + s.dist * 7) % W), sy = (i * 61 + s.dist * 18) % (H * 0.7) + H * 0.2; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, sy + 16 + speed()); g.stroke(); }
    g.restore();
    if (s.paused && !s.over) {
      g.fillStyle = 'rgba(5,5,10,.7)'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.font = '800 26px Manrope'; g.fillText('ПАУЗА — коснись, чтобы продолжить', W / 2, H / 2);
    }
  }
  canvas.addEventListener('click', () => { if (s.paused && !s.over) { s.paused = false; last = performance.now(); } });

  async function gameOver() {
    if (s.over) return;
    s.over = true; s.shake = 1;
    haptic('error');
    ctx.setScore(score());
    try {
      await ctx.act({ type: 'submit', claim: { distance: Math.floor(s.dist), coins: s.coins, maxCombo: s.maxCombo, comboPoints: s.comboPoints, durationMs: Math.round(s.active) } });
    } catch (e) { ctx.fail(e.message); }
  }
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', keydown); document.removeEventListener('visibilitychange', vis); };
}
