import { h, icon, timeAgo, toast, openSheet, skeletons } from '../ui.js';
import { api } from '../api.js';
import { state, refreshMe } from './../state.js';

const KIND = { achievement:'trophy',mission:'check',level:'target',rank:'shield',reward:'gift',friend:'users',game:'games',mail:'mail',system:'reactor' };

export async function openNotifications() {
  const list = h('div', { class: 'stack' }, ...skeletons(3).children);
  const close = openSheet(h('div', {},
    h('div', { class: 'row between', style: { marginBottom: '12px' } }, h('h2', {}, 'Уведомления'),
      h('div', { class: 'row', style: { gap: '6px' } },
        h('button', { class: 'btn sm ghost', onclick: async () => { await api.post('/notifications/read'); await load(); refreshMe(); } }, 'Прочитано'),
        h('button', { class: 'btn sm ghost', onclick: async () => { await api.del('/notifications'); await load(); } }, 'Очистить'))),
    list), { onClose: () => refreshMe() });
  async function load() {
    try {
      const r = await api.get('/notifications');
      if (!r.list.length) return list.replaceChildren(h('div', { class: 'empty' }, 'Пока тихо. Здесь появятся награды, достижения и новости.'));
      list.replaceChildren(...r.list.map((n) => h('div', { class: 'item', style: n.read ? { opacity: .6 } : { borderColor: 'rgba(34,229,255,.4)' } },
        h('div', { class: 'ach' , style: { border: 0, padding: 0, background: 'none' } }, h('div', { class: 'ai', style: { width: '36px', height: '36px' } }, icon(KIND[n.kind] || 'reactor'))),
        h('div', { class: 'grow' }, h('div', { class: 'iname' }, n.title), h('div', { class: 'isub', style: { fontFamily: 'Manrope' } }, n.body)),
        h('span', { class: 'isub' }, timeAgo(n.created_at)))));
    } catch (e) { list.replaceChildren(h('div', { class: 'empty' }, e.message)); }
  }
  load();
  return close;
}
