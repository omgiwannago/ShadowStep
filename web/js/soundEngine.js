// Bulletproof iOS Safari + Desktop Web Audio API Procedural SFX Synthesizer
// Unlocks reliably on first touchstart/pointerdown with audible, distinct footsteps, strikes & alarms

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.unlocked = false;

    const prime = () => this.unlock();
    if (typeof window !== 'undefined') {
      window.addEventListener('touchstart', prime, { capture: true, passive: true });
      window.addEventListener('pointerdown', prime, { capture: true, passive: true });
      window.addEventListener('click', prime, { capture: true, passive: true });
      window.addEventListener('keydown', prime, { capture: true, passive: true });
    }
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.95;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    // iOS Safari hardware audio unlock requires firing a tiny silent buffer synchronously on gesture
    if (!this.unlocked && this.ctx) {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
        this.unlocked = true;
      } catch {}
    }
  }

  makeNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(sr * 0.7), sr);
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
    if (!this.ctx || !this.master) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => this.triggerSound(name, volume)).catch(() => {});
      return;
    }
    this.triggerSound(name, volume);
  }

  triggerSound(name, volume) {
    const now = this.ctx.currentTime + 0.004;
    const v = Math.min(1.2, Math.max(0.08, volume));

    switch (name) {
      // Crisp anime-ninja steel slash + air slice
      case 'bladeSlash':
        this.noiseBurst(now, 0.18, 2800, 750, 0.55 * v, 1.4);
        this.tone(now, 2100, 620, 0.15, 'sawtooth', 0.28 * v);
        this.tone(now + 0.01, 3200, 1400, 0.12, 'triangle', 0.24 * v);
        break;

      // Meaty clay-thud takedown impact
      case 'takedownImpact':
        this.tone(now, 175, 42, 0.22, 'sine', 0.65 * v);
        this.tone(now, 95, 36, 0.24, 'triangle', 0.45 * v);
        this.noiseBurst(now, 0.10, 1100, 280, 0.42 * v);
        this.vibrate(30);
        break;

      case 'shieldBlock':
        this.tone(now, 720, 690, 0.24, 'square', 0.34 * v);
        this.tone(now, 1180, 1120, 0.20, 'triangle', 0.32 * v);
        this.noiseBurst(now, 0.08, 3200, 1800, 0.26 * v);
        this.vibrate(35);
        break;

      // DISTINCT FOOTSTEP AUDIO PER SURFACE (Audible on iPhone speakers!)
      case 'footstepTile':
        // Crisp office tile heel tap
        this.tone(now, 290, 115, 0.055, 'triangle', 0.24 * v);
        this.noiseBurst(now, 0.04, 1800, 900, 0.18 * v, 2.0);
        break;

      case 'footstepGrate':
        // Loud hollow metallic grate clang-rattle!
        this.tone(now, 520, 460, 0.11, 'square', 0.24 * v);
        this.tone(now, 1180, 980, 0.13, 'triangle', 0.28 * v);
        this.tone(now + 0.015, 2240, 1780, 0.09, 'sine', 0.22 * v);
        this.noiseBurst(now, 0.09, 3000, 1500, 0.30 * v, 2.2);
        break;

      case 'footstepCarpet':
        // Soft muffled wool carpet step
        this.tone(now, 118, 62, 0.055, 'sine', 0.20 * v);
        this.noiseBurst(now, 0.045, 480, 220, 0.10 * v, 0.8);
        break;

      case 'hideDuck':
        this.noiseBurst(now, 0.12, 950, 300, 0.24 * v);
        this.tone(now, 240, 140, 0.09, 'sine', 0.16 * v);
        break;

      // Distinct Suspicion Radar Beep
      case 'suspicionPing':
        this.tone(now, 740, 1040, 0.16, 'triangle', 0.36 * v);
        this.tone(now + 0.06, 1040, 1220, 0.12, 'sine', 0.26 * v);
        break;

      // Piercing Facility Security Alarm Klaxon when Spotted!
      case 'alertAlarm':
        this.tone(now, 880, 1180, 0.16, 'sawtooth', 0.44 * v);
        this.tone(now + 0.17, 1180, 740, 0.16, 'sawtooth', 0.44 * v);
        this.tone(now + 0.34, 880, 1180, 0.18, 'sawtooth', 0.42 * v);
        this.tone(now + 0.53, 1180, 680, 0.22, 'sawtooth', 0.38 * v);
        this.vibrate([45, 35, 65]);
        break;

      case 'bodyFound':
        this.tone(now, 540, 860, 0.16, 'sawtooth', 0.42 * v);
        this.tone(now + 0.18, 860, 620, 0.22, 'sawtooth', 0.42 * v);
        this.tone(now + 0.42, 620, 920, 0.20, 'sawtooth', 0.36 * v);
        this.vibrate([40, 30, 55]);
        break;

      // Crisp Glass / Water Cooler / Trophy Case Shatter!
      case 'glassBreak':
        this.noiseBurst(now, 0.22, 5200, 1600, 0.56 * v, 1.0);
        this.tone(now, 2900, 1200, 0.10, 'triangle', 0.34 * v);
        this.tone(now + 0.035, 3800, 1650, 0.12, 'sine', 0.30 * v);
        this.tone(now + 0.075, 2200, 950, 0.12, 'triangle', 0.28 * v);
        this.tone(now + 0.12, 3300, 1500, 0.09, 'sine', 0.22 * v);
        this.vibrate(40);
        break;

      case 'hackTick':
        this.tone(now, 1180, 1260, 0.055, 'sine', 0.24 * v);
        break;

      case 'hackComplete':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(now + i * 0.075, f, f, 0.15, 'triangle', 0.36 * v));
        this.vibrate(25);
        break;

      case 'fuseCut':
        this.tone(now, 460, 68, 0.40, 'sawtooth', 0.42 * v);
        this.noiseBurst(now, 0.16, 3400, 800, 0.40 * v);
        this.vibrate(35);
        break;

      case 'ventWarp':
        this.noiseBurst(now, 0.26, 380, 1800, 0.38 * v);
        this.tone(now, 260, 680, 0.22, 'sine', 0.26 * v);
        break;

      case 'coinPickup':
        this.tone(now, 1175, 1175, 0.065, 'sine', 0.30 * v);
        this.tone(now + 0.05, 1568, 1568, 0.12, 'sine', 0.30 * v);
        break;

      case 'fireDash':
        this.noiseBurst(now, 0.30, 1400, 260, 0.50 * v);
        this.tone(now, 210, 68, 0.28, 'sawtooth', 0.38 * v);
        this.vibrate(35);
        break;

      case 'mistVeil':
        this.noiseBurst(now, 0.38, 1900, 520, 0.32 * v);
        this.tone(now, 540, 820, 0.32, 'sine', 0.28 * v);
        break;

      case 'frostKunai':
        this.tone(now, 1760, 2480, 0.18, 'triangle', 0.34 * v);
        this.tone(now + 0.04, 1280, 700, 0.22, 'sine', 0.28 * v);
        break;

      case 'arcBlink':
        this.noiseBurst(now, 0.20, 3800, 1200, 0.44 * v);
        this.tone(now, 1380, 400, 0.20, 'sawtooth', 0.36 * v);
        this.vibrate(35);
        break;

      case 'sonarPing':
        this.tone(now, 960, 920, 0.36, 'sine', 0.24 * v);
        break;

      case 'floorClear':
        [440, 554, 659, 880].forEach((f, i) => this.tone(now + i * 0.09, f, f, 0.20, 'triangle', 0.38 * v));
        break;

      case 'levelUp':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(now + i * 0.09, f, f, 0.22, 'triangle', 0.40 * v));
        break;

      case 'busted':
        this.tone(now, 260, 70, 0.48, 'sawtooth', 0.44 * v);
        break;

      case 'gunshot':
        this.noiseBurst(now, 0.11, 2200, 320, 0.52 * v, 0.9);
        this.tone(now, 320, 72, 0.09, 'sawtooth', 0.42 * v);
        break;

      case 'laserShot':
        this.tone(now, 1900, 320, 0.16, 'sawtooth', 0.40 * v);
        this.noiseBurst(now, 0.08, 4200, 1200, 0.28 * v, 1.4);
        break;

      case 'playerHit':
        this.tone(now, 190, 52, 0.16, 'triangle', 0.54 * v);
        this.noiseBurst(now, 0.10, 900, 220, 0.42 * v, 1.0);
        this.vibrate(40);
        break;

      case 'lockerClose':
        this.noiseBurst(now, 0.08, 1800, 420, 0.34 * v, 1.5);
        this.tone(now + 0.04, 340, 130, 0.09, 'square', 0.28 * v);
        break;

      case 'lockerOpen':
        this.tone(now, 260, 480, 0.07, 'triangle', 0.24 * v);
        this.noiseBurst(now + 0.03, 0.10, 1600, 520, 0.26 * v, 1.2);
        break;

      case 'poof':
        this.noiseBurst(now, 0.16, 1500, 340, 0.36 * v, 0.9);
        this.tone(now, 320, 180, 0.11, 'sine', 0.20 * v);
        break;

      case 'bandageHeal':
        [440, 554, 659].forEach((f, i) => this.tone(now + i * 0.07, f, f * 1.04, 0.16, 'sine', 0.32 * v));
        break;

      case 'gearEquip':
        this.tone(now, 320, 640, 0.10, 'triangle', 0.34 * v);
        this.tone(now + 0.08, 640, 920, 0.12, 'sine', 0.32 * v);
        break;

      case 'alarmPulse':
        this.tone(now, 740, 980, 0.14, 'sawtooth', 0.22 * v);
        this.tone(now + 0.16, 980, 680, 0.14, 'sawtooth', 0.20 * v);
        break;

      case 'fireball':
        this.noiseBurst(now, 0.24, 1200, 240, 0.48 * v, 0.9);
        this.tone(now, 240, 95, 0.22, 'sawtooth', 0.36 * v);
        break;

      case 'magneticPull':
        this.tone(now, 220, 980, 0.26, 'sine', 0.36 * v);
        this.tone(now + 0.06, 480, 1240, 0.22, 'triangle', 0.30 * v);
        this.noiseBurst(now, 0.22, 1800, 520, 0.26 * v, 1.4);
        break;

      case 'lightningStrike':
        this.noiseBurst(now, 0.24, 4800, 600, 0.56 * v, 0.7);
        this.tone(now, 1520, 140, 0.22, 'sawtooth', 0.44 * v);
        this.vibrate(40);
        break;

      case 'iceSpike':
        this.tone(now, 1900, 2800, 0.14, 'triangle', 0.38 * v);
        this.noiseBurst(now, 0.18, 5200, 1600, 0.42 * v, 1.2);
        break;

      case 'sniperShot':
        this.noiseBurst(now, 0.16, 3600, 420, 0.58 * v, 0.8);
        this.tone(now, 420, 55, 0.22, 'sawtooth', 0.52 * v);
        this.vibrate(35);
        break;

      case 'bossEscape':
        this.noiseBurst(now, 0.30, 800, 2600, 0.42 * v, 1.0);
        this.tone(now, 320, 920, 0.24, 'triangle', 0.34 * v);
        break;

      case 'bombLaunch':
        this.tone(now, 180, 420, 0.14, 'triangle', 0.36 * v);
        this.noiseBurst(now, 0.16, 620, 1400, 0.24 * v, 1.2);
        break;

      case 'bombExplode':
        this.noiseBurst(now, 0.48, 950, 120, 0.68 * v, 0.7);
        this.tone(now, 140, 34, 0.42, 'sawtooth', 0.56 * v);
        this.vibrate([50, 30, 70]);
        break;

      case 'toxicHiss':
        this.noiseBurst(now, 0.55, 2800, 950, 0.34 * v, 1.6);
        this.tone(now, 310, 190, 0.28, 'sine', 0.18 * v);
        break;

      case 'c4Beep':
        this.tone(now, 1680, 1680, 0.08, 'square', 0.32 * v);
        break;

      case 'hostageFree':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(now + i * 0.065, f, f * 1.02, 0.16, 'sine', 0.36 * v));
        this.vibrate(30);
        break;

      case 'uiTap':
        this.tone(now, 760, 640, 0.045, 'sine', 0.20 * v);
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
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  noiseBurst(start, dur, freq0, freq1, gainVal, q = 1.2) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq0, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq1), start + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(start);
    src.stop(start + dur + 0.03);
  }
}

export const soundEngine = new SoundEngine();
