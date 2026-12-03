'use strict';

const crypto = require('node:crypto');
const REWARD = 120;
const CODE = /^[A-Z0-9]{4,12}$/i;
const cleanCode = (value) => typeof value === 'string' && CODE.test(value) ? value.toUpperCase() : null;

function botLink(prefix, code = '') {
  const name = process.env.BOT_USERNAME || process.env.BOT_USERNAME_RESOLVED || '';
  if (!/^[a-z0-9_]{5,32}$/i.test(name)) return null;
  const value=cleanCode(code);
  if (prefix && !value) return null;
  return 'https://t.me/' + name + (prefix ? '?start=' + prefix + value : '');
}

function ticketHash(token, userId, code, expires) {
  return crypto.createHmac('sha256', token).update(`darkgame-referral/${userId}/${code}/${expires}`).digest('hex');
}

function makeTicket(token, userId, code) {
  const value = cleanCode(code);
  if (!token || !value) return null;
  const expires = Math.floor(Date.now() / 1000) + 86400;
  return `${value}.${expires}.${ticketHash(token, userId, value, expires)}`;
}

function fromLaunch(user, ticket, token) {
  if (user.dev || user.restored) return null;
  if (user.start_param?.startsWith('r_')) return cleanCode(user.start_param.slice(2));
  if (typeof ticket !== 'string' || !token) return null;
  const match = /^([A-Z0-9]{4,12})\.(\d{10})\.([a-f0-9]{64})$/.exec(ticket);
  if (!match) return null;
  const [,code,expires,hash] = match;
  if (Number(expires) < Date.now()/1000) return null;
  const expected = ticketHash(token,user.id,code,expires);
  return crypto.timingSafeEqual(Buffer.from(hash,'hex'),Buffer.from(expected,'hex')) ? code : null;
}

async function recordReferral(c, userId, code) {
  if (!code) return;
  await c.query(`INSERT INTO referrals(invitee_id, inviter_id)
    SELECT $1, telegram_id FROM players WHERE friend_code=$2 AND NOT banned AND telegram_id<>$1
    ON CONFLICT DO NOTHING`,[userId,code]);
}
module.exports = { REWARD, botLink, makeTicket, fromLaunch, recordReferral };
