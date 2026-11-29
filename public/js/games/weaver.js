import { h, svg, haptic } from '../ui.js';

// SIGNAL WEAVER — rotate nodes clockwise to connect the source (left) with the sink (right).
// Tile geometry and flow rules mirror server/lib/games.js; the server re-checks the final layout.
const N = 1, E = 2, S = 4, W = 8;
const BASE = { I: N | S, L: N | E, T: N | E | W, X: N | E | S | W };
const rot = (m, k) => { let x = m; for (let i = 0; i < ((k % 4) + 4) % 4; i++) x = ((x << 1) | (x >> 3)) & 15; return x; };
const DIRS = [[-1, 0, N, S], [0, 1, E, W], [1, 0, S, N], [0, -1, W, E]];

function tileSvg(type) {
  const m = BASE[type];
  const lines = [];
  if (m & N) lines.push('<line class="ln" x1="50" y1="50" x2="50" y2="-2"/>');
  if (m & E) lines.push('<line class="ln" x1="50" y1="50" x2="102" y2="50"/>');
  if (m & S) lines.push('<line class="ln" x1="50" y1="50" x2="50" y2="102"/>');
  if (m & W) lines.push('<line class="ln" x1="50" y1="50" x2="-2" y2="50"/>');
  const t = document.createElement('template');
  t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${lines.join('')}<circle class="nd" cx="50" cy="50" r="12"/></svg>`;
  return t.content.firstChild;
}

export function mount(ctx) {
  const stages = ctx.config.stages;
  let si = 0, rots = [], vis = [], moves = [], busy = false, cleared = false;
  const answers = [];
  const t0 = performance.now();
  let pausedTotal = 0, pausedAt = 0, paused = false;
  ctx.onPause((p) => { paused = p; if (p) pausedAt = performance.now(); else pausedTotal += performance.now() - pausedAt; });
  const grid = h('div', { class: 'wgrid' });
  const hud = h('div', { class: 'hudrow' }, h('span', {}, ''), h('span', {}, ''));
  const src = h('div', { class: 'wmark' }, '▶');
  const dst = h('div', { class: 'wmark' }, '◉');
  const holder = h('div', { class: 'wrap-w' }, grid);
  const wrap = h('div', { class: 'wv' }, holder);
  ctx.root.append(wrap, hud);
  let tiles = [];

  function powered() {
    const { n, types, sr } = stages[si];
    const open = (i) => rot(BASE[types[i]], rots[i]);
    const seen = new Array(n * n).fill(false);
    const start = sr * n;
    if (!(open(start) & W)) return seen;
    seen[start] = true;
    const q = [start];
    while (q.length) {
      const cur = q.shift(); const cr = Math.floor(cur / n), cc = cur % n;
      for (const [dr, dc, bit, opp] of DIRS) {
        if (!(open(cur) & bit)) continue;
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
        const nx = nr * n + nc;
        if (seen[nx] || !(open(nx) & opp)) continue;
        seen[nx] = true; q.push(nx);
      }
    }
    return seen;
  }
  const solved = () => { const { n, types, er } = stages[si]; const idx = er * n + n - 1; return powered()[idx] && !!(rot(BASE[types[idx]], rots[idx]) & E); };

  function load() {
    const st = stages[si];
    rots = st.rots.slice(); vis = st.rots.map((r) => r * 90); moves = 0; cleared = false; delete grid.dataset.cleared;
    grid.style.gridTemplateColumns = `repeat(${st.n}, 1fr)`;
    grid.replaceChildren();
    tiles = st.types.map((type, i) => {
      const sv = tileSvg(type); sv.style.transform = `rotate(${vis[i]}deg)`;
      const b = h('button', { class: 'tile', 'aria-label': 'Повернуть узел', onclick: () => spin(i) }, sv);
      grid.append(b); return { b, sv };
    });
    src.style.left = '-2px'; src.style.top = `calc(${(st.sr + 0.5) / st.n * 100}% - 18px)`;
    dst.style.right = '-2px'; dst.style.top = `calc(${(st.er + 0.5) / st.n * 100}% - 18px)`;
    holder.append(src, dst);
    ctx.setSub(`Уровень ${si + 1} из ${stages.length} · ${st.n}×${st.n}`);
    paint();
  }
  function paint() {
    const p = powered();
    tiles.forEach((t, i) => t.b.classList.toggle('on', p[i]));
  }
  function spin(i) {
    if (busy || cleared || paused) return;
    rots[i] = (rots[i] + 1) % 4; vis[i] += 90; moves++;
    tiles[i].sv.style.transform = `rotate(${vis[i]}deg)`;
    haptic('light'); paint();
    if (solved()) {
      cleared = true; grid.dataset.cleared = '1'; haptic('success');
      answers.push({ rots: rots.slice(), moves });
      setTimeout(() => {
        if (si + 1 < stages.length) { si++; load(); }
        else { busy = true; send(); }
      }, 700);
    }
  }
  async function send() {
    try { await ctx.act({ type: 'submit', stages: answers }); } catch (e) { ctx.fail(e.message); }
  }
  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const sec = Math.floor(((paused ? pausedAt : performance.now()) - t0 - pausedTotal) / 1000);
    hud.children[0].textContent = `⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    hud.children[1].textContent = `ходов: ${answers.reduce((s, a) => s + a.moves, 0) + (cleared ? 0 : moves)}`;
  };
  load(); ctx.setScore(0); tick();
  return () => cancelAnimationFrame(raf);
}
