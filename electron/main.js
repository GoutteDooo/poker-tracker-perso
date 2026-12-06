import { app, BrowserWindow, dialog, Menu, nativeImage, shell, Tray } from 'electron';
import updater from 'electron-updater';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/start.js';
import { backupDatabase, importDatabase } from './backup.js';

// Logiciel Windows : le serveur de l'app tourne dans ce processus, l'interface s'affiche dans une fenêtre.
// Fermer la fenêtre la cache ; l'app reste dans la zone de notification jusqu'à « Quitter ».

const { autoUpdater } = updater;
const here = dirname(fileURLToPath(import.meta.url));
const ICON = join(here, '..', 'build', 'icon.png');
const PORT = 47821; // port fixe : les préférences d'affichage (localStorage) sont conservées d'un lancement à l'autre
const UPDATE_EVERY = 6 * 60 * 60 * 1000;

if (process.env.POKER_USER_DATA) app.setPath('userData', process.env.POKER_USER_DATA);

// %APPDATA%\Poker Tracker\data : poker.db et ses sauvegardes, à part des fichiers internes de la fenêtre.
const dataDir = join(app.getPath('userData'), 'data');
const dbFile = join(dataDir, 'poker.db');
const backupsDir = join(dataDir, 'sauvegardes');

let win = null;
let tray = null;
let server = null;
let quitting = false;
let hintShown = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  app.whenReady().then(boot).catch((err) => {
    dialog.showErrorBox('Poker Tracker', `Démarrage impossible :\n${err.stack ?? err}`);
    app.exit(1);
  });
}

async function boot() {
  app.setAppUserModelId('com.gouttedooo.pokertracker');
  Menu.setApplicationMenu(null);
  mkdirSync(dataDir, { recursive: true });

  if (!existsSync(dbFile)) await offerImport();
  backupDatabase({ dbFile, backupsDir, version: app.getVersion(), stateFile: join(dataDir, 'derniere-version.txt') });

  server = await startServer({
    dbFile,
    port: PORT,
    info: { version: app.getVersion(), mode: 'desktop', dataDir, backupsDir },
  });

  createTray();
  createWindow();
  setupUpdates();
}

// Premier lancement : reprendre la base utilisée jusqu'ici (dossier data\ de l'ancienne version).
async function offerImport() {
  const { response } = await dialog.showMessageBox({
    type: 'question',
    title: 'Poker Tracker',
    message: 'Bienvenue dans Poker Tracker',
    detail: 'Veux-tu reprendre tes données existantes ? Choisis le fichier poker.db du dossier data de ton ancienne installation.',
    buttons: ['Importer mon poker.db…', 'Commencer avec une base vide'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0) return;
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Choisir le fichier poker.db',
    filters: [{ name: 'Base Poker Tracker', extensions: ['db'] }],
    properties: ['openFile'],
  });
  if (!canceled && filePaths[0]) importDatabase(filePaths[0], dbFile);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Poker Tracker',
    icon: ICON,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f4f5f2',
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(server.url);

  // Les liens externes (et « Ouvrir en grand » d'une capture) s'ouvrent dans le navigateur.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(server.url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  win.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
    if (!hintShown && tray && process.platform === 'win32') {
      tray.displayBalloon({
        iconType: 'info',
        title: 'Poker Tracker reste ouvert',
        content: 'L’app continue dans la zone de notification. Clic droit sur l’icône › Quitter pour la fermer.',
      });
      hintShown = true;
    }
  });
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Poker Tracker');
  tray.on('click', showWindow);
  tray.on('double-click', showWindow);
  refreshTrayMenu();
}

function refreshTrayMenu() {
  const startsWithWindows = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Ouvrir Poker Tracker', click: showWindow },
    { type: 'separator' },
    { label: 'Ouvrir le dossier des données', click: () => shell.openPath(dataDir) },
    { label: 'Rechercher une mise à jour', enabled: app.isPackaged, click: () => checkForUpdates(true) },
    {
      label: 'Lancer au démarrage de Windows',
      type: 'checkbox',
      checked: startsWithWindows,
      click: (item) => { app.setLoginItemSettings({ openAtLogin: item.checked }); refreshTrayMenu(); },
    },
    { type: 'separator' },
    { label: `Version ${app.getVersion()}`, enabled: false },
    { label: 'Quitter', click: quit },
  ]));
}

function quit() {
  quitting = true;
  app.quit();
}

app.on('before-quit', () => { quitting = true; });

// La base est refermée proprement avant la sortie.
let closed = false;
app.on('will-quit', (event) => {
  if (closed || !server) return;
  event.preventDefault();
  server.close().finally(() => { closed = true; app.quit(); });
});

// --- Mises à jour automatiques (GitHub Releases) ---

let manualCheck = false;

function setupUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', async ({ version }) => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Mise à jour disponible',
      message: `La version ${version} de Poker Tracker est prête.`,
      detail: 'Redémarrer maintenant pour l’installer ? Sinon, elle sera installée à la prochaine fermeture de l’app (Quitter).',
      buttons: ['Redémarrer maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (response === 0) {
      quitting = true;
      autoUpdater.quitAndInstall();
    }
  });
  autoUpdater.on('update-not-available', () => {
    if (manualCheck) dialog.showMessageBox(win, { type: 'info', title: 'Poker Tracker', message: `Tu as déjà la dernière version (${app.getVersion()}).` });
    manualCheck = false;
  });
  autoUpdater.on('error', (err) => {
    if (manualCheck) dialog.showMessageBox(win, { type: 'warning', title: 'Poker Tracker', message: 'Impossible de vérifier les mises à jour.', detail: String(err?.message ?? err) });
    manualCheck = false;
  });

  checkForUpdates(false);
  setInterval(() => checkForUpdates(false), UPDATE_EVERY);
}

function checkForUpdates(manual) {
  manualCheck = manual;
  autoUpdater.checkForUpdates().catch(() => {});
}
