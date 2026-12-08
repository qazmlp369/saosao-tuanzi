'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs').promises;
const os = require('node:os');
const path = require('node:path');

const { HistoryStore } = require('../src/core/historyStore');

test('清理历史写入后模拟重启软件可完整读取，损坏文件可安全降级', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-history-'));
  try {
    const store1 = new HistoryStore(dir);
    await store1.append({
      id: 'batch-1',
      startedAt: '2026-11-24T06:00:00.000Z',
      finishedAt: '2026-11-24T06:00:05.000Z',
      status: 'partial_fail',
      requestedCount: 3,
      trashedCount: 2,
      trashedBytes: 2048,
      skippedCount: 1,
      failedCount: 0,
      cancelledCount: 0,
      results: [
        { name: 'a.tmp', status: 'trashed', size: 1024, reason: '已安全移入 Windows 回收站' },
        { name: 'b.tmp', status: 'skipped', size: 512, reason: '扫描后文件已被修改或替换' }
      ]
    });

    // 模拟应用重启：新建独立实例读取
    const store2 = new HistoryStore(dir);
    const list = await store2.loadAll();
    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'batch-1');
    assert.equal(list[0].trashedBytes, 2048);
    assert.equal(list[0].skippedCount, 1);
    assert.equal(list[0].results.some((r) => r.status === 'skipped'), true);

    // 模拟历史文件损坏
    await fsp.writeFile(path.join(dir, 'clean-history.json'), '{broken json', 'utf8');
    const recovered = await store2.loadAll();
    assert.deepEqual(recovered, []);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});
