'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool, tx } = require('../db');
const M = require('../lib/missions');
const G = require('../lib/games');
const R = require('../lib/rebirth');
const D = require('../lib/dates');
const { ah, httpError, grant } = require('../lib/util');
const { notify, addMissionEvents, dailyStreak, achievementContext, unlockAchievements } = require('../lib/finalize');

const S = require('../lib/season');
const router = express.Router();
const claimLimiter = rateLimit({
  windowMs: 60_000, max: 30, keyGenerator: (req) => String(req.user.id),
  handler: (_req, res) => res.status(429).json({ error: 'Слишком много запросов' }),
});

// Runs achievement checks after a reward event and pays out new unlocks. Must run inside tx.
async function settleAchievements(c, userId) {
  const p = (await c.query('SELECT level,rating FROM players WHERE telegram_id=$1', [userId])).rows[0];
  const unlocked = await unlockAchievements(c, userId, await achievementContext(c, userId, p, null));
  for (const u of unlocked) {
    await grant(c, userId, { tokens: u.tokens, xp: u.xp });
    await notify(c, userId, 'achievement', 'Достижение разблокировано', `${u.title}: +${u.tokens} DT`);
  }
  return unlocked.map((u) => ({ id: u.id, title: u.title, tokens: u.tokens }));
}

// ───── missions ─────
router.get('/missions', ah(async (req, res) => {
  const now = new Date();
  const active = await M.available(pool,now);
  const r = await pool.query(
    'SELECT mission_id, period_key, progress, claimed_at FROM mission_progress WHERE telegram_id=$1 AND period_key = ANY($2)',
    [req.user.id, [D.dayKey(now), D.weekKey(now)]]);
  const map = new Map(r.rows.map((x) => [`${x.mission_id}:${x.period_key}`, x]));
  const shape = (m) => {
    const row = map.get(`${m.id}:${m.period}`);
    const progress = Math.min(m.target, row ? row.progress : 0);
    return { id: m.id, title: m.title, desc: m.desc, target: m.target, progress, tokens: m.tokens, xp: m.xp, claimed: !!(row && row.claimed_at), claimable: progress >= m.target && !(row && row.claimed_at) };
  };
  res.json({
    daily: { resetsAt: D.nextDayStart(now).toISOString(), items: active.filter((m) => m.type === 'daily').map(shape) },
    weekly: { resetsAt: D.nextWeekStart(now).toISOString(), items: active.filter((m) => m.type === 'weekly').map(shape) },
  });
}));

router.post('/missions/claim', claimLimiter, ah(async (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id : '';
  const out = await tx(async (c) => {
    const m = (await M.available(c)).find((task)=>task.id===id);
    if (!m) throw httpError(404, 'Миссия недоступна');
    await c.query('SELECT 1 FROM players WHERE telegram_id=$1 FOR UPDATE', [req.user.id]);
    const upd = await c.query(
      `UPDATE mission_progress SET claimed_at=NOW()
       WHERE telegram_id=$1 AND mission_id=$2 AND period_key=$3 AND claimed_at IS NULL AND progress>=$4 RETURNING mission_id`,
      [req.user.id, m.id, m.period, m.target]);
    if (!upd.rowCount) throw httpError(409, 'Награда недоступна или уже получена');
    const lvl = await grant(c, req.user.id, { tokens: m.tokens, xp: m.xp });
    await S.seasonXp(c, req.user.id, m.type==='daily'?70:150);
    await notify(c, req.user.id, 'reward', 'Награда за миссию', `«${m.title}»: +${m.tokens} DT, +${m.xp} EXP`);
    const achievements = await settleAchievements(c, req.user.id);
    return { tokens: m.tokens, xp: m.xp, level: lvl.level, achievements };
  });
  res.json({ ok: true, ...out });
}));

// ───── daily reward calendar ─────
const CYCLE = [
  { tokens: 20, xp: 10 }, { tokens: 30, xp: 15 }, { tokens: 40, xp: 20 }, { tokens: 60, xp: 25 },
  { tokens: 80, xp: 30 }, { tokens: 100, xp: 40 }, { tokens: 200, xp: 100 },
];

router.get('/calendar', ah(async (req, res) => {
  const now = new Date();
  const today = D.dayKey(now);
  const rows = (await pool.query(
    `SELECT to_char(claim_date,'YYYY-MM-DD') d FROM daily_claims WHERE telegram_id=$1 AND claim_date >= $2::date ORDER BY claim_date DESC`,
    [req.user.id, D.addDays(today, -62)])).rows.map((r) => r.d);
  const streak = D.streakFrom(rows, today);
  const claimedToday = rows.includes(today);
  const doneInCycle = claimedToday ? ((streak - 1) % 7) + 1 : streak % 7;
  const todayIndex = claimedToday ? null : doneInCycle + 1;
  const [y, mo] = today.split('-').map(Number);
  res.json({
    today, streak, claimedToday, resetsAt: D.nextDayStart(now).toISOString(),
    cycle: CYCLE.map((r, i) => ({ day: i + 1, ...r, state: i + 1 <= doneInCycle ? 'claimed' : i + 1 === todayIndex ? 'today' : 'locked' })),
    month: { year: y, month: mo, daysInMonth: new Date(Date.UTC(y, mo, 0)).getUTCDate(), claimed: rows.filter((d) => d.startsWith(`${y}-${String(mo).padStart(2, '0')}`)).map((d) => Number(d.slice(8))) },
  });
}));

async function claimDaily(req, res) {
  const now = new Date();
  const today = D.dayKey(now);
  const out = await tx(async (c) => {
    await c.query('SELECT 1 FROM players WHERE telegram_id=$1 FOR UPDATE', [req.user.id]);
    const keys = (await c.query(
      `SELECT to_char(claim_date,'YYYY-MM-DD') d FROM daily_claims WHERE telegram_id=$1 AND claim_date >= $2::date`,
      [req.user.id, D.addDays(today, -62)])).rows.map((r) => r.d);
    if (keys.includes(today)) throw httpError(409, 'Награда уже получена сегодня');
    const streakBefore = D.streakFrom(keys, today);
    const idx = streakBefore % 7;
    const reward = CYCLE[idx];
    const ins = await c.query(
      'INSERT INTO daily_claims(telegram_id,claim_date,reward_tokens,reward_xp,day_index) VALUES($1,$2::date,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING claim_date',
      [req.user.id, today, reward.tokens, reward.xp, idx + 1]);
    if (!ins.rowCount) throw httpError(409, 'Награда уже получена сегодня');
    const lvl = await grant(c, req.user.id, reward);
    await notify(c, req.user.id, 'reward', 'Ежедневная награда', `День ${idx + 1}: +${reward.tokens} DT, +${reward.xp} EXP`);
    const done = await addMissionEvents(c, req.user.id, { daily_claims: 1 }, now);
    for (const m of done) await notify(c, req.user.id, 'mission', 'Миссия выполнена', `«${m.title}» — забери награду`);
    const achievements = await settleAchievements(c, req.user.id);
    return { day: idx + 1, tokens: reward.tokens, reward: reward.tokens, xp: reward.xp, streak: streakBefore + 1, level: lvl.level, achievements };
  });
  res.json({ ok: true, ...out });
}
router.post('/daily-claim', claimLimiter, ah(claimDaily)); // v0.1-compatible path
router.post('/calendar/claim', claimLimiter, ah(claimDaily));

// ───── achievements ─────
router.get('/achievements', ah(async (req, res) => {
  const r = await pool.query(
    `SELECT a.id,a.title,a.description,a.secret,a.reward_tokens,a.reward_xp,a.badge,a.active,pa.unlocked_at
     FROM achievements a LEFT JOIN player_achievements pa ON pa.achievement_id=a.id AND pa.telegram_id=$1
     WHERE a.active OR pa.telegram_id IS NOT NULL ORDER BY (pa.unlocked_at IS NULL), a.sort, a.title`, [req.user.id]);
  const list = r.rows.map((a) => {
    const unlocked = !!a.unlocked_at;
    const hide = a.secret && !unlocked;
    return {
      id: a.id, unlocked, unlockedAt: a.unlocked_at, secret: a.secret, badge: a.badge,
      title: hide ? '???' : a.title, description: hide ? 'Секретное достижение' : a.description,
      reward: hide ? null : a.reward_tokens,
    };
  });
  res.json({ total: list.length, unlocked: list.filter((x) => x.unlocked).length, list });
}));

// ───── notifications ─────
router.get('/notifications', ah(async (req, res) => {
  const [list, unread] = await Promise.all([
    pool.query('SELECT id,kind,title,body,read,created_at FROM notifications WHERE telegram_id=$1 ORDER BY created_at DESC, id DESC LIMIT 50', [req.user.id]),
    pool.query('SELECT COUNT(*)::int n FROM notifications WHERE telegram_id=$1 AND read=false', [req.user.id]),
  ]);
  res.json({ unread: unread.rows[0].n, list: list.rows });
}));
router.post('/notifications/read', ah(async (req, res) => {
  const id = req.body && req.body.id;
  if (id !== undefined && id !== null) {
    if (!Number.isInteger(id)) throw httpError(400, 'Некорректный id');
    await pool.query('UPDATE notifications SET read=true WHERE telegram_id=$1 AND id=$2', [req.user.id, id]);
  } else {
    await pool.query('UPDATE notifications SET read=true WHERE telegram_id=$1', [req.user.id]);
  }
  res.json({ ok: true });
}));
router.delete('/notifications', ah(async (req, res) => {
  await pool.query("DELETE FROM notifications WHERE telegram_id=$1 AND read=true AND kind<>'mail'", [req.user.id]);
  res.json({ ok: true });
}));

router.get('/mail', ah(async (req,res)=>{
  const r=await pool.query(`SELECT id,title,body,read,created_at FROM notifications
    WHERE telegram_id=$1 AND kind='mail' ORDER BY created_at DESC LIMIT 100`,[req.user.id]);
  res.json(r.rows);
}));
router.post('/mail/read', ah(async(req,res)=>{
  await pool.query("UPDATE notifications SET read=true WHERE telegram_id=$1 AND kind='mail' AND NOT read",[req.user.id]);
  res.json({ok:true});
}));

// ───── match history ─────
router.get('/matches', ah(async (req, res) => {
  const game = typeof req.query.game === 'string' && req.query.game ? req.query.game : null;
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
  const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
  const r = await pool.query(
    `SELECT id, game, score, xp_gain, token_gain, rating_change, won, stats, played_at FROM matches
     WHERE telegram_id=$1 AND ($2::text IS NULL OR game=$2) ORDER BY played_at DESC, id DESC LIMIT $3 OFFSET $4`,
    [req.user.id, game, limit, offset]);
  res.json(r.rows.map((m) => ({ ...m, gameName: R.metadata[m.game] || G.GAMES[m.game]?.name || m.game })));
}));

module.exports = router;
