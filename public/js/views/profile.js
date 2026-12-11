import {previewItem} from './item-preview.js';
import {editShowcase,showcaseView} from './community.js';
import { expeditionPigments,studioPigment } from '../rebirth/cosmetic-palette.mjs';
import { h, icon, avatar, rankChip, bar, fmt, toast, haptic, timeAgo, skeletons, openSheet, safeClass, pigmentStyle } from '../ui.js';
import { api } from '../api.js';
import { GAMES } from '../rebirth/catalog.mjs';
import { state, refreshMe } from '../state.js';

const TABS = [['overview', 'Статистика'], ['ach', 'Достижения'], ['hist', 'История'], ['shop', 'Косметика']];
const TYPE_NAMES = { frame: 'Рамки аватара', background: 'Фоны профиля', title:'Титулы',avatar:'Аватары',theme:'Темы',skin:'Облики',effect:'Эффекты',collection:'Коллекционные предметы' };

function card(p, extra) {
  const pigment=studioPigment(p.background,'background');
  return h('div', { class: `pbg b-${safeClass(p.background)}${pigment?' studio-backdrop':''}`,style:pigmentStyle(pigment) },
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
  const me=state.me;
  function identityCard(player){
    const need=player.xpNeed||1;
    return card(player,h('div',{class:'profile-progress'},bar(player.level>=200?100:(player.xp/need)*100),
      h('p',{class:'sub mono'},`${fmt(player.xp)} / ${fmt(need)} EXP`)));
  }
  const identity=h('div',{},identityCard(me));
  root.classList.add('profile-page');
  root.append(h('h1',{class:'page-title'},'Профиль'),identity,
    h('div',{class:'catalog-filters',style:{margin:'8px 0'}},
      h('button',{class:'btn ghost',onclick:()=>editShowcase().catch(error=>toast(error.message,'err'))},'Настроить витрину'),
      h('span',{class:'sub'},`ID: ${me.friendCode||'—'}`),
      h('span',{class:'sub'},me.favoriteGame?`Любимая: ${GAMES[me.favoriteGame]?.[0]||me.favoriteGame}`:null),
      h('button',{class:'btn ghost',onclick:()=>window.dispatchEvent(new CustomEvent('dg:navigate',{detail:'collection'}))},'Коллекция')),
    h('div', { style: { height: '14px' } }), seg, h('div', { style: { height: '12px' } }), body);
  function drawSeg() { seg.replaceChildren(...TABS.map(([v, n]) => h('button', { class: v === tab ? 'on' : '', onclick: () => { tab = v; drawSeg(); load(); } }, n))); }
  async function load() {
    const panel=h('div',{class:'stack'},...skeletons(3).children);
    body.replaceChildren(panel);
    try {
      await ({overview,ach,hist,shop})[tab](panel,()=>{
        if(root.isConnected)identity.replaceChildren(identityCard(state.me));
      });
    }catch(error){panel.replaceChildren(h('div',{class:'empty'},error.message));}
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
    h('div', { class: 'grow' }, h('div', { class: 'iname' }, m.gameName),
      h('div', { class: 'isub' }, [m.stats?.duel?'Вызов':m.stats?.challengeDay?'Забег дня':null,m.stats?.ending==='loss'?'Поражение':m.won?'Успех':null,
        timeAgo(m.played_at),`+${m.xp_gain} EXP`,`+${m.token_gain} DT`].filter(Boolean).join(' · '))),
    h('div', { style: { textAlign: 'right' } }, h('div', { class: 'val' }, fmt(m.score)), h('div', { class: `isub ${m.rating_change >= 0 ? 'pos' : 'neg'}` }, (m.rating_change >= 0 ? '+' : '') + m.rating_change)))));
}

const RELIC_ICONS={'relic-magnet-core':'magnet_rift','relic-dive-relic':'dive_veil','relic-salvage-mark':'patch_bay',
  'relic-comet-glass':'comet_relay','relic-canyon-map':'canyon_rush','relic-pulse-disc':'pulse_stage'};
const newCosmetic=i=>expeditionPigments.has(i.id.split('-').at(-1))||Object.hasOwn(RELIC_ICONS,i.id);
const PAGE_SIZE=12;

export async function cosmeticShop(root){
  const wallet=h('aside',{class:'shop-vault'},h('button',{class:'btn ghost',onclick:()=>
    window.dispatchEvent(new CustomEvent('dg:navigate',{detail:'collection'}))},icon('gift'),'Моя коллекция'));
  const shelf=h('div',{class:'stack'});
  root.append(h('div',{class:'standalone-shop-heading'},h('h1',{class:'page-title'},'Косметика'),wallet),shelf);
  await shop(shelf,null,true);
}

async function shop(body,refreshCard,standalone=false) {
  let data=await api.get('/cosmetics');
  let visible=PAGE_SIZE,mode='all',busy=false;
  const balance=h('span',{class:'pill cy'});
  const results=h('div',{class:'shop-results'});
  const count=h('p',{class:'sub shop-count',role:'status'});
  const search=h('input',{class:'in',type:'search',placeholder:'Поиск по названию','aria-label':'Поиск косметики',oninput:resetList});
  const select=h('select',{class:'in','aria-label':'Категория косметики',onchange:resetList},
    [['all','Все категории'],...Object.entries(TYPE_NAMES)].map(([value,label])=>h('option',{value},label)));
  const modes=[['all','Всё'],['new','Новинки'],['owned','Моё']].map(([value,label])=>
    h('button',{class:'btn ghost sm','aria-pressed':String(value===mode),onclick:()=>{
      mode=value;
      modes.forEach((button,i)=>button.setAttribute('aria-pressed',String(['all','new','owned'][i]===value)));
      resetList();
    }},label));
  body.replaceChildren(h('div',{class:'shop-heading'},standalone?h('p',{class:'sub'},'Баланс магазина'):h('h2',{},'Косметика'),balance),
    h('div',{class:'shop-toolbar'},h('div',{class:'shop-modes'},modes),h('div',{class:'shop-inputs'},search,select)),
    count,results);
  function resetList(){visible=PAGE_SIZE;draw();}
  function draw(){
    const term=search.value.trim().toLocaleLowerCase('ru-RU');
    const items=data.items.filter(i=>(select.value==='all'||i.type===select.value)
      &&(mode==='all'||(mode==='new'?newCosmetic(i):i.owned))&&i.name.toLocaleLowerCase('ru-RU').includes(term))
      .sort((a,b)=>Number(newCosmetic(b))-Number(newCosmetic(a)));
    balance.textContent=fmt(data.tokens)+' DT';
    count.textContent='Предметов: '+fmt(items.length);
    results.replaceChildren(items.length?h('div',{class:'shop'},items.slice(0,visible).map(tile)):
      h('p',{class:'panel sub'},'По этим фильтрам ничего нет.'),
      items.length>visible?h('button',{class:'btn ghost shop-more',onclick:()=>{
        const first=visible;visible+=PAGE_SIZE;draw();
        results.querySelectorAll('.shopi')[first]?.focus({preventScroll:true});
      }},'Показать ещё'):null);
  }
  function tile(item){
    const pigment=studioPigment(item.id,item.type);
    const preview=item.type==='avatar'&&pigment?avatar({...state.me,avatar:item.id},46)
      :item.type==='frame'?avatar({...state.me,frame:item.id},46)
      :Object.hasOwn(RELIC_ICONS,item.id)?h('div',{class:'shop-relic','aria-hidden':'true'},icon(RELIC_ICONS[item.id]))
      :pigment?h('div',{class:'studio-swatch studio-'+item.type,style:pigmentStyle(pigment),'aria-hidden':'true'},h('i',{}))
      :item.type==='background'?h('div',{class:'swatch pbg b-'+safeClass(item.id)})
      :icon(item.type==='title'?'star':'gift');
    const label=item.type==='collection'&&item.owned?'В коллекции':item.equipped?'Надето'
      :item.owned?'Надеть':item.canBuy?`Купить · ${item.price} DT`:item.unlockable&&item.price?`${item.price} DT`:item.req||'Недоступно';
    const action=h('button',{class:'btn ghost sm',disabled:item.equipped||(item.owned&&item.type==='collection')||(!item.owned&&!item.canBuy),
      onclick:async()=>{
        if(busy)return;
        busy=true;action.disabled=true;
        try{
          if(item.owned){
            await api.post('/profile/equip',{type:item.type,id:item.id});
          }else{
            await api.post('/cosmetics/buy',{type:item.type,id:item.id});
          }
          haptic('success');toast(item.owned?'Предмет надет':'Добавлено в коллекцию','ok');
          if(item.owned){
            for(const other of data.items)if(other.type===item.type)other.equipped=other.id===item.id;
          }else{
            item.owned=true;data.tokens-=item.price;
            for(const other of data.items)if(other.price>data.tokens||other===item)other.canBuy=false;
          }
          if(body.isConnected)draw();
          await refreshMe();refreshCard?.();
        }catch(error){
          if(error.status===409){
            try {data=await api.get('/cosmetics');draw();}catch (_) { /* Keep current prices until the next refresh. */ }
          }
          toast(error.message,'err');
        }finally{busy=false;if(action.isConnected)action.disabled=false;}
      }},label);
    return h('article',{class:'shopi'+(item.equipped?' eq':''),tabindex:-1,dataset:{item:item.id}},
      h('button',{class:'shop-preview','aria-label':'Примерить '+item.name,onclick:()=>previewItem(item)},preview),
      h('div',{class:'shop-item-copy'},h('small',{},TYPE_NAMES[item.type]),h('b',{},item.name)),
      action);
  }
  draw();
}

export async function showPlayer(id) {
  const box = h('div', { class: 'stack' }, ...skeletons(2).children);
  openSheet(box);
  try {
    const p = await api.get('/players/' + id);
    box.replaceChildren(...[card(p),showcaseView(p.showcase),
      h('p',{class:'sub'},`ID: ${p.gameId||'—'}${p.favoriteGame?` · любимая игра: ${GAMES[p.favoriteGame]?.[0]||p.favoriteGame}`:''}`),
      p.comparison?h('p',{class:'sub'},`Достижения: ${fmt(p.comparison.theirs)} · общих с тобой: ${fmt(p.comparison.shared)}`):null,
      h('div', { class: 'kpi', style: { gridTemplateColumns: 'repeat(3,1fr)' } },
      [['Матчей', p.games], ['Побед', p.wins], ['Лучший', p.best]].map(([k, v]) => h('div', {}, h('b', {}, fmt(v)), h('span', {}, k))))].filter(Boolean));
  } catch (e) { box.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}
