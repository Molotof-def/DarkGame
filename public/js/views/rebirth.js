import { h, icon, avatar, bar, fmt } from '../ui.js';
import { api } from '../api.js';
import { state, refreshMe } from '../state.js';
import { GAME_IDS, GAMES } from '../rebirth/catalog.mjs';
import { playGame, GAME_META } from '../games/shell.js';

const favorites = () => {
  try { return new Set(JSON.parse(localStorage.getItem('dg-favorites') || '[]')); }
  catch (_) { return new Set(); }
};
const nav = (tab) => window.dispatchEvent(new CustomEvent('dg:navigate', { detail: tab }));
const play = async (id) => {
  const { openGame } = await import('../rebirth/player.js');
  openGame(id);
};

function cover(id, eager = false) {
  return h('img', { class: 'cover', src: `/media/${id}.webp`, alt: '', loading: eager ? 'eager' : 'lazy', decoding: 'async' });
}

function gameTile(id, stats, fav, onChange) {
  const [name, genre, description, color, symbol] = GAMES[id];
  const star = h('button', { type: 'button', class: 'favorite-button', 'aria-label': `Избранное: ${name}`, 'aria-pressed': String(fav.has(id)), onclick: () => {
    if (fav.has(id)) fav.delete(id); else fav.add(id);
    localStorage.setItem('dg-favorites', JSON.stringify([...fav]));
    star.setAttribute('aria-pressed', String(fav.has(id)));
    if(onChange)onChange();
  } }, icon('star'));
  return h('article', { class: 'game-tile', style: { '--game-accent': color } },
    h('button', { class: 'game-tile-link', onclick: () => play(id) },
      h('div', { class: 'tile-cover' }, cover(id), icon(symbol)),
      h('div', { class: 'tile-text' }, h('span', { class: 'game-genre' }, genre), h('h3', {}, name), h('p', {}, description),
        stats?.best ? h('p', { class: 'tile-record' }, `Рекорд · ${fmt(stats.best)}`) : null)),
    star);
}

function sectionHeader(title, linkLabel, action) {
  return h('div', { class: 'rebirth-heading' }, h('h2', {}, title),
    action ? h('button', { class: 'text-button', onclick: action }, linkLabel, icon('arrow')) : null);
}

function playerPanel(me) {
  return h('section', { class: 'panel player-panel' },
    h('div', { class: 'player-identity' }, avatar(me, 52),
      h('div', {}, h('strong', {}, me.name), h('p', {}, `Уровень ${me.level} · ${me.ranks?.find((r)=>r.id===me.rank)?.name||me.rank}`))),
    bar((me.xp / (me.xpNeed || 1)) * 100),
    h('div', { class: 'player-progress' }, h('span', {}, `${fmt(me.xp)} / ${fmt(me.xpNeed)} EXP`),
      h('button', { class: 'text-button', onclick: () => nav('profile') }, 'Профиль', icon('arrow'))));
}

export async function hub(root) {
  const me = state.me;
  const featured = h('section', { class: 'feature' }, cover('feature', true),
    h('div', { class: 'feature-content' }, h('span', { class: 'game-genre' }, 'Рекомендуем · Roguelite'),
      h('h2', {}, 'VOID SURVIVOR'),
      h('p', {}, 'Удержи последнюю линию обороны. Каждая волна меняет ход боя.'),
      h('button', { class: 'btn rebirth-primary', onclick: () => play('void_survivor') }, icon('play'), 'Играть')));
  const missions = h('div', { class: 'panel-data' }, 'Загрузка заданий…');
  const season = h('div', { class: 'panel-data' }, 'Загрузка сезона…');
  const current = h('div', { class: 'quick-list' }, 'История пока пуста');
  const news = h('div', { class: 'panel-data' }, 'Загрузка новостей…');
  const right = h('aside', { class: 'dashboard-side' },
    playerPanel(me),
    h('section', { class: 'panel' }, sectionHeader('Сезон', 'Пропуск', () => nav('season')), season),
    h('section', { class: 'panel' }, sectionHeader('Задания', 'Все', () => nav('missions')), missions),
    h('section', { class: 'panel' }, sectionHeader('Друзья', 'Список', () => nav('social')), h('div', { class: 'panel-data', id: 'friends-online' }, 'Загрузка списка…')));
  const fav = favorites();
  const quick = [...fav].filter((id) => Object.hasOwn(GAMES, id));
  root.append(h('h1', { class: 'page-title' }, 'Игровой центр'),
    h('div',{class:'mobile-player'},playerPanel(me)),
    h('div', { class: 'dashboard-layout' }, h('div', { class: 'dashboard-main' }, featured,
      sectionHeader('Каталог игр', 'Все 12 игр', () => nav('games')),
      h('div', { class: 'showcase' }, ...GAME_IDS.slice(1, 4).map((id) => gameTile(id, null, fav))),
      h('section', { class: 'panel' }, sectionHeader('Быстрый запуск'), quick.length
        ? h('div', { class: 'quick-list' }, quick.map((id) => h('button', { class: 'text-button', onclick: () => play(id) }, icon('play'), GAMES[id][0])))
        : h('p', { class: 'panel-data' }, 'Добавь игры в избранное, чтобы видеть их здесь.')),
      h('section', { class: 'panel' }, sectionHeader('Недавние игры'), current),
      h('section', { class: 'panel' }, sectionHeader('Новости и события','Календарь',()=>nav('news')), news)), right));
  await Promise.allSettled([
    api.get('/missions').then((r) => {
      const items = (r.daily?.items || r.missions || []).slice(0, 3);
      missions.replaceChildren(...(items.length ? items.map((item) => h('p', {}, item.title,
        h('small', {}, ` ${item.progress || 0}/${item.target || 1}`))) : [h('p', {}, 'Задания доступны в отдельном разделе.')]));
    }, () => { missions.textContent = 'Задания недоступны'; }),
    api.get('/season').then((r) => { season.textContent = r.active ? `${r.active.name} · ${r.progress.level}/50` : 'Сейчас нет активного сезона'; }, () => { season.textContent = 'Не удалось загрузить сезон'; }),
    api.get('/matches').then((r) => {
      const rows = Array.isArray(r) ? r : r.matches || [];
      const games = [...new Set(rows.map((match) => match.game))].slice(0, 5);
      if (games.length) current.replaceChildren(...games.filter((id) => GAMES[id] || GAME_META[id]).map((id) =>
        h('button', { class: 'text-button', onclick: () => GAMES[id] ? play(id) : playGame(id, { onExit: refreshMe }) }, icon('play'), GAMES[id]?.[0] || GAME_META[id].name)));
    }, () => { current.textContent = 'История недоступна'; }),
    api.get('/friends').then((r) => {
      const el = right.querySelector('#friends-online');
      const friends = Array.isArray(r) ? r : r.friends || [];
      const names = friends.filter((p) => p.online).map((p) => p.name);
      el.textContent = names.length ? names.join(', ') : 'Нет друзей онлайн';
    }, () => { right.querySelector('#friends-online').textContent = 'Список друзей недоступен'; }),
    api.get('/news').then((r) => {
      news.replaceChildren(...(r.items?.length ? r.items.map((item) => h('article', {}, h('strong', {}, item.title), h('p', {}, item.body))) : [h('p', {}, 'Новых публикаций пока нет.')]));
    }, () => { news.textContent = 'Новости недоступны'; }),
  ]);
}

export async function catalog(root) {
  const fav = favorites();
  const list = h('div', { class: 'showcase catalog-grid' });
  const stat = new Map();
  let selected = 'all';
  const all = h('button', { class: 'btn ghost', onclick: () => change('all') }, 'Все игры');
  const starred = h('button', { class: 'btn ghost', onclick: () => change('favorites') }, 'Избранное');
  const archive = h('button', { class: 'btn ghost', onclick: () => change('archive') }, 'Архив v0.4');
  function change(filter) {
    selected = filter;
    [all, starred, archive].forEach((el, i) => el.setAttribute('aria-pressed', String(['all', 'favorites', 'archive'][i] === filter)));
    if (filter === 'archive') {
      list.replaceChildren(...Object.entries(GAME_META).map(([id, meta]) => h('button', { class: 'panel archive-game', onclick: () => playGame(id, { onExit: refreshMe }) }, icon(meta.icon), meta.name)));
      return;
    }
    const ids = filter === 'all' ? GAME_IDS : GAME_IDS.filter((id) => fav.has(id));
    list.replaceChildren(...(ids.length ? ids.map((id) => gameTile(id, stat.get(id), fav, filter==='favorites'?()=>change(filter):null)) : [h('p', { class: 'panel-data' }, 'Здесь появятся игры, которые ты отметил в каталоге.')]));
  }
  root.append(h('h1', { class: 'page-title' }, 'Игры'), h('div', { class: 'catalog-filters' }, all, starred, archive), list);
  change('all');
  try {
    for (const row of (await api.get('/stats')).byGame) stat.set(row.game, row);
    change(selected);
  } catch (_) { /* Каталог доступен при сбое статистики. */ }
}

export async function seasonView(root) {
  root.append(h('h1', { class: 'page-title' }, 'Сезонный пропуск'));
  const box = h('section', { class: 'panel' }, 'Загрузка…');
  root.append(box);
  const r = await api.get('/season');
  if (r.history?.length)root.append(h('section',{class:'panel stack'},h('h2',{},'Прошедшие сезоны'),r.history.map((s)=>h('p',{},s.name))));
  if (!r.active) { box.textContent = 'Сейчас нет активного сезона.'; return; }
  const progress = r.progress;
  box.replaceChildren(h('h2', {}, r.active.name), h('p', {}, r.active.description),
    h('p', { class: 'sub' }, `Уровень ${progress.level} из 50 · ${fmt(progress.xp)} EXP`),
    h('div', { class: 'season-grid' }, r.rewards.map((reward) => h('article', { class: 'panel season-tile' },
      h('b', {}, reward.tier), h('span', {}, reward.name),
      h('button', { class: 'btn ghost', disabled: reward.claimed || reward.tier > progress.level, onclick: async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try { await api.post('/season/claim', { tier: reward.tier }); button.textContent = 'Получено'; refreshMe(); }
        catch (error) { button.textContent = error.message; button.disabled = false; }
      } }, reward.claimed ? 'Получено' : 'Забрать')))));
}
