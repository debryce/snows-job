// Snow's Job, as other people get it: just the game in a window. No microphone, no builder, nothing of the project
// around it. The player's save is kept in their own user folder (%APPDATA%\Snows Job).
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session } = require('electron');
const fs = require('fs');
const path = require('path');

const GAME = path.join(__dirname, 'game');
const DATA = process.env.SNOWSJOB_DATA || app.getPath('userData'); // the test script points this at an empty folder
if (process.env.SNOWSJOB_DATA) { fs.mkdirSync(DATA, { recursive: true }); app.setPath('userData', DATA); }
// (save.json is from the first version sent out, where the opening could be skipped. It is left alone: everyone starts anew.)
const SAVE = path.join(DATA, 'save2.json'), BACKUP = path.join(DATA, 'save2-backup.json'), LOG = path.join(DATA, 'log.txt');

if (!app.requestSingleInstanceLock()) app.exit();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu');
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// ---------- log ----------
fs.mkdirSync(DATA, { recursive: true });
try { if (fs.statSync(LOG).size > 1e6) fs.renameSync(LOG, LOG + '.old'); } catch {}
const log = (m) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${String(m).slice(0, 3000)}\n`); } catch {} };
process.on('uncaughtException', (e) => log(`app error: ${e.stack}`));
process.on('unhandledRejection', (e) => log(`app error: ${(e && e.stack) || e}`));

// ---------- the save ----------
// Written to a new file first and then swapped in, so a crash or power cut can't leave half a save. Once a minute the
// one before it is kept as a backup.
let backedUp = Date.now(), last = '';
function save(text) {
  if (typeof text !== 'string' || text.length < 2 || text === last) return;
  try {
    if (Date.now() - backedUp > 60000 && fs.existsSync(SAVE)) { fs.copyFileSync(SAVE, BACKUP); backedUp = Date.now(); }
    fs.writeFileSync(SAVE + '.tmp', text, { flush: false });
    fs.renameSync(SAVE + '.tmp', SAVE);
    last = text;
  } catch (e) { log(`save skipped: ${e.code || e.message}`); } // locked for a moment (a virus scanner): the next one follows in a second
}
function load() {
  for (const f of [SAVE, BACKUP]) {
    try {
      const s = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (!s || typeof s !== 'object') throw new Error('not a save');
      if (f === SAVE) { fs.copyFileSync(SAVE, BACKUP); backedUp = Date.now(); }
      return s;
    } catch (e) {
      if (e.code === 'ENOENT') continue;
      log(`${path.basename(f)}: ${e.message}`);
      try { fs.renameSync(f, f.replace('.json', '-damaged.json')); } catch {} // out of the way, but not thrown away
    }
  }
  return null;
}

// ---------- the game's files ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
async function serve(request) {
  const file = path.normalize(path.join(GAME, decodeURIComponent(new URL(request.url).pathname)));
  try {
    if (!file.startsWith(GAME + path.sep)) throw new Error('outside');
    const body = await fs.promises.readFile(file);
    return new Response(body, { headers: { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' } });
  } catch { return new Response('Not found', { status: 404 }); }
}

let win, started = false, closing = false, crashes = 0;
const HOME = 'game://app/index.html';
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => { if (!e.url.startsWith('game://app/')) e.preventDefault(); });
});

ipcMain.on('load', (e) => { e.returnValue = load(); });
ipcMain.on('save', (_e, text) => save(text));
ipcMain.on('log', (_e, m) => log(m));
ipcMain.on('started', () => { if (!started) log('started'); started = true; crashes = 0; });
ipcMain.on('quit', () => win?.close());
// Only something the player does may capture the mouse; the game also does it by itself (waking up, after a scene).
ipcMain.on('lock', () => { win?.webContents.executeJavaScript('window.__lockMouse()', true).catch(() => {}); });
ipcMain.on('failed', (_e, message) => { log(`did not start: ${message}`); if (!started) couldNotStart(); });

let asking = false;
async function couldNotStart() {
  if (asking || closing) return;
  asking = true;
  const had = fs.existsSync(SAVE);
  const { response } = await dialog.showMessageBox(win, {
    type: 'error', title: "Snow's Job", noLink: true, message: 'The game could not start.',
    detail: `Try again first. If it keeps happening${had ? ', a new game may work (your old save is kept next to it), and' : ','} please send this file to whoever gave you the game:\n${LOG}`,
    buttons: had ? ['Try again', 'New game', 'Quit'] : ['Try again', 'Quit'], defaultId: 0, cancelId: had ? 2 : 1,
  });
  asking = false;
  if (response === (had ? 2 : 1)) { closing = true; win.destroy(); return; }
  if (had && response === 1) for (const f of [SAVE, BACKUP]) { try { fs.renameSync(f, f.replace('.json', `-broken-${Date.now()}.json`)); } catch {} }
  win.loadURL(HOME);
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const ses = session.defaultSession, allowed = ['pointerLock', 'fullscreen'];
  ses.protocol.handle('game', serve);
  ses.setPermissionRequestHandler((_wc, p, cb) => cb(allowed.includes(p)));
  ses.setPermissionCheckHandler((_wc, p) => allowed.includes(p));
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true })); // the game is all here: it never goes online

  const windowed = process.argv.includes('--windowed');
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 800, minHeight: 500, fullscreen: !windowed, backgroundColor: '#000000', title: "Snow's Job", show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: !app.isPackaged },
  });
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && !i.isAutoRepeat && (i.code === 'F11' || (i.alt && i.code === 'Enter'))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.on('console-message', (e) => { if (e.level === 'error') log(`console: ${e.message}`); });
  win.webContents.on('unresponsive', () => { if (started) log('window froze'); });
  // The page crashed (usually the graphics driver): load it again from the last save. Not over and over, though.
  win.webContents.on('render-process-gone', (_e, d) => {
    if (closing || d.reason === 'clean-exit') return;
    log(`game stopped: ${d.reason}`); started = false;
    if (++crashes > 2) couldNotStart(); else win.loadURL(HOME);
  });
  // Closing, in whatever way, saves first.
  win.on('close', (e) => {
    if (closing) return;
    e.preventDefault(); closing = true;
    const bye = () => { if (!win.isDestroyed()) win.destroy(); };
    const timer = setTimeout(bye, 2000);
    win.webContents.executeJavaScript('window.__state ? window.__state() : null').then(save).catch(() => {}).finally(() => { clearTimeout(timer); bye(); });
  });
  log(`Snow's Job ${app.getVersion()}`);
  win.loadURL(HOME);
});
