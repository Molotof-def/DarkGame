// DARKGAMES i18n — Russian (default) + English

export type Lang = 'ru' | 'en';

export interface Titles {
  [key: string]: { ru: string; en: string };
}

const dict = {
  // App / general
  appName: { ru: 'DARKGAMES', en: 'DARKGAMES' },
  loading: { ru: 'Загрузка', en: 'Initializing' },
  version: { ru: 'v0.2 · НЕОНОВОЕ ЗАТМЕНИЕ', en: 'v0.2 · NEON ECLIPSE' },

  // Nav
  nav_home: { ru: 'Главная', en: 'Home' },
  nav_games: { ru: 'Игры', en: 'Games' },
  nav_leaderboard: { ru: 'Рейтинг', en: 'Ranks' },
  nav_achievements: { ru: 'Награды', en: 'Awards' },
  nav_profile: { ru: 'Профиль', en: 'Profile' },
  nav_settings: { ru: 'Настройки', en: 'Settings' },

  // Dashboard
  featured: { ru: 'Рекомендуем', en: 'Featured' },
  viewAll: { ru: 'Все', en: 'View all' },
  popular: { ru: 'Популярные', en: 'Popular' },
  allGames: { ru: 'Все игры', en: 'All games' },
  dailyMissions: { ru: 'Ежедневные задания', en: 'Daily Missions' },
  recentAwards: { ru: 'Недавние награды', en: 'Recent Awards' },
  topOperators: { ru: 'Топ операторов', en: 'Top Operators' },
  fullBoard: { ru: 'Весь рейтинг', en: 'Full board' },
  recentMatches: { ru: 'Недавние матчи', en: 'Recent Matches' },
  seasonEvent: { ru: 'Сезонное событие', en: 'Season Event' },
  ends: { ru: 'Завершается', en: 'Ends' },
  playNow: { ru: 'Играть', en: 'Play Now' },
  shareApp: { ru: 'Поделиться', en: 'Share DARKGAMES' },
  noMissions: { ru: 'Нет заданий.', en: 'No daily missions loaded.' },
  noAwardsYet: { ru: 'Наград пока нет — сыграйте!', en: 'No achievements yet — play a game!' },

  // Player stats
  darkTokens: { ru: 'Токены', en: 'DarkTokens' },
  rating: { ru: 'Рейтинг', en: 'Rating' },
  expToNext: { ru: 'Опыт до уровня', en: 'EXP to Level' },
  level: { ru: 'Уровень', en: 'Level' },
  totalExp: { ru: 'Всего опыта', en: 'Total EXP' },
  games: { ru: 'Игр', en: 'Games' },
  wins: { ru: 'Побед', en: 'Wins' },
  rank: { ru: 'Ранг', en: 'Rank' },
  wins_short: { ru: 'Побед', en: 'Wins' },
  losses: { ru: 'Поражений', en: 'Losses' },

  // Missions
  claim: { ru: 'Забрать', en: 'Claim' },
  claimed: { ru: 'Забрано', en: 'Claimed' },

  // Games hub
  gameLibrary: { ru: 'Библиотека игр', en: 'Game Library' },
  pickBattle: { ru: 'Пять оригинальных игр. Выбери свою.', en: 'Five original experiences. Pick your battle.' },
  lifetimeStats: { ru: 'Статистика', en: 'Lifetime Stats' },

  // Leaderboard
  leaderboard: { ru: 'Рейтинг', en: 'Leaderboard' },
  climbRanks: { ru: 'Поднимайся в рейтинге. Завоёвывай славу.', en: 'Climb the ranks. Earn glory.' },
  globalTop: { ru: 'Мировой', en: 'Global Top' },
  weeklyTop: { ru: 'Недельный', en: 'Weekly Top' },
  friendsTop: { ru: 'Друзья', en: 'Friends Top' },
  yourPosition: { ru: 'Ваша позиция', en: 'Your position' },
  loadingRanks: { ru: 'Загрузка рейтинга...', en: 'Loading ranks...' },
  noEntries: { ru: 'Пока нет записей.', en: 'No entries yet.' },
  points: { ru: 'очки', en: 'points' },

  // Achievements
  achievements: { ru: 'Достижения', en: 'Achievements' },
  unlocked: { ru: 'открыто', en: 'unlocked' },
  catAll: { ru: 'Все', en: 'all' },
  catGameplay: { ru: 'Игровой процесс', en: 'gameplay' },
  catProgression: { ru: 'Прогресс', en: 'progression' },
  catHighscore: { ru: 'Рекорды', en: 'highscore' },
  catActivity: { ru: 'Активность', en: 'activity' },
  catStreak: { ru: 'Серии', en: 'streak' },
  catSecret: { ru: 'Секрет', en: 'secret' },
  hiddenSecret: { ru: 'Скрыто — откройте, чтобы узнать.', en: 'Hidden — discover it to reveal.' },

  // Profile
  profile: { ru: 'Профиль', en: 'Profile' },
  competitiveRank: { ru: 'Соревновательный ранг', en: 'Competitive Rank' },
  personalBests: { ru: 'Личные рекорды', en: 'Personal Bests' },
  customization: { ru: 'Кастомизация', en: 'Customization' },
  edit: { ru: 'Изменить', en: 'Edit' },
  close: { ru: 'Закрыть', en: 'Close' },
  username: { ru: 'Имя', en: 'Username' },
  title: { ru: 'Титул', en: 'Title' },
  profileBackground: { ru: 'Фон профиля', en: 'Profile Background' },
  avatarFrames: { ru: 'Рамки аватара', en: 'Avatar Frames' },
  equipped: { ru: 'Активна', en: 'Equipped' },
  equip: { ru: 'Выбрать', en: 'Equip' },
  free: { ru: 'Бесплатно', en: 'Free' },
  save: { ru: 'Сохранить', en: 'Save' },
  notifications: { ru: 'Уведомления', en: 'Notifications' },
  clearAll: { ru: 'Очистить', en: 'Clear all' },
  noNotifications: { ru: 'Нет уведомлений.', en: 'No notifications.' },
  matchHistory: { ru: 'История матчей', en: 'Match History' },
  noMatches: { ru: 'Матчей пока нет.', en: 'No matches yet.' },
  playerStats: { ru: 'Статистика игрока', en: 'Player Statistics' },
  totalPlaytime: { ru: 'Время в игре', en: 'Total Playtime' },
  favoriteGame: { ru: 'Любимая игра', en: 'Favorite Game' },
  bestScore: { ru: 'Лучший счёт', en: 'Best Score' },
  dailyActivity: { ru: 'Активность за день', en: 'Daily Activity' },
  personalRecords: { ru: 'Личные рекорды', en: 'Personal Records' },

  // Titles
  title_rookie: { ru: 'Новичок', en: 'Rookie' },
  title_neon_wanderer: { ru: 'Неоновый странник', en: 'Neon Wanderer' },
  title_tactician: { ru: 'Тактик', en: 'Tactician' },
  title_veteran: { ru: 'Ветеран', en: 'Veteran' },
  title_arena_master: { ru: 'Повелитель арены', en: 'Arena Master' },
  title_legend: { ru: 'Легенда DARKGAMES', en: 'DARKGAMES Legend' },

  // Daily rewards
  dailyRewards: { ru: 'Ежедневные награды', en: 'Daily Rewards' },
  day: { ru: 'День', en: 'Day' },
  claimReward: { ru: 'Забрать награду', en: 'Claim Reward' },
  comeBackTomorrow: { ru: 'Вернитесь завтра', en: 'Come back tomorrow' },
  streak: { ru: 'Серия', en: 'Streak' },
  special: { ru: 'Особая', en: 'Special' },

  // Game mastery
  gameMastery: { ru: 'Мастерство игры', en: 'Game Mastery' },
  masteryLevel: { ru: 'Уровень мастерства', en: 'Mastery Level' },
  masteryXP: { ru: 'Опыт мастерства', en: 'Mastery XP' },
  masteryRewards: { ru: 'Награды мастерства', en: 'Mastery Rewards' },

  // Game of the day
  gameOfTheDay: { ru: 'Игра дня', en: 'Game of the Day' },
  playForBonus: { ru: 'Сыграйте для бонуса', en: 'Play for a bonus' },
  bonusReward: { ru: 'Бонусная награда', en: 'Bonus Reward' },

  // Friends
  friends: { ru: 'Друзья', en: 'Friends' },
  friendsActivity: { ru: 'Активность друзей', en: 'Friends Activity' },
  online: { ru: 'В сети', en: 'Online' },
  offline: { ru: 'Не в сети', en: 'Offline' },
  recentActivity: { ru: 'Недавняя активность', en: 'Recent Activity' },
  noFriends: { ru: 'Друзей пока нет.', en: 'No friends yet.' },

  // Settings
  settings: { ru: 'Настройки', en: 'Settings' },
  language: { ru: 'Язык', en: 'Language' },
  russian: { ru: 'Русский', en: 'Russian' },
  english: { ru: 'English', en: 'English' },
  sound: { ru: 'Звук', en: 'Sound' },
  soundOn: { ru: 'Включён', en: 'On' },
  soundOff: { ru: 'Выключен', en: 'Off' },
  music: { ru: 'Музыка', en: 'Music' },
  animations: { ru: 'Анимации', en: 'Animations' },
  reducedMotion: { ru: 'Уменьшенное движение', en: 'Reduced Motion' },
  notifSettings: { ru: 'Уведомления', en: 'Notifications' },
  accountInfo: { ru: 'Информация об аккаунте', en: 'Account Information' },
  account: { ru: 'Аккаунт', en: 'Account' },
  memberId: { ru: 'ID игрока', en: 'Member ID' },
  memberSince: { ru: 'С нами с', en: 'Member since' },
  lastSeen: { ru: 'Последний визит', en: 'Last seen' },

  // Telegram notice
  outsideTelegram: { ru: 'Запуск вне Telegram', en: 'Running outside Telegram' },
  outsideTelegramBody: { ru: 'DARKGAMES создан для Telegram Mini Apps. Откройте его внутри Telegram для полного опыта (автологин, аватар, тактильная отдача). Прогресс сохраняется в любом случае.', en: 'DARKGAMES is built for Telegram Mini Apps. Open it inside Telegram for the full experience (auto-login, avatar, haptics). Your progress is saved either way.' },

  // Game result
  victory: { ru: 'Победа', en: 'Victory' },
  runComplete: { ru: 'Завершено', en: 'Run Complete' },
  levelUp: { ru: 'Новый уровень!', en: 'Level Up!' },
  score: { ru: 'Счёт', en: 'Score' },
  best: { ru: 'Рекорд', en: 'Best' },
  playAgain: { ru: 'Играть снова', en: 'Play Again' },
  exit: { ru: 'Выйти', en: 'Exit' },
  back: { ru: 'Назад', en: 'Back' },
  start: { ru: 'Начать', en: 'Start' },
  howToPlay: { ru: 'Как играть', en: 'How to Play' },
  pause: { ru: 'Пауза', en: 'Paused' },
  resume: { ru: 'Продолжить', en: 'Resume' },
  quit: { ru: 'Выйти', en: 'Quit' },
  live: { ru: 'Идёт', en: 'Live' },
  watch: { ru: 'Смотрите...', en: 'Watch...' },
  yourTurn: { ru: 'Ваш ход — повторите последовательность', en: 'Your turn — repeat the sequence' },
  noBonus: { ru: 'без бонуса', en: 'no bonus' },
  detected: { ru: 'ОБНАРУЖЕН', en: 'DETECTED' },
  gotIt: { ru: 'Взято', en: 'Got it' },
  round: { ru: 'Раунд', en: 'Round' },
  combo: { ru: 'Серия', en: 'Combo' },
  moves: { ru: 'Ходы', en: 'Moves' },
  ammo: { ru: 'Боеприпасы', en: 'Ammo' },

  // Time
  justNow: { ru: 'только что', en: 'just now' },
  minAgo: { ru: 'мин назад', en: 'm ago' },
  hAgo: { ru: 'ч назад', en: 'h ago' },
  dAgo: { ru: 'д назад', en: 'd ago' },

  // Empty states
  nothingHere: { ru: 'Здесь пока пусто', en: 'Nothing here yet' },

  // Ranks
  rank_iron: { ru: 'Железо', en: 'Iron' },
  rank_silver: { ru: 'Серебро', en: 'Silver' },
  rank_gold: { ru: 'Золото', en: 'Gold' },
  rank_platinum: { ru: 'Платина', en: 'Platinum' },
  rank_diamond: { ru: 'Алмаз', en: 'Diamond' },
  rank_master: { ru: 'Мастер', en: 'Master' },
  rank_grandmaster: { ru: 'Грандмастер', en: 'Grandmaster' },

  // Rarities
  rarity_common: { ru: 'Обычный', en: 'Common' },
  rarity_rare: { ru: 'Редкий', en: 'Rare' },
  rarity_epic: { ru: 'Эпический', en: 'Epic' },
  rarity_legendary: { ru: 'Легендарный', en: 'Legendary' },
  rarity_secret: { ru: 'Секретный', en: 'Secret' },
  achievementUnlocked: { ru: 'Достижение открыто', en: 'Achievement Unlocked' },

  // Difficulty
  difficulty_easy: { ru: 'Лёгкая', en: 'Easy' },
  difficulty_medium: { ru: 'Средняя', en: 'Medium' },
  difficulty_hard: { ru: 'Сложная', en: 'Hard' },

  // Result
  resultWin: { ru: 'победа', en: 'win' },
  resultCompleted: { ru: 'завершено', en: 'completed' },
} as const;

export type DictKey = keyof typeof dict;

export function translate(key: DictKey, lang: Lang): string {
  const entry = dict[key];
  if (!entry) return key;
  return entry[lang];
}

export function tGame(key: 'title' | 'tagline' | 'genre' | 'description' | 'difficulty', gameId: string, lang: Lang): string {
  const g = GAME_STRINGS[gameId];
  if (!g) return gameId;
  const val = g[key];
  if (!val) return '';
  return val[lang];
}

export const GAME_STRINGS: Record<string, {
  title: { ru: string; en: string };
  tagline: { ru: string; en: string };
  genre: { ru: string; en: string };
  description: { ru: string; en: string };
  difficulty: { ru: string; en: string };
}> = {
  void_survivor: {
    title: { ru: 'Выживший в Пустоте', en: 'Void Survivor' },
    tagline: { ru: 'Выживи в бесконечном рое', en: 'Survive the endless swarm' },
    genre: { ru: 'Арена-выживание', en: 'Arena Survival' },
    description: { ru: 'Управляйте дроном в бесконечной пустоте. Авто-оружие бьёт по ближайшим врагам — ваша задача просто выжить. Собирайте сферы опыта, выбирайте улучшения и переживите боссов.', en: 'Pilot a lone drone through an endless void. Auto-firing weapons blast nearby threats — your only job is to survive. Collect XP orbs, pick upgrades, and outlast the bosses.' },
    difficulty: { ru: 'Средняя', en: 'Medium' },
  },
  echo_arena: {
    title: { ru: 'Эхо Арена', en: 'Echo Arena' },
    tagline: { ru: 'Лови ритм, держи такт', en: 'Match the pulse, hold the rhythm' },
    genre: { ru: 'Ритм / Память', en: 'Rhythm / Memory' },
    description: { ru: 'Неоновые символы загораются в последовательности. Запомните и повторите их в идеальном темпе. Собирайте комбо для множителя. Сколько продержитесь?', en: 'Neon symbols light up in sequence. Memorize and repeat them back in perfect time. Build combos for huge multipliers. How long can you keep the rhythm alive?' },
    difficulty: { ru: 'Лёгкая', en: 'Easy' },
  },
  quantum_shift: {
    title: { ru: 'Квантовый Сдвиг', en: 'Quantum Shift' },
    tagline: { ru: 'Два мира, один разум', en: 'Two worlds, one mind' },
    genre: { ru: 'Пространственная головоломка', en: 'Spatial Puzzle' },
    description: { ru: 'Перемещайтесь по сетке, существующей в двух измерениях. Переключайтесь между ними, чтобы проходить сквозь стены и достигать выхода. Каждый ход на счету.', en: 'Navigate a grid that exists in two dimensions at once. Flip between them to pass through walls, ride platforms, and reach the exit. Every move counts.' },
    difficulty: { ru: 'Сложная', en: 'Hard' },
  },
  shadow_heist: {
    title: { ru: 'Теневой Ограбление', en: 'Shadow Heist' },
    tagline: { ru: 'Проникни. Забери. Исчезни.', en: 'Infiltrate. Extract. Vanish.' },
    genre: { ru: 'Тактический стелс', en: 'Tactical Stealth' },
    description: { ru: 'Сетка коридоров, патрули охраны и камеры наблюдения. Планируйте каждый шаг, используйте очки действий, заберите цель и ускользните незамеченным.', en: 'A grid of corridors, patrolling guards, and watchful cameras. Plan every step, use your action points wisely, grab the objective, and slip out unseen.' },
    difficulty: { ru: 'Сложная', en: 'Hard' },
  },
  tower_breaker: {
    title: { ru: 'Разрушитель Башен', en: 'Tower Breaker' },
    tagline: { ru: 'Сровняй всё с землёй', en: 'Bring it all crashing down' },
    genre: { ru: 'Физика / Аркада', en: 'Physics Arcade' },
    description: { ru: 'Цельтесь и запускайте снаряды в башни из разных материалов. Обрушите конструкцию с ограниченным боезапасом. Цепные разрушения дают комбо-бонусы.', en: 'Aim and launch projectiles at stacked towers of mixed materials. Topple the structure to the ground with limited ammo. Chain destruction for combo bonuses.' },
    difficulty: { ru: 'Средняя', en: 'Medium' },
  },
};

export const ACHIEVEMENT_STRINGS: Record<string, { title: { ru: string; en: string }; description: { ru: string; en: string } }> = {
  first_blood: { title: { ru: 'Первая кровь', en: 'First Blood' }, description: { ru: 'Завершите первую игру', en: 'Complete your first game' } },
  survivor_1: { title: { ru: 'Посвящённый Пустоты', en: 'Void Initiate' }, description: { ru: 'Выживите 60 секунд в «Выживший в Пустоте»', en: 'Survive 60 seconds in Void Survivor' } },
  survivor_5: { title: { ru: 'Адепт Пустоты', en: 'Void Adept' }, description: { ru: 'Выживите 300 секунд в «Выживший в Пустоте»', en: 'Survive 300 seconds in Void Survivor' } },
  survivor_boss: { title: { ru: 'Убийца боссов', en: 'Boss Slayer' }, description: { ru: 'Победите босса в «Выживший в Пустоте»', en: 'Defeat a boss in Void Survivor' } },
  echo_combo_10: { title: { ru: 'Цепь пульса', en: 'Pulse Chain' }, description: { ru: 'Серия 10x в «Эхо Арена»', en: 'Hit a 10x combo in Echo Arena' } },
  echo_combo_25: { title: { ru: 'Мастер резонанса', en: 'Resonance Master' }, description: { ru: 'Серия 25x в «Эхо Арена»', en: 'Hit a 25x combo in Echo Arena' } },
  echo_perfect: { title: { ru: 'Безупречный пульс', en: 'Flawless Pulse' }, description: { ru: 'Идеальная последовательность в «Эхо Арена»', en: 'Complete a perfect sequence in Echo Arena' } },
  shadow_ghost: { title: { ru: 'Призрак', en: 'Ghost' }, description: { ru: 'Пройдите «Теневой Ограбление» незамеченным', en: 'Complete a Shadow Heist mission undetected' } },
  shadow_master: { title: { ru: 'Инфильтратор', en: 'Infiltrator' }, description: { ru: 'Пройдите 5 миссий «Теневой Ограбление»', en: 'Complete 5 Shadow Heist missions' } },
  tower_destroyer: { title: { ru: 'Демолишн', en: 'Demolitionist' }, description: { ru: 'Разрушьте башню одним выстрелом', en: 'Destroy a tower in one shot in Tower Breaker' } },
  tower_combo: { title: { ru: 'Каскад', en: 'Cascade' }, description: { ru: 'Серия 3x в «Разрушитель Башен»', en: 'Achieve a 3x combo in Tower Breaker' } },
  quantum_solver: { title: { ru: 'Мерный мыслитель', en: 'Dimensional Thinker' }, description: { ru: 'Решите уровень «Квантовый Сдвиг»', en: 'Solve a Quantum Shift level' } },
  quantum_perfect: { title: { ru: 'Элегантный разум', en: 'Elegant Mind' }, description: { ru: 'Решите уровень «Квантовый Сдвиг» ниже пар', en: 'Solve a Quantum Shift level under par' } },
  level_10: { title: { ru: 'Восходящий оператор', en: 'Rising Operator' }, description: { ru: 'Достигните 10 уровня', en: 'Reach level 10' } },
  level_25: { title: { ru: 'Ветеран', en: 'Veteran' }, description: { ru: 'Достигните 25 уровня', en: 'Reach level 25' } },
  level_50: { title: { ru: 'Элита', en: 'Elite' }, description: { ru: 'Достигните 50 уровня', en: 'Reach level 50' } },
  level_100: { title: { ru: 'Апекс', en: 'Apex' }, description: { ru: 'Достигните 100 уровня', en: 'Reach level 100' } },
  rich_100: { title: { ru: 'Мелочь', en: 'Pocket Change' }, description: { ru: 'Накопите 100 токенов', en: 'Hold 100 DarkTokens' } },
  rich_1000: { title: { ru: 'Состоятельный', en: 'Wealthy' }, description: { ru: 'Накопите 1000 токенов', en: 'Hold 1000 DarkTokens' } },
  rich_10000: { title: { ru: 'Магнат', en: 'Tycoon' }, description: { ru: 'Накопите 10000 токенов', en: 'Hold 10000 DarkTokens' } },
  play_10: { title: { ru: 'Увлечённый', en: 'Dedicated' }, description: { ru: 'Сыграйте 10 игр', en: 'Play 10 games' } },
  play_50: { title: { ru: 'Завсегдатай', en: 'Regular' }, description: { ru: 'Сыграйте 50 игр', en: 'Play 50 games' } },
  play_100: { title: { ru: 'Зависимый', en: 'Addicted' }, description: { ru: 'Сыграйте 100 игр', en: 'Play 100 games' } },
  win_10: { title: { ru: 'Победитель', en: 'Winner' }, description: { ru: 'Победите в 10 играх', en: 'Win 10 games' } },
  win_50: { title: { ru: 'Чемпион', en: 'Champion' }, description: { ru: 'Победите в 50 играх', en: 'Win 50 games' } },
  streak_3: { title: { ru: 'В огне', en: 'On Fire' }, description: { ru: 'Серия из 3 побед', en: '3-game win streak' } },
  streak_5: { title: { ru: 'Неудержимый', en: 'Unstoppable' }, description: { ru: 'Серия из 5 побед', en: '5-game win streak' } },
  daily_3: { title: { ru: 'Стабильный', en: 'Consistent' }, description: { ru: 'Выполните 3 ежедневных задания', en: 'Complete 3 daily missions' } },
  daily_10: { title: { ru: 'Неутомимый', en: 'Relentless' }, description: { ru: 'Выполните 10 ежедневных заданий', en: 'Complete 10 daily missions' } },
  all_games: { title: { ru: 'Универсал', en: 'Versatile' }, description: { ru: 'Сыграйте во все 5 игр', en: 'Play all 5 games' } },
  night_owl: { title: { ru: 'Ночная сова', en: 'Night Owl' }, description: { ru: 'Сыграйте после полуночи', en: 'Play a game after midnight' } },
  early_bird: { title: { ru: 'Жаворонок', en: 'Early Bird' }, description: { ru: 'Сыграйте до 7 утра', en: 'Play a game before 7am' } },
  no_damage: { title: { ru: 'Неприкасаемый', en: 'Untouchable' }, description: { ru: 'Победите без урона', en: 'Win a game without taking damage' } },
  speedrun: { title: { ru: 'Молния', en: 'Lightning' }, description: { ru: 'Завершите игру быстрее 30 секунд', en: 'Finish a game in under 30 seconds' } },
  whisper: { title: { ru: 'Шёпот', en: 'The Whisper' }, description: { ru: 'Неизвестно', en: 'Unknown' } },
};

export const TASK_STRINGS: Record<string, { title: { ru: string; en: string }; description: { ru: string; en: string } }> = {
  d_play1: { title: { ru: 'Ежедневная норма', en: 'Daily Grind' }, description: { ru: 'Сыграйте 1 игру', en: 'Play 1 game' } },
  d_play3: { title: { ru: 'Тройная угроза', en: 'Triple Threat' }, description: { ru: 'Сыграйте 3 игры', en: 'Play 3 games' } },
  d_score500: { title: { ru: 'Охотник за очками', en: 'Score Hunter' }, description: { ru: 'Наберите 500 очков', en: 'Reach 500 total score' } },
  d_win1: { title: { ru: 'Победа дня', en: 'Daily Victory' }, description: { ru: 'Победите в 1 игре', en: 'Win 1 game' } },
  w_play10: { title: { ru: 'Воин недели', en: 'Weekly Warrior' }, description: { ru: 'Сыграйте 10 игр', en: 'Play 10 games' } },
  w_score5000: { title: { ru: 'Крупный игрок', en: 'High Roller' }, description: { ru: 'Наберите 5000 очков', en: 'Reach 5000 total score' } },
  w_win5: { title: { ru: 'Чемпион недели', en: 'Weekly Champion' }, description: { ru: 'Победите в 5 играх', en: 'Win 5 games' } },
  w_allgames: { title: { ru: 'Исследователь', en: 'Explorer' }, description: { ru: 'Сыграйте во все 5 игр', en: 'Play all 5 games' } },
};

// Difficulty mapping helper
export function difficultyKey(diff: string): 'difficulty_easy' | 'difficulty_medium' | 'difficulty_hard' {
  if (diff === 'Easy') return 'difficulty_easy';
  if (diff === 'Hard') return 'difficulty_hard';
  return 'difficulty_medium';
}
