// Synthesized WebAudio Acoustic & Biome SFX Engine:
// - Distinct surface footsteps (carpet/foliage/gel muffled thuds vs. steel grate/alien alloy metallic clatter)
// - 4 Elemental signatures (Fire crackle/roar/ash hiss, Ice frost crack/hum/glass shatter,
//   Magnetic gravity hum/levitation/slam shockwave, Thunder high-voltage crackle/chain arc)
// - Contract 5 Sci-Fi (warp whoosh, alien telepathic ping, plasma buzz) + Mini-game wire/keypad/conduit SFX

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.noiseBuffer = null;
    this.activeVoices = 0;
    this.maxVoices = 7;
    this.lastPlayed = new Map();
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 1.2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.master);
      src.start(0);
    } catch {}
  }

  vibrate(pattern) {
    if (navigator.vibrate) try { navigator.vibrate(pattern); } catch {}
  }

  play(type, vol = 1.0) {
    if (!this.enabled) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const nowMs = performance.now();
    const prevMs = this.lastPlayed.get(type) || 0;
    if (nowMs - prevMs < 65) return;
    if (this.activeVoices >= this.maxVoices) return;
    this.lastPlayed.set(type, nowMs);
    const now = ctx.currentTime + 0.004;
    const v = Math.min(1.3, Math.max(0.05, vol));

    switch (type) {
      // --- ACOUSTIC FOOTSTEPS ---
      case 'stepCarpet':
      case 'stepGel':
        this.tone(now, 88, 44, 0.075, 'sine', 0.24 * v);
        this.noiseBurst(now, 0.055, 340, 140, 0.16 * v, 0.8);
        break;

      case 'stepConcrete':
      case 'stepStone':
        this.tone(now, 165, 68, 0.065, 'triangle', 0.34 * v);
        this.noiseBurst(now, 0.055, 1150, 380, 0.28 * v, 1.1);
        break;

      case 'stepMetal':
        this.noiseBurst(now, 0.095, 2900, 960, 0.56 * v, 1.8);
        this.tone(now, 660, 290, 0.11, 'square', 0.26 * v);
        this.tone(now + 0.012, 1180, 520, 0.09, 'triangle', 0.22 * v);
        break;

      case 'stepAlloy': // Contract 5 humming alien alloy walkway
        this.noiseBurst(now, 0.11, 2400, 680, 0.48 * v, 2.2);
        this.tone(now, 420, 860, 0.12, 'sine', 0.28 * v);
        this.tone(now + 0.02, 920, 460, 0.10, 'triangle', 0.22 * v);
        break;

      case 'stepLeaves': // Contract 2 rustling foliage noise ripple
        this.noiseBurst(now, 0.14, 3400, 1200, 0.38 * v, 1.0);
        break;

      // --- COMBAT & TAKEDOWNS ---
      case 'strike':
      case 'bladeSwipe':
        this.noiseBurst(now, 0.17, 3600, 640, 0.62 * v, 1.1);
        this.tone(now, 960, 260, 0.12, 'sawtooth', 0.28 * v);
        break;

      case 'takedownImpact':
        this.tone(now, 210, 44, 0.18, 'triangle', 0.72 * v);
        this.noiseBurst(now, 0.14, 2400, 420, 0.58 * v, 1.0);
        this.vibrate(32);
        break;

      case 'shieldBlock':
        this.tone(now, 940, 520, 0.16, 'square', 0.34 * v);
        this.tone(now + 0.03, 1340, 740, 0.14, 'triangle', 0.26 * v);
        break;

      // --- 4 ELEMENTAL SIGNATURES ---
      case 'fireLash': // Roaring rush + crackle
        this.noiseBurst(now, 0.36, 1500, 220, 0.56 * v, 0.8);
        this.tone(now, 220, 62, 0.30, 'sawtooth', 0.42 * v);
        this.vibrate(35);
        break;

      case 'ashHiss': // 2s body disposal ember crumble hiss
        this.noiseBurst(now, 0.42, 4200, 1100, 0.30 * v, 1.4);
        this.tone(now, 360, 140, 0.24, 'sine', 0.16 * v);
        break;

      case 'icePrison': // Crystal frost crack + freeze hum
        this.tone(now, 1680, 2640, 0.18, 'triangle', 0.38 * v);
        this.tone(now + 0.05, 520, 480, 0.32, 'sine', 0.28 * v);
        this.noiseBurst(now, 0.20, 5200, 1800, 0.40 * v, 1.6);
        break;

      case 'iceShatter': // Glassy shatter explosion!
        this.noiseBurst(now, 0.28, 6200, 1400, 0.62 * v, 1.2);
        [2400, 3200, 4100, 1950].forEach((f, i) =>
          this.tone(now + i * 0.025, f, f * 0.55, 0.12, 'triangle', 0.30 * v)
        );
        this.vibrate([25, 20, 45]);
        break;

      case 'magLift': // Deep gravity hum + rising levitation pulse
        this.tone(now, 95, 210, 0.34, 'sine', 0.40 * v);
        this.tone(now, 190, 420, 0.34, 'triangle', 0.24 * v);
        break;

      case 'magSlam': // Heavy impact thud + ringing shockwave!
        this.tone(now, 160, 32, 0.38, 'sawtooth', 0.68 * v);
        this.noiseBurst(now, 0.34, 980, 140, 0.62 * v, 0.7);
        this.tone(now + 0.04, 480, 190, 0.42, 'sine', 0.32 * v);
        this.vibrate([45, 25, 65]);
        break;

      case 'thunderChain': // High-voltage crackle + chain arc zap!
        this.noiseBurst(now, 0.28, 5400, 720, 0.60 * v, 0.8);
        this.tone(now, 1640, 190, 0.22, 'sawtooth', 0.44 * v);
        this.tone(now + 0.08, 1380, 260, 0.18, 'square', 0.34 * v);
        this.vibrate(40);
        break;

      // --- CONTRACT 5 SCI-FI & ALERTS ---
      case 'alienPing': // Telepathic alien alert ping
        this.tone(now, 880, 1420, 0.22, 'sine', 0.36 * v);
        this.tone(now + 0.06, 1320, 640, 0.28, 'triangle', 0.28 * v);
        break;

      case 'warpWhoosh': // Plasma teleportation pad
        this.noiseBurst(now, 0.30, 420, 2800, 0.42 * v, 1.4);
        this.tone(now, 240, 960, 0.26, 'sine', 0.34 * v);
        break;

      case 'suspicionPing':
        this.tone(now, 660, 960, 0.15, 'triangle', 0.40 * v);
        break;

      case 'alarm':
      case 'alertAlarm':
        this.tone(now, 680, 1080, 0.20, 'sawtooth', 0.44 * v);
        this.tone(now + 0.21, 1080, 660, 0.22, 'sawtooth', 0.44 * v);
        this.vibrate([55, 35, 65]);
        break;

      case 'alarmPulse':
        this.tone(now, 740, 980, 0.14, 'sawtooth', 0.22 * v);
        this.tone(now + 0.16, 980, 680, 0.14, 'sawtooth', 0.20 * v);
        break;

      case 'bodyFound':
        this.tone(now, 540, 860, 0.16, 'sawtooth', 0.42 * v);
        this.tone(now + 0.18, 860, 620, 0.22, 'sawtooth', 0.42 * v);
        this.vibrate([40, 30, 55]);
        break;

      case 'sonarPing':
        this.tone(now, 960, 900, 0.34, 'sine', 0.22 * v);
        break;

      case 'gunshot':
        this.noiseBurst(now, 0.11, 2200, 320, 0.50 * v, 0.9);
        this.tone(now, 310, 70, 0.09, 'sawtooth', 0.40 * v);
        break;

      case 'laserShot':
        this.tone(now, 1880, 320, 0.16, 'sawtooth', 0.38 * v);
        break;

      case 'hurt':
      case 'playerHit':
        this.tone(now, 185, 50, 0.16, 'triangle', 0.52 * v);
        this.noiseBurst(now, 0.10, 900, 220, 0.40 * v, 1.0);
        this.vibrate(40);
        break;

      case 'wireSnip':
        this.noiseBurst(now, 0.07, 4200, 1800, 0.44 * v, 1.8);
        this.tone(now, 1420, 980, 0.06, 'triangle', 0.28 * v);
        break;

      case 'keypadBeep':
        this.tone(now, 1180, 1180, 0.06, 'sine', 0.28 * v);
        break;

      case 'keypadError':
        this.tone(now, 240, 180, 0.22, 'sawtooth', 0.38 * v);
        this.vibrate(50);
        break;

      case 'hackComplete':
      case 'hostageFree':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(now + i * 0.07, f, f, 0.15, 'triangle', 0.36 * v));
        this.vibrate(25);
        break;

      case 'fuseBox':
      case 'fuseCut':
        this.tone(now, 460, 68, 0.40, 'sawtooth', 0.42 * v);
        this.noiseBurst(now, 0.16, 3400, 800, 0.40 * v);
        break;

      case 'ventWarp':
      case 'poof':
        this.noiseBurst(now, 0.20, 480, 1600, 0.36 * v);
        this.tone(now, 280, 620, 0.18, 'sine', 0.24 * v);
        break;

      case 'lockerClose':
        this.noiseBurst(now, 0.08, 1800, 420, 0.34 * v, 1.5);
        this.tone(now + 0.04, 340, 130, 0.09, 'square', 0.26 * v);
        break;

      case 'lockerOpen':
        this.tone(now, 260, 480, 0.07, 'triangle', 0.24 * v);
        break;

      case 'coin':
      case 'coinPickup':
        this.tone(now, 1175, 1175, 0.065, 'sine', 0.28 * v);
        this.tone(now + 0.05, 1568, 1568, 0.12, 'sine', 0.28 * v);
        break;

      case 'bombLaunch':
        this.tone(now, 180, 420, 0.14, 'triangle', 0.34 * v);
        break;

      case 'bombExplode':
        this.noiseBurst(now, 0.48, 950, 120, 0.65 * v, 0.7);
        this.tone(now, 140, 34, 0.40, 'sawtooth', 0.54 * v);
        this.vibrate([45, 25, 65]);
        break;

      case 'floorClear':
        [440, 554, 659, 880].forEach((f, i) => this.tone(now + i * 0.09, f, f, 0.20, 'triangle', 0.38 * v));
        break;

      case 'elevatorDoor':
        this.noiseBurst(now, 0.26, 900, 320, 0.28 * v, 1.2);
        this.tone(now, 660, 880, 0.16, 'sine', 0.32 * v);
        this.tone(now + 0.12, 880, 880, 0.22, 'sine', 0.26 * v);
        break;

      case 'elevatorAscend':
        this.tone(now, 110, 260, 0.65, 'sine', 0.34 * v);
        this.tone(now, 220, 520, 0.65, 'triangle', 0.18 * v);
        break;

      case 'bossReveal':
        this.tone(now, 74, 48, 0.85, 'sawtooth', 0.48 * v);
        this.tone(now + 0.08, 110, 92, 0.75, 'triangle', 0.36 * v);
        this.noiseBurst(now, 0.45, 520, 120, 0.34 * v, 0.8);
        this.vibrate([40, 30, 80]);
        break;

      case 'ventWhoosh':
        this.noiseBurst(now, 0.24, 1400, 380, 0.36 * v, 1.4);
        this.tone(now, 420, 180, 0.18, 'triangle', 0.22 * v);
        break;

      case 'chargeEmpty':
        this.tone(now, 280, 190, 0.08, 'square', 0.22 * v);
        break;

      case 'levelUp':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(now + i * 0.08, f, f, 0.22, 'triangle', 0.40 * v));
        break;

      case 'busted':
        this.tone(now, 260, 70, 0.48, 'sawtooth', 0.44 * v);
        break;

      case 'bandageHeal':
      case 'gearEquip':
        [440, 554, 659].forEach((f, i) => this.tone(now + i * 0.07, f, f * 1.04, 0.14, 'sine', 0.32 * v));
        break;

      case 'uiTap':
        this.tone(now, 760, 640, 0.045, 'sine', 0.20 * v);
        break;
    }
  }

  tone(start, f0, f1, dur, type, gainVal) {
    if (this.activeVoices >= this.maxVoices) return;
    this.activeVoices += 1;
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
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try { osc.disconnect(); g.disconnect(); } catch {}
    };
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  noiseBurst(start, dur, freq0, freq1, gainVal, q = 1.2) {
    if (!this.noiseBuffer || this.activeVoices >= this.maxVoices) return;
    this.activeVoices += 1;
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
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try { src.disconnect(); filter.disconnect(); g.disconnect(); } catch {}
    };
    src.start(start);
    src.stop(start + dur + 0.03);
  }
}

export const soundEngine = new SoundEngine();
