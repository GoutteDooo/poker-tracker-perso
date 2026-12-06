# Poker Tracker

App locale pour structurer son parcours poker :

- **Révisions** : répétition espacée façon Anki (algorithme FSRS) sur tes spots, avec 4 boutons
  (À revoir / Difficile / Bien / Facile). Après chaque révision, la prochaine date est calculée ;
  si un autre spot est déjà prévu ce jour-là, l'app propose de décaler au prochain jour libre.
  Les spots se créent dans un arbre préflop façon GTO Wizard (3max ou HU, puis les actions de chaque joueur)
  avec un type d'adversaire (Fish, Reg ou Mixte) : le nom est généré, les doublons sont impossibles.
- **Agenda** : calendrier mensuel et vue semaine (révisions faites, prévues, en retard).
- **Bibliothèque** : arbre libre de situations de jeu (ex. HU › BB › Pot limpé vs Fish › Flop check-check › Turn probe).
  Chaque nœud a sa fiche : stratégie simplifiée, exceptions, réflexions, conclusions, statut, captures
  (Ctrl+V pour coller une image) et mains d'exemple liées aux Hand histories. Recherche instantanée.
- **Antisèche** : toutes les stratégies simplifiées d'une branche sur une page, pour un second écran ou l'impression.
- **Objectifs** : volume, winrate EV ou autre, avec barre de progression.
- **Journal de travail** : sessions de jeu (tables, limite, feeling) et sessions hors table (activité, liste extensible),
  avec heures de début et de fin ou chrono. Objectifs d'heures par semaine et par mois, calendrier des heures faites,
  historique sur 12 semaines et répartition du hors table par activité. Le temps des révisions de spots compte
  automatiquement dans le hors table.
- **Hand histories** : ID de main, commentaire ingame, analysée (ligne surlignée), analyseur, thème, conclusion.
- **Import Calc** : reprise de ton ancien tableau (export CSV).

Tout reste sur ton PC : les données (images comprises) sont dans `data/poker.db` (SQLite).
Pour sauvegarder, copie ce fichier quand l'app est arrêtée.

## Installation

Prérequis : [Node.js](https://nodejs.org) **22.13 ou plus récent** (LTS 22 ou 24).

```bash
npm install
npm run build
npm start
```

Puis ouvre http://localhost:3001.

## Développement

```bash
npm run dev     # API sur :3001 + interface Vite sur http://localhost:5173 (rechargement à chaud)
npm test        # tests de l'API
```

## Organisation du code

```
server/
  index.js, app.js        démarrage Express, montage des modules
  db.js                   SQLite (node:sqlite intégré à Node) + migrations
  migrations/NNN_*.sql    schéma, un fichier par évolution (ne jamais modifier un ancien)
  lib/crud.js             routes REST génériques pour les modules simples
  modules/
    index.js              registre des modules côté serveur
    revisions/            spots, révisions, FSRS (scheduler.js), agenda, import CSV
    library/              bibliothèque (arbre, fiches, images, mains liées, recherche, antisèche)
    worklog/              journal de travail (activités, objectifs d'heures, chrono, calendrier, statistiques)
    goals/ sessions/ hands/
shared/
  preflop.js              arbre préflop (actions possibles, nom des spots), utilisé par le serveur et l'interface
client/src/
  modules/index.jsx       registre des pages + menu
  modules/<module>/       pages React de chaque module
  components/             Modal, EntityForm (formulaire générique), DayPicker, AutoSaveText
```

### Ajouter un module

1. `server/migrations/008_mon_module.sql` : créer la table.
2. `server/modules/mon-module/routes.js` : en général un simple `crudRouter(db, { table, fields })`.
3. L'ajouter dans `server/modules/index.js`.
4. `client/src/modules/mon-module/MaPage.jsx` (s'inspirer de `HandsPage.jsx` : `useCrud` + `EntityForm`).
5. L'ajouter dans `client/src/modules/index.jsx` : il apparaît dans le menu.

### Réglages FSRS

Dans l'app : **Outils › Réglages**. Rétention visée (95 % par défaut ; plus haut = révisions plus fréquentes)
et intervalle maximum (60 jours par défaut), avec un aperçu des intervalles obtenus. Le bouton
« Recalculer les dates existantes » rejoue l'historique de chaque spot avec les nouveaux réglages
(aperçu avant application). Valeurs par défaut : `server/modules/revisions/scheduler.js`.
