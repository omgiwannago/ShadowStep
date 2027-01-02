import * as THREE from '../vendor/three.module.min.js';

// Nocturnal PBR Procedural Texture & Material Factory for All 5 Biomes
// (Urban Corporate, Whispering Bamboo Jungle, St. Jude's Academy, Industrial Core, Orbiter-X Mothership)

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

function fabricMicroBump() {
  if (cache.has('fabric_bump')) return cache.get('fabric_bump');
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
    ctx.fillStyle = (seed & 1) ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cache.set('fabric_bump', tex);
  return tex;
}

const matCache = new Map();

export function clayMaterial(color, roughness = 0.68, metalness = 0.08, emissiveHex = 0x000000, emissiveIntensity = 0) {
  const key = `clay_${color}_${emissiveHex}_${emissiveIntensity.toFixed(2)}`;
  if (matCache.has(key)) return matCache.get(key);
  const mat = new THREE.MeshLambertMaterial({
    color,
    emissive: emissiveHex,
    emissiveIntensity
  });
  matCache.set(key, mat);
  return mat;
}

export function metalMaterial(color, roughness = 0.28, metalness = 0.80) {
  const key = `metal_${color}_${roughness.toFixed(2)}`;
  if (matCache.has(key)) return matCache.get(key);
  const mat = new THREE.MeshPhongMaterial({
    color,
    specular: 0x94a8c4,
    shininess: Math.round((1 - Math.min(0.9, roughness)) * 55)
  });
  matCache.set(key, mat);
  return mat;
}

export function glowingMaterial(color, opacity = 1.0) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1.0,
    opacity,
    depthWrite: opacity >= 0.99
  });
}

export function iceCrystalMaterial(color = 0x7dd3fc) {
  const key = `ice_${color}`;
  if (matCache.has(key)) return matCache.get(key);
  const mat = new THREE.MeshLambertMaterial({
    color,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.48,
    transparent: true,
    opacity: 0.86
  });
  matCache.set(key, mat);
  return mat;
}

// Biome-Specific Nocturnal Floor Textures (Dark Slate, Mossy Ruins, Campus Terrazzo, Refinery Steel, Alien Bioluminescent Alloy)
export function biomeFloorMaterial(biome, repX, repZ, tintHex = 0x334155) {
  const key = `bfloor_${biome}_${tintHex}`;
  const map = makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    const r = Math.min(255, ((tintHex >> 16) & 255) + 18);
    const g = Math.min(255, ((tintHex >> 8) & 255) + 20);
    const b = Math.min(255, (tintHex & 255) + 24);

    if (biome === 'alien') {
      // Curved obsidian alloy deck with glowing violet & cyan bioluminescent floor veins!
      ctx.fillStyle = '#120d26';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(5, 5, w - 10, h - 10);
      // Hex / circuit bioluminescent veins
      ctx.strokeStyle = 'rgba(192,77,255,0.58)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 64); ctx.lineTo(64, 64); ctx.lineTo(96, 96); ctx.lineTo(160, 96); ctx.lineTo(192, 64); ctx.lineTo(256, 64);
      ctx.moveTo(64, 0); ctx.lineTo(64, 256);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56,242,255,0.48)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 192); ctx.lineTo(110, 192); ctx.lineTo(140, 160); ctx.lineTo(256, 160);
      ctx.stroke();
      ctx.fillStyle = '#4dff88';
      ctx.fillRect(61, 61, 6, 6);
      ctx.fillRect(189, 61, 6, 6);
      return;
    }

    if (biome === 'jungle') {
      // Organic moonlit mossy flagstone courtyard (NO harsh black debug grid!)
      ctx.fillStyle = '#24362a';
      ctx.fillRect(0, 0, w, h);
      const stones = [
        [4, 4, 118, 76, 8], [128, 4, 124, 76, -4],
        [4, 86, 76, 82, -6], [86, 86, 166, 82, 5],
        [4, 174, 140, 78, 4], [150, 174, 102, 78, -5]
      ];
      for (const [sx, sy, sw, sh, dv] of stones) {
        ctx.fillStyle = `rgb(${Math.max(24, r + dv - 10)},${Math.max(36, g + dv - 4)},${Math.max(28, b + dv - 8)})`;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = 'rgba(220,245,220,0.06)';
        ctx.fillRect(sx + 3, sy + 3, sw - 6, 8);
        ctx.fillStyle = 'rgba(14,28,18,0.14)';
        ctx.fillRect(sx, sy + sh - 5, sw, 5);
      }
      // Soft mossy stone joints & tiny clover flecks
      ctx.fillStyle = 'rgba(54,116,74,0.34)';
      ctx.fillRect(0, 80, w, 6);
      ctx.fillRect(0, 168, w, 6);
      ctx.fillRect(122, 0, 6, 84);
      ctx.fillRect(80, 84, 6, 88);
      ctx.fillRect(144, 170, 6, 86);
      ctx.fillStyle = 'rgba(82,158,98,0.28)';
      ctx.fillRect(118, 76, 14, 12);
      ctx.fillRect(76, 164, 14, 12);
      return;
    }

    if (biome === 'industrial') {
      // Riveted steel diamond-plate refinery floor
      ctx.fillStyle = `rgb(${Math.max(0, r - 10)},${Math.max(0, g - 10)},${Math.max(0, b - 8)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,155,70,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (let y = 16; y < h; y += 32) {
        for (let x = 16; x < w; x += 32) {
          ctx.fillRect(x, y, 8, 3);
          ctx.fillRect(x + 14, y + 14, 3, 8);
        }
      }
      return;
    }

    if (biome === 'academy') {
      // Nocturnal waxed terrazzo hallway tiles
      ctx.fillStyle = '#22283a';
      ctx.fillRect(0, 0, w, h);
      const ts = w / 2;
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 2; col++) {
          const alt = (row + col) % 2 === 0 ? 8 : -5;
          ctx.fillStyle = `rgb(${r + alt},${g + alt},${b + alt})`;
          ctx.fillRect(col * ts + 2, row * ts + 2, ts - 4, ts - 4);
        }
      }
      return;
    }

    // Default Biome 1: Nocturnal Corporate Polished Dark Slate Tiles
    ctx.fillStyle = `rgb(${Math.max(0, r - 16)},${Math.max(0, g - 16)},${Math.max(0, b - 14)})`;
    ctx.fillRect(0, 0, w, h);
    const ts = w / 2;
    const offsets = [0, 7, -5, 4];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const d = offsets[(row * 2 + col) % 4];
        ctx.fillStyle = `rgb(${Math.min(255, r + d)},${Math.min(255, g + d)},${Math.min(255, b + d)})`;
        ctx.fillRect(col * ts + 3, row * ts + 3, ts - 6, ts - 6);
        ctx.strokeStyle = 'rgba(130,200,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(col * ts + 4, row * ts + 4, ts - 8, ts - 8);
      }
    }
  }, repX, repZ);
  return new THREE.MeshLambertMaterial({ map });
}

export function jungleStreamMaterial(repX = 1, repZ = 6) {
  const map = makeCanvasTexture('jungle_brook_v22', 128, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#133b3b');
    grad.addColorStop(0.25, '#1d5d63');
    grad.addColorStop(0.5, '#24727a');
    grad.addColorStop(0.75, '#1d5d63');
    grad.addColorStop(1, '#133b3b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Moonlit current ripples & river pebbles
    ctx.fillStyle = 'rgba(138,245,232,0.22)';
    for (let y = 12; y < h; y += 32) {
      ctx.fillRect(24 + ((y * 7) % 36), y, 32, 3);
      ctx.fillRect(58 + ((y * 5) % 24), y + 14, 22, 2);
    }
    ctx.fillStyle = 'rgba(16,36,28,0.45)';
    ctx.fillRect(0, 0, 10, h);
    ctx.fillRect(w - 10, 0, 10, h);
  }, repX, repZ);
  return new THREE.MeshLambertMaterial({ map });
}

export function modernFloorMaterial(repX, repZ, tintHex = 0x2a3444, biome = 'corporate') {
  return biomeFloorMaterial(biome, repX, repZ, tintHex);
}

export function concreteWallMaterial(repX = 2, repY = 1, tintHex = 0x3a4658, biome = 'corporate') {
  const key = `bwall_${biome}_${tintHex}`;
  const map = makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    const r = Math.min(255, ((tintHex >> 16) & 255) + 22);
    const g = Math.min(255, ((tintHex >> 8) & 255) + 24);
    const b = Math.min(255, (tintHex & 255) + 28);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, w, h);

    if (biome === 'jungle') {
      // Woven Bamboo Palisade & Mossy Shrine Stone Plinth (ZERO white corporate blocks!)
      ctx.fillStyle = '#243a2b';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = (x / 24) % 2 === 0 ? '#32533c' : '#2b4934';
        ctx.fillRect(x + 1, 0, 20, h - 54);
        ctx.fillStyle = 'rgba(180,230,170,0.14)';
        ctx.fillRect(x + 4, 0, 5, h - 54);
        ctx.fillStyle = '#182b1e';
        ctx.fillRect(x + 1, 56, 20, 4);
        ctx.fillRect(x + 1, 128, 20, 4);
      }
      // Cedar shrine timber crossbar & mossy stone foundation base
      ctx.fillStyle = '#4e3522';
      ctx.fillRect(0, 14, w, 14);
      ctx.fillRect(0, h - 62, w, 12);
      ctx.fillStyle = '#3b4a42';
      ctx.fillRect(0, h - 50, w, 50);
      ctx.fillStyle = 'rgba(58,130,78,0.42)';
      ctx.fillRect(0, h - 50, w, 8);
    } else if (biome === 'alien') {
      // Obsidian curved hull ribs + glowing plasma accent trim
      ctx.fillStyle = '#120d26';
      ctx.fillRect(0, h - 30, w, 30);
      ctx.fillStyle = '#c04dff';
      ctx.fillRect(0, h - 32, w, 4);
      ctx.strokeStyle = 'rgba(56,242,255,0.30)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, h - 32); ctx.moveTo(192, 0); ctx.lineTo(192, h - 32); ctx.stroke();
    } else if (biome === 'industrial') {
      // Hazard yellow/black baseboard + steel panels
      ctx.fillStyle = '#1e1918';
      ctx.fillRect(0, h - 26, w, 26);
      ctx.fillStyle = '#f59e0b';
      for (let x = -20; x < w; x += 36) {
        ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 16, h - 24); ctx.lineTo(x + 28, h - 24); ctx.lineTo(x + 12, h); ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(15,20,30,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, h); ctx.stroke();
      ctx.fillStyle = '#1a2230';
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillStyle = 'rgba(120,210,255,0.22)';
      ctx.fillRect(0, h - 26, w, 2);
    }
  }, repX, repY);
  return new THREE.MeshLambertMaterial({ map });
}

export function glassPartitionMaterial(tintHex = 0x56b4f5) {
  return new THREE.MeshLambertMaterial({
    color: tintHex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function metalGrateMaterial(repX = 2, repZ = 2, biome = 'corporate') {
  const key = `grate_${biome}`;
  const map = makeCanvasTexture(key, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = biome === 'alien' ? '#130e26' : '#1b222c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = biome === 'alien' ? '#8b5cf6' : '#4b5a6e';
    ctx.lineWidth = 4;
    for (let i = 0; i <= w; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    ctx.strokeStyle = biome === 'alien' ? '#4dff88' : '#f59e0b';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  }, repX, repZ);
  return new THREE.MeshLambertMaterial({ map });
}

export function silentCarpetMaterial(repX = 2, repZ = 2, biome = 'corporate') {
  const key = `carpet_${biome}`;
  const map = makeCanvasTexture(key, 128, 128, (ctx, w, h) => {
    const bg = biome === 'alien' ? '#0e2d3b' : (biome === 'jungle' ? '#162b1d' : '#261828');
    const stripe = biome === 'alien' ? 'rgba(56,242,255,0.22)' : (biome === 'jungle' ? 'rgba(76,245,158,0.16)' : 'rgba(186,104,200,0.18)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = stripe;
    for (let y = 0; y < h; y += 10) ctx.fillRect(0, y, w, 3);
    ctx.strokeStyle = biome === 'alien' ? '#38f2ff' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }, repX, repZ);
  return new THREE.MeshLambertMaterial({ map });
}

export function walnutWoodMaterial() {
  const map = makeCanvasTexture('walnut_v8', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#3b261c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(22,12,8,0.34)';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 2);
  });
  return new THREE.MeshLambertMaterial({ map });
}

export function serverRackFrontMaterial(biome = 'corporate') {
  const key = `rack_${biome}`;
  const map = makeCanvasTexture(key, 128, 256, (ctx, w, h) => {
    ctx.fillStyle = biome === 'alien' ? '#110c24' : '#141923';
    ctx.fillRect(0, 0, w, h);
    for (let y = 12; y < h - 12; y += 22) {
      ctx.fillStyle = biome === 'alien' ? '#1f1640' : '#202836';
      ctx.fillRect(10, y, w - 20, 14);
      ctx.fillStyle = (y % 44 === 12) ? (biome === 'alien' ? '#4dff88' : '#38e8ff') : (biome === 'alien' ? '#c04dff' : '#ff4d5a');
      ctx.fillRect(16, y + 5, 10, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(32, y + 5, 6, 4);
    }
  });
  return new THREE.MeshLambertMaterial({ map, emissive: 0x0b1628, emissiveIntensity: 0.4 });
}

export function computerScreenMaterial(hacked = false) {
  const key = hacked ? 'screen_done_v8' : 'screen_live_v8';
  const map = makeCanvasTexture(key, 128, 96, (ctx, w, h) => {
    ctx.fillStyle = hacked ? '#072a1c' : '#081b2e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = hacked ? '#4cf5a6' : '#38e8ff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hacked ? 'BREACHED' : 'LOCKED', w / 2, 34);
    ctx.fillStyle = hacked ? 'rgba(76,245,166,0.55)' : 'rgba(56,232,255,0.55)';
    for (let y = 48; y < 82; y += 10) ctx.fillRect(16, y, w - 32 - ((y * 7) % 34), 4);
  });
  return new THREE.MeshBasicMaterial({ map });
}

function getLabelDpr() {
  if (typeof window === 'undefined') return 2;
  return Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 2)));
}

function makeHiDpiLabelTexture(logicalW, logicalH, draw) {
  const dpr = getLabelDpr();
  const c = document.createElement('canvas');
  c.width = Math.round(logicalW * dpr);
  c.height = Math.round(logicalH * dpr);
  const ctx = c.getContext('2d');
  if (typeof ctx.scale === 'function') ctx.scale(dpr, dpr);
  draw(ctx, logicalW, logicalH);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  return tex;
}

// Glowing in-world Passcode Sticky Note / Whiteboard Texture for Environmental Password Hunt!
export function makePasscodeNoteMaterial(code4) {
  const tex = makeHiDpiLabelTexture(320, 160, (ctx, w, h) => {
    ctx.fillStyle = '#091120';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd647';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '900 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SECURITY PIN', w / 2, 42);
    ctx.fillStyle = '#ffe566';
    ctx.font = '900 72px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(String(code4), w / 2, 112);
  });
  return new THREE.MeshBasicMaterial({ map: tex });
}

export function keyboardMaterial() {
  const map = makeCanvasTexture('kb_v8', 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#181e28';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3b4a5e';
    for (let y = 8; y < h - 8; y += 12) {
      for (let x = 8; x < w - 8; x += 12) ctx.fillRect(x, y, 8, 8);
    }
  });
  return new THREE.MeshLambertMaterial({ map });
}

export function fuseWarningSignMaterial(cut = false) {
  const key = cut ? 'fuse_off_v21' : 'fuse_on_v21';
  if (matCache.has(key)) return matCache.get(key);
  const tex = makeHiDpiLabelTexture(192, 192, (ctx, w, h) => {
    ctx.fillStyle = cut ? '#18202c' : '#1b2434';
    ctx.fillRect(0, 0, w, h);
    // Top & bottom hazard stripe bands
    const stripeCol = cut ? '#475569' : '#facc15';
    ctx.fillStyle = stripeCol;
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h - 24, w, 24);
    ctx.fillStyle = '#0f172a';
    for (let x = -24; x < w + 24; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 14, 0); ctx.lineTo(x + 4, 24); ctx.lineTo(x - 10, 24); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, h - 24); ctx.lineTo(x + 14, h - 24); ctx.lineTo(x + 4, h); ctx.lineTo(x - 10, h); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = cut ? '#475569' : '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 30, w - 16, h - 60);
    ctx.fillStyle = cut ? '#94a3b8' : '#fde047';
    ctx.font = cut ? '900 44px system-ui, sans-serif' : '900 66px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cut ? 'TRIPPED' : '⚡', w / 2, h / 2 + 2);
  });
  const mat = new THREE.MeshLambertMaterial({
    map: tex,
    emissive: cut ? 0x000000 : 0xf59e0b,
    emissiveIntensity: cut ? 0 : 0.35
  });
  matCache.set(key, mat);
  return mat;
}

export function liftHeaderMaterial(open = false) {
  const key = open ? 'lift_open_v24' : 'lift_lock_v24';
  if (matCache.has(key)) return matCache.get(key);
  const tex = makeHiDpiLabelTexture(384, 96, (ctx, w, h) => {
    ctx.fillStyle = open ? '#07271c' : '#260d14';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = open ? '#4cf5a6' : '#ff4d5e';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Clean minimalist status light strip (zero duplicate text under the merged DOM "EXIT LIFT · OPEN" pill!)
    const barCol = open ? '#4cf5a6' : '#ff5566';
    ctx.fillStyle = barCol;
    ctx.fillRect(28, h / 2 - 7, 108, 14);
    ctx.fillRect(w - 136, h / 2 - 7, 108, 14);
    ctx.font = '900 40px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(open ? '▲' : '🔒', w / 2, h / 2 + 2);
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  matCache.set(key, mat);
  return mat;
}

export function cashBillStackMaterial() {
  if (matCache.has('cash_bill_mat')) return matCache.get('cash_bill_mat');
  const map = makeCanvasTexture('cash_v8', 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dcfce7';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w / 2 - 12, 0, 24, h);
    ctx.fillStyle = '#052e16';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', w / 2, h / 2 + 2);
  });
  const mat = new THREE.MeshBasicMaterial({ map });
  matCache.set('cash_bill_mat', mat);
  return mat;
}

export function makeFloatingLabel(text, bg = 'rgba(6,12,24,0.96)', fg = '#ffffff', border = '#38e8ff') {
  const tex = makeHiDpiLabelTexture(360, 88, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const pad = 7;
    const rx = 20;
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, rx);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = border;
    ctx.stroke();

    // Auto-fit crisp bold typography so long labels never clip or blur!
    let fontSize = 31;
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
    if (typeof ctx.measureText === 'function') {
      const maxW = w - 34;
      while (fontSize > 18 && ctx.measureText(text).width > maxW) {
        fontSize -= 2;
        ctx.font = `900 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (typeof ctx.strokeText === 'function') {
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 8, 16, 0.90)';
      ctx.strokeText(text, w / 2, h / 2 + 1);
    }
    ctx.fillStyle = fg;
    ctx.fillText(text, w / 2, h / 2 + 1);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.48, 0.60, 1);
  sp.renderOrder = 20;
  return sp;
}
