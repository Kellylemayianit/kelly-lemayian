-- Clients, reports and asset requests.
-- users: id 1 is the owner (signs in with the WRITE_KEY secret). Clients get a personal key; only its SHA-256 hash is stored.
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','client')),
  key_hash TEXT UNIQUE,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  last_seen TEXT
);
INSERT INTO users(id,name,role) VALUES (1,'Kelly','owner');

-- Chats belong to a person. Everything that existed before this migration belongs to the owner.
ALTER TABLE chats ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
CREATE INDEX chats_user ON chats(user_id, updated_at);

-- Reports the owner writes. audience 'all' = every client (including future ones); 'some' = only the clients in report_recipients.
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  extras TEXT,
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all','some')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- Targeted deliveries and read receipts (one row per person per report once they open it, or when it is targeted).
CREATE TABLE report_recipients (
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  read_at TEXT,
  PRIMARY KEY (report_id, user_id)
);
CREATE INDEX report_recipients_user ON report_recipients(user_id, report_id);

-- "Please analyse this" requests from clients, always for a real DefiLlama chain or protocol.
CREATE TABLE asset_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('chain','protocol')),
  name TEXT NOT NULL,
  slug TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','working','delivered','declined','cancelled')),
  report_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX asset_requests_user ON asset_requests(user_id, id);
CREATE INDEX asset_requests_status ON asset_requests(status, id);
