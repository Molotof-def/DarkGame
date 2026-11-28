-- DARKGAMES v0.1 baseline (identical to the v0.1 init schema). Safe on existing databases.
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
