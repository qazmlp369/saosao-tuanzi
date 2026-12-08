'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const {
  normalizeWinPath,
  isPathInsideRoot,
  isForbiddenPath,
  verifyNoReparseInChain,
  hasWindowsUnsafeAttributes,
  batchFindWindowsUnsafePaths
} = require('../src/core/pathSafety');
const { getDefaultScanRules, buildSandboxRule } = require('../src/core/scanRules');
const { scanCleanupCandidates } = require('../src/core/scanner');

test('绝对红线拦截个人文档、下载、云盘、系统目录与浏览器登录态', () => {
  const fakeEnv = {
    USERPROFILE: 'C:\\Users\\Alice',
    LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local',
    OneDrive: 'C:\\Users\\Alice\\OneDrive',
    SystemRoot: 'C:\\Windows',
    ProgramFiles: 'C:\\Program Files'
  };

  assert.equal(isForbiddenPath('C:\\Users\\Alice\\Documents\\report.docx', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\Downloads\\installer.exe', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\Desktop\\note.txt', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\OneDrive\\photo.jpg', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Windows\\System32\\kernel32.dll', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Program Files\\App\\app.exe', fakeEnv), true);

  // 浏览器登录与个人数据文件绝不可清
  assert.equal(
    isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Login Data', fakeEnv),
    true
  );
  assert.equal(
    isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default\\Network\\Cookies', fakeEnv),
    true
  );
  assert.equal(
    isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Bookmarks', fakeEnv),
    true
  );

  // 正常用户临时目录与网页缓存应放行
  assert.equal(
    isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Temp\\old-setup.tmp', fakeEnv),
    false
  );
  assert.equal(
    isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\Cache_Data\\f_00001', fakeEnv),
    false
  );
});

test('全盘符保护拦截 D 盘 Program Files/ProgramData、Docker、.pnpm-store、剪映草稿及高危后缀', () => {
  const fakeEnv = {
    USERPROFILE: 'C:\\Users\\Alice',
    SystemRoot: 'C:\\Windows',
    ProgramFiles: 'C:\\Program Files'
  };

  // 非 C 盘（如 D 盘）的程序与共享数据目录必须同样硬拦截
  assert.equal(isForbiddenPath('D:\\Program Files\\SomeApp\\app.bin', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\Program Files (x86)\\Tool\\a.dat', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\ProgramData\\License\\cfg.ini', fakeEnv), true);

  // 虚拟化镜像、pnpm 硬链接仓库、剪映工程草稿、下载目录、git 仓库
  assert.equal(isForbiddenPath('D:\\DockerData\\ext4.vhdx', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\DockerDesktop\\config.json', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\.pnpm-store\\v3\\files\\00\\abc', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\JianyingPro Drafts\\2026\\draft_content.json', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\BaiduNetdiskDownload\\video.mp4', fakeEnv), true);
  assert.equal(isForbiddenPath('D:\\MyApp\\.git\\objects\\pack\\a.pack', fakeEnv), true);

  // 高危资产后缀（虚拟机镜像、邮件库、密码库、私钥、内核驱动）无论在哪儿都拦截
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Temp\\disk.vhdx', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Temp\\vault.kdbx', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Temp\\id_rsa.pem', fakeEnv), true);
  assert.equal(isForbiddenPath('C:\\Users\\Alice\\AppData\\Local\\Temp\\driver.sys', fakeEnv), true);
});

test('规则级 excludeExtensions 自动跳过临时目录中的锁文件与可执行安装器', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-ext-'));
  try {
    await fsp.writeFile(path.join(baseDir, 'safe-old.tmp'), 'ok');
    await fsp.writeFile(path.join(baseDir, 'running.lock'), 'busy');
    await fsp.writeFile(path.join(baseDir, 'setup.exe'), 'exe');

    const res = await scanCleanupCandidates({
      rules: [
        {
          id: 'temp_ext_test',
          category: '用户临时文件',
          title: '临时文件排除测试',
          safetyLevel: 'safe',
          safetyLabel: '安全推荐',
          reason: '测试后缀过滤',
          defaultChecked: true,
          minAgeMs: 0,
          excludeExtensions: ['.lock', '.pid', '.exe', '.msi'],
          roots: [baseDir]
        }
      ]
    });

    assert.deepEqual(
      res.items.map((i) => i.name),
      ['safe-old.tmp']
    );
    assert.equal(res.items[0].safetyLabel, '安全推荐');
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('isPathInsideRoot 正确防范路径穿越', () => {
  assert.equal(isPathInsideRoot('D:\\sandbox\\sub\\a.tmp', 'D:\\sandbox'), true);
  assert.equal(isPathInsideRoot('D:\\sandbox', 'D:\\sandbox', false), false);
  assert.equal(isPathInsideRoot('D:\\sandbox\\..\\other\\a.tmp', 'D:\\sandbox'), false);
  assert.equal(isPathInsideRoot('D:\\sandbox2\\a.tmp', 'D:\\sandbox'), false);
});

test('buildSandboxRule 拒绝受保护个人目录作为测试目录', () => {
  const docs = path.join(process.env.USERPROFILE || 'C:\\Users\\Default', 'Documents');
  if (fs.existsSync(docs)) {
    assert.throws(() => buildSandboxRule(docs), /受保护/);
  }
});

test('真实 Windows NTFS 目录联接（Junction）会被扫描器与路径安全层严格跳过', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-junction-'));
  const scanRoot = path.join(baseDir, 'scan-root');
  const outsideSecret = path.join(baseDir, 'outside-secret');
  const junctionPath = path.join(scanRoot, 'tricky-link');

  try {
    await fsp.mkdir(scanRoot, { recursive: true });
    await fsp.mkdir(outsideSecret, { recursive: true });
    await fsp.writeFile(path.join(scanRoot, 'safe.tmp'), 'safe temp data');
    await fsp.writeFile(path.join(outsideSecret, 'important.txt'), 'do not touch');

    // 使用 Node.js 原生 junction 创建真实 Windows NTFS 目录联接（普通用户权限无需管理员）
    await fsp.symlink(outsideSecret, junctionPath, 'junction');

    const chainCheck = await verifyNoReparseInChain(
      path.join(junctionPath, 'important.txt'),
      scanRoot
    );
    assert.equal(chainCheck.safe, false);

    // 验证 Windows 原生属性批量与单条检测均准确区分普通文件与 ReparsePoint
    assert.equal(await hasWindowsUnsafeAttributes(path.join(scanRoot, 'safe.tmp')), false);
    assert.equal(await hasWindowsUnsafeAttributes(junctionPath), true);
    const unsafeBatch = await batchFindWindowsUnsafePaths([
      path.join(scanRoot, 'safe.tmp'),
      junctionPath
    ]);
    assert.equal(unsafeBatch.has(normalizeWinPath(path.join(scanRoot, 'safe.tmp'))), false);
    assert.equal(unsafeBatch.has(normalizeWinPath(junctionPath)), true);

    const scanRes = await scanCleanupCandidates({ customSandboxDir: scanRoot });
    assert.equal(scanRes.status, 'completed');
    const foundNames = scanRes.items.map((i) => i.name);
    assert.deepEqual(foundNames, ['safe.tmp']);
    assert.ok(scanRes.skippedCount >= 1, '应记录跳过重解析点/目录联接');
  } finally {
    await fsp.unlink(junctionPath).catch(() => {});
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});

test('user_temp 默认白名单严格仅命中明确临时后缀，跳过 .blend / .png / .json / .db，且 D3DSCache 默认不勾选', async () => {
  const baseDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tuanzi-temp-strict-'));
  try {
    const sampleFiles = [
      'BT-7274_Rain-District_16140_autosave.blend',
      'clipboard_screenshot.png',
      'user_config.json',
      'local_cache.db',
      'important_note.docx',
      'installer.exe',
      'stale_crash.dmp',
      'old_session.tmp',
      'update_trace.log'
    ];
    for (const name of sampleFiles) {
      await fsp.writeFile(path.join(baseDir, name), 'sample');
    }

    const rules = getDefaultScanRules(process.env);
    const userTempRule = rules.find((r) => r.id === 'user_temp');
    const d3dRule = rules.find((r) => r.id === 'graphics_updater_cache');

    assert.ok(userTempRule, '应存在 user_temp 规则');
    assert.ok(Array.isArray(userTempRule.includeExtensions), 'user_temp 必须配置严格 includeExtensions');
    assert.ok(d3dRule, '应存在 graphics_updater_cache (D3DSCache) 规则');
    assert.equal(d3dRule.safetyLevel, 'cautious');
    assert.equal(d3dRule.defaultChecked, false);

    // 复用生产 user_temp 规则的真实后缀白名单（仅将 minAgeMs 设为 0 以验证后缀过滤）
    const res = await scanCleanupCandidates({
      rules: [
        {
          ...userTempRule,
          minAgeMs: 0,
          roots: [baseDir]
        }
      ]
    });

    const hitNames = res.items.map((i) => i.name).sort();
    assert.deepEqual(hitNames, ['old_session.tmp', 'stale_crash.dmp', 'update_trace.log']);
  } finally {
    await fsp.rm(baseDir, { recursive: true, force: true });
  }
});
