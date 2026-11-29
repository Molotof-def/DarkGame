import { h, haptic, dprCap } from '../ui.js';

// REACTOR CORE — lock the needle inside the zone. Angles are degrees clockwise from the top.
// The server recomputes every hit from the round parameters and the reported tap time.
const angDist = (a, b) => { const d = Math.abs((((a - b) % 360) + 360) % 360); return d > 180 ? 360 - d : d; };

export function mount(ctx) {
  const rounds = ctx.config.rounds;
  const canvas = h('canvas');
  const hud = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  const tapBtn = h('button', { class: 'btn block', style: { margin: '6px 0', minHeight: '56px', fontSize: '16px' } }, 'ЗАХВАТ  (пробел)');
  ctx.root.append(canvas, hud, tapBtn);
  const g = canvas.getContext('2d');
  let W = 0, H = 0;
  function resize() {
    const dpr = dprCap();
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize); resize(); ro.observe(canvas);

  const s = { i: 0, lives: ctx.config.lives, streak: 0, score: 0, taps: [], start: 0, phase: 'wait', until: 0, msg: '', msgColor: '#fff', msgT: 0, rings: [], hits: 0, perfect: 0, paused: false, lockAngle: null };
  const rd = () => rounds[s.i];
  const angleAt = (t) => rd().start + rd().dir * rd().speed * (t / 1000);

  function beginRound() { s.phase = 'run'; s.start = performance.now(); s.lockAngle = null; }
  function scheduleRound(delay = 800) { s.phase = 'wait'; s.until = performance.now() + delay; }
  function finishRound(t) {
    s.taps.push(t);
    if (s.lives <= 0 || s.i + 1 >= rounds.length) { s.phase = 'done'; submit(); return; }
    s.i++; scheduleRound(850);
  }
  function tap() {
    if (s.phase !== 'run' || s.paused) return;
    const t = performance.now() - s.start;
    if (t < 80) return;
    const off = angDist(angleAt(t), rd().center) / rd().half;
    s.lockAngle = angleAt(t);
    if (off <= 1) {
      s.streak++; s.hits++;
      const perfect = off <= 0.12; if (perfect) s.perfect++;
      const mult = 1 + Math.min(s.streak - 1, 10) * 0.1;
      s.score += Math.round((100 * Math.pow(1 - off, 1.5) + (perfect ? 40 : 0)) * mult);
      say(perfect ? 'ИДЕАЛЬНО' : off < 0.5 ? 'ТОЧНО' : 'ХОРОШО', perfect ? '#3dff9a' : '#22e5ff'); haptic(perfect ? 'success' : 'medium');
    } else {
      s.lives--; s.streak = 0; say('МИМО', '#ff4d6a'); haptic('error');
    }
    s.rings.push({ a: s.lockAngle, r: 0, life: 1, c: off <= 1 ? '#3dff9a' : '#ff4d6a' });
    ctx.setScore(s.score);
    s.phase = 'lock'; s.until = performance.now() + 450;
    const tt = t;
    setTimeout(() => finishRound(tt), 450);
  }
  function say(m, c) { s.msg = m; s.msgColor = c; s.msgT = 1; }
  async function submit() {
    try { await ctx.act({ type: 'submit', taps: s.taps }); } catch (e) { ctx.fail(e.message); }
  }
  const onKey = (e) => { if (e.code === 'Space') { e.preventDefault(); tap(); } };
  window.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', tap);
  tapBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  ctx.onPause((p) => {
    if (p) { s.pausedAt = performance.now(); s.paused = true; return; }
    const d = performance.now() - s.pausedAt;
    s.start += d; s.until += d; s.paused = false;
  });

  let raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (s.paused) return;
    if (s.phase === 'wait' && now >= s.until) beginRound();
    if (s.phase === 'run' && now - s.start > rd().tMax) {
      s.lives--; s.streak = 0; say('ВРЕМЯ', '#ff4d6a'); haptic('error');
      s.phase = 'lock'; const t = null;
      setTimeout(() => finishRound(t), 450);
    }
    draw(now);
  }
  function draw(now) {
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.38;
    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.6);
    bg.addColorStop(0, '#1a0a2a'); bg.addColorStop(1, '#05050a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const pt = (deg, r) => [cx + r * Math.sin(deg * Math.PI / 180), cy - r * Math.cos(deg * Math.PI / 180)];
    const rad = (deg) => (deg - 90) * Math.PI / 180;
    // ring
    g.lineWidth = R * 0.16; g.strokeStyle = '#1b1b2b'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
    const r = rd();
    if (s.phase !== 'wait' || true) {
      g.strokeStyle = '#3dff9a'; g.shadowColor = '#3dff9a'; g.shadowBlur = 22;
      g.beginPath(); g.arc(cx, cy, R, rad(r.center - r.half), rad(r.center + r.half)); g.stroke(); g.shadowBlur = 0;
      g.strokeStyle = '#eafff4'; g.lineWidth = 3; const [a, b] = pt(r.center, R - R * 0.1), [c, d] = pt(r.center, R + R * 0.1);
      g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
    }
    // needle
    let ang = s.lockAngle !== null ? s.lockAngle : s.phase === 'run' ? angleAt(now - s.start) : r.start;
    const [nx, ny] = pt(ang, R * 1.12);
    g.strokeStyle = '#ff4fa3'; g.shadowColor = '#ff4fa3'; g.shadowBlur = 18; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(nx, ny); g.stroke(); g.shadowBlur = 0;
    for (const rg of s.rings) { rg.r += R * 0.05; rg.life -= 0.035; const [rx, ry] = pt(rg.a, R); g.globalAlpha = Math.max(0, rg.life); g.strokeStyle = rg.c; g.lineWidth = 4; g.beginPath(); g.arc(rx, ry, rg.r, 0, 7); g.stroke(); g.globalAlpha = 1; }
    s.rings = s.rings.filter((rg) => rg.life > 0);
    // core
    const pulse = 0.5 + 0.5 * Math.sin(now / 200);
    g.fillStyle = `rgba(157,77,255,${0.6 + pulse * 0.3})`; g.shadowColor = '#9d4dff'; g.shadowBlur = 30;
    g.beginPath(); g.arc(cx, cy, R * 0.22, 0, 7); g.fill(); g.shadowBlur = 0;
    g.fillStyle = '#fff'; g.font = `800 ${R * 0.16}px "DM Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${s.i + 1}/${rounds.length}`, cx, cy);
    // lives
    for (let i = 0; i < ctx.config.lives; i++) { g.fillStyle = i < s.lives ? '#ff4fa3' : '#2a2a3a'; g.beginPath(); g.arc(cx - 24 + i * 24, H - 24, 7, 0, 7); g.fill(); }
    if (s.msgT > 0) { g.globalAlpha = s.msgT; g.fillStyle = s.msgColor; g.font = '800 30px Manrope'; g.fillText(s.msg, cx, cy - R * 1.35); g.globalAlpha = 1; s.msgT -= 0.025; }
    hud.children[0].textContent = `серия ×${(1 + Math.min(Math.max(s.streak - 1, 0), 10) * 0.1).toFixed(1)}`;
    hud.children[1].textContent = `попаданий ${s.hits} · идеальных ${s.perfect}`;
    ctx.setSub(`Раунд ${Math.min(s.i + 1, rounds.length)} из ${rounds.length}`);
  }
  scheduleRound(900); ctx.setScore(0);
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', onKey); };
}
