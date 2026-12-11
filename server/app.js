'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { pool } = require('./db');
const { authenticate, loadPlayer, requireAdmin } = require('./auth');
const platform = require('./routes/platform');
const { webhookHandler } = require('./bot');
const {api:shares,publicShare}=require('./routes/result-shares');

const VERSION = '6.0.0';

function createApp() {
  const app = express();
  app.set('trust proxy', 1); // Render terminates TLS in front of the app
  app.disable('x-powered-by');
  app.use(helmet({
    frameguard: false, // Telegram clients embed the app; framing is limited by CSP frame-ancestors below
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'", 'https://telegram.org'],
        'style-src': ["'self'", "'unsafe-inline'"],
        'font-src': ["'self'"],
        'img-src': ["'self'", 'data:', 'https:'],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'self'", 'https://web.telegram.org', 'https://*.telegram.org', 'https://telegram.org'],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
      },
    },
  }));
  app.post('/api/games/:id/action', express.json({ limit: '420kb' }));
  app.use(express.json({ limit: '30kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, service: 'DARKGAMES', version: VERSION, db: 'up', uptime: Math.round(process.uptime()) });
    } catch (e) {
      res.status(503).json({ ok: false, service: 'DARKGAMES', version: VERSION, db: 'down' });
    }
  });

  // Telegram bot webhook: authenticated by a secret header, not by initData
  app.post('/telegram/webhook', webhookHandler(pool));

  // IP limiter before authentication (protects the HMAC check and the DB from floods)
  app.use('/api', rateLimit({
    windowMs: 60_000, max: Number(process.env.RATE_LIMIT_IP || 240), standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: 'Слишком много запросов' }),
  }));
  app.use('/api', (_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  app.use('/api', authenticate);
  // Per-user limiter after authentication
  app.use('/api', rateLimit({
    windowMs: 60_000, max: Number(process.env.RATE_LIMIT_USER || 180), standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => String(req.user.id),
    handler: (_req, res) => res.status(429).json({ error: 'Слишком много запросов' }),
  }));

  app.use('/api', loadPlayer);
  app.use('/api',shares);
  app.use('/api',require('./routes/community'));
  app.use('/api/games', require('./routes/games'));
  app.use('/api/admin', requireAdmin, require('./routes/admin'), platform.admin);
  app.use('/api', platform.router);
  app.use('/api', require('./routes/coop'));
  app.use('/api', require('./routes/me'));
  app.use('/api', require('./routes/boards'));
  app.use('/api', require('./routes/progress'));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Не найдено' }));

  app.use(publicShare);
  const pub = path.join(__dirname, '..', 'public');
  app.use(express.static(pub, { maxAge: '1h', setHeaders: (res, p) => { if (/\.(?:html|m?js|css)$/.test(p)) res.setHeader('Cache-Control', 'no-cache'); } }));
  app.get('*', (_req, res) => res.sendFile(path.join(pub, 'index.html')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status && err.status < 600 ? err.status : 500;
    if (status >= 500) {
      console.error(`[${_req.method} ${_req.path}]`, err.code || '', err.message);
      pool.query('INSERT INTO platform_errors(method,status,code) VALUES($1,$2,$3)',
        [_req.method,status,typeof err.code === 'string' ? err.code.slice(0,30) : null]).catch(() => {});
    }
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некорректный JSON' });
    const body = { error: status >= 500 ? 'Внутренняя ошибка сервера' : err.message };
    if (status === 401 && err.code?.startsWith('telegram_')) body.code = err.code;
    if (status >= 500 && process.env.NODE_ENV !== 'production' && process.env.DEBUG_ERRORS === '1') body.detail = `${err.code || ''} ${err.message}`.trim();
    res.status(status).json(body);
  });
  return app;
}
module.exports = { createApp, VERSION };
