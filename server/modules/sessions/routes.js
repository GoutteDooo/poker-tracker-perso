import { crudRouter } from '../../lib/crud.js';
import { badRequest } from '../../lib/http.js';
import { minutesBetween } from '../../lib/dates.js';

export const KINDS = ['jeu', 'hors_table'];

export const sessionsRouter = (db) =>
  crudRouter(db, {
    table: 'sessions',
    fields: {
      kind: 'text', date: 'date', session_no: 'int', start_time: 'time', end_time: 'time', duration_min: 'int',
      activity_id: 'int', tables_count: 'int', stake: 'text', comment: 'text', feeling: 'int',
    },
    required: ['date'],
    orderBy: 'date DESC, start_time DESC, session_no DESC',
    beforeSave(row) {
      if ('kind' in row && !KINDS.includes(row.kind)) throw badRequest('Type de session invalide');
      // Avec une heure de début et de fin, la durée est calculée.
      if (row.start_time && row.end_time) row.duration_min = minutesBetween(row.start_time, row.end_time);
    },
    // Numéro de session auto, séparé par type : 1re, 2e… session de jeu (ou hors table) de la journée.
    beforeInsert(row, db) {
      row.kind ??= 'jeu';
      if (row.session_no == null) row.session_no = nextSessionNo(db, row.date, row.kind);
    },
  });

export function nextSessionNo(db, date, kind) {
  return db.prepare('SELECT COALESCE(MAX(session_no), 0) + 1 AS n FROM sessions WHERE date = ? AND kind = ?').get(date, kind).n;
}
