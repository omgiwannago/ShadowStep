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
  for (let i = 0; i < 420; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 128;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 128;
    const r = (seed % 5) + 2;
    ctx.fillStyle = (seed & 1) ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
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

export function clayMaterial(color, roughness = 0.78, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    bumpMap: clayBumpTexture(),
    bumpScale: 0.015
  });
}

export function metalMaterial(color, roughness = 0.28, metalness = 0.82) {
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

export function darkSlateFloorMaterial(repX, repZ) {
  const map = makeCanvasTexture('slate', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 0, w, h);
    const shades = ['#222734', '#262b38', '#242936', '#202532'];
    const ts = w / 2;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = shades[(r * 2 + c) % 4];
        ctx.fillRect(c * ts + 3, r * ts + 3, ts - 6, ts - 6);
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c * ts + 4, r * ts + 4, ts - 8, ts - 8);
      }
    }
  }, repX, repZ);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.36, metalness: 0.14 });
}

export function concreteWallMaterial(repX = 2, repY = 1) {
  const map = makeCanvasTexture('concrete', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3d4450';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(24,28,36,0.85)';
    ctx.lineWidth = 2;
    for (let y = 64; y < 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, h); ctx.stroke();
    ctx.fillStyle = '#252a34';
    for (const y of [32, 96, 160, 224]) {
      for (const x of [28, 100, 156, 228]) {
        ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, repX, repY);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.56, metalness: 0.06 });
}

export function glassPartitionMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x78b8e0,
    roughness: 0.1,
    metalness: 0.12,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function metalGrateMaterial(repX = 2, repZ = 2) {
  const map = makeCanvasTexture('grate', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0f1217';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#66707d';
    ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8);
    ctx.fillRect(0, 0, 8, h); ctx.fillRect(w - 8, 0, 8, h);
    for (let x = 16; x < 120; x += 16) {
      ctx.fillStyle = '#66707d'; ctx.fillRect(x, 8, 6, h - 16);
      ctx.fillStyle = '#8f9cab'; ctx.fillRect(x, 8, 2, h - 16);
    }
    for (let y = 32; y < 112; y += 32) {
      ctx.fillStyle = '#66707d'; ctx.fillRect(8, y, w - 16, 5);
    }
  }, repX, repZ);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.36, metalness: 0.76 });
}

export function silentCarpetMaterial(accentHex) {
  const c = new THREE.Color(accentHex);
  const key = `carpet_${accentHex}`;
  const map = makeCanvasTexture(key, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${Math.round(c.r * 85)},${Math.round(c.g * 85)},${Math.round(c.b * 105)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
    ctx.strokeStyle = `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0.45)`;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
  }, 1, 1);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.94, metalness: 0.0 });
}

export function walnutWoodMaterial() {
  const map = makeCanvasTexture('walnut', 256, 256, (ctx, w, h) => {
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = ((y / 16) % 2 === 0) ? '#452b1c' : '#5c3d29';
      ctx.fillRect(0, y, w, 14);
      ctx.fillStyle = '#281911';
      ctx.fillRect(0, y + 14, w, 2);
    }
  }, 1, 1);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.48, metalness: 0.04 });
}

export function serverRackFrontMaterial(accentHex) {
  const c = new THREE.Color(accentHex);
  const led = `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
  const map = makeCanvasTexture(`server_${accentHex}`, 128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#191d25';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      const y = row * 30 + 10;
      ctx.fillStyle = '#282e38';
      ctx.fillRect(10, y, w - 20, 22);
      ctx.fillStyle = '#0d0f14';
      for (let s = 0; s < 4; s++) ctx.fillRect(16 + s * 16, y + 7, 11, 8);
      ctx.fillStyle = led;
      ctx.beginPath(); ctx.arc(w - 26, y + 11, 3.2, 0, Math.PI * 2); ctx.fill();
      if (row % 2 === 0) {
        ctx.fillStyle = '#ffc747';
        ctx.beginPath(); ctx.arc(w - 16, y + 11, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, 1, 1);
  return new THREE.MeshStandardMaterial({
    map,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.22,
    roughness: 0.38,
    metalness: 0.62
  });
}
