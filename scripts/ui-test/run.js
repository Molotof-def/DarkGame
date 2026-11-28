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
  ok((await page.locator('.gcard').count()) === 5, 'home shows 5 game cards');
  ok(/УРОВЕНЬ 1/.test(await page.locator('.hero').innerText()), 'hero shows level');
  await page.screenshot({ path: shots + '/01-home.png' });

  const openGame = async (name) => {
    await page.locator('.gcard', { hasText: name }).click();
    await page.waitForSelector('.howto .btn');
    await page.locator('.howto .btn', { hasText: 'Начать' }).click();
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
