'use strict';
const {recordLeg}=require('./clubs');
/*
 * Single place where a finished match turns into rewards. Always called inside a
 * transaction that already holds FOR UPDATE on the game_sessions row, so a session
 * can be rewarded exactly once. matches.session_id has a unique index as a backstop.
 */
const P = require('./progression');
const A = require('./achievements');
const M = require('./missions');
const S = require('./season');
const { dayKey, weekKey, streakFrom } = require('./dates');

async function notify(c, id, kind, title, body) {
  await c.query('INSERT INTO notifications(telegram_id,kind,title,body) VALUES($1,$2,$3,$4)', [id, kind, title, body]);
}

// Add mission progress for the currently active missions. Returns newly completed missions.
async function addMissionEvents(c, userId, events, now = new Date()) {
  const completed = [];
  for (const m of await M.available(c,now)) {
    const v = events[m.metric];
    if (!v || v <= 0) continue;
    const cur = (await c.query(
      'SELECT progress FROM mission_progress WHERE telegram_id=$1 AND mission_id=$2 AND period_key=$3',
      [userId, m.id, m.period])).rows[0];
    const before = cur ? cur.progress : 0;
    const after = m.agg === 'max' ? Math.max(before, v) : before + v;
    await c.query(
      `INSERT INTO mission_progress(telegram_id,mission_id,period_key,progress) VALUES($1,$2,$3,$4)
       ON CONFLICT(telegram_id,mission_id,period_key) DO UPDATE SET progress=EXCLUDED.progress`,
      [userId, m.id, m.period, after]);
    if (before < m.target && after >= m.target) completed.push({ id: m.id, title: m.title });
  }
  return completed;
}

async function dailyStreak(c, userId) {
  const r = await c.query(
    "SELECT to_char(claim_date,'YYYY-MM-DD') d FROM daily_claims WHERE telegram_id=$1 ORDER BY claim_date DESC LIMIT 60", [userId]);
  return streakFrom(r.rows.map((x) => x.d));
}

async function achievementContext(c, userId, player, last) {
  const pg = await c.query('SELECT game,plays,wins,best_score FROM player_games WHERE telegram_id=$1', [userId]);
  const fr = await c.query('SELECT COUNT(*)::int n FROM friends WHERE telegram_id=$1', [userId]);
  const mc = await c.query('SELECT COUNT(*)::int n FROM mission_progress WHERE telegram_id=$1 AND claimed_at IS NOT NULL', [userId]);
  const inv = await c.query('SELECT COUNT(*)::int n FROM inventory WHERE telegram_id=$1', [userId]);
  const byGame = {};
  let totalGames = 0, totalWins = 0;
  for (const r of pg.rows) {
    byGame[r.game] = { plays: r.plays, wins: r.wins, best: r.best_score };
    totalGames += r.plays; totalWins += r.wins;
  }
  return {
    player, totalGames, totalWins, byGame, last,
    hour: new Date().getUTCHours(),
    streak: await dailyStreak(c, userId),
    friends: fr.rows[0].n, missionsClaimed: mc.rows[0].n, owned: inv.rows[0].n,
  };
}

// Unlock achievements and return [{id,title,tokens,xp}] that were really inserted now.
async function unlockAchievements(c, userId, ctx) {
  const have = (await c.query('SELECT achievement_id FROM player_achievements WHERE telegram_id=$1', [userId])).rows.map((r) => r.achievement_id);
  const earned = A.evaluate(ctx, have);
  const out = [];
  for (const d of earned) {
    const ins = await c.query(
      'INSERT INTO player_achievements(telegram_id,achievement_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING achievement_id',
      [userId, d.id]);
    if (ins.rowCount) out.push({ id: d.id, title: d.title, tokens: d.tokens, xp: d.xp || 0, secret: !!d.secret });
  }
  return out;
}

async function finalizeMatch(c, { userId, session, result, now = new Date() }) {
  const game = session.game;
  const pl = (await c.query('SELECT * FROM players WHERE telegram_id=$1 FOR UPDATE', [userId])).rows[0];
  const today = dayKey(now);
  const tokensToday = Number((await c.query(
    "SELECT COALESCE(SUM(token_gain),0)::int n FROM matches WHERE telegram_id=$1 AND played_at >= ($2::date::timestamp AT TIME ZONE 'UTC')", [userId, today])).rows[0].n);

  const rw = P.computeRewards({ game, score: result.score, won: result.won, rating: pl.rating, tokensToday });
  const lvl = P.applyXp(pl.level, pl.xp, rw.xp);
  const rating = pl.rating + rw.ratingDelta;

  const match=await c.query(
    `INSERT INTO matches(telegram_id,game,score,xp_gain,token_gain,rating_change,won,stats,session_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) RETURNING id`,
    [userId, game, result.score, rw.xp, rw.tokens, rw.ratingDelta, !!result.won, JSON.stringify(result.stats || {}), session.id]);

  if(result.won)await recordLeg(c,userId,game,match.rows[0].id,now);

  if(result.won && result.stats?.mode==='endless'){
    await c.query('UPDATE referrals SET qualified_at=NOW() WHERE invitee_id=$1 AND qualified_at IS NULL',[userId]);
  }

  const challengeDay=result.stats?.challengeDay;
  const duel=result.stats?.duel;
  const previous=challengeDay||duel?null:(await c.query('SELECT best_score FROM player_games WHERE telegram_id=$1 AND game=$2',[userId,game])).rows[0];
  const dailyBest=challengeDay?(await c.query(`SELECT MAX(score) best FROM matches
    WHERE telegram_id=$1 AND game=$2 AND stats ? 'challengeDay' AND stats->>'challengeDay'=$3 AND session_id<>$4`,
    [userId,game,challengeDay,session.id])).rows[0].best:null;
  await c.query(
    `INSERT INTO player_games(telegram_id,game,plays,wins,best_score,total_score,last_played)
     VALUES($1,$2,1,$3::int,$4::int,$5::bigint,NOW())
     ON CONFLICT(telegram_id,game) DO UPDATE SET plays=player_games.plays+1, wins=player_games.wins+$3::int,
       best_score=GREATEST(player_games.best_score,$4::int), total_score=player_games.total_score+$5::bigint, last_played=NOW()`,
    [userId, game, result.won ? 1 : 0, challengeDay||duel?0:result.score, result.score]);
  const priorScore=challengeDay?dailyBest:previous?.best_score;
  const personalBest=!duel&&(priorScore==null||result.score>priorScore);

  await c.query(
    `INSERT INTO weekly_scores(week_start,telegram_id,points,games) VALUES($1,$2,$3,1)
     ON CONFLICT(week_start,telegram_id) DO UPDATE SET points=weekly_scores.points+EXCLUDED.points, games=weekly_scores.games+1`,
    [weekKey(now), userId, rw.weeklyPoints]);

  const missionsDone = await addMissionEvents(c, userId, M.eventsFromMatch(game, result), now);
  for (const m of missionsDone) await notify(c, userId, 'mission', 'Миссия выполнена', `«${m.title}» — забери награду во вкладке «Миссии»`);

  const ctx = await achievementContext(c, userId, { level: lvl.level, rating }, { game, score: result.score, won: result.won, stats: result.stats || {}, p: rw.p });
  const unlocked = await unlockAchievements(c, userId, ctx);
  let bonusTokens = 0, bonusXp = 0;
  for (const u of unlocked) { bonusTokens += u.tokens; bonusXp += u.xp; }
  const finalLvl = bonusXp ? P.applyXp(lvl.level, lvl.xp, bonusXp) : lvl;

  await c.query('UPDATE players SET xp=$2, level=$3, rating=$4, dark_tokens=dark_tokens+$5, last_seen=NOW() WHERE telegram_id=$1',
    [userId, finalLvl.xp, finalLvl.level, rating, rw.tokens + bonusTokens]);

  await S.seasonXp(c, userId, rw.xp ? rw.xp * 3 + (result.won ? 35 : 0) : 0);

  for (const u of unlocked) await notify(c, userId, 'achievement', 'Достижение разблокировано', `${u.title}: +${u.tokens} DT`);
  if (finalLvl.level > pl.level) await notify(c, userId, 'level', 'Новый уровень', `Теперь у тебя уровень ${finalLvl.level}`);
  const oldRank = P.rankFor(pl.rating), newRank = P.rankFor(rating);
  const promoted = P.rankIndex(rating) > P.rankIndex(pl.rating);
  if (promoted) await notify(c, userId, 'rank', 'Повышение ранга', `Ты достиг ранга ${newRank.name}`);

  await c.query("UPDATE game_sessions SET status='finished', finished_at=NOW(), state=jsonb_set(state,'{done}','true'::jsonb) WHERE id=$1", [session.id]);

  return {
    game, score: result.score, won: !!result.won, stats: result.stats || {}, personalBest,
    xp: rw.xp, tokens: rw.tokens, tokensCapped: rw.capped,
    level: finalLvl.level, levelUp: finalLvl.level > pl.level, xpNow: finalLvl.xp,
    rating, ratingDelta: rw.ratingDelta, rank: newRank.id, oldRank: oldRank.id, promoted,
    achievements: unlocked.map((u) => ({ id: u.id, title: u.title, tokens: u.tokens })),
    missions: missionsDone,
  };
}

module.exports = { finalizeMatch, addMissionEvents, dailyStreak, achievementContext, unlockAchievements, notify };
