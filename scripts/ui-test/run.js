'use strict';
// Headless-browser test: plays all five games against the mock API and walks every screen.
// usage: PLAYWRIGHT_MODULE=/path/to/playwright node scripts/ui-test/run.js
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const PORT = 4173, URL = `http://localhost:${PORT}`;
const shots = process.env.SHOTS || path.join(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ok  ', m); else { fails++; console.error('  FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = spawn('node', [path.join(__dirname, 'mock-server.js')], { env: { ...process.env, PORT }, stdio: 'inherit' });
  await sleep(800);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route(/telegram\.org|fonts\.googleapis|fonts\.gstatic/, (r) => r.abort());
  const debug = async () => (await fetch(URL + '/__debug')).json();
  const startCfg = {};
  page.on('response', async (r) => { if (r.url().endsWith('/api/games/start')) { try { const j = await r.json(); startCfg[j.game] = j; } catch (_) {} } });

  await page.goto(URL);
  await page.waitForSelector('.gcard');
  ok((await page.locator('.gcard').count()) === 10, 'home shows 10 game cards');
  ok(/УРОВЕНЬ 1/.test(await page.locator('.hero').innerText()), 'hero shows level');
  await page.screenshot({ path: shots + '/01-home.png' });

  const openGame = async (name) => {
    await page.locator('.gcard', { hasText: name }).click();
    await page.waitForSelector('.howto .btn');
    await page.locator('.howto .btn', { hasText: 'Начать' }).click();
    await sleep(2600); // 3-2-1 countdown
  };
  const waitResult = async (to = 60000) => { await page.waitForSelector('.rcard', { timeout: to }); return page.locator('.rcard').innerText(); };
  const closeResult = async () => { await page.locator('.rcard .btn', { hasText: 'К играм' }).click(); await page.waitForSelector('.gcard'); };

  // ── CIPHER ZERO ──
  await openGame('CIPHER ZERO');
  await page.keyboard.type('0123'); await page.keyboard.press('Enter');
  await page.waitForSelector('.hrow');
  ok((await page.locator('.hrow').count()) === 1, 'cipher: first guess recorded with feedback');
  await page.screenshot({ path: shots + '/02-cipher.png' });
  for (const g of ['4567', '8901', '2345', '6789', '1357', '2468', '9876']) { await page.keyboard.type(g); await page.keyboard.press('Enter'); await sleep(250); }
  let txt = await waitResult(8000);
  ok(/МАТЧ ЗАВЕРШЁН|ПОБЕДА/.test(txt) && /EXP/.test(txt), 'cipher: result screen after 8 attempts');
  await page.screenshot({ path: shots + '/03-cipher-result.png' });
  await closeResult();

  // ── RIFT NAVIGATOR ──
  await openGame('RIFT NAVIGATOR');
  await sleep(300);
  const rcfg = startCfg.rift_navigator.config.stages;
  const bit = { U: 1, R: 2, D: 4, L: 8 }, key = { U: 'ArrowUp', R: 'ArrowRight', D: 'ArrowDown', L: 'ArrowLeft' }, st = { U: [-1, 0], R: [0, 1], D: [1, 0], L: [0, -1] };
  const bfs = ({ n, cells }) => { const prev = new Array(n * n).fill(null), seen = new Set([0]), q = [0]; while (q.length) { const c = q.shift(); for (const k of 'UDLR') { if (!(cells[c] & bit[k])) continue; const nx = (Math.floor(c / n) + st[k][0]) * n + (c % n) + st[k][1]; if (!seen.has(nx)) { seen.add(nx); prev[nx] = [c, k]; q.push(nx); } } } let c = n * n - 1, out = []; while (c) { out.unshift(prev[c][1]); c = prev[c][0]; } return out; };
  await page.screenshot({ path: shots + '/04-rift.png' });
  for (const stage of rcfg) for (const k of bfs(stage)) { await page.keyboard.press(key[k]); await sleep(70); }
  txt = await waitResult(8000);
  ok(/ПОБЕДА/.test(txt), 'rift: three mazes solved via keyboard → victory');
  await closeResult();

  // ── SIGNAL WEAVER ──
  await openGame('SIGNAL WEAVER');
  await sleep(300);
  await page.screenshot({ path: shots + '/05-weaver.png' });
  const sess = (await debug()).sessions.filter((s) => s.game === 'signal_weaver').pop();
  for (let i = 0; i < sess.state.stages.length; i++) {
    const s = sess.state.stages[i];
    await page.waitForFunction((n) => document.querySelectorAll('.tile').length === n * n, s.n);
    const tiles = page.locator('.tile');
    for (let k = 0; k < s.n * s.n; k++) {
      if (s.types[k] === 'X') continue;
      const times = (s.solved[k] - s.rots[k] + 4) % 4;
      for (let t = 0; t < times; t++) {
        if (await page.locator('.wgrid[data-cleared]').count()) break;
        await tiles.nth(k).click(); await sleep(40);
      }
      if (await page.locator('.wgrid[data-cleared]').count()) break;
    }
    await sleep(900);
  }
  txt = await waitResult(8000);
  ok(/ПОБЕДА/.test(txt), 'weaver: three puzzles solved by tapping → victory');
  await page.screenshot({ path: shots + '/06-weaver-result.png' });
  await closeResult();

  // ── REACTOR CORE ──
  await openGame('REACTOR CORE');
  await page.screenshot({ path: shots + '/07-reactor.png' });
  const t0 = Date.now();
  while (Date.now() - t0 < 90000 && !(await page.locator('.rcard').count())) { await page.keyboard.press('Space'); await sleep(420); }
  txt = await waitResult(5000);
  ok(/EXP/.test(txt), 'reactor: match finishes and server validates tap times');
  await closeResult();

  // ── NEON RUNNER ──
  await openGame('NEON RUNNER');
  await sleep(1200);
  await page.screenshot({ path: shots + '/08-runner.png' });
  const r0 = Date.now(); let i = 0;
  while (Date.now() - r0 < 60000 && !(await page.locator('.rcard').count())) { await page.keyboard.press(i++ % 2 ? 'ArrowLeft' : 'ArrowRight'); await sleep(350); }
  txt = await waitResult(5000);
  ok(/EXP/.test(txt), 'runner: crash → claim accepted → result screen');
  await page.screenshot({ path: shots + '/09-runner-result.png' });
  await closeResult();


  // ── PULSE ECHO ──
  await openGame('PULSE ECHO');
  await page.screenshot({ path: shots + '/15-pulse.png' });
  const p0 = Date.now(); let pi = 0;
  while (Date.now() - p0 < 60000 && !(await page.locator('.rcard').count())) { await page.keyboard.press('dfjk'[pi++ % 4]); await sleep(260); }
  txt = await waitResult(8000);
  ok(/EXP/.test(txt), 'pulse echo: song finishes, taps judged by the server');
  await closeResult();

  // ── PHASE LOCK ──
  await openGame('PHASE LOCK');
  const lsess = (await debug()).sessions.filter((x) => x.game === 'phase_lock').pop();
  await page.locator('input.slider').fill(String((lsess.state.secrets[0] + 50) % 360));
  await page.locator('.btn', { hasText: 'ЗОНД' }).click(); await sleep(500);
  ok(/сигнал \d+%/.test(await page.locator('.dialwrap').innerText()), 'phase lock: probe returns a signal reading');
  await page.screenshot({ path: shots + '/16-lock.png' });
  for (let i = 0; i < 3; i++) {
    await page.locator('input.slider').fill(String(lsess.state.secrets[i]));
    await page.locator('.btn', { hasText: 'ЗАМКНУТЬ' }).click(); await sleep(900);
  }
  txt = await waitResult(8000);
  ok(/ПОБЕДА/.test(txt), 'phase lock: three locks cracked → victory');
  await closeResult();

  // ── CHAIN BLAST ──
  await openGame('CHAIN BLAST');
  const csess = (await debug()).sessions.filter((x) => x.game === 'chain_blast').pop();
  const Gm = require('../../server/lib/games');
  await page.screenshot({ path: shots + '/17-chain.png' });
  for (let i = 0; i < csess.state.levels.length; i++) {
    const lv = csess.state.levels[i];
    let best = null, bs = -1;
    for (let a = 0; a < lv.nodes.length; a++) for (let b = a + 1; b < lv.nodes.length; b++) { const n = Gm.chainReach(lv.nodes, [a, b]).size; if (n > bs) { bs = n; best = [a, b]; } }
    const cv = page.locator('.game canvas'); const bb = await cv.boundingBox();
    const size = Math.min(bb.width, bb.height) - 20, ox = (bb.width - size) / 2, oy = (bb.height - size) / 2;
    for (const idx of best) { await page.mouse.click(bb.x + ox + lv.nodes[idx].x * size, bb.y + oy + lv.nodes[idx].y * size); await sleep(150); }
    await page.locator('.btn', { hasText: 'ВЗОРВАТЬ' }).click();
    await sleep(800); if (i === 0) await page.screenshot({ path: shots + '/18-chain-boom.png' });
    if (i + 1 < csess.state.levels.length) await page.waitForFunction((n) => document.querySelector('.game-top .gt span').textContent.includes('Уровень ' + n), i + 2, { timeout: 15000 });
  }
  txt = await waitResult(15000);
  ok(/ПОБЕДА/.test(txt), 'chain blast: optimal chains on 3 levels → victory');
  await closeResult();

  // ── VOID DRIFT ──
  await openGame('VOID DRIFT');
  await page.screenshot({ path: shots + '/19-drift.png' });
  const d0 = Date.now(); let di = 0;
  while (Date.now() - d0 < 80000 && !(await page.locator('.rcard').count())) { await page.keyboard.press(di++ % 2 ? 'ArrowLeft' : 'ArrowRight'); await sleep(300); }
  txt = await waitResult(8000);
  ok(/EXP/.test(txt), 'void drift: crash → claim accepted → result screen');
  await closeResult();

  // ── ORBIT STRIKE ──
  await openGame('ORBIT STRIKE');
  const osess = (await debug()).sessions.filter((x) => x.game === 'orbit_strike').pop();
  const O = require('../../server/lib/orbit');
  await page.screenshot({ path: shots + '/20-orbit.png' });
  for (let i = 0; i < osess.state.levels.length; i++) {
    const lv = osess.state.levels[i]; let sol = null;
    for (const a of O.ANGLES) { for (const p of O.POWERS) { const v = O.aim(a, p); if (O.simulate(lv, v[0], v[1]).end === 'hit') { sol = [a, p]; break; } } if (sol) break; }
    await page.locator('input[aria-label="Угол"]').fill(String(sol[0]));
    await page.locator('input[aria-label="Сила"]').fill(String(sol[1]));
    await sleep(200);
    if (i === 0) await page.screenshot({ path: shots + '/21-orbit-aim.png' });
    await page.locator('.btn', { hasText: 'ЗАПУСК' }).click();
    if (i + 1 < osess.state.levels.length) await page.waitForFunction((n) => document.querySelector('.game-top .gt span').textContent.includes('Уровень ' + n), i + 2, { timeout: 25000 });
  }
  txt = await waitResult(25000);
  ok(/ПОБЕДА/.test(txt), 'orbit strike: four portals reached via verified physics → victory');
  await closeResult();

  // ── PAUSE + SETTINGS ──
  await openGame('CIPHER ZERO');
  await page.locator('.game-top .icon-btn[aria-label="Пауза"]').click();
  await page.waitForSelector('.pausebox');
  ok(/ИГРА НА ПАУЗЕ/.test(await page.locator('.pausebox').innerText()), 'pause menu opens');
  await page.screenshot({ path: shots + '/22-pause.png' });
  await page.keyboard.type('0123');
  ok((await page.locator('.slot', { hasText: /\d/ }).count()) === 0, 'keyboard input is blocked while paused');
  await page.locator('.pausebox .btn', { hasText: 'Настройки' }).click();
  await page.waitForSelector('.sheet .toggle');
  await page.locator('.sheet .toggle').first().click();
  await page.screenshot({ path: shots + '/23-settings.png' });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dg_settings_v1') || '{}'));
  ok(stored.sound === false, 'settings persist to local storage');
  await page.locator('.sheet .btn', { hasText: 'Готово' }).click();
  await page.locator('.pausebox .btn', { hasText: 'Продолжить' }).click();
  await page.waitForFunction(() => !document.querySelector('.pausebox'));
  await page.keyboard.type('4567');
  ok((await page.locator('.slot', { hasText: /\d/ }).count()) === 4, 'game accepts input again after resume');
  const dbg = await debug();
  ok(dbg.pauses.includes('pause') && dbg.pauses.includes('resume'), 'pause/resume are reported to the server');
  await page.locator('.game-top .icon-btn[aria-label="Выйти"]').click();
  await page.locator('.btn', { hasText: 'Выйти' }).last().click();
  await page.waitForSelector('.gcard');
  await page.locator('#gear').click(); await page.waitForSelector('.sheet .toggle');
  ok((await page.locator('.sheet .toggle').count()) >= 4, 'settings open from the top bar');
  await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await sleep(300);

  // ── progression visible ──
  const me = await (await fetch(URL + '/api/me')).json();
  ok(me.rating !== undefined && me.tokens > 0, `tokens earned from matches (${me.tokens} DT)`);

  // ── other screens ──
  await page.locator('#nav button', { hasText: 'Миссии' }).click();
  await page.waitForSelector('.cday');
  ok((await page.locator('.mission').count()) >= 7, 'missions: 3 daily + 5 weekly listed');
  await page.locator('.btn', { hasText: 'Забрать награду дня' }).click();
  await page.waitForSelector('.cday.claimed');
  ok(true, 'calendar: daily reward claimed');
  await page.screenshot({ path: shots + '/10-missions.png', fullPage: true });
  await page.locator('#nav button', { hasText: 'Рейтинг' }).click();
  await page.waitForSelector('.item');
  await page.screenshot({ path: shots + '/11-board.png' });
  await page.locator('#nav button', { hasText: 'Профиль' }).click();
  await page.waitForSelector('.pbg');
  for (const tab of ['Достижения', 'История', 'Косметика', 'Статистика']) {
    await page.locator('.seg button', { hasText: tab }).click(); await sleep(500);
    await page.screenshot({ path: shots + `/12-profile-${tab}.png` });
  }
  await page.locator('.seg button', { hasText: 'Достижения' }).click(); await sleep(500);
  ok((await page.locator('.ach').count()) >= 30, 'profile: 30+ achievements rendered');
  await page.locator('#bell').click(); await page.waitForSelector('.sheet'); await sleep(400);
  await page.screenshot({ path: shots + '/13-notifications.png' });
  await page.setViewportSize({ width: 1280, height: 800 }); await sleep(400);
  await page.keyboard.press('Escape'); await page.mouse.click(5, 5);
  await page.locator('.rail #nav button', { hasText: 'Игры' }).click(); await page.waitForSelector('.gcard');
  await page.screenshot({ path: shots + '/14-desktop.png' });

  ok(errors.length === 0, 'no uncaught JS errors / console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); srv.kill();
  console.log(fails ? `\n${fails} UI check(s) failed` : '\nAll UI checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
