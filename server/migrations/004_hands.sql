CREATE TABLE hands (
  id              INTEGER PRIMARY KEY,
  hand_id         TEXT NOT NULL,
  date            TEXT,
  comment_ingame  TEXT NOT NULL DEFAULT '',
  analyzed        INTEGER NOT NULL DEFAULT 0,
  analyzer        TEXT NOT NULL DEFAULT '',
  theme           TEXT NOT NULL DEFAULT '',
  conclusion      TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL
);
