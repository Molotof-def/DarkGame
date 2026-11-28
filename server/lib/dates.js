'use strict';
// All period math is UTC so missions, calendar and weekly boards agree.
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
function weekKey(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7; // Monday = 0
  x.setUTCDate(x.getUTCDate() - dow);
  return dayKey(x);
}
function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(Date.UTC(y, m - 1, d + n)));
}
function nextDayStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
}
function nextWeekStart(d = new Date()) {
  const [y, m, dd] = weekKey(d).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd + 7));
}
// Consecutive-day streak ending today or yesterday from a list of 'YYYY-MM-DD' keys.
function streakFrom(keys, today = dayKey()) {
  const set = new Set(keys);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) { n++; cursor = addDays(cursor, -1); }
  return n;
}
module.exports = { dayKey, weekKey, addDays, nextDayStart, nextWeekStart, streakFrom };
