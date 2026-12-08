'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const LOW_SPACE_PERCENT_THRESHOLD = 15;
const LOW_SPACE_BYTES_THRESHOLD = 15 * 1024 * 1024 * 1024; // 15 GB

// 后台异步填充真实卷标与盘符类型缓存，避免首次打开首屏被 PowerShell 冷启动拖慢 1 秒
let cachedMetaByLetter = null;
let metaRefreshInFlight = null;

function formatDriveRecord({ letter, label, format, totalBytes, freeBytes }) {
  const safeTotal = Math.max(0, Number(totalBytes) || 0);
  const safeFree = Math.max(0, Math.min(safeTotal, Number(freeBytes) || 0));
  const usedBytes = Math.max(0, safeTotal - safeFree);
  const usedPercent = safeTotal > 0 ? Number(((usedBytes / safeTotal) * 100).toFixed(1)) : 0;
  const freePercent = safeTotal > 0 ? (safeFree / safeTotal) * 100 : 100;
  const isLowSpace =
    safeTotal > 0 &&
    (freePercent < LOW_SPACE_PERCENT_THRESHOLD || safeFree < LOW_SPACE_BYTES_THRESHOLD);

  return {
    letter: letter || '',
    label: label || (letter === 'C:' ? '系统盘' : '本地磁盘'),
    format: format || 'NTFS',
    totalBytes: safeTotal,
    freeBytes: safeFree,
    usedBytes,
    usedPercent,
    isLowSpace
  };
}

function triggerBackgroundMetaWarmup() {
  if (metaRefreshInFlight || process.platform !== 'win32') return;
  const psScript = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$drives = @([System.IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq "Fixed" -and $_.IsReady } | ForEach-Object {',
    '  [PSCustomObject]@{ letter = $_.Name.TrimEnd("\\"); label = $_.VolumeLabel; format = $_.DriveFormat }',
    '})',
    'if ($drives.Count -eq 0) { "[]" } else { ConvertTo-Json -InputObject $drives -Compress }'
  ].join('\n');

  metaRefreshInFlight = execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', psScript],
    { encoding: 'utf8', windowsHide: true, timeout: 8000 }
  )
    .then(({ stdout }) => {
      const trimmed = (stdout || '').trim();
      if (!trimmed) return;
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const map = new Map();
      for (const d of list) {
        if (d && d.letter) {
          map.set(String(d.letter).toUpperCase(), {
            label: d.label || '',
            format: d.format || ''
          });
        }
      }
      cachedMetaByLetter = map;
    })
    .catch(() => {
      // 忽略后台元数据预热失败，不影响核心毫秒级 statfs 读盘
    })
    .finally(() => {
      metaRefreshInFlight = null;
    });
}

/**
 * 读取 Windows 本机所有固定本地磁盘的容量与剩余空间。
 * 优先使用 Node.js 原生 fsp.statfs（<5ms 零进程开销），告别启动时 PowerShell 1 秒冷启动阻塞。
 */
async function getFixedDrives() {
  if (process.platform === 'win32' && typeof fsp.statfs === 'function') {
    const candidates = cachedMetaByLetter
      ? Array.from(cachedMetaByLetter.keys())
      : Array.from({ length: 24 }, (_, idx) => `${String.fromCharCode(67 + idx)}:`); // C: - Z:

    const probes = await Promise.all(
      candidates.map(async (letter) => {
        try {
          const st = await fsp.statfs(`${letter}\\`);
          const bsize = Number(st.bsize) || 0;
          const totalBytes = bsize * (Number(st.blocks) || 0);
          const freeBytes = bsize * (Number(st.bavail) || 0);
          if (totalBytes <= 0) return null;
          const meta = cachedMetaByLetter?.get(letter) || null;
          return formatDriveRecord({
            letter,
            label: meta?.label || (letter === 'C:' ? '系统盘' : '本地磁盘'),
            format: meta?.format || 'NTFS',
            totalBytes,
            freeBytes
          });
        } catch {
          return null;
        }
      })
    );

    const fastList = probes.filter(Boolean);
    if (fastList.length > 0) {
      if (!cachedMetaByLetter) {
        triggerBackgroundMetaWarmup();
      }
      return fastList;
    }
  }

  // 兜底：PowerShell DriveInfo
  const psScript = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$drives = @([System.IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq "Fixed" -and $_.IsReady } | ForEach-Object {',
    '  [PSCustomObject]@{',
    '    letter = $_.Name.TrimEnd("\\")',
    '    label = $_.VolumeLabel',
    '    format = $_.DriveFormat',
    '    totalBytes = [int64]$_.TotalSize',
    '    freeBytes = [int64]$_.AvailableFreeSpace',
    '  }',
    '})',
    'if ($drives.Count -eq 0) { "[]" } else { ConvertTo-Json -InputObject $drives -Compress }'
  ].join('\n');

  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', psScript],
    { encoding: 'utf8', windowsHide: true, timeout: 10000 }
  );

  const trimmed = (stdout || '').trim();
  if (!trimmed) return [];
  const parsed = JSON.parse(trimmed);
  const rawList = Array.isArray(parsed) ? parsed : [parsed];
  return rawList.map((d) => formatDriveRecord(d));
}

module.exports = {
  getFixedDrives,
  LOW_SPACE_PERCENT_THRESHOLD,
  LOW_SPACE_BYTES_THRESHOLD
};
