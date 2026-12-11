-- Add participation gallery privacy controls and interpretable impact measurement fields
-- Safe additive migration preserving all existing schools, replies, and historical impact records.

ALTER TABLE replies ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1;
ALTER TABLE replies ADD COLUMN public_name TEXT NOT NULL DEFAULT '';

ALTER TABLE impact_metrics ADD COLUMN measurement_type TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE impact_metrics ADD COLUMN pride_rating INTEGER;
ALTER TABLE impact_metrics ADD COLUMN completed_count INTEGER;
ALTER TABLE impact_metrics ADD COLUMN session_key TEXT NOT NULL DEFAULT '';
