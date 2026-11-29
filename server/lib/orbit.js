'use strict';
/*
 * ORBIT STRIKE physics. Only + - * / and sqrt are used inside the simulation, which IEEE-754 defines exactly,
 * so the browser (public/js/games/orbit-sim.js, identical code) and the server replay a shot bit-for-bit.
 * Launch vectors travel as integers, so no trigonometry is ever part of the verified path.
 */
const { rng, randInt, shuffle } = require('./prng');

const DT = 1 / 60, MAX_STEPS = 900, MAX_SPEED = 800, STAR_R = 24, WELL_R = 24;

function accel(wells, x, y) {
  let ax = 0, ay = 0;
  for (let i = 0; i < wells.length; i++) {
    const w = wells[i];
    const dx = w.x - x, dy = w.y - y;
    const d2 = dx * dx + dy * dy + 900;
    const inv = w.k / (d2 * Math.sqrt(d2));
    ax += dx * inv; ay += dy * inv;
  }
  return [ax, ay];
}

function simulate(level, vx, vy, withPath) {
  let x = level.start[0], y = level.start[1], px = vx, py = vy;
  const got = [];
  const path = withPath ? [[x, y]] : null;
  const t = level.target;
  for (let s = 1; s <= MAX_STEPS; s++) {
    const a = accel(level.wells, x, y);
    px += a[0] * DT; py += a[1] * DT;
    x += px * DT; y += py * DT;
    if (withPath) path.push([x, y]);
    for (let i = 0; i < level.wells.length; i++) {
      const w = level.wells[i], dx = w.x - x, dy = w.y - y;
      if (dx * dx + dy * dy <= w.r * w.r) return { end: 'dead', step: s, stars: got, path };
    }
    for (let i = 0; i < level.stars.length; i++) {
      if (got.indexOf(i) >= 0) continue;
      const dx = level.stars[i].x - x, dy = level.stars[i].y - y;
      if (dx * dx + dy * dy <= STAR_R * STAR_R) got.push(i);
    }
    const dx = t.x - x, dy = t.y - y;
    if (dx * dx + dy * dy <= t.r * t.r) return { end: 'hit', step: s, stars: got, path };
    if (x < -150 || x > 1150 || y < -150 || y > 1150) return { end: 'oob', step: s, stars: got, path };
  }
  return { end: 'timeout', step: MAX_STEPS, stars: got, path };
}

// UI aiming grid: angle (deg, up is positive) + power -> integer launch vector
function aim(angleDeg, power) {
  const a = (angleDeg * Math.PI) / 180;
  return [Math.round(power * Math.cos(a)), -Math.round(power * Math.sin(a))];
}
const ANGLES = []; for (let a = -80; a <= 80; a += 2) ANGLES.push(a);
const POWERS = []; for (let p = 200; p <= 700; p += 10) POWERS.push(p);

function makeLevel(r, nWells, repel) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const start = [90, Math.round(250 + r() * 500)];
    const target = { x: Math.round(880 + r() * 60), y: Math.round(150 + r() * 700), r: 38 };
    const wells = [];
    let guard = 0;
    while (wells.length < nWells && guard++ < 300) {
      const x = Math.round(260 + r() * 500), y = Math.round(100 + r() * 800);
      const far = (px, py, d) => Math.hypot(px - x, py - y) > d;
      if (wells.every((w) => far(w.x, w.y, 170)) && far(start[0], start[1], 150) && far(target.x, target.y, 140)) {
        const isRep = repel && wells.length === nWells - 1;
        wells.push({ x, y, k: Math.round(isRep ? -(900000 + r() * 600000) : 1200000 + r() * 1600000), r: WELL_R });
      }
    }
    if (wells.length < nWells) continue;
    const level = { start, target, wells, stars: [] };
    const sols = [];
    for (const a of ANGLES) for (const p of POWERS) {
      const v = aim(a, p);
      if (simulate(level, v[0], v[1]).end === 'hit') sols.push(v);
    }
    if (sols.length < 1) continue;
    // reject levels that a plain straight shot at the portal would solve: gravity must matter
    const direct = Math.atan2(-(target.y - start[1]), target.x - start[0]) * 180 / Math.PI;
    let easy = false;
    for (const a of ANGLES) {
      if (Math.abs(a - direct) > 3) continue;
      for (const p of POWERS) { const v = aim(a, p); if (simulate(level, v[0], v[1]).end === 'hit') easy = true; }
    }
    if (easy) continue;
    const pick = sols[randInt(r, sols.length)];
    const sim = simulate(level, pick[0], pick[1], true);
    const stars = [];
    for (const f of [0.3, 0.55, 0.8]) {
      const pt = sim.path[Math.floor(sim.path.length * f)];
      const ok = pt && level.wells.every((w) => Math.hypot(w.x - pt[0], w.y - pt[1]) > 60) && stars.every((s) => Math.hypot(s.x - pt[0], s.y - pt[1]) > 70);
      if (ok) stars.push({ x: Math.round(pt[0]), y: Math.round(pt[1]) });
    }
    level.stars = stars;
    level.solutions = sols.length;
    return level;
  }
  throw new Error('orbit level generation failed');
}

function orbitCreate(seed) {
  const r = rng('orbit:' + seed);
  const levels = [makeLevel(r, 2, false), makeLevel(r, 3, false), makeLevel(r, 3, true), makeLevel(r, 4, true)];
  return {
    state: { levels },
    config: { shots: 3, levels: levels.map((l) => ({ start: l.start, target: l.target, wells: l.wells, stars: l.stars })) },
  };
}

function orbitSubmit(state, shotsByLevel, elapsedMs) {
  if (!Array.isArray(shotsByLevel) || shotsByLevel.length !== state.levels.length) return { reject: 'Неверный формат' };
  let score = 0, solved = 0, perfect = 0, stars = 0, totalShots = 0;
  for (let i = 0; i < state.levels.length; i++) {
    const lv = state.levels[i], shots = shotsByLevel[i];
    if (!Array.isArray(shots) || shots.length < 1 || shots.length > 3) return { reject: 'Неверные выстрелы' };
    const got = new Set();
    let hitAt = -1;
    for (let k = 0; k < shots.length; k++) {
      const s = shots[k];
      if (!Array.isArray(s) || s.length !== 2 || !Number.isInteger(s[0]) || !Number.isInteger(s[1]) || Math.hypot(s[0], s[1]) > MAX_SPEED) return { reject: 'Неверный запуск' };
      totalShots++;
      const res = simulate(lv, s[0], s[1]);
      res.stars.forEach((x) => got.add(x));
      if (res.end === 'hit') { hitAt = k; break; }
      if (k === shots.length - 1 && shots.length < 3) return { reject: 'Уровень не завершён' };
    }
    stars += got.size;
    if (hitAt >= 0) { solved++; if (hitAt === 0) perfect++; score += 300 + (2 - hitAt) * 150 + got.size * 100; }
    else score += got.size * 40;
  }
  if (elapsedMs < totalShots * 700) return { reject: 'Слишком быстро для человека' };
  return { result: { score, won: solved >= 3, stats: { solved, perfectLevels: perfect, stars, shots: totalShots, seconds: Math.round(elapsedMs / 1000) } } };
}

// Level generation costs a few hundred ms, so finished games are pre-built in the background.
const pool = [];
function refill() {
  if (pool.length >= 6) return;
  try { pool.push(orbitCreate(require('crypto').randomUUID())); } catch (_) { /* retry later */ }
  if (pool.length < 6) setTimeout(refill, 150).unref();
}
function orbitFromPool() {
  const g = pool.shift() || orbitCreate(require('crypto').randomUUID());
  setTimeout(refill, 50).unref();
  return g;
}
setTimeout(refill, 1000).unref();

module.exports = { orbitFromPool, simulate, aim, accel, orbitCreate, orbitSubmit, ANGLES, POWERS, MAX_SPEED, DT, MAX_STEPS };
