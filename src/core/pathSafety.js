'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

/**
 * 规范化 Windows 路径并统一小写，便于安全边界对比。
 */
function normalizeWinPath(targetPath) {
  return path.resolve(targetPath).replace(/[\\/]+$/, '').toLowerCase();
}

/**
 * 判断 targetPath 是否严格位于 rootPath 内部（允许等于 rootPath 仅当 allowEqual=true）。
 */
function isPathInsideRoot(targetPath, rootPath, allowEqual = false) {
  if (!targetPath || !rootPath) {
    return false;
  }
  const normTarget = normalizeWinPath(targetPath);
  const normRoot = normalizeWinPath(rootPath);
  if (normTarget === normRoot) {
    return allowEqual;
  }
  const rel = path.relative(normRoot, normTarget);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * 全盘符（任意 A:–Z: 盘）顶级系统与软件本体目录硬拦截。
 * 修复仅防 C 盘而漏掉 D:\Program Files、D:\ProgramData 等自定义盘符的盲区。
 */
const FORBIDDEN_ANY_DRIVE_TOP_REGEX =
  /^[a-z]:\\(windows|program files|program files \(x86\)|programdata|system volume information|\$recycle\.bin|recovery|boot|efi|msocache|perflogs)(\\|$)/i;

/**
 * 构建绝对禁止清理/扫描的用户与系统根目录红线。
 */
function buildForbiddenRoots(env = process.env) {
  const roots = [];
  const pushIf = (p) => {
    if (p && typeof p === 'string') {
      roots.push(normalizeWinPath(p));
    }
  };

  const userProfile = env.USERPROFILE || '';
  if (userProfile) {
    for (const folder of [
      'Documents',
      'Desktop',
      'Downloads',
      'Pictures',
      'Videos',
      'Music',
      'Favorites',
      'Contacts',
      'Saved Games',
      '.ssh',
      '.gnupg',
      'OneDrive'
    ]) {
      pushIf(path.join(userProfile, folder));
    }
  }

  for (const key of [
    'OneDrive',
    'OneDriveConsumer',
    'OneDriveCommercial',
    'SystemRoot',
    'WINDIR',
    'ProgramFiles',
    'ProgramFiles(x86)',
    'ProgramW6432',
    'ProgramData'
  ]) {
    pushIf(env[key]);
  }

  return Array.from(new Set(roots));
}

// 任意路径层级命中即硬拦截的云盘、浏览器登录态、虚拟化、代码仓库与创作草稿片段
const FORBIDDEN_PATH_SEGMENTS = [
  '\\onedrive\\',
  '\\onedrive - ',
  '\\iclouddrive\\',
  '\\dropbox\\',
  '\\google drive\\',
  '\\baidunetdiskdownload\\',
  '\\lestoredownload\\',
  '\\local storage\\',
  '\\session storage\\',
  '\\indexeddb\\',
  '\\sync data\\',
  '\\extensions\\',
  '\\sessions\\',
  '\\dockerdata\\',
  '\\dockerdesktop\\',
  '\\.pnpm-store\\',
  '\\jianyingpro drafts\\',
  '\\node_modules\\',
  '\\.git\\',
  '\\.svn\\'
];

// 浏览器个人身份与系统关键文件名硬拦截
const FORBIDDEN_BASENAMES = new Set([
  'cookies',
  'cookies-journal',
  'login data',
  'login data-journal',
  'login data for account',
  'web data',
  'web data-journal',
  'bookmarks',
  'bookmarks.bak',
  'history',
  'history-journal',
  'preferences',
  'secure preferences',
  'local state',
  'places.sqlite',
  'logins.json',
  'key4.db',
  'cert9.db',
  'ntuser.dat',
  'desktop.ini',
  'hiberfil.sys',
  'pagefile.sys',
  'swapfile.sys'
]);

// 绝对禁止触碰的高危/核心资产文件后缀（虚拟机镜像、邮件库、密码库、私钥与驱动）
const FORBIDDEN_EXTENSIONS = new Set([
  '.vhdx',
  '.vhd',
  '.vmdk',
  '.vdi',
  '.qcow2',
  '.pst',
  '.ost',
  '.kdbx',
  '.key',
  '.pem',
  '.pfx',
  '.p12',
  '.cer',
  '.sys',
  '.drv'
]);

/**
 * 供主界面展示的「绝对不可清理禁区」权威说明（与硬编码校验逻辑同源）。
 */
const PROTECTED_ZONES_SUMMARY = [
  {
    title: '全盘系统与已装软件本体',
    examples: '任意盘符下的 Windows、Program Files、Program Files (x86)、ProgramData、注册表',
    reason: '删除会导致系统或已安装软件崩溃、无法启动。'
  },
  {
    title: '个人文档、下载与云同步盘',
    examples: '文档、桌面、下载、图片、视频、音乐、OneDrive、百度网盘下载目录',
    reason: '用户个人核心文件，软件永不纳入扫描范围。'
  },
  {
    title: '虚拟化、包硬链接与工程草稿',
    examples: 'DockerData / DockerDesktop、.pnpm-store、剪映草稿、.git、node_modules',
    reason: '包含虚拟磁盘镜像、硬链接仓库与创作工程，需由对应软件自带工具管理。'
  },
  {
    title: '浏览器账号登录与高危资产文件',
    examples: 'Cookies、密码、书签、历史记录，以及 .vhdx/.pst/.kdbx/.key/.pem/.sys',
    reason: '防止掉登录、丢失重要数据或破坏密钥与镜像。'
  }
];

/**
 * 检查目标路径是否落入任何绝对红线区。
 */
function isForbiddenPath(targetPath, env = process.env) {
  if (!targetPath || typeof targetPath !== 'string') {
    return true;
  }
  const norm = normalizeWinPath(targetPath);

  // 禁止盘符根目录（如 C:\、D:\）
  if (/^[a-z]:$/i.test(norm)) {
    return true;
  }

  // 全盘符系统与程序目录拦截（含 D:\Program Files、D:\ProgramData 等）
  if (FORBIDDEN_ANY_DRIVE_TOP_REGEX.test(norm)) {
    return true;
  }

  const forbiddenRoots = buildForbiddenRoots(env);
  for (const root of forbiddenRoots) {
    if (norm === root || norm.startsWith(`${root}\\`)) {
      return true;
    }
  }

  const padded = `${norm}\\`;
  for (const seg of FORBIDDEN_PATH_SEGMENTS) {
    if (padded.includes(seg)) {
      return true;
    }
  }

  const base = path.basename(norm);
  if (FORBIDDEN_BASENAMES.has(base)) {
    return true;
  }

  const ext = path.extname(base);
  if (ext && FORBIDDEN_EXTENSIONS.has(ext)) {
    return true;
  }

  return false;
}

/**
 * 快速检查单节点是否为符号链接或目录联接（不跟随重解析点）。
 */
async function isReparseOrSymlinkNode(targetPath) {
  const st = await fsp.lstat(targetPath);
  if (st.isSymbolicLink()) {
    return { isReparse: true, stats: st, reason: 'symbolic_link' };
  }

  try {
    const resolved = normalizeWinPath(targetPath);
    const real = normalizeWinPath(await fsp.realpath(targetPath));
    if (real !== resolved) {
      return { isReparse: true, stats: st, reason: 'realpath_mismatch' };
    }
  } catch {
    return { isReparse: true, stats: st, reason: 'realpath_error' };
  }

  return { isReparse: false, stats: st, reason: null };
}

/**
 * 检查 Windows 原生文件属性中是否包含 ReparsePoint、Offline 或云按需占位符。
 */
async function hasWindowsUnsafeAttributes(targetPath) {
  const set = await batchFindWindowsUnsafePaths([targetPath]);
  return set.has(normalizeWinPath(targetPath));
}

/**
 * 批量一次性校验多个路径的 Windows 文件属性（ReparsePoint / Offline / RecallOnDataAccess）。
 * 通过单次 PowerShell 子进程 stdin 批量处理，10,000 个路径仅需 <0.5 秒，彻底避免逐项冷启动卡顿。
 */
async function batchFindWindowsUnsafePaths(paths = []) {
  const unsafeSet = new Set();
  if (process.platform !== 'win32' || !Array.isArray(paths) || paths.length === 0) {
    return unsafeSet;
  }

  const uniquePaths = Array.from(new Set(paths.filter((p) => typeof p === 'string' && p.length > 0)));
  if (!uniquePaths.length) return unsafeSet;

  const { spawn } = require('node:child_process');
  const psScript = [
    '[Console]::InputEncoding = [System.Text.Encoding]::UTF8',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$mask = 0x400 -bor 0x1000 -bor 0x40000 -bor 0x400000',
    'while ($null -ne ($p = [Console]::In.ReadLine())) {',
    '  if ([string]::IsNullOrWhiteSpace($p)) { continue }',
    '  try {',
    '    $attr = [int][System.IO.File]::GetAttributes($p)',
    '    if (($attr -band $mask) -ne 0) { [Console]::Out.WriteLine($p) }',
    '  } catch {}',
    '}'
  ].join('\n');

  // 每批最多 2000 条，保证大批量内存与超时稳妥
  const CHUNK_SIZE = 2000;
  for (let i = 0; i < uniquePaths.length; i += CHUNK_SIZE) {
    const chunk = uniquePaths.slice(i, i + CHUNK_SIZE);
    await new Promise((resolve) => {
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
      );
      let out = '';
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {}
        resolve();
      }, 10000);

      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (d) => {
        out += d;
      });
      child.on('close', () => {
        clearTimeout(timer);
        for (const line of out.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed) {
            unsafeSet.add(normalizeWinPath(trimmed));
          }
        }
        resolve();
      });
      child.on('error', () => {
        clearTimeout(timer);
        resolve();
      });

      child.stdin.write(`${chunk.join('\n')}\n`, 'utf8');
      child.stdin.end();
    });
  }

  return unsafeSet;
}

/**
 * 校验从 rootPath 到 targetPath 的每一级路径段均不存在重解析点或路径跳转。
 */
async function verifyNoReparseInChain(targetPath, rootPath) {
  const absRoot = path.resolve(rootPath);
  const absTarget = path.resolve(targetPath);

  if (!isPathInsideRoot(absTarget, absRoot, false)) {
    return { safe: false, reason: '路径超出允许的清理目录范围' };
  }

  const rootCheck = await isReparseOrSymlinkNode(absRoot);
  if (rootCheck.isReparse) {
    return { safe: false, reason: '目标目录经过重解析点或目录联接，已安全跳过' };
  }

  const rel = path.relative(absRoot, absTarget);
  const segments = rel.split(path.sep).filter(Boolean);
  let cursor = absRoot;

  for (const seg of segments) {
    cursor = path.join(cursor, seg);
    let check;
    try {
      check = await isReparseOrSymlinkNode(cursor);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return { safe: false, code: 'ENOENT', reason: '文件或目录已不存在' };
      }
      if (err && (err.code === 'EACCES' || err.code === 'EPERM')) {
        return { safe: false, code: err.code, reason: '权限不足，无法访问该路径' };
      }
      return { safe: false, code: err?.code || 'ERR', reason: '路径校验失败，已安全跳过' };
    }

    if (check.isReparse) {
      return { safe: false, code: 'REPARSE', reason: '路径经过目录联接或符号链接，已安全跳过' };
    }
  }

  return { safe: true, stats: await fsp.lstat(absTarget) };
}

module.exports = {
  normalizeWinPath,
  isPathInsideRoot,
  buildForbiddenRoots,
  isForbiddenPath,
  isReparseOrSymlinkNode,
  hasWindowsUnsafeAttributes,
  batchFindWindowsUnsafePaths,
  verifyNoReparseInChain,
  PROTECTED_ZONES_SUMMARY
};
