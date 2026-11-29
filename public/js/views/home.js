import { h, icon, avatar, rankChip, bar, fmt, toast, skeletons } from '../ui.js';
import { api } from '../api.js';
import { playGame, GAME_META } from '../games/shell.js';
import { state, refreshMe } from '../state.js';

export async function home(root) {
  const me = state.me;
  const need = me.xpNeed || 1;
  const hero = h('section', { class: 'hero' },
    h('div', { class: 'eyebrow' }, 'Сезон 01 · Пробуждение'),
    h('h1', {}, 'ТВОЯ ИГРА.', h('br'), h('em', {}, 'ТВОИ ПРАВИЛА.')),
    h('div', { class: 'row' }, avatar(me, 60),
      h('div', { class: 'grow' }, h('div', { class: 'row', style: { gap: '8px' } }, h('b', {}, me.name), rankChip(me.rank)),
        h('div', { class: 'sub mono', style: { margin: '4px 0 6px' } }, `УРОВЕНЬ ${me.level} · ${fmt(me.xp)} / ${fmt(need)} EXP`), bar(me.level >= 100 ? 100 : (me.xp / need) * 100))),
    h('div', { class: 'hero-meta' },
      h('div', { class: 'stat' }, h('b', { class: 'mono' }, fmt(me.rating)), h('span', {}, 'Рейтинг')),
      h('div', { class: 'stat' }, h('b', { class: 'mono' }, fmt(me.tokens)), h('span', {}, 'DarkToken')),
      h('div', { class: 'stat' }, h('b', { class: 'mono' }, `${me.streak} дн`), h('span', {}, 'Серия'))));
  const list = h('div', { class: 'games' }, skeletons(3));
  root.append(hero,
    h('h3', {}, 'Выбери испытание · 10 игр'), list);
  let stats = null;
  try { stats = await api.get('/stats'); } catch (_) { /* cards still work */ }
  list.replaceChildren(...Object.keys(GAME_META).map((id, i) => {
    const m = GAME_META[id];
    const gs = stats && stats.byGame.find((x) => x.game === id);
    return h('button', { class: 'gcard', style: { '--gc': m.color, '--gbg': `radial-gradient(120% 120% at 100% 0%, ${m.color}33, transparent 60%), linear-gradient(180deg,#14141d,#0b0b11)`, animationDelay: i * 60 + 'ms' }, onclick: () => playGame(id, { onExit: refreshMe }) },
      h('div', { class: 'row between', style: { alignItems: 'flex-start' } }, h('div', { class: 'gicon' }, icon(m.icon)), h('span', { class: 'pill' }, gs ? `${gs.plays} игр` : 'НОВАЯ')),
      h('div', {}, h('h2', {}, m.name), h('p', {}, taglines[id])),
      h('div', { class: 'gfoot' }, h('div', { class: 'gbest' }, 'РЕКОРД', h('b', {}, gs && gs.best ? fmt(gs.best) : '—')), h('span', { class: 'play' }, icon('play'))));
  }));
}
const taglines = {
  neon_runner: 'Три полосы. Ноль права на ошибку.',
  cipher_zero: 'Взломай код за 8 попыток.',
  rift_navigator: 'Три лабиринта в тумане разлома.',
  reactor_core: 'Поймай ядро в идеальный момент.',
  signal_weaver: 'Поверни узлы и верни энергию.',
  pulse_echo: 'Ритм-игра: лови удары в такт.',
  phase_lock: 'Вскрой замок по сигналу «тепло-холодно».',
  void_drift: 'Дрейфуй сквозь метеоры и лови энергию.',
  chain_blast: 'Подожги два узла — получи цепную реакцию.',
  orbit_strike: 'Гравитационная рогатка: запусти зонд в портал.',
};
