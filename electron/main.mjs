import { app, BrowserWindow, ipcMain, net, protocol, safeStorage, session, shell } from 'electron';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import updater from 'electron-updater';
import { activityFrom, Discord } from './discord.mjs';
import { signIn } from './spotify.mjs';

const here = dirname(fileURLToPath(import.meta.url)), ORIGIN = 'gatefold://app';
// A fixed address of our own keeps the library in one place between versions.
protocol.registerSchemesAsPrivileged([{ scheme: 'gatefold', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.setAppUserModelId('app.gatefold.player');
if (process.env.GATEFOLD_DATA) app.setPath('userData', process.env.GATEFOLD_DATA);

const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.youtube.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' blob: data: https:; object-src 'none'; base-uri 'none'; frame-src https://www.youtube.com; form-action 'none'";
const discord = new Discord();
let win = null;

const stateFile = () => join(app.getPath('userData'), 'window.json');
function savedBounds() { try { const b = JSON.parse(readFileSync(stateFile(), 'utf8')); return ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(b[k])) ? b : {}; } catch { return {}; } }

const openOutside = (url) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); };

function create() {
  const b = savedBounds();
  win = new BrowserWindow({
    width: b.width ?? 1360, height: b.height ?? 860, x: b.x, y: b.y, minWidth: 420, minHeight: 560, show: false, backgroundColor: '#0b0b0e', title: 'Gatefold',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden', ...(process.platform === 'darwin' ? {} : { titleBarOverlay: { color: '#00000000', symbolColor: '#a09dac', height: 34 } }),
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, additionalArguments: [`--gatefold-version=${app.getVersion()}`] },
  });
  if (b.maximised) win.maximize();
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    try { mkdirSync(app.getPath('userData'), { recursive: true }); writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximised: win.isMaximized() })); } catch { /* Position isn't worth stopping for. */ }
    for (const w of BrowserWindow.getAllWindows()) if (w !== win) w.destroy();
  });
  win.on('closed', () => { win = null; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) { e.preventDefault(); openOutside(url); } });
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    // The page may open one small window of its own: the mini player.
    if (url === 'about:blank' && frameName === 'gatefold-mini') return { action: 'allow', overrideBrowserWindowOptions: {
      width: 380, height: 150, minWidth: 280, minHeight: 120, maxWidth: 640, maxHeight: 460, alwaysOnTop: true, frame: false, titleBarStyle: 'default', titleBarOverlay: false, resizable: true, maximizable: false, fullscreenable: false, skipTaskbar: true, title: 'Gatefold mini player', show: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, preload: undefined },
    } };
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-create-window', (w) => { w.setAlwaysOnTop(true, 'floating'); w.setVisibleOnAllWorkspaces?.(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', (e) => e.preventDefault()); });
  void win.loadURL(ORIGIN + '/');
}

const fromApp = (e) => e.senderFrame?.url.startsWith(ORIGIN + '/');
function wire() {
  ipcMain.on('titlebar', (e, symbol) => { if (fromApp(e) && process.platform !== 'darwin' && /^#[0-9a-f]{6}$/i.test(symbol)) win?.setTitleBarOverlay({ color: '#00000000', symbolColor: symbol, height: 34 }); });
  ipcMain.handle('presence', async (e, p) => {
    if (!fromApp(e)) return { ok: false, error: 'Not allowed.' };
    if (!p || !/^\d{17,20}$/.test(String(p.id))) { discord.close(); return { ok: true }; }
    try { await discord.set(String(p.id), p.title ? activityFrom(p) : null); return { ok: true }; } catch (err) { return { ok: false, error: err.message }; }
  });

  // The Spotify sign-in is kept encrypted with the computer's own key store. Without one, it lasts until the app closes.
  const secretFile = join(app.getPath('userData'), 'spotify.bin'); let secret = '';
  ipcMain.handle('secret:get', (e) => { if (!fromApp(e)) return ''; if (!secret && safeStorage.isEncryptionAvailable()) try { secret = safeStorage.decryptString(readFileSync(secretFile)); } catch { /* Not connected yet. */ } return secret; });
  ipcMain.handle('secret:set', (e, v) => { if (!fromApp(e) || typeof v !== 'string' || v.length > 4000) return; secret = v; if (!v) rmSync(secretFile, { force: true }); else if (safeStorage.isEncryptionAvailable()) writeFileSync(secretFile, safeStorage.encryptString(v)); });
  ipcMain.handle('spotify:signin', async (e, p) => { if (!fromApp(e)) return { error: 'Not allowed.' }; try { const r = await signIn(p ?? {}, (url) => void shell.openExternal(url)); win?.focus(); return r; } catch (err) { return { error: err.message }; } });
  ipcMain.handle('spotify:open', async (e) => { if (!fromApp(e)) return false; try { await shell.openExternal('spotify:'); return true; } catch { return false; } });

  const { autoUpdater } = updater, tell = (s) => win?.webContents.send('update', s);
  autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true; autoUpdater.logger = null;
  autoUpdater.on('checking-for-update', () => tell({ state: 'checking' })); autoUpdater.on('update-not-available', () => tell({ state: 'latest' }));
  autoUpdater.on('update-available', (i) => tell({ state: 'downloading', version: i.version, percent: 0 })); autoUpdater.on('download-progress', (p) => tell({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => tell({ state: 'ready', version: i.version })); autoUpdater.on('error', () => tell({ state: 'error' }));
  const check = async () => { if (!app.isPackaged) { tell({ state: 'unavailable' }); return; } try { await autoUpdater.checkForUpdates(); } catch { tell({ state: 'error' }); } };
  ipcMain.handle('update:check', (e) => (fromApp(e) ? check() : undefined));
  ipcMain.on('update:install', (e) => { if (fromApp(e)) autoUpdater.quitAndInstall(); });
  if (app.isPackaged) { setTimeout(check, 8000); setInterval(check, 6 * 3600_000); }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => { discord.close(); app.quit(); });
  app.on('activate', () => { if (!win) create(); });
  app.whenReady().then(() => {
    protocol.handle('gatefold', async (req) => {
      const { hostname, pathname } = new URL(req.url);
      if (hostname !== 'app' || (pathname !== '/' && pathname !== '/index.html')) return new Response('Not found', { status: 404 });
      const file = await net.fetch(pathToFileURL(join(here, '../dist/index.html')).toString());
      return new Response(file.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP } });
    });
    const allowed = ['fullscreen', 'speaker-selection', 'clipboard-sanitized-write'];
    session.defaultSession.setPermissionRequestHandler((_w, p, done) => done(allowed.includes(p)));
    session.defaultSession.setPermissionCheckHandler((_w, p) => allowed.includes(p));
    // YouTube's player has to be told which app it is in, and pages with an address of our own don't say. https://developers.google.com/youtube/terms/required-minimum-functionality
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/*'] }, (d, done) => done({ requestHeaders: { ...d.requestHeaders, Referer: d.requestHeaders.Referer?.startsWith('http') ? d.requestHeaders.Referer : 'https://app.gatefold.player/' } }));
    wire(); create();
  });
}
