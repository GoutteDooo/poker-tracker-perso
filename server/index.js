import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { DEFAULT_DB_FILE } from './db.js';
import { startServer } from './start.js';

// Lancement en mode développement / terminal : `npm start`. Le logiciel Windows passe par electron/main.js.
const dbFile = resolve(process.env.POKER_DB ?? DEFAULT_DB_FILE);
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const { url, close } = await startServer({ dbFile, port: Number(process.env.PORT ?? 3001), info: { version, mode: 'terminal' } });
console.log(`Poker Tracker : ${url}`);
console.log(`Données : ${dbFile}`);

// Fermeture propre (Ctrl+C) : la base est refermée avant de quitter.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await close();
    process.exit(0);
  });
}
