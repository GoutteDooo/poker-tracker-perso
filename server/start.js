import { openDb } from './db.js';
import { createApp } from './app.js';

// Démarre l'API + l'interface sur 127.0.0.1. Si le port demandé est pris, un port libre est choisi.
// `info` est exposé sur /api/app/info (version, emplacement des données…).
export function startServer({ dbFile, port = 3001, info = {} }) {
  const db = openDb(dbFile);
  const app = createApp(db, { ...info, dataFile: dbFile });

  return new Promise((resolve, reject) => {
    const listen = (p, allowFallback) => {
      const server = app.listen(p, '127.0.0.1');
      server.once('listening', () => {
        const close = () => new Promise((done) => server.close(() => { db.close(); done(); }));
        resolve({ url: `http://127.0.0.1:${server.address().port}`, port: server.address().port, close });
      });
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && allowFallback) listen(0, false);
        else { db.close(); reject(err); }
      });
    };
    listen(port, true);
  });
}
