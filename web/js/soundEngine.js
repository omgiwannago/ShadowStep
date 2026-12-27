// Procedural Web Audio API SFX Synthesizer (zero external audio files, iOS Safari auto-unlock)

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuffer = this.makeNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  makeNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 0.6, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  vibrate(ms) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  }

  play(name, volume = 1.0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const v = Math.min(1, Math.max(0.05, volume));

    switch (name) {
      case 'bladeSlash':
        this.noiseBurst(now, 0.16, 2200, 700, 0.28 * v);
        this.tone(now, 1600, 520, 0.14, 'triangle', 0.18 * v);
        break;
      case 'takedownImpact':
        this.tone(now, 160, 42, 0.18, 'sine', 0.42 * v);
        this.noiseBurst(now, 0.08, 900, 300, 0.22 * v);
        this.vibrate(25);
        break;
      case 'shieldBlock':
        this.tone(now, 640, 620, 0.22, 'square', 0.18 * v);
        this.tone(now, 1020, 980, 0.18, 'triangle', 0.16 * v);
        this.vibrate(35);
        break;
      case 'footstepTile':
        this.tone(now, 230, 110, 0.045, 'triangle', 0.08 * v);
        break;
      case 'footstepGrate':
        this.tone(now, 920, 780, 0.09, 'square', 0.11 * v);
        this.noiseBurst(now, 0.06, 2400, 1400, 0.12 * v);
        break;
      case 'footstepCarpet':
        this.tone(now, 105, 65, 0.04, 'sine', 0.05 * v);
        break;
      case 'hideDuck':
        this.noiseBurst(now, 0.10, 800, 260, 0.10 * v);
        break;
      case 'suspicionPing':
        this.tone(now, 620, 880, 0.15, 'sine', 0.18 * v);
        break;
      case 'alertAlarm':
        this.tone(now, 780, 780, 0.14, 'sawtooth', 0.20 * v);
        this.tone(now + 0.16, 590, 590, 0.22, 'sawtooth', 0.20 * v);
        this.vibrate([40, 40, 60]);
        break;
      case 'hackTick':
        this.tone(now, 1120, 1180, 0.05, 'sine', 0.10 * v);
        break;
      case 'hackComplete':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(now + i * 0.075, f, f, 0.12, 'triangle', 0.20 * v));
        this.vibrate(20);
        break;
      case 'fuseCut':
        this.tone(now, 420, 70, 0.36, 'sawtooth', 0.24 * v);
        this.noiseBurst(now, 0.14, 3000, 800, 0.22 * v);
        this.vibrate(30);
        break;
      case 'ventWarp':
        this.noiseBurst(now, 0.24, 350, 1600, 0.22 * v);
        this.tone(now, 240, 620, 0.22, 'sine', 0.14 * v);
        break;
      case 'coinPickup':
        this.tone(now, 1175, 1175, 0.06, 'sine', 0.15 * v);
        this.tone(now + 0.05, 1568, 1568, 0.11, 'sine', 0.15 * v);
        break;
      case 'fireDash':
        this.noiseBurst(now, 0.28, 1200, 260, 0.32 * v);
        this.tone(now, 190, 65, 0.26, 'sawtooth', 0.22 * v);
        this.vibrate(35);
        break;
      case 'mistVeil':
        this.noiseBurst(now, 0.36, 1800, 500, 0.18 * v);
        this.tone(now, 520, 760, 0.32, 'sine', 0.16 * v);
        break;
      case 'frostKunai':
        this.tone(now, 1760, 2349, 0.18, 'triangle', 0.20 * v);
        this.tone(now + 0.04, 1200, 680, 0.22, 'sine', 0.16 * v);
        break;
      case 'arcBlink':
        this.noiseBurst(now, 0.18, 3600, 1200, 0.26 * v);
        this.tone(now, 1300, 380, 0.18, 'sawtooth', 0.20 * v);
        this.vibrate(30);
        break;
      case 'sonarPing':
        this.tone(now, 920, 900, 0.34, 'sine', 0.12 * v);
        break;
      case 'floorClear':
        [440, 554, 659, 880].forEach((f, i) => this.tone(now + i * 0.09, f, f, 0.18, 'triangle', 0.22 * v));
        break;
      case 'levelUp':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(now + i * 0.09, f, f, 0.20, 'triangle', 0.24 * v));
        break;
      case 'busted':
        this.tone(now, 260, 72, 0.45, 'sawtooth', 0.28 * v);
        break;
      case 'vaseBreak':
        this.noiseBurst(now, 0.16, 4600, 1400, 0.34 * v);
        this.tone(now, 2400, 980, 0.09, 'triangle', 0.22 * v);
        this.tone(now + 0.04, 3100, 1300, 0.11, 'sine', 0.18 * v);
        this.tone(now + 0.08, 1850, 760, 0.10, 'triangle', 0.16 * v);
        this.vibrate(35);
        break;
      case 'bodyFound':
        this.tone(now, 480, 760, 0.16, 'sawtooth', 0.24 * v);
        this.tone(now + 0.18, 760, 560, 0.22, 'sawtooth', 0.24 * v);
        this.vibrate([35, 30, 50]);
        break;
      case 'uiTap':
        this.tone(now, 740, 620, 0.04, 'sine', 0.10 * v);
        break;
    }
  }

  tone(start, f0, f1, dur, type, gainVal) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainVal, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  noiseBurst(start, dur, freq0, freq1, gainVal) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq0, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq1), start + dur);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }
}

export const soundEngine = new SoundEngine();
