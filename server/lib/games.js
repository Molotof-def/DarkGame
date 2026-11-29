'use strict';
/*
 * Game rules, puzzle generation and result validation. Pure functions — no I/O.
 *
 *  cipher_zero     fully server-authoritative (secret code never leaves the server)
 *  rift_navigator  server generates mazes, replays submitted paths
 *  signal_weaver   server generates puzzles, re-evaluates submitted rotations
 *  reactor_core    server generates rounds, recomputes accuracy from tap times
 *  neon_runner     client simulation; server enforces physical plausibility caps
 */
const crypto = require('crypto');
const { rng, randInt, shuffle } = require('./prng');
const orbit = require('./orbit');

const GAMES = {
  neon_runner:    { id: 'neon_runner',    name: 'NEON RUNNER',    tagline: 'Три полосы. Ноль права на ошибку.', icon: 'runner',  minMs: 3000 },
  cipher_zero:    { id: 'cipher_zero',    name: 'CIPHER ZERO',    tagline: 'Взломай код за 8 попыток.',          icon: 'cipher',  minMs: 4000 },
  rift_navigator: { id: 'rift_navigator', name: 'RIFT NAVIGATOR', tagline: 'Три лабиринта в тумане разлома.',    icon: 'rift',    minMs: 8000 },
  reactor_core:   { id: 'reactor_core',   name: 'REACTOR CORE',   tagline: 'Поймай ядро в идеальный момент.',    icon: 'reactor', minMs: 8000 },
  signal_weaver:  { id: 'signal_weaver',  name: 'SIGNAL WEAVER',  tagline: 'Поверни узлы и верни энергию.',      icon: 'weaver',  minMs: 6000 },
  pulse_echo:     { id: 'pulse_echo',     name: 'PULSE ECHO',     tagline: 'Ритм-игра: лови удары в такт.',      icon: 'pulse',   minMs: 8000 },
  phase_lock:     { id: 'phase_lock',     name: 'PHASE LOCK',     tagline: 'Вскрой замок по сигналу «тепло-холодно».', icon: 'lock', minMs: 3000 },
  void_drift:     { id: 'void_drift',     name: 'VOID DRIFT',     tagline: 'Дрейфуй сквозь метеоры и лови энергию.', icon: 'drift', minMs: 5000 },
  orbit_strike:   { id: 'orbit_strike',   name: 'ORBIT STRIKE',   tagline: 'Гравитационная рогатка: запусти зонд в портал.', icon: 'orbit', minMs: 4000 },
  chain_blast:    { id: 'chain_blast',    name: 'CHAIN BLAST',    tagline: 'Подожги два узла — получи цепную реакцию.', icon: 'chain', minMs: 3000 },
};
const GAME_IDS = Object.keys(GAMES);
const SESSION_TTL_MS = 30 * 60 * 1000;

// ───────────────────────── CIPHER ZERO ─────────────────────────
const CIPHER_LEN = 4;
const CIPHER_MAX = 8;

function cipherCreate(random = crypto.randomInt) {
  const digits = '0123456789'.split('');
  for (let i = digits.length - 1; i > 0; i--) {
    const j = random(0, i + 1);
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  return {
    state: { code: digits.slice(0, CIPHER_LEN).join(''), guesses: [] },
    config: { length: CIPHER_LEN, maxAttempts: CIPHER_MAX, alphabet: '0123456789' },
  };
}
function cipherScore(code, guess) {
  let bulls = 0, cows = 0;
  for (let i = 0; i < CIPHER_LEN; i++) {
    if (guess[i] === code[i]) bulls++;
    else if (code.includes(guess[i])) cows++;
  }
  return { bulls, cows };
}
function cipherGuess(state, guess, elapsedMs) {
  if (typeof guess !== 'string' || !/^\d{4}$/.test(guess) || new Set(guess).size !== CIPHER_LEN) {
    return { error: 'Нужны 4 разные цифры' };
  }
  if (state.guesses.length >= CIPHER_MAX) return { error: 'Попытки закончились' };
  if (state.guesses.some((g) => g.g === guess)) return { error: 'Эта комбинация уже была' };
  const fb = cipherScore(state.code, guess);
  const guesses = state.guesses.concat([{ g: guess, ...fb }]);
  const won = fb.bulls === CIPHER_LEN;
  const done = won || guesses.length >= CIPHER_MAX;
  const out = { state: { ...state, guesses }, feedback: { guess, ...fb, attempt: guesses.length }, done, won };
  if (done) {
    const attempts = guesses.length;
    const bestBulls = Math.max(...guesses.map((g) => g.bulls));
    const sec = Math.max(0, elapsedMs / 1000);
    const score = won
      ? 600 + (CIPHER_MAX - attempts) * 120 + Math.round(Math.max(0, 240 - sec) * 2)
      : bestBulls * 40 + guesses.reduce((s, g) => s + g.cows * 5, 0);
    out.result = { score, won, stats: { attempts, bestBulls, seconds: Math.round(sec) } };
    out.reveal = state.code;
  }
  return out;
}

// ───────────────────────── RIFT NAVIGATOR ─────────────────────────
const N = 1, E = 2, S = 4, W = 8;
const DIRS = { U: [-1, 0, N, S], R: [0, 1, E, W], D: [1, 0, S, N], L: [0, -1, W, E] };
const RIFT_SIZES = [7, 9, 11];

function mazeGenerate(n, r) {
  const cells = new Array(n * n).fill(0);
  const seen = new Array(n * n).fill(false);
  const stack = [0];
  seen[0] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cr = Math.floor(cur / n), cc = cur % n;
    const opts = [];
    for (const k of Object.keys(DIRS)) {
      const [dr, dc] = DIRS[k];
      const nr = cr + dr, nc = cc + dc;
      if (nr >= 0 && nc >= 0 && nr < n && nc < n && !seen[nr * n + nc]) opts.push(k);
    }
    if (!opts.length) { stack.pop(); continue; }
    const k = opts[randInt(r, opts.length)];
    const [dr, dc, bit, opp] = DIRS[k];
    const nxt = (cr + dr) * n + (cc + dc);
    cells[cur] |= bit;
    cells[nxt] |= opp;
    seen[nxt] = true;
    stack.push(nxt);
  }
  return cells;
}
function mazeShortest(cells, n) {
  const dist = new Array(n * n).fill(-1);
  dist[0] = 0;
  const q = [0];
  while (q.length) {
    const cur = q.shift();
    if (cur === n * n - 1) return dist[cur];
    const cr = Math.floor(cur / n), cc = cur % n;
    for (const k of Object.keys(DIRS)) {
      const [dr, dc, bit] = DIRS[k];
      if (!(cells[cur] & bit)) continue;
      const nxt = (cr + dr) * n + (cc + dc);
      if (dist[nxt] < 0) { dist[nxt] = dist[cur] + 1; q.push(nxt); }
    }
  }
  return -1;
}
function riftCreate(seed = crypto.randomUUID()) {
  const r = rng('rift:' + seed);
  const stages = RIFT_SIZES.map((n) => {
    const cells = mazeGenerate(n, r);
    return { n, cells, optimal: mazeShortest(cells, n) };
  });
  return {
    state: { stages },
    config: { stages: stages.map((s) => ({ n: s.n, cells: s.cells })), fogRadius: 2 },
  };
}
function riftSubmit(state, paths, elapsedMs) {
  if (!Array.isArray(paths) || paths.length !== state.stages.length) return { reject: 'Неверный формат маршрута' };
  let total = 0, totalSteps = 0, minEff = 1;
  const effs = [];
  for (let i = 0; i < state.stages.length; i++) {
    const st = state.stages[i];
    const p = paths[i];
    if (typeof p !== 'string' || !/^[UDLR]+$/.test(p) || p.length > st.n * st.n * 6) return { reject: 'Неверный маршрут' };
    let pos = 0;
    for (const ch of p) {
      const [dr, dc, bit] = DIRS[ch];
      const cr = Math.floor(pos / st.n), cc = pos % st.n;
      if (!(st.cells[pos] & bit)) return { reject: 'Маршрут проходит сквозь стену' };
      pos = (cr + dr) * st.n + (cc + dc);
    }
    if (pos !== st.n * st.n - 1) return { reject: 'Маршрут не ведёт к выходу' };
    const eff = Math.min(1, st.optimal / p.length);
    effs.push(eff);
    minEff = Math.min(minEff, eff);
    totalSteps += p.length;
    total += Math.round((300 + st.n * 20) * eff * eff);
  }
  if (elapsedMs < totalSteps * 40) return { reject: 'Слишком быстро для человека' };
  const sec = elapsedMs / 1000;
  const bonus = Math.min(400, Math.round(Math.max(0, 200 - sec) * 2));
  const score = total + bonus;
  const avgEff = effs.reduce((a, b) => a + b, 0) / effs.length;
  return { result: { score, won: true, stats: { seconds: Math.round(sec), steps: totalSteps, efficiency: +avgEff.toFixed(3), minEfficiency: +minEff.toFixed(3) } } };
}

// ───────────────────────── SIGNAL WEAVER ─────────────────────────
// Tile openings at rotation 0 (bitmask N=1,E=2,S=4,W=8).
const TILE_BASE = { I: N | S, L: N | E, T: N | E | W, X: N | E | S | W };
const WEAVER_SIZES = [4, 5, 6];
const rotMask = (m, k) => { let x = m; for (let i = 0; i < ((k % 4) + 4) % 4; i++) x = ((x << 1) | (x >> 3)) & 15; return x; };
const popcount = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

function weaverPower(types, rots, n, sourceRow) {
  const open = (i) => rotMask(TILE_BASE[types[i]], rots[i]);
  const seen = new Array(n * n).fill(false);
  const start = sourceRow * n;
  if (!(open(start) & W)) return { seen, sink: false };
  const q = [start];
  seen[start] = true;
  while (q.length) {
    const cur = q.shift();
    const cr = Math.floor(cur / n), cc = cur % n;
    for (const k of Object.keys(DIRS)) {
      const [dr, dc, bit, opp] = DIRS[k];
      if (!(open(cur) & bit)) continue;
      const nr = cr + dr, nc = cc + dc;
      if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
      const nxt = nr * n + nc;
      if (seen[nxt] || !(open(nxt) & opp)) continue;
      seen[nxt] = true;
      q.push(nxt);
    }
  }
  return { seen, sink: false };
}
function weaverSinkPowered(types, rots, n, sourceRow, sinkRow) {
  const { seen } = weaverPower(types, rots, n, sourceRow);
  const idx = sinkRow * n + (n - 1);
  return seen[idx] && !!(rotMask(TILE_BASE[types[idx]], rots[idx]) & E);
}
function weaverPath(n, sr, er, r) {
  // randomized self-avoiding DFS from (sr,0) to (er,n-1)
  for (let attempt = 0; attempt < 200; attempt++) {
    const path = [[sr, 0]];
    const used = new Set([sr * n]);
    let guard = 0;
    const walk = () => {
      if (++guard > 4000) return false;
      const [cr, cc] = path[path.length - 1];
      if (cr === er && cc === n - 1 && path.length >= n + 1) return true;
      const opts = shuffle(r, Object.keys(DIRS));
      for (const k of opts) {
        const [dr, dc] = DIRS[k];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= n || nc >= n || used.has(nr * n + nc)) continue;
        if (nr === er && nc === n - 1 && path.length + 1 < n + 1) continue;
        path.push([nr, nc]); used.add(nr * n + nc);
        if (walk()) return true;
        path.pop(); used.delete(nr * n + nc);
      }
      return false;
    };
    if (walk()) return path;
  }
  // fallback: straight line
  return Array.from({ length: n }, (_, c) => [sr, c]);
}
function weaverStage(n, r) {
  const sr = randInt(r, n), er = randInt(r, n);
  const path = weaverPath(n, sr, er, r);
  const types = new Array(n * n);
  const needs = new Array(n * n).fill(0);
  const solved = new Array(n * n).fill(0);
  for (let i = 0; i < path.length; i++) {
    const [cr, cc] = path[i];
    const idx = cr * n + cc;
    const prev = i === 0 ? null : path[i - 1];
    const next = i === path.length - 1 ? null : path[i + 1];
    const need = (prev ? maskToward(cr, cc, prev) : W) | (next ? maskToward(cr, cc, next) : E);
    needs[idx] = need;
    const roll = r();
    const straight = need === (N | S) || need === (E | W);
    const t = roll < 0.12 ? 'X' : roll < 0.4 ? 'T' : straight ? 'I' : 'L';
    types[idx] = t;
    for (let k = 0; k < 4; k++) if ((rotMask(TILE_BASE[t], k) & need) === need) { solved[idx] = k; break; }
  }
  const kinds = ['I', 'L', 'L', 'T', 'X'];
  for (let i = 0; i < n * n; i++) if (!types[i]) types[i] = kinds[randInt(r, kinds.length)];
  let rots = new Array(n * n).fill(0);
  for (let tries = 0; tries < 60; tries++) {
    rots = types.map((t) => (t === 'X' ? 0 : randInt(r, 4)));
    if (!weaverSinkPowered(types, rots, n, sr, er)) break;
  }
  if (weaverSinkPowered(types, rots, n, sr, er)) rots = types.map((t, i) => (t === 'X' ? 0 : (solved[i] + 1) % 4));
  let par = 0;
  for (let i = 0; i < n * n; i++) {
    if (!needs[i]) continue;
    let best = 4;
    for (let k = 0; k < 4; k++) if ((rotMask(TILE_BASE[types[i]], k) & needs[i]) === needs[i]) best = Math.min(best, (k - rots[i] + 4) % 4);
    par += best === 4 ? 0 : best;
  }
  return { n, types, rots, sr, er, solved, par: Math.max(1, par) };
}
function maskToward(cr, cc, [tr, tc]) {
  if (tr < cr) return N;
  if (tr > cr) return S;
  if (tc > cc) return E;
  return W;
}
function weaverCreate(seed = crypto.randomUUID()) {
  const r = rng('weaver:' + seed);
  const stages = WEAVER_SIZES.map((n) => weaverStage(n, r));
  return {
    state: { stages },
    config: { stages: stages.map((s) => ({ n: s.n, types: s.types, rots: s.rots, sr: s.sr, er: s.er })) },
  };
}
function weaverSubmit(state, answers, elapsedMs) {
  if (!Array.isArray(answers) || answers.length !== state.stages.length) return { reject: 'Неверный формат ответа' };
  let total = 0, totalMoves = 0, parSum = 0;
  for (let i = 0; i < state.stages.length; i++) {
    const st = state.stages[i];
    const a = answers[i];
    if (!a || !Array.isArray(a.rots) || a.rots.length !== st.n * st.n || !Number.isInteger(a.moves) || a.moves < 0 || a.moves > 5000) {
      return { reject: 'Неверный ответ' };
    }
    if (!a.rots.every((x) => Number.isInteger(x) && x >= 0 && x < 4)) return { reject: 'Неверные повороты' };
    let lower = 0;
    for (let k = 0; k < a.rots.length; k++) lower += (a.rots[k] - st.rots[k] + 4) % 4;
    if (a.moves < lower) return { reject: 'Несовпадение количества ходов' };
    if (!weaverSinkPowered(st.types, a.rots, st.n, st.sr, st.er)) return { reject: 'Цепь не замкнута' };
    const eff = Math.min(1, st.par / Math.max(1, a.moves));
    totalMoves += a.moves;
    parSum += st.par;
    total += Math.round((350 + st.n * 30) * (0.5 + 0.5 * eff));
  }
  if (elapsedMs < totalMoves * 60) return { reject: 'Слишком быстро для человека' };
  const sec = elapsedMs / 1000;
  const bonus = Math.min(300, Math.round(Math.max(0, 240 - sec) * 2));
  const score = total + bonus;
  return { result: { score, won: true, stats: { seconds: Math.round(sec), moves: totalMoves, par: parSum, efficiency: +Math.min(1, parSum / Math.max(1, totalMoves)).toFixed(3) } } };
}

// ───────────────────────── REACTOR CORE ─────────────────────────
const REACTOR_ROUNDS = 12;
const REACTOR_LIVES = 3;
function reactorCreate(seed = crypto.randomUUID()) {
  const r = rng('reactor:' + seed);
  const rounds = [];
  for (let i = 0; i < REACTOR_ROUNDS; i++) {
    const k = i / (REACTOR_ROUNDS - 1);
    const speed = Math.round(150 + k * 190 + r() * 20);
    rounds.push({
      start: Math.round(r() * 360),
      center: Math.round(r() * 360),
      half: Math.round(34 - k * 22),
      speed,
      dir: r() < 0.5 ? 1 : -1,
      tMax: Math.round((2.2 * 360 / speed) * 1000),
    });
  }
  return { state: { rounds }, config: { rounds, lives: REACTOR_LIVES } };
}
function angDist(a, b) {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}
function reactorOffset(round, t) {
  const needle = round.start + round.dir * round.speed * (t / 1000);
  return angDist(needle, round.center) / round.half;
}
function reactorSubmit(state, taps, elapsedMs) {
  if (!Array.isArray(taps) || taps.length < 1 || taps.length > state.rounds.length) return { reject: 'Неверный формат' };
  let lives = REACTOR_LIVES, streak = 0, score = 0, hits = 0, perfect = 0, bestStreak = 0, sumT = 0, played = 0;
  for (let i = 0; i < taps.length; i++) {
    if (lives <= 0) return { reject: 'Лишние раунды' };
    const rd = state.rounds[i];
    const t = taps[i];
    played++;
    if (t === null) {
      lives--; streak = 0; sumT += rd.tMax;
      continue;
    }
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 80 || t > rd.tMax + 50) return { reject: 'Неверное время' };
    sumT += t;
    const off = reactorOffset(rd, t);
    if (off <= 1) {
      hits++; streak++; bestStreak = Math.max(bestStreak, streak);
      const isPerfect = off <= 0.12;
      if (isPerfect) perfect++;
      const mult = 1 + Math.min(streak - 1, 10) * 0.1;
      score += Math.round((100 * Math.pow(1 - off, 1.5) + (isPerfect ? 40 : 0)) * mult);
    } else { lives--; streak = 0; }
  }
  if (lives > 0 && taps.length !== state.rounds.length) return { reject: 'Неполная игра' };
  if (lives <= 0 && taps.length < REACTOR_LIVES) return { reject: 'Неверная игра' };
  if (elapsedMs < sumT * 0.8 - 1500) return { reject: 'Время не совпадает' };
  const won = lives > 0 && played === state.rounds.length;
  return { result: { score, won, stats: { hits, perfect, bestStreak, rounds: played, livesLeft: lives, flawless: won && hits === state.rounds.length } } };
}

// ───────────────────────── NEON RUNNER ─────────────────────────
function runnerCreate(seed = crypto.randomUUID()) {
  return { state: { seed }, config: { seed, lanes: 3 } };
}
function runnerSubmit(state, claim, elapsedMs) {
  const c = claim || {};
  const ints = ['distance', 'coins', 'maxCombo', 'comboPoints', 'durationMs'];
  for (const k of ints) if (!Number.isInteger(c[k]) || c[k] < 0 || c[k] > 10_000_000) return { reject: 'Неверные данные забега' };
  const dur = c.durationMs / 1000;
  if (dur < 3) return { reject: 'Забег слишком короткий' };
  if (Math.abs(c.durationMs - elapsedMs) > 8000 && c.durationMs > elapsedMs + 2000) return { reject: 'Время не совпадает' };
  if (c.distance > 28 * dur + 20) return { reject: 'Дистанция невозможна' };
  if (c.coins > 3 * dur + 3) return { reject: 'Слишком много монет' };
  if (c.maxCombo > 8) return { reject: 'Неверное комбо' };
  if (c.comboPoints > c.coins * 20 * 7) return { reject: 'Неверные очки комбо' };
  const score = c.distance + c.coins * 20 + c.comboPoints;
  return { result: { score, won: score >= 1500, stats: { distance: c.distance, coins: c.coins, maxCombo: c.maxCombo, seconds: Math.round(dur) } } };
}


// ───────────────────────── PULSE ECHO (rhythm) ─────────────────────────
const PULSE_BEATS = 28, PULSE_LEAD = 2200, PULSE_LANES = 4;
const PULSE_WINDOWS = [[45, 100, 'perfect'], [90, 70, 'great'], [140, 40, 'good'], [180, 15, 'ok']];
function pulseCreate(seed = crypto.randomUUID()) {
  const r = rng('pulse:' + seed);
  const beats = [];
  let t = PULSE_LEAD;
  for (let i = 0; i < PULSE_BEATS; i++) {
    const beat = 60000 / (88 + (i / (PULSE_BEATS - 1)) * 52);
    t += r() < 0.28 ? beat / 2 : beat;
    beats.push({ t: Math.round(t), lane: randInt(r, PULSE_LANES) });
  }
  return { state: { beats }, config: { beats, lanes: PULSE_LANES, leadMs: PULSE_LEAD, travelMs: 1200 } };
}
function pulseSubmit(state, taps, elapsedMs) {
  if (!Array.isArray(taps) || taps.length > 400) return { reject: 'Неверный формат' };
  const last = state.beats[state.beats.length - 1].t;
  const perLane = {};
  let prevT = -1;
  for (const tp of taps) {
    if (!tp || !Number.isInteger(tp.l) || tp.l < 0 || tp.l >= PULSE_LANES || !Number.isFinite(tp.t) || tp.t < 0 || tp.t > last + 2000) return { reject: 'Неверные нажатия' };
    if (tp.t < prevT) return { reject: 'Нажатия не по порядку' };
    prevT = tp.t;
    if (perLane[tp.l] !== undefined && tp.t - perLane[tp.l] < 45) return { reject: 'Слишком частые нажатия' };
    perLane[tp.l] = tp.t;
  }
  if (elapsedMs < last * 0.85) return { reject: 'Время не совпадает' };
  const used = new Array(taps.length).fill(false);
  const cnt = { perfect: 0, great: 0, good: 0, ok: 0 };
  let score = 0, combo = 0, maxCombo = 0, misses = 0;
  for (const b of state.beats) {
    let bi = -1, be = 1e9;
    for (let i = 0; i < taps.length; i++) {
      if (used[i] || taps[i].l !== b.lane) continue;
      const e = Math.abs(taps[i].t - b.t);
      if (e < be) { be = e; bi = i; }
    }
    const w = bi >= 0 ? PULSE_WINDOWS.find(([lim]) => be <= lim) : null;
    if (!w) { misses++; combo = 0; continue; }
    used[bi] = true; cnt[w[2]]++;
    combo++; maxCombo = Math.max(maxCombo, combo);
    score += Math.round(w[1] * (1 + Math.min(combo, 20) * 0.05));
  }
  const strays = used.filter((u) => !u).length;
  score = Math.max(0, score - strays * 20);
  const hits = PULSE_BEATS - misses;
  return { result: { score, won: hits >= 20, stats: { ...cnt, misses, maxCombo, strays, accuracy: +(hits / PULSE_BEATS).toFixed(3), fullCombo: misses === 0 } } };
}

// ───────────────────────── PHASE LOCK (hot/cold, server-authoritative) ─────────────────────────
const LOCKS = 3, LOCK_PROBES = 10, LOCK_TOL = 8, LOCK_TRIES = 2;
const circ = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
function lockCreate(random = crypto.randomInt) {
  const secrets = [];
  while (secrets.length < LOCKS) {
    const a = random(0, 360);
    if (secrets.every((x) => circ(x, a) > 40)) secrets.push(a);
  }
  return {
    state: { secrets, idx: 0, probes: 0, misses: 0, score: 0, cracked: 0, precise: 0, minProbes: 99 },
    config: { locks: LOCKS, probes: LOCK_PROBES, tolerance: LOCK_TOL, tries: LOCK_TRIES },
  };
}
function lockAction(state, a, elapsedMs) {
  if (!a || !Number.isInteger(a.angle) || a.angle < 0 || a.angle > 359) return { error: 'Неверный угол' };
  const secret = state.secrets[state.idx];
  const dist = circ(a.angle, secret);
  const strength = Math.round(100 * Math.max(0, 1 - dist / 120));
  const st = { ...state };
  if (a.type === 'probe') {
    if (st.probes >= LOCK_PROBES) return { error: 'Зонды закончились — пробуй замкнуть' };
    st.probes++;
    return { state: st, out: { done: false, signal: strength, probesLeft: LOCK_PROBES - st.probes } };
  }
  if (a.type !== 'lock') return { error: 'Неизвестное действие' };
  if (dist <= LOCK_TOL) {
    st.score += 400 + (LOCK_PROBES - st.probes) * 40 + (dist <= 2 ? 100 : 0);
    st.cracked++; if (dist <= 2) st.precise++;
    st.minProbes = Math.min(st.minProbes, st.probes);
    st.idx++; st.probes = 0; st.misses = 0;
    if (st.idx >= LOCKS) return finishLock(st, true, elapsedMs);
    return { state: st, out: { done: false, lock: 'ok', idx: st.idx, score: st.score, dist } };
  }
  st.misses++;
  if (st.misses >= LOCK_TRIES) return finishLock(st, false, elapsedMs);
  return { state: st, out: { done: false, lock: 'miss', misses: st.misses, signal: strength } };
}
function finishLock(st, won, elapsedMs) {
  const sec = elapsedMs / 1000;
  const score = st.score + (won ? Math.min(300, Math.round(Math.max(0, 150 - sec) * 2)) : 0);
  return { state: st, done: true, result: { score, won, stats: { cracked: st.cracked, precise: st.precise, minProbes: st.minProbes === 99 ? null : st.minProbes, seconds: Math.round(sec) } }, reveal: st.secrets };
}

// ───────────────────────── VOID DRIFT (client sim, capped) ─────────────────────────
function driftCreate(seed = crypto.randomUUID()) { return { state: { seed }, config: { seed } }; }
function driftSubmit(state, claim, elapsedMs) {
  const c = claim || {};
  for (const k of ['durationMs', 'orbs', 'graze']) if (!Number.isInteger(c[k]) || c[k] < 0 || c[k] > 10_000_000) return { reject: 'Неверные данные полёта' };
  const dur = c.durationMs / 1000;
  if (dur < 4) return { reject: 'Полёт слишком короткий' };
  if (c.durationMs > elapsedMs + 2000) return { reject: 'Время не совпадает' };
  if (c.orbs > 1.5 * dur + 2) return { reject: 'Слишком много энергии' };
  if (c.graze > 3 * dur + 3) return { reject: 'Слишком много near-miss' };
  const score = Math.floor(dur * 25) + c.orbs * 40 + c.graze * 8;
  return { result: { score, won: score >= 1200, stats: { seconds: Math.round(dur), orbs: c.orbs, graze: c.graze } } };
}

// ───────────────────────── CHAIN BLAST (server-verified puzzle) ─────────────────────────
const CHAIN_LEVELS = [14, 18, 22];
function chainReach(nodes, starts) {
  const hit = new Set(starts);
  const q = starts.slice();
  while (q.length) {
    const i = q.shift();
    for (let j = 0; j < nodes.length; j++) {
      if (hit.has(j)) continue;
      if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y) <= nodes[i].r) { hit.add(j); q.push(j); }
    }
  }
  return hit;
}
function chainLevel(n, r) {
  const nodes = [];
  let guard = 0;
  while (nodes.length < n && guard++ < 5000) {
    const x = 0.06 + r() * 0.88, y = 0.06 + r() * 0.88;
    if (nodes.every((p) => Math.hypot(p.x - x, p.y - y) > 0.075)) nodes.push({ x: +x.toFixed(3), y: +y.toFixed(3), r: +(0.14 + r() * 0.1).toFixed(3) });
  }
  let best = 0;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) best = Math.max(best, chainReach(nodes, [i, j]).size);
  return { nodes, optimal: best };
}
function chainCreate(seed = crypto.randomUUID()) {
  const r = rng('chain:' + seed);
  const levels = CHAIN_LEVELS.map((n) => {
    let lv = chainLevel(n, r);
    for (let i = 0; i < 40 && !(lv.optimal >= n * 0.45 && lv.optimal <= n * 0.85); i++) lv = chainLevel(n, r);
    return lv;
  });
  return { state: { levels }, config: { picks: 2, levels: levels.map((l) => ({ nodes: l.nodes })) } };
}
function chainSubmit(state, picks, elapsedMs) {
  if (!Array.isArray(picks) || picks.length !== state.levels.length) return { reject: 'Неверный формат' };
  let score = 0, minEff = 1, perfect = 0, bestChain = 0, total = 0;
  for (let i = 0; i < state.levels.length; i++) {
    const lv = state.levels[i], p = picks[i];
    if (!Array.isArray(p) || p.length !== 2 || !p.every((x) => Number.isInteger(x) && x >= 0 && x < lv.nodes.length) || p[0] === p[1]) return { reject: 'Неверный выбор узлов' };
    const chain = chainReach(lv.nodes, p).size;
    const eff = chain / lv.optimal;
    score += Math.round(400 * eff * eff) + chain * 12;
    minEff = Math.min(minEff, eff); if (chain === lv.optimal) perfect++;
    bestChain = Math.max(bestChain, chain); total += chain;
  }
  if (elapsedMs < 3000) return { reject: 'Слишком быстро для человека' };
  return { result: { score, won: minEff >= 0.6, stats: { perfectLevels: perfect, bestChain, totalChain: total, minEfficiency: +minEff.toFixed(3), seconds: Math.round(elapsedMs / 1000) } } };
}


// ───────────────────────── pause accounting (server-measured) ─────────────────────────
const MAX_PAUSE_MS = 300000;
function pauseState(state, nowMs) { return state._p ? state : { ...state, _p: nowMs }; }
function resumeState(state, nowMs) {
  if (!state._p) return state;
  const { _p, ...rest } = state;
  return { ...rest, _pm: (state._pm || 0) + Math.max(0, nowMs - _p) };
}
// wall time minus (capped) paused time, so a pause can neither cost nor gain time bonus beyond the cap
function effectiveElapsed(state, startedMs, nowMs) {
  const paused = (state._pm || 0) + (state._p ? Math.max(0, nowMs - state._p) : 0);
  return Math.max(0, nowMs - startedMs - Math.min(MAX_PAUSE_MS, paused));
}

// ───────────────────────── dispatch ─────────────────────────
function createGame(game, opts = {}) {
  switch (game) {
    case 'cipher_zero': return cipherCreate(opts.random);
    case 'rift_navigator': return riftCreate(opts.seed);
    case 'signal_weaver': return weaverCreate(opts.seed);
    case 'reactor_core': return reactorCreate(opts.seed);
    case 'neon_runner': return runnerCreate(opts.seed);
    case 'pulse_echo': return pulseCreate(opts.seed);
    case 'phase_lock': return lockCreate(opts.random);
    case 'void_drift': return driftCreate(opts.seed);
    case 'chain_blast': return chainCreate(opts.seed);
    case 'orbit_strike': return opts.seed ? orbit.orbitCreate(opts.seed) : orbit.orbitFromPool();
    default: throw new Error('unknown game');
  }
}

module.exports = {
  GAMES, GAME_IDS, SESSION_TTL_MS, MAX_PAUSE_MS, createGame, pauseState, resumeState, effectiveElapsed, orbitSubmit: orbit.orbitSubmit, orbitSimulate: orbit.simulate, orbitAim: orbit.aim,
  cipherGuess, cipherScore, riftSubmit, mazeGenerate, mazeShortest, weaverSubmit, weaverSinkPowered, weaverPower,
  reactorSubmit, reactorOffset, runnerSubmit, pulseSubmit, lockAction, driftSubmit, chainSubmit, chainReach, circ, rotMask, TILE_BASE, DIRS, REACTOR_LIVES,
};
