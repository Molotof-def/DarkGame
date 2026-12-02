'use strict';
const { RANKS } = require('./progression');
const { metadata } = require('./rebirth');

/*
 * ctx: {
 *   player: {level, rating}, totalGames, totalWins, byGame: {game: {plays, wins, best}},
 *   last: {game, score, won, stats, p}, hour (UTC), streak, friends, missionsClaimed, owned (cosmetics count)
 * }
 * badge: glyph shown on profile once unlocked.
 */
const wins = (c, g) => (c.byGame[g] ? Number(c.byGame[g].wins) : 0);
const last = (c, g) => c.last && c.last.game === g;
const rankAtLeast = (c, id) => c.player.rating >= RANKS.find((r) => r.id === id).min;
const ALL = ['neon_runner', 'cipher_zero', 'rift_navigator', 'reactor_core', 'signal_weaver', 'pulse_echo', 'phase_lock', 'void_drift', 'chain_blast', 'orbit_strike'];

const DEFS = [
  // — legacy v0.1 ids keep working —
  { id: 'first_win', title: 'Первая победа', desc: 'Выиграй свой первый матч', tokens: 15, xp: 20, badge: '◆', test: (c) => c.totalWins >= 1 },
  { id: 'ten_games', title: 'В игре', desc: 'Заверши 10 матчей', tokens: 40, xp: 40, badge: '◇', test: (c) => c.totalGames >= 10 },
  { id: 'night_owl', title: 'Ночная сова', desc: 'Сыграй глубокой ночью (00:00–04:00 UTC)', secret: true, tokens: 25, xp: 30, badge: '☾', test: (c) => c.hour >= 0 && c.hour < 4 },
  { id: 'maze_runner', title: 'Следопыт', desc: 'Пройди RIFT NAVIGATOR', tokens: 20, xp: 30, badge: '⌘', test: (c) => last(c, 'rift_navigator') && c.last.won },
  // — volume —
  { id: 'games_50', title: 'Ветеран арены', desc: 'Заверши 50 матчей', tokens: 80, xp: 80, badge: '✦', test: (c) => c.totalGames >= 50 },
  { id: 'games_200', title: 'Легион', desc: 'Заверши 200 матчей', tokens: 200, xp: 200, badge: '✹', test: (c) => c.totalGames >= 200 },
  { id: 'wins_25', title: 'Победитель', desc: 'Одержи 25 побед', tokens: 100, xp: 100, badge: '♛', test: (c) => c.totalWins >= 25 },
  { id: 'wins_100', title: 'Неудержимый', desc: 'Одержи 100 побед', tokens: 300, xp: 250, badge: '♚', test: (c) => c.totalWins >= 100 },
  // — NEON RUNNER —
  { id: 'runner_1500', title: 'Разгон', desc: 'Набери 1500 очков в NEON RUNNER', tokens: 30, xp: 30, test: (c) => last(c, 'neon_runner') && c.last.score >= 1500 },
  { id: 'runner_dist_1000', title: 'Марафонец', desc: 'Пробеги 1000 м за один забег', tokens: 40, xp: 40, badge: '≫', test: (c) => last(c, 'neon_runner') && c.last.stats.distance >= 1000 },
  { id: 'runner_combo_5', title: 'Ритм пойман', desc: 'Комбо x5 в NEON RUNNER', tokens: 30, xp: 30, test: (c) => last(c, 'neon_runner') && c.last.stats.maxCombo >= 5 },
  { id: 'runner_combo_8', title: 'Максимальный разгон', desc: 'Комбо x8 в NEON RUNNER', tokens: 60, xp: 60, badge: '⚡', test: (c) => last(c, 'neon_runner') && c.last.stats.maxCombo >= 8 },
  { id: 'runner_coins_40', title: 'Золотая жила', desc: 'Собери 40 монет за один забег', tokens: 40, xp: 40, test: (c) => last(c, 'neon_runner') && c.last.stats.coins >= 40 },
  // — CIPHER ZERO —
  { id: 'cipher_win', title: 'Взломщик', desc: 'Взломай CIPHER ZERO', tokens: 20, xp: 30, badge: '#', test: (c) => last(c, 'cipher_zero') && c.last.won },
  { id: 'cipher_fast', title: 'Быстрые пальцы', desc: 'Взломай код не более чем за 4 попытки', tokens: 60, xp: 60, test: (c) => last(c, 'cipher_zero') && c.last.won && c.last.stats.attempts <= 4 },
  { id: 'cipher_genius', title: 'Гений шифров', desc: 'Взломай код не более чем за 2 попытки', secret: true, tokens: 150, xp: 150, badge: '✺', test: (c) => last(c, 'cipher_zero') && c.last.won && c.last.stats.attempts <= 2 },
  { id: 'cipher_edge', title: 'На грани', desc: 'Взломай код с последней попытки', secret: true, tokens: 40, xp: 50, test: (c) => last(c, 'cipher_zero') && c.last.won && c.last.stats.attempts === 8 },
  // — RIFT NAVIGATOR —
  { id: 'rift_win', title: 'Сквозь разлом', desc: 'Пройди все три лабиринта', tokens: 30, xp: 40, badge: '⬡', test: (c) => last(c, 'rift_navigator') && c.last.won },
  { id: 'rift_speed', title: 'Спринт', desc: 'Пройди RIFT NAVIGATOR быстрее 90 секунд', tokens: 60, xp: 60, test: (c) => last(c, 'rift_navigator') && c.last.won && c.last.stats.seconds < 90 },
  { id: 'rift_perfect', title: 'Идеальный маршрут', desc: 'Все лабиринты по кратчайшему пути', tokens: 80, xp: 80, test: (c) => last(c, 'rift_navigator') && c.last.won && c.last.stats.minEfficiency >= 0.98 },
  // — REACTOR CORE —
  { id: 'reactor_perfect3', title: 'Снайпер', desc: '3 идеальных попадания за матч', tokens: 30, xp: 30, test: (c) => last(c, 'reactor_core') && c.last.stats.perfect >= 3 },
  { id: 'reactor_win', title: 'Ядро стабильно', desc: 'Пройди все 12 раундов REACTOR CORE', tokens: 40, xp: 50, badge: '◉', test: (c) => last(c, 'reactor_core') && c.last.won },
  { id: 'reactor_flawless', title: 'Безупречно', desc: 'Все 12 попаданий без единого промаха', secret: true, tokens: 100, xp: 120, badge: '✧', test: (c) => last(c, 'reactor_core') && c.last.stats.flawless },
  // — SIGNAL WEAVER —
  { id: 'weaver_win', title: 'Сеть жива', desc: 'Реши SIGNAL WEAVER', tokens: 20, xp: 30, badge: '⌬', test: (c) => last(c, 'signal_weaver') && c.last.won },
  { id: 'weaver_efficient', title: 'Экономный ткач', desc: 'Реши SIGNAL WEAVER с эффективностью 90%+', tokens: 70, xp: 70, test: (c) => last(c, 'signal_weaver') && c.last.won && c.last.stats.efficiency >= 0.9 },
  { id: 'weaver_speed', title: 'Короткое замыкание', desc: 'Реши SIGNAL WEAVER быстрее 60 секунд', secret: true, tokens: 60, xp: 60, test: (c) => last(c, 'signal_weaver') && c.last.won && c.last.stats.seconds < 60 },
  // — PULSE ECHO —
  { id: 'pulse_win', title: 'В такт', desc: 'Попади не менее чем в 20 из 28 ударов PULSE ECHO', tokens: 30, xp: 40, badge: '♪', test: (c) => last(c, 'pulse_echo') && c.last.won },
  { id: 'pulse_perfect', title: 'Метроном', desc: '15 идеальных попаданий за один матч', tokens: 60, xp: 60, test: (c) => last(c, 'pulse_echo') && c.last.stats.perfect >= 15 },
  { id: 'pulse_fc', title: 'Full Combo', desc: 'Пройди PULSE ECHO без единого промаха', secret: true, tokens: 150, xp: 150, badge: '♫', test: (c) => last(c, 'pulse_echo') && c.last.stats.fullCombo },
  // — PHASE LOCK —
  { id: 'lock_win', title: 'Медвежатник', desc: 'Вскрой все три замка PHASE LOCK', tokens: 30, xp: 40, badge: '⚿', test: (c) => last(c, 'phase_lock') && c.last.won },
  { id: 'lock_quick', title: 'Чутьё', desc: 'Вскрой замок не более чем за 3 зонда', tokens: 60, xp: 60, test: (c) => last(c, 'phase_lock') && c.last.stats.minProbes !== null && c.last.stats.minProbes <= 3 },
  { id: 'lock_precise', title: 'Ювелир', desc: 'Все три замка с точностью до 2°', secret: true, tokens: 120, xp: 120, badge: '✺', test: (c) => last(c, 'phase_lock') && c.last.stats.precise >= 3 },
  // — VOID DRIFT —
  { id: 'drift_30', title: 'Дрейфующий', desc: 'Продержись 30 секунд в VOID DRIFT', tokens: 30, xp: 30, test: (c) => last(c, 'void_drift') && c.last.stats.seconds >= 30 },
  { id: 'drift_graze', title: 'По краю', desc: '20 близких пролётов за один полёт', tokens: 50, xp: 50, test: (c) => last(c, 'void_drift') && c.last.stats.graze >= 20 },
  { id: 'drift_90', title: 'Пустота не страшна', desc: 'Продержись 90 секунд в VOID DRIFT', secret: true, tokens: 120, xp: 120, badge: '☄', test: (c) => last(c, 'void_drift') && c.last.stats.seconds >= 90 },
  // — CHAIN BLAST —
  { id: 'chain_win', title: 'Цепная реакция', desc: 'Пройди CHAIN BLAST', tokens: 30, xp: 40, badge: '✸', test: (c) => last(c, 'chain_blast') && c.last.won },
  { id: 'chain_big', title: 'Взрывная волна', desc: 'Подорви 15 узлов за один уровень', tokens: 50, xp: 50, test: (c) => last(c, 'chain_blast') && c.last.stats.bestChain >= 15 },
  { id: 'chain_perfect', title: 'Идеальный расчёт', desc: 'Оптимальная цепь на всех трёх уровнях', secret: true, tokens: 150, xp: 150, badge: '⌖', test: (c) => last(c, 'chain_blast') && c.last.stats.perfectLevels >= 3 },
  // — ORBIT STRIKE —
  { id: 'orbit_win', title: 'Гравитационный манёвр', desc: 'Попади в портал минимум на трёх уровнях ORBIT STRIKE', tokens: 40, xp: 50, badge: '◍', test: (c) => last(c, 'orbit_strike') && c.last.won },
  { id: 'orbit_stars', title: 'Звёздный путь', desc: 'Собери 8 звёзд за одну игру', tokens: 50, xp: 50, test: (c) => last(c, 'orbit_strike') && c.last.stats.stars >= 8 },
  { id: 'orbit_perfect', title: 'Орбитальный снайпер', desc: 'Все четыре портала с первого выстрела', secret: true, tokens: 180, xp: 180, badge: '✵', test: (c) => last(c, 'orbit_strike') && c.last.stats.perfectLevels >= 4 },
  // — levels —
  { id: 'level_10', title: 'Уровень 10', desc: 'Достигни 10 уровня', tokens: 50, xp: 0, test: (c) => c.player.level >= 10 },
  { id: 'level_25', title: 'Уровень 25', desc: 'Достигни 25 уровня', tokens: 100, xp: 0, test: (c) => c.player.level >= 25 },
  { id: 'level_50', title: 'Уровень 50', desc: 'Достигни 50 уровня', tokens: 250, xp: 0, badge: '✪', test: (c) => c.player.level >= 50 },
  { id: 'level_100', title: 'Предел', desc: 'Достигни 100 уровня', tokens: 1000, xp: 0, badge: '☀', test: (c) => c.player.level >= 100 },
  // — ranks —
  { id: 'rank_silver', title: 'Ранг SILVER', desc: 'Достигни ранга SILVER', tokens: 40, xp: 40, test: (c) => rankAtLeast(c, 'SILVER') },
  { id: 'rank_gold', title: 'Ранг GOLD', desc: 'Достигни ранга GOLD', tokens: 80, xp: 80, test: (c) => rankAtLeast(c, 'GOLD') },
  { id: 'rank_diamond', title: 'Ранг DIAMOND', desc: 'Достигни ранга DIAMOND', tokens: 200, xp: 150, badge: '◈', test: (c) => rankAtLeast(c, 'DIAMOND') },
  { id: 'rank_grandmaster', title: 'GRANDMASTER', desc: 'Достигни ранга GRANDMASTER', tokens: 500, xp: 300, badge: '♔', test: (c) => rankAtLeast(c, 'GRANDMASTER') },
  // — meta —
  { id: 'streak_3', title: 'Три дня подряд', desc: 'Забери ежедневную награду 3 дня подряд', tokens: 30, xp: 30, test: (c) => c.streak >= 3 },
  { id: 'streak_7', title: 'Неделя без пропусков', desc: 'Забери ежедневную награду 7 дней подряд', tokens: 100, xp: 100, badge: '❖', test: (c) => c.streak >= 7 },
  { id: 'all_games', title: 'Исследователь', desc: 'Сыграй во все игры', tokens: 50, xp: 50, test: (c) => ALL.every((g) => c.byGame[g] && Number(c.byGame[g].plays) > 0) },
  { id: 'allrounder', title: 'Универсал', desc: 'Выиграй во всех играх', secret: true, tokens: 150, xp: 150, badge: '✷', test: (c) => ALL.every((g) => wins(c, g) > 0) },
  { id: 'friend_1', title: 'Не один', desc: 'Добавь первого друга', tokens: 20, xp: 20, test: (c) => c.friends >= 1 },
  { id: 'missions_10', title: 'Исполнитель', desc: 'Забери награды за 10 миссий', tokens: 60, xp: 60, test: (c) => c.missionsClaimed >= 10 },
  { id: 'collector', title: 'Коллекционер', desc: 'Получи 5 косметических предметов', tokens: 40, xp: 40, test: (c) => c.owned >= 5 },
  { id: 'perfectionist', title: 'Идеал', desc: 'Достигни максимума в любой игре', secret: true, tokens: 100, xp: 100, badge: '✶', test: (c) => c.last && c.last.p >= 1 },
];
// v0.1 achievement that can no longer be earned; kept in DB so old unlocks still display.
const LEGACY = [{ id: 'perfect_memory', title: 'Идеальная память', desc: 'Набери 100 очков в Memory Rush', secret: true, tokens: 50 }];

const milestones = [1, 3, 5, 8, 12, 16, 20, 28, 36];
for (const [game,name] of Object.entries(metadata)) {
  for (const [index,target] of milestones.entries()) {
    DEFS.push({ id:`rebirth_${game}_${target}`, title:`${name} · Мастерство ${index+1}`,
      desc:`Одержи ${target} побед в ${name}`, tokens:8+index*4, xp:30+index*15, secret:index===8,
      test:(context)=>wins(context,game)>=target });
  }
}

function evaluate(ctx, unlockedIds) {
  const have = new Set(unlockedIds);
  return DEFS.filter((d) => !have.has(d.id) && d.test(ctx));
}
module.exports = { DEFS, LEGACY, evaluate };
