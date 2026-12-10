const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  isMaximized: () => ipcRenderer.invoke('is-window-maximized'),
  getAnthropicKeyStatus: () => ipcRenderer.invoke('anthropic:key-status'),
  saveAnthropicApiKey: (apiKey) => ipcRenderer.invoke('anthropic:save-key', apiKey),
  clearAnthropicApiKey: () => ipcRenderer.invoke('anthropic:clear-key'),
  callAnthropic: (request) => ipcRenderer.invoke('anthropic:message', request),
  platform: process.platform,
});
