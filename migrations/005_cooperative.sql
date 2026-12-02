CREATE TABLE IF NOT EXISTS coop_rooms (
  id UUID PRIMARY KEY,
  host BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
  guest BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 0,
  state JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','won','lost','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (host<>guest)
);
CREATE INDEX IF NOT EXISTS coop_guest_idx ON coop_rooms(guest,updated_at DESC);
CREATE INDEX IF NOT EXISTS coop_host_idx ON coop_rooms(host,updated_at DESC);
