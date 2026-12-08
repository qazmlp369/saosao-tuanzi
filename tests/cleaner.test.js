'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { scanCleanupCandidates } = require('../src/core/scanner');
const { cleanConfirmedItems, classifyErrorReason } = require('../src/core/cleaner');
const { createWinBatchTrasher } = require('../src/core/winBatchTrash');

/**
 * 模拟回收站删除（移至独立的模拟回收箱目录，验证可恢复语义）。
 */
function createMockTrash(recycleDir) {
  return async (filePath) => {
    await fsp.mkdir(recycleDir, { recursive: true });
    const dest = path.join(recycleDir, `${Date.now()}-${path.basename(filePath)}`);
    await fsp.rename(filePath, dest);
  };
}

test('扫描后文件被修改或替换时，清理前身份复核应跳过并保留原文件', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-toctou-'));
  const scanRoot = path.join(baseDir, 'work');
  const mockRecycle = path.join(baseDir, 'recycle');

  try {
    await fsp.mkdir(scanRoot, { recursive: true });
    const f1 = path.join(scanRoot, 'unchanged.tmp');
    const f2 = path.join(scanRoot, 'modified.tmp');
    await fsp.writeFile(f1, 'aaaa');
    await fsp.writeFile(f2, 'bbbb');

    const scanRes = await scanCleanupCandidates({ customSandboxDir: scanRoot });
    assert.equal(scanRes.items.length, 2);

    // 在用户确认清理前篡改 f2 的内容（模拟文件被替换或更新）
    await fsp.writeFile(f2, 'bbbb-updated-by-another-app');

    const report = await cleanConfirmedItems({
      items: scanRes.items,
      trashFn: createMockTrash(mockRecycle),
      checkWinAttributes: false
    });

    assert.equal(report.status, 'partial_fail');
    assert.equal(report.trashedCount, 1);
    assert.equal(report.skippedCount, 1);
    assert.equal(report.failedCount, 0);
    assert.equal(fs.existsSync(f1), false);
    assert.equal(fs.existsSync(f2), true, '扫描后被修改的文件必须保留原位');

    const skipped = report.results.find((r) => r.name === 'modified.tmp');
    assert.equal(skipped.status, 'skipped');
    assert.match(skipped.reason, /修改或替换/);
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('部分文件占用或权限不足时准确统计并给出清晰中文原因', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-partial-'));
  const scanRoot = path.join(baseDir, 'work');
  const mockRecycle = path.join(baseDir, 'recycle');

  try {
    await fsp.mkdir(scanRoot, { recursive: true });
    await fsp.writeFile(path.join(scanRoot, 'ok.tmp'), 'ok-bytes');
    await fsp.writeFile(path.join(scanRoot, 'busy.tmp'), 'busy-bytes');
    await fsp.writeFile(path.join(scanRoot, 'denied.tmp'), 'denied-bytes');

    const scanRes = await scanCleanupCandidates({ customSandboxDir: scanRoot });
    const baseTrash = createMockTrash(mockRecycle);

    const report = await cleanConfirmedItems({
      items: scanRes.items,
      checkWinAttributes: false,
      trashFn: async (target) => {
        if (target.endsWith('busy.tmp')) {
          const e = new Error('EBUSY: resource busy or locked');
          e.code = 'EBUSY';
          throw e;
        }
        if (target.endsWith('denied.tmp')) {
          const e = new Error('EPERM: operation not permitted');
          e.code = 'EPERM';
          throw e;
        }
        await baseTrash(target);
      }
    });

    assert.equal(report.status, 'partial_fail');
    assert.equal(report.trashedCount, 1);
    assert.equal(report.failedCount, 2);

    const busyRes = report.results.find((r) => r.name === 'busy.tmp');
    const deniedRes = report.results.find((r) => r.name === 'denied.tmp');
    assert.match(busyRes.reason, /占用/);
    assert.match(deniedRes.reason, /权限不足/);
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('清理中途用户取消时，精确记录已移入数量并保留剩余项不动', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-cancel-clean-'));
  const scanRoot = path.join(baseDir, 'work');
  const mockRecycle = path.join(baseDir, 'recycle');

  try {
    await fsp.mkdir(scanRoot, { recursive: true });
    for (let i = 1; i <= 5; i += 1) {
      await fsp.writeFile(path.join(scanRoot, `item-${i}.tmp`), `payload-${i}`);
    }

    const scanRes = await scanCleanupCandidates({ customSandboxDir: scanRoot });
    const controller = new AbortController();
    const baseTrash = createMockTrash(mockRecycle);

    let count = 0;
    const report = await cleanConfirmedItems({
      items: scanRes.items,
      signal: controller.signal,
      checkWinAttributes: false,
      trashFn: async (target) => {
        await baseTrash(target);
        count += 1;
        if (count === 2) {
          controller.abort();
        }
      }
    });

    assert.equal(report.status, 'cancelled');
    assert.equal(report.trashedCount, 2);
    assert.equal(report.cancelledCount, 3);
    const remainFiles = await fsp.readdir(scanRoot);
    assert.equal(remainFiles.length, 3);
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('真实 Windows 回收站移入测试（验证文件离开原位且进入系统回收站）', async () => {
  if (process.platform !== 'win32') return;
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-win-recycle-'));
  const uniqueName = `tuanzi-recycle-probe-${Date.now()}.tmp`;
  const targetFile = path.join(baseDir, uniqueName);

  try {
    await fsp.writeFile(targetFile, 'recycle-bin-verifiable-content');
    const scanRes = await scanCleanupCandidates({ customSandboxDir: baseDir });
    assert.equal(scanRes.items.length, 1);

    // 通过 Windows 原生 Shell 回收站 API 移入回收站（与 Electron shell.trashItem 相同机制）
    const winTrashFn = async (p) => {
      const escaped = p.replace(/'/g, "''");
      const ps = [
        'Add-Type -AssemblyName Microsoft.VisualBasic',
        `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('${escaped}', 'OnlyErrorDialogs', 'SendToRecycleBin')`
      ].join('; ');
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
        windowsHide: true
      });
    };

    const report = await cleanConfirmedItems({
      items: scanRes.items,
      trashFn: winTrashFn,
      checkWinAttributes: true
    });

    assert.equal(report.status, 'success');
    assert.equal(report.trashedCount, 1);
    assert.equal(fs.existsSync(targetFile), false, '原路径文件应已移入回收站');
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('微批高速移入 Windows 回收站，且个别占用文件自动降级单文件隔离报告原因', async () => {
  if (process.platform !== 'win32') return;
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-win-batch-'));
  const batchTrasher = createWinBatchTrasher();
  try {
    for (let i = 0; i < 24; i += 1) {
      await fsp.writeFile(path.join(baseDir, `batch_${i}.tmp`), `payload-${i}`);
    }
    const lockedPath = path.join(baseDir, 'batch_locked.tmp');
    await fsp.writeFile(lockedPath, 'busy-file');

    const scanRes = await scanCleanupCandidates({ customSandboxDir: baseDir });
    assert.equal(scanRes.items.length, 25);

    // 模拟批量通道对 batch_locked.tmp 跳过未删，检验自动降级至单文件 trashFn 隔离出精确原因
    let fallbackCalled = 0;
    const report = await cleanConfirmedItems({
      items: scanRes.items,
      batchSize: 12,
      batchTrashFn: async (paths) => {
        const safePaths = paths.filter((p) => !p.endsWith('batch_locked.tmp'));
        await batchTrasher.trashBatch(safePaths);
      },
      trashFn: async (target) => {
        fallbackCalled += 1;
        if (target.endsWith('batch_locked.tmp')) {
          const e = new Error('EBUSY: resource busy or locked');
          e.code = 'EBUSY';
          throw e;
        }
        await batchTrasher.trashBatch([target]);
      },
      checkWinAttributes: true
    });

    assert.equal(report.status, 'partial_fail');
    assert.equal(report.trashedCount, 24);
    assert.equal(report.failedCount, 1);
    assert.equal(fallbackCalled, 1, '仅对未移出的异常文件降级单文件复核');
    const failedItem = report.results.find((r) => r.name === 'batch_locked.tmp');
    assert.equal(failedItem.status, 'failed');
    assert.match(failedItem.reason, /占用/);
  } finally {
    batchTrasher.dispose();
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('classifyErrorReason 精准将 Windows Operation was aborted 翻译为 Edge/资源管理器占用中文说明', () => {
  const abortErr = new Error('Operation was aborted');
  assert.match(
    classifyErrorReason(abortErr, 'C:\\Users\\A\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default\\Cache\\Cache_Data\\data_3'),
    /Edge.*占用/
  );
  assert.match(
    classifyErrorReason(abortErr, 'C:\\Users\\A\\AppData\\Local\\Microsoft\\Windows\\Explorer\\iconcache_32.db'),
    /资源管理器.*占用/
  );
  assert.match(classifyErrorReason(abortErr, 'C:\\Users\\A\\AppData\\Local\\Temp\\busy.log'), /占用/);
});

test('彻底永久删除模式（permanent）通过 24 路并发高速直删，并仍严格执行 TOCTOU 与红线保护', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-perm-'));
  try {
    for (let i = 0; i < 30; i += 1) {
      await fsp.writeFile(path.join(baseDir, `perm_${i}.tmp`), `data-${i}`);
    }
    const mutatedFile = path.join(baseDir, 'perm_0.tmp');
    const scanRes = await scanCleanupCandidates({ customSandboxDir: baseDir });
    assert.equal(scanRes.items.length, 30);

    // 扫描后篡改 perm_0.tmp，确保即使在彻底永久删除模式下依然会被 TOCTOU 复核安全跳过
    await fsp.writeFile(mutatedFile, 'user-modified-important-content');

    const report = await cleanConfirmedItems({
      items: scanRes.items,
      deleteMode: 'permanent',
      checkWinAttributes: false
    });

    assert.equal(report.deleteMode, 'permanent');
    assert.equal(report.status, 'partial_fail');
    assert.equal(report.trashedCount, 29);
    assert.equal(report.skippedCount, 1);
    assert.equal(fs.existsSync(mutatedFile), true, '被修改的文件绝不可被永久删除');
    assert.equal(fs.existsSync(path.join(baseDir, 'perm_15.tmp')), false, '其余 29 个缓存文件应已彻底删除');
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
});
