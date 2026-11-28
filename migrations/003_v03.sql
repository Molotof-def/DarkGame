-- DARKGAMES v0.3: indexes only (new games and cosmetics need no schema change).
CREATE INDEX IF NOT EXISTS matches_game_idx ON matches(game, played_at DESC);
CREATE INDEX IF NOT EXISTS player_games_player_idx ON player_games(telegram_id);
CREATE INDEX IF NOT EXISTS inventory_player_idx ON inventory(telegram_id);
