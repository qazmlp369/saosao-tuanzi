'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');

const { scanCleanupCandidates } = require('../src/core/scanner');

test('只读扫描准确识别旧临时文件与命名规则，且完全不改动原文件', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-scan-'));
  try {
    const oldFile = path.join(baseDir, 'old.tmp');
    const freshFile = path.join(baseDir, 'fresh.tmp');
    await fsp.writeFile(oldFile, 'hello old temp');
    await fsp.writeFile(freshFile, 'hello fresh temp');

    const twoDaysAgo = new Date(Date.now() - 48 * 3600 * 1000);
    await fsp.utimes(oldFile, twoDaysAgo, twoDaysAgo);

    const beforeStat = await fsp.stat(oldFile);

    const res = await scanCleanupCandidates({
      rules: [
        {
          id: 'test_temp',
          category: '测试临时文件',
          title: '超过 24 小时的临时文件',
          reason: '超过 24 小时未修改的测试临时文件',
          defaultChecked: true,
          minAgeMs: 24 * 3600 * 1000,
          maxDepth: 3,
          roots: [baseDir]
        }
      ]
    });

    assert.equal(res.status, 'completed');
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].name, 'old.tmp');
    assert.equal(res.items[0].size, beforeStat.size);
    assert.match(res.items[0].reason, /24 小时/);

    // 确认只读扫描未改动测试文件
    const afterContent = await fsp.readFile(oldFile, 'utf8');
    assert.equal(afterContent, 'hello old temp');
    assert.equal(fs.existsSync(freshFile), true);
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('扫描过程支持随时取消并保持测试目录原样', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-cancel-scan-'));
  try {
    for (let i = 0; i < 60; i += 1) {
      await fsp.writeFile(path.join(baseDir, `file-${i}.tmp`), `data-${i}`);
    }

    const controller = new AbortController();
    const res = await scanCleanupCandidates({
      customSandboxDir: baseDir,
      signal: controller.signal,
      onProgress: (p) => {
        if (p.scannedCount >= 25) {
          controller.abort();
        }
      }
    });

    assert.equal(res.status, 'cancelled');
    const remain = await fsp.readdir(baseDir);
    assert.equal(remain.length, 60);
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});
