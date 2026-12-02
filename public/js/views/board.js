import { h, avatar, rankChip, fmt, toast, skeletons, openSheet } from '../ui.js';
import { api } from '../api.js';
import { state } from '../state.js';
import { GAMES as CATALOG } from '../rebirth/catalog.mjs';
import { showPlayer } from './profile.js';

const GAMES = [['', 'Все игры'], ...Object.entries(CATALOG).map(([id,v])=>[id,v[0]]), ['neon_runner', 'NEON RUNNER'], ['cipher_zero', 'CIPHER ZERO'], ['rift_navigator', 'RIFT NAVIGATOR'], ['reactor_core', 'REACTOR CORE'], ['signal_weaver', 'SIGNAL WEAVER'], ['pulse_echo', 'PULSE ECHO'], ['phase_lock', 'PHASE LOCK'], ['void_drift', 'VOID DRIFT'], ['chain_blast', 'CHAIN BLAST'], ['orbit_strike', 'ORBIT STRIKE']];
const SCOPES = [['global', 'Глобальный'], ['weekly', 'Недельный'], ['friends', 'Друзья']];

export async function board(root) {
  let scope = 'global', game = '';
  const list = h('div', { class: 'stack' }, skeletons(5));
  const meBox = h('div');
  const scopeSeg = h('div', { class: 'seg' });
  const gameSel = h('select', { class: 'in', 'aria-label': 'Игра', onchange: (e) => { game = e.target.value; load(); } }, GAMES.map(([v, n]) => h('option', { value: v }, n)));
  const addRow = h('div', { class: 'card hidden', style: { marginTop: '12px' } });
  function drawSeg() {
    scopeSeg.replaceChildren(...SCOPES.map(([v, n]) => h('button', { class: v === scope ? 'on' : '', onclick: () => { scope = v; drawSeg(); load(); } }, n)));
    gameSel.disabled = scope === 'weekly';
  }
  root.append(h('div', {}, h('div', { class: 'eyebrow' }, 'Соревнование'), h('h2', {}, 'Таблицы лидеров')), h('div', { style: { height: '12px' } }), scopeSeg, h('div', { style: { height: '10px' } }), gameSel, meBox, h('div', { style: { height: '12px' } }), list, addRow);
  drawSeg();

  async function load() {
    list.replaceChildren(...skeletons(4).children);
    try {
      const r = await api.get(`/leaderboard?scope=${scope}${game && scope !== 'weekly' ? '&game=' + game : ''}`);
      meBox.replaceChildren(r.me ? h('div', { class: 'sub mono', style: { marginTop: '10px' } }, `Твоё место: #${r.me.place} · ${fmt(r.me.value)} (${r.label})`) : '');
      if (!r.rows.length) {
        list.replaceChildren(h('div', { class: 'empty' }, scope === 'friends' ? 'Пока нет друзей. Добавь их по коду — и сравнивайте рейтинг.' : scope === 'weekly' ? 'На этой неделе ещё никто не играл. Стань первым!' : 'Пока никого нет — сыграй матч, чтобы попасть в таблицу.'));
      } else {
        list.replaceChildren(...r.rows.map((p) => h('button', { class: `item ${p.id === state.me.id ? 'me' : ''}`, onclick: () => showPlayer(p.id) },
          h('span', { class: `place p${p.place}` }, String(p.place)), avatar(p, 40),
          h('div', { class: 'grow' }, h('div', { class: 'iname' }, p.name), h('div', { class: 'isub' }, `УР. ${p.level} · ${p.title}`)),
          h('div', {}, h('div', { class: 'val' }, fmt(p.value)), h('div', { style: { textAlign: 'right', marginTop: '3px' } }, rankChip(p.rank))))));
      }
    } catch (e) { list.replaceChildren(h('div', { class: 'empty' }, e.message)); }
    addRow.classList.toggle('hidden', scope !== 'friends');
  }
  const input = h('input', { class: 'in', placeholder: 'Код друга или @username', maxlength: '40' });
  addRow.append(
    h('div', { class: 'row between' }, h('div', {}, h('div', { class: 'iname' }, 'Твой код друга'), h('div', { class: 'mono', style: { fontSize: '20px', letterSpacing: '.2em', color: 'var(--cyan)', marginTop: '4px' } }, state.me.friendCode)),
      h('button', { class: 'btn sm ghost', onclick: () => share() }, 'Поделиться')),
    h('div', { style: { height: '12px' } }),
    h('div', { class: 'row' }, input, h('button', { class: 'btn', onclick: async () => {
      try { const r = await api.post('/friends/add', { code: input.value }); toast(`Заявка отправлена: ${r.name || 'игрок'}`, 'ok'); input.value = ''; load(); }
      catch (e) { toast(e.message, 'err'); }
    } }, 'Добавить')));
  function share() {
    const tg = window.Telegram && window.Telegram.WebApp;
    const link = state.me.inviteLink;
    const text = `Играй в DARKGAMES! Мой код друга: ${state.me.friendCode}`;
    if (tg && tg.openTelegramLink && link) tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(text));
    else if (navigator.clipboard) navigator.clipboard.writeText(link ? `${text}\n${link}` : text).then(() => toast('Скопировано', 'ok'));
    else toast(text);
  }
  load();
}
