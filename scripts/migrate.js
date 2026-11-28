'use strict';
const { pool, migrate } = require('../server/db');
migrate().then((a) => { console.log(a.length ? `Applied: ${a.join(', ')}` : 'Database is up to date'); return pool.end(); })
  .catch((e) => { console.error(e.message); process.exit(1); });
