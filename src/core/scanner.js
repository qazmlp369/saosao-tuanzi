'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { isForbiddenPath, isReparseOrSymlinkNode } = require('./pathSafety');
const { getDefaultScanRules, buildSandboxRule } = require('./scanRules');

/**
 * 在触盘 stat 前先做纯内存规则过滤，瞬间跳过不符合后缀或命名模式的文件。
 */
function matchesRuleNameFilters(fileName, rule) {
  if (rule.filePattern && !rule.filePattern.test(fileName)) {
    return false;
  }
  if (Array.isArray(rule.includeExtensions) && rule.includeExtensions.length > 0) {
    const ext = path.extname(fileName).toLowerCase();
    if (!ext || !rule.includeExtensions.includes(ext)) {
      return false;
    }
  }
  if (Array.isArray(rule.excludeExtensions) && rule.excludeExtensions.length > 0) {
    const ext = path.extname(fileName).toLowerCase();
    if (ext && rule.excludeExtensions.includes(ext)) {
      return false;
    }
  }
  return true;
}

/**
 * 异步高速只读临时文件扫描器。
 * - 绝不修改任何文件或目录
 * - 进入任何目录前均执行完整符号链接/目录联接（Junction）检测与绝对红线拦截
 * - 普通文件采用先内存过滤 + 16 并发 lstat（避免逐文件昂贵 realpath），兼顾 10x 提速与严格安全
 * - 记录每个候选文件的身份快照（size, mtimeMs, ino, rootPath），供清理前二次复核
 */
async function scanCleanupCandidates(options = {}) {
  const {
    rules: explicitRules,
    customSandboxDir = null,
    env = process.env,
    now = Date.now(),
    signal = null,
    onProgress = null,
    onDirectoryEnter = null,
    onItemFound = null
  } = options;

  const rules = explicitRules
    ? explicitRules
    : customSandboxDir
      ? buildSandboxRule(customSandboxDir, env)
      : getDefaultScanRules(env);

  const items = [];
  const skippedEntries = [];
  let scannedCount = 0;
  let matchedBytes = 0;
  let lastEmitAt = 0;

  const emitProgress = (rule, force = false) => {
    if (!onProgress) {
      return;
    }
    const ts = Date.now();
    if (!force && ts - lastEmitAt < 65) {
      return;
    }
    lastEmitAt = ts;
    onProgress({
      scannedCount,
      matchedCount: items.length,
      matchedBytes,
      currentCategory: rule ? rule.category : '',
      currentRuleTitle: rule ? rule.title : ''
    });
  };

  async function walkDir(dirPath, rootPath, rule, depth) {
    if (signal?.aborted) {
      return;
    }
    if (depth > (rule.maxDepth ?? 6)) {
      return;
    }
    if (isForbiddenPath(dirPath, env)) {
      skippedEntries.push({ path: dirPath, reason: '位于受保护目录红线内，已跳过' });
      return;
    }

    // 遍历前对当前目录做完整重解析点/目录联接校验（含 realpath）
    let dirCheck;
    try {
      dirCheck = await isReparseOrSymlinkNode(dirPath);
    } catch {
      return;
    }
    if (dirCheck.isReparse || !dirCheck.stats.isDirectory()) {
      skippedEntries.push({ path: dirPath, reason: '检测到符号链接或目录联接，已跳过' });
      return;
    }

    let entries;
    try {
      entries = await fsp.readdir(dirPath, { withFileTypes: true });
    } catch (err) {
      skippedEntries.push({
        path: dirPath,
        reason: err?.code === 'EACCES' || err?.code === 'EPERM' ? '目录无访问权限' : '无法读取目录'
      });
      return;
    }

    const subDirs = [];
    const candidateFiles = [];

    for (const entry of entries) {
      if (signal?.aborted) return;
      const fullPath = path.join(dirPath, entry.name);
      scannedCount += 1;

      if (isForbiddenPath(fullPath, env)) {
        continue;
      }

      if (entry.isSymbolicLink()) {
        skippedEntries.push({ path: fullPath, reason: '跳过符号链接/重解析点' });
        continue;
      }

      if (entry.isDirectory()) {
        subDirs.push(fullPath);
      } else if (entry.isFile()) {
        if (matchesRuleNameFilters(entry.name, rule)) {
          candidateFiles.push({ name: entry.name, fullPath });
        }
      }
    }

    // 16 并发 lstat 候选文件（目录级已校验无 Junction，清理前还会再次做全链路+云属性终审）
    const FILE_CONCURRENCY = 16;
    const minAgeMs = rule.minAgeMs ?? 0;

    for (let i = 0; i < candidateFiles.length; i += FILE_CONCURRENCY) {
      if (signal?.aborted) return;
      const slice = candidateFiles.slice(i, i + FILE_CONCURRENCY);
      const statsList = await Promise.all(
        slice.map(async (f) => {
          try {
            const st = await fsp.lstat(f.fullPath);
            return { f, st };
          } catch {
            return null;
          }
        })
      );

      for (const pair of statsList) {
        if (!pair) continue;
        const { f, st } = pair;
        if (st.isSymbolicLink()) {
          skippedEntries.push({ path: f.fullPath, reason: '跳过符号链接/重解析点' });
          continue;
        }
        if (!st.isFile()) continue;
        if (minAgeMs > 0 && now - st.mtimeMs < minAgeMs) continue;

        const id = crypto
          .createHash('sha1')
          .update(f.fullPath.toLowerCase())
          .digest('hex')
          .slice(0, 16);
        const item = {
          id,
          name: f.name,
          fullPath: f.fullPath,
          relativePath: path.relative(rootPath, f.fullPath),
          rootPath,
          ruleId: rule.id,
          category: rule.category,
          ruleTitle: rule.title,
          safetyLevel: rule.safetyLevel || 'safe',
          safetyLabel: rule.safetyLabel || '安全推荐',
          reason: rule.reason,
          size: st.size,
          mtimeMs: st.mtimeMs,
          birthtimeMs: st.birthtimeMs,
          ino: st.ino,
          dev: st.dev,
          checked: Boolean(rule.defaultChecked)
        };
        items.push(item);
        matchedBytes += st.size;
        if (onItemFound) {
          onItemFound(item, { matchedCount: items.length, matchedBytes });
        }
      }

      emitProgress(rule);
      // 轻让出事件循环，保持窗口动画与取消响应流畅
      await new Promise((resolve) => setImmediate(resolve));
    }

    emitProgress(rule);

    // 递归子目录（每个子目录进入前依然执行完整 isReparseOrSymlinkNode 拦截目录联接）
    for (const subDir of subDirs) {
      if (signal?.aborted) return;
      if (onDirectoryEnter && depth < 3) {
        onDirectoryEnter(subDir, rule, true);
      }
      await walkDir(subDir, rootPath, rule, depth + 1);
    }
  }

  for (const rule of rules) {
    if (signal?.aborted) {
      break;
    }
    emitProgress(rule, true);
    for (const root of rule.roots || []) {
      if (signal?.aborted) {
        break;
      }
      if (onDirectoryEnter) {
        onDirectoryEnter(root, rule);
      }
      await walkDir(root, root, rule, 0);
    }
  }

  emitProgress(null, true);

  // 默认按体积从大到小排序，方便用户一眼看到最占空间的项
  items.sort((a, b) => b.size - a.size || a.mtimeMs - b.mtimeMs);

  return {
    status: signal?.aborted ? 'cancelled' : 'completed',
    scannedCount,
    matchedCount: items.length,
    matchedBytes,
    items,
    skippedCount: skippedEntries.length,
    finishedAt: new Date().toISOString()
  };
}

module.exports = {
  scanCleanupCandidates
};
