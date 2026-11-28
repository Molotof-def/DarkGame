import { h, icon, bar, fmt, toast, haptic, countdown, skeletons } from '../ui.js';
import { api } from '../api.js';
import { refreshMe } from '../state.js';

export async function missions(root) {
  const calBox = h('div', { class: 'card' }, skeletons(1));
  const dBox = h('div', { class: 'stack' }, skeletons(3));
  const wBox = h('div', { class: 'stack' }, skeletons(3));
  const dHead = h('span', { class: 'pill' }, ''), wHead = h('span', { class: 'pill' }, '');
  root.append(
    h('div', { class: 'row between' }, h('div', {}, h('div', { class: 'eyebrow' }, 'Награды'), h('h2', {}, 'Миссии и календарь'))),
    h('h3', {}, 'Календарь наград'), calBox,
    h('div', { class: 'row between' }, h('h3', {}, 'Ежедневные миссии'), dHead), dBox,
    h('div', { class: 'row between' }, h('h3', {}, 'Недельные миссии'), wHead), wBox);

  async function load() {
    const [cal, ms] = await Promise.all([api.get('/calendar'), api.get('/missions')]);
    drawCal(cal); drawMissions(ms);
  }
  function drawCal(c) {
    const cycle = h('div', { class: 'cal' }, c.cycle.map((d) => h('div', { class: `cday ${d.state} ${d.day === 7 ? 'big' : ''}` },
      h('small', {}, `ДЕНЬ ${d.day}`), h('b', {}, d.state === 'claimed' ? '✓' : '+' + d.tokens), h('small', {}, d.state === 'claimed' ? 'ПОЛУЧЕНО' : `${d.xp} EXP`))));
    const btn = h('button', { class: 'btn block', disabled: c.claimedToday, onclick: async (e) => {
      e.target.disabled = true;
      try { const r = await api.post('/calendar/claim'); haptic('success'); toast(`День ${r.day}: +${r.tokens} DT, +${r.xp} EXP`, 'ok'); await refreshMe(); await load(); }
      catch (err) { toast(err.message, 'err'); await load(); }
    } }, icon('gift'), c.claimedToday ? `Получено · следующая через ${countdown(c.resetsAt)}` : 'Забрать награду дня');
    const first = new Date(Date.UTC(c.month.year, c.month.month - 1, 1)).getUTCDay();
    const offset = (first + 6) % 7;
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(h('span', { style: { visibility: 'hidden' } }));
    const todayN = Number(c.today.slice(8));
    for (let d = 1; d <= c.month.daysInMonth; d++) cells.push(h('span', { class: c.month.claimed.includes(d) ? 'c' : d === todayN ? 't' : '' }, String(d)));
    calBox.replaceChildren(
      h('div', { class: 'row between', style: { marginBottom: '12px' } }, h('span', { class: 'pill cy' }, `Серия: ${c.streak} дн`), h('span', { class: 'sub' }, 'Пропуск дня сбрасывает серию')),
      cycle, h('div', { style: { height: '12px' } }), btn,
      h('div', { class: 'sub mono', style: { margin: '14px 0 0', letterSpacing: '.1em' } }, 'ОТМЕТКИ ЭТОГО МЕСЯЦА'), h('div', { class: 'mgrid' }, cells));
  }
  function card(m) {
    const pct = (m.progress / m.target) * 100;
    return h('div', { class: `mission ${m.claimed ? 'done' : m.claimable ? 'claimable' : ''}` },
      h('div', { class: 'row between' }, h('div', { class: 'grow' }, h('div', { class: 'iname' }, m.title), h('div', { class: 'isub' }, m.desc)),
        h('div', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'pill cy' }, `+${m.tokens} DT`), h('span', { class: 'pill pu' }, `+${m.xp} XP`))),
      bar(pct),
      h('div', { class: 'row between' }, h('span', { class: 'sub mono' }, `${fmt(m.progress)} / ${fmt(m.target)}`),
        m.claimed ? h('span', { class: 'pill', style: { color: 'var(--green)' } }, '✓ ПОЛУЧЕНО')
          : h('button', { class: 'btn sm', disabled: !m.claimable, onclick: async (e) => {
            e.target.disabled = true;
            try { const r = await api.post('/missions/claim', { id: m.id }); haptic('success'); toast(`+${r.tokens} DT, +${r.xp} EXP`, 'ok'); await refreshMe(); await load(); }
            catch (err) { toast(err.message, 'err'); await load(); }
          } }, 'Забрать')));
  }
  function drawMissions(ms) {
    dBox.replaceChildren(...ms.daily.items.map(card)); wBox.replaceChildren(...ms.weekly.items.map(card));
    dHead.textContent = 'сброс через ' + countdown(ms.daily.resetsAt); wHead.textContent = 'сброс через ' + countdown(ms.weekly.resetsAt);
  }
  try { await load(); } catch (e) { toast(e.message, 'err'); }
}
