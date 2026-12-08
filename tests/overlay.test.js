'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs').promises;
const os = require('node:os');
const path = require('node:path');

const { computeOverlayBounds } = require('../src/core/explorerTracker');
const { scanCleanupCandidates } = require('../src/core/scanner');

test('computeOverlayBounds 精准贴合在资源管理器右下红框区，并防止越出屏幕工作区', () => {
  const explorerRect = { x: 120, y: 80, width: 1080, height: 680 };
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };

  const bounds = computeOverlayBounds(explorerRect, workArea);
  assert.ok(bounds);
  assert.equal(bounds.width, 560);
  assert.equal(bounds.height, 340);
  // 贴齐资源管理器右侧内缩 10px、底边状态栏上方 28px
  assert.equal(bounds.x + bounds.width, explorerRect.x + explorerRect.width - 10);
  assert.equal(bounds.y + bounds.height, explorerRect.y + explorerRect.height - 28);

  // 当资源管理器拖出屏幕右边界时，悬浮窗自动钳制留在工作区内
  const offscreenExplorer = { x: 1600, y: 200, width: 900, height: 600 };
  const clamped = computeOverlayBounds(offscreenExplorer, workArea);
  assert.ok(clamped.x + clamped.width <= workArea.width);
  assert.ok(clamped.y + clamped.height <= workArea.height);
});

test('扫描器在发现文件与进入目录时实时触发 onDirectoryEnter 与 onItemFound 回调供悬浮桌宠演出', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-stream-'));
  try {
    await fsp.writeFile(path.join(dir, 'a.tmp'), 'hello');
    await fsp.writeFile(path.join(dir, 'b.tmp'), 'world123');

    const enteredDirs = [];
    const foundNames = [];

    const res = await scanCleanupCandidates({
      customSandboxDir: dir,
      onDirectoryEnter: (d) => enteredDirs.push(d),
      onItemFound: (item) => foundNames.push(item.name)
    });

    assert.equal(res.status, 'completed');
    assert.equal(enteredDirs.length, 1);
    assert.deepEqual(foundNames.sort(), ['a.tmp', 'b.tmp']);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});
