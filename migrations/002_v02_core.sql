-- DARKGAMES v0.2: additive changes only. No existing column or row is dropped or rewritten.

-- players
ALTER TABLE players ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS friend_code TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS banned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS ban_reason TEXT;
ALTER TABLE players ALTER COLUMN friend_code SET DEFAULT upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
UPDATE players SET friend_code = upper(substr(md5(random()::text || telegram_id::text), 1, 8)) WHERE friend_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS players_friend_code_uidx ON players(friend_code);
CREATE INDEX IF NOT EXISTS players_rating_idx ON players(rating DESC);
CREATE INDEX IF NOT EXISTS players_username_idx ON players(lower(username));

-- matches
ALTER TABLE matches ADD COLUMN IF NOT EXISTS won BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS stats JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS session_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS matches_session_uidx ON matches(session_id) WHERE session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS matches_player_idx ON matches(telegram_id, played_at DESC);

-- achievements / notifications / daily claims
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS badge TEXT;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS reward_xp INT NOT NULL DEFAULT 0;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS sort INT NOT NULL DEFAULT 0;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'system';
CREATE INDEX IF NOT EXISTS notifications_player_idx ON notifications(telegram_id, created_at DESC);
ALTER TABLE daily_claims ADD COLUMN IF NOT EXISTS reward_tokens INT NOT NULL DEFAULT 20;
ALTER TABLE daily_claims ADD COLUMN IF NOT EXISTS reward_xp INT NOT NULL DEFAULT 0;
ALTER TABLE daily_claims ADD COLUMN IF NOT EXISTS day_index INT NOT NULL DEFAULT 1;

-- server-issued game sessions: every reward must come from one of these, exactly once
CREATE TABLE IF NOT EXISTS game_sessions (
 id UUID PRIMARY KEY,
 telegram_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 game TEXT NOT NULL,
 state JSONB NOT NULL DEFAULT '{}'::jsonb,
 status TEXT NOT NULL DEFAULT 'active',
 reject_reason TEXT,
 started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS game_sessions_player_idx ON game_sessions(telegram_id, game, status);
CREATE INDEX IF NOT EXISTS game_sessions_status_idx ON game_sessions(status, started_at DESC);

-- per-game records
CREATE TABLE IF NOT EXISTS player_games (
 telegram_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 game TEXT NOT NULL,
 plays INT NOT NULL DEFAULT 0,
 wins INT NOT NULL DEFAULT 0,
 best_score INT NOT NULL DEFAULT 0,
 total_score BIGINT NOT NULL DEFAULT 0,
 last_played TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY (telegram_id, game)
);
CREATE INDEX IF NOT EXISTS player_games_best_idx ON player_games(game, best_score DESC);
-- backfill from v0.1 match history (legacy games keep their original names)
INSERT INTO player_games(telegram_id, game, plays, wins, best_score, total_score, last_played)
SELECT telegram_id, game, COUNT(*), 0, MAX(score), SUM(score), MAX(played_at) FROM matches GROUP BY telegram_id, game
ON CONFLICT DO NOTHING;

-- weekly leaderboard
CREATE TABLE IF NOT EXISTS weekly_scores (
 week_start DATE NOT NULL,
 telegram_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 points INT NOT NULL DEFAULT 0,
 games INT NOT NULL DEFAULT 0,
 PRIMARY KEY (week_start, telegram_id)
);
CREATE INDEX IF NOT EXISTS weekly_scores_rank_idx ON weekly_scores(week_start, points DESC);

-- missions
CREATE TABLE IF NOT EXISTS mission_progress (
 telegram_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 mission_id TEXT NOT NULL,
 period_key TEXT NOT NULL,
 progress INT NOT NULL DEFAULT 0,
 claimed_at TIMESTAMPTZ,
 PRIMARY KEY (telegram_id, mission_id, period_key)
);

-- friends (mutual, created through friend codes / invite links)
CREATE TABLE IF NOT EXISTS friends (
 telegram_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 friend_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 PRIMARY KEY (telegram_id, friend_id),
 CHECK (telegram_id <> friend_id)
);

-- admin audit log
CREATE TABLE IF NOT EXISTS admin_audit (
 id BIGSERIAL PRIMARY KEY,
 admin_id BIGINT NOT NULL,
 action TEXT NOT NULL,
 target_id BIGINT,
 details JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
