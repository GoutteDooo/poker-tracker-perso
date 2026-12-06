import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modules } from './modules/index.js';

const distDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

export function createApp(db, info = {}) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/app/info', (req, res) => res.json(info));

  for (const { path, router } of modules) app.use(`/api/${path}`, router(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue' }));

  if (existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (req, res) => res.sendFile(join(distDir, 'index.html')));
  }

  app.use((err, req, res, next) => {
    const status = err.status ?? 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Erreur interne' : err.message });
  });
  return app;
}
