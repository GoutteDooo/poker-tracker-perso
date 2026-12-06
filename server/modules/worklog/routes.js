import { Router } from 'express';
import { badRequest, notFound } from '../../lib/http.js';
import { addDays, endOfMonth, isDay, startOfMonth, startOfWeek, toDay, today, toTime } from '../../lib/dates.js';
import { KINDS, nextSessionNo } from '../sessions/routes.js';

// Objectifs d'heures (en heures), par semaine et par mois, pour le jeu et le hors table.
const TARGET_KEYS = ['week_jeu', 'week_hors_table', 'month_jeu', 'month_hors_table'];
const HISTORY_WEEKS = 12;

export function worklogRouter(db) {
  const router = Router();

  // --- Activités hors table ---

  router.get('/activities', (req, res) => {
    res.json(db.prepare('SELECT id, name FROM activities ORDER BY position, name').all());
  });

  router.post('/activities', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    if (!name) throw badRequest('Le nom de l’activité est obligatoire');
    const existing = db.prepare('SELECT id, name FROM activities WHERE name = ?').get(name);
    if (existing) return res.json(existing);
    const { next } = db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM activities').get();
    const { lastInsertRowid } = db
      .prepare('INSERT INTO activities (name, position, created_at) VALUES (?, ?, ?)')
      .run(name, next, new Date().toISOString());
    res.status(201).json({ id: Number(lastInsertRowid), name });
  });

  // --- Objectifs d'heures ---

  const getTargets = () => {
    const rows = db.prepare(`SELECT key, value FROM settings WHERE key LIKE 'target_%'`).all();
    const out = Object.fromEntries(TARGET_KEYS.map((k) => [k, null]));
    for (const r of rows) out[r.key.slice('target_'.length)] = Number(r.value);
    return out;
  };

  router.get('/targets', (req, res) => res.json(getTargets()));

  router.put('/targets', (req, res) => {
    for (const key of TARGET_KEYS) {
      if (!(key in (req.body ?? {}))) continue;
      const raw = req.body[key];
      if (raw === null || raw === '') {
        db.prepare('DELETE FROM settings WHERE key = ?').run(`target_${key}`);
        continue;
      }
      const hours = Number(raw);
      if (!Number.isFinite(hours) || hours < 0) throw badRequest('Objectif invalide');
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        .run(`target_${key}`, String(hours));
    }
    res.json(getTargets());
  });

  // --- Minutes travaillées ---

  // Minutes par jour entre deux dates : jeu, hors table saisi, et révisions de spots (comptées en hors table).
  const minutesByDay = (from, to) => {
    const days = {};
    const day = (d) => (days[d] ??= { jeu: 0, hors_table: 0, revisions: 0 });
    for (const r of db.prepare(`SELECT date, kind, SUM(COALESCE(duration_min, 0)) AS m FROM sessions
                                WHERE date BETWEEN ? AND ? GROUP BY date, kind`).all(from, to)) {
      day(r.date)[r.kind] += r.m;
    }
    for (const r of db.prepare(`SELECT review_date AS date, SUM(COALESCE(duration_min, 0)) AS m FROM reviews
                                WHERE review_date BETWEEN ? AND ? GROUP BY review_date`).all(from, to)) {
      day(r.date).revisions += r.m;
    }
    return days;
  };

  const totals = (from, to) => {
    const t = { jeu: 0, hors_table: 0, revisions: 0 };
    for (const d of Object.values(minutesByDay(from, to))) for (const k in t) t[k] += d[k];
    return { from, to, jeu: t.jeu, hors_table: t.hors_table + t.revisions, revisions: t.revisions };
  };

  router.get('/calendar', (req, res) => {
    const { from, to } = req.query;
    if (!isDay(from) || !isDay(to)) throw badRequest('Paramètres from/to invalides');
    res.json({ today: today(), days: minutesByDay(from, to) });
  });

  router.get('/summary', (req, res) => {
    const t = today();
    const week = startOfWeek(t);
    const history = [];
    for (let i = HISTORY_WEEKS - 1; i >= 0; i--) {
      const from = addDays(week, -7 * i);
      history.push(totals(from, addDays(from, 6)));
    }
    const monthFrom = startOfMonth(t);
    const monthTo = endOfMonth(t);
    const activities = db
      .prepare(`SELECT COALESCE(a.name, 'Sans activité') AS name, SUM(COALESCE(s.duration_min, 0)) AS minutes
                FROM sessions s LEFT JOIN activities a ON a.id = s.activity_id
                WHERE s.kind = 'hors_table' AND s.date BETWEEN ? AND ? GROUP BY a.id ORDER BY minutes DESC`)
      .all(monthFrom, monthTo);
    const month = totals(monthFrom, monthTo);
    if (month.revisions) activities.push({ name: 'Révisions de spots (auto)', minutes: month.revisions, auto: true });
    activities.sort((a, b) => b.minutes - a.minutes);
    res.json({
      today: t,
      targets: getTargets(),
      week: totals(week, addDays(week, 6)),
      month,
      history,
      activities,
    });
  });

  // --- Chrono ---

  const getTimer = () =>
    db.prepare(`SELECT t.kind, t.activity_id, t.started_at, a.name AS activity_name
                FROM timer t LEFT JOIN activities a ON a.id = t.activity_id WHERE t.id = 1`).get() ?? null;

  router.get('/timer', (req, res) => res.json(getTimer()));

  router.post('/timer/start', (req, res) => {
    const { kind = 'jeu', activity_id = null } = req.body ?? {};
    if (!KINDS.includes(kind)) throw badRequest('Type de session invalide');
    if (getTimer()) throw badRequest('Un chrono est déjà lancé');
    db.prepare('INSERT INTO timer (id, kind, activity_id, started_at) VALUES (1, ?, ?, ?)')
      .run(kind, kind === 'hors_table' ? activity_id : null, new Date().toISOString());
    res.status(201).json(getTimer());
  });

  // Arrête le chrono et crée aussitôt la session (rien n'est perdu), à compléter ensuite.
  router.post('/timer/stop', (req, res) => {
    const timer = getTimer();
    if (!timer) throw notFound('Aucun chrono en cours');
    const start = new Date(timer.started_at);
    const end = new Date();
    const date = toDay(start);
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO sessions (kind, date, session_no, start_time, end_time, duration_min, activity_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(timer.kind, date, nextSessionNo(db, date, timer.kind), toTime(start), toTime(end),
        Math.max(1, Math.round((end - start) / 60_000)), timer.activity_id, end.toISOString());
    db.prepare('DELETE FROM timer').run();
    res.status(201).json(db.prepare('SELECT * FROM sessions WHERE id = ?').get(lastInsertRowid));
  });

  router.delete('/timer', (req, res) => {
    db.prepare('DELETE FROM timer').run();
    res.status(204).end();
  });

  return router;
}
