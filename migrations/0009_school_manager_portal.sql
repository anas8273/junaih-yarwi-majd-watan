-- Per-school / teacher private management portal credentials, visits counter, and isolated sessions
-- Safe additive migration preserving all existing schools, replies, and historical impact records.

ALTER TABLE schools ADD COLUMN manager_username TEXT NOT NULL DEFAULT '';
ALTER TABLE schools ADD COLUMN manager_password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE schools ADD COLUMN manager_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE schools ADD COLUMN manager_updated_at TEXT NOT NULL DEFAULT '';
ALTER TABLE schools ADD COLUMN visits_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS school_sessions (
  token_hash TEXT PRIMARY KEY,
  school_id INTEGER NOT NULL,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_school_sessions_school ON school_sessions(school_id);
CREATE INDEX IF NOT EXISTS idx_school_sessions_expires ON school_sessions(expires_at);
