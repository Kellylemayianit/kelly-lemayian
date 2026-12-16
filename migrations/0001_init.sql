-- One flexible table. "collection" is just a label (photos, projects, baseball-quiz, writing, contact...).
-- Anything odd goes in "data" (JSON), so new kinds of content never need a migration.
CREATE TABLE items (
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
CREATE INDEX items_collection ON items(collection, pinned DESC, id DESC);
