/*
# DARKGAMES v0.2.1 — Daily rewards, game mastery, player stats

## New Tables
1. daily_rewards — 7-day reward claim tracking per player.
   - id, player_id, streak_day (1-7), claimed_date (date), dt_reward, claimed_at.
2. game_mastery — per-game mastery progression for each player.
   - id, player_id, game_id, mastery_xp, mastery_level, games_played, best_score, updated_at.
3. player_stats — aggregate stats (total playtime, etc).
   - id, player_id, total_playtime_sec, last_game_id, updated_at.

## Security
- RLS enabled, TO anon, authenticated, service_role. Same pattern as existing tables.
*/

CREATE TABLE IF NOT EXISTS daily_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  streak_day int NOT NULL DEFAULT 1,
  claimed_date date NOT NULL,
  dt_reward int NOT NULL DEFAULT 10,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, claimed_date)
);
ALTER TABLE daily_rewards ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON daily_rewards TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "dr_read_all" ON daily_rewards;
CREATE POLICY "dr_read_all" ON daily_rewards FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "dr_insert_any" ON daily_rewards;
CREATE POLICY "dr_insert_any" ON daily_rewards FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "dr_update_any" ON daily_rewards;
CREATE POLICY "dr_update_any" ON daily_rewards FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS game_mastery (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  mastery_xp int NOT NULL DEFAULT 0,
  mastery_level int NOT NULL DEFAULT 1,
  games_played int NOT NULL DEFAULT 0,
  best_score int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, game_id)
);
ALTER TABLE game_mastery ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON game_mastery TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "gm_read_all" ON game_mastery;
CREATE POLICY "gm_read_all" ON game_mastery FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "gm_insert_any" ON game_mastery;
CREATE POLICY "gm_insert_any" ON game_mastery FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "gm_update_any" ON game_mastery;
CREATE POLICY "gm_update_any" ON game_mastery FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS player_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
  total_playtime_sec int NOT NULL DEFAULT 0,
  last_game_id text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE player_stats ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON player_stats TO anon, authenticated, service_role;
DROP POLICY IF EXISTS "ps_read_all" ON player_stats;
CREATE POLICY "ps_read_all" ON player_stats FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "ps_insert_any" ON player_stats;
CREATE POLICY "ps_insert_any" ON player_stats FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "ps_update_any" ON player_stats;
CREATE POLICY "ps_update_any" ON player_stats FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_dr_player ON daily_rewards(player_id, claimed_date DESC);
CREATE INDEX IF NOT EXISTS idx_gm_player_game ON game_mastery(player_id, game_id);
CREATE INDEX IF NOT EXISTS idx_ps_player ON player_stats(player_id);
