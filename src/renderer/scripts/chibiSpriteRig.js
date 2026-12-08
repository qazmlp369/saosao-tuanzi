/**
 * 原创帅气 Q 版少年（星澈 & 墨川）· 3/4 侧身真前后迈腿奔跑 + 60fps 灵动驱动引擎
 * - 彻底摒弃正面外八字劈叉旋转，采用 3/4 侧身手绘前后迈腿奔跑双帧（run1.png ↔ run2.png）流畅交替 + 60fps 跑步重心起伏
 * - 移动时自动根据行进方向丝滑水平转身（scaleX(1) 朝右 / scaleX(-1) 朝左），完全像正常人双脚奔跑
 * - 内置 5 帧预加载零闪烁切换（idle / run1 / run2 / scanning / cheer），兼容标准 / 轻动 / 静态（无障碍）三档
 */

let spriteUidSeed = 1;

function buildForegroundPropsSvg(uid) {
  return `
<svg class="chibi-fx-svg" viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <filter id="cfxGlow-${uid}" x="-35%" y="-35%" width="170%" height="170%">
      <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#2D5A88" flood-opacity="0.22"/>
    </filter>
    <linearGradient id="cfxGold-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF5D6"/>
      <stop offset="50%" stop-color="#F1CB89"/>
      <stop offset="100%" stop-color="#D4A15A"/>
    </linearGradient>
    <linearGradient id="cfxBlue-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#BCEBFF"/>
      <stop offset="100%" stop-color="#4A9AF5"/>
    </linearGradient>
    <linearGradient id="cfxStar-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF6BA"/>
      <stop offset="100%" stop-color="#FFC757"/>
    </linearGradient>
    <linearGradient id="cfxCyan-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#D2FBFF"/>
      <stop offset="100%" stop-color="#58BFFF"/>
    </linearGradient>
  </defs>

  <!-- ① 科技蓝/香槟金整理收纳箱（confirm 等待确认态） -->
  <g class="cfx-prop cfx-box" opacity="0" filter="url(#cfxGlow-${uid})">
    <g transform="translate(134, 198)">
      <rect x="-24" y="-20" width="18" height="15" rx="4" transform="rotate(-9 -15 -13)" fill="#FFFFFF" stroke="#53687E" stroke-width="1.3"/>
      <rect x="-6" y="-23" width="22" height="17" rx="4" transform="rotate(4 5 -15)" fill="#E6F4FF" stroke="#53687E" stroke-width="1.3"/>
      <rect x="10" y="-19" width="18" height="15" rx="4" transform="rotate(10 19 -12)" fill="#FFF2CE" stroke="#53687E" stroke-width="1.3"/>
      <rect x="-34" y="-9" width="68" height="32" rx="10" fill="url(#cfxBlue-${uid})" stroke="#385B80" stroke-width="1.4"/>
      <rect x="-34" y="-9" width="68" height="9" rx="4.5" fill="#DCEFFF" stroke="#385B80" stroke-width="1.2"/>
      <rect x="-10" y="6" width="20" height="4.5" rx="2.2" fill="#FFFFFF" opacity="0.88"/>
    </g>
  </g>

  <!-- ② 透明核对清单板（partial_fail 态） -->
  <g class="cfx-prop cfx-clipboard" opacity="0" filter="url(#cfxGlow-${uid})">
    <g transform="translate(62, 162) rotate(-10)">
      <rect x="-20" y="-26" width="40" height="52" rx="9" fill="#FFFFFF" opacity="0.96" stroke="#BDD6EC" stroke-width="1.6"/>
      <rect x="-9" y="-30" width="18" height="8" rx="4" fill="url(#cfxBlue-${uid})"/>
      <path d="M-10 -9 L-6 -5 L0 -12" fill="none" stroke="#36B58B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="4" y="-10" width="10" height="3.5" rx="1.8" fill="#D4E2F0"/>
      <path d="M-10 4 L-6 8 L0 1" fill="none" stroke="#36B58B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="4" y="3" width="10" height="3.5" rx="1.8" fill="#D4E2F0"/>
      <circle cx="-6" cy="16" r="3.4" fill="#F0806A"/>
      <rect x="4" y="14" width="10" height="3.5" rx="1.8" fill="#F5D3CA"/>
    </g>
  </g>

  <!-- ③ 环绕流光四芒星（cleaning / success 欢呼） -->
  <g class="cfx-prop cfx-sparkles" opacity="0">
    <path d="M36 52 L40 62 L50 66 L40 70 L36 80 L32 70 L22 66 L32 62 Z" fill="url(#cfxCyan-${uid})"/>
    <path d="M222 48 L225 57 L234 60 L225 63 L222 72 L219 63 L210 60 L219 57 Z" fill="url(#cfxStar-${uid})"/>
    <path d="M226 116 L228.5 122.5 L235 125 L228.5 127.5 L226 134 L223.5 127.5 L217 125 L223.5 122.5 Z" fill="url(#cfxCyan-${uid})"/>
    <circle cx="44" cy="106" r="4.5" fill="url(#cfxStar-${uid})" opacity="0.85"/>
  </g>

  <!-- ④ 情绪小符号（发现惊叹光点 / 用力拔文件小汗滴） -->
  <g class="cfx-fx cfx-exclaim" opacity="0">
    <rect x="196" y="34" width="7.5" height="22" rx="3.8" transform="rotate(14 200 45)" fill="url(#cfxStar-${uid})" stroke="#B88740" stroke-width="1.3"/>
    <circle cx="195" cy="65" r="4.2" fill="url(#cfxStar-${uid})" stroke="#B88740" stroke-width="1.3"/>
  </g>
  <g class="cfx-fx cfx-sweat" opacity="0">
    <path d="M198 62 C203 71, 208 77, 206 84 C204 90, 195 90, 193 84 C191 77, 195 71, 198 62 Z"
          fill="url(#cfxCyan-${uid})" stroke="#3D7EB5" stroke-width="1.4"/>
    <ellipse cx="197" cy="78" rx="1.8" ry="3" fill="#FFFFFF" opacity="0.85"/>
  </g>
</svg>
`;
}

const FRAME_KEYS = ['idle', 'run1', 'run_left', 'scanning', 'cheer'];

export class ChibiSpriteRig {
  constructor(mountEl, { characterId = 'mochi', character = null, motion = 'standard', pose = 'idle' } = {}) {
    this.mountEl = mountEl;
    this.uid = `sp${spriteUidSeed++}`;
    this.characterId = (characterId || character) === 'yuzu' ? 'yuzu' : 'mochi';
    this.motion = motion || 'standard';
    this.pose = pose || 'idle';

    this.rafId = null;
    this.t = 0;
    this.lastTime = 0;
    this.locomotionUntil = 0;
    this.facingDir = 1; // 1 = 朝右，-1 = 朝左
    this.activeFrameKey = 'idle';
    this.frameReady = { idle: true, run1: false, run_left: false, scanning: false, cheer: false };

    const imgsHtml = FRAME_KEYS.map(
      (k) =>
        `<img class="chibi-frame-img frame-${k}" data-frame="${k}" alt="原创帅气 Q 版少年" draggable="false" style="opacity:${k === 'idle' ? 1 : 0};" />`
    ).join('');

    this.mountEl.innerHTML = `
      <div class="chibi-sprite-stage">
        <div class="chibi-sprite-shadow"></div>
        <div class="chibi-sprite-body">
          ${imgsHtml}
        </div>
        ${buildForegroundPropsSvg(this.uid)}
      </div>
    `;

    this.stageEl = this.mountEl.querySelector('.chibi-sprite-stage');
    this.shadowEl = this.mountEl.querySelector('.chibi-sprite-shadow');
    this.bodyEl = this.mountEl.querySelector('.chibi-sprite-body');
    this.fxSvg = this.mountEl.querySelector('.chibi-fx-svg');

    this.frames = {};
    for (const k of FRAME_KEYS) {
      const img = this.mountEl.querySelector(`.frame-${k}`);
      this.frames[k] = img;
      img.addEventListener('load', () => {
        this.frameReady[k] = true;
      });
      img.addEventListener('error', () => {
        this.frameReady[k] = false;
      });
    }

    this.el = {
      props: {
        box: this.fxSvg.querySelector('.cfx-box'),
        clipboard: this.fxSvg.querySelector('.cfx-clipboard'),
        sparkles: this.fxSvg.querySelector('.cfx-sparkles')
      },
      fx: {
        exclaim: this.fxSvg.querySelector('.cfx-exclaim'),
        sweat: this.fxSvg.querySelector('.cfx-sweat')
      }
    };

    this.setCharacter(this.characterId);
    this.setPose(this.pose);
    this._renderPoseFrame(0);
    if (this.motion !== 'static') {
      this.start();
    }
  }

  setCharacter(characterId) {
    this.characterId = characterId === 'yuzu' ? 'yuzu' : 'mochi';
    const base = `./assets/themes/${this.characterId}`;
    for (const k of FRAME_KEYS) {
      this.frameReady[k] = k === 'idle';
      this.frames[k].src = `${base}/${k}.png`;
    }
    this._showFrame('idle');
  }

  setMotion(motion) {
    this.motion = motion || 'standard';
    if (this.motion === 'static') {
      this.stop();
      this._renderPoseFrame(0);
    } else {
      this.start();
    }
  }

  /**
   * 悬浮窗水平位移时触发：在 durationMs 内以 3/4 侧身朝向移动方向，
   * 切换 run1 ↔ run2 真前后迈腿奔跑循环！
   */
  triggerWalkBurst(durationMs = 640, dir = 1) {
    this.locomotionUntil = Math.max(this.locomotionUntil, performance.now() + durationMs);
    this.facingDir = dir < 0 ? -1 : 1;
  }

  setFacing(dir = 1) {
    this.facingDir = dir < 0 ? -1 : 1;
  }

  setPose(poseName) {
    this.pose = poseName || 'idle';
    if (this.pose === 'spotted' || this.pose === 'throwing') {
      this.t = 0;
    }
    this._syncPoseVisuals();
    if (this.motion === 'static') {
      this._renderPoseFrame(0);
    }
  }

  _showFrame(key) {
    const chosen = this.frameReady[key] ? key : 'idle';
    if (this.activeFrameKey === chosen) return;
    this.activeFrameKey = chosen;
    for (const k of FRAME_KEYS) {
      this.frames[k].style.opacity = k === chosen ? '1' : '0';
    }
  }

  _setProps(activeList) {
    const set = new Set(activeList);
    for (const [k, node] of Object.entries(this.el.props)) {
      if (node) node.setAttribute('opacity', set.has(k) ? '1' : '0');
    }
  }

  _setFx(activeList) {
    const set = new Set(activeList);
    for (const [k, node] of Object.entries(this.el.fx)) {
      if (node) node.setAttribute('opacity', set.has(k) ? '1' : '0');
    }
  }

  _syncPoseVisuals() {
    switch (this.pose) {
      case 'spotted':
        this._setProps([]);
        this._setFx(['exclaim']);
        break;
      case 'pulling':
        this._setProps([]);
        this._setFx(['sweat']);
        break;
      case 'cleaning':
      case 'success':
        this._setProps(['sparkles']);
        this._setFx([]);
        break;
      case 'confirm':
        this._setProps(['box']);
        this._setFx([]);
        break;
      case 'partial_fail':
        this._setProps(['clipboard']);
        this._setFx([]);
        break;
      default:
        this._setProps([]);
        this._setFx([]);
        break;
    }
  }

  _renderPoseFrame(t) {
    const amp = this.motion === 'static' ? 0 : this.motion === 'light' ? 0.45 : 1;
    const now = performance.now();
    const isMovingNow = now < this.locomotionUntil;

    let tx = 0;
    let ty = 0;
    let rot = 0;
    let sx = 1;
    let sy = 1;
    let frameKey = 'idle';

    const p = this.pose;
    const isStridePhase = Math.floor(t * 7.6) % 2 === 0;
    let appliedScaleX = this.facingDir;

    if (p === 'walking' || p === 'running' || p === 'carry' || isMovingNow) {
      // 经典 2D 动画双脚真奔跑循环（腾空大跨步 run1/run_left ↔ 落地收脚缓冲 idle）
      if (this.facingDir < 0 && this.frameReady.run_left) {
        // 朝左奔跑直接使用原生手绘朝左奔跑帧，无需镜像不穿帮！
        frameKey = this.motion === 'static' || isStridePhase ? 'run_left' : 'idle';
        appliedScaleX = frameKey === 'run_left' ? 1 : -1;
      } else {
        frameKey = this.motion === 'static' || isStridePhase ? 'run1' : 'idle';
        appliedScaleX = this.facingDir;
      }
      if (isStridePhase || this.motion === 'static') {
        ty = -9 * amp;
        rot = 4.2 * amp;
        sy = 1 + 0.035 * amp;
        sx = 1 - 0.025 * amp;
      } else {
        ty = 1.5 * amp;
        rot = 6.5 * amp;
        sy = 1 - 0.03 * amp;
        sx = 1 + 0.025 * amp;
      }
    } else if (p === 'scanning' || p === 'digging') {
      frameKey = 'scanning';
      const bob = Math.sin(t * 3.8) * amp;
      ty = -Math.abs(bob) * 3.2;
      rot = 2.2 + bob * 2;
    } else if (p === 'pulling') {
      frameKey = 'run1';
      const tug = Math.sin(t * 14.5) * amp;
      rot = -8 - tug * 3.5;
      tx = -4 - tug * 3;
      sx = 1.03 + tug * 0.02;
      sy = 0.96 - tug * 0.02;
    } else if (p === 'dive') {
      frameKey = 'run1';
      const arc = Math.sin(t * 7.8) * amp;
      rot = 16 + arc * 5;
      ty = -14 * Math.abs(arc);
    } else if (p === 'throwing' || p === 'broom_sweep') {
      frameKey = 'cheer';
      const sw = Math.sin(t * 8.6) * amp;
      rot = 5 + sw * 5;
      ty = -8 * Math.abs(sw);
    } else if (p === 'cleaning' || p === 'success' || p === 'resume') {
      frameKey = 'cheer';
      const beat = Math.sin(t * 6.8) * amp;
      const bounce = Math.abs(beat);
      rot = beat * 4.2;
      ty = -9 * bounce;
      sy = 1 + (bounce - 0.3) * 0.045;
      sx = 1 - (bounce - 0.3) * 0.03;
    } else if (p === 'spotted') {
      frameKey = 'scanning';
      const pop = Math.sin(Math.min(1, t * 4.4) * Math.PI) * amp;
      ty = -12 * pop;
      sy = 1 + pop * 0.06;
      sx = 1 - pop * 0.04;
    } else if (p === 'peek') {
      frameKey = 'idle';
      rot = Math.sin(t * 4.6) * 6 * amp;
      ty = Math.sin(t * 3.2) * 3 * amp;
    } else if (p === 'protect') {
      frameKey = 'idle';
      rot = Math.sin(t * 7.8) * 4.5 * amp;
    } else if (p === 'confirm') {
      frameKey = 'idle';
      const b = Math.sin(t * 3.0) * amp;
      ty = -3.2 * Math.abs(b);
      rot = Math.sin(t * 1.8) * 2 * amp;
    } else if (p === 'partial_fail') {
      frameKey = 'idle';
      rot = -2.5 + Math.sin(t * 2.2) * 1.8 * amp;
    } else {
      frameKey = 'idle';
      const b = Math.sin(t * 2.3) * amp;
      sy = 1 + b * 0.02;
      sx = 1 - b * 0.012;
      ty = -b * 2;
      rot = Math.sin(t * 1.3) * 1.4 * amp;
    }

    this._showFrame(frameKey);

    const shadowScale = Math.max(0.68, 1 + ty * 0.015);
    this.shadowEl.style.transform = `translateX(-50%) scale(${shadowScale.toFixed(3)}, 1)`;
    this.bodyEl.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scaleX(${appliedScaleX}) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }

  start() {
    if (this.rafId !== null || this.motion === 'static') return;
    this.lastTime = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.t += dt;
      this._renderPoseFrame(this.t);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy() {
    this.stop();
  }
}
