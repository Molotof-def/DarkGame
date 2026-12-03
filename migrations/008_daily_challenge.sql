CREATE INDEX IF NOT EXISTS matches_challenge_day_idx
  ON matches ((stats->>'challengeDay'), game, telegram_id, score DESC)
  WHERE stats ? 'challengeDay';
