const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('app', {
  load: () => ipcRenderer.sendSync('load'),
  save: (text) => ipcRenderer.send('save', text),
  log: (m) => ipcRenderer.send('log', m),
  started: () => ipcRenderer.send('started'),
  failed: (m) => ipcRenderer.send('failed', m),
  lock: () => ipcRenderer.send('lock'),
  quit: () => ipcRenderer.send('quit'),
});
