'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const {
  normalizeWinPath,
  isPathInsideRoot,
  isReparseOrSymlinkNode,
  hasWindowsUnsafeAttributes,
  batchFindWindowsUnsafePaths
} = require('./pathSafety');

const SKIP_DIR_NAMES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  '.pnpm-store',
  '__pycache__',
  '$recycle.bin',
  'system volume information',
  'onedrive',
  'appdata'
]);

const FILE_TYPE_GROUPS = [
  { label: '安装包', exts: new Set(['.exe', '.msi', '.msix', '.appx', '.dmg', '.pkg', '.apk']) },
  { label: '视频文件', exts: new Set(['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.ts']) },
  { label: '压缩包', exts: new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz', '.zst']) },
  { label: '镜像文件', exts: new Set(['.iso', '.img', '.vhd', '.vhdx', '.vmdk', '.ova']) },
  { label: '设计/工程', exts: new Set(['.psd', '.ai', '.prproj', '.aep', '.blend', '.fbx', '.glb', '.c4d', '.dwg']) },
  { label: '文档/数据', exts: new Set(['.pdf', '.pptx', '.docx', '.xlsx', '.csv', '.sql', '.db', '.sqlite']) },
  { label: '音频文件', exts: new Set(['.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a']) }
];

function classifyLargeFileType(fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  for (const group of FILE_TYPE_GROUPS) {
    if (group.exts.has(ext)) {
      return group.label;
    }
  }
  return '其他大文件';
}

function getDefaultUserDataRoots(env = process.env) {
  const userProfile = env.USERPROFILE || '';
  if (!userProfile) return [];
  const defs = [
    { key: 'downloads', label: '下载', folder: 'Downloads' },
    { key: 'desktop', label: '桌面', folder: 'Desktop' },
    { key: 'documents', label: '文档', folder: 'Documents' },
    { key: 'videos', label: '视频', folder: 'Videos' },
    { key: 'pictures', label: '图片', folder: 'Pictures' }
  ];
  const roots = [];
  for (const d of defs) {
    const full = path.join(userProfile, d.folder);
    if (fs.existsSync(full)) {
      roots.push({ key: d.key, label: d.label, path: full });
    }
  }
  return roots;
}

function makeItemId(fullPath) {
  return crypto.createHash('sha1').update(normalizeWinPath(fullPath)).digest('hex').slice(0, 16);
}

/**
 * 扫描 C 盘用户个人目录中的大体积文件（只读扫描，绝不修改任何文件）。
 */
async function scanLargeUserFiles({
  minBytes = 100 * 1024 * 1024,
  roots = null,
  maxDepth = 5,
  maxResults = 300,
  signal = null,
  onProgress = null
} = {}) {
  const startedAt = Date.now();
  const effectiveRoots = Array.isArray(roots) && roots.length > 0
    ? roots.map((r) => (typeof r === 'string' ? { key: path.basename(r), label: path.basename(r), path: r } : r))
    : getDefaultUserDataRoots();

  const rawCandidates = [];
  let checkedCount = 0;
  let lastReportAt = 0;

  const emitProgress = (currentDir, force = false) => {
    if (typeof onProgress !== 'function') return;
    const now = Date.now();
    if (!force && now - lastReportAt < 120) return;
    lastReportAt = now;
    onProgress({
      checkedCount,
      matchedCount: rawCandidates.length,
      currentDir
    });
  };

  async function walk(dirPath, rootMeta, depth) {
    if (signal && signal.aborted) return;
    if (depth > maxDepth) return;

    let entries;
    try {
      entries = await fsp.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    emitProgress(dirPath);

    for (const entry of entries) {
      if (signal && signal.aborted) return;
      const name = entry.name;
      const lower = name.toLowerCase();
      if (name.startsWith('.') || SKIP_DIR_NAMES.has(lower)) {
        continue;
      }

      const fullPath = path.join(dirPath, name);
      if (entry.isSymbolicLink()) continue;

      if (entry.isDirectory()) {
        if (lower.startsWith('onedrive')) continue;
        try {
          const check = await isReparseOrSymlinkNode(fullPath);
          if (check.isReparse) continue;
        } catch {
          continue;
        }
        await walk(fullPath, rootMeta, depth + 1);
      } else if (entry.isFile()) {
        checkedCount += 1;
        let st;
        try {
          st = await fsp.lstat(fullPath);
        } catch {
          continue;
        }
        if (st.isSymbolicLink() || !st.isFile()) continue;
        if (st.size >= minBytes) {
          rawCandidates.push({
            id: makeItemId(fullPath),
            name,
            fullPath,
            rootKey: rootMeta.key || 'custom',
            rootLabel: rootMeta.label || path.basename(rootMeta.path),
            rootPath: rootMeta.path,
            relativePath: path.relative(rootMeta.path, fullPath),
            size: st.size,
            mtimeMs: st.mtimeMs,
            typeLabel: classifyLargeFileType(name)
          });
        }
      }
    }
  }

  for (const rootMeta of effectiveRoots) {
    if (signal && signal.aborted) break;
    if (!rootMeta.path || !fs.existsSync(rootMeta.path)) continue;
    try {
      const check = await isReparseOrSymlinkNode(rootMeta.path);
      if (check.isReparse) continue;
    } catch {
      continue;
    }
    await walk(rootMeta.path, rootMeta, 0);
  }

  if (signal && signal.aborted) {
    return {
      status: 'cancelled',
      items: [],
      totalBytes: 0,
      checkedCount,
      durationMs: Date.now() - startedAt
    };
  }

  // 批量过滤 Windows ReparsePoint / OneDrive 未落地云占位符
  const unsafeSet = await batchFindWindowsUnsafePaths(rawCandidates.map((it) => it.fullPath));
  const safeItems = rawCandidates
    .filter((it) => !unsafeSet.has(normalizeWinPath(it.fullPath)))
    .sort((a, b) => b.size - a.size)
    .slice(0, maxResults);

  const totalBytes = safeItems.reduce((sum, it) => sum + it.size, 0);
  emitProgress('', true);

  return {
    status: 'completed',
    items: safeItems,
    totalCount: safeItems.length,
    totalBytes,
    checkedCount,
    durationMs: Date.now() - startedAt
  };
}

/**
 * 统计单个目录的大致占用体积（带节点数与深度上限，避免扫描超大目录卡死界面）。
 */
async function measureDirectorySize(dirPath, { maxDepth = 4, maxEntries = 8000, signal = null } = {}) {
  let totalBytes = 0;
  let seen = 0;
  let truncated = false;

  async function walk(cur, depth) {
    if (signal && signal.aborted) return;
    if (depth > maxDepth || seen >= maxEntries) {
      truncated = true;
      return;
    }
    let entries;
    try {
      entries = await fsp.readdir(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (signal && signal.aborted) return;
      if (seen >= maxEntries) {
        truncated = true;
        return;
      }
      seen += 1;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        await walk(full, depth + 1);
      } else if (entry.isFile()) {
        try {
          const st = await fsp.lstat(full);
          totalBytes += st.size;
        } catch {
          // 忽略无权限文件
        }
      }
    }
  }

  await walk(dirPath, 0);
  return { totalBytes, truncated };
}

/**
 * 只读扫描 C 盘常见软件安装目录中占用空间最大的已安装软件，仅作“空间预警与迁移引导”，绝不直接剪切。
 */
async function scanCDriveLargeApps({
  topN = 15,
  minBytes = 150 * 1024 * 1024,
  roots = null,
  signal = null
} = {}) {
  const env = process.env;
  const candidateRoots = Array.isArray(roots) && roots.length > 0
    ? roots
    : [
        env.ProgramFiles ? { label: 'Program Files', path: env.ProgramFiles } : null,
        env['ProgramFiles(x86)'] ? { label: 'Program Files (x86)', path: env['ProgramFiles(x86)'] } : null,
        env.LOCALAPPDATA ? { label: '用户本地软件', path: path.join(env.LOCALAPPDATA, 'Programs') } : null
      ].filter((r) => r && r.path && fs.existsSync(r.path));

  const SKIP_SYSTEM_APPS = new Set([
    'windows nt',
    'windows defender',
    'windows defender advanced threat protection',
    'windows mail',
    'windows media player',
    'windows multimedia platform',
    'windows photo viewer',
    'windows portable devices',
    'windows security',
    'windows sidebar',
    'windowsapps',
    'common files',
    'internet explorer',
    'msbuild',
    'reference assemblies',
    'uninstall information',
    'modifiablewindowsapps'
  ]);

  const apps = [];
  for (const root of candidateRoots) {
    if (signal && signal.aborted) break;
    let entries;
    try {
      entries = await fsp.readdir(root.path, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (signal && signal.aborted) break;
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (SKIP_SYSTEM_APPS.has(entry.name.toLowerCase())) continue;

      const fullPath = path.join(root.path, entry.name);
      const { totalBytes, truncated } = await measureDirectorySize(fullPath, {
        maxDepth: 4,
        maxEntries: 6000,
        signal
      });
      if (totalBytes >= minBytes) {
        apps.push({
          id: makeItemId(fullPath),
          name: entry.name,
          fullPath,
          sourceLabel: root.label,
          size: totalBytes,
          isEstimated: truncated
        });
      }
    }
  }

  return apps.sort((a, b) => b.size - a.size).slice(0, topN);
}

/**
 * 为目标文件生成不冲突的落地路径（若重名自动追加 (1)、(2)...，绝不覆盖）。
 */
function resolveUniqueDestPath(destDir, fileName) {
  const ext = path.extname(fileName);
  const stem = path.basename(fileName, ext);
  let candidate = path.join(destDir, fileName);
  let idx = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(destDir, `${stem} (${idx})${ext}`);
    idx += 1;
  }
  return candidate;
}

/**
 * 流式复制文件并支持实时进度与取消中断。
 */
function streamCopyFile(srcPath, tmpDestPath, { signal = null, onChunk = null } = {}) {
  return new Promise((resolve, reject) => {
    const readStream = fs.createReadStream(srcPath, { highWaterMark: 1024 * 1024 });
    const writeStream = fs.createWriteStream(tmpDestPath, { flags: 'wx' });
    let finished = false;

    const cleanupAndReject = (err) => {
      if (finished) return;
      finished = true;
      readStream.destroy();
      writeStream.destroy();
      reject(err);
    };

    const onAbort = () => {
      const abortErr = new Error('用户已取消转存');
      abortErr.code = 'ABORT_ERR';
      cleanupAndReject(abortErr);
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    readStream.on('data', (chunk) => {
      if (typeof onChunk === 'function') {
        onChunk(chunk.length);
      }
    });
    readStream.on('error', cleanupAndReject);
    writeStream.on('error', cleanupAndReject);
    writeStream.on('finish', () => {
      if (finished) return;
      finished = true;
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    });

    readStream.pipe(writeStream);
  });
}

/**
 * 安全跨盘转存协议：
 * 1) 目标盘防重名流式复制到 .saosao-copying 临时文件；
 * 2) 严格校验目标文件字节数 === 源文件字节数；
 * 3) 原子重命名为正式文件；
 * 4) 校验通过后才将 C 盘源文件安全移入 Windows 回收站（若中途失败自动清理残余临时文件，源文件完好无损）。
 */
async function transferFilesToTarget({
  items = [],
  targetRootDir,
  trashFn,
  signal = null,
  onProgress = null
} = {}) {
  const startedAt = Date.now();
  if (!targetRootDir || typeof targetRootDir !== 'string') {
    throw new Error('请先指定有效的目标转存目录');
  }
  if (typeof trashFn !== 'function') {
    throw new Error('缺少回收站移入函数 trashFn');
  }

  const absTargetRoot = path.resolve(targetRootDir);
  await fsp.mkdir(absTargetRoot, { recursive: true });

  const results = [];
  let transferredCount = 0;
  let transferredBytes = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;

  const totalCount = items.length;
  const totalBytesAll = items.reduce((s, it) => s + (Number(it.size) || 0), 0);
  let completedBytesSoFar = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (signal && signal.aborted) {
      cancelledCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        sourcePath: item.fullPath,
        destPath: null,
        size: item.size,
        status: 'cancelled',
        reason: '已取消，原文件保留在原位'
      });
      continue;
    }

    // 校验不能转存到自身所在目录内部
    if (isPathInsideRoot(item.fullPath, absTargetRoot, true)) {
      skippedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        sourcePath: item.fullPath,
        destPath: null,
        size: item.size,
        status: 'skipped',
        reason: '该文件已在目标转存目录内，无需重复搬移'
      });
      continue;
    }

    // 复核源文件仍存在、非符号链接且非云占位符（避免因 Windows 文档目录映射导致 realpath 误判）
    let srcStat;
    try {
      const st = await fsp.lstat(item.fullPath);
      if (st.isSymbolicLink() || !st.isFile()) {
        skippedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          sourcePath: item.fullPath,
          destPath: null,
          size: item.size,
          status: 'skipped',
          reason: '文件为符号链接或非普通文件，已安全跳过'
        });
        continue;
      }
      const isCloudOrReparse = await hasWindowsUnsafeAttributes(item.fullPath);
      if (isCloudOrReparse) {
        skippedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          sourcePath: item.fullPath,
          destPath: null,
          size: item.size,
          status: 'skipped',
          reason: '检测到云盘按需占位符或重解析点，已安全跳过'
        });
        continue;
      }
      srcStat = st;
    } catch {
      skippedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        sourcePath: item.fullPath,
        destPath: null,
        size: item.size,
        status: 'skipped',
        reason: '源文件已不存在或无法访问'
      });
      continue;
    }

    const subFolder = item.rootLabel ? String(item.rootLabel).replace(/[<>:"/\\|?*]/g, '_') : '其他';
    const destDir = path.join(absTargetRoot, subFolder);
    await fsp.mkdir(destDir, { recursive: true });
    const finalDestPath = resolveUniqueDestPath(destDir, item.name);
    const tmpDestPath = `${finalDestPath}.saosao-copying`;

    let copiedForThisFile = 0;
    let lastProgressTs = 0;

    try {
      await streamCopyFile(item.fullPath, tmpDestPath, {
        signal,
        onChunk: (chunkBytes) => {
          copiedForThisFile += chunkBytes;
          if (typeof onProgress === 'function') {
            const now = Date.now();
            if (now - lastProgressTs >= 100) {
              lastProgressTs = now;
              onProgress({
                currentIndex: i + 1,
                totalCount,
                currentName: item.name,
                transferredCount,
                transferredBytes: completedBytesSoFar + copiedForThisFile,
                totalBytes: totalBytesAll
              });
            }
          }
        }
      });

      const destStat = await fsp.stat(tmpDestPath);
      if (destStat.size !== srcStat.size) {
        throw new Error(`复制校验失败（目标 ${destStat.size} B ≠ 源 ${srcStat.size} B）`);
      }

      await fsp.rename(tmpDestPath, finalDestPath);

      // 校验完全一致后，再将 C 盘源文件安全移入 Windows 回收站
      try {
        await trashFn(item.fullPath);
      } catch (trashErr) {
        // 副本已完整落地在 D 盘，仅提示源文件因占用未能移入回收站
        failedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          sourcePath: item.fullPath,
          destPath: finalDestPath,
          size: srcStat.size,
          status: 'failed',
          reason: `已完整复制到目标盘，但 C 盘原文件正被程序占用未能移入回收站（请关闭占用程序后手动删除原文件）`
        });
        continue;
      }

      transferredCount += 1;
      transferredBytes += srcStat.size;
      completedBytesSoFar += srcStat.size;

      results.push({
        id: item.id,
        name: item.name,
        sourcePath: item.fullPath,
        destPath: finalDestPath,
        size: srcStat.size,
        status: 'transferred',
        reason: `已校验完整转存至 ${destDir}，原文件已移入回收站`
      });

      if (typeof onProgress === 'function') {
        onProgress({
          currentIndex: i + 1,
          totalCount,
          currentName: item.name,
          transferredCount,
          transferredBytes: completedBytesSoFar,
          totalBytes: totalBytesAll
        });
      }
    } catch (err) {
      // 任何复制失败/取消都清理残余临时文件，源文件完全不受损
      try {
        if (fs.existsSync(tmpDestPath)) {
          await fsp.unlink(tmpDestPath);
        }
      } catch {}

      if (err && err.code === 'ABORT_ERR') {
        cancelledCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          sourcePath: item.fullPath,
          destPath: null,
          size: srcStat.size,
          status: 'cancelled',
          reason: '已取消转存，原文件安全保留在 C 盘'
        });
      } else {
        failedCount += 1;
        const msg = err && err.code === 'ENOSPC'
          ? '目标磁盘剩余空间不足，已停止并保留 C 盘原文件'
          : `转存失败：${err?.message || '未知错误'}（原文件完好保留）`;
        results.push({
          id: item.id,
          name: item.name,
          sourcePath: item.fullPath,
          destPath: null,
          size: srcStat.size,
          status: 'failed',
          reason: msg
        });
      }
    }
  }

  let status = 'success';
  if (cancelledCount > 0) status = 'cancelled';
  else if (failedCount > 0 || skippedCount > 0) status = transferredCount > 0 ? 'partial_fail' : 'failed';

  return {
    status,
    targetRootDir: absTargetRoot,
    requestedCount: totalCount,
    transferredCount,
    transferredBytes,
    skippedCount,
    failedCount,
    cancelledCount,
    durationMs: Date.now() - startedAt,
    results
  };
}

module.exports = {
  classifyLargeFileType,
  getDefaultUserDataRoots,
  scanLargeUserFiles,
  scanCDriveLargeApps,
  transferFilesToTarget,
  resolveUniqueDestPath
};
