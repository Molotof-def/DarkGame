'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool, tx } = require('../db');
const P = require('../lib/progression');
const G = require('../lib/games');
const R = require('../lib/rebirth');
const { ah, httpError } = require('../lib/util');

// Mounted behind authenticate + loadPlayer + requireAdmin (Telegram id must be in ADMIN_TELEGRAM_IDS).
const router = express.Router();
router.use(rateLimit({
  windowMs: 60_000, max: 90, keyGenerator: (req) => String(req.user.id),
  handler: (_req, res) => res.status(429).json({ error: 'Слишком много запросов' }),
}));

const audit = (c, adminId, action, target, details) =>
  c.query('INSERT INTO admin_audit(admin_id,action,target_id,details) VALUES($1,$2,$3,$4::jsonb)', [adminId, action, target || null, JSON.stringify(details || {})]);
const idParam = (v) => { if (!/^\d{1,18}$/.test(String(v))) throw httpError(400, 'Некорректный id'); return String(v); };

router.get('/overview', ah(async (_req, res) => {
  const q = (sql) => pool.query(sql).then((r) => r.rows);
  const [totals, perGame, recent, rejected, daily] = await Promise.all([
    q(`SELECT (SELECT COUNT(*) FROM players)::int players,
              (SELECT COUNT(*) FROM players WHERE last_seen > NOW() - INTERVAL '24 hours')::int active24h,
              (SELECT COUNT(*) FROM players WHERE last_seen > NOW() - INTERVAL '7 days')::int active7d,
              (SELECT COUNT(*) FROM players WHERE last_seen > NOW() - INTERVAL '30 days')::int active30d,
              (SELECT COUNT(*) FROM players WHERE created_at > NOW() - INTERVAL '24 hours')::int new24h,
              (SELECT COALESCE(AVG(EXTRACT(EPOCH FROM finished_at-started_at)),0) FROM game_sessions WHERE status='finished')::int average_seconds,
              (SELECT COUNT(*) FROM players WHERE banned)::int banned,
              (SELECT COUNT(*) FROM matches)::int matches,
              (SELECT COUNT(*) FROM matches WHERE played_at > NOW() - INTERVAL '24 hours')::int matches24h,
              (SELECT COALESCE(SUM(dark_tokens),0) FROM players)::bigint tokens_in_circulation,
              (SELECT COUNT(*) FROM game_sessions WHERE status='rejected' AND finished_at > NOW() - INTERVAL '24 hours')::int rejected24h`),
    q(`SELECT game, COUNT(*)::int plays, COALESCE(AVG(score),0)::int avg_score, COALESCE(MAX(score),0)::int best FROM matches GROUP BY game ORDER BY plays DESC`),
    q(`SELECT m.id, m.telegram_id, p.first_name, p.username, m.game, m.score, m.won, m.token_gain, m.rating_change, m.played_at
       FROM matches m JOIN players p ON p.telegram_id=m.telegram_id ORDER BY m.played_at DESC, m.id DESC LIMIT 15`),
    q(`SELECT s.id, s.telegram_id, p.first_name, p.username, s.game, s.reject_reason, s.finished_at
       FROM game_sessions s JOIN players p ON p.telegram_id=s.telegram_id WHERE s.status='rejected' ORDER BY s.finished_at DESC LIMIT 15`),
    q(`SELECT to_char(d::date,'YYYY-MM-DD') AS day,
         (SELECT COUNT(*) FROM matches WHERE played_at::date=d::date)::int matches,
         (SELECT COUNT(DISTINCT telegram_id) FROM matches WHERE played_at::date=d::date)::int players
       FROM generate_series(CURRENT_DATE-6, CURRENT_DATE, interval '1 day') d ORDER BY d`),
  ]);
  const t = totals[0];
  res.json({
    totals: { ...t, tokens_in_circulation: Number(t.tokens_in_circulation) },
    health: { server:'up', database:'up', uptime:Math.round(process.uptime()) },
    perGame: [...R.ids.map((game)=>perGame.find((item)=>item.game===game)||{game,plays:0,avg_score:0,best:0}),
      ...perGame.filter((item)=>!Object.hasOwn(R.metadata,item.game))]
      .map((g) => ({ ...g, name: R.metadata[g.game] || G.GAMES[g.game]?.name || g.game })),
    recent, rejected, daily,
  });
}));

router.get('/players', ah(async (req, res) => {
  const qs = String(req.query.q || '').trim().slice(0, 40);
  const like = `%${qs.replace(/[%_\\]/g, '\\$&')}%`;
  const r = await pool.query(
    `SELECT telegram_id, first_name, username, level, rating, dark_tokens, banned, ban_reason, last_seen, created_at
     FROM players WHERE $1 = '' OR first_name ILIKE $2 OR username ILIKE $2 OR telegram_id::text = $1
     ORDER BY last_seen DESC LIMIT 30`, [qs, like]);
  res.json(r.rows.map((p) => ({ ...p, telegram_id: String(p.telegram_id), rank: P.rankFor(p.rating).id })));
}));

router.get('/players/:id/stats', ah(async (req,res)=>{
  const id=idParam(req.params.id);
  const items=await pool.query('SELECT game,plays,wins,best_score FROM player_games WHERE telegram_id=$1 ORDER BY plays DESC',[id]);
  res.json(items.rows.map((row)=>({...row,name:R.metadata[row.game]||G.GAMES[row.game]?.name||row.game})));
}));

router.post('/players/:id/ban', ah(async (req, res) => {
  const id = idParam(req.params.id);
  const banned = !!(req.body && req.body.banned);
  const reason = String((req.body && req.body.reason) || '').slice(0, 200) || null;
  if (id === String(req.user.id)) throw httpError(400, 'Нельзя заблокировать себя');
  await tx(async (c) => {
    const u = await c.query('UPDATE players SET banned=$2, ban_reason=$3 WHERE telegram_id=$1 RETURNING telegram_id', [id, banned, banned ? reason : null]);
    if (!u.rowCount) throw httpError(404, 'Игрок не найден');
    await audit(c, req.user.id, banned ? 'ban' : 'unban', id, { reason });
  });
  res.json({ ok: true });
}));

router.post('/players/:id/grant', ah(async (req, res) => {
  const id = idParam(req.params.id);
  const tokens = Number(req.body && req.body.tokens);
  const reason = String((req.body && req.body.reason) || '').trim().slice(0, 200);
  if (!Number.isInteger(tokens) || tokens === 0 || Math.abs(tokens) > 100000) throw httpError(400, 'Укажи количество токенов (целое, до 100000)');
  if (!reason) throw httpError(400, 'Укажи причину');
  const left = await tx(async (c) => {
    const u = await c.query('UPDATE players SET dark_tokens=GREATEST(0, dark_tokens+$2) WHERE telegram_id=$1 RETURNING dark_tokens', [id, tokens]);
    if (!u.rowCount) throw httpError(404, 'Игрок не найден');
    await audit(c, req.user.id, 'grant_tokens', id, { tokens, reason });
    if (tokens > 0) await c.query("INSERT INTO notifications(telegram_id,kind,title,body) VALUES($1,'reward','Бонус от администрации',$2)", [id, `+${tokens} DT: ${reason}`]);
    return u.rows[0].dark_tokens;
  });
  res.json({ ok: true, tokens: left });
}));

const broadcastLimiter = rateLimit({
  windowMs: 60_000, max: 2, keyGenerator: (req) => String(req.user.id),
  handler: (_req, res) => res.status(429).json({ error: 'Не чаще 2 рассылок в минуту' }),
});
router.post('/broadcast', broadcastLimiter, ah(async (req, res) => {
  const title = String((req.body && req.body.title) || '').trim().slice(0, 80);
  const body = String((req.body && req.body.body) || '').trim().slice(0, 300);
  if (!title || !body) throw httpError(400, 'Нужны заголовок и текст');
  const n = await tx(async (c) => {
    const r = await c.query("INSERT INTO notifications(telegram_id,kind,title,body) SELECT telegram_id,'mail',$1,$2 FROM players WHERE banned=false", [title, body]);
    await audit(c, req.user.id, 'broadcast', null, { title, recipients: r.rowCount });
    return r.rowCount;
  });
  res.json({ ok: true, recipients: n });
}));

router.get('/audit', ah(async (_req, res) => {
  const r = await pool.query('SELECT id, admin_id::text, action, target_id::text, details, created_at FROM admin_audit ORDER BY id DESC LIMIT 40');
  res.json(r.rows);
}));

module.exports = router;
