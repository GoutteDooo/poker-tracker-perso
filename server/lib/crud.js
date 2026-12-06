import { Router } from 'express';
import { badRequest, notFound } from './http.js';
import { isDay } from './dates.js';

// Génère les routes REST (list / create / update / delete) d'un module simple.
// `fields` décrit les colonnes modifiables : { nom: 'text' | 'int' | 'real' | 'bool' | 'date' | 'time' }.
// `beforeSave(row)` valide/complète une ligne avant insertion ou modification ;
// `beforeInsert(row, db)` complète une ligne à l'insertion seulement (valeurs calculées, etc.).
export function crudRouter(db, { table, fields, orderBy = 'id DESC', required = [], beforeSave, beforeInsert }) {
  const router = Router();
  const columns = Object.keys(fields);

  const clean = (body, partial) => {
    const row = {};
    for (const [name, type] of Object.entries(fields)) {
      if (!(name in body)) continue;
      row[name] = coerce(name, type, body[name]);
    }
    if (!partial) {
      for (const name of required) {
        if (row[name] == null || row[name] === '') throw badRequest(`Le champ « ${name} » est obligatoire`);
      }
    }
    return row;
  };

  router.get('/', (req, res) => {
    res.json(db.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all());
  });

  router.post('/', (req, res) => {
    const row = clean(req.body ?? {}, false);
    beforeSave?.(row);
    beforeInsert?.(row, db);
    row.created_at = new Date().toISOString();
    const names = Object.keys(row);
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
      .run(...names.map((n) => row[n]));
    res.status(201).json(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(lastInsertRowid));
  });

  router.patch('/:id', (req, res) => {
    const row = clean(req.body ?? {}, true);
    beforeSave?.(row);
    const names = Object.keys(row).filter((n) => columns.includes(n));
    if (names.length) {
      const { changes } = db
        .prepare(`UPDATE ${table} SET ${names.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`)
        .run(...names.map((n) => row[n]), req.params.id);
      if (!changes) throw notFound();
    }
    const updated = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    if (!updated) throw notFound();
    res.json(updated);
  });

  router.delete('/:id', (req, res) => {
    const { changes } = db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
    if (!changes) throw notFound();
    res.status(204).end();
  });

  return router;
}

function coerce(name, type, value) {
  if (value === null || value === undefined || value === '') {
    return type === 'text' ? '' : type === 'bool' ? 0 : null;
  }
  switch (type) {
    case 'text':
      return String(value);
    case 'int':
    case 'real': {
      const n = Number(value);
      if (!Number.isFinite(n)) throw badRequest(`« ${name} » doit être un nombre`);
      return type === 'int' ? Math.round(n) : n;
    }
    case 'bool':
      return value ? 1 : 0;
    case 'date':
      if (!isDay(value)) throw badRequest(`« ${name} » doit être une date AAAA-MM-JJ`);
      return value;
    case 'time':
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw badRequest(`« ${name} » doit être une heure HH:MM`);
      return value;
    default:
      throw new Error(`Type inconnu : ${type}`);
  }
}
