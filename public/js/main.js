import { api, tg } from './api.js';
import { h, $, icon, toast, openSheet } from './ui.js';
import { state, refreshMe } from './state.js';
import { home } from './views/home.js';
import { missions } from './views/missions.js';
import { board } from './views/board.js';
import { profile } from './views/profile.js';
import { admin } from './views/admin.js';
import { openNotifications } from './views/notifications.js';
import { initGlobalFx } from './fx.js';
import { openSettings } from './views/settings.js';
initGlobalFx();

if (tg) {
  try {
    tg.ready(); tg.expand();
    tg.setHeaderColor && tg.setHeaderColor('#07070b');
    tg.setBackgroundColor && tg.setBackgroundColor('#07070b');
  } catch (_) { /* older clients */ }
}

const VIEWS = { home, missions, board, profile, admin };
const NAV = [['home', 'Игры', 'home'], ['missions', 'Миссии', 'target'], ['board', 'Рейтинг', 'trophy'], ['profile', 'Профиль', 'user']];

const view = $('#view');
let renderToken = 0;

function drawNav() {
  const items = NAV.slice();
  if (state.me && state.me.isAdmin) items.push(['admin', 'Админ', 'shield']);
  $('#nav').replaceChildren(...items.map(([id, label, ic]) => h('button', { class: state.tab === id ? 'on' : '', onclick: () => go(id) }, icon(ic), label)));
}
async function go(tab) {
  state.tab = tab;
  drawNav();
  view.classList.add('leaving');
  await new Promise((r) => setTimeout(r, 110));
  const token = ++renderToken;
  const holder = h('div', { class: 'page' });
  view.replaceChildren(holder);
  view.classList.remove('leaving');
  window.scrollTo({ top: 0 });
  try { await VIEWS[tab](holder); }
  catch (e) { if (token === renderToken) holder.replaceChildren(h('div', { class: 'empty' }, e.message || 'Ошибка загрузки')); }
}
function paintTop() {
  const me = state.me; if (!me) return;
  const el = $('#tokens');
  const prev = Number(el.dataset.v || me.tokens);
  el.textContent = me.tokens.toLocaleString('ru-RU'); el.dataset.v = me.tokens;
  if (me.tokens > prev) { const w = el.closest('.wallet'); w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump'); }
  $('#bellDot').classList.toggle('hidden', !me.unread);
}
window.addEventListener('dg:me', paintTop);
window.addEventListener('dg:refresh', () => { refreshMe().catch(() => {}); });
window.addEventListener('dg:rerender', () => go(state.tab));
$('#bell').addEventListener('click', () => openNotifications());
$('#gear').addEventListener('click', () => openSettings());

async function boot() {
  view.replaceChildren(h('div', { class: 'center-msg', style: { position: 'static', padding: '80px 0' } }, h('div', { class: 'logo', style: { width: '56px', height: '56px', fontSize: '24px' } }, 'D'), h('div', { class: 'sub' }, 'Загрузка…')));
  try {
    const s = await api.post('/session');
    await refreshMe();
    const qref = new URLSearchParams(location.search).get('ref') || '';
    const sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || s.startParam || qref;
    if (/^f_[A-Za-z0-9]{4,12}$/.test(sp)) {
      try { await api.post('/friends/add', { code: sp }); toast('Друг добавлен', 'ok'); } catch (_) { /* already friends / own link */ }
    }
    drawNav(); go('home');
  } catch (e) {
    view.replaceChildren(h('div', { class: 'card', style: { marginTop: '40px', textAlign: 'center' } },
      h('h2', {}, e.status === 401 ? 'Откройте через Telegram' : e.status === 403 ? 'Доступ закрыт' : 'Не удалось загрузить'),
      h('p', { class: 'sub', style: { margin: '8px 0 16px' } }, e.message),
      h('button', { class: 'btn', onclick: () => boot() }, 'Повторить')));
  }
}
setInterval(() => { if (!document.hidden && state.me) refreshMe().catch(() => {}); }, 60000);
boot();
