import { DEFAULT_SETTINGS, makeScheduler } from './scheduler.js';
import { badRequest } from '../../lib/http.js';

const KEYS = { request_retention: 'fsrs_request_retention', maximum_interval: 'fsrs_maximum_interval' };

export function getSettings(db) {
  const out = { ...DEFAULT_SETTINGS };
  for (const [name, key] of Object.entries(KEYS)) {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    if (row) out[name] = Number(row.value);
  }
  return out;
}

export function validateSettings(input) {
  const retention = Number(input?.request_retention);
  const maxInterval = Math.round(Number(input?.maximum_interval));
  if (!(retention >= 0.7 && retention <= 0.99)) throw badRequest('La rétention doit être comprise entre 70 % et 99 %');
  if (!(maxInterval >= 1 && maxInterval <= 365)) throw badRequest('L’intervalle maximum doit être compris entre 1 et 365 jours');
  return { request_retention: retention, maximum_interval: maxInterval };
}

export function saveSettings(db, input) {
  const settings = validateSettings(input);
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [name, key] of Object.entries(KEYS)) upsert.run(key, String(settings[name]));
  return settings;
}

export const schedulerFor = (db) => makeScheduler(getSettings(db));
