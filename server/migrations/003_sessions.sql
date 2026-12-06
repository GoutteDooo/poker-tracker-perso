CREATE TABLE sessions (
  id            INTEGER PRIMARY KEY,
  date          TEXT NOT NULL,
  session_no    INTEGER NOT NULL,
  duration_min  INTEGER,
  tables_count  INTEGER,
  stake         TEXT NOT NULL DEFAULT '',        -- limite jouée
  comment       TEXT NOT NULL DEFAULT '',
  feeling       INTEGER CHECK (feeling BETWEEN 1 AND 5),
  created_at    TEXT NOT NULL
);
CREATE INDEX idx_sessions_date ON sessions(date);
