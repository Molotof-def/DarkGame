CREATE TABLE IF NOT EXISTS referrals (
  invitee_id BIGINT PRIMARY KEY REFERENCES players(telegram_id) ON DELETE CASCADE,
  inviter_id BIGINT NOT NULL REFERENCES players(telegram_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  qualified_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  CHECK (invitee_id <> inviter_id),
  CHECK (claimed_at IS NULL OR qualified_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS referrals_inviter ON referrals(inviter_id);
