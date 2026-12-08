'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tuanziApi', {
  listDrives: () => ipcRenderer.invoke('drives:list'),
  listRules: () => ipcRenderer.invoke('rules:list'),
  listProtectedZones: () => ipcRenderer.invoke('safety:protectedZones'),
  listThemes: () => ipcRenderer.invoke('themes:list'),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),

  startScan: (options) => ipcRenderer.invoke('scan:start', options),
  cancelScan: () => ipcRenderer.invoke('scan:cancel'),
  onScanProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('scan:progress', handler);
    return () => ipcRenderer.removeListener('scan:progress', handler);
  },

  startClean: (options) => ipcRenderer.invoke('clean:start', options),
  cancelClean: () => ipcRenderer.invoke('clean:cancel'),
  onCleanProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('clean:progress', handler);
    return () => ipcRenderer.removeListener('clean:progress', handler);
  },

  listHistory: () => ipcRenderer.invoke('history:list'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),

  openRecycleBin: () => ipcRenderer.invoke('system:openRecycleBin'),
  openStorageSettings: () => ipcRenderer.invoke('system:openStorageSettings'),
  revealInFolder: (targetPath) => ipcRenderer.invoke('system:revealInFolder', targetPath),
  pickSandboxDir: () => ipcRenderer.invoke('system:pickSandboxDir'),
  pickDancerGlb: () => ipcRenderer.invoke('dancer:pickGlb'),

  // C 盘大文件转存 D 盘 & C 盘高占用软件提醒
  scanLargeFiles: (options) => ipcRenderer.invoke('largeFiles:scan', options),
  cancelLargeFiles: () => ipcRenderer.invoke('largeFiles:cancel'),
  transferLargeFiles: (options) => ipcRenderer.invoke('largeFiles:transfer', options),
  trashLargeFiles: (options) => ipcRenderer.invoke('largeFiles:trash', options),
  pickTransferTargetDir: () => ipcRenderer.invoke('largeFiles:pickTargetDir'),
  openWindowsAppsSettings: () => ipcRenderer.invoke('largeFiles:openAppsSettings'),
  onLargeFilesProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('largeFiles:progress', handler);
    return () => ipcRenderer.removeListener('largeFiles:progress', handler);
  },
  onLargeTransferProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('largeFiles:transferProgress', handler);
    return () => ipcRenderer.removeListener('largeFiles:transferProgress', handler);
  },

  // 空文件夹安全扫描与回收站清理
  getEmptyFolderDefaultRoots: () => ipcRenderer.invoke('emptyFolders:getDefaultRoots'),
  pickEmptyFolderDir: () => ipcRenderer.invoke('emptyFolders:pickDir'),
  scanEmptyFolders: (options) => ipcRenderer.invoke('emptyFolders:scan', options),
  cancelEmptyFolders: () => ipcRenderer.invoke('emptyFolders:cancel'),
  cleanEmptyFolders: (options) => ipcRenderer.invoke('emptyFolders:clean', options),
  onEmptyFoldersProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('emptyFolders:progress', handler);
    return () => ipcRenderer.removeListener('emptyFolders:progress', handler);
  },
  onEmptyFoldersCleanProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('emptyFolders:cleanProgress', handler);
    return () => ipcRenderer.removeListener('emptyFolders:cleanProgress', handler);
  },

  demoOverlay: () => ipcRenderer.invoke('overlay:demo'),
  hideOverlay: () => ipcRenderer.invoke('overlay:hide')
});
