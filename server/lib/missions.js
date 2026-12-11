'use strict';
const { dayKey, weekKey } = require('./dates');
const crypto = require('crypto');
const { metadata,spotlight } = require('./rebirth');

// agg: 'sum' adds the event value, 'max' keeps the highest value.
const DAILY_POOL = [
  { id: 'd_play3', title: 'Разогрев', desc: 'Сыграй 3 матча', metric: 'games', agg: 'sum', target: 3, tokens: 20, xp: 30, always: true },
  { id: 'd_win1', title: 'Победитель дня', desc: 'Выиграй 1 матч', metric: 'wins', agg: 'sum', target: 1, tokens: 25, xp: 40 },
];
const WEEKLY = [
  { id: 'w_dead_silent', title: 'Без следа', desc: 'Пройди 3 сектора DEAD FREQUENCY без контакта со сторожами за один забег',
    metric: 'dead_silent', agg: 'max', target: 3, tokens: 130, xp: 160 },
  { id: 'w_play20', title: 'Марафон', desc: 'Сыграй 20 матчей', metric: 'games', agg: 'sum', target: 20, tokens: 120, xp: 150 },
  { id: 'w_win10', title: 'Серия побед', desc: 'Выиграй 10 матчей', metric: 'wins', agg: 'sum', target: 10, tokens: 150, xp: 200 },
  { id: 'w_score', title: 'Охотник за очками', desc: 'Набери 15 000 очков суммарно', metric: 'score_sum', agg: 'sum', target: 15000, tokens: 100, xp: 120 },
  { id: 'w_combo', title: 'Комбо-мастер', desc: 'Достигни комбо x8 в NEON RUNNER', metric: 'runner_combo', agg: 'max', target: 8, tokens: 80, xp: 100 },
  { id: 'w_daily5', title: 'Постоянство', desc: 'Забери ежедневную награду 5 раз', metric: 'daily_claims', agg: 'sum', target: 5, tokens: 100, xp: 100 },
];

function hashInt(s) { return crypto.createHash('sha256').update(s).digest().readUInt32LE(0); }

function dailyFor(key = dayKey()) {
  const always = DAILY_POOL.filter((m) => m.always);
  const rest = DAILY_POOL.filter((m) => !m.always);
  for (const game of spotlight) rest.push({
    id:`d_rebirth_${game}`,title:metadata[game],desc:`Заверши матч в ${metadata[game]}`,metric:`plays_${game}`,agg:'sum',target:1,tokens:22,xp:36,
  });
  const start = hashInt('daily:' + key) % rest.length;
  const picked = [rest[start], rest[(start + 3) % rest.length]];
  return always.concat(picked).map((m) => ({ ...m, type: 'daily', period: key }));
}
function weeklyFor(key = weekKey()) {
  return WEEKLY.filter((m)=>m.id!=='w_combo').map((m) => ({ ...m, type: 'weekly', period: key }));
}
function activeMissions(now = new Date()) {
  return dailyFor(dayKey(now)).concat(weeklyFor(weekKey(now)));
}
function findActive(id, now = new Date()) {
  return activeMissions(now).find((m) => m.id === id) || null;
}

async function scheduled(db, now) {
  const result = await db.query(`SELECT * FROM scheduled_missions WHERE enabled AND starts_at<=$1 AND ends_at>$1 ORDER BY starts_at,id LIMIT 30`, [now]);
  return result.rows.map((row)=>({
    id:'scheduled_'+row.id,title:row.title,desc:row.description,type:row.type,metric:row.metric,
    agg:'sum',target:row.target,tokens:row.tokens,xp:row.xp,period:row.type==='daily'?dayKey(now):weekKey(now),
  }));
}
async function available(db, now = new Date()) {
  return [...activeMissions(now), ...await scheduled(db,now)];
}

// Convert a finished match into mission events.
function eventsFromMatch(game, result) {
  const s = result.stats || {};
  const ev = { games: 1, score_sum: Math.max(0, result.score | 0) };
  if (result.won) { ev.wins = 1; ev['wins_' + game] = 1; }
  ev['plays_' + game] = 1;
  if(game==='dead_frequency_run')ev.dead_silent=s.silent||0;
  if (game === 'neon_runner') {
    ev.runner_distance = s.distance || 0;
    ev.runner_coins = s.coins || 0;
    ev.runner_combo = s.maxCombo || 0;
  }
  if (game === 'reactor_core') ev.perfect_hits = s.perfect || 0;
  return ev;
}
module.exports = { DAILY_POOL, WEEKLY, dailyFor, weeklyFor, activeMissions, findActive, available, eventsFromMatch };
