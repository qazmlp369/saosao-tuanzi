'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');

function resolveDefaultWatcherScript() {
  const candidates = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'scripts', 'explorer-watcher.ps1'));
  }
  candidates.push(path.resolve(__dirname, '..', '..', 'scripts', 'explorer-watcher.ps1'));
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

/**
 * 纯函数：根据系统资源管理器窗口的逻辑像素矩形，计算透明悬浮桌宠窗口贴合在右侧红框与列表走廊的精准边界。
 * 保持悬浮窗完全落在资源管理器内容区右下方（工具栏之下、状态栏之上），并钳制在显示器可用工作区内。
 */
function computeOverlayBounds(explorerRect, workArea = null) {
  if (!explorerRect || explorerRect.width <= 0 || explorerRect.height <= 0) {
    return null;
  }

  // 资源管理器顶部工具栏/地址栏约 132px，底部状态栏约 28px
  const topInset = 132;
  const bottomInset = 28;
  const rightInset = 10;

  const availHeight = Math.max(220, explorerRect.height - topInset - bottomInset);
  const overlayW = Math.round(Math.max(340, Math.min(560, explorerRect.width * 0.62)));
  const overlayH = Math.round(Math.max(240, Math.min(340, availHeight)));

  let x = Math.round(explorerRect.x + explorerRect.width - overlayW - rightInset);
  let y = Math.round(explorerRect.y + explorerRect.height - overlayH - bottomInset);

  if (workArea && workArea.width > 0 && workArea.height > 0) {
    const minX = workArea.x;
    const maxX = workArea.x + workArea.width - overlayW;
    const minY = workArea.y;
    const maxY = workArea.y + workArea.height - overlayH;
    x = Math.max(minX, Math.min(maxX, x));
    y = Math.max(minY, Math.min(maxY, y));
  }

  return { x, y, width: overlayW, height: overlayH };
}

/**
 * Windows 文件资源管理器追踪控制器：
 * - 单进程常驻运行 scripts/explorer-watcher.ps1
 * - 唤起专属资源管理器并实时发射 attached / bounds / navigated / closed / error 事件
 * - 支持在同一个资源管理器窗口中平滑切换目录（节流防闪烁）
 */
class ExplorerTracker extends EventEmitter {
  constructor(options = {}) {
    super();
    this.scriptPath = options.scriptPath || resolveDefaultWatcherScript();
    this.child = null;
    this.hwnd = null;
    this.buffer = '';
    this.lastNavAt = 0;
    this.lastNavPath = '';
    this.pendingNavTimer = null;
  }

  isRunning() {
    return Boolean(this.child && !this.child.killed);
  }

  start({ appPid = process.pid, initialTarget = 'shell:MyComputerFolder', pollMs = 65, noLaunch = false } = {}) {
    this.stop();

    const args = [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      this.scriptPath,
      '-AppPid',
      String(appPid),
      '-InitialTarget',
      initialTarget,
      '-PollMs',
      String(pollMs)
    ];
    if (noLaunch) {
      args.push('-NoLaunch');
    }

    const child = spawn('powershell.exe', args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });

    this.child = child;
    this.hwnd = null;
    this.buffer = '';

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      this.buffer += chunk;
      let idx = this.buffer.indexOf('\n');
      while (idx !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (line) {
          this._handleLine(line);
        }
        idx = this.buffer.indexOf('\n');
      }
    });

    child.on('exit', () => {
      if (this.child === child) {
        this.child = null;
        this.hwnd = null;
        this.emit('closed');
      }
    });

    child.on('error', (err) => {
      this.emit('error', err);
    });
  }

  _handleLine(line) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    if (msg.type === 'attached') {
      this.hwnd = msg.hwnd;
      this.emit('attached', msg);
    } else if (msg.type === 'bounds') {
      this.emit('bounds', msg);
    } else if (msg.type === 'navigated') {
      this.emit('navigated', msg);
    } else if (msg.type === 'closed') {
      this.emit('closed');
    } else if (msg.type === 'error') {
      this.emit('error', new Error(msg.message || '资源管理器追踪错误'));
    }
  }

  /**
   * 节流平滑导航至指定目录（避免高频切换让资源管理器闪烁）。
   */
  navigateTo(dirPath, { minIntervalMs = 2200, force = false } = {}) {
    if (!this.isRunning() || !dirPath) return;
    const normalized = path.resolve(dirPath);
    if (!force && normalized.toLowerCase() === this.lastNavPath.toLowerCase()) {
      return;
    }

    const now = Date.now();
    const wait = force ? 0 : Math.max(0, minIntervalMs - (now - this.lastNavAt));

    if (this.pendingNavTimer) {
      clearTimeout(this.pendingNavTimer);
      this.pendingNavTimer = null;
    }

    const doSend = () => {
      if (!this.isRunning()) return;
      this.lastNavAt = Date.now();
      this.lastNavPath = normalized;
      try {
        this.child.stdin.write(`NAV ${normalized}\n`);
      } catch {
        // 忽略已关闭管道
      }
    };

    if (wait === 0) {
      doSend();
    } else {
      this.pendingNavTimer = setTimeout(doSend, wait);
    }
  }

  focusExplorer() {
    if (!this.isRunning()) return;
    try {
      this.child.stdin.write('FOCUS\n');
    } catch {
      // 忽略
    }
  }

  stop() {
    if (this.pendingNavTimer) {
      clearTimeout(this.pendingNavTimer);
      this.pendingNavTimer = null;
    }
    if (this.child) {
      const proc = this.child;
      this.child = null;
      this.hwnd = null;
      try {
        proc.stdin.write('STOP\n');
        proc.stdin.end();
      } catch {
        // 忽略
      }
      setTimeout(() => {
        if (!proc.killed) {
          try {
            proc.kill();
          } catch {
            // 忽略
          }
        }
      }, 350);
    }
  }
}

module.exports = {
  ExplorerTracker,
  computeOverlayBounds
};
