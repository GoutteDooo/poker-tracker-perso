import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(here, 'migrations');
export const DEFAULT_DB_FILE = join(here, '..', 'data', 'poker.db');

export function openDb(file = DEFAULT_DB_FILE) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // Journal classique (pas de WAL) : toutes les données sont toujours dans poker.db, seul fichier à sauvegarder.
  // Si un ancien poker.db-wal est présent à côté, SQLite le récupère et le fusionne dans poker.db au passage.
  db.exec('PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

// Applique dans l'ordre les fichiers server/migrations/NNN_*.sql pas encore joués.
// Pour faire évoluer le schéma : ajouter un nouveau fichier, ne jamais modifier un ancien.
function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = new Set(db.prepare('SELECT name FROM schema_migrations').all().map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const name of files) {
    if (applied.has(name)) continue;
    transaction(db, () => {
      db.exec(readFileSync(join(MIGRATIONS_DIR, name), 'utf8'));
      db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)').run(name, new Date().toISOString());
    });
  }
}

export function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
