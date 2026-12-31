// The only bridge between the page and the computer. Each function does one fixed thing.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('gatefoldDesktop', {
  platform: process.platform,
  version: process.argv.find((a) => a.startsWith('--gatefold-version='))?.split('=')[1] ?? '',
  setTitleBar: (symbol) => ipcRenderer.send('titlebar', String(symbol)),
  setPresence: (p) => ipcRenderer.invoke('presence', p),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
  spotifySignIn: (p) => ipcRenderer.invoke('spotify:signin', p),
  openSpotify: () => ipcRenderer.invoke('spotify:open'),
  secretGet: () => ipcRenderer.invoke('secret:get'),
  secretSet: (v) => ipcRenderer.invoke('secret:set', String(v)),
  onUpdate: (f) => { ipcRenderer.on('update', (_e, state) => f(state)); },
});
