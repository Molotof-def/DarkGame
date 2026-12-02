'use strict';
// auth.js requires ./db (pg). Provide a stub only if pg is not installed so this unit test runs anywhere.
let hasPg = true; try { require.resolve('pg'); } catch (_) { hasPg = false; }
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
if (!hasPg) { require.cache[require.resolve('../server/db')] = { id: 'db', filename: 'db', loaded: true, exports: { pool: {} } }; }
const { validateInitData } = require('../server/auth');

const TOKEN = '123456:TEST-TOKEN';
function sign(fields, token = TOKEN) {
  const p = new URLSearchParams(fields);
  const check = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  return p.toString();
}
const now = () => String(Math.floor(Date.now() / 1000));
const user = JSON.stringify({ id: 42, first_name: 'Ivan', username: 'ivan', photo_url: 'https://t.me/i/userpic/320/x.jpg' });

test('valid initData is accepted and user returned', () => {
  const u = validateInitData(sign({ auth_date: now(), query_id: 'AA', user, start_param: 'f_ABC12345' }), TOKEN);
  assert.strictEqual(u.id, 42);
  assert.strictEqual(u.start_param, 'f_ABC12345');
});
test('tampered, wrong-token, stale and malformed initData is rejected', () => {
  const good = sign({ auth_date: now(), user });
  assert.strictEqual(validateInitData(good.replace('Ivan', 'Eve'), TOKEN), null);
  assert.strictEqual(validateInitData(good, 'other:token'), null);
  assert.strictEqual(validateInitData(sign({ auth_date: String(Math.floor(Date.now() / 1000) - 90000), user }), TOKEN), null);
  assert.strictEqual(validateInitData('hash=zz', TOKEN), null);
  assert.strictEqual(validateInitData('', TOKEN), null);
  assert.strictEqual(validateInitData(good, ''), null);
  assert.strictEqual(validateInitData(sign({ auth_date: now(), user: '{bad' }), TOKEN), null);
});

test('rejects duplicate fields, nonpositive IDs and fractional timestamps', () => {
  const valid = sign({ auth_date: now(), user });
  assert.strictEqual(validateInitData(valid + '&hash=' + new URLSearchParams(valid).get('hash'), TOKEN), null);
  assert.strictEqual(validateInitData(sign({ auth_date: now(), user: '{"id":0}' }), TOKEN), null);
  assert.strictEqual(validateInitData(sign({ auth_date: now() + '.5', user }), TOKEN), null);
});
