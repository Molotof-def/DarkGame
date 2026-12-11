'use strict';
/*
 * Minimal Telegram bot over webhooks (no extra dependencies). Greets players on /start and opens the Mini App.
 * Requires TELEGRAM_BOT_TOKEN and a public HTTPS URL (PUBLIC_URL, or RENDER_EXTERNAL_URL which Render sets).
 */
const crypto = require('crypto');
const P = require('./lib/progression');
const {makeTicket}=require('./lib/referrals');
const {findShare}=require('./lib/result-shares');

const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const webhookSecret = (token) => crypto.createHmac('sha256', 'darkgames-webhook').update(token).digest('hex').slice(0, 48);
const baseUrl = () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');

async function tgCall(token, method, body, fetchImpl = fetch) {
  const r = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`${method}: ${j.description || r.status}`);
  return j.result;
}

function greeting(from, player) {
  const name = esc(from.first_name || 'игрок');
  if (!player) {
    return `Привет, <b>${name}</b>! 👋\n\nДобро пожаловать в <b>DARK GAME</b> — арену для тех, кто любит играть красиво.\n\n` +
      '🎮 Двенадцать игр с управлением пальцем\n🏆 Рейтинг, 20 рангов и таблицы лидеров\n🎁 Ежедневные награды, миссии и достижения\n💎 Косметика для профиля за DarkToken\n\nНажми кнопку ниже и сыграй первый матч!';
  }
  const rank = P.rankFor(player.rating).name;
  return `С возвращением, <b>${name}</b>! 🔥\n\nУровень <b>${player.level}</b> · ранг <b>${rank}</b> · рейтинг <b>${player.rating}</b> · <b>${player.dark_tokens}</b> DT\n\n` +
    'Забери ежедневную награду, выполни миссии и поднимайся в таблице лидеров. Продолжим?';
}

async function handleUpdate(update, deps) {
  const { token, pool, send, base } = deps;
  const msg = update && update.message;
  if (!msg || !msg.chat || typeof msg.text !== 'string' || !msg.from || msg.chat.type !== 'private') return null;
  const [rawCmd, payload] = msg.text.trim().split(/\s+/, 2);
  const cmd = rawCmd.split('@')[0].toLowerCase();
  const shared=cmd==='/start'&&payload?.startsWith('s_')?await findShare(pool,payload.slice(2)):null;
  const url = (ref) => {
    if(shared){
      const params=new URLSearchParams({play:shared.game,...(shared.duel?{duel:shared.slug}:{})});
      const ticket=makeTicket(token,msg.from.id,shared.friend_code);
      if(ticket)params.set('invite',ticket);
      return base+'/?'+params;
    }
    if (/^f_[A-Za-z0-9]{4,12}$/.test(ref||''))return `${base}/?ref=${ref}`;
    if (/^r_[A-Za-z0-9]{4,12}$/.test(ref||'')){
      const ticket=makeTicket(token,msg.from.id,ref.slice(2));
      if(ticket)return `${base}/?invite=${ticket}`;
    }
    return base;
  };
  const kb = (ref) => ({ inline_keyboard: [[{ text: '🎮 Играть', web_app: { url: url(ref) } }]] });
  let text;
  if (cmd === '/start') {
    let player = null;
    try { player = (await pool.query('SELECT level, rating, dark_tokens FROM players WHERE telegram_id=$1', [msg.from.id])).rows[0] || null; } catch (_) { /* greet anyway */ }
    text = shared?'Открывай игру и попробуй побить результат из карточки.':greeting(msg.from, player);
  } else if (cmd === '/help') {
    text = '<b>DARK GAME</b>\n/start — приветствие и запуск\n/play — открыть игру\n\nВсе награды и рейтинг считает сервер, поэтому играть нужно через кнопку «Играть».';
  } else if (cmd === '/play') {
    text = 'Открываю арену 👇';
  } else {
    text = 'Я умею запускать игру. Нажми кнопку ниже 👇';
  }
  const body = { chat_id: msg.chat.id, text, parse_mode: 'HTML', reply_markup: kb(cmd === '/start' ? payload : null) };
  await send('sendMessage', body);
  return body;
}

function webhookHandler(pool) {
  return (req, res) => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const ok = token && req.get('x-telegram-bot-api-secret-token') === webhookSecret(token);
    if (!ok) return res.status(403).json({ ok: false });
    res.json({ ok: true }); // answer immediately; Telegram retries on slow replies
    const base = baseUrl();
    if (!base) return;
    handleUpdate(req.body, { token, pool, base, send: (m, b) => tgCall(token, m, b) })
      .catch((e) => console.error('bot update failed:', e.message));
  };
}

// Registers webhook, menu button and commands. Never throws: the web app works without the bot hooks.
async function setupBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN, base = baseUrl();
  if (process.env.DISABLE_BOT === '1') return { ok: false, reason: 'DISABLE_BOT=1' };
  if (!token || !base) return { ok: false, reason: 'set PUBLIC_URL (or deploy on Render) to enable the /start greeting' };
  const out = { ok: true, username: null };
  try {
    const me = await tgCall(token, 'getMe');
    out.username = me.username;
    await tgCall(token, 'setWebhook', { url: `${base}/telegram/webhook`, secret_token: webhookSecret(token), allowed_updates: ['message'], drop_pending_updates: false });
    await tgCall(token, 'setMyCommands', { commands: [{ command: 'start', description: 'Начать игру' }, { command: 'play', description: 'Открыть арену' }, { command: 'help', description: 'Помощь' }] });
    await tgCall(token, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: base } } });
  } catch (e) { return { ok: false, reason: e.message }; }
  return out;
}

module.exports = { handleUpdate, webhookHandler, setupBot, webhookSecret, greeting, tgCall, baseUrl };
