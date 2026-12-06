import { revisionsRouter } from './revisions/routes.js';
import { goalsRouter } from './goals/routes.js';
import { sessionsRouter } from './sessions/routes.js';
import { handsRouter } from './hands/routes.js';
import { libraryRouter } from './library/routes.js';
import { worklogRouter } from './worklog/routes.js';

// Registre des modules : pour en ajouter un, créer sa migration SQL, son router,
// puis l'ajouter ici (côté client : client/src/modules/index.jsx).
export const modules = [
  { path: 'revisions', router: revisionsRouter },
  { path: 'goals', router: goalsRouter },
  { path: 'sessions', router: sessionsRouter },
  { path: 'hands', router: handsRouter },
  { path: 'library', router: libraryRouter },
  { path: 'worklog', router: worklogRouter },
];
