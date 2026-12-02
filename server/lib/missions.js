'use strict';
const { dayKey, weekKey } = require('./dates');
const crypto = require('crypto');
const { metadata } = require('./rebirth');

// agg: 'sum' adds the event value, 'max' keeps the highest value.
const DAILY_POOL = [
  { id: 'd_play3', title: 'Разогрев', desc: 'Сыграй 3 матча', metric: 'games', agg: 'sum', target: 3, tokens: 20, xp: 30, always: true },
  { id: 'd_win1', title: 'Победитель дня', desc: 'Выиграй 1 матч', metric: 'wins', agg: 'sum', target: 1, tokens: 25, xp: 40 },
  { id: 'd_runner', title: 'На дистанции', desc: 'Пробеги 1500 м в NEON RUNNER', metric: 'runner_distance', agg: 'sum', target: 1500, tokens: 25, xp: 35 },
  { id: 'd_coins', title: 'Сборщик', desc: 'Собери 30 монет в NEON RUNNER', metric: 'runner_coins', agg: 'sum', target: 30, tokens: 25, xp: 35 },
  { id: 'd_cipher', title: 'Взлом дня', desc: 'Взломай CIPHER ZERO', metric: 'wins_cipher_zero', agg: 'sum', target: 1, tokens: 30, xp: 40 },
  { id: 'd_rift', title: 'Через разлом', desc: 'Пройди RIFT NAVIGATOR', metric: 'wins_rift_navigator', agg: 'sum', target: 1, tokens: 30, xp: 40 },
  { id: 'd_reactor', title: 'Точность', desc: 'Сделай 5 идеальных попаданий в REACTOR CORE', metric: 'perfect_hits', agg: 'sum', target: 5, tokens: 30, xp: 40 },
  { id: 'd_pulse', title: 'Ритм дня', desc: 'Пройди PULSE ECHO', metric: 'wins_pulse_echo', agg: 'sum', target: 1, tokens: 30, xp: 40 },
  { id: 'd_lock', title: 'Тихий взлом', desc: 'Вскрой PHASE LOCK', metric: 'wins_phase_lock', agg: 'sum', target: 1, tokens: 30, xp: 40 },
  { id: 'd_drift', title: 'В пустоте', desc: 'Сыграй 2 раза в VOID DRIFT', metric: 'plays_void_drift', agg: 'sum', target: 2, tokens: 25, xp: 35 },
  { id: 'd_chain', title: 'Детонатор', desc: 'Пройди CHAIN BLAST', metric: 'wins_chain_blast', agg: 'sum', target: 1, tokens: 30, xp: 40 },
  { id: 'd_orbit', title: 'Гравитация', desc: 'Пройди ORBIT STRIKE', metric: 'wins_orbit_strike', agg: 'sum', target: 1, tokens: 35, xp: 45 },
  { id: 'd_weaver', title: 'Энергия вернулась', desc: 'Реши SIGNAL WEAVER', metric: 'wins_signal_weaver', agg: 'sum', target: 1, tokens: 30, xp: 40 },
];
const WEEKLY = [
  { id: 'w_play20', title: 'Марафон', desc: 'Сыграй 20 матчей', metric: 'games', agg: 'sum', target: 20, tokens: 120, xp: 150 },
  { id: 'w_win10', title: 'Серия побед', desc: 'Выиграй 10 матчей', metric: 'wins', agg: 'sum', target: 10, tokens: 150, xp: 200 },
  { id: 'w_score', title: 'Охотник за очками', desc: 'Набери 15 000 очков суммарно', metric: 'score_sum', agg: 'sum', target: 15000, tokens: 100, xp: 120 },
  { id: 'w_combo', title: 'Комбо-мастер', desc: 'Достигни комбо x8 в NEON RUNNER', metric: 'runner_combo', agg: 'max', target: 8, tokens: 80, xp: 100 },
  { id: 'w_daily5', title: 'Постоянство', desc: 'Забери ежедневную награду 5 раз', metric: 'daily_claims', agg: 'sum', target: 5, tokens: 100, xp: 100 },
];

function hashInt(s) { return crypto.createHash('sha256').update(s).digest().readUInt32LE(0); }

function dailyFor(key = dayKey()) {
  const always = DAILY_POOL.filter((m) => m.always);
  const rest = DAILY_POOL.filter((m) => !m.always && !['d_runner','d_coins','d_drift'].includes(m.id));
  for (const [game,name] of Object.entries(metadata)) rest.push({
    id:`d_rebirth_${game}`,title:name,desc:`Заверши матч в ${name}`,metric:`plays_${game}`,agg:'sum',target:1,tokens:22,xp:36,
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
  if (game === 'neon_runner') {
    ev.runner_distance = s.distance || 0;
    ev.runner_coins = s.coins || 0;
    ev.runner_combo = s.maxCombo || 0;
  }
  if (game === 'reactor_core') ev.perfect_hits = s.perfect || 0;
  return ev;
}
module.exports = { DAILY_POOL, WEEKLY, dailyFor, weeklyFor, activeMissions, findActive, available, eventsFromMatch };
