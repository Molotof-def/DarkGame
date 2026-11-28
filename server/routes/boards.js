'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool, tx } = require('../db');
const P = require('../lib/progression');
const G = require('../lib/games');
const { weekKey } = require('../lib/dates');
const { ah, httpError } = require('../lib/util');
const { notify, achievementContext, unlockAchievements } = require('../lib/finalize');
const { grant } = require('../lib/util');

const router = express.Router();
const COLS = 'p.telegram_id, p.username, p.first_name, p.photo_url, p.level, p.rating, p.frame, p.title';
const shape = (r, i, valueKey) => ({
  place: Number(r.place || i + 1),
  id: String(r.telegram_id), name: r.first_name || 'Игрок', username: r.username, photoUrl: r.photo_url,
  level: r.level, rating: r.rating, rank: P.rankFor(r.rating).id, frame: r.frame, title: r.title,
  value: Number(r[valueKey]),
});

// scope: global | weekly | friends   game: optional game id (ranks by best score)
router.get('/leaderboard', ah(async (req, res) => {
  const scope = ['global', 'weekly', 'friends'].includes(req.query.scope) ? req.query.scope : 'global';
  const game = G.GAMES[req.query.game] ? req.query.game : null;
  const me = req.user.id;
  let rows, key, label, myRow = null;

  if (scope === 'weekly') {
    const wk = weekKey();
    rows = (await pool.query(
      `SELECT ${COLS}, ws.points AS value, RANK() OVER (ORDER BY ws.points DESC) AS place
       FROM weekly_scores ws JOIN players p ON p.telegram_id=ws.telegram_id
       WHERE ws.week_start=$1 AND p.banned=false ORDER BY ws.points DESC, p.rating DESC LIMIT 50`, [wk])).rows;
    key = 'value'; label = 'очки недели';
    myRow = (await pool.query(
      `SELECT x.points AS value, (SELECT COUNT(*)+1 FROM weekly_scores w JOIN players q ON q.telegram_id=w.telegram_id
         WHERE w.week_start=$1 AND q.banned=false AND w.points > x.points) AS place
       FROM weekly_scores x WHERE x.week_start=$1 AND x.telegram_id=$2`, [wk, me])).rows[0];
  } else if (game) {
    const friendOnly = scope === 'friends';
    const filter = friendOnly ? 'AND (p.telegram_id=$2 OR p.telegram_id IN (SELECT friend_id FROM friends WHERE telegram_id=$2))' : '';
    rows = (await pool.query(
      `SELECT ${COLS}, pg.best_score AS value, RANK() OVER (ORDER BY pg.best_score DESC) AS place
       FROM player_games pg JOIN players p ON p.telegram_id=pg.telegram_id
       WHERE pg.game=$1 AND pg.best_score>0 AND p.banned=false ${filter} ORDER BY pg.best_score DESC LIMIT 50`,
      friendOnly ? [game, me] : [game])).rows;
    key = 'value'; label = 'лучший результат';
  } else if (scope === 'friends') {
    rows = (await pool.query(
      `SELECT ${COLS}, p.rating AS value, RANK() OVER (ORDER BY p.rating DESC) AS place
       FROM players p WHERE p.banned=false AND (p.telegram_id=$1 OR p.telegram_id IN (SELECT friend_id FROM friends WHERE telegram_id=$1))
       ORDER BY p.rating DESC, p.level DESC LIMIT 100`, [me])).rows;
    key = 'value'; label = 'рейтинг';
  } else {
    rows = (await pool.query(
      `SELECT ${COLS}, p.rating AS value, RANK() OVER (ORDER BY p.rating DESC) AS place
       FROM players p WHERE p.banned=false ORDER BY p.rating DESC, p.level DESC LIMIT 50`)).rows;
    key = 'value'; label = 'рейтинг';
    myRow = (await pool.query(
      `SELECT p.rating AS value, (SELECT COUNT(*)+1 FROM players q WHERE q.banned=false AND q.rating > p.rating) AS place
       FROM players p WHERE p.telegram_id=$1`, [me])).rows[0];
  }
  res.json({ scope, game, label, rows: rows.map((r, i) => shape(r, i, key)), me: myRow ? { place: Number(myRow.place), value: Number(myRow.value) } : null, week: scope === 'weekly' ? weekKey() : undefined });
}));

// ───── friends ─────
const addLimiter = rateLimit({
  windowMs: 60_000, max: 15, keyGenerator: (req) => String(req.user.id),
  handler: (_req, res) => res.status(429).json({ error: 'Слишком много попыток' }),
});

router.get('/friends', ah(async (req, res) => {
  const r = await pool.query(
    `SELECT ${COLS}, f.created_at FROM friends f JOIN players p ON p.telegram_id=f.friend_id
     WHERE f.telegram_id=$1 AND p.banned=false ORDER BY p.rating DESC`, [req.user.id]);
  res.json(r.rows.map((x, i) => shape({ ...x, value: x.rating }, i, 'value')));
}));

router.post('/friends/add', addLimiter, ah(async (req, res) => {
  const raw = String((req.body && req.body.code) || '').trim().replace(/^@/, '').replace(/^f_/i, '');
  if (!raw || raw.length > 40) throw httpError(400, 'Введи код друга или @username');
  const out = await tx(async (c) => {
    const t = (await c.query(
      'SELECT telegram_id, first_name FROM players WHERE (friend_code=upper($1) OR lower(username)=lower($1)) AND banned=false LIMIT 1', [raw])).rows[0];
    if (!t) throw httpError(404, 'Игрок не найден');
    if (String(t.telegram_id) === String(req.user.id)) throw httpError(400, 'Нельзя добавить себя');
    const cnt = (await c.query('SELECT COUNT(*)::int n FROM friends WHERE telegram_id=$1', [req.user.id])).rows[0].n;
    if (cnt >= 200) throw httpError(400, 'Достигнут лимит друзей');
    const ins = await c.query('INSERT INTO friends(telegram_id,friend_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING friend_id', [req.user.id, t.telegram_id]);
    if (!ins.rowCount) throw httpError(409, 'Уже в друзьях');
    await c.query('INSERT INTO friends(telegram_id,friend_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [t.telegram_id, req.user.id]);
    const me = (await c.query('SELECT first_name FROM players WHERE telegram_id=$1', [req.user.id])).rows[0];
    await notify(c, t.telegram_id, 'friend', 'Новый друг', `${me.first_name || 'Игрок'} добавил тебя в друзья`);
    // friend_1 achievement for both sides
    const rewards = [];
    for (const uid of [req.user.id, t.telegram_id]) {
      const p = (await c.query('SELECT level,rating FROM players WHERE telegram_id=$1', [uid])).rows[0];
      const ctx = await achievementContext(c, uid, p, null);
      const unlocked = await unlockAchievements(c, uid, ctx);
      for (const u of unlocked) {
        await grant(c, uid, { tokens: u.tokens, xp: u.xp });
        await notify(c, uid, 'achievement', 'Достижение разблокировано', `${u.title}: +${u.tokens} DT`);
        if (uid === req.user.id) rewards.push({ id: u.id, title: u.title, tokens: u.tokens });
      }
    }
    return { name: t.first_name, achievements: rewards };
  });
  res.json({ ok: true, ...out });
}));

router.delete('/friends/:id', ah(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) throw httpError(400, 'Некорректный id');
  await pool.query('DELETE FROM friends WHERE (telegram_id=$1 AND friend_id=$2) OR (telegram_id=$2 AND friend_id=$1)', [req.user.id, req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
