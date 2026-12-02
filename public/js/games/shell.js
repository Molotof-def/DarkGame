import { api, tg } from '../api.js';
import { h, $, icon, toast, haptic, countUp, rankChip, fmt } from '../ui.js';
import { confetti } from '../fx.js';
import { openSettings } from '../views/settings.js';
import { sfx } from '../settings.js';

export const GAME_META = {
  neon_runner:    { name: 'NEON RUNNER',    color: '#22e5ff', icon: 'runner',  how: 'Свайпай влево и вправо или жми ←/→ (A/D), чтобы менять полосу. Собирай монеты в серию — комбо множит очки. Один удар — и забег окончен, щит спасает один раз.', load: () => import('./runner.js') },
  cipher_zero:    { name: 'CIPHER ZERO',    color: '#9d4dff', icon: 'cipher',  how: 'Угадай секретный код из 4 разных цифр за 8 попыток. Голубая точка — цифра на своём месте, фиолетовая — цифра есть, но стоит иначе.', load: () => import('./cipher.js') },
  rift_navigator: { name: 'RIFT NAVIGATOR', color: '#3dff9a', icon: 'rift',    how: 'Пройди три лабиринта в тумане разлома от верхнего левого угла до выхода. Двигайся стрелками, WASD, свайпами или кнопками. Чем короче путь и быстрее время — тем больше очков.', load: () => import('./rift.js') },
  reactor_core:   { name: 'REACTOR CORE',   color: '#ff4fa3', icon: 'reactor', how: 'Нажми в момент, когда стрелка проходит через зелёную зону. 12 раундов, 3 жизни. Чем точнее попадание — тем больше очков, серия попаданий усиливает множитель.', load: () => import('./reactor.js') },
  signal_weaver:  { name: 'SIGNAL WEAVER',  color: '#ffc94d', icon: 'weaver',  how: 'Нажимай на узлы, чтобы поворачивать их по часовой стрелке, и соедини источник слева с приёмником справа. Три уровня, чем меньше ходов — тем лучше.', load: () => import('./weaver.js') },
  pulse_echo:     { name: 'PULSE ECHO',     color: '#d946ef', icon: 'pulse',   how: 'Ноты летят вниз по четырём дорожкам. Нажимай на дорожку (или клавиши D F J K), когда нота касается линии. Чем точнее — тем больше очков; серия точных ударов растит множитель, лишние нажатия снимают очки.', load: () => import('./pulse.js') },
  phase_lock:     { name: 'PHASE LOCK',     color: '#4da3ff', icon: 'lock',    how: 'Крути диск и жми «ЗОНД» — сервер скажет, насколько ты близко к секретному углу (тепло-холодно). Зондов всего 10. Найди угол и нажми «ЗАМКНУТЬ» (допуск ±8°). Три замка, на каждый по 2 попытки.', load: () => import('./lock.js') },
  void_drift:     { name: 'VOID DRIFT',     color: '#ff5d5d', icon: 'drift',   how: 'Веди корабль пальцем (или стрелками / WASD) — он движется по инерции. Уворачивайся от метеоров, лови голубую энергию и пролетай впритык к камням ради бонуса. Один удар — конец полёта.', load: () => import('./drift.js') },
  orbit_strike:   { name: 'ORBIT STRIKE',   color: '#ff9f1c', icon: 'orbit',   how: 'Гравитационная рогатка: потяни от зонда назад (или используй ползунки угла и силы) и отпусти — планеты будут искривлять траекторию. Попади в портал, собирая звёзды. Четыре уровня, по 3 выстрела на каждый; чёрные дыры уничтожают зонд.', load: () => import('./orbit.js') },
  chain_blast:    { name: 'CHAIN BLAST',    color: '#ffe14d', icon: 'chain',   how: 'Выбери два узла и взорви их: каждый узел в радиусе взрыва детонирует следом. Подбери пару так, чтобы цепь вышла как можно длиннее. Три уровня, сервер сравнивает твой выбор с оптимальным.', load: () => import('./chain.js') },
};

let active = null;

export async function playGame(gameId, { onExit } = {}) {
  if (active) return;
  const meta = GAME_META[gameId];
  if (!meta) return;
  const root = $('#gameRoot');
  const scoreEl = h('div', { class: 'score mono' }, '0');
  const subEl = h('span', {}, '');
  const body = h('div', { class: 'game-body' });
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Выйти', onclick: () => requestExit() }, icon('close'));
  const pauseBtn = h('button', { class: 'icon-btn hidden', 'aria-label': 'Пауза', onclick: () => setPaused(true) }, icon('pause'));
  const screen = h('div', { class: 'game', style: { '--gc': meta.color } },
    h('div', { class: 'game-top' }, closeBtn, h('div', { class: 'gt' }, h('b', {}, meta.name), subEl), pauseBtn, scoreEl), body);
  root.append(screen);
  document.body.style.overflow = 'hidden';
  if (tg) { try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (_) {} }

  const st = { session: null, cleanup: null, finished: false, exiting: false, started: false, pauseHook: null };
  active = st;
  let paused = false, pauseMenu = null, queue = Promise.resolve();

  // ── pause: freezes the game, tells the server (so time bonuses stay fair), blocks keyboard input ──
  const blockKeys = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setPaused(false); return; }
    if (e.target && e.target.closest && e.target.closest('.sheet')) return;
    e.stopPropagation();
  };
  const serverPause = (type) => {
    if (!st.session || st.finished) return;
    queue = queue.then(() => api.post(`/games/${st.session}/action`, { type }).catch(() => {}));
  };
  function setPaused(p, quiet) {
    if (p === paused || !st.started || st.finished || st.exiting) return;
    paused = p;
    if (st.pauseHook) { try { st.pauseHook(p); } catch (_) {} }
    serverPause(p ? 'pause' : 'resume');
    if (p) {
      window.addEventListener('keydown', blockKeys, true);
      sfx('pause');
      if (!quiet) showPauseMenu();
    } else {
      window.removeEventListener('keydown', blockKeys, true);
      if (pauseMenu) { pauseMenu.remove(); pauseMenu = null; }
    }
  }
  function showPauseMenu() {
    if (pauseMenu) return;
    pauseMenu = h('div', { class: 'result pausebox' }, h('div', { class: 'rcard' },
      h('div', { class: 'verdict', style: { color: 'var(--cyan)' } }, 'ИГРА НА ПАУЗЕ'),
      h('h2', {}, meta.name),
      h('p', { class: 'sub' }, 'Время на паузе не засчитывается в матч.'),
      h('button', { class: 'btn block', onclick: () => setPaused(false) }, icon('play'), 'Продолжить'),
      h('button', { class: 'btn ghost block', onclick: () => openSettings() }, icon('gear'), 'Настройки'),
      h('button', { class: 'btn danger block', onclick: () => requestExit() }, 'Выйти из матча')));
    screen.append(pauseMenu);
  }
  const onVis = () => { if (document.hidden) setPaused(true); };
  document.addEventListener('visibilitychange', onVis);
  const listenersOff = () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('keydown', blockKeys, true); };
  const onEsc = (e) => { if (e.key === 'Escape' && st.started && !paused && !st.finished) setPaused(true); };
  window.addEventListener('keydown', onEsc);

  function teardown() {
    listenersOff(); window.removeEventListener('keydown', onEsc);
    if (st.cleanup) { try { st.cleanup(); } catch (_) {} st.cleanup = null; }
    screen.remove();
    document.body.style.overflow = '';
    if (tg) { try { tg.enableVerticalSwipes && tg.enableVerticalSwipes(); tg.BackButton?.offClick(requestExit); tg.BackButton?.hide(); } catch (_) {} }
    active = null;
  }
  async function exit() {
    if (st.exiting) return;
    st.exiting = true;
    if (st.session && !st.finished) { try { await api.post(`/games/${st.session}/action`, { type: 'forfeit' }); } catch (_) {} }
    teardown();
    if (onExit) onExit();
  }
  function requestExit() {
    if (st.finished || !st.session || !st.started) return exit();
    if (!paused) setPaused(true, true);
    if (pauseMenu) { pauseMenu.remove(); pauseMenu = null; }
    showConfirm(() => exit(), () => setPaused(false));
  }
  function showConfirm(yes, no) {
    const box = h('div', { class: 'result' }, h('div', { class: 'rcard' },
      h('h2', {}, 'Выйти из матча?'),
      h('p', { class: 'sub', style: { margin: '8px 0 16px' } }, 'Прогресс матча не засчитается.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost grow', onclick: () => { box.remove(); no(); } }, 'Продолжить'),
        h('button', { class: 'btn danger grow', onclick: () => { box.remove(); yes(); } }, 'Выйти'))));
    screen.append(box);
  }
  if (tg && tg.BackButton) { try { tg.BackButton.show(); tg.BackButton.onClick(requestExit); } catch (_) {} }

  async function start() {
    body.replaceChildren(h('div', { class: 'center-msg' }, h('div', { class: 'sub' }, 'Подключение к серверу…')));
    let s;
    try { s = await api.post('/games/start', { game: gameId }); }
    catch (e) { body.replaceChildren(errBox(e.message, () => start(), () => exit())); return; }
    if (st.exiting) { api.post(`/games/${s.sessionId}/action`, { type:'forfeit' }).catch(() => {}); return; }
    st.session = s.sessionId; st.finished = false; st.started = false;
    const mod = await meta.load();
    if (st.exiting) return;
    body.replaceChildren();
    const countdown = async () => {
      for (const n of ['3', '2', '1']) {
        const el = h('div', { class: 'countdown' }, h('b', {}, n));
        body.append(el); haptic('light');
        await new Promise((r) => setTimeout(r, 750)); el.remove();
      }
    };
    const stage = h('div', { style: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, position: 'relative' } });
    const howto = h('div', { class: 'howto' },
      h('div', { class: 'gicon', style: { '--gc': meta.color } }, icon(meta.icon)),
      h('h2', {}, meta.name), h('p', {}, meta.how),
      h('button', { class: 'btn', onclick: async () => { howto.remove(); await countdown(); begin(); } }, icon('play'), 'Начать'));
    body.append(stage, howto);

    const ctx = {
      config: s.config, root: stage, meta,
      setScore: (n) => { scoreEl.textContent = fmt(n); },
      setSub: (t) => { subEl.textContent = t; },
      haptic,
      act: async (payload) => {
        const j = await api.post(`/games/${st.session}/action`, payload);
        if (j && j.score !== undefined && j.rank) { st.finished = true; pauseBtn.classList.add('hidden'); setTimeout(() => showResult(j), ctx.resultDelay || 700); }
        return j;
      },
      fail: (message) => { st.finished = true; pauseBtn.classList.add('hidden'); stage.append(errBox(message, () => { start(); }, () => exit())); },
      onPause: (fn) => { st.pauseHook = fn; },
    };
    let began = false;
    function begin() { if (began || st.exiting) return; began = true; st.started = true; pauseBtn.classList.remove('hidden'); st.cleanup = mod.mount(ctx) || null; }
  }

  function showResult(r) {
    const verdict = r.won ? 'ПОБЕДА' : 'МАТЧ ЗАВЕРШЁН';
    const big = h('div', { class: 'big' }, '0');
    const card = h('div', { class: 'rcard' },
      h('div', { class: 'verdict ' + (r.won ? 'win' : ''), style: { color: r.won ? 'var(--green)' : 'var(--muted)' } }, verdict),
      big,
      r.practice ? h('div',{class:'sub'},'Тренировочный матч · без наград') : r.personalBest ? h('div', { class: 'pill gd' }, 'НОВЫЙ РЕКОРД') : h('div', { class: 'sub' }, 'очков'),
      h('div', { class: 'rgrid' },
        h('div', {}, h('b', { style: { color: 'var(--purple)' } }, '+' + r.xp), h('span', {}, 'EXP')),
        h('div', {}, h('b', { style: { color: 'var(--cyan)' } }, '+' + r.tokens), h('span', {}, 'DT')),
        h('div', {}, h('b', { class: r.ratingDelta >= 0 ? 'pos' : 'neg' }, (r.ratingDelta >= 0 ? '+' : '') + r.ratingDelta), h('span', {}, 'РЕЙТИНГ'))),
      h('div', { class: 'row between', style: { justifyContent: 'center', gap: '10px' } }, rankChip(r.rank), h('span', { class: 'sub mono' }, `${r.rating} · УР. ${r.level}`)),
      r.promoted ? h('div', { class: 'unlock' }, '▲ Повышение ранга: ' + r.rank) : null,
      r.levelUp ? h('div', { class: 'unlock' }, '★ Новый уровень: ' + r.level) : null,
      r.tokensCapped ? h('div', { class: 'sub', style: { marginTop: '8px' } }, 'Достигнут дневной лимит токенов за матчи') : null,
      (r.achievements || []).map((a) => h('div', { class: 'unlock' }, '◆ ' + a.title, h('span', { class: 'pill gd', style: { marginLeft: 'auto' } }, '+' + a.tokens + ' DT'))),
      (r.missions || []).map((m) => h('div', { class: 'unlock', style: { borderColor: 'rgba(34,229,255,.4)', background: 'rgba(34,229,255,.07)' } }, '✓ Миссия: ' + m.title)),
      h('div', { class: 'row', style: { marginTop: '18px' } },
        h('button', { class: 'btn ghost grow', onclick: () => exit() }, 'К играм'),
        h('button', { class: 'btn grow', onclick: () => { exitSilently(); playGame(gameId, { onExit }); } }, 'Ещё раз')));
    screen.append(h('div', { class: 'result' }, card));
    countUp(big, r.score, 1000);
    haptic(r.won ? 'success' : 'warning');
    if (r.won || r.personalBest) confetti({ count: r.levelUp || r.promoted ? 180 : 110 });
    if (r.levelUp || r.promoted) setTimeout(() => confetti({ colors: ['#ffc94d', '#fff1b8', '#ff4fa3'], count: 120, y: 0.5 }), 500);
    window.dispatchEvent(new CustomEvent('dg:refresh'));
  }
  function exitSilently() {
    listenersOff(); window.removeEventListener('keydown', onEsc);
    if (st.cleanup) { try { st.cleanup(); } catch (_) {} st.cleanup = null; }
    screen.remove(); document.body.style.overflow = ''; active = null;
    if (tg && tg.BackButton) { try { tg.BackButton.offClick(requestExit); tg.BackButton.hide(); tg.enableVerticalSwipes?.(); } catch (_) {} }
    window.dispatchEvent(new CustomEvent('dg:refresh'));
  }
  start();
}

function errBox(msg, retry, close) {
  return h('div', { class: 'howto' }, h('h2', {}, 'Не удалось'), h('p', {}, msg),
    h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: close }, 'Закрыть'), h('button', { class: 'btn', onclick: retry }, 'Повторить')));
}
