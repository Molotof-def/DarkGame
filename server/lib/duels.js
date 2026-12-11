'use strict';

const slugPattern=/^[A-Za-z0-9_-]{24}$/;
async function findDuel(db,slug,player){
  if(typeof slug!=='string'||!slugPattern.test(slug))return null;
  const {rows:[row]}=await db.query(`SELECT m.game,m.score,s.state->'rebirth' config
    FROM result_shares c JOIN matches m ON m.id=c.match_id
    JOIN players p ON p.telegram_id=m.telegram_id
    JOIN game_sessions s ON s.id=m.session_id
    WHERE c.slug=$1 AND NOT p.banned AND NOT EXISTS (
      SELECT 1 FROM player_blocks b WHERE (b.blocker=$2 AND b.blocked=p.telegram_id)
        OR (b.blocked=$2 AND b.blocker=p.telegram_id)
    )`,[slug,player]);
  return row?.config?.mode==='endless'&&typeof row.config.seed==='string'?row:null;
}
module.exports={findDuel};
