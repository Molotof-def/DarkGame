'use strict';
// Старые значения уровня и текущего EXP используются без пересчёта при миграции.
const MAX_LEVEL = 200;
const xpForLevel = (l) => l <= 100 ? 100 + Math.floor(l * .95) : 180 + l;

const RANKS = [
  { id: 'IRON', name: 'Железо', min: 0 },
  { id: 'SILVER', name: 'Серебро', min: 120 },
  { id: 'GOLD', name: 'Золото', min: 350 },
  { id: 'PLATINUM', name: 'Платина', min: 700 },
  { id: 'DIAMOND', name: 'Алмаз', min: 1200 },
  { id: 'MASTER', name: 'Мастер', min: 1800 },
  { id: 'GRANDMASTER', name: 'Грандмастер', min: 2500 },
  ...['Орбита','Пульсар','Сингулярность','Горизонт','Титан','Атлас','Нова','Квазар','Зенит','Затмение','Полярис','Энигма','Рождение'].map(
    (name, i) => ({ id: 'REBIRTH_' + (i + 1), name, min: 2900 + i * 375 }),
  ),
];

function rankFor(rating) {
  let r = RANKS[0];
  for (const x of RANKS) if (rating >= x.min) r = x;
  return r;
}
function rankIndex(rating) {
  return RANKS.findIndex((r) => r.id === rankFor(rating).id);
}
function nextRank(rating) {
  return RANKS[rankIndex(rating) + 1] || null;
}

// Apply EXP gain, returning the new {level, xp, levelsGained}.
function applyXp(level, xp, gain) {
  let l = level;
  let x = xp + Math.max(0, gain);
  while (l < MAX_LEVEL && x >= xpForLevel(l)) {
    x -= xpForLevel(l);
    l++;
  }
  if (l >= MAX_LEVEL) x = Math.min(x, xpForLevel(MAX_LEVEL) - 1);
  return { level: l, xp: x, levelsGained: l - level };
}

// Per-game score that counts as a "perfect" performance (p = 1).
const TARGETS = {
  neon_runner: 3000,
  cipher_zero: 1300,
  rift_navigator: 1700,
  reactor_core: 1800,
  signal_weaver: 1500,
  pulse_echo: 2800,
  phase_lock: 2200,
  void_drift: 2500,
  chain_blast: 1800,
  orbit_strike: 2800,
  void_survivor: 1400, gravity_lab: 1050, time_loop: 1100, orbital_colony: 1200,
  neon_drift: 1600, quantum_shift: 1080, abyss_explorer: 1350, circuit_architect: 1250,
  echo_arena: 2700, terra_forge: 1400, glitch_dungeon: 1450, mirror_world: 950,
};
const DAILY_TOKEN_CAP = 400; // max DarkToken a player can earn from matches per UTC day

function computeRewards({ game, score, won, rating, tokensToday }) {
  const target = TARGETS[game] || 1000;
  const p = Math.max(0, Math.min(1.2, score / target));
  const pc = Math.min(1, p);
  const qualifying = won || pc >= 0.16;
  const xp = qualifying ? Math.round(10 + 40 * pc + (won ? 8 : 0)) : 0;
  const baseTokens = qualifying ? Math.round(2 + 14 * pc + (won ? 3 : 0)) : 0;
  const room = Math.max(0, DAILY_TOKEN_CAP - (tokensToday || 0));
  const tokens = Math.min(baseTokens, room);
  const expected = 0.35 + (Math.min(rating, 3000) / 3000) * 0.35;
  let delta = Math.round(28 * (p - expected));
  if (!won && delta > 0) delta = Math.floor(delta / 2);
  delta = Math.max(-20, Math.min(30, delta));
  if (rating + delta < 0) delta = -rating;
  const weeklyPoints = Math.round(p * 100);
  return { p, xp, tokens, baseTokens, capped: tokens < baseTokens, ratingDelta: delta, weeklyPoints };
}

module.exports = {
  MAX_LEVEL, xpForLevel, RANKS, rankFor, rankIndex, nextRank, applyXp,
  TARGETS, DAILY_TOKEN_CAP, computeRewards,
};
