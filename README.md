# Poker Tracker

Logiciel Windows pour structurer son parcours poker :

- **Révisions** : répétition espacée façon Anki (algorithme FSRS) sur des spots préflop créés dans un arbre
  façon GTO Wizard (3max ou HU, puis les actions de chaque joueur, contre Fish, Reg ou Mixte). 4 boutons
  (À revoir / Difficile / Bien / Facile) ; si un autre spot est déjà prévu le jour calculé, l'app propose
  de décaler au prochain jour libre.
- **Agenda** : calendrier mensuel et vue semaine (révisions faites, prévues, en retard).
- **Bibliothèque** : arbre libre de situations de jeu (surtout postflop), une fiche par nœud : stratégie
  simplifiée, exceptions, réflexions, conclusions, captures (Ctrl+V), mains d'exemple. Recherche instantanée.
- **Antisèche** : les stratégies simplifiées d'une branche sur une page (second écran, impression).
- **Objectifs** : volume, winrate EV ou autre, avec barre de progression.
- **Journal de travail** : sessions de jeu et hors table (heures de début/fin ou chrono), objectifs d'heures
  par semaine et par mois, calendrier des heures faites, historique sur 12 semaines.
- **Hand histories** : mains à analyser, surlignées une fois analysées.
- **Réglages** : rétention visée et intervalle maximum de FSRS, recalcul des dates existantes.

## Installation (Windows)

1. Télécharger `Poker-Tracker-Setup-x.y.z.exe` depuis la dernière
   [Release](https://github.com/GoutteDooo/poker-tracker-perso/releases/latest).
2. Le lancer. Windows peut afficher « Windows a protégé votre ordinateur » (logiciel non signé) :
   **Informations complémentaires › Exécuter quand même**.
3. Au premier lancement, l'app propose d'importer un `poker.db` existant.

Fermer la fenêtre laisse l'app dans la zone de notification (près de l'horloge). Clic droit sur l'icône :
ouvrir, dossier des données, rechercher une mise à jour, lancer au démarrage de Windows, quitter.

**Mises à jour** : automatiques. Au démarrage (puis toutes les 6 h), l'app télécharge la nouvelle version
et propose de redémarrer pour l'installer.

**Données** : `%APPDATA%\Poker Tracker\data\poker.db` (un seul fichier). Une copie est faite dans
`data\sauvegardes` à chaque nouvelle version et une fois par jour ; les 15 plus récentes sont gardées.

## Développement

Prérequis : Node.js 22.13 ou plus récent.

```bash
npm install
npm run dev     # API sur :3001 + interface sur http://localhost:5173 (rechargement à chaud)
npm run app     # le logiciel (fenêtre Electron) à partir des sources
npm test        # tests
```

### Publier une version

1. Augmenter `version` dans `package.json` (ex. `1.1.0`), committer et pousser sur `main`.
2. L'action GitHub « Release Windows » voit la nouvelle version, fabrique l'installateur et publie la
   Release `v1.1.0` ; les apps installées la détectent toutes seules. (Elle se lance aussi à la main
   depuis l'onglet Actions ; une version déjà publiée est ignorée.)

## Organisation du code

```
electron/                 logiciel Windows : fenêtre, zone de notification, mises à jour, sauvegardes
server/
  start.js                démarrage du serveur (utilisé par Electron et par `npm start`)
  app.js                  montage des modules Express
  db.js                   SQLite (node:sqlite intégré à Node) + migrations
  migrations/NNN_*.sql    schéma, un fichier par évolution (ne jamais modifier un ancien)
  lib/crud.js             routes REST génériques pour les modules simples
  modules/
    index.js              registre des modules côté serveur
    revisions/            spots, révisions, FSRS (scheduler.js, settings.js), agenda, import CSV
    library/              bibliothèque (arbre, fiches, images, mains liées, recherche, antisèche)
    worklog/              journal de travail (activités, objectifs d'heures, chrono, calendrier)
    goals/ sessions/ hands/
shared/
  preflop.js              arbre préflop (actions possibles, nom des spots), serveur + interface
client/src/
  modules/index.jsx       registre des pages + menu
  modules/<module>/       pages React de chaque module
  components/             Modal, EntityForm, DayPicker, AutoSaveText
build/icon.png            icône de l'app
```

### Ajouter un module

1. `server/migrations/008_mon_module.sql` : créer la table.
2. `server/modules/mon-module/routes.js` : en général un simple `crudRouter(db, { table, fields })`.
3. L'ajouter dans `server/modules/index.js`.
4. `client/src/modules/mon-module/MaPage.jsx` (s'inspirer de `HandsPage.jsx` : `useCrud` + `EntityForm`).
5. L'ajouter dans `client/src/modules/index.jsx` : il apparaît dans le menu.
