'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');

const {
  classifyLargeFileType,
  scanLargeUserFiles,
  scanCDriveLargeApps,
  transferFilesToTarget,
  resolveUniqueDestPath
} = require('../src/core/largeFileService');

test('classifyLargeFileType 准确识别常见大文件类型', () => {
  assert.equal(classifyLargeFileType('setup_game.exe'), '安装包');
  assert.equal(classifyLargeFileType('demo.MP4'), '视频文件');
  assert.equal(classifyLargeFileType('backup.7z'), '压缩包');
  assert.equal(classifyLargeFileType('ubuntu.iso'), '镜像文件');
  assert.equal(classifyLargeFileType('unknown.xyz'), '其他大文件');
});

test('scanLargeUserFiles 过滤阈值并跳过 .git 与 node_modules', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-large-scan-'));
  try {
    const bigFile = path.join(root, 'big-video.mp4');
    const smallFile = path.join(root, 'small.txt');
    const gitDir = path.join(root, '.git');
    await fsp.mkdir(gitDir, { recursive: true });
    const gitBig = path.join(gitDir, 'pack.bin');

    await fsp.writeFile(bigFile, Buffer.alloc(64 * 1024, 1));
    await fsp.writeFile(smallFile, Buffer.alloc(1024, 2));
    await fsp.writeFile(gitBig, Buffer.alloc(80 * 1024, 3));

    const res = await scanLargeUserFiles({
      minBytes: 32 * 1024,
      roots: [{ key: 'downloads', label: '下载', path: root }]
    });

    assert.equal(res.status, 'completed');
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].name, 'big-video.mp4');
    assert.equal(res.items[0].typeLabel, '视频文件');
  } finally {
    await fsp.rm(root, { recursive: true, force: true });
  }
});

test('transferFilesToTarget 校验字节一致后移入回收站并自动防重名', async () => {
  const sandbox = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-transfer-'));
  try {
    const srcDir = path.join(sandbox, 'src');
    const dstRoot = path.join(sandbox, 'dst');
    await fsp.mkdir(srcDir, { recursive: true });
    await fsp.mkdir(path.join(dstRoot, '下载'), { recursive: true });

    const srcFile = path.join(srcDir, 'archive.zip');
    const payload = Buffer.alloc(48 * 1024, 0x4a);
    await fsp.writeFile(srcFile, payload);
    // 在目标目录预先放一个同名文件验证防重名
    await fsp.writeFile(path.join(dstRoot, '下载', 'archive.zip'), Buffer.from('existing'));

    const trashed = [];
    const report = await transferFilesToTarget({
      items: [
        {
          id: 'item-1',
          name: 'archive.zip',
          fullPath: srcFile,
          rootLabel: '下载',
          size: payload.length
        }
      ],
      targetRootDir: dstRoot,
      trashFn: async (p) => {
        trashed.push(p);
        await fsp.unlink(p);
      }
    });

    assert.equal(report.status, 'success');
    assert.equal(report.transferredCount, 1);
    assert.equal(trashed.length, 1);
    assert.equal(fs.existsSync(srcFile), false);

    const newDest = path.join(dstRoot, '下载', 'archive (1).zip');
    assert.equal(fs.existsSync(newDest), true);
    const copiedBuf = await fsp.readFile(newDest);
    assert.equal(Buffer.compare(copiedBuf, payload), 0);
  } finally {
    await fsp.rm(sandbox, { recursive: true, force: true });
  }
});

test('scanCDriveLargeApps 统计目录大小并按体积降序返回', async () => {
  const sandbox = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-apps-'));
  try {
    const appA = path.join(sandbox, 'BigApp');
    const appB = path.join(sandbox, 'TinyApp');
    await fsp.mkdir(appA, { recursive: true });
    await fsp.mkdir(appB, { recursive: true });
    await fsp.writeFile(path.join(appA, 'core.dll'), Buffer.alloc(40 * 1024, 9));
    await fsp.writeFile(path.join(appB, 'tiny.dll'), Buffer.alloc(2 * 1024, 9));

    const apps = await scanCDriveLargeApps({
      roots: [{ label: '测试软件目录', path: sandbox }],
      minBytes: 10 * 1024,
      topN: 5
    });

    assert.equal(apps.length, 1);
    assert.equal(apps[0].name, 'BigApp');
    assert.equal(apps[0].size, 40 * 1024);
  } finally {
    await fsp.rm(sandbox, { recursive: true, force: true });
  }
});

test('resolveUniqueDestPath 不会覆盖已存在文件', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-uniq-'));
  try {
    await fsp.writeFile(path.join(dir, 'a.txt'), '1');
    await fsp.writeFile(path.join(dir, 'a (1).txt'), '2');
    const res = resolveUniqueDestPath(dir, 'a.txt');
    assert.equal(path.basename(res), 'a (2).txt');
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});
