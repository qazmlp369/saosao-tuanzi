'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { getFixedDrives } = require('../src/core/driveService');

test('getFixedDrives 能够准确读取本机固定磁盘空间信息', async () => {
  const drives = await getFixedDrives();
  assert.ok(Array.isArray(drives));
  assert.ok(drives.length >= 1, '至少应读取到一个本地固定磁盘');

  for (const d of drives) {
    assert.match(d.letter, /^[A-Z]:$/i);
    assert.ok(d.totalBytes > 0);
    assert.ok(d.freeBytes >= 0 && d.freeBytes <= d.totalBytes);
    assert.ok(d.usedPercent >= 0 && d.usedPercent <= 100);
  }
});
