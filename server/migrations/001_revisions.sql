CREATE TABLE spots (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  notes       TEXT NOT NULL DEFAULT '',          -- mémo permanent « à retenir »
  card        TEXT NOT NULL,                     -- état FSRS sérialisé (JSON)
  due_date    TEXT NOT NULL,                     -- prochaine révision (YYYY-MM-DD, heure locale)
  archived    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_spots_due ON spots(due_date);

CREATE TABLE reviews (
  id             INTEGER PRIMARY KEY,
  spot_id        INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  review_date    TEXT NOT NULL,                  -- YYYY-MM-DD
  reviewed_at    TEXT NOT NULL,                  -- horodatage ISO
  rating         INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
  duration_min   INTEGER,
  comment        TEXT NOT NULL DEFAULT '',
  card_before    TEXT NOT NULL,                  -- pour pouvoir annuler la révision
  due_before     TEXT NOT NULL,
  next_due_date  TEXT NOT NULL
);
CREATE INDEX idx_reviews_spot ON reviews(spot_id);
CREATE INDEX idx_reviews_date ON reviews(review_date);
