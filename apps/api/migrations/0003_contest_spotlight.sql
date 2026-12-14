ALTER TABLE contests ADD COLUMN spotlight_submission_id TEXT REFERENCES contest_submissions(id) ON DELETE SET NULL;
ALTER TABLE contests ADD COLUMN spotlight_ends_at TEXT;
ALTER TABLE contests ADD COLUMN spotlight_duration_sec INTEGER;
