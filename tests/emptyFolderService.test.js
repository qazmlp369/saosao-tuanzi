'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');

const {
  isSafeEmptyScanRoot,
  scanEmptyFolders,
  cleanEmptyFolders
} = require('../src/core/emptyFolderService');

test('isSafeEmptyScanRoot 严格拦截系统与软件根目录', () => {
  assert.equal(isSafeEmptyScanRoot('C:\\'), false);
  assert.equal(isSafeEmptyScanRoot('D:\\'), false);
  assert.equal(isSafeEmptyScanRoot('C:\\Windows\\Temp'), false);
  assert.equal(isSafeEmptyScanRoot('C:\\Program Files\\MyApp'), false);
  assert.equal(isSafeEmptyScanRoot('C:\\Users\\Alice\\AppData\\Local'), false);
  assert.equal(isSafeEmptyScanRoot('D:\\Work\\MyProject'), true);
});

test('scanEmptyFolders 折叠嵌套空目录树并保护 .git、node_modules 与非空目录', async () => {
  const root = await fsp.mkdtemp(path.join(__dirname, '.tmp-empty-scan-'));
  try {
    // 1. 纯空目录
    await fsp.mkdir(path.join(root, 'empty_single'));
    // 2. 嵌套空目录树（应折叠为 1 项 empty_tree，nestedEmptyCount = 2）
    await fsp.mkdir(path.join(root, 'empty_tree', 'lvl1', 'lvl2'), { recursive: true });
    // 3. 含文件的目录（不可判定为空）
    await fsp.mkdir(path.join(root, 'has_file', 'sub_empty'), { recursive: true });
    await fsp.writeFile(path.join(root, 'has_file', 'note.txt'), 'hello');
    // 4. 受保护目录（.git / node_modules 即使为空也不得删除）
    await fsp.mkdir(path.join(root, '.git'));
    await fsp.mkdir(path.join(root, 'node_modules'));

    const res = await scanEmptyFolders({
      roots: [{ key: 'test', label: '测试目录', path: root }]
    });

    assert.equal(res.status, 'completed');
    const names = res.items.map((it) => it.name).sort();
    assert.deepEqual(names, ['empty_single', 'empty_tree', 'sub_empty']);

    const treeItem = res.items.find((it) => it.name === 'empty_tree');
    assert.equal(treeItem.nestedEmptyCount, 2);
  } finally {
    await fsp.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
  }
});

test('cleanEmptyFolders 清理前实时二次复核：新放入文件的目录自动跳过', async () => {
  const root = await fsp.mkdtemp(path.join(__dirname, '.tmp-empty-clean-'));
  try {
    const stillEmptyDir = path.join(root, 'clean_me');
    const filledLaterDir = path.join(root, 'filled_later');
    await fsp.mkdir(stillEmptyDir);
    await fsp.mkdir(filledLaterDir);

    const scanRes = await scanEmptyFolders({
      roots: [{ key: 'test', label: '测试目录', path: root }]
    });
    assert.equal(scanRes.items.length, 2);

    // 模拟扫描完成后，用户在 filled_later 里新建了文件（TOCTOU 保护）
    await fsp.writeFile(path.join(filledLaterDir, 'important.docx'), 'user data');

    const trashed = [];
    const report = await cleanEmptyFolders({
      items: scanRes.items,
      trashFn: async (p) => {
        trashed.push(p);
        await fsp.rm(p, { recursive: true, force: true });
      }
    });

    assert.equal(report.trashedCount, 1);
    assert.equal(report.skippedCount, 1);
    assert.equal(fs.existsSync(stillEmptyDir), false);
    assert.equal(fs.existsSync(path.join(filledLaterDir, 'important.docx')), true);
  } finally {
    await fsp.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
  }
});
