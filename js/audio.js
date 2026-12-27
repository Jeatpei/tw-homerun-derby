class BaseballAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setMuted(m) {
    this.muted = m;
  }

  tone(freq, dur, type = 'sine', vol = 0.16, endFreq = null, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.18, filterFreq = 1200, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
  }

  pitchThrow() {
    this.noise(0.11, 0.12, 1800);
    this.tone(240, 0.1, 'sine', 0.06, 460);
  }

  swingMiss() {
    this.noise(0.14, 0.14, 900);
    this.tone(290, 0.14, 'triangle', 0.09, 120);
  }

  catcherPop() {
    this.noise(0.08, 0.16, 420);
    this.tone(135, 0.07, 'sine', 0.14, 65);
  }

  batCrack(soundType = 'wood', isHR = false) {
    if (soundType === 'metal') {
      // Iconic aluminum ping!
      this.tone(1480, isHR ? 0.45 : 0.24, 'triangle', isHR ? 0.24 : 0.16, 1420);
      this.tone(2960, isHR ? 0.36 : 0.18, 'sine', isHR ? 0.14 : 0.09, 2840);
      this.noise(0.06, 0.26, 2200);
    } else {
      // Crisp maple wood crack!
      this.noise(0.08, 0.32, 1650);
      this.tone(540, 0.09, 'square', 0.16, 170);
      this.tone(1120, 0.07, 'triangle', 0.15, 420);
    }
    if (isHR) {
      // Stadium organ & cheering horn!
      const riff = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      riff.forEach((f, i) => this.tone(f, 0.22, 'sawtooth', 0.07, null, 0.16 + i * 0.085));
      this.noise(0.95, 0.11, 750, 0.22);
    }
  }

  firework() {
    this.noise(0.28, 0.15, 1100);
    this.tone(680, 0.16, 'sine', 0.08, 220);
  }

  unlock() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.16, null, i * 0.07));
  }
}

export const audio = new BaseballAudio();
