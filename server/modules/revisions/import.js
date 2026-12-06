import { Rating } from 'ts-fsrs';
import { parseCsv } from './csv.js';
import { grade, newCard, serializeCard, withDueDay } from './scheduler.js';
import { schedulerFor } from './settings.js';
import { isDay, parseDay, today } from '../../lib/dates.js';
import { transaction } from '../../db.js';
import { badRequest } from '../../lib/http.js';

// Import du tableau Calc : Date | Spot étudié | Durée (min) | Commentaire | Etudié ?
// - lignes « Oui » : révisions passées, rejouées dans FSRS avec la note « Bien » ;
// - lignes « Non » après la dernière révision : la plus ancienne devient la prochaine date prévue.
export function importCsv(db, text, { dryRun }) {
  const rows = parseCsv(text);
  if (!rows.length) throw badRequest('Fichier vide');

  const header = rows[0].map((h) => h.toLowerCase());
  const hasHeader = header.some((h) => h.includes('date')) && header.some((h) => h.includes('spot'));
  const col = (pattern, fallback) => {
    const i = hasHeader ? header.findIndex((h) => pattern.test(h.trim())) : -1;
    return i >= 0 ? i : fallback;
  };
  const idx = {
    date: col(/^date/, 0),
    spot: col(/spot/, 1),
    duration: col(/^dur/, 2),
    comment: col(/^comm/, 3),
    done: col(/^[ée]tudi/, 4), // « Etudié ? » (et pas « Spot étudié »)
  };

  const entries = [];
  const warnings = [];
  (hasHeader ? rows.slice(1) : rows).forEach((r, i) => {
    const spot = (r[idx.spot] ?? '').trim();
    if (!spot) return;
    const date = parseFrenchDate((r[idx.date] ?? '').trim());
    if (!date) {
      warnings.push(`Ligne ${i + (hasHeader ? 2 : 1)} ignorée : date illisible « ${r[idx.date]} »`);
      return;
    }
    const duration = parseInt((r[idx.duration] ?? '').trim(), 10);
    entries.push({
      date,
      spot,
      duration: Number.isFinite(duration) ? duration : null,
      comment: (r[idx.comment] ?? '').trim(),
      done: /^(oui|yes|x|1|vrai|true)$/i.test((r[idx.done] ?? '').trim()),
    });
  });

  const bySpot = new Map();
  for (const e of entries.sort((a, b) => a.date.localeCompare(b.date))) {
    const key = e.spot.toLowerCase();
    if (!bySpot.has(key)) bySpot.set(key, { name: e.spot, entries: [] });
    bySpot.get(key).entries.push(e);
  }

  const scheduler = schedulerFor(db);
  const existing = new Set(db.prepare('SELECT name FROM spots').all().map((s) => s.name.toLowerCase()));
  const plan = [];
  for (const [key, { name, entries: list }] of bySpot) {
    if (existing.has(key)) {
      warnings.push(`« ${name} » existe déjà : ses lignes sont ignorées`);
      continue;
    }
    plan.push(buildSpot(scheduler, name, list));
  }

  if (!dryRun) {
    transaction(db, () => {
      const insertSpot = db.prepare('INSERT INTO spots (name, card, due_date, created_at) VALUES (?, ?, ?, ?)');
      const insertReview = db.prepare(`INSERT INTO reviews
        (spot_id, review_date, reviewed_at, rating, duration_min, comment, card_before, due_before, next_due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const s of plan) {
        const { lastInsertRowid } = insertSpot.run(s.name, serializeCard(s.card), s.dueDay, new Date().toISOString());
        for (const r of s.reviews) {
          insertReview.run(lastInsertRowid, r.date, r.at.toISOString(), Rating.Good, r.duration, r.comment, r.cardBefore, r.dueBefore, r.nextDue);
        }
      }
    });
  }

  return {
    dryRun,
    warnings,
    spots: plan.map((s) => ({ name: s.name, reviews: s.reviews.length, dueDay: s.dueDay, dueFrom: s.dueFrom })),
  };
}

function buildSpot(scheduler, name, list) {
  const done = list.filter((e) => e.done && e.date <= today());
  let card = newCard(list[0].date);
  let dueDay = list[0].date;
  const reviews = [];
  for (const e of done) {
    const at = parseDay(e.date);
    at.setHours(20);
    const cardBefore = serializeCard(card);
    const dueBefore = dueDay;
    ({ card, dueDay } = grade(scheduler, card, Rating.Good, at));
    reviews.push({ date: e.date, at, duration: e.duration, comment: e.comment, cardBefore, dueBefore, nextDue: dueDay });
  }

  // Une date « Non » prévue dans le tableau après la dernière révision prime sur le calcul FSRS.
  const lastDone = done.at(-1)?.date ?? '';
  const planned = list.find((e) => !e.done && e.date > lastDone);
  let dueFrom = done.length ? 'fsrs' : 'tableau';
  if (planned) {
    dueDay = planned.date;
    card = withDueDay(card, dueDay);
    dueFrom = 'tableau';
  }
  if (reviews.length) reviews.at(-1).nextDue = dueDay;
  return { name, card, dueDay, dueFrom, reviews };
}

function parseFrenchDate(s) {
  if (isDay(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!m) return null;
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const day = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isDay(day) ? day : null;
}
