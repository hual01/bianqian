const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getData: () => ipcRenderer.invoke('get-data'),
  saveData: (data) => ipcRenderer.send('save-data', data),
  getAutoLaunch: () => ipcRenderer.invoke('get-auto-launch'),
  setAutoLaunch: (flag) => ipcRenderer.send('set-auto-launch', flag),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  resizeWindow: (width, height) => ipcRenderer.send('resize-window', width, height)
});