'use strict';
/*
 * End-to-end smoke test against a RUNNING server and a real PostgreSQL database.
 *   1) start the server with:  ALLOW_DEV_AUTH=1 NODE_ENV=development DATABASE_URL=... TELEGRAM_BOT_TOKEN=x npm start
 *   2) run:                    node scripts/smoke.js [http://localhost:10000]
 * Uses the development-only X-Dev-User header (impossible in production). Exits non-zero on any failure.
 */
const base = process.argv[2] || 'http://localhost:10000';
let n = 0, fail = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.error('  FAIL', m); } else console.log('  ok  ', m); };
const call = async (user, method, url, body) => {
  const r = await fetch(base + '/api' + url, { method, headers: { 'content-type': 'application/json', 'x-dev-user': String(user) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch (_) {}
  return { s: r.status, j };
};
const G = require('../server/lib/games');

(async () => {
  const health = await (await fetch(base + '/api/health')).json();
  ok(health.ok && health.db === 'up', 'health endpoint reports database up');
  const noAuth = await fetch(base + '/api/me');
  ok(noAuth.status === 401, 'requests without Telegram auth are rejected (401)');

  const A = 7, B = 8;
  ok((await call(A, 'POST', '/session')).s === 200, 'session created for player A');
  ok((await call(B, 'POST', '/session')).s === 200, 'session created for player B');
  const me = (await call(A, 'GET', '/me')).j;
  ok(me.level >= 1 && me.friendCode && Array.isArray(me.ranks) && me.ranks.length === 7, '/me returns level, friend code and 7 ranks');

  // cipher: cheat-proof flow — loser path (8 wrong guesses) finalizes server-side
  let s = (await call(A, 'POST', '/games/start', { game: 'cipher_zero' })).j;
  ok(s.sessionId && !JSON.stringify(s.config).match(/code/), 'cipher session started, secret not exposed');
  let last;
  for (const g of ['0123', '4567', '8901', '2345', '6789', '1357', '2468', '9876']) {
    last = await call(A, 'POST', `/games/${s.sessionId}/action`, { type: 'guess', guess: g });
    if (last.j.score !== undefined) break;
  }
  ok(last.s === 200 && last.j.score !== undefined && typeof last.j.reveal === 'string', 'cipher finishes after final attempt and rewards are server-computed');
  const dup = await call(A, 'POST', `/games/${s.sessionId}/action`, { type: 'guess', guess: '0123' });
  ok(dup.s === 409, 'finished session cannot be rewarded twice (anti-duplicate)');

  // runner: impossible claim must be rejected, no reward
  s = (await call(A, 'POST', '/games/start', { game: 'neon_runner' })).j;
  await new Promise((r) => setTimeout(r, 3300));
  const cheat = await call(A, 'POST', `/games/${s.sessionId}/action`, { type: 'submit', claim: { distance: 99999, coins: 5000, maxCombo: 8, comboPoints: 999999, durationMs: 4000 } });
  ok(cheat.s === 422, 'forged runner score is rejected (422)');
  const replay = await call(A, 'POST', `/games/${s.sessionId}/action`, { type: 'submit', claim: { distance: 10, coins: 0, maxCombo: 1, comboPoints: 0, durationMs: 3300 } });
  ok(replay.s === 409, 'rejected session cannot be reused');

  // honest runner run
  s = (await call(A, 'POST', '/games/start', { game: 'neon_runner' })).j;
  await new Promise((r) => setTimeout(r, 3300));
  const run = await call(A, 'POST', `/games/${s.sessionId}/action`, { type: 'submit', claim: { distance: 40, coins: 3, maxCombo: 2, comboPoints: 20, durationMs: 3200 } });
  ok(run.s === 200 && run.j.score === 40 + 60 + 20 && run.j.xp > 0, 'honest runner result accepted with server-computed score');

  // reactor: perfect taps computed from server round data
  s = (await call(A, 'POST', '/games/start', { game: 'reactor_core' })).j;
  const taps = s.config.rounds.map((rd) => { let bt = 80, bo = 9; for (let t = 80; t <= rd.tMax; t++) { const o = G.reactorOffset(rd, t); if (o < bo) { bo = o; bt = t; } } return bt; });
  const total = taps.reduce((a, b) => a + b, 0);
  await new Promise((r) => setTimeout(r, Math.min(total * 0.85, 60000)));
  const rc = await call(A, 'POST', `/games/${s.sessionId}/action`, { type: 'submit', taps });
  ok(rc.s === 200 && rc.j.won, 'reactor core run verified from tap times');

  // daily claim + calendar
  const c1 = await call(A, 'POST', '/calendar/claim');
  const c2 = await call(A, 'POST', '/calendar/claim');
  ok(c1.s === 200 && c2.s === 409, 'daily reward is claimable exactly once per day');
  const cal = (await call(A, 'GET', '/calendar')).j;
  ok(cal.claimedToday && cal.cycle.length === 7, 'reward calendar reflects the claim');

  // missions
  const ms = (await call(A, 'GET', '/missions')).j;
  ok(ms.daily.items.length === 3 && ms.weekly.items.length >= 4, 'daily and weekly missions are listed');
  const badClaim = await call(A, 'POST', '/missions/claim', { id: 'w_win10' });
  ok(badClaim.s === 409, 'unfinished mission cannot be claimed');

  // friends + boards
  const fc = (await call(B, 'GET', '/me')).j.friendCode;
  const add = await call(A, 'POST', '/friends/add', { code: fc });
  ok(add.s === 200, 'friend added by code');
  ok((await call(A, 'POST', '/friends/add', { code: fc })).s === 409, 'duplicate friend rejected');
  for (const scope of ['global', 'weekly', 'friends']) {
    const lb = await call(A, 'GET', `/leaderboard?scope=${scope}`);
    ok(lb.s === 200 && Array.isArray(lb.j.rows), `${scope} leaderboard works`);
  }
  ok((await call(A, 'GET', '/leaderboard?scope=global&game=neon_runner')).s === 200, 'per-game leaderboard works');

  // history, achievements, notifications, cosmetics
  ok((await call(A, 'GET', '/matches')).j.length >= 3, 'match history lists finished matches');
  const ach = (await call(A, 'GET', '/achievements')).j;
  ok(ach.total >= 30 && ach.unlocked >= 1, `achievements listed (${ach.total}) and some unlocked (${ach.unlocked})`);
  ok((await call(A, 'GET', '/notifications')).j.list.length >= 1, 'notification center has entries');
  const cos = (await call(A, 'GET', '/cosmetics')).j;
  ok(cos.items.length > 10, 'cosmetics catalog served');
  ok((await call(A, 'POST', '/profile/equip', { type: 'frame', id: 'singularity' })).s === 403, 'locked cosmetic cannot be equipped');
  ok((await call(A, 'POST', '/profile/equip', { type: 'frame', id: 'default' })).s === 200, 'free cosmetic can be equipped');

  // admin is protected
  ok((await call(A, 'GET', '/admin/overview')).s === 403, 'admin API is forbidden for non-admins');
  console.log(`\n${n - fail}/${n} checks passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
