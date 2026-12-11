-- Reply moderation workflow (owner approval queue for public showcase & optional per-school approval)
-- Safe additive migration: all existing replies default to 'approved'.

ALTER TABLE replies ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved';

CREATE INDEX IF NOT EXISTS idx_replies_moderation ON replies(school_id, moderation_status, is_public, id DESC);
