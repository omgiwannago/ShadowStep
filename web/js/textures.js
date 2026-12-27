import * as THREE from '../vendor/three.module.min.js';

const cache = new Map();

function makeCanvasTexture(key, w, h, draw, repeatX = 1, repeatY = 1) {
  const fullKey = `${key}_${repeatX}_${repeatY}`;
  if (cache.has(fullKey)) return cache.get(fullKey);

  let baseCanvas = cache.get(`canvas_${key}`);
  if (!baseCanvas) {
    baseCanvas = document.createElement('canvas');
    baseCanvas.width = w;
    baseCanvas.height = h;
    const ctx = baseCanvas.getContext('2d');
    draw(ctx, w, h);
    cache.set(`canvas_${key}`, baseCanvas);
  }
  const tex = new THREE.CanvasTexture(baseCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(fullKey, tex);
  return tex;
}

function clayBumpTexture() {
  if (cache.has('clay_bump')) return cache.get('clay_bump');
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  let seed = 42;
  for (let i = 0; i < 380; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 128;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 128;
    const r = (seed % 5) + 2;
    ctx.fillStyle = (seed & 1) ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cache.set('clay_bump', tex);
  return tex;
}

export function clayMaterial(color, roughness = 0.72, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    bumpMap: clayBumpTexture(),
    bumpScale: 0.012
  });
}

export function metalMaterial(color, roughness = 0.30, metalness = 0.75) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function glowingMaterial(color, opacity = 1.0) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1.0,
    opacity,
    depthWrite: opacity >= 0.99
  });
}

// Bright architectural stone-concrete floor tiles (matches diorama reference)
export function modernFloorMaterial(repX, repZ, tintHex = 0x9aa4ae) {
  const base = new THREE.Color(tintHex);
  const key = `floor_${tintHex}`;
  const map = makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    const r = Math.round(base.r * 255);
    const g = Math.round(base.g * 255);
    const b = Math.round(base.b * 255);
    // Grout lines
    ctx.fillStyle = `rgb(${Math.max(0, r - 38)},${Math.max(0, g - 38)},${Math.max(0, b - 36)})`;
    ctx.fillRect(0, 0, w, h);

    const ts = w / 2;
    const offsets = [0, 6, -5, 4];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const d = offsets[(row * 2 + col) % 4];
        ctx.fillStyle = `rgb(${Math.min(255, r + d)},${Math.min(255, g + d)},${Math.min(255, b + d)})`;
        ctx.fillRect(col * ts + 3, row * ts + 3, ts - 6, ts - 6);
        // Subtle architectural top-left sheen
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(col * ts + 4, row * ts + 4, ts - 8, ts - 8);
      }
    }
    // Fine concrete speckle
    let seed = 1337;
    for (let i = 0; i < 240; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const px = seed % 256;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const py = seed % 256;
      ctx.fillStyle = (seed & 1) ? 'rgba(255,255,255,0.06)' : 'rgba(20,30,40,0.06)';
      ctx.fillRect(px, py, 2, 2);
    }
  }, repX, repZ);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.48, metalness: 0.08 });
}

// Crisp modern mint-sage / cool alabaster architectural interior plaster walls
export function concreteWallMaterial(repX = 2, repY = 1, tintHex = 0xbecbc8) {
  const base = new THREE.Color(tintHex);
  const key = `wall_${tintHex}`;
  const map = makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    const r = Math.round(base.r * 255);
    const g = Math.round(base.g * 255);
    const b = Math.round(base.b * 255);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical plaster panel seams
    ctx.strokeStyle = 'rgba(55,70,78,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, h); ctx.stroke();

    // Clean modern dark baseboard along bottom edge
    ctx.fillStyle = '#53606b';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, h - 24, w, 2);

    // Subtle matte wall texture
    let seed = 9001;
    for (let i = 0; i < 160; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const px = seed % 256;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const py = seed % (h - 28);
      ctx.fillStyle = (seed & 1) ? 'rgba(255,255,255,0.05)' : 'rgba(30,45,55,0.04)';
      ctx.fillRect(px, py, 6, 6);
    }
  }, repX, repY);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.68, metalness: 0.04 });
}

export function glassPartitionMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xaad8f5,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function metalGrateMaterial(repX = 2, repZ = 2) {
  const map = makeCanvasTexture('grate_v2', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#181e26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7c8896';
    ctx.fillRect(0, 0, w, 10); ctx.fillRect(0, h - 10, w, 10);
    ctx.fillRect(0, 0, 10, h); ctx.fillRect(w - 10, 0, 10, h);
    for (let x = 20; x < 112; x += 18) {
      ctx.fillStyle = '#758290'; ctx.fillRect(x, 10, 7, h - 20);
      ctx.fillStyle = '#a5b2c2'; ctx.fillRect(x, 10, 2, h - 20);
    }
    for (let y = 24; y < 108; y += 22) {
      ctx.fillStyle = '#6c7987'; ctx.fillRect(10, y, w - 20, 6);
    }
  }, repX, repZ);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.36, metalness: 0.72 });
}

export function silentCarpetMaterial(accentHex) {
  const c = new THREE.Color(accentHex);
  const key = `carpet_v2_${accentHex}`;
  const map = makeCanvasTexture(key, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${Math.round(52 + c.r * 55)},${Math.round(62 + c.g * 55)},${Math.round(78 + c.b * 65)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
    for (let x = 0; x < w; x += 12) ctx.fillRect(x, 0, 1, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
  }, 1, 1);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0.0 });
}

export function walnutWoodMaterial() {
  const map = makeCanvasTexture('wood_v2', 256, 256, (ctx, w, h) => {
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = ((y / 16) % 2 === 0) ? '#7a5436' : '#8c6442';
      ctx.fillRect(0, y, w, 14);
      ctx.fillStyle = '#4e331f';
      ctx.fillRect(0, y + 14, w, 2);
    }
  }, 1, 1);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.04 });
}

export function serverRackFrontMaterial(accentHex) {
  const c = new THREE.Color(accentHex);
  const led = `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
  const map = makeCanvasTexture(`server_v2_${accentHex}`, 128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e242e';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      const y = row * 30 + 10;
      ctx.fillStyle = '#303947';
      ctx.fillRect(10, y, w - 20, 22);
      ctx.fillStyle = '#10141c';
      for (let s = 0; s < 4; s++) ctx.fillRect(16 + s * 16, y + 7, 11, 8);
      ctx.fillStyle = '#3ef5a0';
      ctx.beginPath(); ctx.arc(w - 30, y + 11, 3.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = led;
      ctx.beginPath(); ctx.arc(w - 19, y + 11, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  }, 1, 1);
  return new THREE.MeshStandardMaterial({
    map,
    emissive: new THREE.Color(0x28d688),
    emissiveIntensity: 0.28,
    roughness: 0.38,
    metalness: 0.58
  });
}

// Unmistakable Computer Terminal Screen (Code Display -> Green Hacked)
export function computerScreenMaterial(hacked = false) {
  const key = hacked ? 'term_screen_ok' : 'term_screen_hack';
  const map = makeCanvasTexture(key, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = hacked ? '#0b2d1f' : '#082233';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = hacked ? '#4cf5a6' : '#4de0ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = hacked ? '#4cf5a6' : '#63ecff';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(hacked ? '✓ DATA' : '> HACK', 22, 54);
    ctx.font = 'bold 22px monospace';
    ctx.fillText(hacked ? 'EXTRACTED' : 'TERMINAL_', 22, 88);

    // Fake code bars
    ctx.fillStyle = hacked ? 'rgba(76,245,166,0.55)' : 'rgba(99,236,255,0.55)';
    ctx.fillRect(22, 108, 120, 10);
    ctx.fillRect(22, 126, 175, 10);
  });
  return new THREE.MeshBasicMaterial({ map });
}

export function keyboardMaterial() {
  const map = makeCanvasTexture('keyboard_tex', 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#2b323d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#aeb9c7';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 9; c++) {
        ctx.fillRect(8 + c * 12.5, 8 + r * 12.5, 9, 8);
      }
    }
    ctx.fillStyle = '#4de0ff';
    ctx.fillRect(102, 46, 18, 9);
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.2 });
}

// High-voltage Fuse Box Warning Sign (Yellow triangle + lightning bolt)
export function fuseWarningSignMaterial(off = false) {
  const key = off ? 'fuse_sign_off' : 'fuse_sign_on';
  const map = makeCanvasTexture(key, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = off ? '#4a525c' : '#ffd22e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#181c22';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(64, 14);
    ctx.lineTo(114, 108);
    ctx.lineTo(14, 108);
    ctx.closePath();
    ctx.stroke();

    // Lightning bolt inside triangle
    ctx.fillStyle = '#181c22';
    ctx.beginPath();
    ctx.moveTo(69, 36);
    ctx.lineTo(48, 70);
    ctx.lineTo(63, 70);
    ctx.lineTo(57, 98);
    ctx.lineTo(82, 62);
    ctx.lineTo(66, 62);
    ctx.closePath();
    ctx.fill();
  });
  return new THREE.MeshStandardMaterial({
    map,
    emissive: off ? new THREE.Color(0x000000) : new THREE.Color(0xffb800),
    emissiveIntensity: off ? 0 : 0.25,
    roughness: 0.4
  });
}

// Elevator Header Sign ("EXIT LIFT · LOCKED" vs "▲ EXIT LIFT · OPEN")
export function liftHeaderMaterial(open = false) {
  const key = open ? 'lift_open' : 'lift_locked';
  const map = makeCanvasTexture(key, 256, 80, (ctx, w, h) => {
    ctx.fillStyle = '#141a24';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = open ? '#3cf5a0' : '#ff4d5a';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = open ? '#3cf5a0' : '#ff6b76';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(open ? '▲ LIFT OPEN' : 'LIFT LOCKED', w / 2, 50);
  });
  return new THREE.MeshBasicMaterial({ map });
}

// Crisp Floating World Sprite Tag (e.g. "💻 HACK", "⚡ FUSE", "VENT", "▲ EXIT LIFT")
export function makeFloatingLabel(text, bgColor = 'rgba(14,20,30,0.88)', textColor = '#ffffff', borderColor = '#4de0ff') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 76;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 76);

  // Rounded pill
  const r = 24;
  ctx.beginPath();
  ctx.moveTo(12 + r, 10);
  ctx.lineTo(244 - r, 10);
  ctx.quadraticCurveTo(244, 10, 244, 10 + r);
  ctx.lineTo(244, 66 - r);
  ctx.quadraticCurveTo(244, 66, 244 - r, 66);
  ctx.lineTo(12 + r, 66);
  ctx.quadraticCurveTo(12, 66, 12, 66 - r);
  ctx.lineTo(12, 10 + r);
  ctx.quadraticCurveTo(12, 10, 12 + r, 10);
  ctx.closePath();
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = '900 30px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 39);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.9, 0.56, 1);
  sp.renderOrder = 20;
  return sp;
}

export function cashBillStackMaterial() {
  const map = makeCanvasTexture('cash_stack', 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#48a85c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d753c';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // White currency band
    ctx.fillStyle = '#f2efe4';
    ctx.fillRect(50, 0, 28, h);
    ctx.fillStyle = '#2d753c';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('$', 64, 42);
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.05 });
}
