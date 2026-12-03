'use strict';
const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { pool, tx } = require('../db');
const G = require('../lib/games');
const R = require('../lib/rebirth');
const { finalizeMatch } = require('../lib/finalize');
const { ah, httpError } = require('../lib/util');

const router = express.Router();
const perUser = (max) => rateLimit({
  windowMs: 60_000, max, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  handler: (_req, res) => res.status(429).json({ error: 'Слишком много запросов, подожди минуту' }),
});

router.get('/', ah(async (_req, res) => {
  const disabled = new Set((await pool.query('SELECT name FROM platform_settings WHERE NOT enabled')).rows.map((r) => r.name));
  res.json(R.spotlight.map((id) => ({ id, name: R.metadata[id], enabled: !disabled.has(id) && !disabled.has('maintenance') })));
}));

router.get('/challenge', ah(async (req,res)=>{
  const challenge=R.dailyChallenge();
  const id=req.user.id;
  const [scores,disabled]=await Promise.all([
    pool.query(`WITH scores AS (
      SELECT m.telegram_id,MAX(m.score) score
      FROM matches m JOIN players p ON p.telegram_id=m.telegram_id
      WHERE m.stats ? 'challengeDay' AND m.stats->>'challengeDay'=$2 AND m.game=$3
        AND NOT p.banned AND (p.telegram_id=$1 OR p.privacy<>'hidden')
        AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker=$1 AND b.blocked=p.telegram_id)
          OR (b.blocked=$1 AND b.blocker=p.telegram_id))
      GROUP BY m.telegram_id
    ), ranked AS (
      SELECT telegram_id, score, RANK() OVER (ORDER BY score DESC) place FROM scores
    )
    SELECT chosen.*, p.first_name name FROM (
      (SELECT * FROM ranked WHERE place<=10 ORDER BY place,telegram_id LIMIT 10)
      UNION
      (SELECT * FROM ranked WHERE telegram_id=$1)
    ) chosen JOIN players p USING(telegram_id) ORDER BY place,telegram_id`,[id,challenge.day,challenge.game]),
    pool.query("SELECT 1 FROM platform_settings WHERE name IN ($1,'maintenance') AND NOT enabled",[challenge.game]),
  ]);
  const shape=({telegram_id,name,place,score})=>({id:String(telegram_id),name:name||'Игрок',place:Number(place),score});
  const personal=scores.rows.find(row=>String(row.telegram_id)===String(id));
  res.json({...challenge,available:!disabled.rowCount,rows:scores.rows.filter(row=>Number(row.place)<=10).slice(0,10).map(shape),
    me:personal?shape(personal):null});
}));

router.get('/:game/progress', ah(async (req, res) => {
  const { game } = req.params;
  if (!Object.hasOwn(R.metadata, game)) throw httpError(404, 'Игра не найдена');
  const r = await pool.query(`SELECT COALESCE(c.unlocked,1) unlocked,COALESCE(g.best_score,0) best,COALESCE(g.plays,0) plays
    FROM players p LEFT JOIN campaign_progress c ON c.telegram_id=p.telegram_id AND c.game=$2
    LEFT JOIN player_games g ON g.telegram_id=p.telegram_id AND g.game=$2 WHERE p.telegram_id=$1`, [req.user.id,game]);
  res.json(r.rows[0]);
}));

router.post('/start', perUser(40), ah(async (req, res) => {
  const game = req.body && req.body.game;
  if (typeof game !== 'string') throw httpError(400, 'Неизвестная игра');
  const isNew = Object.hasOwn(R.metadata, game);
  if (!isNew && !Object.hasOwn(G.GAMES, game)) throw httpError(400, 'Неизвестная игра');
  const id = crypto.randomUUID();
  const config = await tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1::bigint)', [req.user.id]);
    if (!isNew && (await c.query("SELECT 1 FROM platform_settings WHERE name='maintenance' AND NOT enabled")).rowCount) throw httpError(409,'Игра временно недоступна');
    const data = isNew ? await R.start(c, req.user.id, game, req.body) : G.createGame(game);
    if (!data) throw httpError(400, 'Некорректные параметры игры');
    if (data.error) throw httpError(409, data.error);
    const { state, config } = data;
    await c.query("UPDATE game_sessions SET status='voided', finished_at=NOW() WHERE telegram_id=$1 AND status='active'", [req.user.id]);
    await c.query('INSERT INTO game_sessions(id,telegram_id,game,state) VALUES($1,$2,$3,$4::jsonb)', [id, req.user.id, game, JSON.stringify(state)]);
    return config;
  });
  res.json({ sessionId: id, game, config, ttlMs: G.SESSION_TTL_MS });
}));

// Runs fn(client, session, elapsedMs) with the session row locked. fn returns either
//   { reject: '...' }  -> session is closed without reward
//   { json: {...} }    -> respond as-is (session stays active, state may be updated via fn)
//   { result, extra }  -> finalize match and respond with summary
async function withSession(req, res, fn) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(req.params.id)) throw httpError(404, 'Сессия не найдена');
  const out = await tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1::bigint)', [req.user.id]);
    const s = (await c.query('SELECT * FROM game_sessions WHERE id=$1 AND telegram_id=$2 FOR UPDATE', [req.params.id, req.user.id])).rows[0];
    if (!s) return { status: 404, body: { error: 'Сессия не найдена' } };
    if (s.status === 'finished' && s.state.summary && req.body?.type === 'submit') {
      return { status: 200, body: s.state.summary };
    }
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
    let summary;
    if (s.game === 'neon_runner' || s.game === 'void_drift') {
      // Эти старые аркады присылают итог без полноценной серверной симуляции.
      summary = { ...r.result, game:s.game, xp:0, tokens:0, ratingDelta:0,
        level:req.player.level, rating:req.player.rating, rank:require('../lib/progression').rankFor(req.player.rating).id, practice:true };
      await c.query("UPDATE game_sessions SET status='finished', finished_at=NOW() WHERE id=$1", [s.id]);
    } else {
      summary = await finalizeMatch(c, { userId: req.user.id, session: s, result: r.result });
    }
    const body = { ...summary, ...(r.extra || {}) };
    await c.query("UPDATE game_sessions SET state=jsonb_set(state,'{summary}',$2::jsonb) WHERE id=$1", [s.id, JSON.stringify(body)]);
    return { status: 200, body };
  });
  res.status(out.status).json(out.body);
}

// Server-driven actions: cipher guesses, puzzle/maze submissions, reactor taps, forfeit.
router.post('/:id/action', perUser(120), ah(async (req, res) => {
  const b = req.body || {};
  await withSession(req, res, async (c, s, elapsed) => {
    // Leaving a match never pays out: the session is voided and no match/reward is recorded.
    if (b.type === 'forfeit') return { voided: true };
    if (s.state.rebirth) {
      if (b.type !== 'submit') return { json: { error: 'Неизвестное действие' }, status: 400 };
      const result = await R.settle(c, s, b.log, elapsed);
      return result ? { result } : { reject: 'Сервер не подтвердил результат' };
    }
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
