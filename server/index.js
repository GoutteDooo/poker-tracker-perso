import { resolve } from 'node:path';
import { openDb, DEFAULT_DB_FILE } from './db.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const dbFile = resolve(process.env.POKER_DB ?? DEFAULT_DB_FILE);
const db = openDb(dbFile);
const server = createApp(db).listen(port, '127.0.0.1', () => {
  console.log(`Poker Tracker : http://localhost:${port}`);
  console.log(`Données : ${dbFile}`);
});

// Fermeture propre (Ctrl+C) : la base est refermée avant de quitter.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
