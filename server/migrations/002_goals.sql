CREATE TABLE goals (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'volume',    -- volume | winrate_ev | autre
  target      REAL,
  current     REAL,
  unit        TEXT NOT NULL DEFAULT '',
  start_date  TEXT,
  end_date    TEXT,
  status      TEXT NOT NULL DEFAULT 'en_cours',  -- en_cours | atteint | abandonne
  notes       TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);
