import { h, fmt, toast, timeAgo, skeletons, openSheet } from '../ui.js';
import { api } from '../api.js';

export async function admin(root) {
  const body = h('div', { class: 'stack' }, ...skeletons(3).children);
  root.append(h('div', {}, h('h2', {}, 'Панель управления')), h('div', { style: { height: '12px' } }), body);
  let o, audit;
  try { [o, audit] = await Promise.all([api.get('/admin/overview'), api.get('/admin/audit')]); }
  catch (e) { return body.replaceChildren(h('div', { class: 'empty' }, e.message)); }
  const t = o.totals;
  const max = Math.max(1, ...o.daily.map((d) => d.matches));
  const results = h('div', { class: 'stack' });
  const q = h('input', { class: 'in', placeholder: 'Имя, @username или Telegram ID', maxlength: '40' });
  async function search() {
    try {
      const rows = await api.get('/admin/players?q=' + encodeURIComponent(q.value.trim()));
      results.replaceChildren(...(rows.length ? rows.map(playerRow) : [h('div', { class: 'empty' }, 'Не найдено')]));
    } catch (e) { toast(e.message, 'err'); }
  }
  function playerRow(p) {
    return h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, p.first_name, p.username ? ` @${p.username}` : '', p.banned ? h('span', { class: 'neg', style: { marginLeft: '8px' } }, 'БАН') : null),
      h('div', { class: 'isub' }, `${p.telegram_id} · ${p.rank} ${p.rating} · УР. ${p.level} · ${fmt(p.dark_tokens)} DT`)),
      h('button', { class: 'btn sm ghost', onclick: () => manage(p) }, 'Управление'));
  }
  async function manage(p) {
    const stats = h('div',{class:'stack'},'Загрузка статистики…');
    const reason = h('input', { class: 'in', placeholder: 'Причина (обязательно для токенов)', maxlength: '200' });
    const amt = h('input', { class: 'in', placeholder: 'Токены (+/−)', inputmode: 'numeric' });
    const done = async (fn) => { try { await fn(); toast('Готово', 'ok'); close(); search(); } catch (e) { toast(e.message, 'err'); } };
    const close = openSheet(h('div', { class: 'stack' }, h('h2', {}, p.first_name), h('div', { class: 'sub mono' }, p.telegram_id), stats, reason, amt,
      h('button', { class: 'btn', onclick: () => done(() => api.post(`/admin/players/${p.telegram_id}/grant`, { tokens: parseInt(amt.value, 10), reason: reason.value })) }, 'Начислить / списать токены'),
      h('button', { class: p.banned ? 'btn ghost' : 'btn danger', onclick: () => done(() => api.post(`/admin/players/${p.telegram_id}/ban`, { banned: !p.banned, reason: reason.value })) }, p.banned ? 'Разблокировать' : 'Заблокировать')));
    try {
      const rows=await api.get(`/admin/players/${p.telegram_id}/stats`);
      stats.replaceChildren(...(rows.length?rows.map((row)=>h('p',{class:'sub'},`${row.name} · ${row.plays} матчей · ${row.wins} побед · ${row.best_score} рекорд`)):[h('p',{class:'sub'},'Матчей пока нет.')]));
    } catch(error){stats.textContent=error.message;}
  }
  const bt = h('input', { class: 'in', placeholder: 'Заголовок', maxlength: '80' });
  const bb = h('input', { class: 'in', placeholder: 'Текст уведомления для всех игроков', maxlength: '300' });
  body.replaceChildren(
    h('div', { class: 'kpi' }, [['Игроков', t.players], ['Активны 24ч', t.active24h], ['Активны 7д', t.active7d], ['Активны 30д',t.active30d], ['Новые за 24ч',t.new24h], ['Матч, среднее в сек.',t.average_seconds], ['Заблокировано', t.banned], ['Матчей', t.matches], ['Матчей 24ч', t.matches24h], ['Токенов в обороте', t.tokens_in_circulation], ['Отклонено 24ч', t.rejected24h]].map(([k, v]) => h('div', {}, h('b', {}, fmt(v)), h('span', {}, k)))),
    h('p',{class:'sub'},o.health?`Сервер и PostgreSQL доступны · ${fmt(o.health.uptime)} с работы`:''),
    h('h3', {}, 'Матчи за 7 дней'), h('div', { class: 'card' }, h('div', { class: 'spark' }, o.daily.map((d) => h('i', { style: { height: Math.max(4, (d.matches / max) * 100) + '%' }, title: `${d.day}: ${d.matches}` }))),
      h('div', { class: 'row between sub mono', style: { marginTop: '6px' } }, h('span', {}, o.daily[0].day.slice(5)), h('span', {}, o.daily[o.daily.length - 1].day.slice(5)))),
    h('h3', {}, 'По играм'), ...o.perGame.map((g) => h('div', { class: 'item' }, h('div', { class: 'grow iname' }, g.name), h('div', { class: 'isub' }, `${g.plays} игр · ср. ${fmt(g.avg_score)} · рекорд ${fmt(g.best)}`))),
    h('h3', {}, 'Игроки'), h('div', { class: 'row' }, q, h('button', { class: 'btn', onclick: search }, 'Найти')), results,
    h('h3', {}, 'Рассылка'), h('div', { class: 'card stack' }, bt, bb, h('button', { class: 'btn', onclick: async () => {
      try { const r = await api.post('/admin/broadcast', { title: bt.value, body: bb.value }); toast(`Отправлено: ${r.recipients}`, 'ok'); bt.value = bb.value = ''; } catch (e) { toast(e.message, 'err'); }
    } }, 'Отправить всем')),
    h('h3', {}, 'Отклонённые сессии'), ...(o.rejected.length ? o.rejected.map((r) => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, r.first_name, r.username ? ` @${r.username}` : ''), h('div', { class: 'isub' }, `${r.game} · ${r.reject_reason}`)), h('span', { class: 'isub' }, timeAgo(r.finished_at)))) : [h('div', { class: 'empty' }, 'Нет')]),
    h('h3', {}, 'Последние матчи'), ...o.recent.map((m) => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, m.first_name), h('div', { class: 'isub' }, `${m.game} · ${timeAgo(m.played_at)}`)), h('div', { class: 'val' }, fmt(m.score)))),
    h('h3', {}, 'Журнал действий'), ...(audit.length ? audit.map((a) => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, a.action), h('div', { class: 'isub' }, `${a.admin_id} → ${a.target_id || '—'}`)), h('span', { class: 'isub' }, timeAgo(a.created_at)))) : [h('div', { class: 'empty' }, 'Пока пусто')]));
  search();
}
