'use strict';
const express = require('express');
const { randomBytes } = require('node:crypto');
const { pool, tx } = require('../db');
const P = require('../lib/progression');
const C = require('../lib/catalog');
const G = require('../lib/games');
const R = require('../lib/rebirth');
const { botLink,fromLaunch } = require('../lib/referrals');
const { ah, httpError, publicPlayer, badgesFor } = require('../lib/util');
const { dailyStreak } = require('../lib/finalize');
const { isAdminId, sessionDigest } = require('../auth');

const router = express.Router();
const COLUMN = { avatar:'avatar',frame:'frame',background:'profile_bg',title:'title',theme:'theme',skin:'cosmetic_skin',effect:'cosmetic_effect' };

async function playerCtx(db, p) {
  const a = await db.query('SELECT achievement_id FROM player_achievements WHERE telegram_id=$1', [p.telegram_id]);
  return {
    level: p.level,
    rankIndex: P.rankIndex(p.rating),
    rankIndexOf: (id) => P.RANKS.findIndex((r) => r.id === id),
    achievements: new Set(a.rows.map((x) => x.achievement_id)),
  };
}

// Called by the client right after Telegram opens the Mini App: refreshes name/photo.
router.post('/session', ah(async (req, res) => {
  const u = req.user;
  await pool.query(
    `UPDATE players SET username=$2, first_name=$3, photo_url=COALESCE($4, photo_url), last_seen=NOW() WHERE telegram_id=$1`,
    [u.id, u.username || null, u.first_name || 'Игрок', u.photo_url || null]);
  let token;
  if (!u.dev && !u.restored) {
    token = randomBytes(32).toString('hex');
    await pool.query("INSERT INTO telegram_sessions(digest,telegram_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '6 hours')", [sessionDigest(token),u.id]);
  }
  const ref=fromLaunch(u,req.body?.referralTicket,process.env.TELEGRAM_BOT_TOKEN);
  res.set('Cache-Control', 'no-store').json({ok:true,startParam:ref?'f_'+ref:u.start_param||null,play:req.sharedResult?.game,duel:req.sharedResult?.duel?req.sharedResult.slug:undefined,token});
}));

router.get('/me', ah(async (req, res) => {
  const id = req.user.id;
  const p = (await pool.query("UPDATE players SET last_seen=NOW() WHERE telegram_id=$1 AND last_seen<NOW()-INTERVAL '1 minute' RETURNING *", [id])).rows[0] || req.player;
  const [unread, badges, streak] = await Promise.all([
    pool.query('SELECT COUNT(*)::int n FROM notifications WHERE telegram_id=$1 AND read=false', [id]),
    badgesFor(pool, id),
    dailyStreak(pool, id),
  ]);
  res.json({
    ...publicPlayer(p),
    tokens: p.dark_tokens,
    friendCode: p.friend_code,
    favoriteGame: p.favorite_game,
    theme: p.theme,
    inviteLink: botLink('f_',p.friend_code),
    playLink: botLink(),
    isAdmin: !req.user.dev && isAdminId(id),
    unread: unread.rows[0].n,
    badges, streak,
    ranks: P.RANKS,
  });
}));

router.get('/stats', ah(async (req, res) => {
  const id = req.user.id;
  const p = (await pool.query('SELECT * FROM players WHERE telegram_id=$1', [id])).rows[0];
  const pg = (await pool.query(`SELECT g.game,g.plays,g.wins,g.best_score,g.total_score,c.unlocked FROM player_games g
    LEFT JOIN campaign_progress c ON c.telegram_id=g.telegram_id AND c.game=g.game WHERE g.telegram_id=$1`, [id])).rows;
  const games = pg.reduce((s, r) => s + r.plays, 0);
  const wins = pg.reduce((s, r) => s + r.wins, 0);
  const total = pg.reduce((s, r) => s + Number(r.total_score), 0);
  const best = pg.reduce((s, r) => Math.max(s, r.best_score), 0);
  const byGame = [...R.ids, ...G.GAME_IDS].map((g) => {
    const r = pg.find((x) => x.game === g);
    return { game: g, name: R.metadata[g] || G.GAMES[g].name, plays: r ? r.plays : 0, wins: r ? r.wins : 0, mastery:r?.unlocked||1, best: r ? r.best_score : 0, average: r && r.plays ? Math.round(Number(r.total_score) / r.plays) : 0 };
  });
  const ach = (await pool.query('SELECT COUNT(*)::int n FROM player_achievements WHERE telegram_id=$1', [id])).rows[0].n;
  res.json({ games, wins, winRate: games ? Math.round((wins / games) * 100) : 0, best, average: games ? Math.round(total / games) : 0, totalScore: total, level: p.level, xp: p.xp, rating: p.rating, achievements: ach, byGame });
}));

// Public profile card (used when tapping a leaderboard row).
router.get('/players/:id', ah(async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.id)) throw httpError(400, 'Некорректный id');
  const p = (await pool.query(`SELECT p.* FROM players p WHERE p.telegram_id=$1 AND NOT p.banned
    AND (p.telegram_id=$2 OR (p.privacy<>'hidden' AND NOT EXISTS
      (SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=$2) OR (b.blocker=$2 AND b.blocked=$1))))`, [req.params.id, req.user.id])).rows[0];
  if (!p) throw httpError(404, 'Игрок не найден');
  const [badges, pg, comparison, showcase] = await Promise.all([
    badgesFor(pool, p.telegram_id),
    pool.query('SELECT plays,wins,best_score FROM player_games WHERE telegram_id=$1', [p.telegram_id]),
    pool.query(`SELECT COUNT(*) FILTER(WHERE other.telegram_id=$1)::int theirs,
      COUNT(*) FILTER(WHERE other.telegram_id=$1 AND mine.telegram_id=$2)::int shared
      FROM player_achievements other JOIN achievements a ON a.id=other.achievement_id AND a.active
      LEFT JOIN player_achievements mine ON mine.achievement_id=other.achievement_id AND mine.telegram_id=$2
      WHERE other.telegram_id=$1`,[p.telegram_id,req.user.id]),
    pool.query('SELECT replay,record,trophy FROM profile_showcase WHERE player=$1',[p.telegram_id]),
  ]);
  const games = pg.rows.reduce((s, r) => s + r.plays, 0), wins = pg.rows.reduce((s, r) => s + r.wins, 0);
  const display=showcase.rows[0];
  if(display?.trophy)display.trophy=require('../lib/season').label({item:{type:'collection',id:display.trophy}});
  res.json({ ...publicPlayer(p), showcase:display, gameId:p.friend_code, favoriteGame:p.favorite_game, comparison:comparison.rows[0], badges, games, wins, best: pg.rows.reduce((s, r) => Math.max(s, r.best_score), 0) });
}));

// ───── cosmetics ─────
router.get('/cosmetics', ah(async (req, res) => {
  const p = (await pool.query('SELECT * FROM players WHERE telegram_id=$1', [req.user.id])).rows[0];
  const ctx = await playerCtx(pool, p);
  const inv = new Set((await pool.query('SELECT item_type,item_id FROM inventory WHERE telegram_id=$1', [p.telegram_id])).rows.map((r) => `${r.item_type}:${r.item_id}`));
  const equipped = { avatar:p.avatar,frame:p.frame,background:p.profile_bg,title:p.title,theme:p.theme,skin:p.cosmetic_skin,effect:p.cosmetic_effect };
  res.json({
    tokens: p.dark_tokens, equipped,
    items: C.ITEMS.map((i) => {
      const met = C.reqMet(i, ctx);
      const owned = inv.has(`${i.type}:${i.id}`) || (i.price === 0 && met);
      return {
        id: i.id, type: i.type, name: i.name, price: i.price, req: C.describeReq(i),
        owned, unlockable: met, canBuy: !owned && met && i.price > 0 && p.dark_tokens >= i.price,
        equipped: equipped[i.type] === i.id,
      };
    }),
  });
}));

router.post('/cosmetics/buy', ah(async (req, res) => {
  const { type, id } = req.body || {};
  const item = C.find(type, id);
  if (!item || item.price <= 0) throw httpError(400, 'Предмет нельзя купить');
  await tx(async (c) => {
    const p = (await c.query('SELECT * FROM players WHERE telegram_id=$1 FOR UPDATE', [req.user.id])).rows[0];
    if (!C.reqMet(item, await playerCtx(c, p))) throw httpError(403, 'Требование не выполнено');
    const ins = await c.query(
      'INSERT INTO inventory(telegram_id,item_id,item_type) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING item_id', [p.telegram_id, item.id, item.type]);
    if (!ins.rowCount) throw httpError(409, 'Уже куплено');
    const pay = await c.query('UPDATE players SET dark_tokens=dark_tokens-$2 WHERE telegram_id=$1 AND dark_tokens>=$2 RETURNING dark_tokens', [p.telegram_id, item.price]);
    if (!pay.rowCount) throw httpError(402, 'Недостаточно DarkToken');
  });
  res.json({ ok: true });
}));

async function equip(req, res) {
  const body = req.body || {};
  // v0.2 sends {type,id}; v0.1 clients sent {frame, profile_bg, title}
  const wanted = [];
  if (body.type && body.id) wanted.push([body.type, body.id]);
  for (const [t, k] of [['frame', 'frame'], ['background', 'profile_bg'], ['title', 'title']]) {
    if (typeof body[k] === 'string' && !body.type) wanted.push([t, body[k]]);
  }
  if (!wanted.length) throw httpError(400, 'Нет изменений');
  await tx(async (c) => {
    const p = (await c.query('SELECT * FROM players WHERE telegram_id=$1 FOR UPDATE', [req.user.id])).rows[0];
    const ctx = await playerCtx(c, p);
    const inv = new Set((await c.query('SELECT item_type,item_id FROM inventory WHERE telegram_id=$1', [p.telegram_id])).rows.map((r) => `${r.item_type}:${r.item_id}`));
    for (const [type, id] of wanted) {
      const item = C.find(type, id);
      if (!item || !Object.hasOwn(COLUMN,type)) throw httpError(400, 'Этот предмет нельзя экипировать');
      const col = COLUMN[type];
      const current = p[col] === id;
      const owned = inv.has(`${type}:${id}`) || (item.price === 0 && C.reqMet(item, ctx));
      if (!owned && !current) throw httpError(403, 'Предмет не получен');
      await c.query(`UPDATE players SET ${col}=$2 WHERE telegram_id=$1`, [p.telegram_id, id]);
      await c.query('UPDATE inventory SET equipped=item_id=$3 WHERE telegram_id=$1 AND item_type=$2',[p.telegram_id,type,id]);
      if (item.price === 0 && owned && item.id !== 'default' && item.id !== 'void' && item.id !== 'Новичок' && item.id !== 'standard') {
        await c.query('INSERT INTO inventory(telegram_id,item_id,item_type) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [p.telegram_id, id, type]);
      }
    }
  });
  res.json({ ok: true });
}
router.post('/profile/equip', ah(equip));
router.post('/profile', ah(equip)); // v0.1-compatible route

module.exports = router;
