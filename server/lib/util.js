'use strict';
const P = require('./progression');

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const httpError = (status, message) => { const e = new Error(message); e.status = status; return e; };

function publicPlayer(p) {
  const need = P.xpForLevel(p.level);
  const rank = P.rankFor(p.rating);
  const nxt = P.nextRank(p.rating);
  return {
    id: String(p.telegram_id),
    name: p.first_name || 'Игрок',
    username: p.username || null,
    photoUrl: p.avatar === 'avatar-void' ? '/media/void_survivor.webp' : p.avatar === 'avatar-reef' ? '/media/abyss_explorer.webp' : p.photo_url || null,
    avatar: p.avatar,
    skin: p.cosmetic_skin,
    effect: p.cosmetic_effect,
    level: p.level, xp: p.xp, xpNeed: p.level >= P.MAX_LEVEL ? p.xp : need,
    rating: p.rating, rank: rank.id,
    nextRank: nxt ? { id: nxt.id, at: nxt.min } : null,
    frame: p.frame, background: p.profile_bg, title: p.title,
    createdAt: p.created_at,
  };
}

async function badgesFor(db, id) {
  const r = await db.query(
    `SELECT a.id, a.title, a.badge FROM player_achievements pa JOIN achievements a ON a.id=pa.achievement_id
     WHERE pa.telegram_id=$1 AND a.badge IS NOT NULL ORDER BY pa.unlocked_at`, [id]);
  return r.rows;
}

// Applies token/EXP rewards to a locked player row and returns the new level info.
async function grant(c, userId, { tokens = 0, xp = 0 }) {
  const p = (await c.query('SELECT level,xp FROM players WHERE telegram_id=$1 FOR UPDATE', [userId])).rows[0];
  const lvl = P.applyXp(p.level, p.xp, xp);
  await c.query('UPDATE players SET dark_tokens=dark_tokens+$2, xp=$3, level=$4 WHERE telegram_id=$1', [userId, tokens, lvl.xp, lvl.level]);
  return lvl;
}

module.exports = { ah, httpError, publicPlayer, badgesFor, grant };
