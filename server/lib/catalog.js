'use strict';
// Cosmetic catalog. Titles use their display text as id (v0.1 stored title text).
// req: { level, rank (rating-based), achievement }.  price 0 + no req = free.
const ITEMS = [
  { id: 'avatar-telegram', type:'avatar', name:'Фото Telegram', price:0 },
  { id: 'avatar-void', type:'avatar', name:'Пилот пустоты', price:75 },
  { id: 'avatar-reef', type:'avatar', name:'Исследователь рифа', price:90 },
  { id: 'rebirth', type:'theme', name:'REBIRTH', price:0 },
  { id: 'ice', type:'theme', name:'Лёд', price:0 },
  { id: 'ember', type:'theme', name:'Уголь', price:0 },
  { id: 'iris', type:'theme', name:'Ирис', price:140 },
  { id: 'standard', type:'skin', name:'Стандартный облик', price:0 },
  { id: 'skin-neon', type:'skin', name:'Неоновая обшивка', price:130 },
  { id: 'skin-gold', type:'skin', name:'Золотая обшивка', price:220 },
  { id: 'standard', type:'effect', name:'Стандартный сигнал', price:0 },
  { id: 'effect-spark', type:'effect', name:'Резонанс', price:160 },
  { id: 'collect-station', type:'collection', name:'Знак орбитальной станции', price:110 },
  // frames (ids 'default','violet','gold' are v0.1-compatible)
  { id: 'default', type: 'frame', name: 'Standard', price: 0 },
  { id: 'violet', type: 'frame', name: 'Violet Pulse', price: 0, req: { level: 5 } },
  { id: 'cyan', type: 'frame', name: 'Cyan Edge', price: 150 },
  { id: 'gold', type: 'frame', name: 'Gold Circuit', price: 0, req: { level: 20 } },
  { id: 'plasma', type: 'frame', name: 'Plasma Ring', price: 400, req: { level: 10 } },
  { id: 'prism', type: 'frame', name: 'Prism Halo', price: 0, req: { rank: 'DIAMOND' } },
  { id: 'singularity', type: 'frame', name: 'Singularity', price: 0, req: { rank: 'GRANDMASTER' } },
  { id: 'emerald', type: 'frame', name: 'Emerald', price: 150 },
  { id: 'crimson', type: 'frame', name: 'Crimson', price: 150 },
  { id: 'ember', type: 'frame', name: 'Ember', price: 250, req: { level: 8 } },
  { id: 'ice', type: 'frame', name: 'Frostbite', price: 250, req: { level: 8 } },
  { id: 'auroraring', type: 'frame', name: 'Aurora Ring', price: 350, req: { level: 12 } },
  { id: 'glitch', type: 'frame', name: 'Glitch', price: 500, req: { level: 18 } },
  { id: 'royal', type: 'frame', name: 'Royal Gold', price: 300, req: { rank: 'GOLD' } },
  { id: 'nova', type: 'frame', name: 'Nova', price: 0, req: { achievement: 'chain_win' } },
  { id: 'voidring', type: 'frame', name: 'Void Ring', price: 0, req: { rank: 'MASTER' } },
  // backgrounds (ids 'void','nebula' are v0.1-compatible)
  { id: 'void', type: 'background', name: 'Void', price: 0 },
  { id: 'nebula', type: 'background', name: 'Nebula', price: 0, req: { level: 3 } },
  { id: 'grid', type: 'background', name: 'Neon Grid', price: 120 },
  { id: 'aurora', type: 'background', name: 'Aurora', price: 300, req: { level: 8 } },
  { id: 'eclipse', type: 'background', name: 'Eclipse', price: 0, req: { rank: 'PLATINUM' } },
  { id: 'rift', type: 'background', name: 'Rift Storm', price: 0, req: { achievement: 'rift_win' } },
  // more frames (v0.4)
  { id: 'mint', type: 'frame', name: 'Mint', price: 150 },
  { id: 'sakura', type: 'frame', name: 'Sakura', price: 300, req: { level: 6 } },
  { id: 'toxic', type: 'frame', name: 'Toxic', price: 300, req: { level: 9 } },
  { id: 'lava', type: 'frame', name: 'Lava', price: 400, req: { level: 14 } },
  { id: 'galaxyring', type: 'frame', name: 'Galaxy', price: 600, req: { level: 22 } },
  { id: 'sunburst', type: 'frame', name: 'Sunburst', price: 0, req: { achievement: 'orbit_win' } },
  { id: 'quantum', type: 'frame', name: 'Quantum', price: 0, req: { achievement: 'allrounder' } },
  // more backgrounds
  { id: 'galaxy', type: 'background', name: 'Galaxy', price: 350, req: { level: 14 } },
  { id: 'rain', type: 'background', name: 'Neon Rain', price: 300 },
  { id: 'hex', type: 'background', name: 'Hex Grid', price: 350, req: { level: 7 } },
  { id: 'magma', type: 'background', name: 'Magma', price: 450, req: { level: 16 } },
  { id: 'frost', type: 'background', name: 'Frost', price: 300 },
  { id: 'orbit', type: 'background', name: 'Orbit', price: 0, req: { achievement: 'orbit_win' } },
  { id: 'prismbg', type: 'background', name: 'Prism', price: 0, req: { rank: 'DIAMOND' } },
  { id: 'matrix', type: 'background', name: 'Matrix', price: 200 },
  { id: 'sunset', type: 'background', name: 'Synth Sunset', price: 250 },
  { id: 'ocean', type: 'background', name: 'Deep Ocean', price: 250 },
  { id: 'circuit', type: 'background', name: 'Circuit', price: 350, req: { level: 10 } },
  { id: 'inferno', type: 'background', name: 'Inferno', price: 400, req: { level: 12 } },
  { id: 'city', type: 'background', name: 'Neon City', price: 600, req: { level: 15 } },
  { id: 'static', type: 'background', name: 'Static', price: 500, req: { level: 20 } },
  { id: 'starfield', type: 'background', name: 'Starfield', price: 0, req: { level: 25 } },
  { id: 'pulse', type: 'background', name: 'Pulse', price: 0, req: { achievement: 'pulse_win' } },
  { id: 'vault', type: 'background', name: 'Vault', price: 0, req: { achievement: 'lock_win' } },
  { id: 'crown', type: 'background', name: 'Crown', price: 0, req: { rank: 'GRANDMASTER' } },
  // titles
  { id: 'Новичок', type: 'title', name: 'Новичок', price: 0 },
  { id: 'Игрок', type: 'title', name: 'Игрок', price: 0, req: { level: 5 } },
  { id: 'Бегущий по неону', type: 'title', name: 'Бегущий по неону', price: 0, req: { achievement: 'runner_dist_1000' } },
  { id: 'Взломщик', type: 'title', name: 'Взломщик', price: 0, req: { achievement: 'cipher_win' } },
  { id: 'Навигатор', type: 'title', name: 'Навигатор', price: 0, req: { achievement: 'rift_win' } },
  { id: 'Хладнокровный', type: 'title', name: 'Хладнокровный', price: 0, req: { achievement: 'reactor_win' } },
  { id: 'Ткач сигналов', type: 'title', name: 'Ткач сигналов', price: 0, req: { achievement: 'weaver_win' } },
  { id: 'Ветеран', type: 'title', name: 'Ветеран', price: 200, req: { level: 15 } },
  { id: 'Легенда DARKGAMES', type: 'title', name: 'Легенда DARKGAMES', price: 0, req: { level: 100 } },
  { id: 'Призрак', type: 'title', name: 'Призрак', price: 300, req: { level: 10 } },
  { id: 'Аналитик', type: 'title', name: 'Аналитик', price: 0, req: { achievement: 'cipher_fast' } },
  { id: 'Ритмист', type: 'title', name: 'Ритмист', price: 0, req: { achievement: 'pulse_win' } },
  { id: 'Медвежатник', type: 'title', name: 'Медвежатник', price: 0, req: { achievement: 'lock_win' } },
  { id: 'Пилот пустоты', type: 'title', name: 'Пилот пустоты', price: 0, req: { achievement: 'drift_30' } },
  { id: 'Детонатор', type: 'title', name: 'Детонатор', price: 0, req: { achievement: 'chain_win' } },
  { id: 'Неудержимый', type: 'title', name: 'Неудержимый', price: 0, req: { achievement: 'wins_25' } },
  { id: 'Легенда арены', type: 'title', name: 'Легенда арены', price: 0, req: { achievement: 'wins_100' } },
  { id: 'Коллекционер', type: 'title', name: 'Коллекционер', price: 0, req: { achievement: 'collector' } },
  { id: 'Мастер', type: 'title', name: 'Мастер', price: 0, req: { rank: 'MASTER' } },
  { id: 'Гранд-мастер', type: 'title', name: 'Гранд-мастер', price: 0, req: { rank: 'GRANDMASTER' } },
  { id: 'Ночной охотник', type: 'title', name: 'Ночной охотник', price: 0, req: { achievement: 'night_owl' } },
  { id: 'Универсал', type: 'title', name: 'Универсал', price: 0, req: { achievement: 'allrounder' } },
  { id: 'Идеалист', type: 'title', name: 'Идеалист', price: 0, req: { achievement: 'perfectionist' } },
  { id: 'Король серий', type: 'title', name: 'Король серий', price: 0, req: { achievement: 'streak_7' } },
  { id: 'Меценат', type: 'title', name: 'Меценат', price: 1000, req: { level: 20 } },
  { id: 'Астронавт', type: 'title', name: 'Астронавт', price: 0, req: { achievement: 'orbit_win' } },
  { id: 'Гравитатор', type: 'title', name: 'Гравитатор', price: 0, req: { achievement: 'orbit_perfect' } },
  { id: 'Звёздочёт', type: 'title', name: 'Звёздочёт', price: 0, req: { achievement: 'orbit_stars' } },
  { id: 'Спринтер', type: 'title', name: 'Спринтер', price: 0, req: { achievement: 'rift_speed' } },
  { id: 'Снайпер', type: 'title', name: 'Снайпер', price: 0, req: { achievement: 'reactor_perfect3' } },
  { id: 'Железные нервы', type: 'title', name: 'Железные нервы', price: 0, req: { achievement: 'reactor_flawless' } },
  { id: 'Чемпион', type: 'title', name: 'Чемпион', price: 0, req: { rank: 'DIAMOND' } },
  { id: 'Покоритель', type: 'title', name: 'Покоритель', price: 0, req: { achievement: 'level_50' } },
  { id: 'Ветеран арены', type: 'title', name: 'Ветеран арены', price: 0, req: { achievement: 'games_200' } },
  { id: 'Искра', type: 'title', name: 'Искра', price: 150 },
  { id: 'Тень', type: 'title', name: 'Тень', price: 600, req: { level: 15 } },
  { id: 'Миллионер', type: 'title', name: 'Миллионер', price: 2500, req: { level: 30 } },
];
const studioColors = { coral:'Коралл', mint:'Мята', cobalt:'Кобальт', honey:'Янтарь', pearl:'Перламутр', bloom:'Вереск', auric:'Солнечный камень', abyss:'Лагуна', rose:'Розовый кварц', rust:'Медь', frost:'Лунный лёд', moss:'Мох', emberglass:'Янтарное стекло', nebular:'Туманность', cobaltink:'Синий час', foam:'Морская пена', dawn:'Рассвет', linen:'Шёлк' , copperwave:'Медная волна', northlight:'Северное сияние', amethyst:'Аметист', reefglass:'Стекло рифа', sunfoil:'Солнечная фольга', redshift:'Красное смещение', stormcore:'Ядро грозы', obsidian:'Обсидиан', orchid:'Орхидея', tidepool:'Морской прилив', sandstone:'Песчаник', limespark:'Лаймовая искра' };
const studioTypes = { avatar:['Аватар',100], frame:['Рамка',95], background:['Фон',110], theme:['Тема',140], skin:['Облик',120], effect:['След',160] };
for (const [color,name] of Object.entries(studioColors)) {
  for (const [type,[label,price]] of Object.entries(studioTypes)) {
    ITEMS.push({id:`studio-${type}-${color}`,name:`${label} «${name}»`,type,price});
  }
}
for(const [id,name,price] of [
  ['magnet-core','Сердечник магнита',120],['dive-relic','Глубинный артефакт',140],
  ['salvage-mark','Знак спасателей',95],['comet-glass','Кометное стекло',175],
  ['canyon-map','Карта каньона',135],['pulse-disc','Диск резонанса',115],
]){
  ITEMS.push({id:'relic-'+id,name,type:'collection',price});
}
const BY_ID = new Map(ITEMS.map((i) => [`${i.type}:${i.id}`, i]));
const find = (type, id) => BY_ID.get(`${type}:${id}`) || null;
const TYPES = ['avatar','frame','background','title','theme','skin','effect','collection'];

// Whether the requirement is satisfied for a player context.
function reqMet(item, ctx) {
  const r = item.req;
  if (!r) return true;
  if (r.level && ctx.level < r.level) return false;
  if (r.rank && ctx.rankIndex < ctx.rankIndexOf(r.rank)) return false;
  if (r.achievement && !ctx.achievements.has(r.achievement)) return false;
  return true;
}
function describeReq(item) {
  const r = item.req;
  if (!r) return null;
  const parts = [];
  if (r.level) parts.push(`Уровень ${r.level}`);
  if (r.rank) parts.push(`Ранг ${r.rank}`);
  if (r.achievement) parts.push(`Достижение «${r.achievement}»`);
  return parts.join(' · ');
}
module.exports = { ITEMS, TYPES, find, reqMet, describeReq };
