const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false }
});
const schema = `
CREATE TABLE IF NOT EXISTS players (
 telegram_id BIGINT PRIMARY KEY, username TEXT, first_name TEXT,
 level INT NOT NULL DEFAULT 1, xp INT NOT NULL DEFAULT 0,
 rating INT NOT NULL DEFAULT 0, dark_tokens INT NOT NULL DEFAULT 0,
 avatar TEXT NOT NULL DEFAULT '◆', frame TEXT NOT NULL DEFAULT 'default',
 profile_bg TEXT NOT NULL DEFAULT 'void', title TEXT NOT NULL DEFAULT 'Новичок',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS matches (
 id BIGSERIAL PRIMARY KEY, telegram_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
 game TEXT NOT NULL, score INT NOT NULL DEFAULT 0, xp_gain INT NOT NULL DEFAULT 0,
 token_gain INT NOT NULL DEFAULT 0, rating_change INT NOT NULL DEFAULT 0,
 played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS achievements (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, secret BOOLEAN DEFAULT FALSE,
 reward_tokens INT DEFAULT 0
);
CREATE TABLE IF NOT EXISTS player_achievements (
 telegram_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
 achievement_id TEXT REFERENCES achievements(id), unlocked_at TIMESTAMPTZ DEFAULT NOW(),
 PRIMARY KEY(telegram_id, achievement_id)
);
CREATE TABLE IF NOT EXISTS notifications (
 id BIGSERIAL PRIMARY KEY, telegram_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
 title TEXT NOT NULL, body TEXT NOT NULL, read BOOLEAN DEFAULT FALSE,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS inventory (
 telegram_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
 item_id TEXT NOT NULL, item_type TEXT NOT NULL, equipped BOOLEAN DEFAULT FALSE,
 PRIMARY KEY(telegram_id,item_id)
);
CREATE TABLE IF NOT EXISTS daily_claims (
 telegram_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
 claim_date DATE NOT NULL DEFAULT CURRENT_DATE, PRIMARY KEY(telegram_id,claim_date)
);
`;
async function init(){
 await pool.query(schema);
 const seeds = [
 ['first_win','Первая победа','Сыграй первую игру',false,15],
 ['ten_games','В игре','Заверши 10 игр',false,40],
 ['night_owl','Ночная сова','Сыграй поздним вечером',true,25],
 ['perfect_memory','Идеальная память','Набери 100 очков в Memory Rush',true,50],
 ['maze_runner','Следопыт','Заверши Dark Maze',false,20]
 ];
 for (const a of seeds) await pool.query(
  'INSERT INTO achievements(id,title,description,secret,reward_tokens) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO NOTHING',a);
}
module.exports={pool,init};
