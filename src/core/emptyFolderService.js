'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const {
  normalizeWinPath,
  isReparseOrSymlinkNode,
  batchFindWindowsUnsafePaths
} = require('./pathSafety');

const PROTECTED_EMPTY_DIR_NAMES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  '.pnpm-store',
  '__pycache__',
  '.vscode',
  '.idea',
  '$recycle.bin',
  'system volume information',
  'appdata',
  'onedrive'
]);

const FORBIDDEN_SCAN_ROOT_REGEX =
  /^[a-z]:\\(windows|program files|program files \(x86\)|programdata|system volume information|\$recycle\.bin|recovery|boot|efi|msocache|perflogs)(\\|$)/i;

function isSafeEmptyScanRoot(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return false;
  const norm = normalizeWinPath(targetPath);
  if (/^[a-z]:$/i.test(norm)) return false;
  if (FORBIDDEN_SCAN_ROOT_REGEX.test(norm)) return false;
  if (`${norm}\\`.includes('\\appdata\\')) return false;
  return true;
}

function getDefaultEmptyScanRoots(env = process.env) {
  const userProfile = env.USERPROFILE || '';
  if (!userProfile) return [];
  const defs = [
    { key: 'desktop', label: '桌面', folder: 'Desktop' },
    { key: 'downloads', label: '下载', folder: 'Downloads' },
    { key: 'documents', label: '文档', folder: 'Documents' },
    { key: 'pictures', label: '图片', folder: 'Pictures' },
    { key: 'videos', label: '视频', folder: 'Videos' }
  ];
  return defs
    .map((d) => ({ ...d, path: path.join(userProfile, d.folder) }))
    .filter((d) => fs.existsSync(d.path));
}

function makeFolderId(fullPath) {
  return crypto.createHash('sha1').update(`empty:${normalizeWinPath(fullPath)}`).digest('hex').slice(0, 16);
}

/**
 * 自底向上递归扫描空文件夹（含“仅嵌套了空子目录”的纯空目录树，并自动折叠为最顶层空父目录）。
 */
async function scanEmptyFolders({
  roots = [],
  maxDepth = 10,
  maxResults = 500,
  signal = null,
  onProgress = null
} = {}) {
  const startedAt = Date.now();
  const effectiveRoots = Array.isArray(roots) && roots.length > 0
    ? roots.map((r) => (typeof r === 'string' ? { key: path.basename(r), label: path.basename(r), path: r } : r))
    : getDefaultEmptyScanRoots();

  const rawEmptyFolders = [];
  let checkedDirs = 0;
  let lastReportAt = 0;

  const emitProgress = (currentDir, force = false) => {
    if (typeof onProgress !== 'function') return;
    const now = Date.now();
    if (!force && now - lastReportAt < 120) return;
    lastReportAt = now;
    onProgress({
      checkedDirs,
      matchedCount: rawEmptyFolders.length,
      currentDir
    });
  };

  /**
   * 返回 { isEmptyTree: boolean, nestedEmptyCount: number }
   * isRoot=true 表示顶层用户入口目录本身绝不作为待删空目录收集（仅清理其内部子目录）。
   */
  async function inspectDir(dirPath, rootMeta, depth, isRoot) {
    if (signal && signal.aborted) {
      return { isEmptyTree: false, nestedEmptyCount: 0 };
    }
    if (depth > maxDepth) {
      return { isEmptyTree: false, nestedEmptyCount: 0 };
    }

    checkedDirs += 1;
    emitProgress(dirPath);

    let entries;
    try {
      entries = await fsp.readdir(dirPath, { withFileTypes: true });
    } catch {
      return { isEmptyTree: false, nestedEmptyCount: 0 };
    }

    if (entries.length === 0) {
      return { isEmptyTree: !isRoot, nestedEmptyCount: 0 };
    }

    let allChildrenEmpty = true;
    let nestedCount = 0;
    const childEmptyCandidates = [];

    for (const entry of entries) {
      if (signal && signal.aborted) {
        return { isEmptyTree: false, nestedEmptyCount: 0 };
      }
      const name = entry.name;
      const lower = name.toLowerCase();

      // 只要包含任意文件、符号链接、隐藏/点开头目录或受保护目录，当前目录就绝对不空
      if (
        !entry.isDirectory() ||
        entry.isSymbolicLink() ||
        name.startsWith('.') ||
        PROTECTED_EMPTY_DIR_NAMES.has(lower) ||
        lower.startsWith('onedrive')
      ) {
        allChildrenEmpty = false;
        continue;
      }

      const childPath = path.join(dirPath, name);
      try {
        const check = await isReparseOrSymlinkNode(childPath);
        if (check.isReparse) {
          allChildrenEmpty = false;
          continue;
        }
      } catch {
        allChildrenEmpty = false;
        continue;
      }

      const sub = await inspectDir(childPath, rootMeta, depth + 1, false);
      if (sub.isEmptyTree) {
        nestedCount += 1 + sub.nestedEmptyCount;
        childEmptyCandidates.push({
          fullPath: childPath,
          name,
          nestedEmptyCount: sub.nestedEmptyCount
        });
      } else {
        allChildrenEmpty = false;
      }
    }

    // 若当前是非根且整棵子树全空，交给父级继续尝试向上折叠
    if (!isRoot && allChildrenEmpty) {
      return { isEmptyTree: true, nestedEmptyCount: nestedCount };
    }

    // 否则，把下面已确认是空树的直接子目录收进候选列表
    for (const cand of childEmptyCandidates) {
      if (rawEmptyFolders.length >= maxResults) break;
      let mtimeMs = 0;
      try {
        const st = await fsp.lstat(cand.fullPath);
        mtimeMs = st.mtimeMs;
      } catch {}
      rawEmptyFolders.push({
        id: makeFolderId(cand.fullPath),
        name: cand.name,
        fullPath: cand.fullPath,
        parentPath: path.dirname(cand.fullPath),
        rootLabel: rootMeta.label || path.basename(rootMeta.path),
        rootPath: rootMeta.path,
        relativePath: path.relative(rootMeta.path, cand.fullPath),
        nestedEmptyCount: cand.nestedEmptyCount,
        mtimeMs
      });
    }

    return { isEmptyTree: false, nestedEmptyCount: 0 };
  }

  for (const rootMeta of effectiveRoots) {
    if (signal && signal.aborted) break;
    if (!rootMeta.path || !fs.existsSync(rootMeta.path)) continue;
    if (!isSafeEmptyScanRoot(rootMeta.path)) continue;
    try {
      const check = await isReparseOrSymlinkNode(rootMeta.path);
      if (check.isReparse) continue;
    } catch {
      continue;
    }
    await inspectDir(rootMeta.path, rootMeta, 0, true);
  }

  if (signal && signal.aborted) {
    return {
      status: 'cancelled',
      items: [],
      checkedDirs,
      durationMs: Date.now() - startedAt
    };
  }

  // 批量剔除 ReparsePoint / 云占位目录
  const unsafeSet = await batchFindWindowsUnsafePaths(rawEmptyFolders.map((it) => it.fullPath));
  const safeItems = rawEmptyFolders.filter((it) => !unsafeSet.has(normalizeWinPath(it.fullPath)));
  emitProgress('', true);

  return {
    status: 'completed',
    items: safeItems,
    totalCount: safeItems.length,
    checkedDirs,
    durationMs: Date.now() - startedAt
  };
}

/**
 * 清理前实时二次核验：确认目录此刻依然完全为空目录树（防 TOCTOU 误删新放进来的文件）。
 */
async function isStillTrulyEmptyTree(dirPath, depth = 0) {
  if (depth > 12) return false;
  let check;
  try {
    check = await isReparseOrSymlinkNode(dirPath);
  } catch {
    return false;
  }
  if (check.isReparse || !check.stats.isDirectory()) return false;

  let entries;
  try {
    entries = await fsp.readdir(dirPath, { withFileTypes: true });
  } catch {
    return false;
  }
  if (entries.length === 0) return true;

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) return false;
    if (entry.name.startsWith('.') || PROTECTED_EMPTY_DIR_NAMES.has(entry.name.toLowerCase())) {
      return false;
    }
    const ok = await isStillTrulyEmptyTree(path.join(dirPath, entry.name), depth + 1);
    if (!ok) return false;
  }
  return true;
}

/**
 * 安全清理已确认的空文件夹（全部移入 Windows 回收站，可随时还原）。
 */
async function cleanEmptyFolders({
  items = [],
  trashFn,
  signal = null,
  onProgress = null
} = {}) {
  const startedAt = Date.now();
  if (typeof trashFn !== 'function') {
    throw new Error('缺少回收站移入函数 trashFn');
  }

  let trashedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;
  const results = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (signal && signal.aborted) {
      cancelledCount += 1;
      results.push({ id: item.id, name: item.name, fullPath: item.fullPath, status: 'cancelled', reason: '已取消' });
      continue;
    }

    if (!isSafeEmptyScanRoot(item.fullPath)) {
      skippedCount += 1;
      results.push({ id: item.id, name: item.name, fullPath: item.fullPath, status: 'skipped', reason: '受保护路径，已安全跳过' });
      continue;
    }

    const stillEmpty = await isStillTrulyEmptyTree(item.fullPath);
    if (!stillEmpty) {
      skippedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        status: 'skipped',
        reason: '目录已不再为空或不存在，已安全跳过'
      });
      continue;
    }

    try {
      await trashFn(item.fullPath);
      trashedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        status: 'trashed',
        reason: '已安全移入 Windows 回收站'
      });
    } catch (err) {
      failedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        status: 'failed',
        reason: `移入回收站失败（可能正被程序占用）：${err?.message || '未知错误'}`
      });
    }

    if (typeof onProgress === 'function') {
      onProgress({
        currentIndex: i + 1,
        totalCount: items.length,
        currentName: item.name,
        trashedCount,
        skippedCount,
        failedCount
      });
    }
  }

  let status = 'success';
  if (cancelledCount > 0) status = 'cancelled';
  else if (failedCount > 0 || skippedCount > 0) status = trashedCount > 0 ? 'partial_fail' : 'failed';

  return {
    status,
    requestedCount: items.length,
    trashedCount,
    skippedCount,
    failedCount,
    cancelledCount,
    durationMs: Date.now() - startedAt,
    results
  };
}

module.exports = {
  isSafeEmptyScanRoot,
  getDefaultEmptyScanRoots,
  scanEmptyFolders,
  isStillTrulyEmptyTree,
  cleanEmptyFolders
};
