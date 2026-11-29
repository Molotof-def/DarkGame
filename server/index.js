'use strict';
const { pool, migrate } = require('./db');
const { seedAchievements } = require('./lib/seed');
const { createApp } = require('./app');
const bot = require('./bot');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  if (!process.env.TELEGRAM_BOT_TOKEN) console.warn('WARNING: TELEGRAM_BOT_TOKEN is not set — Telegram authentication will reject every request.');
  const applied = await migrate();
  if (applied.length) console.log('Applied migrations:', applied.join(', '));
  await seedAchievements(pool);
  // housekeeping: drop stale unfinished sessions (finished ones are kept for audit for 60 days)
  const clean = () => pool.query(
    "DELETE FROM game_sessions WHERE (status<>'finished' AND started_at < NOW() - INTERVAL '2 days') OR started_at < NOW() - INTERVAL '60 days'")
    .catch((e) => console.error('cleanup failed', e.message));
  await clean();
  setInterval(clean, 6 * 3600 * 1000).unref();

  const port = process.env.PORT || 10000;
  const server = createApp().listen(port, () => {
    console.log(`DARKGAMES v0.4 listening on ${port}`);
    bot.setupBot().then((r) => {
      if (r.ok) { process.env.BOT_USERNAME_RESOLVED = r.username || ''; console.log(`Telegram bot @${r.username} ready (webhook set)`); }
      else console.warn('Telegram bot not configured:', r.reason);
    });
  });
  const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
main().catch((e) => { console.error(e); process.exit(1); });
