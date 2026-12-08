/**
 * 主窗口萌宠动画播放器：
 * - 默认驱动 60fps 物理骨骼高颜值盲盒萌宠（奶糖垂耳兔 & 焦糖小柴犬），自动随机眨眼 + 耳朵/尾巴弹簧物理
 * - 完整兼容标准动效 / 轻动效 / 静态模式，并自动监听 Windows 无障碍关闭动画设置
 */

import { ChibiSpriteRig } from './chibiSpriteRig.js';

export const STATE_META = {
  idle: { label: '待机中', anim: 'idle' },
  scanning: { label: '正在扫描', anim: 'scanning' },
  confirm: { label: '等待确认', anim: 'confirm' },
  cleaning: { label: '正在清理', anim: 'cleaning' },
  success: { label: '清理完成', anim: 'success' },
  empty: { label: '干干净净', anim: 'empty' },
  partial_fail: { label: '部分跳过/失败', anim: 'partial_fail' },
  cancelled: { label: '已取消', anim: 'cancelled' }
};

export class MascotPlayer {
  constructor({ stageEl, actorEl, speechEl, chipEl, nameEl }) {
    this.stageEl = stageEl;
    this.actorEl = actorEl;
    this.speechEl = speechEl;
    this.chipEl = chipEl;
    this.nameEl = nameEl;

    this.themes = new Map();
    this.currentThemeId = 'mochi';
    this.currentState = 'idle';
    this.userMotionLevel = 'standard';
    this.systemReducedMotion = false;

    this.rig = new ChibiSpriteRig(this.actorEl, {
      characterId: this.currentThemeId,
      motion: 'standard'
    });

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.systemReducedMotion = mq.matches;
      const onChange = (e) => {
        this.systemReducedMotion = e.matches;
        this._applyEffectiveMotion();
      };
      if (mq.addEventListener) {
        mq.addEventListener('change', onChange);
      } else if (mq.addListener) {
        mq.addListener(onChange);
      }
    }
  }

  setThemes(themeList) {
    this.themes.clear();
    for (const theme of themeList || []) {
      this.themes.set(theme.id, theme);
    }
    this._renderCurrent();
  }

  setCharacter(themeId) {
    if (this.themes.has(themeId)) {
      this.currentThemeId = themeId;
    } else if (this.themes.size > 0) {
      this.currentThemeId = this.themes.keys().next().value;
    }
    this.rig.setCharacter(this.currentThemeId);
    this._renderCurrent();
  }

  setMotionLevel(level) {
    this.userMotionLevel = ['standard', 'light', 'static'].includes(level) ? level : 'standard';
    this._applyEffectiveMotion();
  }

  getEffectiveMotionLevel() {
    if (this.systemReducedMotion) {
      return 'static';
    }
    return this.userMotionLevel;
  }

  setState(state, customSpeech = null) {
    const validState = STATE_META[state] ? state : 'idle';
    this.currentState = validState;
    this._renderCurrent(customSpeech);
  }

  _applyEffectiveMotion() {
    const effective = this.getEffectiveMotionLevel();
    document.documentElement.setAttribute('data-motion', effective);
    this.rig.setMotion(effective);
  }

  _getCurrentStateConfig() {
    const theme = this.themes.get(this.currentThemeId);
    if (!theme || !theme.states) {
      return { theme: null, stateCfg: null };
    }
    const stateCfg = theme.states[this.currentState] || theme.states.idle || null;
    return { theme, stateCfg };
  }

  _renderCurrent(customSpeech = null) {
    const meta = STATE_META[this.currentState] || STATE_META.idle;
    const { theme, stateCfg } = this._getCurrentStateConfig();

    this.stageEl.setAttribute('data-state', this.currentState);
    this.rig.setCharacter(this.currentThemeId);
    this.rig.setPose(stateCfg?.motion || meta.anim);

    if (this.chipEl) {
      this.chipEl.textContent = meta.label;
      this.chipEl.setAttribute('data-state', this.currentState);
    }

    if (this.nameEl) {
      this.nameEl.textContent = theme?.name || '奶糖垂耳兔';
    }

    if (this.speechEl) {
      this.speechEl.textContent =
        customSpeech || stateCfg?.speech || `当前状态：${meta.label}`;
    }

    this._applyEffectiveMotion();
  }
}
