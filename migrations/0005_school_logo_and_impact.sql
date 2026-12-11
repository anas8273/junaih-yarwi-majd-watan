-- Optional school logo and tenant-scoped learning impact metrics
ALTER TABLE schools ADD COLUMN logo_data TEXT;

CREATE TABLE IF NOT EXISTS impact_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  quiz_score INTEGER,
  quiz_total INTEGER,
  pre_rating INTEGER,
  post_rating INTEGER,
  satisfaction INTEGER,
  role TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_impact_school_id ON impact_metrics(school_id, id DESC);

-- Seed 6 demo quiz completions strictly into __showcase__ (idempotent, D1-safe individual inserts)
INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'quiz', 8, 8, NULL, NULL, NULL, 'طالبة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'quiz') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'quiz', 7, 8, NULL, NULL, NULL, 'طالبة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'quiz') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'quiz', 8, 8, NULL, NULL, NULL, 'معلمة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'quiz') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'quiz', 7, 8, NULL, NULL, NULL, 'ولي أمر'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'quiz') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'quiz', 8, 8, NULL, NULL, NULL, 'مديرة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'quiz') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'quiz', 6, 8, NULL, NULL, NULL, 'ولية أمر'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'quiz') < 6;

-- Seed 6 demo pre/post impact surveys strictly into __showcase__ (idempotent, D1-safe individual inserts)
INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'survey', NULL, NULL, 2, 5, 5, 'طالبة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'survey') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'survey', NULL, NULL, 3, 5, 5, 'طالبة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'survey') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'survey', NULL, NULL, 2, 5, 5, 'معلمة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'survey') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'survey', NULL, NULL, 3, 5, 4, 'ولي أمر'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'survey') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'survey', NULL, NULL, 2, 4, 5, 'ولية أمر'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'survey') < 6;

INSERT INTO impact_metrics (school_id, event_type, quiz_score, quiz_total, pre_rating, post_rating, satisfaction, role)
SELECT s.id, 'survey', NULL, NULL, 3, 5, 5, 'مديرة'
FROM schools s WHERE s.slug = '__showcase__' AND (SELECT COUNT(*) FROM impact_metrics im WHERE im.school_id = s.id AND im.event_type = 'survey') < 6;
