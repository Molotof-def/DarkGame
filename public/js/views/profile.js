import { pigments } from '../rebirth/cosmetic-palette.mjs';
import { h, icon, avatar, rankChip, bar, fmt, toast, haptic, timeAgo, skeletons, openSheet, safeClass } from '../ui.js';
import { api } from '../api.js';
import { GAMES } from '../rebirth/catalog.mjs';
import { state, refreshMe } from '../state.js';

const TABS = [['overview', 'Статистика'], ['ach', 'Достижения'], ['hist', 'История'], ['shop', 'Косметика']];
const TYPE_NAMES = { frame: 'Рамки аватара', background: 'Фоны профиля', title:'Титулы',avatar:'Аватары',theme:'Темы',skin:'Облики',effect:'Эффекты',collection:'Коллекционные предметы' };

function card(p, extra) {
  return h('div', { class: `pbg b-${safeClass(p.background)}` },
    h('div', { class: 'row' }, avatar(p, 72),
      h('div', { class: 'grow' }, h('div', { class: 'iname', style: { fontSize: '19px' } }, p.name), p.username ? h('div', { class: 'isub' }, '@' + p.username) : null,
        h('div', { class: 'row', style: { gap: '8px', marginTop: '8px', flexWrap: 'wrap' } }, rankChip(p.rank), h('span', { class: 'pill pu' }, p.title))),
      h('div', { style: { textAlign: 'right' } }, h('div', { class: 'mono', style: { fontSize: '26px', fontWeight: 500 } }, fmt(p.rating)), h('div', { class: 'sub mono' }, `УР. ${p.level}`))),
    extra,
    p.badges && p.badges.length ? h('div', { class: 'badges' }, p.badges.map((b) => h('span', { class: 'badge', title: b.title }, b.badge))) : null);
}

export async function profile(root, initialTab = 'overview') {
  let tab = initialTab;
  const seg = h('div', { class: 'seg' });
  const body = h('div', { class: 'stack' });
  const me = state.me;
  const need = me.xpNeed || 1;
  root.classList.add('profile-page');
  root.append(h('h1',{class:'page-title'},'Профиль'),
    card(me, h('div', { style: { marginTop: '14px' } }, bar(me.level >= 200 ? 100 : (me.xp / need) * 100), h('div', { class: 'sub mono', style: { marginTop: '6px' } }, `${fmt(me.xp)} / ${fmt(need)} EXP${me.nextRank ? ` · до ${me.nextRank.id}: ${fmt(Math.max(0, me.nextRank.at - me.rating))}` : ''}`))),
    h('div',{class:'catalog-filters',style:{margin:'8px 0'}},
      h('span',{class:'sub'},`ID: ${me.friendCode||'—'}`),
      h('span',{class:'sub'},me.favoriteGame?`Любимая: ${GAMES[me.favoriteGame]?.[0]||me.favoriteGame}`:null),
      h('button',{class:'btn ghost',onclick:()=>window.dispatchEvent(new CustomEvent('dg:navigate',{detail:'collection'}))},'Коллекция')),
    h('div', { style: { height: '14px' } }), seg, h('div', { style: { height: '12px' } }), body);
  function drawSeg() { seg.replaceChildren(...TABS.map(([v, n]) => h('button', { class: v === tab ? 'on' : '', onclick: () => { tab = v; drawSeg(); load(); } }, n))); }
  async function load() {
    body.replaceChildren(...skeletons(3).children);
    try { await ({ overview, ach, hist, shop })[tab](body); } catch (e) { body.replaceChildren(h('div', { class: 'empty' }, e.message)); }
  }
  drawSeg(); load();
}

async function overview(body) {
  const s = await api.get('/stats');
  body.replaceChildren(
    h('div', { class: 'kpi' }, [['Матчей', s.games], ['Побед', s.wins], ['Винрейт', s.winRate + '%'], ['Лучший счёт', s.best], ['Средний счёт', s.average], ['Всего очков', s.totalScore], ['Рейтинг', s.rating], ['Достижений', s.achievements]]
      .map(([k, v]) => h('div', {}, h('b', {}, typeof v === 'number' ? fmt(v) : v), h('span', {}, k)))),
    h('h3', {}, 'По играм'),
    ...s.byGame.map((g) => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, g.name), h('div', { class: 'isub' }, `${g.plays} игр · ${g.wins} побед · ср. ${fmt(g.average)}${GAMES[g.game] ? ` · мастерство ${g.mastery}` : ''}`)), h('div', { class: 'val' }, g.best ? fmt(g.best) : '—'))));
}

async function ach(body) {
  const r = await api.get('/achievements');
  body.replaceChildren(h('div', { class: 'row between' }, h('span', { class: 'pill gd' }, `${r.unlocked} / ${r.total}`), h('span', { class: 'sub' }, 'Секретные скрыты до получения')),
    ...r.list.map((a) => h('div', { class: `ach ${a.unlocked ? '' : 'lock'} ${a.secret ? 'secret' : ''}` },
      h('div', { class: 'ai' }, a.unlocked ? (a.badge || '◆') : a.secret ? '?' : '◇'),
      h('div', { class: 'grow' }, h('div', { class: 'iname' }, a.title), h('div', { class: 'isub', style: { fontFamily: 'Manrope' } }, a.description)),
      a.reward ? h('span', { class: 'pill cy' }, `+${a.reward}`) : null)));
}

async function hist(body) {
  const rows = await api.get('/matches?limit=50');
  if (!rows.length) return body.replaceChildren(h('div', { class: 'empty' }, 'История пуста — сыграй первый матч.'));
  body.replaceChildren(...rows.map((m) => h('div', { class: 'item' },
    h('div', { class: 'grow' }, h('div', { class: 'iname' }, m.gameName, m.won ? h('span', { class: 'pos', style: { marginLeft: '8px' } }, '● победа') : null), h('div', { class: 'isub' }, `${timeAgo(m.played_at)} · +${m.xp_gain} EXP · +${m.token_gain} DT`)),
    h('div', { style: { textAlign: 'right' } }, h('div', { class: 'val' }, fmt(m.score)), h('div', { class: `isub ${m.rating_change >= 0 ? 'pos' : 'neg'}` }, (m.rating_change >= 0 ? '+' : '') + m.rating_change)))));
}

async function shop(body) {
  const c = await api.get('/cosmetics');
  const meNow = { ...state.me };
  const filters=h('div',{class:'cosmetic-filters','aria-label':'Категория косметики'});
  const selected=new Set(['all']);
  const out = [
    h('div',{class:'shop-heading'},h('div',{},h('h2',{},'Косметика'),h('p',{class:'sub'},'Двенадцать цветовых серий для профиля и игр')),h('span',{class:'pill cy'},`${fmt(c.tokens)} DT`)),
    filters
  ];
  const show=type=>{
    selected.clear();selected.add(type);
    for(const button of filters.children)button.setAttribute('aria-pressed',String(selected.has(button.dataset.type)));
    for(const section of body.querySelectorAll('[data-cosmetic-type]'))section.hidden=type!=='all'&&section.dataset.cosmeticType!==type;
  };
  for(const [type,label] of [['all','Все'],...Object.entries(TYPE_NAMES)])filters.append(
    h('button',{class:'btn ghost sm',dataset:{type},onclick:()=>show(type)},label));
  for (const type of Object.keys(TYPE_NAMES)) {
    out.push(h('section',{class:'cosmetic-section',dataset:{cosmeticType:type}},h('h3', {}, TYPE_NAMES[type]),h('div', { class: 'shop' }, c.items.filter((i) => i.type === type).sort((a,b)=>Number(b.id.startsWith('studio-'))-Number(a.id.startsWith('studio-'))).map((i) => {
      const pigment=i.id.startsWith('studio-')?pigments[i.id.split('-').at(-1)]:null;
      const preview=type==='avatar'&&pigment?avatar({...meNow,avatar:i.id},42):pigment&&h('div',{class:`studio-swatch studio-${type}`,style:{'--swatch':pigment[1],'--shade':pigment[2]},'aria-hidden':'true'},h('i',{}));
      const prev = preview || (type === 'frame' ? avatar({ ...meNow, frame: i.id }, 44) : type === 'background' ? h('div', { class: `swatch pbg b-${safeClass(i.id)}`, style: { padding: 0 } }) : h('div', { class: 'swatch t' }, i.name));
      const label = type==='collection' && i.owned ? 'В коллекции' : i.equipped ? 'Надето' : i.owned ? 'Надеть' : i.canBuy ? `Купить · ${i.price} DT` : i.unlockable && i.price ? `${i.price} DT` : i.req ? i.req : 'Недоступно';
      return h('div', { class: `shopi ${i.equipped ? 'eq' : ''}` }, type === 'title' ? prev : h('div', { class: 'swatch' }, prev), type === 'title' ? null : h('div', { class: 'iname' }, i.name),
        h('button', { class: `btn sm ${i.owned || i.canBuy ? '' : 'ghost'} block`, disabled: i.equipped || (type==='collection'&&i.owned) || (!i.owned && !i.canBuy), style: { fontSize: '11px' }, onclick: async (event) => {
          const button=event.currentTarget;
          button.disabled=true;
          try {
            if (!i.owned) await api.post('/cosmetics/buy', { type: i.type, id: i.id });
            if(type !== 'collection') await api.post('/profile/equip', { type: i.type, id: i.id });
            haptic('success'); toast(`${i.name} надето`, 'ok'); await refreshMe(); window.dispatchEvent(new CustomEvent('dg:rerender'));
          } catch (e) { toast(e.message, 'err'); button.disabled=false; }
        } }, label));
    }))));
  }
  body.replaceChildren(...out);
  show('all');
}

export async function showPlayer(id) {
  const box = h('div', { class: 'stack' }, ...skeletons(2).children);
  openSheet(box);
  try {
    const p = await api.get('/players/' + id);
    box.replaceChildren(card(p),
      h('p',{class:'sub'},`ID: ${p.gameId||'—'}${p.favoriteGame?` · любимая игра: ${GAMES[p.favoriteGame]?.[0]||p.favoriteGame}`:''}`),
      p.comparison?h('p',{class:'sub'},`Достижения: ${fmt(p.comparison.theirs)} · общих с тобой: ${fmt(p.comparison.shared)}`):null,
      h('div', { class: 'kpi', style: { gridTemplateColumns: 'repeat(3,1fr)' } },
      [['Матчей', p.games], ['Побед', p.wins], ['Лучший', p.best]].map(([k, v]) => h('div', {}, h('b', {}, fmt(v)), h('span', {}, k)))));
  } catch (e) { box.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}
