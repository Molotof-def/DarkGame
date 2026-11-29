'use strict';
const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool, tx } = require('../db');
const G = require('../lib/games');
const { finalizeMatch } = require('../lib/finalize');
const { ah, httpError } = require('../lib/util');

const router = express.Router();
const perUser = (max) => rateLimit({
  windowMs: 60_000, max, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  handler: (_req, res) => res.status(429).json({ error: 'Слишком много запросов, подожди минуту' }),
});

router.get('/', (_req, res) => res.json(G.GAME_IDS.map((id) => ({ id, name: G.GAMES[id].name, tagline: G.GAMES[id].tagline, icon: G.GAMES[id].icon }))));

router.post('/start', perUser(40), ah(async (req, res) => {
  const game = req.body && req.body.game;
  if (!G.GAMES[game]) throw httpError(400, 'Неизвестная игра');
  const { state, config } = G.createGame(game);
  const id = crypto.randomUUID();
  await tx(async (c) => {
    await c.query("UPDATE game_sessions SET status='voided', finished_at=NOW() WHERE telegram_id=$1 AND status='active'", [req.user.id]);
    await c.query('INSERT INTO game_sessions(id,telegram_id,game,state) VALUES($1,$2,$3,$4::jsonb)', [id, req.user.id, game, JSON.stringify(state)]);
  });
  res.json({ sessionId: id, game, config, ttlMs: G.SESSION_TTL_MS });
}));

// Runs fn(client, session, elapsedMs) with the session row locked. fn returns either
//   { reject: '...' }  -> session is closed without reward
//   { json: {...} }    -> respond as-is (session stays active, state may be updated via fn)
//   { result, extra }  -> finalize match and respond with summary
async function withSession(req, res, fn) {
  const out = await tx(async (c) => {
    const s = (await c.query('SELECT * FROM game_sessions WHERE id=$1 AND telegram_id=$2 FOR UPDATE', [req.params.id, req.user.id])).rows[0];
    if (!s) return { status: 404, body: { error: 'Сессия не найдена' } };
    if (s.status !== 'active') return { status: 409, body: { error: 'Сессия уже завершена' } };
    const startedMs = new Date(s.started_at).getTime();
    const wall = Date.now() - startedMs;
    if (wall > G.SESSION_TTL_MS + G.MAX_PAUSE_MS) {
      await c.query("UPDATE game_sessions SET status='expired', finished_at=NOW() WHERE id=$1", [s.id]);
      return { status: 410, body: { error: 'Сессия истекла' } };
    }
    const type = req.body && req.body.type;
    if (type === 'pause') {
      s.state = G.pauseState(s.state, Date.now());
      await c.query('UPDATE game_sessions SET state=$2::jsonb WHERE id=$1', [s.id, JSON.stringify(s.state)]);
      return { status: 200, body: { ok: true, paused: true } };
    }
    // any other action implicitly ends a pause
    if (s.state._p) {
      s.state = G.resumeState(s.state, Date.now());
      await c.query('UPDATE game_sessions SET state=$2::jsonb WHERE id=$1', [s.id, JSON.stringify(s.state)]);
    }
    if (type === 'resume') return { status: 200, body: { ok: true, paused: false } };
    const elapsed = G.effectiveElapsed(s.state, startedMs, Date.now());
    const r = await fn(c, s, elapsed);
    if (r.reject) {
      await c.query("UPDATE game_sessions SET status='rejected', finished_at=NOW(), reject_reason=$2 WHERE id=$1", [s.id, r.reject]);
      return { status: 422, body: { error: r.reject } };
    }
    if (r.voided) {
      await c.query("UPDATE game_sessions SET status='voided', finished_at=NOW() WHERE id=$1", [s.id]);
      return { status: 200, body: { ok: true } };
    }
    if (r.json) return { status: r.status || 200, body: r.json };
    const summary = await finalizeMatch(c, { userId: req.user.id, session: s, result: r.result });
    return { status: 200, body: { ...summary, ...(r.extra || {}) } };
  });
  res.status(out.status).json(out.body);
}

// Server-driven actions: cipher guesses, puzzle/maze submissions, reactor taps, forfeit.
router.post('/:id/action', perUser(120), ah(async (req, res) => {
  const b = req.body || {};
  await withSession(req, res, async (c, s, elapsed) => {
    // Leaving a match never pays out: the session is voided and no match/reward is recorded.
    if (b.type === 'forfeit') return { voided: true };
    switch (s.game) {
      case 'cipher_zero': {
        if (b.type !== 'guess') return { reject: 'bad_action' };
        const out = G.cipherGuess(s.state, b.guess, elapsed);
        if (out.error) return { json: { error: out.error }, status: 400 };
        if (!out.done) {
          await c.query('UPDATE game_sessions SET state=$2::jsonb WHERE id=$1', [s.id, JSON.stringify(out.state)]);
          return { json: { done: false, feedback: out.feedback } };
        }
        return { result: out.result, extra: { done: true, feedback: out.feedback, reveal: out.reveal } };
      }
      case 'rift_navigator': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.riftSubmit(s.state, b.paths, elapsed);
      }
      case 'signal_weaver': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.weaverSubmit(s.state, b.stages, elapsed);
      }
      case 'reactor_core': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.reactorSubmit(s.state, b.taps, elapsed);
      }
      case 'neon_runner': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.runnerSubmit(s.state, b.claim, elapsed);
      }
      case 'pulse_echo': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.pulseSubmit(s.state, b.taps, elapsed);
      }
      case 'void_drift': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.driftSubmit(s.state, b.claim, elapsed);
      }
      case 'orbit_strike': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.orbitSubmit(s.state, b.shots, elapsed);
      }
      case 'chain_blast': {
        if (b.type !== 'submit') return { reject: 'bad_action' };
        return G.chainSubmit(s.state, b.picks, elapsed);
      }
      case 'phase_lock': {
        const out = G.lockAction(s.state, b, elapsed);
        if (out.error) return { json: { error: out.error }, status: 400 };
        if (!out.done) {
          await c.query('UPDATE game_sessions SET state=$2::jsonb WHERE id=$1', [s.id, JSON.stringify(out.state)]);
          return { json: out.out };
        }
        return { result: out.result, extra: { done: true, reveal: out.reveal } };
      }
      default: return { reject: 'bad_game' };
    }
  });
}));

module.exports = router;
