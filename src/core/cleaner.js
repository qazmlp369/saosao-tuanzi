'use strict';

const fsp = require('node:fs').promises;
const path = require('node:path');
const crypto = require('node:crypto');
const {
  normalizeWinPath,
  isPathInsideRoot,
  isForbiddenPath,
  isReparseOrSymlinkNode,
  verifyNoReparseInChain,
  batchFindWindowsUnsafePaths
} = require('./pathSafety');

/**
 * 将系统/回收站异常归纳为清晰易懂的中文说明。
 * Windows 静默回收站（IFileOperation + FOF_NOERRORUI）遇到被占用文件常抛出笼统的 "Operation was aborted"，
 * 此处结合文件路径与进程特征给出明确易懂的中文原因与解决指引。
 */
function classifyErrorReason(err, fullPath = '') {
  const code = err?.code || '';
  const msg = String(err?.message || err || '');
  const normPath = String(fullPath || '').toLowerCase();

  const isLockedOrAborted =
    code === 'EBUSY' ||
    /being used by another process|sharing violation|resource busy|EBUSY|operation was aborted|aborted/i.test(
      msg
    );

  if (isLockedOrAborted) {
    if (normPath.includes('\\microsoft\\edge\\')) {
      return '正在被运行中的 Edge 浏览器（含后台进程）占用，完全退出 Edge 后即可清理';
    }
    if (normPath.includes('\\google\\chrome\\')) {
      return '正在被运行中的 Chrome 浏览器（含后台进程）占用，完全退出 Chrome 后即可清理';
    }
    if (normPath.includes('\\mozilla\\firefox\\')) {
      return '正在被运行中的 Firefox 浏览器占用，关闭浏览器后即可清理';
    }
    if (normPath.includes('\\microsoft\\windows\\explorer\\')) {
      return '正在被 Windows 资源管理器实时占用（系统正常保护，已安全保留）';
    }
    return '文件正在被其他程序占用，无法移入回收站（已安全保留原位）';
  }
  if (code === 'EACCES' || code === 'EPERM' || /access is denied|permission denied|EPERM|EACCES/i.test(msg)) {
    return '当前普通用户权限不足，无法处理该文件';
  }
  if (code === 'ENOENT' || /not found|cannot find|ENOENT/i.test(msg)) {
    return '文件已不存在';
  }
  if (/recycle|trash|cannot be moved/i.test(msg)) {
    return '该位置不支持 Windows 回收站（已停止操作，不会永久删除）';
  }
  return `无法移入回收站：${msg.slice(0, 120)}`;
}

/**
 * 带父目录链路缓存的重解析点安全校验：
 * - 单次清理内对同一 (rootPath, parentDir) 仅完整走一次父链路校验（消除同目录下千级文件重复 realpath）
 * - 目标文件本身 100% 每次实时执行 lstat + realpath 核对，确保安全零妥协
 */
async function verifyItemChainCached(fullPath, rootPath, verifiedDirCache) {
  const absRoot = path.resolve(rootPath);
  const absTarget = path.resolve(fullPath);

  if (!isPathInsideRoot(absTarget, absRoot, false)) {
    return { safe: false, reason: '路径超出允许的清理目录范围' };
  }

  const parentDir = path.dirname(absTarget);
  const cacheKey = `${normalizeWinPath(absRoot)}||${normalizeWinPath(parentDir)}`;

  let dirSafeResult = verifiedDirCache.get(cacheKey);
  if (!dirSafeResult) {
    if (normalizeWinPath(parentDir) === normalizeWinPath(absRoot)) {
      const rootCheck = await isReparseOrSymlinkNode(absRoot).catch(() => ({ isReparse: true }));
      dirSafeResult = rootCheck.isReparse
        ? { safe: false, code: 'REPARSE', reason: '目标目录经过重解析点或目录联接，已安全跳过' }
        : { safe: true };
    } else {
      dirSafeResult = await verifyNoReparseInChain(parentDir, absRoot);
    }
    verifiedDirCache.set(cacheKey, dirSafeResult);
  }

  if (!dirSafeResult.safe) {
    return dirSafeResult;
  }

  // 目标文件自身每次实时核对（绝不缓存文件节点）
  try {
    const fileCheck = await isReparseOrSymlinkNode(absTarget);
    if (fileCheck.isReparse) {
      return { safe: false, code: 'REPARSE', reason: '路径经过目录联接或符号链接，已安全跳过' };
    }
    return { safe: true, stats: fileCheck.stats };
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { safe: false, code: 'ENOENT', reason: '文件或目录已不存在' };
    }
    if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
      return { safe: false, code: err.code, reason: '权限不足，无法访问该路径' };
    }
    return { safe: false, code: err?.code || 'ERR', reason: '路径校验失败，已安全跳过' };
  }
}

async function checkFileStillExists(filePath) {
  try {
    await fsp.lstat(filePath);
    return true;
  } catch (statErr) {
    return statErr?.code !== 'ENOENT';
  }
}

/**
 * 安全高速清理器：
 * 1. 仅处理用户显式勾选并确认的文件清单；
 * 2. 执行前逐项复核路径红线、父目录+目标文件重解析点、云占位符与文件身份（size + mtimeMs + ino）；
 * 3. 当提供 batchTrashFn（Windows SHFileOperationW 批量回收站）时，以 80 项微批高速送入回收站，
 *    并对个别仍存在/占用的项自动降级调用单文件 trashFn 精准定位失败原因；
 * 4. 绝不静默永久删除，支持随时取消并准确统计各类结果。
 */
async function cleanConfirmedItems(options = {}) {
  const {
    items = [],
    deleteMode = 'trash', // 'trash' | 'permanent'
    trashFn,
    batchTrashFn = null,
    batchSize = 120,
    permanentConcurrency = 24,
    env = process.env,
    signal = null,
    checkWinAttributes = process.platform === 'win32',
    onProgress = null
  } = options;

  const isPermanent = deleteMode === 'permanent';
  if (!isPermanent && typeof trashFn !== 'function') {
    throw new Error('缺少回收站执行函数 trashFn');
  }

  const startedTs = Date.now();
  const startedAt = new Date(startedTs).toISOString();
  const reportId = crypto.randomUUID ? crypto.randomUUID() : `clean-${startedTs}`;
  const results = [];

  let processedCount = 0;
  let trashedCount = 0;
  let trashedBytes = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;
  let lastProgressEmitAt = 0;

  if (!items.length) {
    return {
      id: reportId,
      deleteMode: isPermanent ? 'permanent' : 'trash',
      startedAt,
      finishedAt: new Date().toISOString(),
      status: 'empty',
      requestedCount: 0,
      trashedCount: 0,
      trashedBytes: 0,
      skippedCount: 0,
      failedCount: 0,
      cancelledCount: 0,
      results: []
    };
  }

  // 批次开始前一次性批量检测 Windows 云盘占位符与重解析属性（10,000 项耗时 <0.5 秒）
  const unsafeAttrSet = checkWinAttributes
    ? await batchFindWindowsUnsafePaths(items.map((it) => it.fullPath))
    : new Set();

  const verifiedDirCache = new Map();

  const emitProgress = (currentItem, recentTrashed = [], force = false) => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastProgressEmitAt < 65) return;
    lastProgressEmitAt = now;
    onProgress({
      processed: processedCount,
      total: items.length,
      trashedCount,
      trashedBytes,
      skippedCount,
      failedCount,
      elapsedMs: Math.max(1, now - startedTs),
      currentItem: currentItem ? { name: currentItem.name, category: currentItem.category } : null,
      recentTrashed
    });
  };

  const trashSingleFallback = async (item) => {
    try {
      await trashFn(item.fullPath);
      const stillExists = await checkFileStillExists(item.fullPath);
      if (stillExists) {
        failedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          fullPath: item.fullPath,
          category: item.category,
          size: item.size,
          status: 'failed',
          reason: '文件未能移入回收站（可能正在被占用或权限受限）'
        });
        return false;
      }
      trashedCount += 1;
      trashedBytes += item.size;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'trashed',
        reason: '已安全移入 Windows 回收站'
      });
      return true;
    } catch (err) {
      failedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'failed',
        reason: classifyErrorReason(err, item.fullPath)
      });
      return false;
    }
  };

  // 永久直删单文件执行（仅在用户明确选择 permanent 且通过全部 4 重校验后调用）
  const permanentDeleteOne = async (item) => {
    try {
      await fsp.unlink(item.fullPath);
      trashedCount += 1;
      trashedBytes += item.size;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'trashed',
        reason: '已彻底永久删除（已立刻释放磁盘空间）'
      });
      return true;
    } catch (err) {
      failedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'failed',
        reason: classifyErrorReason(err, item.fullPath).replace(/移入回收站/g, '彻底删除')
      });
      return false;
    }
  };

  // 将一批通过 4 重校验的安全文件极速清理（支持 24 路并发彻底直删 或 120 项微批高速回收站）
  const flushReadyBatch = async (readyBatch) => {
    if (!readyBatch.length) return;

    const batchRecent = [];
    if (isPermanent) {
      const concurrency = Math.max(1, Math.min(permanentConcurrency, readyBatch.length));
      let cursor = 0;
      const worker = async () => {
        while (cursor < readyBatch.length) {
          const item = readyBatch[cursor];
          cursor += 1;
          const ok = await permanentDeleteOne(item);
          processedCount += 1;
          if (ok && batchRecent.length < 4) {
            batchRecent.push({ name: item.name, size: item.size });
          }
        }
      };
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      emitProgress(readyBatch[readyBatch.length - 1], batchRecent, true);
      readyBatch.length = 0;
      return;
    }

    if (typeof batchTrashFn === 'function' && readyBatch.length >= 2) {
      try {
        await batchTrashFn(readyBatch.map((it) => it.fullPath));
      } catch {
        // 批量通道偶发失败时，下面逐项检测仍存在的文件将全部安全降级至单文件 trashFn
      }

      // 并行复核该微批全部文件是否已成功移出原路径
      const existsFlags = await Promise.all(
        readyBatch.map((it) => checkFileStillExists(it.fullPath))
      );

      for (let k = 0; k < readyBatch.length; k += 1) {
        const item = readyBatch[k];
        if (!existsFlags[k]) {
          trashedCount += 1;
          trashedBytes += item.size;
          results.push({
            id: item.id,
            name: item.name,
            fullPath: item.fullPath,
            category: item.category,
            size: item.size,
            status: 'trashed',
            reason: '已安全移入 Windows 回收站'
          });
          if (batchRecent.length < 4) {
            batchRecent.push({ name: item.name, size: item.size });
          }
        } else {
          // 该项未能批量移走（可能占用或权限受限），降级精准捕获单文件原因
          const ok = await trashSingleFallback(item);
          if (ok && batchRecent.length < 4) {
            batchRecent.push({ name: item.name, size: item.size });
          }
        }
        processedCount += 1;
      }

      emitProgress(readyBatch[readyBatch.length - 1], batchRecent, true);
      readyBatch.length = 0;
      return;
    }

    // 单文件模式（兼容无批量执行器或单元测试 mock 场景）
    for (const item of readyBatch) {
      const ok = await trashSingleFallback(item);
      processedCount += 1;
      emitProgress(
        item,
        ok ? [{ name: item.name, size: item.size }] : [],
        processedCount === items.length
      );
    }
    readyBatch.length = 0;
  };

  const readyBatch = [];
  const effectiveBatchSize =
    isPermanent || typeof batchTrashFn === 'function' ? Math.max(10, batchSize) : 1;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];

    if (signal?.aborted) {
      // 取消前先不丢弃已暂存微批（还未实际移入回收站的直接按取消计，确保取消即刻停止）
      if (readyBatch.length > 0) {
        for (const pending of readyBatch) {
          cancelledCount += 1;
          results.push({
            id: pending.id,
            name: pending.name,
            fullPath: pending.fullPath,
            category: pending.category,
            size: pending.size,
            status: 'cancelled',
            reason: '用户取消了本次清理，尚未处理'
          });
        }
        readyBatch.length = 0;
      }

      cancelledCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'cancelled',
        reason: '用户取消了本次清理，尚未处理'
      });
      continue;
    }

    // 第 1 层：硬编码禁区校验
    if (isForbiddenPath(item.fullPath, env)) {
      skippedCount += 1;
      processedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'skipped',
        reason: '路径命中受保护红线，已安全跳过'
      });
      emitProgress(item);
      continue;
    }

    // 第 2 层：白名单根内与重解析点/目录联接复核（父目录链路缓存 + 文件本身实时复核）
    const chainCheck = await verifyItemChainCached(item.fullPath, item.rootPath, verifiedDirCache);
    if (!chainCheck.safe) {
      processedCount += 1;
      if (chainCheck.code === 'EACCES' || chainCheck.code === 'EPERM') {
        failedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          fullPath: item.fullPath,
          category: item.category,
          size: item.size,
          status: 'failed',
          reason: chainCheck.reason
        });
      } else {
        skippedCount += 1;
        results.push({
          id: item.id,
          name: item.name,
          fullPath: item.fullPath,
          category: item.category,
          size: item.size,
          status: 'skipped',
          reason: chainCheck.reason
        });
      }
      emitProgress(item);
      continue;
    }

    const latestStats = chainCheck.stats;
    if (!latestStats.isFile()) {
      skippedCount += 1;
      processedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'skipped',
        reason: '目标已不再是普通文件，已安全跳过'
      });
      emitProgress(item);
      continue;
    }

    // 第 3 层：扫描后文件身份一致性复核（防止扫描后被替换或修改）
    const sizeChanged = latestStats.size !== item.size;
    const mtimeChanged = Math.abs(latestStats.mtimeMs - item.mtimeMs) > 2;
    const inoChanged =
      typeof item.ino === 'number' &&
      item.ino > 0 &&
      typeof latestStats.ino === 'number' &&
      latestStats.ino > 0 &&
      latestStats.ino !== item.ino;

    if (sizeChanged || mtimeChanged || inoChanged) {
      skippedCount += 1;
      processedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'skipped',
        reason: '扫描后文件已被修改或替换，为确保安全已跳过'
      });
      emitProgress(item);
      continue;
    }

    // 第 4 层：Windows 云盘占位符与重解析属性校验（已前置单次批量查完）
    if (checkWinAttributes && unsafeAttrSet.has(normalizeWinPath(item.fullPath))) {
      skippedCount += 1;
      processedCount += 1;
      results.push({
        id: item.id,
        name: item.name,
        fullPath: item.fullPath,
        category: item.category,
        size: item.size,
        status: 'skipped',
        reason: '检测到重解析点或云同步占位文件，已安全跳过'
      });
      emitProgress(item);
      continue;
    }

    // 第 5 层：进入安全待移入微批
    readyBatch.push(item);
    if (readyBatch.length >= effectiveBatchSize) {
      await flushReadyBatch(readyBatch);
    }
  }

  // 清空尾批
  if (!signal?.aborted && readyBatch.length > 0) {
    await flushReadyBatch(readyBatch);
  } else if (readyBatch.length > 0) {
    for (const pending of readyBatch) {
      cancelledCount += 1;
      results.push({
        id: pending.id,
        name: pending.name,
        fullPath: pending.fullPath,
        category: pending.category,
        size: pending.size,
        status: 'cancelled',
        reason: '用户取消了本次清理，尚未处理'
      });
    }
    readyBatch.length = 0;
  }

  emitProgress(null, [], true);

  let status = 'success';
  if (signal?.aborted) {
    status = 'cancelled';
  } else if (failedCount > 0 || skippedCount > 0) {
    status = 'partial_fail';
  } else if (trashedCount === 0) {
    status = 'empty';
  }

  return {
    id: reportId,
    deleteMode: isPermanent ? 'permanent' : 'trash',
    startedAt,
    finishedAt: new Date().toISOString(),
    status,
    requestedCount: items.length,
    trashedCount,
    trashedBytes,
    skippedCount,
    failedCount,
    cancelledCount,
    results
  };
}

module.exports = {
  cleanConfirmedItems,
  classifyErrorReason
};
