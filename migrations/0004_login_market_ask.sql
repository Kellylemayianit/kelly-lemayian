-- Market tag + short version on reports, client passwords and sessions, and the per-day question log for "Ask about this report".
ALTER TABLE reports ADD COLUMN market TEXT NOT NULL DEFAULT 'fx' CHECK (market IN ('fx','crypto'));
ALTER TABLE reports ADD COLUMN summary TEXT NOT NULL DEFAULT '';

-- Clients set their own email and password from their invite link. pass_hash looks like "iterations$salt$hash" (PBKDF2-SHA256).
ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN pass_hash TEXT;
ALTER TABLE users ADD COLUMN fails INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until TEXT;
CREATE UNIQUE INDEX users_email ON users(email) WHERE email IS NOT NULL;

-- A session is a random token; only its SHA-256 is stored. It is sent in the same x-rd-key header as every other key.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX sessions_user ON sessions(user_id);

-- One row per question asked about a report. status 'failed' rows do not count against the daily limit.
CREATE TABLE ask_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  report_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  q TEXT NOT NULL,
  a TEXT NOT NULL DEFAULT '',
  lookups TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX ask_user_day ON ask_log(user_id, day);
CREATE INDEX ask_thread ON ask_log(user_id, report_id, id);
CREATE INDEX ask_recent ON ask_log(created_at);
