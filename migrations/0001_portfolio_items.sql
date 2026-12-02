-- Adds the portfolio table to your existing D1 database. Safe to re-run; never touches other tables.
-- "collection" is just a label (photos, projects, baseball-quiz, writing, contact...). Anything odd goes in "data" (JSON).
CREATE TABLE IF NOT EXISTS portfolio_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  collection TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  media TEXT NOT NULL DEFAULT '[]',
  data TEXT NOT NULL DEFAULT '{}',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS portfolio_items_collection ON portfolio_items(collection, pinned DESC, id DESC);
