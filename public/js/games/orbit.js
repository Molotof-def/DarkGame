import { h, haptic, dprCap } from '../ui.js';
import { settings } from '../settings.js';
import { simulate, aim } from './orbit-sim.js';

// ORBIT STRIKE — gravitational slingshot. The client animates a shot with the same physics as the server;
// only the integer launch vectors are sent, and the server replays every shot to score the run.
export function mount(ctx) {
  const levels = ctx.config.levels;
  const canvas = h('canvas');
  const angle = h('input', { class: 'slider', type: 'range', min: '-80', max: '80', step: '1', value: '20', 'aria-label': 'Угол' });
  const power = h('input', { class: 'slider', type: 'range', min: '150', max: '700', step: '5', value: '420', 'aria-label': 'Сила' });
  const info = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  const fire = h('button', { class: 'btn block', onclick: () => shoot() }, 'ЗАПУСК');
  ctx.root.append(canvas, info,
    h('div', { class: 'row', style: { gap: '10px' } }, h('span', { class: 'sub mono' }, 'угол'), angle, h('span', { class: 'sub mono' }, 'сила'), power),
    h('div', { style: { height: '6px' } }), fire);
  const g = canvas.getContext('2d');
  let W = 0, H = 0;
  function resize() { const dpr = dprCap(); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const s = { lv: 0, shotsLeft: 3, shots: [], all: [], collected: new Set(), totalStars: 0, anim: null, phase: 'aim', paused: false, parts: [], solved: 0, msg: null, t: 0 };
  const box = () => { const size = Math.min(W, H) - 14; return { size, ox: (W - size) / 2, oy: (H - size) / 2, k: size / 1000 }; };
  const L = () => levels[s.lv];
  const vec = () => aim(Number(angle.value), Number(power.value));

  function upd() {
    info.children[0].textContent = `выстрелов: ${s.shotsLeft} · звёзд ${s.totalStars + s.collected.size}`;
    info.children[1].textContent = `уровень ${s.lv + 1} из ${levels.length}`;
    ctx.setSub(`Уровень ${s.lv + 1} из ${levels.length}`);
    fire.disabled = s.phase !== 'aim';
  }
  // drag backwards from the probe like a slingshot
  let drag = false;
  const toWorld = (e) => { const r = canvas.getBoundingClientRect(), b = box(); return [(e.clientX - r.left - b.ox) / b.k, (e.clientY - r.top - b.oy) / b.k]; };
  const setFromDrag = (e) => {
    const [wx, wy] = toWorld(e), [sx, sy] = L().start;
    const dx = sx - wx, dy = wy - sy; // pulling back-left/down launches right/up
    const pw = Math.max(150, Math.min(700, Math.hypot(dx, dy) * 2.2));
    const ang = Math.max(-80, Math.min(80, (Math.atan2(dy, dx) * 180) / Math.PI));
    angle.value = Math.round(ang); power.value = Math.round(pw / 5) * 5;
  };
  canvas.addEventListener('pointerdown', (e) => { if (s.phase !== 'aim' || s.paused) return; drag = true; canvas.setPointerCapture(e.pointerId); setFromDrag(e); });
  canvas.addEventListener('pointermove', (e) => { if (drag) setFromDrag(e); });
  canvas.addEventListener('pointerup', () => { if (drag) { drag = false; shoot(); } });
  const onKey = (e) => {
    if (s.phase !== 'aim' || s.paused) return;
    if (e.key === 'ArrowUp') angle.value = Math.min(80, Number(angle.value) + 1);
    else if (e.key === 'ArrowDown') angle.value = Math.max(-80, Number(angle.value) - 1);
    else if (e.key === 'ArrowRight') power.value = Math.min(700, Number(power.value) + 5);
    else if (e.key === 'ArrowLeft') power.value = Math.max(150, Number(power.value) - 5);
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(); }
  };
  window.addEventListener('keydown', onKey);
  ctx.onPause((p) => { s.paused = p; });

  function shoot() {
    if (s.phase !== 'aim' || s.paused) return;
    const [vx, vy] = vec();
    const res = simulate(L(), vx, vy, true);
    s.shots.push([vx, vy]); s.shotsLeft--; s.phase = 'fly'; haptic('medium');
    s.anim = { res, i: 0, trail: [] };
    upd();
  }
  function endShot() {
    const { res } = s.anim;
    res.stars.forEach((i) => s.collected.add(i));
    s.anim = null;
    if (res.end === 'hit') { s.msg = { t: 'ПОРТАЛ!', c: '#3dff9a', life: 1 }; burst(L().target.x, L().target.y, '#3dff9a', 40); haptic('success'); s.solved++; return nextLevel(900); }
    s.msg = { t: res.end === 'dead' ? 'ЗОНД УНИЧТОЖЕН' : 'МИМО', c: '#ff4d6a', life: 1 }; haptic('error');
    if (s.shotsLeft > 0) { s.phase = 'aim'; upd(); } else nextLevel(900);
  }
  function nextLevel(delay) {
    s.phase = 'wait'; upd();
    setTimeout(() => {
      s.all.push(s.shots.slice()); s.totalStars += s.collected.size; s.collected = new Set(); s.shots = [];
      if (s.lv + 1 < levels.length) { s.lv++; s.shotsLeft = 3; s.phase = 'aim'; upd(); }
      else { s.phase = 'done'; send(); }
      ctx.setScore(runScore());
    }, delay);
  }
  const runScore = () => s.totalStars * 100 + s.solved * 300;
  async function send() { try { await ctx.act({ type: 'submit', shots: s.all }); } catch (e) { ctx.fail(e.message); } }
  function burst(wx, wy, c, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 4; s.parts.push({ wx, wy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c }); } }

  let raf = 0;
  function draw(now) {
    raf = requestAnimationFrame(draw);
    if (s.paused) return;
    s.t += 1;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#05050a'; g.fillRect(0, 0, W, H);
    const { size, ox, oy, k } = box();
    const X = (wx) => ox + wx * k, Y = (wy) => oy + wy * k;
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; g.strokeRect(ox, oy, size, size);
    for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(X(i * 100), oy); g.lineTo(X(i * 100), oy + size); g.moveTo(ox, Y(i * 100)); g.lineTo(ox + size, Y(i * 100)); g.stroke(); }
    const lv = L();
    // wells
    for (const w of lv.wells) {
      const rep = w.k < 0, c = rep ? '#ff4fa3' : '#9d4dff', r = w.r * k;
      const halo = g.createRadialGradient(X(w.x), Y(w.y), r, X(w.x), Y(w.y), r * 5);
      halo.addColorStop(0, c + '55'); halo.addColorStop(1, c + '00'); g.fillStyle = halo; g.beginPath(); g.arc(X(w.x), Y(w.y), r * 5, 0, 7); g.fill();
      g.strokeStyle = c; g.lineWidth = 2; g.setLineDash([5, 7]); g.lineDashOffset = -s.t * (rep ? -0.6 : 0.6);
      g.beginPath(); g.arc(X(w.x), Y(w.y), r * 2.2, 0, 7); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#0a0612'; g.shadowColor = c; g.shadowBlur = 18; g.beginPath(); g.arc(X(w.x), Y(w.y), r, 0, 7); g.fill(); g.stroke(); g.shadowBlur = 0;
    }
    // stars
    lv.stars.forEach((st, i) => {
      if (s.collected.has(i)) return;
      const pulse = 1 + Math.sin(s.t / 12 + i) * 0.15;
      g.fillStyle = '#ffc94d'; g.shadowColor = '#ffc94d'; g.shadowBlur = 14; g.beginPath();
      for (let p = 0; p < 10; p++) { const a = (p / 10) * 6.283 - 1.57, rr = (p % 2 ? 6 : 13) * pulse; g.lineTo(X(st.x) + Math.cos(a) * rr, Y(st.y) + Math.sin(a) * rr); }
      g.closePath(); g.fill(); g.shadowBlur = 0;
    });
    // portal
    const t = lv.target;
    for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(61,255,154,${0.8 - i * 0.22})`; g.lineWidth = 3; g.shadowColor = '#3dff9a'; g.shadowBlur = 16; g.beginPath(); g.arc(X(t.x), Y(t.y), t.r * k * (1 - i * 0.25) + Math.sin(s.t / 10 + i) * 2, 0, 7); g.stroke(); }
    g.shadowBlur = 0;
    // start pad
    g.fillStyle = '#22e5ff'; g.shadowColor = '#22e5ff'; g.shadowBlur = 16; g.beginPath(); g.arc(X(lv.start[0]), Y(lv.start[1]), 8, 0, 7); g.fill(); g.shadowBlur = 0;
    // aim preview
    if (s.phase === 'aim') {
      const [vx, vy] = vec();
      if (settings.hints) {
        const pv = simulate(lv, vx, vy, true);
        g.fillStyle = 'rgba(255,255,255,.55)';
        for (let i = 0; i < Math.min(pv.path.length, 110); i += 5) { g.beginPath(); g.arc(X(pv.path[i][0]), Y(pv.path[i][1]), 2.2, 0, 7); g.fill(); }
      }
      g.strokeStyle = '#22e5ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(lv.start[0]), Y(lv.start[1])); g.lineTo(X(lv.start[0] + vx * 0.16), Y(lv.start[1] + vy * 0.16)); g.stroke();
    }
    // flying probe
    if (s.anim) {
      const a = s.anim;
      for (let n = 0; n < 3 && a.i < a.res.path.length - 1; n++) { a.i++; a.trail.push(a.res.path[a.i]); }
      for (let i = 0; i < a.trail.length; i++) { g.fillStyle = `rgba(34,229,255,${(i / a.trail.length) * 0.5})`; g.beginPath(); g.arc(X(a.trail[i][0]), Y(a.trail[i][1]), 2.6, 0, 7); g.fill(); }
      const p = a.res.path[a.i];
      g.fillStyle = '#fff'; g.shadowColor = '#22e5ff'; g.shadowBlur = 20; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 6, 0, 7); g.fill(); g.shadowBlur = 0;
      a.res.stars.forEach((idx) => {
        const st = lv.stars[idx];
        if (!s.collected.has(idx) && Math.hypot(p[0] - st.x, p[1] - st.y) < 30) { s.collected.add(idx); burst(st.x, st.y, '#ffc94d', 14); haptic('light'); ctx.setScore(runScore() + s.collected.size * 100); }
      });
      if (a.i >= a.res.path.length - 1) {
        if (a.res.end === 'dead') { burst(p[0], p[1], '#ff4d6a', 30); }
        endShot();
      }
    }
    for (const p of s.parts) { p.wx += p.vx; p.wy += p.vy; p.vx *= 0.95; p.vy *= 0.95; p.life -= 0.03; g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c; g.fillRect(X(p.wx), Y(p.wy), 3, 3); }
    g.globalAlpha = 1; s.parts = s.parts.filter((p) => p.life > 0);
    if (s.msg) { g.globalAlpha = Math.max(0, s.msg.life); g.fillStyle = s.msg.c; g.font = '800 26px Manrope'; g.textAlign = 'center'; g.fillText(s.msg.t, W / 2, oy + 40 - (1 - s.msg.life) * 20); g.globalAlpha = 1; s.msg.life -= 0.016; if (s.msg.life <= 0) s.msg = null; }
  }
  upd(); ctx.setScore(0); raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', onKey); };
}
