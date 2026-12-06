import { crudRouter } from '../../lib/crud.js';

export const handsRouter = (db) =>
  crudRouter(db, {
    table: 'hands',
    fields: {
      hand_id: 'text', date: 'date', comment_ingame: 'text', analyzed: 'bool',
      analyzer: 'text', theme: 'text', conclusion: 'text',
    },
    required: ['hand_id'],
    orderBy: 'analyzed, COALESCE(date, created_at) DESC, id DESC',
  });
