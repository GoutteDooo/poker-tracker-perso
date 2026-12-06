import { crudRouter } from '../../lib/crud.js';

export const goalsRouter = (db) =>
  crudRouter(db, {
    table: 'goals',
    fields: {
      title: 'text', kind: 'text', target: 'real', current: 'real', unit: 'text',
      start_date: 'date', end_date: 'date', status: 'text', notes: 'text',
    },
    required: ['title'],
    orderBy: "CASE status WHEN 'en_cours' THEN 0 ELSE 1 END, end_date IS NULL, end_date, id DESC",
  });
