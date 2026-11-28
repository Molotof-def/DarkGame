'use strict';
// Cosmetic catalog. Titles use their display text as id (v0.1 stored title text).
// req: { level, rank (rating-based), achievement }.  price 0 + no req = free.
const ITEMS = [
  // frames (ids 'default','violet','gold' are v0.1-compatible)
  { id: 'default', type: 'frame', name: 'Standard', price: 0 },
  { id: 'violet', type: 'frame', name: 'Violet Pulse', price: 0, req: { level: 5 } },
  { id: 'cyan', type: 'frame', name: 'Cyan Edge', price: 150 },
  { id: 'gold', type: 'frame', name: 'Gold Circuit', price: 0, req: { level: 20 } },
  { id: 'plasma', type: 'frame', name: 'Plasma Ring', price: 400, req: { level: 10 } },
  { id: 'prism', type: 'frame', name: 'Prism Halo', price: 0, req: { rank: 'DIAMOND' } },
  { id: 'singularity', type: 'frame', name: 'Singularity', price: 0, req: { rank: 'GRANDMASTER' } },
  // backgrounds (ids 'void','nebula' are v0.1-compatible)
  { id: 'void', type: 'background', name: 'Void', price: 0 },
  { id: 'nebula', type: 'background', name: 'Nebula', price: 0, req: { level: 3 } },
  { id: 'grid', type: 'background', name: 'Neon Grid', price: 120 },
  { id: 'aurora', type: 'background', name: 'Aurora', price: 300, req: { level: 8 } },
  { id: 'eclipse', type: 'background', name: 'Eclipse', price: 0, req: { rank: 'PLATINUM' } },
  { id: 'rift', type: 'background', name: 'Rift Storm', price: 0, req: { achievement: 'rift_win' } },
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
];
const BY_ID = new Map(ITEMS.map((i) => [`${i.type}:${i.id}`, i]));
const find = (type, id) => BY_ID.get(`${type}:${id}`) || null;
const TYPES = ['frame', 'background', 'title'];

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
