'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isForbiddenPath, normalizeWinPath } = require('./pathSafety');

const HOUR_MS = 60 * 60 * 1000;

/**
 * 发现 Chromium 系浏览器（Chrome / Edge）下各用户配置的纯网页静态缓存目录。
 * 严格限定 Cache_Data / Code Cache / GPUCache / ShaderCache，绝不触碰 Cookies、登录态、书签或历史。
 */
function discoverChromiumCacheRoots(userDataDir) {
  const roots = [];
  if (!userDataDir || !fs.existsSync(userDataDir)) {
    return roots;
  }

  let entries = [];
  try {
    entries = fs.readdirSync(userDataDir, { withFileTypes: true });
  } catch {
    return roots;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const isProfile = entry.name === 'Default' || /^Profile \d+$/i.test(entry.name);
    if (!isProfile) continue;

    const profileDir = path.join(userDataDir, entry.name);
    const cacheDirs = [
      path.join(profileDir, 'Cache', 'Cache_Data'),
      path.join(profileDir, 'Code Cache', 'js'),
      path.join(profileDir, 'Code Cache', 'wasm'),
      path.join(profileDir, 'GPUCache')
    ];
    for (const dir of cacheDirs) {
      if (fs.existsSync(dir)) {
        roots.push(dir);
      }
    }
  }

  const shaderDirs = [
    path.join(userDataDir, 'GrShaderCache'),
    path.join(userDataDir, 'ShaderCache')
  ];
  for (const dir of shaderDirs) {
    if (fs.existsSync(dir)) {
      roots.push(dir);
    }
  }

  return roots;
}

/**
 * 发现 Firefox 浏览器的纯网页缓存目录（cache2\entries），绝不触碰书签/登录库。
 */
function discoverFirefoxCacheRoots(profilesDir) {
  const roots = [];
  if (!profilesDir || !fs.existsSync(profilesDir)) {
    return roots;
  }
  let entries = [];
  try {
    entries = fs.readdirSync(profilesDir, { withFileTypes: true });
  } catch {
    return roots;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const cacheDir = path.join(profilesDir, entry.name, 'cache2', 'entries');
    if (fs.existsSync(cacheDir)) {
      roots.push(cacheDir);
    }
  }
  return roots;
}

/**
 * 获取全部经过严格安全核对的白名单扫描规则（分「安全推荐」与「谨慎可选」两级）。
 */
function getDefaultScanRules(env = process.env) {
  const localAppData = env.LOCALAPPDATA || '';
  const tempDirs = Array.from(
    new Set(
      [env.TEMP, env.TMP, localAppData ? path.join(localAppData, 'Temp') : '']
        .filter(Boolean)
        .map((p) => path.resolve(p))
    )
  ).filter((p) => fs.existsSync(p));

  const dedupeDirs = (dirs) => {
    const seen = new Set();
    const out = [];
    for (const d of dirs) {
      if (!d || !fs.existsSync(d) || isForbiddenPath(d, env)) {
        continue;
      }
      const key = normalizeWinPath(d);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(path.resolve(d));
      }
    }
    return out;
  };

  return [
    {
      id: 'user_temp',
      category: '用户临时文件',
      title: '24 小时前的明确临时与日志文件',
      safetyLevel: 'safe',
      safetyLabel: '安全推荐',
      reason:
        '仅匹配用户临时目录中超过 24 小时且属于明确临时/日志后缀（.tmp/.temp/.log/.dmp/.etl/.wer/.chk/.old/.cache/.crdownload）的文件，自动跳过创作备份（如 .blend/.psd）、图片截图、文档与配置。',
      defaultChecked: true,
      minAgeMs: 24 * HOUR_MS,
      maxDepth: 6,
      includeExtensions: [
        '.tmp',
        '.temp',
        '.log',
        '.dmp',
        '.etl',
        '.wer',
        '.chk',
        '.old',
        '.cache',
        '.crdownload'
      ],
      roots: dedupeDirs(tempDirs)
    },
    {
      id: 'explorer_cache',
      category: '系统视图缓存',
      title: '资源管理器缩略图与图标缓存',
      safetyLevel: 'safe',
      safetyLabel: '安全推荐',
      reason:
        '仅匹配 thumbcache_*.db 与 iconcache_*.db，移入回收站后系统浏览文件夹时会自动无损重建。',
      defaultChecked: true,
      minAgeMs: 0,
      maxDepth: 1,
      filePattern: /^(thumbcache|iconcache)_.*\.db$/i,
      roots: dedupeDirs(
        localAppData ? [path.join(localAppData, 'Microsoft', 'Windows', 'Explorer')] : []
      )
    },
    {
      id: 'browser_cache',
      category: '浏览器网页缓存',
      title: 'Edge / Chrome / Firefox 网页静态缓存',
      safetyLevel: 'safe',
      safetyLabel: '安全推荐',
      reason:
        '仅清理网页图片、脚本与渲染缓存，绝不触碰账号登录状态、密码、Cookie、书签、扩展与浏览历史。',
      defaultChecked: true,
      minAgeMs: 0,
      maxDepth: 5,
      roots: dedupeDirs(
        localAppData
          ? [
              ...discoverChromiumCacheRoots(path.join(localAppData, 'Microsoft', 'Edge', 'User Data')),
              ...discoverChromiumCacheRoots(path.join(localAppData, 'Google', 'Chrome', 'User Data')),
              ...discoverFirefoxCacheRoots(path.join(localAppData, 'Mozilla', 'Firefox', 'Profiles'))
            ]
          : []
      )
    },
    {
      id: 'crash_reports',
      category: '诊断与崩溃日志',
      title: '应用崩溃转储与错误报告',
      safetyLevel: 'safe',
      safetyLabel: '安全推荐',
      reason: '程序异常退出后留下的 .dmp 转储与 WER 诊断报告存档，普通日常使用无需保留。',
      defaultChecked: true,
      minAgeMs: 0,
      maxDepth: 4,
      roots: dedupeDirs(
        localAppData
          ? [
              path.join(localAppData, 'CrashDumps'),
              path.join(localAppData, 'Microsoft', 'Windows', 'WER', 'ReportArchive'),
              path.join(localAppData, 'Microsoft', 'Windows', 'WER', 'ReportQueue')
            ]
          : []
      )
    },
    {
      id: 'graphics_updater_cache',
      category: '图形着色器缓存',
      title: 'DirectX 着色器缓存（D3DSCache）',
      safetyLevel: 'cautious',
      safetyLabel: '谨慎可选',
      reason:
        '显卡编译生成的 DirectX 着色器缓存（可自动重建，不丢数据），但清理后大型 3D 游戏或 Blender 等软件首次启动需重新编译，可能短暂卡顿，因此默认不勾选。',
      defaultChecked: false,
      minAgeMs: 24 * HOUR_MS,
      maxDepth: 4,
      roots: dedupeDirs(
        localAppData
          ? [
              path.join(localAppData, 'D3DSCache')
            ]
          : []
      )
    },
    {
      id: 'updater_temp_cache',
      category: '应用更新残留',
      title: 'Electron 软件升级临时包（SquirrelTemp）',
      safetyLevel: 'safe',
      safetyLabel: '安全推荐',
      reason: '软件自动升级后遗留在 SquirrelTemp 目录的旧安装缓存，超过 24 小时未修改可安全移入回收站。',
      defaultChecked: true,
      minAgeMs: 24 * HOUR_MS,
      maxDepth: 4,
      roots: dedupeDirs(localAppData ? [path.join(localAppData, 'SquirrelTemp')] : [])
    },
    {
      id: 'dev_cache',
      category: '开发包管理缓存',
      title: 'npm / pip / Yarn 离线包缓存',
      safetyLevel: 'cautious',
      safetyLabel: '谨慎可选',
      reason:
        '开发工具下载的离线包缓存（不包含 .pnpm-store，避免影响硬链接），清理后下次装包会重新下载，默认不自动勾选。',
      defaultChecked: false,
      minAgeMs: 0,
      maxDepth: 6,
      roots: dedupeDirs(
        localAppData
          ? [
              path.join(localAppData, 'npm-cache', '_cacache'),
              path.join(localAppData, 'pip', 'cache'),
              path.join(localAppData, 'Yarn', 'Cache')
            ]
          : []
      )
    }
  ];
}

/**
 * 为验收测试或演练构建单目录只读扫描规则（同样受全盘绝对红线与重解析点保护）。
 */
function buildSandboxRule(sandboxDir, env = process.env) {
  if (!sandboxDir || typeof sandboxDir !== 'string') {
    throw new Error('测试目录路径无效');
  }
  const resolved = path.resolve(sandboxDir);
  if (!fs.existsSync(resolved)) {
    throw new Error(`测试目录不存在：${resolved}`);
  }
  if (isForbiddenPath(resolved, env)) {
    throw new Error('该目录位于受保护的个人或系统禁区，禁止作为清理测试目录');
  }
  return [
    {
      id: 'custom_sandbox',
      category: '测试验收目录',
      title: '指定测试沙盒目录',
      safetyLevel: 'safe',
      safetyLabel: '演练沙盒',
      reason: '用户显式指定的本地测试目录，用于在安全环境下演练跳入文件夹查找与回收站还原。',
      defaultChecked: true,
      minAgeMs: 0,
      maxDepth: 8,
      roots: [resolved]
    }
  ];
}

module.exports = {
  getDefaultScanRules,
  buildSandboxRule,
  discoverChromiumCacheRoots,
  discoverFirefoxCacheRoots
};
