import { api, tg, hasLaunchCredentials, telegramLaunch, telegramReady } from './api.js';
import { h, $, icon, toast, openSheet } from './ui.js';
import { state, refreshMe } from './state.js';
import {hub,catalog} from './views/rebirth.js';
import {community} from './views/community.js';
import {seasonView} from './views/season.js';
import {GAMES} from './rebirth/catalog.mjs';
import { missions } from './views/missions.js';
import { board } from './views/board.js';
import { profile,cosmeticShop } from './views/profile.js';
import { admin } from './views/admin.js';
import { collection, mail, newsView, platformAccount, platformAdmin, promo } from './views/platform.js';
import { social, cooperative } from './views/social.js';
import { openNotifications } from './views/notifications.js';
import { replayPending } from './rebirth/pending.js';
import { studioPigment } from './rebirth/cosmetic-palette.mjs';
import { initGlobalFx } from './fx.js';
import { openSettings } from './views/settings.js';
initGlobalFx();

function configureTelegram() {
  if(!tg)return;
  try {
    tg.ready(); tg.expand();
    tg.setHeaderColor && tg.setHeaderColor('#101111');
    tg.setBackgroundColor && tg.setBackgroundColor('#101111');
  } catch (_) { /* older clients */ }
}

configureTelegram();
window.addEventListener('dg:telegram-ready',configureTelegram);

const VIEWS = { community, home:hub,games:catalog,season:seasonView,missions,board,profile,shop:cosmeticShop,
  admin: async(root) => {
    if(!state.me.isAdmin){root.textContent='Доступ закрыт';return;}
    root.append(h('h1',{class:'page-title'},'Управление DARK GAME'));
    const overview=h('div'),tools=h('div');root.append(overview,tools);
    await Promise.all([admin(overview),platformAdmin(tools)]);
  }, social, cooperative, account:platformAccount, news:newsView, collection, promo, mail };
const NAV = [['home', 'Главная', 'home'], ['games', 'Игры', 'games'], ['season', 'Сезон', 'gift'], ['board', 'Рейтинг', 'trophy'], ['profile', 'Профиль', 'user']];

const view = $('#view');
let renderToken = 0;

function drawNav() {
  const items = NAV;
  const currentTab=state.tab==='shop'?'profile':state.tab;
  $('#sectionName').textContent = NAV.find(([id]) => id === currentTab)?.[1] || (currentTab==='community'?'Сообщество':'');
  $('#nav').replaceChildren(...items.map(([id, label, ic]) => h('button', { class: state.tab === id ? 'on' : '', 'aria-current': state.tab === id ? 'page' : null, onclick: () => go(id) }, icon(ic), label)));
}
async function go(tab) {
  if (!Object.hasOwn(VIEWS, tab) || !state.me) return;
  const token = ++renderToken;
  state.tab = tab;
  drawNav();
  const holder = h('div', { class: 'page' });
  view.replaceChildren(holder);
  window.scrollTo({ top: 0 });
  try { await VIEWS[tab](holder); }
  catch (e) { if (token === renderToken) holder.replaceChildren(h('div', { class: 'empty' }, e.message || 'Ошибка загрузки')); }
}
function paintTop() {
  const me = state.me; if (!me) return;
  const html=document.documentElement;
  html.dataset.theme=me.theme||'rebirth';
  const theme=studioPigment(me.theme,'theme');
  html.toggleAttribute('data-studio-theme',Boolean(theme));
  if(theme){
    html.style.setProperty('--studio-ink',theme[1]);html.style.setProperty('--studio-panel',theme[2]);
  }
  const el = $('#tokens');
  const prev = Number(el.dataset.v || me.tokens);
  el.textContent = me.tokens.toLocaleString('ru-RU'); el.dataset.v = me.tokens;
  if (me.tokens > prev) { const w = el.closest('.wallet'); w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump'); }
  $('#bellDot').classList.toggle('hidden', !me.unread);
}
window.addEventListener('dg:navigate', (event) => go(event.detail));
window.addEventListener('dg:me', paintTop);
window.addEventListener('dg:refresh', () => { refreshMe().catch(() => {}); });
window.addEventListener('dg:rerender', () => go(state.tab));
$('#bell').addEventListener('click', () => openNotifications());
$('#gear').addEventListener('click', () => openSettings());

let booting = false;
let waitingForTelegram = false;
window.addEventListener('dg:telegram-ready', () => {
  if (waitingForTelegram && hasLaunchCredentials()) boot();
});

async function boot() {
  if (booting) return;
  booting = true;
  waitingForTelegram = false;
  const message = h('p', {class:'sub',role:'status'}, 'Входим в аккаунт…');
  const login = h('section',{class:'panel connect-panel'},message);
  const library = h('div',{class:'page'});
  view.replaceChildren(login,library);
  catalog(library);
  const waking = setTimeout(()=>{message.textContent='Ждём ответ Render. Пока можно сыграть тренировку.';},4500);
  let attemptedWithCredentials = false;
  try {
    if (!hasLaunchCredentials()) {
      let wait;
      try {
        await Promise.race([telegramReady, new Promise(resolve => { wait = setTimeout(resolve, 3000); })]);
      } finally { clearTimeout(wait); }
    }
    attemptedWithCredentials = hasLaunchCredentials();
    const query=new URLSearchParams(location.search);
    const referralTicket=query.get('invite');
    const s = await api.post('/session', referralTicket ? {referralTicket} : {});
    await refreshMe();
    const qref=query.get('ref')||'';
    const play=s.play||query.get('play');
    const duel=s.duel||query.get('duel');
    const sp = s.startParam || qref;
    drawNav(); go(location.pathname === '/admin' && state.me?.isAdmin ? 'admin' : 'home');
    const pending = await replayPending(state.me.id);
    if(pending){toast(`Результат сохранён: ${pending.score} очков`,'ok');refreshMe().catch(()=>{});}
    if(Object.hasOwn(GAMES,play)&&location.pathname!=='/admin'){
      if(query.has('play')){
        const clean=new URL(location.href);
        for(const key of ['play','invite','duel'])clean.searchParams.delete(key);
        history.replaceState(null,'',clean);
      }
      const {openGame}=await import('./rebirth/player.js');
      await openGame(play,2,null,/^[A-Za-z0-9_-]{24}$/.test(duel||'')?duel:null);
    }else if (/^f_[A-Za-z0-9]{4,12}$/.test(sp) && sp.slice(2)!==state.me.friendCode) {
      const close=openSheet(h('div',{class:'stack'},h('h2',{},'Приглашение в друзья'),h('p',{class:'sub'},`Игровой ID: ${sp.slice(2)}`),
        h('button',{class:'btn rebirth-primary',onclick:async()=>{
          try{await api.post('/friends/add',{code:sp});toast('Заявка отправлена','ok');close();}
          catch(error){toast(error.message,'err');}
        }},'Отправить заявку'),h('button',{class:'btn ghost',onclick:()=>close()},'Закрыть')));
    }
  } catch (e) {
    waitingForTelegram = e.status === 401 && !attemptedWithCredentials;
    const hints = {
      telegram_missing: telegramLaunch || tg?.platform && tg.platform !== 'unknown'
        ? 'Telegram открыл страницу без данных входа. Закрой её и нажми «Играть» в чате бота.'
        : 'Для сохранения прогресса нажми «Играть» в чате бота. Здесь доступны тренировки.',
      telegram_invalid: 'Сервер отклонил данные входа Telegram. Открой приложение заново через «Играть» в чате бота.',
      telegram_expired: 'Вход из Telegram устарел. Закрой окно игры и снова нажми «Играть» в чате бота.',
      telegram_unconfigured: 'Вход Telegram не настроен на сервере. Доступны тренировки.'
    };
    message.textContent = hints[e.code] || e.message;
    login.append(h('button',{class:'text-button',onclick:boot},'Повторить вход'));
  } finally {
    clearTimeout(waking);
    booting = false;
    if (waitingForTelegram && hasLaunchCredentials()) boot();
  }
}
setInterval(() => { if (!document.hidden && state.me) refreshMe().catch(() => {}); }, 60000);
boot();
