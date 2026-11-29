import { h, haptic, dprCap } from '../ui.js';

// PULSE ECHO — four-lane rhythm game. Taps are reported with song-clock timestamps;
// the server re-judges every beat against the schedule it generated.
const WINDOWS = [[45, 100, 'ИДЕАЛЬНО', '#3dff9a'], [90, 70, 'ОТЛИЧНО', '#22e5ff'], [140, 40, 'ХОРОШО', '#ffc94d'], [180, 15, 'ЕЩЁ', '#aaa']];
const LANE_COLORS = ['#ff4fa3', '#22e5ff', '#ffc94d', '#9d4dff'];
const KEYS = { d: 0, f: 1, j: 2, k: 3, D: 0, F: 1, J: 2, K: 3, 1: 0, 2: 1, 3: 2, 4: 3 };

export function mount(ctx) {
  const { beats, lanes, leadMs, travelMs } = ctx.config;
  const canvas = h('canvas');
  const hud = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  ctx.root.append(canvas, hud);
  const g = canvas.getContext('2d');
  let W = 0, H = 0;
  function resize() {
    const dpr = dprCap();
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const notes = beats.map((b) => ({ ...b, state: 'wait' }));
  const taps = [], lastTap = {}, rings = [], texts = [];
  const s = { score: 0, combo: 0, maxCombo: 0, hits: 0, perfect: 0, misses: 0, done: false, flash: [0, 0, 0, 0], pulse: 0 };
  let start = performance.now(), pausedAt = 0, paused = false;
  const clock = () => performance.now() - start;
  ctx.onPause((p) => { paused = p; if (p) pausedAt = performance.now(); else start += performance.now() - pausedAt; });
  const hitY = () => H * 0.82;

  function tap(lane) {
    if (s.done || paused) return;
    const t = Math.round(clock());
    if (lastTap[lane] !== undefined && t - lastTap[lane] < 50) return;
    lastTap[lane] = t;
    taps.push({ l: lane, t });
    s.flash[lane] = 1;
    let best = null, be = 1e9;
    for (const n of notes) if (n.state === 'wait' && n.lane === lane) { const e = Math.abs(n.t - t); if (e < be) { be = e; best = n; } }
    const w = best && WINDOWS.find(([lim]) => be <= lim);
    if (!w) { s.score = Math.max(0, s.score - 20); haptic('light'); return; }
    best.state = 'hit';
    s.combo++; s.hits++; s.maxCombo = Math.max(s.maxCombo, s.combo);
    if (w[2] === 'ИДЕАЛЬНО') s.perfect++;
    s.score += Math.round(w[1] * (1 + Math.min(s.combo, 20) * 0.05));
    rings.push({ lane, r: 8, life: 1, c: w[3] }); texts.push({ t: w[2], c: w[3], life: 1 });
    s.pulse = 1; haptic(w[2] === 'ИДЕАЛЬНО' ? 'medium' : 'light');
    ctx.setScore(s.score);
  }
  const laneAt = (x) => Math.max(0, Math.min(lanes - 1, Math.floor((x / W) * lanes)));
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); tap(laneAt(e.clientX - r.left)); });
  const onKey = (e) => { if (KEYS[e.key] !== undefined && !e.repeat) tap(KEYS[e.key]); };
  window.addEventListener('keydown', onKey);

  let raf = 0, submitted = false;
  function frame() {
    raf = requestAnimationFrame(frame);
    if (paused) return;
    const now = clock();
    for (const n of notes) if (n.state === 'wait' && now > n.t + 180) { n.state = 'miss'; s.misses++; s.combo = 0; texts.push({ t: 'МИМО', c: '#ff4d6a', life: 1 }); }
    if (!submitted && now > notes[notes.length - 1].t + 900) { submitted = true; s.done = true; send(); }
    draw(now);
  }
  async function send() { try { await ctx.act({ type: 'submit', taps }); } catch (e) { ctx.fail(e.message); } }

  function draw(now) {
    g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#07040f'); bg.addColorStop(1, `rgba(${40 + s.pulse * 40},10,${60 + s.pulse * 30},1)`);
    g.fillStyle = bg; g.fillRect(0, 0, W, H); s.pulse *= 0.93;
    const lw = W / lanes, hy = hitY(), top = 20;
    for (let i = 0; i < lanes; i++) {
      g.fillStyle = `rgba(255,255,255,${0.025 + s.flash[i] * 0.12})`; g.fillRect(i * lw, 0, lw, H);
      s.flash[i] *= 0.85;
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(i * lw, 0); g.lineTo(i * lw, H); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.shadowColor = '#fff'; g.shadowBlur = 14;
    g.beginPath(); g.moveTo(0, hy); g.lineTo(W, hy); g.stroke(); g.shadowBlur = 0;
    for (let i = 0; i < lanes; i++) {
      g.strokeStyle = LANE_COLORS[i]; g.lineWidth = 3; g.beginPath(); g.arc(i * lw + lw / 2, hy, lw * 0.3, 0, 7); g.stroke();
      g.fillStyle = LANE_COLORS[i]; g.globalAlpha = 0.5; g.font = '700 12px "DM Mono",monospace'; g.textAlign = 'center'; g.fillText('DFJK'[i], i * lw + lw / 2, hy + lw * 0.3 + 18); g.globalAlpha = 1;
    }
    for (const n of notes) {
      if (n.state !== 'wait') continue;
      const y = hy - ((n.t - now) / travelMs) * (hy - top);
      if (y < -20 || y > H + 20) continue;
      const x = n.lane * lw + lw / 2;
      g.fillStyle = LANE_COLORS[n.lane]; g.shadowColor = LANE_COLORS[n.lane]; g.shadowBlur = 18;
      g.beginPath(); g.arc(x, y, lw * 0.26, 0, 7); g.fill(); g.shadowBlur = 0;
      g.fillStyle = '#07040f'; g.beginPath(); g.arc(x, y, lw * 0.12, 0, 7); g.fill();
    }
    for (const r of rings) { r.r += 3.2; r.life -= 0.05; g.globalAlpha = Math.max(0, r.life); g.strokeStyle = r.c; g.lineWidth = 4; g.beginPath(); g.arc(r.lane * lw + lw / 2, hy, r.r, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    rings.splice(0, rings.length, ...rings.filter((r) => r.life > 0));
    const tx = texts[texts.length - 1];
    if (tx) { g.globalAlpha = Math.max(0, tx.life); g.fillStyle = tx.c; g.font = '800 26px Manrope'; g.textAlign = 'center'; g.fillText(tx.t, W / 2, H * 0.4 - (1 - tx.life) * 30); g.globalAlpha = 1; tx.life -= 0.035; if (tx.life <= 0) texts.length = 0; }
    if (now < leadMs - 200) { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '700 16px Manrope'; g.textAlign = 'center'; g.fillText('Приготовься…', W / 2, H * 0.3); }
    hud.children[0].textContent = `комбо ${s.combo} · макс ${s.maxCombo}`;
    hud.children[1].textContent = `идеальных ${s.perfect} · промахов ${s.misses}`;
    ctx.setSub(`Бит ${Math.min(beats.length, notes.filter((n) => n.state !== 'wait').length + 1)} из ${beats.length}`);
  }
  ctx.setScore(0); raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', onKey); };
}
