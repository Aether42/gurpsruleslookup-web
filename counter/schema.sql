-- One row per rule record (rule + book + page), with how many times it was opened.
CREATE TABLE IF NOT EXISTS lookups (
  rule TEXT NOT NULL,
  book TEXT NOT NULL,
  page TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (rule, book, page)
);
CREATE INDEX IF NOT EXISTS lookups_by_n ON lookups (n DESC);
