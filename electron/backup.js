import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KEEP = 15;
const DAY = 24 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, '0');

// Copie datée de poker.db, faite au démarrage (base fermée, donc cohérente) :
// à chaque nouvelle version installée, et au plus une fois par jour sinon. Les 15 plus récentes sont gardées.
export function backupDatabase({ dbFile, backupsDir, version, stateFile }) {
  if (!existsSync(dbFile)) return null;
  mkdirSync(backupsDir, { recursive: true });

  const lastVersion = existsSync(stateFile) ? readFileSync(stateFile, 'utf8').trim() : null;
  const backups = readdirSync(backupsDir).filter((f) => f.endsWith('.db')).sort();
  const latest = backups.at(-1);
  const recent = latest && Date.now() - statSync(join(backupsDir, latest)).mtimeMs < DAY;
  if (lastVersion === version && recent) return null;

  const d = new Date();
  const name = `poker-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}h${pad(d.getMinutes())}-v${version}.db`;
  const target = join(backupsDir, name);
  copyFileSync(dbFile, target);
  writeFileSync(stateFile, version);

  for (const old of readdirSync(backupsDir).filter((f) => f.endsWith('.db')).sort().slice(0, -KEEP)) {
    unlinkSync(join(backupsDir, old));
  }
  return target;
}

// Importe une base existante (et ses éventuels fichiers -wal / -shm, récupérés à l'ouverture).
export function importDatabase(source, dbFile) {
  copyFileSync(source, dbFile);
  for (const suffix of ['-wal', '-shm']) {
    if (existsSync(source + suffix)) copyFileSync(source + suffix, dbFile + suffix);
  }
}
