import { h, icon, avatar, bar, fmt } from '../ui.js';
import { api } from '../api.js';
import { state, refreshMe } from '../state.js';
import { SPOTLIGHT, GAMES } from '../rebirth/catalog.mjs';


const favorites = () => {
  try {
    const ids=JSON.parse(localStorage.getItem('dg-favorites')||'[]');
    return new Set(Array.isArray(ids)?ids:[]);
  }
  catch (_) { return new Set(); }
};
const nav = (tab) => window.dispatchEvent(new CustomEvent('dg:navigate', { detail: tab }));
const play = async (id,difficulty,day) => {
  const { openGame } = await import('../rebirth/player.js');
  openGame(id,difficulty,day);
};

function cover(id, eager = false, thumbnail = false) {
  return h('img', { class: 'cover', src: `/media/${id.replace(/_run$/,'')}.webp`, alt: '', loading: eager || thumbnail ? 'eager' : 'lazy', decoding: eager || thumbnail ? 'auto' : 'async', fetchpriority: eager ? 'high' : null });
}

function gameTile(id, stats, fav, onChange) {
  const [name, genre, description] = GAMES[id];
  const star = h('button', { type: 'button', class: 'favorite-button', 'aria-label': `Избранное: ${name}`, 'aria-pressed': String(fav.has(id)), onclick: () => {
    if (fav.has(id)) fav.delete(id); else fav.add(id);
    try { localStorage.setItem('dg-favorites', JSON.stringify([...fav])); } catch (_) { /* Session-only in private WebViews. */ }
    star.setAttribute('aria-pressed', String(fav.has(id)));
    if(onChange)onChange();
  } }, icon('star'));
  return h('article', { class: 'game-tile',dataset:{game:id} },
    h('button', { class: 'game-tile-link', onclick: () => play(id) },
      h('div', { class: 'tile-cover' }, cover(id)),
      h('div', { class: 'tile-text' }, h('span', { class: 'game-genre' }, icon(id), genre), h('h3', {}, name), h('p', {}, description),
        h('span',{class:'tile-cta'},icon('play'),'Играть'),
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
  const resume=h('button',{class:'signal-link',hidden:true});
  const signals=h('div',{class:'hub-signals'});
  const notice=h('button',{class:'hub-signal',onclick:()=>nav('community')},icon('users'),'Сообщество');
  const reward=h('button',{class:'hub-signal',onclick:()=>nav('season')},icon('gift'),'Боевой пропуск');
  const daily=h('button',{class:'hub-signal',onclick:()=>document.querySelector('.daily-run').scrollIntoView({block:'start'})},icon('target'),'Забег дня');
  signals.append(resume,notice,daily,reward);
  const contract=h('section',{class:'signal-contract',hidden:true});
  const operations=h('aside',{class:'signal-ops','aria-label':'Твои задания и прогресс'},
    h('h2',{},'На связи'),signals,contract);
  const featured = h('section', { class:'feature', 'aria-label':'Игровая витрина' });
  const switcher = h('div',{class:'feature-switcher','aria-label':'Выбор игры'});
  function feature(id){
    const [name,genre,description] = GAMES[id];
    featured.dataset.game = id;
    featured.replaceChildren(cover(id,true),h('i',{class:'feature-motion','aria-hidden':'true'}),
      h('div',{class:'feature-content'},h('h2',{},name),h('p',{},description),
        h('div',{class:'feature-actions'},h('button',{class:'btn rebirth-primary',onclick:()=>play(id)},icon('play'),'Играть'),h('span',{class:'feature-genre'},icon(id),genre))));
    if(!document.body.classList.contains('calm')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      featured.querySelector('.feature-content').animate([{opacity:0.72,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,easing:'ease-out'});
    for(const button of switcher.children)button.setAttribute('aria-pressed',String(button.dataset.game===id));
  }
  for(const id of SPOTLIGHT)switcher.append(h('button',{type:'button',dataset:{game:id},onclick:()=>feature(id)},
    cover(id,false,true),h('span',{class:'switcher-label'},h('strong',{},GAMES[id][0]),h('small',{},GAMES[id][1]))));
  feature(SPOTLIGHT[0]);
  const launchers=h('div',{class:'hub-launchers','aria-label':'Быстрый запуск'},
    ['canyon_rush_run','pulse_stage_run'].map(id=>h('button',{class:'hub-launch',onclick:()=>play(id)},
      cover(id,false,true),h('span',{},icon(id),h('strong',{},GAMES[id][0])),icon('play'))));
  root.classList.add('landing','hub-v6');
  const challenge = h('section',{class:'panel daily-run','aria-label':'Забег дня'});
  const missions = h('div', { class: 'panel-data' }, 'Загрузка заданий…');
  const season = h('div', { class: 'panel-data' }, 'Загрузка сезона…');
  const current = h('div', { class: 'quick-list' }, 'История пока пуста');
  const news = h('div', { class: 'panel-data' }, 'Загрузка новостей…');
  const right = h('aside', { class: 'dashboard-side', 'aria-label':'Прогресс' },
    playerPanel(me),
    h('section', { class: 'panel' }, sectionHeader('Сезон', 'Пропуск', () => nav('season')), season),
    h('section', { class: 'panel' }, sectionHeader('Задания', 'Все', () => nav('missions')), missions),
    h('section', { class: 'panel' }, sectionHeader('Друзья', 'Приглашения', () => nav('social')), h('div', { class: 'panel-data', id: 'friends-online' }, 'Загрузка списка…')));
  const quick = [...favorites()].filter((id) => SPOTLIGHT.includes(id));
  root.append(
    h('div',{class:'hub-heading'},h('div',{class:'hub-title'},h('h1',{class:'page-title'},'Игровой центр'),null),
      h('div',{class:'hub-tools'},
        h('button',{class:'text-button',onclick:()=>nav('social')},icon('users'),'Друзья'),
        h('button',{class:'text-button',onclick:()=>nav('shop')},icon('star'),'Косметика'),
        h('button',{class:'text-button',onclick:()=>nav('games')},'Каталог игр',icon('arrow')))),
    h('div',{class:'signal-layout'},featured,operations),
    h('section',{class:'signal-library'},sectionHeader('Библиотека','Все игры',()=>nav('games')),switcher),
    challenge,
    launchers,
    h('div',{class:'dashboard-layout'},h('div',{class:'dashboard-main'},
      h('section',{class:'panel'},sectionHeader('Недавние игры'),current),
      quick.length ? h('section',{class:'panel'},sectionHeader('Избранное'),
        h('div',{class:'quick-list'},quick.map(id=>h('button',{class:'text-button',onclick:()=>play(id)},icon('play'),GAMES[id][0])))) : null,
      h('section',{class:'panel'},sectionHeader('Новости и события','Календарь',()=>nav('news')),news)),right));
  await Promise.allSettled([
    showChallenge(challenge),
    api.get('/community').then(data=>{
      if(data.club)notice.replaceChildren(icon('users'),data.club.name+' · '+data.club.legs.length+'/3');
      else if(data.feed.length)notice.replaceChildren(icon('users'),data.feed[0].name+' · новый результат');
    }),
    api.get('/missions').then((r) => {
      const weekly=r.weekly?.items.find(item=>item.id==='w_dead_silent');
      if(weekly){
        contract.hidden=false;
        contract.replaceChildren(h('h3',{},weekly.title),h('p',{},weekly.desc),
          h('div',{class:'contract-progress'},bar(weekly.progress/weekly.target*100),h('span',{},weekly.progress+'/'+weekly.target)),
          h('div',{class:'contract-actions'},h('button',{class:'text-button',onclick:()=>play('dead_frequency_run')},icon('play'),'В игру'),
            h('button',{class:'text-button',onclick:()=>nav('missions')},weekly.claimable?'Забрать '+weekly.tokens+' DT':'Все задания')));
      }
      const items = (r.daily?.items || r.missions || []).slice(0, 3);
      missions.replaceChildren(...(items.length ? items.map((item) => h('p', {}, item.title,
        h('small', {}, ` ${item.progress || 0}/${item.target || 1}`))) : [h('p', {}, 'Задания доступны в отдельном разделе.')]));
    }, () => { missions.textContent = 'Задания недоступны'; }),
    api.get('/season').then((r) => { if(r.active){
      const available=r.rewards.filter(item=>!item.claimed&&item.tier<=r.progress.level).length;
      reward.replaceChildren(icon('gift'),available?'Наград доступно · '+available:r.progress.level<50?'До награды · '+(100-r.progress.xp%100)+' EXP':'Пропуск завершён');
    }
    season.textContent = r.active ? `${r.active.name} · ${r.progress.level}/50` : 'Сейчас нет активного сезона'; }, () => { season.textContent = 'Не удалось загрузить сезон'; }),
    api.get('/matches').then((r) => {
      const rows = Array.isArray(r) ? r : r.matches || [];
      const games = [...new Set(rows.map((match) => match.game).filter(id=>SPOTLIGHT.includes(id)))].slice(0, 6);
      if(games.length){
        resume.replaceChildren(icon('play'),h('span',{},h('b',{},'Продолжить'),h('small',{},GAMES[games[0]][0])));
        resume.hidden=false;resume.onclick=()=>play(games[0]);
      }
      if (games.length) current.replaceChildren(...games.map((id) =>
        h('button', { class: 'text-button', onclick: () => play(id) }, icon('play'), GAMES[id][0])));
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

async function showChallenge(root){
  const title=h('h2',{},'Забег дня');
  root.replaceChildren(title,h('p',{class:'sub',role:'status'},'Ищем сегодняшнюю карту…'));
  try{
    const data=await api.get('/games/challenge');
    if(!GAMES[data.game])throw new Error('Карта недоступна');
    const reset=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}).format(new Date(data.next));
    const board=h('details',{class:'daily-board'},h('summary',{},'Таблица дня'),
      data.me?h('p',{class:'daily-own'},'Твой результат · '+fmt(data.me.score)+' · место '+fmt(data.me.place)):null,
      data.rows.length?h('ol',{},data.rows.map(p=>h('li',{},
        h('span',{class:'daily-place'},p.place),h('span',{},p.name),h('strong',{},fmt(p.score))))):
        h('p',{class:'sub'},'Сегодня ещё нет результатов.'));
    root.replaceChildren(h('div',{class:'daily-brief'},cover(data.game),
      h('div',{},title,h('strong',{},data.name),
        h('p',{class:'sub'},`Одинаковая карта · обычная сложность · смена в ${reset}`)),
      h('button',{class:'btn rebirth-primary',disabled:!data.available,
        onclick:()=>play(data.game,data.difficulty,data.day)},icon('play'),data.available?'На старт':'Недоступно')),
      board);
  }catch(error){
    root.replaceChildren(title,h('p',{class:'sub'},error.message),
      h('button',{class:'btn ghost',onclick:()=>showChallenge(root)},'Повторить'));
  }
}

export async function catalog(root) {
  const fav = favorites();
  const list = h('div', { class: 'showcase catalog-grid' });
  const stat = new Map();
  let selected = 'all';
  const search=h('input',{class:'in',type:'search',placeholder:'Название игры', 'aria-label':'Поиск игр',oninput:()=>change(selected)});
  const found=h('span',{class:'catalog-count',role:'status'});
  const all = h('button', { class: 'btn ghost', onclick: () => change('all') }, 'Все игры');
  const starred = h('button', { class: 'btn ghost', onclick: () => change('favorites') }, 'Избранное');

  function change(filter) {
    selected = filter;
    [all, starred].forEach((el, i) => el.setAttribute('aria-pressed', String(['all', 'favorites'][i] === filter)));
    const term=search.value.trim().toLocaleLowerCase('ru');
    const ids=SPOTLIGHT.filter(id=>(filter==='all'||fav.has(id))&&GAMES[id][0].toLocaleLowerCase('ru').includes(term));
    found.textContent=String(ids.length)+' / '+SPOTLIGHT.length;
    list.replaceChildren(...(ids.length ? ids.map((id) => gameTile(id, stat.get(id), fav, filter==='favorites'?()=>change(filter):null)) : [h('p', { class: 'panel-data' }, term?'Игр с таким названием нет':'Здесь появятся игры, которые ты отметил в каталоге.')]));
  }
  root.append(h('h1', { class: 'page-title' }, 'Игры'), h('div',{class:'library-toolbar'},h('div',{class:'catalog-filters'},all,starred),h('label',{class:'catalog-search'},icon('search'),search,found)),list);
  change('all');
  if (!state.me) return;
  try {
    for (const row of (await api.get('/stats')).byGame) stat.set(row.game, row);
    change(selected);
  } catch (_) { /* Каталог доступен при сбое статистики. */ }
}

