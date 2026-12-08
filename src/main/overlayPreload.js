'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayApi', {
  onOverlayEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('overlay:event', handler);
    return () => ipcRenderer.removeListener('overlay:event', handler);
  },
  setInteractive: (interactive) => ipcRenderer.send('overlay:setInteractive', Boolean(interactive)),
  focusMainWindow: () => ipcRenderer.send('overlay:focusMain'),
  hideOverlay: () => ipcRenderer.send('overlay:hide')
});
