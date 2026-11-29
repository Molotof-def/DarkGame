'use strict';
/*
 * Database-less stand-in for the API, used only to exercise the front-end in a headless browser.
 * It reuses the real game rules / rewards / achievements / missions / catalog modules.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const G = require('../../server/lib/games');
const P = require('../../server/lib/progression');
const A = require('../../server/lib/achievements');
const M = require('../../server/lib/missions');
const C = require('../../server/lib/catalog');
const D = require('../../server/lib/dates');

const pub = path.join(__dirname, '..', '..', 'public');
const db = { me: { id: '100001', name: 'Тестер 1', username: 'tester1', photoUrl: null, level: 1, xp: 0, rating: 0, tokens: 0, frame: 'default', background: 'void', title: 'Новичок', friendCode: 'TESTCODE' },
  matches: [], unlocked: new Map(), notifications: [], sessions: new Map(), pg: {}, claimedToday: false, missions: {}, owned: new Set() };
const pp = () => ({ ...db.me, xpNeed: P.xpForLevel(db.me.level), rank: P.rankFor(db.me.rating).id, nextRank: null, badges: [...db.unlocked.keys()].map((id) => A.DEFS.find((d) => d.id === id)).filter((d) => d && d.badge).map((d) => ({ id: d.id, title: d.title, badge: d.badge })) });
const send = (res, s, j) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
const stats = () => { const rows = Object.values(db.pg); return { games: rows.reduce((s, r) => s + r.plays, 0), wins: rows.reduce((s, r) => s + r.wins, 0), winRate: 0, best: Math.max(0, ...rows.map((r) => r.best)), average: 0, totalScore: 0, level: db.me.level, xp: db.me.xp, rating: db.me.rating, achievements: db.unlocked.size, byGame: G.GAME_IDS.map((g) => ({ game: g, name: G.GAMES[g].name, plays: (db.pg[g] || {}).plays || 0, wins: (db.pg[g] || {}).wins || 0, best: (db.pg[g] || {}).best || 0, average: 0 })) }; };

function finalize(sess, result) {
  const rw = P.computeRewards({ game: sess.game, score: result.score, won: result.won, rating: db.me.rating, tokensToday: 0 });
  const lvl = P.applyXp(db.me.level, db.me.xp, rw.xp);
  const oldRank = P.rankFor(db.me.rating).id;
  db.me.level = lvl.level; db.me.xp = lvl.xp; db.me.rating += rw.ratingDelta; db.me.tokens += rw.tokens;
  const row = db.pg[sess.game] || (db.pg[sess.game] = { plays: 0, wins: 0, best: 0 });
  const pb = result.score > row.best; row.plays++; row.wins += result.won ? 1 : 0; row.best = Math.max(row.best, result.score);
  db.matches.unshift({ id: db.matches.length + 1, game: sess.game, gameName: G.GAMES[sess.game].name, score: result.score, xp_gain: rw.xp, token_gain: rw.tokens, rating_change: rw.ratingDelta, won: result.won, played_at: new Date().toISOString() });
  const totalGames = Object.values(db.pg).reduce((s, r) => s + r.plays, 0), totalWins = Object.values(db.pg).reduce((s, r) => s + r.wins, 0);
  const byGame = {}; for (const [k, v] of Object.entries(db.pg)) byGame[k] = { plays: v.plays, wins: v.wins, best: v.best };
  const ctx = { player: db.me, totalGames, totalWins, byGame, last: { game: sess.game, score: result.score, won: result.won, stats: result.stats, p: rw.p }, hour: new Date().getUTCHours(), streak: 0, friends: 0, missionsClaimed: 0, owned: 0 };
  const ach = A.evaluate(ctx, [...db.unlocked.keys()]);
  for (const a of ach) { db.unlocked.set(a.id, Date.now()); db.me.tokens += a.tokens; db.notifications.unshift({ id: Date.now() + Math.random(), kind: 'achievement', title: 'Достижение разблокировано', body: a.title, read: false, created_at: new Date().toISOString() }); }
  sess.done = true;
  return { game: sess.game, score: result.score, won: result.won, stats: result.stats, personalBest: pb, xp: rw.xp, tokens: rw.tokens, level: lvl.level, levelUp: lvl.levelsGained > 0, rating: db.me.rating, ratingDelta: rw.ratingDelta, rank: P.rankFor(db.me.rating).id, oldRank, promoted: false, achievements: ach.map((a) => ({ id: a.id, title: a.title, tokens: a.tokens })), missions: [] };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let body = ''; req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const b = body ? JSON.parse(body) : {};
    const p = url.pathname;
    if (p === '/__debug') return send(res, 200, { pauses: db.pauses || [], sessions: [...db.sessions.values()].map((s) => ({ id: s.id, game: s.game, state: s.state })) });
    if (!p.startsWith('/api/')) {
      const f = path.join(pub, p === '/' ? 'index.html' : p);
      if (f.startsWith(pub) && fs.existsSync(f) && fs.statSync(f).isFile()) {
        const ext = path.extname(f); res.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] || 'application/octet-stream' }); return res.end(fs.readFileSync(f));
      }
      res.writeHead(200, { 'content-type': 'text/html' }); return res.end(fs.readFileSync(path.join(pub, 'index.html')));
    }
    const r = p.slice(4);
    if (r === '/session') return send(res, 200, { ok: true, startParam: null });
    if (r === '/me') return send(res, 200, { ...pp(), tokens: db.me.tokens, friendCode: db.me.friendCode, isAdmin: false, unread: db.notifications.filter((n) => !n.read).length, streak: 0, ranks: P.RANKS });
    if (r === '/stats') return send(res, 200, stats());
    if (r === '/matches') return send(res, 200, db.matches);
    if (r === '/notifications') return send(res, 200, { unread: 0, list: db.notifications });
    if (r === '/achievements') { const list = A.DEFS.map((d) => { const u = db.unlocked.has(d.id); const hide = d.secret && !u; return { id: d.id, unlocked: u, secret: !!d.secret, badge: d.badge, title: hide ? '???' : d.title, description: hide ? 'Секретное достижение' : d.desc, reward: hide ? null : d.tokens }; }); return send(res, 200, { total: list.length, unlocked: list.filter((x) => x.unlocked).length, list }); }
    if (r === '/leaderboard') return send(res, 200, { scope: 'global', rows: [{ place: 1, id: '100001', name: db.me.name, level: db.me.level, rating: db.me.rating, rank: P.rankFor(db.me.rating).id, frame: 'default', title: 'Новичок', value: db.me.rating }], me: { place: 1, value: db.me.rating }, label: 'рейтинг' });
    if (r === '/calendar') return send(res, 200, { today: D.dayKey(), streak: db.claimedToday ? 1 : 0, claimedToday: db.claimedToday, resetsAt: D.nextDayStart().toISOString(), cycle: [20, 30, 40, 60, 80, 100, 200].map((t, i) => ({ day: i + 1, tokens: t, xp: 10, state: db.claimedToday && i === 0 ? 'claimed' : !db.claimedToday && i === 0 ? 'today' : 'locked' })), month: { year: 2026, month: 11, daysInMonth: 30, claimed: db.claimedToday ? [28] : [] } });
    if (r === '/calendar/claim') { db.claimedToday = true; db.me.tokens += 20; return send(res, 200, { ok: true, day: 1, tokens: 20, xp: 10, streak: 1 }); }
    if (r === '/missions') { const sh = (m) => ({ id: m.id, title: m.title, desc: m.desc, target: m.target, progress: 0, tokens: m.tokens, xp: m.xp, claimed: false, claimable: false }); return send(res, 200, { daily: { resetsAt: D.nextDayStart().toISOString(), items: M.dailyFor().map(sh) }, weekly: { resetsAt: D.nextWeekStart().toISOString(), items: M.weeklyFor().map(sh) } }); }
    if (r === '/cosmetics') return send(res, 200, { tokens: db.me.tokens, equipped: {}, items: C.ITEMS.map((i) => ({ id: i.id, type: i.type, name: i.name, price: i.price, req: C.describeReq(i), owned: i.price === 0 && !i.req, unlockable: !i.req, canBuy: false, equipped: db.me.frame === i.id })) });
    if (r === '/profile/equip') { if (b.type === 'frame') db.me.frame = b.id; return send(res, 200, { ok: true }); }
    if (r === '/games/start') {
      const { state, config } = G.createGame(b.game); const id = crypto.randomUUID();
      db.sessions.set(id, { id, game: b.game, state, started: Date.now() }); return send(res, 200, { sessionId: id, game: b.game, config });
    }
    const m = r.match(/^\/games\/([^/]+)\/action$/);
    if (m) {
      const s = db.sessions.get(m[1]); if (!s || s.done) return send(res, 409, { error: 'Сессия уже завершена' });
      const el = Date.now() - s.started; let out;
      if (b.type === 'forfeit') { s.done = true; return send(res, 200, { ok: true }); }
      if (b.type === 'pause' || b.type === 'resume') { (db.pauses = db.pauses || []).push(b.type); return send(res, 200, { ok: true }); }
      if (s.game === 'cipher_zero') {
        const o = G.cipherGuess(s.state, b.guess, el); if (o.error) return send(res, 400, { error: o.error });
        s.state = o.state; if (!o.done) return send(res, 200, { done: false, feedback: o.feedback });
        return send(res, 200, { ...finalize(s, o.result), done: true, feedback: o.feedback, reveal: o.reveal });
      }
      if (s.game === 'rift_navigator') out = G.riftSubmit(s.state, b.paths, el);
      else if (s.game === 'signal_weaver') out = G.weaverSubmit(s.state, b.stages, el);
      else if (s.game === 'reactor_core') out = G.reactorSubmit(s.state, b.taps, el);
      else if (s.game === 'pulse_echo') out = G.pulseSubmit(s.state, b.taps, el);
      else if (s.game === 'void_drift') out = G.driftSubmit(s.state, b.claim, el);
      else if (s.game === 'chain_blast') out = G.chainSubmit(s.state, b.picks, el);
      else if (s.game === 'orbit_strike') out = G.orbitSubmit(s.state, b.shots, el);
      else if (s.game === 'phase_lock') {
        const o = G.lockAction(s.state, b, el); if (o.error) return send(res, 400, { error: o.error });
        s.state = o.state; if (!o.done) return send(res, 200, o.out);
        return send(res, 200, { ...finalize(s, o.result), done: true, reveal: o.reveal });
      }
      else out = G.runnerSubmit(s.state, b.claim, el);
      if (out.reject) { s.done = true; return send(res, 422, { error: out.reject }); }
      return send(res, 200, finalize(s, out.result));
    }
    send(res, 404, { error: 'Не найдено' });
  });
});
server.listen(Number(process.env.PORT || 4173), () => console.log('mock ready'));
