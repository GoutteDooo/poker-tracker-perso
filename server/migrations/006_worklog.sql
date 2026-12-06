-- Journal de travail : sessions de jeu et sessions hors table, objectifs d'heures, chrono.
CREATE TABLE activities (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  position    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
-- Pas d'activité « Révisions » : le temps du module Révisions est compté automatiquement.
INSERT INTO activities (name, position, created_at) VALUES
  ('Étude postflop', 1, datetime('now')),
  ('Analyse de mains', 2, datetime('now')),
  ('Vidéo / formation', 3, datetime('now')),
  ('Coaching', 4, datetime('now')),
  ('Mental game', 5, datetime('now')),
  ('Revue de base de données', 6, datetime('now')),
  ('Autre', 7, datetime('now'));

ALTER TABLE sessions ADD COLUMN kind TEXT NOT NULL DEFAULT 'jeu';   -- jeu | hors_table
ALTER TABLE sessions ADD COLUMN activity_id INTEGER REFERENCES activities(id) ON DELETE SET NULL;
ALTER TABLE sessions ADD COLUMN start_time TEXT;                     -- HH:MM
ALTER TABLE sessions ADD COLUMN end_time TEXT;                       -- HH:MM

-- Réglages clé/valeur génériques (objectifs d'heures, etc.).
CREATE TABLE settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

-- Chrono en cours (au plus un).
CREATE TABLE timer (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  kind         TEXT NOT NULL,
  activity_id  INTEGER REFERENCES activities(id) ON DELETE SET NULL,
  started_at   TEXT NOT NULL
);
