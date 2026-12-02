'use strict';
const crypto = require('crypto');
const { pool } = require('./db');

// Validates Telegram WebApp initData (HMAC-SHA256 with key derived from the bot token).
function validateInitData(initData, botToken, maxAgeSec = 86400) {
  if (!initData || !botToken || typeof initData !== 'string' || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const names = [...params.keys()];
  if (new Set(names).size !== names.length || names.some((name) => !/^[a-z_]+$/.test(name))) return null;
  const hash = params.get('hash');
  params.delete('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(dataCheck).digest();
  const given = Buffer.from(hash, 'hex');
  if (calc.length !== given.length || !crypto.timingSafeEqual(calc, given)) return null;
  const timestamp = params.get('auth_date') || '';
  const authDate = Number(timestamp);
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (!/^\d+$/.test(timestamp) || !Number.isSafeInteger(authDate) || age > maxAgeSec || age < -300) return null;
  try {
    const u = JSON.parse(params.get('user'));
    if (!u || !Number.isSafeInteger(u.id) || u.id <= 0) return null;
    return { ...u, start_param: params.get('start_param') || null };
  } catch (_) { return null; }
}

// Development bypass needs BOTH a non-production NODE_ENV and ALLOW_DEV_AUTH=1.
// Real Telegram authentication is always tried first and is never disabled.
const devAllowed = () => process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_AUTH === '1';

const sessionDigest = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function authenticate(req, _res, next) {
  const u = validateInitData(req.get('x-telegram-init-data'), process.env.TELEGRAM_BOT_TOKEN);
  if (u) { req.user = u; return next(); }
  const bearer = req.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/i)?.[1];
  if (bearer) {
    try {
      const session = (await pool.query(`SELECT p.telegram_id,p.first_name,p.username,p.photo_url
        FROM telegram_sessions s JOIN players p ON p.telegram_id=s.telegram_id
        WHERE s.digest=$1 AND s.expires_at>NOW()`, [sessionDigest(bearer)])).rows[0];
      if (session) {
        req.user = { ...session, id:Number(session.telegram_id), restored:true };
        return next();
      }
    } catch (error) { return next(error); }
  }
  const dev = req.get('x-dev-user');
  if (devAllowed() && /^\d{1,2}$/.test(dev || '')) {
    const n = Number(dev);
    req.user = { id: 100000 + n, first_name: `Тестер ${n}`, username: `tester${n}`, dev: true };
    return next();
  }
  const err = new Error('Откройте приложение через Telegram');
  err.status = 401;
  next(err);
}

const adminIds = () => (process.env.ADMIN_IDS || process.env.ADMIN_TELEGRAM_IDS || '').split(',').map((x) => x.trim()).filter(Boolean);
const isAdminId = (id) => adminIds().includes(String(id));

// Ensures the player row exists and blocks banned accounts.
async function loadPlayer(req, _res, next) {
  try {
    const id = req.user.id;
    let r = await pool.query('SELECT * FROM players WHERE telegram_id=$1', [id]);
    if (!r.rowCount) {
      r = await pool.query(
        `INSERT INTO players(telegram_id,username,first_name,photo_url) VALUES($1,$2,$3,$4)
         ON CONFLICT(telegram_id) DO UPDATE SET last_seen=NOW() RETURNING *`,
        [id, req.user.username || null, req.user.first_name || 'Игрок', req.user.photo_url || null]);
    }
    if (r.rows[0].banned) {
      const err = new Error('Аккаунт заблокирован');
      err.status = 403;
      return next(err);
    }
    req.player = r.rows[0];
    next();
  } catch (e) { next(e); }
}

function requireAdmin(req, _res, next) {
  if (req.user.dev || !isAdminId(req.user.id)) {
    const err = new Error('Доступ запрещён');
    err.status = 403;
    return next(err);
  }
  next();
}

module.exports = { validateInitData, authenticate, loadPlayer, requireAdmin, isAdminId, sessionDigest };
