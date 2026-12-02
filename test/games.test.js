'use strict';
const test = require('node:test');
const assert = require('node:assert');
const G = require('../server/lib/games');
const P = require('../server/lib/progression');
const D = require('../server/lib/dates');

test('cipher: feedback, win and loss scoring', () => {
  let st = { code: '1234', guesses: [] };
  let r = G.cipherGuess(st, '1243', 10000);
  assert.deepStrictEqual([r.feedback.bulls, r.feedback.cows], [2, 2]);
  assert.ok(G.cipherGuess(r.state, 'abcd', 0).error);
  assert.ok(G.cipherGuess(r.state, '1243', 0).error, 'duplicate guess rejected');
  assert.ok(G.cipherGuess(r.state, '1123', 0).error, 'repeated digits rejected');
  r = G.cipherGuess(r.state, '1234', 20000);
  assert.ok(r.done && r.won && r.result.score > 600);
  st = { code: '1234', guesses: [] };
  const wrong = ['5678', '5679', '5689', '5789', '6789', '0567', '0568', '0569'];
  let last;
  for (const g of wrong) { last = G.cipherGuess(st, g, 5000); st = last.state; }
  assert.ok(last.done && !last.won && last.reveal === '1234');
});

test('cipher: secret code never in public config', () => {
  const s = G.createGame('cipher_zero');
  assert.ok(!JSON.stringify(s.config).includes(s.state.code));
  assert.strictEqual(new Set(s.state.code).size, 4);
});

test('rift: mazes are solvable, path replay works, cheats rejected', () => {
  const s = G.createGame('rift_navigator', { seed: 'abc' });
  const paths = s.state.stages.map((st) => {
    // BFS path reconstruction
    const n = st.n, prev = new Array(n * n).fill(-1), seen = new Array(n * n).fill(false), q = [0];
    seen[0] = true;
    while (q.length) {
      const cur = q.shift();
      for (const [k, [dr, dc, bit]] of Object.entries(G.DIRS)) {
        if (!(st.cells[cur] & bit)) continue;
        const nx = (Math.floor(cur / n) + dr) * n + ((cur % n) + dc);
        if (!seen[nx]) { seen[nx] = true; prev[nx] = [cur, k]; q.push(nx); }
      }
    }
    let cur = n * n - 1, out = '';
    while (cur !== 0) { out = prev[cur][1] + out; cur = prev[cur][0]; }
    assert.strictEqual(out.length, st.optimal);
    return out;
  });
  const ok = G.riftSubmit(s.state, paths, 60000);
  assert.ok(ok.result && ok.result.won && ok.result.score > 1000, JSON.stringify(ok));
  assert.ok(G.riftSubmit(s.state, paths, 100).reject, 'instant submit rejected');
  assert.ok(G.riftSubmit(s.state, ['UUUU', 'RR', 'DD'], 60000).reject, 'wall-walking rejected');
  assert.ok(G.riftSubmit(s.state, paths.slice(1), 60000).reject);
});

test('weaver: every generated puzzle starts unsolved and is solvable', () => {
  for (let i = 0; i < 200; i++) {
    const s = G.createGame('signal_weaver', { seed: 'w' + i });
    const answers = s.state.stages.map((st) => {
      assert.ok(!G.weaverSinkPowered(st.types, st.rots, st.n, st.sr, st.er), 'starts solved');
      assert.ok(G.weaverSinkPowered(st.types, st.solved.map((x, k) => (st.types[k] === 'X' ? 0 : x)), st.n, st.sr, st.er), 'solution not valid');
      let moves = 0;
      for (let k = 0; k < st.rots.length; k++) moves += (st.solved[k] - st.rots[k] + 4) % 4;
      return { rots: st.solved.map((x, k) => (st.types[k] === 'X' ? 0 : x)), moves: Math.max(moves, 1) };
    });
    const r = G.weaverSubmit(s.state, answers, 120000);
    assert.ok(r.result && r.result.won, JSON.stringify(r));
  }
});

test('weaver: unsolved, impossible-move and instant submissions are rejected', () => {
  const s = G.createGame('signal_weaver', { seed: 'x' });
  const bad = s.state.stages.map((st) => ({ rots: st.rots.slice(), moves: 3 }));
  assert.ok(G.weaverSubmit(s.state, bad, 100000).reject);
  const sol = s.state.stages.map((st) => ({ rots: st.solved.map((x, k) => (st.types[k] === 'X' ? 0 : x)), moves: 1 }));
  assert.ok(G.weaverSubmit(s.state, sol, 100000).reject, 'fewer moves than rotations required');
});

test('reactor: server recomputes accuracy from tap time; cheating rejected', () => {
  const s = G.createGame('reactor_core', { seed: 'r1' });
  // perfect taps: find t where offset ~ 0
  const taps = s.state.rounds.map((rd) => {
    let bestT = null, bestO = 9;
    for (let t = 80; t <= rd.tMax; t += 1) { const o = G.reactorOffset(rd, t); if (o < bestO) { bestO = o; bestT = t; } }
    assert.ok(bestO < 0.12);
    return bestT;
  });
  const total = taps.reduce((a, b) => a + b, 0);
  const r = G.reactorSubmit(s.state, taps, total + 500);
  assert.ok(r.result.won && r.result.stats.flawless && r.result.score > 1800, JSON.stringify(r));
  assert.ok(G.reactorSubmit(s.state, taps, 500).reject, 'time mismatch');
  assert.ok(G.reactorSubmit(s.state, [5], 5000).reject, 'impossible reaction');
  assert.ok(G.reactorSubmit(s.state, taps.slice(0, 5), total).reject, 'incomplete game');
  const misses = [null, null, null];
  const lost = G.reactorSubmit(s.state, misses, s.state.rounds.slice(0, 3).reduce((a, r) => a + r.tMax, 0));
  assert.ok(lost.result && !lost.result.won && lost.result.stats.livesLeft === 0);
});

test('runner: plausibility caps', () => {
  const st = G.createGame('neon_runner').state;
  const good = { distance: 900, coins: 40, maxCombo: 5, comboPoints: 300, durationMs: 60000 };
  const r = G.runnerSubmit(st, good, 61000);
  assert.strictEqual(r.result.score, 900 + 800 + 300);
  assert.ok(G.runnerSubmit(st, { ...good, distance: 99999 }, 61000).reject);
  assert.ok(G.runnerSubmit(st, { ...good, coins: 9999 }, 61000).reject);
  assert.ok(G.runnerSubmit(st, { ...good, durationMs: 500000 }, 61000).reject);
  assert.ok(G.runnerSubmit(st, { ...good, maxCombo: 50 }, 61000).reject);
  assert.ok(G.runnerSubmit(st, null, 1000).reject);
});

test('progression: levels, ranks, rewards, caps', () => {
  assert.strictEqual(P.xpForLevel(1), 100);
  let r = P.applyXp(1, 0, 100);
  assert.deepStrictEqual([r.level, r.xp], [2, 0]);
  r = P.applyXp(99, 0, 10 ** 9);
  assert.strictEqual(r.level, 200);
  assert.strictEqual(P.RANKS.length, 20);
  assert.strictEqual(P.rankFor(119).id, 'IRON');
  assert.strictEqual(P.rankFor(2500).id, 'GRANDMASTER');
  const a = P.computeRewards({ game: 'cipher_zero', score: 1300, won: true, rating: 0, tokensToday: 0 });
  assert.ok(a.xp > 40 && a.tokens > 10 && a.ratingDelta > 0);
  const b = P.computeRewards({ game: 'cipher_zero', score: 0, won: false, rating: 5, tokensToday: 0 });
  assert.ok(b.ratingDelta >= -5);
  const c = P.computeRewards({ game: 'cipher_zero', score: 1300, won: true, rating: 0, tokensToday: P.DAILY_TOKEN_CAP });
  assert.strictEqual(c.tokens, 0);
  assert.ok(c.capped);
});

test('dates: week and streak math', () => {
  assert.strictEqual(D.weekKey(new Date('2026-11-28T10:00:00Z')), '2026-11-23');
  assert.strictEqual(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(D.streakFrom(['2026-11-28', '2026-11-27', '2026-11-26', '2026-11-20'], '2026-11-28'), 3);
  assert.strictEqual(D.streakFrom(['2026-11-27'], '2026-11-28'), 1);
  assert.strictEqual(D.streakFrom(['2026-11-25'], '2026-11-28'), 0);
});

test('pulse echo: timing windows, combo, strays and cheats', () => {
  const s = G.createGame('pulse_echo', { seed: 'p' });
  const last = s.state.beats[s.state.beats.length - 1].t;
  const perfect = s.state.beats.map((b) => ({ l: b.lane, t: b.t }));
  const r = G.pulseSubmit(s.state, perfect, last + 3000);
  assert.ok(r.result.won && r.result.stats.fullCombo && r.result.stats.perfect === 28 && r.result.score > 2800, JSON.stringify(r));
  const spam = [];
  for (let t = 0; t < last; t += 200) for (let l = 0; l < 4; l++) spam.push({ l, t });
  const sp = G.pulseSubmit(s.state, spam, last + 3000);
  assert.ok(sp.result.stats.strays > 100 && sp.result.score < r.result.score / 2, 'spamming is punished');
  assert.ok(G.pulseSubmit(s.state, perfect, 1000).reject, 'instant submit rejected');
  assert.ok(G.pulseSubmit(s.state, [{ l: 9, t: 100 }], last + 3000).reject);
  assert.ok(!G.pulseSubmit(s.state, [], last + 3000).reject, 'no taps is a valid loss');
});

test('phase lock: probes, lock-in, misses and server-only secrets', () => {
  const s = G.createGame('phase_lock');
  assert.ok(!JSON.stringify(s.config).includes('secrets'));
  let st = s.state, r;
  for (let i = 0; i < 3; i++) {
    const secret = st.secrets[st.idx];
    const probe = G.lockAction(st, { type: 'probe', angle: secret }, 1000);
    assert.strictEqual(probe.out.signal, 100); st = probe.state;
    r = G.lockAction(st, { type: 'lock', angle: secret }, 20000); st = r.state;
  }
  assert.ok(r.done && r.result.won && r.result.stats.precise === 3 && r.result.score > 1500, JSON.stringify(r));
  let t = G.createGame('phase_lock').state;
  const bad = (t.secrets[0] + 90) % 360;
  let m = G.lockAction(t, { type: 'lock', angle: bad }, 1000);
  assert.strictEqual(m.out.lock, 'miss');
  m = G.lockAction(m.state, { type: 'lock', angle: bad }, 2000);
  assert.ok(m.done && !m.result.won);
  assert.ok(G.lockAction(t, { type: 'probe', angle: 400 }, 0).error);
  let p = t;
  for (let i = 0; i < 10; i++) p = G.lockAction(p, { type: 'probe', angle: 5 }, 0).state;
  assert.ok(G.lockAction(p, { type: 'probe', angle: 5 }, 0).error, 'probe limit enforced');
});

test('void drift: caps', () => {
  const st = G.createGame('void_drift').state;
  const ok = G.driftSubmit(st, { durationMs: 40000, orbs: 20, graze: 30 }, 41000);
  assert.strictEqual(ok.result.score, 1000 + 800 + 240);
  assert.ok(G.driftSubmit(st, { durationMs: 40000, orbs: 900, graze: 30 }, 41000).reject);
  assert.ok(G.driftSubmit(st, { durationMs: 90000, orbs: 1, graze: 1 }, 41000).reject);
  assert.ok(G.driftSubmit(st, { durationMs: 1000, orbs: 0, graze: 0 }, 41000).reject);
});

test('chain blast: optimum is reachable and scoring is monotonic', () => {
  const s = G.createGame('chain_blast', { seed: 'c' });
  const picks = s.state.levels.map((lv) => {
    let best = null, bs = -1;
    for (let i = 0; i < lv.nodes.length; i++) for (let j = i + 1; j < lv.nodes.length; j++) { const n = G.chainReach(lv.nodes, [i, j]).size; if (n > bs) { bs = n; best = [i, j]; } }
    assert.strictEqual(bs, lv.optimal); return best;
  });
  const good = G.chainSubmit(s.state, picks, 20000);
  assert.ok(good.result.won && good.result.stats.perfectLevels === 3);
  const weak = G.chainSubmit(s.state, s.state.levels.map(() => [0, 1]), 20000);
  assert.ok(weak.result.score <= good.result.score);
  assert.ok(G.chainSubmit(s.state, [[0, 0], [0, 1], [0, 1]], 20000).reject);
  assert.ok(G.chainSubmit(s.state, picks, 100).reject);
});
