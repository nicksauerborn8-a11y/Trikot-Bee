ALTER TABLE contests ADD COLUMN tournament_json TEXT;

CREATE TABLE IF NOT EXISTS contest_bracket_votes (
    id TEXT PRIMARY KEY,
    contest_id TEXT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    match_id TEXT NOT NULL,
    voter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chosen_submission_id TEXT NOT NULL REFERENCES contest_submissions(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (contest_id, match_id, voter_id)
);

CREATE INDEX IF NOT EXISTS idx_bracket_votes_contest_match ON contest_bracket_votes(contest_id, match_id);
