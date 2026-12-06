import Dashboard from './revisions/Dashboard.jsx';
import Agenda from './revisions/Agenda.jsx';
import SpotsPage from './revisions/SpotsPage.jsx';
import SpotPage from './revisions/SpotPage.jsx';
import ImportPage from './revisions/ImportPage.jsx';
import GoalsPage from './goals/GoalsPage.jsx';
import WorklogPage from './worklog/WorklogPage.jsx';
import HandsPage from './hands/HandsPage.jsx';
import LibraryPage from './library/LibraryPage.jsx';
import CheatSheetPage from './library/CheatSheetPage.jsx';
import SettingsPage from './settings/SettingsPage.jsx';

// Registre des pages. `nav` = libellé dans le menu (absent = page sans entrée de menu).
// Pour ajouter un module : créer son dossier, puis l'ajouter ici (et côté serveur dans server/modules/index.js).
export const routes = [
  { section: 'Révisions', path: '/', nav: 'Aujourd’hui', icon: '◉', element: <Dashboard /> },
  { section: 'Révisions', path: '/agenda', nav: 'Agenda', icon: '▦', element: <Agenda /> },
  { section: 'Révisions', path: '/spots', nav: 'Spots', icon: '♠', element: <SpotsPage /> },
  { path: '/spots/:id', element: <SpotPage /> },
  { section: 'Étude', path: '/bibliotheque', nav: 'Bibliothèque', icon: '❖', element: <LibraryPage /> },
  { path: '/bibliotheque/:id', element: <LibraryPage /> },
  { section: 'Étude', path: '/antiseche', nav: 'Antisèche', icon: '★', element: <CheatSheetPage /> },
  { section: 'Suivi', path: '/objectifs', nav: 'Objectifs', icon: '◎', element: <GoalsPage /> },
  { section: 'Suivi', path: '/journal', nav: 'Journal de travail', icon: '◷', element: <WorklogPage /> },
  { section: 'Suivi', path: '/mains', nav: 'Hand histories', icon: '☰', element: <HandsPage /> },
  { section: 'Outils', path: '/import', nav: 'Import Calc', icon: '⇪', element: <ImportPage /> },
  { section: 'Outils', path: '/reglages', nav: 'Réglages', icon: '⚙', element: <SettingsPage /> },
];
