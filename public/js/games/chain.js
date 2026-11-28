import { h, haptic } from '../ui.js';

// CHAIN BLAST — pick two nodes to ignite; every node inside a blast radius detonates in turn.
// Same propagation rule as the server, which also knows the optimal pair and scores against it.
function reach(nodes, starts) {
  const depth = new Map(starts.map((i) => [i, 0]));
  const q = starts.slice();
  while (q.length) {
    const i = q.shift();
    for (let j = 0; j < nodes.length; j++) {
      if (depth.has(j)) continue;
      if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y) <= nodes[i].r) { depth.set(j, depth.get(i) + 1); q.push(j); }
    }
  }
  return depth;
}

export function mount(ctx) {
  const levels = ctx.config.levels;
  const canvas = h('canvas');
  const info = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  const fire = h('button', { class: 'btn block', disabled: true, onclick: () => ignite() }, 'ВЗОРВАТЬ');
  const reset = h('button', { class: 'btn ghost', onclick: () => { s.sel = []; upd(); } }, 'Сброс');
  ctx.root.append(canvas, info, h('div', { class: 'row', style: { marginBottom: '6px' } }, reset, fire));
  const g = canvas.getContext('2d');
  let W = 0, H = 0;
  function resize() { const dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const s = { lv: 0, sel: [], phase: 'pick', picks: [], blast: null, total: 0, rings: [], parts: [], t0: 0 };
  const box = () => { const size = Math.min(W, H) - 20; return { size, ox: (W - size) / 2, oy: (H - size) / 2 }; };
  const nodes = () => levels[s.lv].nodes;

  function upd() {
    fire.disabled = s.sel.length !== 2 || s.phase !== 'pick';
    info.children[0].textContent = `выбрано ${s.sel.length} из 2`;
    info.children[1].textContent = `подорвано всего: ${s.total}`;
    ctx.setSub(`Уровень ${s.lv + 1} из ${levels.length} · ${nodes().length} узлов`);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (s.phase !== 'pick') return;
    const r = canvas.getBoundingClientRect(), b = box();
    const mx = (e.clientX - r.left - b.ox) / b.size, my = (e.clientY - r.top - b.oy) / b.size;
    let best = -1, bd = 0.07;
    nodes().forEach((n, i) => { const d = Math.hypot(n.x - mx, n.y - my); if (d < bd) { bd = d; best = i; } });
    if (best < 0) return;
    const at = s.sel.indexOf(best);
    if (at >= 0) s.sel.splice(at, 1); else { if (s.sel.length === 2) s.sel.shift(); s.sel.push(best); }
    haptic('light'); upd();
  });

  function ignite() {
    if (s.sel.length !== 2) return;
    const depth = reach(nodes(), s.sel);
    s.phase = 'boom'; s.t0 = performance.now(); s.blast = { depth, shown: new Set() };
    s.picks.push(s.sel.slice()); haptic('heavy'); upd();
    const maxD = Math.max(...depth.values());
    setTimeout(() => {
      s.total += depth.size; s.sel = [];
      if (s.lv + 1 < levels.length) { s.lv++; s.phase = 'pick'; s.blast = null; s.rings = []; upd(); }
      else { s.phase = 'done'; send(); }
      ctx.setScore(s.total * 12);
    }, 700 + (maxD + 1) * 330 + 500);
    fire.disabled = true;
  }
  async function send() { try { await ctx.act({ type: 'submit', picks: s.picks }); } catch (e) { ctx.fail(e.message); } }

  let raf = 0;
  function draw(now) {
    raf = requestAnimationFrame(draw);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#05050a'; g.fillRect(0, 0, W, H);
    const { size, ox, oy } = box();
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.strokeRect(ox, oy, size, size);
    const ns = nodes();
    const elapsed = now - s.t0;
    ns.forEach((n, i) => {
      const x = ox + n.x * size, y = oy + n.y * size, d = s.blast ? s.blast.depth.get(i) : undefined;
      const boomAt = d === undefined ? Infinity : 400 + d * 330;
      const gone = s.phase !== 'pick' && elapsed > boomAt;
      if (s.phase === 'boom' && d !== undefined && elapsed > boomAt && !s.blast.shown.has(i)) { s.blast.shown.add(i); s.rings.push({ x, y, r: 4, max: n.r * size, life: 1 }); for (let k = 0; k < 10; k++) { const a = Math.random() * 7, v = 1 + Math.random() * 3; s.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 }); } haptic('light'); }
      const sel = s.sel.includes(i);
      if (sel || s.phase === 'pick') { g.strokeStyle = sel ? 'rgba(255,201,77,.55)' : 'rgba(255,255,255,.07)'; g.setLineDash([4, 6]); g.beginPath(); g.arc(x, y, n.r * size, 0, 7); g.stroke(); g.setLineDash([]); }
      if (gone) return;
      const col = sel ? '#ffc94d' : '#22e5ff';
      g.fillStyle = '#0b1220'; g.strokeStyle = col; g.lineWidth = 3; g.shadowColor = col; g.shadowBlur = sel ? 22 : 10;
      g.beginPath(); g.arc(x, y, size * 0.022 + (sel ? Math.sin(now / 120) * 2 : 0), 0, 7); g.fill(); g.stroke(); g.shadowBlur = 0;
      if (sel) { g.fillStyle = '#ffc94d'; g.font = '800 13px "DM Mono"'; g.textAlign = 'center'; g.fillText(String(s.sel.indexOf(i) + 1), x, y - size * 0.04); }
    });
    for (const r of s.rings) { r.r += (r.max - r.r) * 0.09 + 0.6; r.life -= 0.022; g.globalAlpha = Math.max(0, r.life); g.strokeStyle = '#ff9f1c'; g.lineWidth = 4; g.shadowColor = '#ff9f1c'; g.shadowBlur = 20; g.beginPath(); g.arc(r.x, r.y, r.r, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,159,28,.1)'; g.fill(); }
    g.globalAlpha = 1; g.shadowBlur = 0; s.rings = s.rings.filter((r) => r.life > 0);
    for (const p of s.parts) { p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy *= 0.96; p.life -= 0.03; g.globalAlpha = Math.max(0, p.life); g.fillStyle = '#ffd27a'; g.fillRect(p.x, p.y, 3, 3); }
    g.globalAlpha = 1; s.parts = s.parts.filter((p) => p.life > 0);
    if (s.phase === 'boom') { g.fillStyle = '#fff'; g.font = '800 22px Manrope'; g.textAlign = 'center'; g.fillText(`цепь: ${[...s.blast.shown].length}`, W / 2, oy + 24); }
  }
  upd(); ctx.setScore(0); raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
