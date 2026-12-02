'use strict';
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const url = process.env.DATABASE_URL || '';
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
const local = url && loopback.has(new URL(url).hostname);
const verifyTls = process.env.PGSSL === 'verify' || Boolean(process.env.PGSSL_CA_FILE);
const ca = process.env.PGSSL_CA_FILE ? fs.readFileSync(process.env.PGSSL_CA_FILE, 'utf8') : undefined;
const pool = new Pool({
  connectionString: url,
  ssl: local || process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: verifyTls, ...(ca ? {ca} : {}) },
  max: Number(process.env.PG_POOL_MAX || 10),
});
pool.on('error', (e) => console.error('pg pool error', e.message));

async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    try { await c.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw e;
  } finally {
    c.release();
  }
}

// Plain-SQL migrations applied once, in filename order, under an advisory lock.
async function migrate(dir = path.join(__dirname, '..', 'migrations')) {
  const c = await pool.connect();
  try {
    await c.query('SELECT pg_advisory_lock(727001)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
    const done = new Set((await c.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const applied = [];
    for (const f of files) {
      if (done.has(f)) continue;
      const sql = fs.readFileSync(path.join(dir, f), 'utf8');
      try {
        await c.query('BEGIN');
        await c.query(sql);
        await c.query('INSERT INTO schema_migrations(name) VALUES($1)', [f]);
        await c.query('COMMIT');
        applied.push(f);
      } catch (e) {
        await c.query('ROLLBACK');
        throw new Error(`Migration ${f} failed: ${e.message}`);
      }
    }
    return applied;
  } finally {
    try { await c.query('SELECT pg_advisory_unlock(727001)'); } catch (_) { /* ignore */ }
    c.release();
  }
}

module.exports = { pool, tx, migrate };
