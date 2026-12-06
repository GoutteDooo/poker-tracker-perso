-- Spots construits depuis l'arbre préflop (les anciens spots saisis à la main gardent ces colonnes à NULL).
ALTER TABLE spots ADD COLUMN format TEXT;      -- 3max | HU
ALTER TABLE spots ADD COLUMN actions TEXT;     -- séquence JSON [{ pos, action }]
ALTER TABLE spots ADD COLUMN opponent TEXT;    -- fish | reg | mixte
ALTER TABLE spots ADD COLUMN path_key TEXT;    -- format + séquence, sans l'adversaire
CREATE INDEX idx_spots_path ON spots(path_key);
