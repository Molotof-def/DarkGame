CREATE TABLE IF NOT EXISTS canyon_ghosts (
  telegram_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
  difficulty SMALLINT NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  revision INTEGER NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0),
  inputs JSONB NOT NULL CHECK (jsonb_typeof(inputs) = 'array'),
  PRIMARY KEY (telegram_id,difficulty,revision)
);
