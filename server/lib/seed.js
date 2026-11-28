'use strict';
const A = require('./achievements');

// Keeps the achievements table in sync with code definitions. Idempotent; never deletes.
async function seedAchievements(pool) {
  let sort = 0;
  for (const d of A.DEFS) {
    await pool.query(
      `INSERT INTO achievements(id,title,description,secret,reward_tokens,reward_xp,badge,active,sort)
       VALUES($1,$2,$3,$4,$5,$6,$7,TRUE,$8)
       ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, secret=EXCLUDED.secret,
         reward_tokens=EXCLUDED.reward_tokens, reward_xp=EXCLUDED.reward_xp, badge=EXCLUDED.badge, active=TRUE, sort=EXCLUDED.sort`,
      [d.id, d.title, d.desc, !!d.secret, d.tokens, d.xp || 0, d.badge || null, sort++]);
  }
  for (const d of A.LEGACY) {
    await pool.query(
      `INSERT INTO achievements(id,title,description,secret,reward_tokens,active,sort) VALUES($1,$2,$3,$4,$5,FALSE,9999)
       ON CONFLICT(id) DO UPDATE SET active=FALSE`,
      [d.id, d.title, d.desc, !!d.secret, d.tokens]);
  }
}
module.exports = { seedAchievements };
