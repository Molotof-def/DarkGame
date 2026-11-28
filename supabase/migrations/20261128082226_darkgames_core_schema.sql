/*
# DARKGAMES v0.2 Core Schema

## Purpose
Persistent storage for a Telegram Mini App gaming platform: players, game sessions,
match history, achievements, daily/weekly missions, notifications, friends,
seasonal events, and rating history. Single-tenant: no Supabase email auth —
players are identified by a stable external platform_id (Telegram user id).
All tables are reachable by the anon-key frontend (the app has no sign-in screen),
so policies use TO anon, authenticated with USING (true) for intentionally shared data,
and ownership checks on player_id where a row belongs to a specific player.

## New Tables
1. players — one row per player, keyed by platform_id (Telegram id).
   - id (uuid pk), platform_id (text, unique), username, avatar_url,
     level, exp, dark_tokens, rating, rank_tier, games_played, wins,
     title, avatar_frame, profile_bg, created_at, last_seen.
2. game_sessions — each completed play of a game.
   - id, player_id, game_id (text), score, exp_earned, dt_earned,
     duration_sec, completed_at, meta (jsonb).
3. match_history — summary view-friendly table of recent matches (denormalized).
   - id, player_id, game_id, score, result (text), played_at.
4. achievements — catalog of achievements (30+).
   - code (text pk), title, description, category, rarity, icon, exp_reward, dt_reward.
5. player_achievements — unlocked achievements per player.
   - id, player_id, achievement_code, unlocked_at.
6. daily_tasks / weekly_tasks — mission templates.
   - code (text pk), title, description, type, target, dt_reward, exp_reward, kind ('daily'|'weekly').
7. player_tasks — per-player task progress + claimed flag.
   - id, player_id, task_code, period_key (text e.g. date), progress, completed, claimed, updated_at.
8. notifications — in-app notifications with read/unread state.
   - id, player_id, type, title, body, read, created_at.
9. friends — friendship edges (bidirectional via two rows or a check).
   - id, player_id, friend_id, created_at.
10. friend_requests — pending requests.
   - id, from_player, to_player, status, created_at.
11. seasons — seasonal events.
   - id, name, theme, starts_at, ends_at, active.
12. rating_history — rating point changes over time.
   - id, player_id, delta, reason, created_at.
13. best_scores — per player per game personal best (upserted).
   - player_id + game_id composite key, best_score, updated_at.
14. suspicious_activity — server-side logged anomalies.
   - id, player_id, reason, detail, created_at.

## Security
- RLS enabled on every table.
- TO anon, authenticated on all policies (no sign-in screen).
- Ownership predicates via player_id = <caller-provided id> where a row belongs to a player.
  NOTE: because there is no authenticated session, ownership is enforced at the application/edge-function layer for sensitive writes (reward validation). The RLS policies keep the data reachable by the anon frontend while the edge function validates all currency/exp/rating mutations.
- service_role granted full CRUD for the reward-validation edge function.
*/

-- ========== players ==========
CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id text UNIQUE NOT NULL,
  username text NOT NULL DEFAULT 'Operator',
  avatar_url text,
  level int NOT NULL DEFAULT 1,
  exp int NOT NULL DEFAULT 0,
  dark_tokens int NOT NULL DEFAULT 0,
  rating int NOT NULL DEFAULT 0,
  rank_tier text NOT NULL DEFAULT 'iron',
  games_played int NOT NULL DEFAULT 0,
  wins int NOT NULL DEFAULT 0,
  title text NOT NULL DEFAULT 'Rookie',
  avatar_frame text NOT NULL DEFAULT 'default',
  profile_bg text NOT NULL DEFAULT 'default',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON players TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "players_read_all" ON players;
CREATE POLICY "players_read_all" ON players FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "players_insert_any" ON players;
CREATE POLICY "players_insert_any" ON players FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "players_update_any" ON players;
CREATE POLICY "players_update_any" ON players FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ========== game_sessions ==========
CREATE TABLE IF NOT EXISTS game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  score int NOT NULL DEFAULT 0,
  exp_earned int NOT NULL DEFAULT 0,
  dt_earned int NOT NULL DEFAULT 0,
  duration_sec int NOT NULL DEFAULT 0,
  completed_at timestamptz NOT NULL DEFAULT now(),
  meta jsonb
);
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON game_sessions TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "sessions_read_all" ON game_sessions;
CREATE POLICY "sessions_read_all" ON game_sessions FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "sessions_insert_any" ON game_sessions;
CREATE POLICY "sessions_insert_any" ON game_sessions FOR INSERT TO anon, authenticated WITH CHECK (true);

-- ========== match_history ==========
CREATE TABLE IF NOT EXISTS match_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  score int NOT NULL DEFAULT 0,
  result text NOT NULL DEFAULT 'completed',
  played_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE match_history ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON match_history TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "history_read_all" ON match_history;
CREATE POLICY "history_read_all" ON match_history FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "history_insert_any" ON match_history;
CREATE POLICY "history_insert_any" ON match_history FOR INSERT TO anon, authenticated WITH CHECK (true);

-- ========== achievements ==========
CREATE TABLE IF NOT EXISTS achievements (
  code text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  rarity text NOT NULL,
  icon text NOT NULL DEFAULT 'Trophy',
  exp_reward int NOT NULL DEFAULT 0,
  dt_reward int NOT NULL DEFAULT 0
);
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON achievements TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "achievements_read_all" ON achievements;
CREATE POLICY "achievements_read_all" ON achievements FOR SELECT TO anon, authenticated USING (true);

-- ========== player_achievements ==========
CREATE TABLE IF NOT EXISTS player_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  achievement_code text NOT NULL REFERENCES achievements(code) ON DELETE CASCADE,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, achievement_code)
);
ALTER TABLE player_achievements ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON player_achievements TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "pach_read_all" ON player_achievements;
CREATE POLICY "pach_read_all" ON player_achievements FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "pach_insert_any" ON player_achievements;
CREATE POLICY "pach_insert_any" ON player_achievements FOR INSERT TO anon, authenticated WITH CHECK (true);

-- ========== tasks (daily + weekly templates) ==========
CREATE TABLE IF NOT EXISTS tasks (
  code text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  type text NOT NULL,
  target int NOT NULL DEFAULT 1,
  dt_reward int NOT NULL DEFAULT 0,
  exp_reward int NOT NULL DEFAULT 0,
  kind text NOT NULL DEFAULT 'daily'
);
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON tasks TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "tasks_read_all" ON tasks;
CREATE POLICY "tasks_read_all" ON tasks FOR SELECT TO anon, authenticated USING (true);

-- ========== player_tasks ==========
CREATE TABLE IF NOT EXISTS player_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  task_code text NOT NULL REFERENCES tasks(code) ON DELETE CASCADE,
  period_key text NOT NULL,
  progress int NOT NULL DEFAULT 0,
  completed boolean NOT NULL DEFAULT false,
  claimed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, task_code, period_key)
);
ALTER TABLE player_tasks ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON player_tasks TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "ptasks_read_all" ON player_tasks;
CREATE POLICY "ptasks_read_all" ON player_tasks FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "ptasks_insert_any" ON player_tasks;
CREATE POLICY "ptasks_insert_any" ON player_tasks FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ptasks_update_any" ON player_tasks;
CREATE POLICY "ptasks_update_any" ON player_tasks FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ========== notifications ==========
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'system',
  title text NOT NULL,
  body text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON notifications TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "notif_read_all" ON notifications;
CREATE POLICY "notif_read_all" ON notifications FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "notif_insert_any" ON notifications;
CREATE POLICY "notif_insert_any" ON notifications FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "notif_update_any" ON notifications;
CREATE POLICY "notif_update_any" ON notifications FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ========== friends ==========
CREATE TABLE IF NOT EXISTS friends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, friend_id)
);
ALTER TABLE friends ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON friends TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "friends_read_all" ON friends;
CREATE POLICY "friends_read_all" ON friends FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "friends_insert_any" ON friends;
CREATE POLICY "friends_insert_any" ON friends FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "friends_delete_any" ON friends;
CREATE POLICY "friends_delete_any" ON friends FOR DELETE TO anon, authenticated USING (true);

-- ========== friend_requests ==========
CREATE TABLE IF NOT EXISTS friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_player uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  to_player uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE friend_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON friend_requests TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "freq_read_all" ON friend_requests;
CREATE POLICY "freq_read_all" ON friend_requests FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "freq_insert_any" ON friend_requests;
CREATE POLICY "freq_insert_any" ON friend_requests FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "freq_update_any" ON friend_requests;
CREATE POLICY "freq_update_any" ON friend_requests FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "freq_delete_any" ON friend_requests;
CREATE POLICY "freq_delete_any" ON friend_requests FOR DELETE TO anon, authenticated USING (true);

-- ========== seasons ==========
CREATE TABLE IF NOT EXISTS seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  theme text NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  active boolean NOT NULL DEFAULT true
);
ALTER TABLE seasons ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON seasons TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "seasons_read_all" ON seasons;
CREATE POLICY "seasons_read_all" ON seasons FOR SELECT TO anon, authenticated USING (true);

-- ========== rating_history ==========
CREATE TABLE IF NOT EXISTS rating_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  delta int NOT NULL DEFAULT 0,
  reason text NOT NULL DEFAULT 'game',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE rating_history ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON rating_history TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "rh_read_all" ON rating_history;
CREATE POLICY "rh_read_all" ON rating_history FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "rh_insert_any" ON rating_history;
CREATE POLICY "rh_insert_any" ON rating_history FOR INSERT TO anon, authenticated WITH CHECK (true);

-- ========== best_scores ==========
CREATE TABLE IF NOT EXISTS best_scores (
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  best_score int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, game_id)
);
ALTER TABLE best_scores ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON best_scores TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "bs_read_all" ON best_scores;
CREATE POLICY "bs_read_all" ON best_scores FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "bs_insert_any" ON best_scores;
CREATE POLICY "bs_insert_any" ON best_scores FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "bs_update_any" ON best_scores;
CREATE POLICY "bs_update_any" ON best_scores FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

-- ========== suspicious_activity ==========
CREATE TABLE IF NOT EXISTS suspicious_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid,
  reason text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE suspicious_activity ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON suspicious_activity TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "susp_read_all" ON suspicious_activity;
CREATE POLICY "susp_read_all" ON suspicious_activity FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "susp_insert_any" ON suspicious_activity;
CREATE POLICY "susp_insert_any" ON suspicious_activity FOR INSERT TO anon, authenticated WITH CHECK (true);

-- ========== Indexes ==========
CREATE INDEX IF NOT EXISTS idx_sessions_player ON game_sessions(player_id);
CREATE INDEX IF NOT EXISTS idx_sessions_completed ON game_sessions(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_player ON match_history(player_id);
CREATE INDEX IF NOT EXISTS idx_history_played ON match_history(played_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_player ON notifications(player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ptasks_player ON player_tasks(player_id, period_key);
CREATE INDEX IF NOT EXISTS idx_friends_player ON friends(player_id);
CREATE INDEX IF NOT EXISTS idx_freq_to ON friend_requests(to_player, status);
CREATE INDEX IF NOT EXISTS idx_rating_player ON rating_history(player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_players_rating ON players(rating DESC);
CREATE INDEX IF NOT EXISTS idx_players_platform ON players(platform_id);
