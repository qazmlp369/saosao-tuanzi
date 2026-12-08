'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { execFile } = require('node:child_process');
const { app, BrowserWindow, ipcMain, shell, dialog, screen } = require('electron');

const { getFixedDrives } = require('../core/driveService');
const { getDefaultScanRules } = require('../core/scanRules');
const { PROTECTED_ZONES_SUMMARY } = require('../core/pathSafety');
const { scanCleanupCandidates } = require('../core/scanner');
const { cleanConfirmedItems } = require('../core/cleaner');
const { createWinBatchTrasher } = require('../core/winBatchTrash');
const { HistoryStore } = require('../core/historyStore');
const { ExplorerTracker, computeOverlayBounds } = require('../core/explorerTracker');
const {
  scanLargeUserFiles,
  scanCDriveLargeApps,
  transferFilesToTarget
} = require('../core/largeFileService');
const {
  isSafeEmptyScanRoot,
  getDefaultEmptyScanRoots,
  scanEmptyFolders,
  cleanEmptyFolders
} = require('../core/emptyFolderService');

let mainWindow = null;
let overlayWindow = null;
let overlayReady = false;
let pendingOverlayMessages = [];
let explorerTracker = null;
let overlayGraceUntil = 0;
let pendingOverlayNavDir = null;
let activeScanController = null;
let activeCleanController = null;
let activeLargeScanController = null;
let activeTransferController = null;
let activeEmptyScanController = null;
let lastScanSnapshotMap = new Map();
let lastLargeFilesSnapshotMap = new Map();
let lastEmptyFoldersSnapshotMap = new Map();
let historyStore = null;

const DEFAULT_SETTINGS = {
  characterId: 'mochi',
  palette: 'cream',
  motionLevel: 'standard', // standard | light | static
  soundEnabled: false,
  explorerOverlayEnabled: true,
  dancerModel: 'michelle', // michelle | robot
  danceStageTheme: 'studio' // studio | midnight
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

async function loadSettings() {
  try {
    const raw = await fsp.readFile(getSettingsPath(), 'utf8');
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function saveSettings(partial) {
  const current = await loadSettings();
  const next = { ...current, ...partial };
  const dir = app.getPath('userData');
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(getSettingsPath(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

async function loadBuiltInThemes() {
  const themesDir = path.join(__dirname, '..', 'renderer', 'assets', 'themes');
  const themes = [];
  try {
    const entries = await fsp.readdir(themesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const manifestPath = path.join(themesDir, entry.name, 'theme.json');
      try {
        const raw = await fsp.readFile(manifestPath, 'utf8');
        const manifest = JSON.parse(raw);
        themes.push({
          ...manifest,
          baseUrl: `./assets/themes/${entry.name}`
        });
      } catch {
        // 跳过不完整主题包
      }
    }
  } catch {
    // 主题目录不存在时由渲染层自动降级为内置 SVG 兜底
  }
  return themes.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

// ---------- 透明置顶悬浮桌宠窗口管理 ----------
function sendToOverlay(payload) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  if (!overlayReady) {
    pendingOverlayMessages.push(payload);
    return;
  }
  overlayWindow.webContents.send('overlay:event', payload);
}

function ensureOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    return overlayWindow;
  }

  overlayReady = false;
  pendingOverlayMessages = [];

  overlayWindow = new BrowserWindow({
    width: 540,
    height: 330,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'overlayPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  overlayWindow.setAlwaysOnTop(true, 'floating');
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });

  overlayWindow.webContents.once('did-finish-load', async () => {
    overlayReady = true;
    const settings = await loadSettings();
    sendToOverlay({
      type: 'settings',
      characterId: settings.characterId,
      palette: settings.palette,
      motionLevel: settings.motionLevel
    });
    for (const msg of pendingOverlayMessages) {
      sendToOverlay(msg);
    }
    pendingOverlayMessages = [];
  });

  overlayWindow.loadFile(path.join(__dirname, '..', 'renderer', 'overlay.html'));

  overlayWindow.on('closed', () => {
    overlayWindow = null;
    overlayReady = false;
    pendingOverlayMessages = [];
  });

  return overlayWindow;
}

function stopExplorerOverlay() {
  if (explorerTracker) {
    explorerTracker.stop();
    explorerTracker = null;
  }
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.hide();
  }
}

async function startExplorerOverlaySession({ initialTarget = 'shell:MyComputerFolder', firstDir = null } = {}) {
  const settings = await loadSettings();
  if (!settings.explorerOverlayEnabled) {
    return;
  }

  ensureOverlayWindow();
  sendToOverlay({
    type: 'settings',
    characterId: settings.characterId,
    palette: settings.palette,
    motionLevel: settings.motionLevel
  });

  if (explorerTracker) {
    explorerTracker.stop();
  }

  const tracker = new ExplorerTracker();
  explorerTracker = tracker;
  overlayGraceUntil = Date.now() + 9000;
  pendingOverlayNavDir = firstDir || (initialTarget && fs.existsSync(initialTarget) ? initialTarget : null);

  tracker.on('attached', () => {
    overlayGraceUntil = Date.now() + 9000;
    tracker.focusExplorer();
    const targetToNav = pendingOverlayNavDir || firstDir;
    if (targetToNav && fs.existsSync(targetToNav)) {
      // 确保哪怕 Win11 复用了已有窗口，也立刻精准导航到真正有待清理文件的目录，绝不停在用户原工作目录！
      setTimeout(() => {
        if (explorerTracker === tracker && tracker.isRunning()) {
          tracker.navigateTo(pendingOverlayNavDir || targetToNav, { force: true });
        }
      }, 260);
    }
  });

  tracker.on('bounds', (b) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const inGrace = Date.now() < overlayGraceUntil;
    const mainFocused = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused());
    const shouldShow = b.visible && !b.minimized && (b.isForeground || (inGrace && !mainFocused) || (inGrace && b.visible));
    if (!shouldShow) {
      if (overlayWindow.isVisible()) {
        overlayWindow.hide();
      }
      return;
    }

    const physRect = {
      x: Number(b.left) || 0,
      y: Number(b.top) || 0,
      width: Math.max(0, (Number(b.right) || 0) - (Number(b.left) || 0)),
      height: Math.max(0, (Number(b.bottom) || 0) - (Number(b.top) || 0))
    };

    const dipRect = screen.screenToDipRect(overlayWindow, physRect);
    const display = screen.getDisplayMatching(dipRect);
    const targetBounds = computeOverlayBounds(dipRect, display?.workArea || null);
    if (!targetBounds) return;

    overlayWindow.setBounds(targetBounds, false);
    if (!overlayWindow.isVisible()) {
      overlayWindow.showInactive();
    }
  });

  tracker.on('closed', () => {
    if (explorerTracker === tracker) {
      explorerTracker = null;
    }
    if (overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible()) {
      overlayWindow.hide();
    }
  });

  // 先启动 watcher 快照现有句柄，80ms 后由拥有前台焦点的 Electron 主进程亲自拉起 explorer.exe，
  // 让 Windows 11 原生授予资源管理器前台置顶权，100% 稳定弹出并展示悬浮桌宠小人！
  tracker.start({
    appPid: process.pid,
    initialTarget,
    pollMs: 65,
    noLaunch: true
  });

  setTimeout(() => {
    if (explorerTracker === tracker && tracker.isRunning()) {
      if (initialTarget && fs.existsSync(initialTarget)) {
        // 使用 /n 强制独立新开资源管理器窗口直达缓存目录，避免污染或卡在用户原有工作目录（如 dist）
        execFile('explorer.exe', ['/n', initialTarget], { windowsHide: false }, () => {});
      } else {
        execFile('explorer.exe', [initialTarget], { windowsHide: false }, () => {});
      }
    }
  }, 160);
}

function getTitleBarOverlayStyle(palette) {
  const isDark = palette === 'night';
  return {
    color: '#00000000',
    symbolColor: isDark ? '#F1F5F9' : '#0F172A',
    height: 48
  };
}

function syncMainWindowTheme(palette) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (typeof mainWindow.setTitleBarOverlay === 'function') {
    try {
      mainWindow.setTitleBarOverlay(getTitleBarOverlayStyle(palette));
    } catch {
      // 非支持平台忽略
    }
  }
}

// ---------- 主窗口 ----------
async function createMainWindow() {
  const settings = await loadSettings();
  const iconPath = path.join(__dirname, '..', 'renderer', 'assets', 'themes', 'mochi', 'idle.png');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 640,
    title: '扫扫团子',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: getTitleBarOverlayStyle(settings.palette),
    backgroundColor: settings.palette === 'night' ? '#090C12' : '#F2F5FA',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // 用户在展示演出后手动点回「扫扫团子」主窗口时，立刻收起悬浮小人，绝不遮挡主窗口
  mainWindow.on('focus', () => {
    if (Date.now() > overlayGraceUntil - 5500) {
      overlayGraceUntil = 0;
      if (overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible()) {
        overlayWindow.hide();
      }
    }
  });

  mainWindow.on('closed', () => {
    if (activeScanController) activeScanController.abort();
    if (activeCleanController) activeCleanController.abort();
    if (activeLargeScanController) activeLargeScanController.abort();
    if (activeTransferController) activeTransferController.abort();
    if (activeEmptyScanController) activeEmptyScanController.abort();
    stopExplorerOverlay();
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.destroy();
    }
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('drives:list', async () => {
    return await getFixedDrives();
  });

  ipcMain.handle('rules:list', async () => {
    const rules = getDefaultScanRules();
    return rules.map((r) => ({
      id: r.id,
      category: r.category,
      title: r.title,
      safetyLevel: r.safetyLevel || 'safe',
      safetyLabel: r.safetyLabel || '安全推荐',
      reason: r.reason,
      defaultChecked: r.defaultChecked,
      rootCount: r.roots.length,
      roots: r.roots
    }));
  });

  ipcMain.handle('safety:protectedZones', async () => {
    return PROTECTED_ZONES_SUMMARY;
  });

  ipcMain.handle('themes:list', async () => {
    return await loadBuiltInThemes();
  });

  ipcMain.handle('settings:get', async () => {
    return await loadSettings();
  });

  ipcMain.handle('settings:save', async (_event, partial) => {
    const next = await saveSettings(partial || {});
    syncMainWindowTheme(next.palette);
    sendToOverlay({
      type: 'settings',
      characterId: next.characterId,
      palette: next.palette,
      motionLevel: next.motionLevel
    });
    if (partial && partial.explorerOverlayEnabled === false) {
      stopExplorerOverlay();
    }
    return next;
  });

  ipcMain.handle('scan:start', async (event, payload = {}) => {
    if (activeScanController) {
      activeScanController.abort();
    }
    const controller = new AbortController();
    activeScanController = controller;

    const settings = await loadSettings();
    const customSandboxDir = payload.customSandboxDir || null;

    if (settings.explorerOverlayEnabled) {
      const defaultRules = getDefaultScanRules();
      const firstRealDir =
        customSandboxDir ||
        defaultRules.flatMap((r) => r.roots || []).find((d) => fs.existsSync(d)) ||
        null;

      await startExplorerOverlaySession({
        initialTarget: firstRealDir || 'shell:MyComputerFolder',
        firstDir: null
      });
      sendToOverlay({ type: 'scan-start' });
    }

    const seenMatchedDirsForNav = new Set();
    let pushedToOverlay = 0;

    try {
      const result = await scanCleanupCandidates({
        customSandboxDir,
        signal: controller.signal,
        onItemFound: (item, stats) => {
          if (!settings.explorerOverlayEnabled) return;

          // 只有真正发现待清理文件时，才让资源管理器精准跳到该真实垃圾文件所在的目录！
          const itemDir = path.dirname(item.fullPath);
          if (itemDir && fs.existsSync(itemDir) && !seenMatchedDirsForNav.has(itemDir.toLowerCase())) {
            const isFirstMatchedDir = seenMatchedDirsForNav.size === 0;
            seenMatchedDirsForNav.add(itemDir.toLowerCase());
            pendingOverlayNavDir = itemDir;
            if (explorerTracker && explorerTracker.isRunning()) {
              explorerTracker.navigateTo(itemDir, {
                force: isFirstMatchedDir,
                minIntervalMs: 2600
              });
            }
          }

          if (pushedToOverlay < 16 || item.size >= 1024 * 1024) {
            pushedToOverlay += 1;
            const parentName = path.basename(path.dirname(item.fullPath));
            const displayName = parentName ? `${parentName}/${item.name}` : item.name;
            const isSubFolder =
              item.relativePath && item.relativePath.includes(path.sep);
            sendToOverlay({
              type: 'item-found',
              item: {
                name: item.name,
                displayName,
                folderName: parentName || item.category,
                isSubFolder: Boolean(isSubFolder),
                size: item.size,
                category: item.category,
                safetyLabel: item.safetyLabel || '安全推荐'
              },
              totalMatchedCount: stats.matchedCount,
              totalMatchedBytes: stats.matchedBytes
            });
          }
        },
        onProgress: (progress) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('scan:progress', progress);
          }
          if (settings.explorerOverlayEnabled) {
            sendToOverlay({
              type: 'scan-progress',
              matchedCount: progress.matchedCount,
              matchedBytes: progress.matchedBytes
            });
          }
        }
      });

      // 仅由主进程保存可信扫描快照，清理时按 ID 取出，杜绝渲染层误传或越界路径
      lastScanSnapshotMap = new Map();
      for (const item of result.items || []) {
        lastScanSnapshotMap.set(item.id, item);
      }

      if (settings.explorerOverlayEnabled) {
        if (result.status === 'cancelled') {
          sendToOverlay({ type: 'state', state: 'cancelled' });
        } else if (!result.items || result.items.length === 0) {
          sendToOverlay({ type: 'state', state: 'empty', totalFoundCount: 0, totalFoundBytes: 0 });
        } else {
          sendToOverlay({
            type: 'state',
            state: 'confirm',
            totalFoundCount: result.matchedCount,
            totalFoundBytes: result.matchedBytes
          });
        }
      }

      return result;
    } finally {
      if (activeScanController === controller) {
        activeScanController = null;
      }
    }
  });

  ipcMain.handle('scan:cancel', async () => {
    if (activeScanController) {
      activeScanController.abort();
      sendToOverlay({ type: 'state', state: 'cancelled' });
      return { cancelled: true };
    }
    return { cancelled: false };
  });

  ipcMain.handle('clean:start', async (event, payload = {}) => {
    if (activeCleanController) {
      activeCleanController.abort();
    }
    const controller = new AbortController();
    activeCleanController = controller;

    // 清理期间自动隐藏桌面悬浮窗，防止遮挡主窗口的 3D 热舞舞台与进度区
    stopExplorerOverlay();

    // 纵深安全边界：只接受最近一次合法扫描快照中存在的 ID，彻底忽略渲染层传来的任意路径
    const requestedIds = Array.isArray(payload.itemIds)
      ? payload.itemIds
      : Array.isArray(payload.items)
        ? payload.items.map((it) => it && it.id).filter(Boolean)
        : [];
    const trustedItems = [];
    for (const id of requestedIds) {
      const snap = lastScanSnapshotMap.get(id);
      if (snap) {
        trustedItems.push(snap);
      }
    }

    const deleteMode = payload.deleteMode === 'permanent' ? 'permanent' : 'trash';
    const batchTrasher = deleteMode === 'trash' ? createWinBatchTrasher() : null;

    try {
      const report = await cleanConfirmedItems({
        items: trustedItems,
        deleteMode,
        batchSize: 120,
        batchTrashFn: batchTrasher ? (paths) => batchTrasher.trashBatch(paths) : null,
        trashFn: async (targetPath) => {
          await shell.trashItem(targetPath);
        },
        signal: controller.signal,
        onProgress: (progress) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('clean:progress', progress);
          }
        }
      });

      if (report.requestedCount > 0) {
        await historyStore.append(report);
      }

      if (overlayWindow && !overlayWindow.isDestroyed()) {
        sendToOverlay({
          type: 'state',
          state: report.status,
          totalFoundCount: report.trashedCount,
          totalFoundBytes: report.trashedBytes
        });
      }

      return report;
    } finally {
      if (batchTrasher) {
        batchTrasher.dispose();
      }
      if (activeCleanController === controller) {
        activeCleanController = null;
      }
    }
  });

  ipcMain.handle('clean:cancel', async () => {
    if (activeCleanController) {
      activeCleanController.abort();
      sendToOverlay({ type: 'state', state: 'cancelled' });
      return { cancelled: true };
    }
    return { cancelled: false };
  });

  ipcMain.handle('overlay:demo', async () => {
    const firstDir = process.env.TEMP || 'shell:MyComputerFolder';
    await startExplorerOverlaySession({
      initialTarget: firstDir,
      firstDir: null
    });
    sendToOverlay({ type: 'scan-start' });
    const samples = [
      {
        name: 'old-installer.tmp',
        displayName: 'Temp/old-installer.tmp',
        folderName: 'Temp',
        isSubFolder: true,
        size: 18 * 1024 * 1024,
        category: '用户临时文件',
        safetyLabel: '安全推荐'
      },
      {
        name: 'f_00042a',
        displayName: 'Cache_Data/f_00042a',
        folderName: 'Cache_Data',
        isSubFolder: false,
        size: 42 * 1024 * 1024,
        category: '浏览器网页缓存',
        safetyLabel: '安全推荐'
      },
      {
        name: 'thumbcache_256.db',
        displayName: 'Explorer/thumbcache_256.db',
        folderName: 'Explorer',
        isSubFolder: true,
        size: 8.6 * 1024 * 1024,
        category: '系统视图缓存',
        safetyLabel: '安全推荐'
      }
    ];
    let accBytes = 0;
    samples.forEach((s, idx) => {
      accBytes += s.size;
      sendToOverlay({
        type: 'item-found',
        item: s,
        totalMatchedCount: idx + 1,
        totalMatchedBytes: accBytes
      });
    });
    sendToOverlay({
      type: 'state',
      state: 'confirm',
      totalFoundCount: samples.length,
      totalFoundBytes: accBytes,
      speech: '演示完成！正式扫描时我会先只读翻找，等您确认后再真正移入回收站哦～'
    });
    return { ok: true };
  });

  ipcMain.handle('overlay:hide', async () => {
    stopExplorerOverlay();
    return { ok: true };
  });

  ipcMain.handle('history:list', async () => {
    return await historyStore.loadAll();
  });

  ipcMain.handle('history:clear', async () => {
    await historyStore.clear();
    return { ok: true };
  });

  ipcMain.handle('system:openRecycleBin', async () => {
    return await new Promise((resolve) => {
      execFile('explorer.exe', ['shell:RecycleBinFolder'], { windowsHide: false }, () => {
        resolve({ ok: true });
      });
    });
  });

  ipcMain.handle('system:openStorageSettings', async () => {
    await shell.openExternal('ms-settings:storagesense');
    return { ok: true };
  });

  ipcMain.handle('largeFiles:openAppsSettings', async () => {
    await shell.openExternal('ms-settings:appsfeatures');
    return { ok: true };
  });

  ipcMain.handle('largeFiles:pickTargetDir', async () => {
    if (!mainWindow) return { canceled: true, path: null };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择大文件转存目标文件夹（建议选择 D 盘等非系统盘）',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths.length) {
      return { canceled: true, path: null };
    }
    return { canceled: false, path: res.filePaths[0] };
  });

  ipcMain.handle('largeFiles:scan', async (event, payload = {}) => {
    if (activeLargeScanController) activeLargeScanController.abort();
    const controller = new AbortController();
    activeLargeScanController = controller;

    const minMB = Math.max(10, Number(payload.minMB) || 100);
    const minBytes = minMB * 1024 * 1024;
    const includeApps = payload.includeApps !== false;

    try {
      const filesRes = await scanLargeUserFiles({
        minBytes,
        signal: controller.signal,
        onProgress: (p) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('largeFiles:progress', p);
          }
        }
      });

      lastLargeFilesSnapshotMap = new Map();
      for (const item of filesRes.items || []) {
        lastLargeFilesSnapshotMap.set(item.id, item);
      }

      let largeApps = [];
      if (includeApps && !controller.signal.aborted) {
        largeApps = await scanCDriveLargeApps({
          topN: 15,
          minBytes: 150 * 1024 * 1024,
          signal: controller.signal
        });
      }

      return {
        ...filesRes,
        largeApps
      };
    } finally {
      if (activeLargeScanController === controller) {
        activeLargeScanController = null;
      }
    }
  });

  ipcMain.handle('largeFiles:cancel', async () => {
    if (activeLargeScanController) activeLargeScanController.abort();
    if (activeTransferController) activeTransferController.abort();
    return { cancelled: true };
  });

  ipcMain.handle('largeFiles:transfer', async (event, payload = {}) => {
    if (activeTransferController) activeTransferController.abort();
    const controller = new AbortController();
    activeTransferController = controller;

    const targetRootDir = typeof payload.targetRootDir === 'string' ? payload.targetRootDir.trim() : '';
    const requestedIds = Array.isArray(payload.itemIds) ? payload.itemIds : [];
    const trustedItems = [];
    for (const id of requestedIds) {
      const snap = lastLargeFilesSnapshotMap.get(id);
      if (snap) trustedItems.push(snap);
    }

    try {
      const report = await transferFilesToTarget({
        items: trustedItems,
        targetRootDir,
        trashFn: async (targetPath) => {
          await shell.trashItem(targetPath);
        },
        signal: controller.signal,
        onProgress: (p) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('largeFiles:transferProgress', p);
          }
        }
      });

      // 从快照中移除已成功转存项
      for (const r of report.results || []) {
        if (r.status === 'transferred') {
          lastLargeFilesSnapshotMap.delete(r.id);
        }
      }
      return report;
    } finally {
      if (activeTransferController === controller) {
        activeTransferController = null;
      }
    }
  });

  ipcMain.handle('largeFiles:trash', async (_event, payload = {}) => {
    const requestedIds = Array.isArray(payload.itemIds) ? payload.itemIds : [];
    const trustedItems = [];
    for (const id of requestedIds) {
      const snap = lastLargeFilesSnapshotMap.get(id);
      if (snap) trustedItems.push(snap);
    }

    if (!trustedItems.length) {
      return { status: 'empty', trashedCount: 0, trashedBytes: 0, failedCount: 0, results: [] };
    }

    const totalBytes = trustedItems.reduce((s, it) => s + (Number(it.size) || 0), 0);
    const sizeText =
      totalBytes >= 1024 ** 3
        ? `${(totalBytes / 1024 ** 3).toFixed(2)} GB`
        : `${(totalBytes / 1024 ** 2).toFixed(1)} MB`;

    // 个人目录大文件删除前原生安全确认框（可从 Windows 回收站随时还原）
    if (mainWindow && !mainWindow.isDestroyed()) {
      const choice = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: '确认将选中的大文件移入回收站',
        message: `确定把选中的 ${trustedItems.length} 个大文件（共 ${sizeText}）移入 Windows 回收站吗？`,
        detail: '这些文件位于您的个人目录（下载/桌面/文档等），移入回收站后仍可随时还原；若要保留文件并给 C 盘腾空间，建议点取消后选择「安全转存到目标盘」。',
        buttons: ['取消', '确认移入回收站'],
        defaultId: 0,
        cancelId: 0
      });
      if (choice.response !== 1) {
        return { status: 'cancelled', trashedCount: 0, trashedBytes: 0, failedCount: 0, results: [] };
      }
    }

    let trashedCount = 0;
    let trashedBytes = 0;
    let failedCount = 0;
    const results = [];

    for (const item of trustedItems) {
      try {
        await shell.trashItem(item.fullPath);
        trashedCount += 1;
        trashedBytes += Number(item.size) || 0;
        lastLargeFilesSnapshotMap.delete(item.id);
        results.push({ id: item.id, name: item.name, status: 'trashed', reason: '已安全移入回收站' });
      } catch (err) {
        failedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          status: 'failed',
          reason: `无法移入回收站（可能正被程序占用）：${err?.message || '未知错误'}`
        });
      }
    }

    return {
      status: failedCount > 0 ? (trashedCount > 0 ? 'partial_fail' : 'failed') : 'success',
      trashedCount,
      trashedBytes,
      failedCount,
      results
    };
  });

  ipcMain.handle('emptyFolders:getDefaultRoots', async () => {
    return getDefaultEmptyScanRoots();
  });

  ipcMain.handle('emptyFolders:pickDir', async () => {
    if (!mainWindow) return { canceled: true, path: null };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择要查找空文件夹的目录（禁止选择系统或软件安装目录）',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths.length) {
      return { canceled: true, path: null };
    }
    const picked = res.filePaths[0];
    if (!isSafeEmptyScanRoot(picked)) {
      return {
        canceled: true,
        path: null,
        error: '为保护系统与已装软件稳定，禁止扫描盘符根目录、Windows、Program Files 或 AppData。'
      };
    }
    return { canceled: false, path: picked };
  });

  ipcMain.handle('emptyFolders:scan', async (event, payload = {}) => {
    if (activeEmptyScanController) activeEmptyScanController.abort();
    const controller = new AbortController();
    activeEmptyScanController = controller;

    const roots = Array.isArray(payload.roots) && payload.roots.length > 0 ? payload.roots : null;

    try {
      const res = await scanEmptyFolders({
        roots,
        signal: controller.signal,
        onProgress: (p) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('emptyFolders:progress', p);
          }
        }
      });

      lastEmptyFoldersSnapshotMap = new Map();
      for (const item of res.items || []) {
        lastEmptyFoldersSnapshotMap.set(item.id, item);
      }
      return res;
    } finally {
      if (activeEmptyScanController === controller) {
        activeEmptyScanController = null;
      }
    }
  });

  ipcMain.handle('emptyFolders:cancel', async () => {
    if (activeEmptyScanController) activeEmptyScanController.abort();
    return { cancelled: true };
  });

  ipcMain.handle('emptyFolders:clean', async (event, payload = {}) => {
    const requestedIds = Array.isArray(payload.itemIds) ? payload.itemIds : [];
    const trustedItems = [];
    for (const id of requestedIds) {
      const snap = lastEmptyFoldersSnapshotMap.get(id);
      if (snap) trustedItems.push(snap);
    }

    const report = await cleanEmptyFolders({
      items: trustedItems,
      trashFn: async (targetPath) => {
        await shell.trashItem(targetPath);
      },
      onProgress: (p) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send('emptyFolders:cleanProgress', p);
        }
      }
    });

    for (const r of report.results || []) {
      if (r.status === 'trashed') {
        lastEmptyFoldersSnapshotMap.delete(r.id);
      }
    }
    return report;
  });

  ipcMain.handle('system:revealInFolder', async (_event, targetPath) => {
    if (typeof targetPath === 'string' && targetPath.trim()) {
      shell.showItemInFolder(targetPath);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle('system:pickSandboxDir', async () => {
    if (!mainWindow) return { canceled: true, path: null };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择本地测试沙盒目录（仅用于验收演练）',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths.length) {
      return { canceled: true, path: null };
    }
    return { canceled: false, path: res.filePaths[0] };
  });

  ipcMain.handle('dancer:pickGlb', async () => {
    if (!mainWindow) return { canceled: true };
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '导入本地开源 3D 舞蹈模型（.glb）',
      properties: ['openFile'],
      filters: [{ name: '3D GLB 模型', extensions: ['glb'] }]
    });
    if (res.canceled || !res.filePaths.length) {
      return { canceled: true };
    }
    const filePath = res.filePaths[0];
    const st = await fsp.stat(filePath);
    if (st.size > 40 * 1024 * 1024) {
      throw new Error('模型文件超过 40 MB，请选择轻量化 GLB 舞蹈模型');
    }
    const buf = await fsp.readFile(filePath);
    return {
      canceled: false,
      name: path.basename(filePath, path.extname(filePath)),
      bytes: new Uint8Array(buf)
    };
  });

  // 悬浮桌宠窗口专属控制消息
  ipcMain.on('overlay:setInteractive', (_event, interactive) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    if (interactive) {
      overlayWindow.setIgnoreMouseEvents(false);
    } else {
      overlayWindow.setIgnoreMouseEvents(true, { forward: true });
    }
  });

  ipcMain.on('overlay:focusMain', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  ipcMain.on('overlay:hide', () => {
    stopExplorerOverlay();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return;
  app.setAppUserModelId('com.saosaotuanzi.cleaner');
  historyStore = new HistoryStore(app.getPath('userData'));
  registerIpcHandlers();
  await createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  stopExplorerOverlay();
});

app.on('window-all-closed', () => {
  stopExplorerOverlay();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
