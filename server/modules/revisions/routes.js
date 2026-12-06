import { Router } from 'express';
import { deserializeCard, grade, makeScheduler, newCard, RATINGS, replayReviews, serializeCard, simulate, withDueDay } from './scheduler.js';
import { getSettings, saveSettings, schedulerFor, validateSettings } from './settings.js';
import { importCsv } from './import.js';
import { addDays, diffDays, isDay, today } from '../../lib/dates.js';
import { badRequest, notFound } from '../../lib/http.js';
import { transaction } from '../../db.js';
import { fullSpotName, OPPONENTS, pathKey, replay } from '../../../shared/preflop.js';

export function revisionsRouter(db) {
  const router = Router();

  const SPOT_STATS = `
    SELECT s.id, s.name, s.notes, s.due_date, s.archived, s.created_at, s.format, s.actions, s.opponent, s.path_key,
           COUNT(r.id) AS reviews_count,
           COALESCE(SUM(r.duration_min), 0) AS total_minutes,
           MAX(r.review_date) AS last_review_date
    FROM spots s LEFT JOIN reviews r ON r.spot_id = s.id`;

  // Valide une séquence de l'arbre préflop et renvoie le nom généré.
  // Un spot par adversaire : Fish, Reg et Mixte peuvent coexister sur la même séquence.
  const checkTreeSpot = ({ format, actions, opponent }, excludeId = 0) => {
    if (!Array.isArray(actions)) throw badRequest('Séquence invalide');
    const clean = actions.map((a) => ({ pos: String(a?.pos), action: String(a?.action) }));
    let state;
    try {
      state = replay(format, clean);
    } catch (e) {
      throw badRequest(e.message);
    }
    if (!state.toAct) throw badRequest('Cette séquence termine le préflop : aucun spot à étudier');
    if (!OPPONENTS.some((o) => o.value === opponent)) throw badRequest('Choisis le type d’adversaire');
    const key = pathKey(format, clean);
    const clash = db.prepare('SELECT name FROM spots WHERE path_key = ? AND opponent = ? AND id != ?').get(key, opponent, excludeId);
    if (clash) throw badRequest(`Ce spot existe déjà : « ${clash.name} »`);
    const name = fullSpotName(format, clean, opponent);
    if (db.prepare('SELECT 1 FROM spots WHERE name = ? AND id != ?').get(name, excludeId)) throw badRequest(`Un spot s’appelle déjà « ${name} »`);
    return { name, format, actions: JSON.stringify(clean), opponent, path_key: key };
  };

  const getSpot = (id) => {
    const spot = db.prepare('SELECT * FROM spots WHERE id = ?').get(id);
    if (!spot) throw notFound('Spot introuvable');
    return spot;
  };

  // Spots (autres que `excludeId`) déjà prévus à cette date.
  const spotsDueOn = (day, excludeId = 0) =>
    db.prepare('SELECT id, name FROM spots WHERE due_date = ? AND archived = 0 AND id != ? ORDER BY name').all(day, excludeId);

  // Premier jour, à partir de `day` inclus, où aucun autre spot n'est prévu.
  const nextFreeDay = (day, excludeId = 0) => {
    const taken = new Set(
      db.prepare('SELECT due_date FROM spots WHERE due_date >= ? AND archived = 0 AND id != ?').all(day, excludeId).map((r) => r.due_date),
    );
    while (taken.has(day)) day = addDays(day, 1);
    return day;
  };

  const dayInfo = (day, excludeId) => {
    const taken = spotsDueOn(day, excludeId);
    return { date: day, taken, nextFree: taken.length ? nextFreeDay(day, excludeId) : day };
  };

  router.get('/dashboard', (req, res) => {
    const t = today();
    const due = db
      .prepare(`${SPOT_STATS} WHERE s.archived = 0 AND s.due_date <= ? GROUP BY s.id ORDER BY s.due_date, s.name`)
      .all(t)
      .map((s) => ({ ...s, days_late: diffDays(t, s.due_date) }));
    const doneToday = db
      .prepare(`SELECT r.*, s.name FROM reviews r JOIN spots s ON s.id = r.spot_id WHERE r.review_date = ? ORDER BY r.reviewed_at`)
      .all(t);
    const upcoming = db
      .prepare('SELECT id, name, due_date FROM spots WHERE archived = 0 AND due_date > ? AND due_date <= ? ORDER BY due_date, name')
      .all(t, addDays(t, 7));
    res.json({ today: t, due, doneToday, upcoming });
  });

  router.get('/agenda', (req, res) => {
    const { from, to } = req.query;
    if (!isDay(from) || !isDay(to)) throw badRequest('Paramètres from/to invalides');
    const planned = db
      .prepare('SELECT id AS spot_id, name, due_date AS date FROM spots WHERE archived = 0 AND due_date BETWEEN ? AND ? ORDER BY name')
      .all(from, to);
    const done = db
      .prepare(`SELECT r.id, r.spot_id, s.name, r.review_date AS date, r.rating, r.duration_min, r.comment
                FROM reviews r JOIN spots s ON s.id = r.spot_id
                WHERE r.review_date BETWEEN ? AND ? ORDER BY r.reviewed_at`)
      .all(from, to);
    res.json({ today: today(), planned, done });
  });

  router.get('/day-check', (req, res) => {
    if (!isDay(req.query.date)) throw badRequest('Date invalide');
    res.json(dayInfo(req.query.date, Number(req.query.exclude) || 0));
  });

  router.get('/spots', (req, res) => {
    res.json(db.prepare(`${SPOT_STATS} GROUP BY s.id ORDER BY s.archived, s.due_date, s.name`).all());
  });

  // Création depuis l'arbre (format + actions + adversaire) ; un nom libre reste accepté pour l'import.
  router.post('/spots', (req, res) => {
    const body = req.body ?? {};
    const firstDay = body.due_date ?? today();
    if (!isDay(firstDay)) throw badRequest('Date invalide');
    let tree = { name: String(body.name ?? '').trim(), format: null, actions: null, opponent: null, path_key: null };
    if (body.format) tree = checkTreeSpot(body);
    else if (!tree.name) throw badRequest('Le nom du spot est obligatoire');
    else if (db.prepare('SELECT 1 FROM spots WHERE name = ?').get(tree.name)) throw badRequest('Ce spot existe déjà');
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO spots (name, notes, card, due_date, created_at, format, actions, opponent, path_key)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(tree.name, String(body.notes ?? ''), serializeCard(newCard(firstDay)), firstDay, new Date().toISOString(),
        tree.format, tree.actions, tree.opponent, tree.path_key);
    res.status(201).json(getSpot(lastInsertRowid));
  });

  router.get('/spots/:id', (req, res) => {
    const spot = db.prepare(`${SPOT_STATS} WHERE s.id = ? GROUP BY s.id`).get(req.params.id);
    if (!spot) throw notFound('Spot introuvable');
    const reviews = db.prepare('SELECT * FROM reviews WHERE spot_id = ? ORDER BY reviewed_at DESC').all(spot.id);
    res.json({ ...spot, reviews: reviews.map(({ card_before, ...r }) => r) });
  });

  router.patch('/spots/:id', (req, res) => {
    const spot = getSpot(req.params.id);
    const body = req.body ?? {};
    // Rattachement à l'arbre (ancien spot) ou changement de séquence / d'adversaire : le nom est régénéré.
    if ('format' in body) {
      const tree = checkTreeSpot(body, spot.id);
      db.prepare('UPDATE spots SET name = ?, format = ?, actions = ?, opponent = ?, path_key = ? WHERE id = ?')
        .run(tree.name, tree.format, tree.actions, tree.opponent, tree.path_key, spot.id);
    }
    if ('name' in body) {
      if (spot.format) throw badRequest('Le nom d’un spot de l’arbre est généré automatiquement');
      const name = String(body.name).trim();
      if (!name) throw badRequest('Le nom du spot est obligatoire');
      if (db.prepare('SELECT 1 FROM spots WHERE name = ? AND id != ?').get(name, spot.id)) throw badRequest('Ce spot existe déjà');
      db.prepare('UPDATE spots SET name = ? WHERE id = ?').run(name, spot.id);
    }
    if ('notes' in body) db.prepare('UPDATE spots SET notes = ? WHERE id = ?').run(String(body.notes), spot.id);
    if ('archived' in body) db.prepare('UPDATE spots SET archived = ? WHERE id = ?').run(body.archived ? 1 : 0, spot.id);
    if ('due_date' in body) {
      if (!isDay(body.due_date)) throw badRequest('Date invalide');
      const card = withDueDay(deserializeCard(spot.card), body.due_date);
      db.prepare('UPDATE spots SET due_date = ?, card = ? WHERE id = ?').run(body.due_date, serializeCard(card), spot.id);
    }
    res.json(getSpot(spot.id));
  });

  router.delete('/spots/:id', (req, res) => {
    const { changes } = db.prepare('DELETE FROM spots WHERE id = ?').run(req.params.id);
    if (!changes) throw notFound('Spot introuvable');
    res.status(204).end();
  });

  // Aperçu des 4 boutons : date proposée pour chaque note, et conflits éventuels.
  router.get('/spots/:id/preview', (req, res) => {
    const spot = getSpot(req.params.id);
    const card = deserializeCard(spot.card);
    const scheduler = schedulerFor(db);
    const t = today();
    res.json(
      RATINGS.map(({ value, label }) => {
        const { dueDay } = grade(scheduler, card, value);
        return { rating: value, label, interval: diffDays(dueDay, t), ...dayInfo(dueDay, spot.id) };
      }),
    );
  });

  router.post('/spots/:id/reviews', (req, res) => {
    const spot = getSpot(req.params.id);
    const { rating, duration_min, comment = '', due_date } = req.body ?? {};
    if (![1, 2, 3, 4].includes(rating)) throw badRequest('Note invalide');
    if (due_date != null && !isDay(due_date)) throw badRequest('Date invalide');

    const now = new Date();
    let { card, dueDay } = grade(schedulerFor(db), deserializeCard(spot.card), rating, now);
    if (due_date) {
      dueDay = due_date;
      card = withDueDay(card, dueDay);
    }
    const duration = duration_min === '' || duration_min == null ? null : Math.round(Number(duration_min));

    const review = transaction(db, () => {
      const { lastInsertRowid } = db
        .prepare(`INSERT INTO reviews
          (spot_id, review_date, reviewed_at, rating, duration_min, comment, card_before, due_before, next_due_date)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(spot.id, today(), now.toISOString(), rating, Number.isFinite(duration) ? duration : null, String(comment), spot.card, spot.due_date, dueDay);
      db.prepare('UPDATE spots SET card = ?, due_date = ? WHERE id = ?').run(serializeCard(card), dueDay, spot.id);
      return db.prepare('SELECT * FROM reviews WHERE id = ?').get(lastInsertRowid);
    });
    const { card_before, ...rest } = review;
    res.status(201).json(rest);
  });

  router.patch('/reviews/:id', (req, res) => {
    const { duration_min, comment } = req.body ?? {};
    const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(req.params.id);
    if (!review) throw notFound('Révision introuvable');
    if (comment !== undefined) db.prepare('UPDATE reviews SET comment = ? WHERE id = ?').run(String(comment), review.id);
    if (duration_min !== undefined) {
      const d = duration_min === '' || duration_min === null ? null : Math.round(Number(duration_min));
      db.prepare('UPDATE reviews SET duration_min = ? WHERE id = ?').run(Number.isFinite(d) ? d : null, review.id);
    }
    res.json({ ok: true });
  });

  // Annule une révision : seule la plus récente d'un spot peut l'être, l'état FSRS précédent est restauré.
  router.delete('/reviews/:id', (req, res) => {
    const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(req.params.id);
    if (!review) throw notFound('Révision introuvable');
    const latest = db.prepare('SELECT id FROM reviews WHERE spot_id = ? ORDER BY reviewed_at DESC, id DESC LIMIT 1').get(review.spot_id);
    if (latest.id !== review.id) throw badRequest('Seule la dernière révision d’un spot peut être annulée');
    transaction(db, () => {
      db.prepare('UPDATE spots SET card = ?, due_date = ? WHERE id = ?').run(review.card_before, review.due_before, review.spot_id);
      db.prepare('DELETE FROM reviews WHERE id = ?').run(review.id);
    });
    res.status(204).end();
  });

  // --- Réglages de la répétition espacée ---

  router.get('/settings', (req, res) => res.json(getSettings(db)));

  router.put('/settings', (req, res) => res.json(saveSettings(db, req.body)));

  // Intervalles obtenus avec des réglages donnés, pour l'aperçu de la page Réglages.
  router.get('/settings/simulate', (req, res) => {
    const scheduler = makeScheduler(validateSettings(req.query));
    res.json({
      good: simulate(scheduler, 3, 7),
      hard: simulate(scheduler, 2, 7),
      easy: simulate(scheduler, 4, 5),
      again: simulate(scheduler, 1, 1)[0],
    });
  });

  // Recalcule la prochaine date de chaque spot déjà révisé en rejouant son historique avec les réglages actuels.
  // Les spots jamais révisés gardent leur date de première étude. `dryRun` (par défaut) ne modifie rien.
  router.post('/reschedule', (req, res) => {
    const dryRun = req.body?.dryRun !== false;
    const scheduler = schedulerFor(db);
    const spots = db.prepare('SELECT id, name, due_date FROM spots WHERE archived = 0 ORDER BY name').all();
    const reviewsOf = db.prepare('SELECT id, reviewed_at, rating FROM reviews WHERE spot_id = ? ORDER BY reviewed_at, id');
    const changes = [];
    for (const spot of spots) {
      const reviews = reviewsOf.all(spot.id);
      if (!reviews.length) continue;
      const { card, dueDay, cardBefore } = replayReviews(scheduler, reviews);
      changes.push({ id: spot.id, name: spot.name, old_due: spot.due_date, new_due: dueDay, card, cardBefore, lastReviewId: reviews.at(-1).id });
    }
    if (!dryRun) {
      transaction(db, () => {
        for (const c of changes) {
          db.prepare('UPDATE spots SET card = ?, due_date = ? WHERE id = ?').run(serializeCard(c.card), c.new_due, c.id);
          // La dernière révision reste annulable : son état « avant » est recalculé lui aussi.
          db.prepare('UPDATE reviews SET card_before = ?, next_due_date = ? WHERE id = ?').run(serializeCard(c.cardBefore), c.new_due, c.lastReviewId);
        }
      });
    }
    res.json({
      dryRun,
      today: today(),
      changes: changes.map(({ id, name, old_due, new_due }) => ({ id, name, old_due, new_due })).sort((a, b) => a.new_due.localeCompare(b.new_due)),
    });
  });

  router.post('/import', (req, res) => {
    res.json(importCsv(db, String(req.body?.csv ?? ''), { dryRun: req.body?.dryRun !== false }));
  });

  return router;
}
