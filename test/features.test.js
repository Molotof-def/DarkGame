'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const G = require('../server/lib/games');
const O = require('../server/lib/orbit');
let hasPg = true; try { require.resolve('pg'); } catch (_) { hasPg = false; }
if (!hasPg) { require.cache[require.resolve('../server/db')] = { id: 'db', filename: 'db', loaded: true, exports: { pool: {} } }; }

test('orbit strike: browser and server physics are identical', async () => {
  const client = await import(path.join(__dirname, '..', 'public', 'js', 'games', 'orbit-sim.js'));
  const s = O.orbitCreate('determinism');
  let compared = 0;
  for (const lv of s.state.levels) {
    for (let i = 0; i < 150; i++) {
      const vx = 150 + ((i * 37) % 560), vy = -500 + ((i * 91) % 1000);
      const a = O.simulate(lv, vx, vy, true), b = client.simulate(lv, vx, vy, true);
      assert.deepStrictEqual(a, b);
      compared++;
    }
  }
  assert.ok(compared >= 600);
});

test('orbit strike: levels are solvable, scoring and cheat checks', () => {
  const s = G.createGame('orbit_strike', { seed: 'solv' });
  assert.strictEqual(s.state.levels.length, 4);
  assert.ok(!JSON.stringify(s.config).includes('solutions'));
  const best = s.state.levels.map((lv) => {
    for (const a of O.ANGLES) for (const p of O.POWERS) { const v = O.aim(a, p); if (O.simulate(lv, v[0], v[1]).end === 'hit') return [v]; }
    throw new Error('unsolvable level');
  });
  const ok = G.orbitSubmit(s.state, best, 60000);
  assert.ok(ok.result.won && ok.result.stats.perfectLevels === 4 && ok.result.score >= 1200, JSON.stringify(ok));
  assert.ok(G.orbitSubmit(s.state, best, 500).reject, 'too fast');
  assert.ok(G.orbitSubmit(s.state, [[[9999, 0]], ...best.slice(1)], 60000).reject, 'speed cap');
  assert.ok(G.orbitSubmit(s.state, [[[1.5, 2]], ...best.slice(1)], 60000).reject, 'integers only');
  assert.ok(G.orbitSubmit(s.state, best.slice(1), 60000).reject, 'all levels required');
  const miss = s.state.levels.map(() => [[1, 1], [1, 1], [1, 1]]);
  const lose = G.orbitSubmit(s.state, miss, 60000);
  assert.ok(!lose.result.won && lose.result.stats.solved === 0);
});

test('pause accounting is server-measured and capped', () => {
  const t0 = 1_000_000;
  let st = {};
  assert.strictEqual(G.effectiveElapsed(st, t0, t0 + 10000), 10000);
  st = G.pauseState(st, t0 + 4000);
  assert.strictEqual(G.effectiveElapsed(st, t0, t0 + 14000), 4000, 'time stands still while paused');
  st = G.resumeState(st, t0 + 14000);
  assert.strictEqual(G.effectiveElapsed(st, t0, t0 + 20000), 10000);
  assert.deepStrictEqual(G.resumeState(st, t0 + 99999), st, 'resume without pause is a no-op');
  const long = G.pauseState({}, t0);
  assert.strictEqual(G.effectiveElapsed(long, t0, t0 + G.MAX_PAUSE_MS + 60000), 60000, 'pause credit is capped');
  assert.strictEqual(G.pauseState(st, t0 + 50000)._p, t0 + 50000);
  const again = G.pauseState({ _p: 5 }, 99);
  assert.strictEqual(again._p, 5, 'double pause keeps the first timestamp');
});

test('bot: /start greets new and returning players and opens the web app', async () => {
  const bot = require('../server/bot');
  const sent = [];
  const send = async (m, b) => { sent.push([m, b]); };
  const base = 'https://darkgames.example.com';
  const upd = (text) => ({ message: { chat: { id: 5, type: 'private' }, from: { id: 5, first_name: 'Ivan <b>' }, text } });
  const newPool = { query: async () => ({ rows: [] }) };
  const old = { query: async () => ({ rows: [{ level: 12, rating: 400, dark_tokens: 321 }] }) };
  let body = await bot.handleUpdate(upd('/start'), { pool: newPool, send, base, token: 't' });
  assert.match(body.text, /Привет, <b>Ivan &lt;b&gt;<\/b>/);
  assert.strictEqual(body.reply_markup.inline_keyboard[0][0].web_app.url, base);
  body = await bot.handleUpdate(upd('/start@darkgames_bot'), { pool: old, send, base, token: 't' });
  assert.match(body.text, /С возвращением/); assert.match(body.text, /Золото/);
  body = await bot.handleUpdate(upd('/start f_ABCD1234'), { pool: newPool, send, base, token: 't' });
  assert.strictEqual(body.reply_markup.inline_keyboard[0][0].web_app.url, base + '/?ref=f_ABCD1234');
  body = await bot.handleUpdate(upd('/start f_<evil>'), { pool: newPool, send, base, token: 't' });
  assert.strictEqual(body.reply_markup.inline_keyboard[0][0].web_app.url, base, 'unsafe payload ignored');
  assert.ok(await bot.handleUpdate(upd('hello'), { pool: newPool, send, base, token: 't' }));
  assert.strictEqual(await bot.handleUpdate({ message: { chat: { id: 1, type: 'group' }, from: { id: 1 }, text: '/start' } }, { pool: newPool, send, base, token: 't' }), null);
  assert.strictEqual(sent.length, 5);
});

test('bot: webhook requires the secret header', () => {
  process.env.TELEGRAM_BOT_TOKEN = '1:abc';
  const bot = require('../server/bot');
  const h = bot.webhookHandler({ query: async () => ({ rows: [] }) });
  const mk = (secret) => { const out = {}; return { req: { get: () => secret, body: {} }, res: { status(c) { out.status = c; return this; }, json(b) { out.body = b; return this; } }, out }; };
  let m = mk('wrong'); h(m.req, m.res); assert.strictEqual(m.out.status, 403);
  m = mk(bot.webhookSecret('1:abc')); h(m.req, m.res); assert.deepStrictEqual(m.out.body, { ok: true });
});
