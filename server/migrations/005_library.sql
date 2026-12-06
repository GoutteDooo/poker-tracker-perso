-- Bibliothèque : arbre libre de situations de jeu (surtout postflop), une fiche par nœud.
CREATE TABLE library_nodes (
  id           INTEGER PRIMARY KEY,
  parent_id    INTEGER REFERENCES library_nodes(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  position     INTEGER NOT NULL DEFAULT 0,        -- ordre parmi les frères
  strategy     TEXT NOT NULL DEFAULT '',          -- stratégie simplifiée (affichée dans l'antisèche)
  exceptions   TEXT NOT NULL DEFAULT '',
  reflections  TEXT NOT NULL DEFAULT '',
  conclusions  TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'a_etudier', -- a_etudier | en_cours | conclu
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX idx_library_nodes_parent ON library_nodes(parent_id);

-- Images stockées dans la base pour que data/poker.db reste l'unique fichier à sauvegarder.
CREATE TABLE library_images (
  id          INTEGER PRIMARY KEY,
  node_id     INTEGER NOT NULL REFERENCES library_nodes(id) ON DELETE CASCADE,
  mime        TEXT NOT NULL,
  data        BLOB NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_library_images_node ON library_images(node_id);

CREATE TABLE library_node_hands (
  node_id  INTEGER NOT NULL REFERENCES library_nodes(id) ON DELETE CASCADE,
  hand_id  INTEGER NOT NULL REFERENCES hands(id) ON DELETE CASCADE,
  PRIMARY KEY (node_id, hand_id)
);
