/**
 * 极轻柔 Web Audio 提示音合成器（默认关闭，不依赖外部音频文件）。
 */
export class SoundEffects {
  constructor() {
    this.enabled = false;
    this.ctx = null;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  _ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _playTone(freq, startOffset, duration, volume = 0.06, type = 'sine') {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(kind) {
    if (!this.enabled) return;
    try {
      if (kind === 'scanDone') {
        this._playTone(587.33, 0, 0.14, 0.05);
        this._playTone(783.99, 0.1, 0.18, 0.055);
      } else if (kind === 'success') {
        this._playTone(523.25, 0, 0.12, 0.05);
        this._playTone(659.25, 0.09, 0.12, 0.055);
        this._playTone(783.99, 0.18, 0.24, 0.06);
      } else if (kind === 'warn') {
        this._playTone(440, 0, 0.14, 0.045, 'triangle');
        this._playTone(392, 0.13, 0.18, 0.045, 'triangle');
      } else if (kind === 'cancel') {
        this._playTone(466.16, 0, 0.14, 0.04);
      } else {
        this._playTone(660, 0, 0.1, 0.04);
      }
    } catch {
      // 音频设备不可用时静默忽略，不影响主功能
    }
  }
}
