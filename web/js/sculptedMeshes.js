import * as THREE from '../vendor/three.module.min.js';

// Anti-Primitive Custom Sculpted 3D Geometry Engine:
// Uses high-segment LatheGeometry, beveled ExtrudeGeometry, and TubeGeometry
// for anatomical silhouettes, layered armor plates, faceted ice crystals, sculpted weapons,
// curved flowing scarves, beveled architectural props, and additive emissive bloom halo sprites.

const geoCache = new Map();
const haloTexCache = new Map();

function cached(key, fn) {
  if (!geoCache.has(key)) geoCache.set(key, fn());
  return geoCache.get(key);
}

// Revolved organic torso with tapered waist, sculpted chest, and sloped shoulders
export function makeSculptedTorsoGeo(scaleW = 1.0, scaleH = 1.0) {
  const key = `torso_${scaleW}_${scaleH}`;
  return cached(key, () => {
    const pts = [
      new THREE.Vector2(0.01, 0.00),
      new THREE.Vector2(0.16 * scaleW, 0.03 * scaleH),
      new THREE.Vector2(0.19 * scaleW, 0.14 * scaleH), // hips
      new THREE.Vector2(0.165 * scaleW, 0.28 * scaleH), // athletic tapered waist
      new THREE.Vector2(0.245 * scaleW, 0.48 * scaleH), // broad chest
      new THREE.Vector2(0.265 * scaleW, 0.60 * scaleH), // upper pectorals / shoulders
      new THREE.Vector2(0.18 * scaleW, 0.68 * scaleH),  // trapezius slope
      new THREE.Vector2(0.11 * scaleW, 0.72 * scaleH),  // neck base
      new THREE.Vector2(0.01, 0.73 * scaleH)
    ];
    const g = new THREE.LatheGeometry(pts, 14);
    g.scale(1.08, 1.0, 0.78);
    g.computeVertexNormals();
    return g;
  });
}

// Anatomical tapered limb segment (thigh, calf, upper arm, forearm — zero raw cylinders!)
export function makeTaperedLimbGeo(topR = 0.095, midR = 0.105, botR = 0.068, length = 0.32) {
  const key = `limb_${topR}_${midR}_${botR}_${length}`;
  return cached(key, () => {
    const pts = [
      new THREE.Vector2(0.005, 0),
      new THREE.Vector2(botR * 0.85, length * 0.04),
      new THREE.Vector2(botR, length * 0.14),
      new THREE.Vector2(midR, length * 0.56),
      new THREE.Vector2(topR, length * 0.88),
      new THREE.Vector2(topR * 0.72, length * 0.98),
      new THREE.Vector2(0.005, length)
    ];
    const g = new THREE.LatheGeometry(pts, 10);
    // Anchor pivot at top of limb (y = 0) extending downward to y = -length
    g.translate(0, -length, 0);
    g.computeVertexNormals();
    return g;
  });
}

// Sculpted Shinobi Hood / Head silhouette with tapered jawline, brow contour & cowl back
export function makeSculptedHoodGeo(radius = 0.25) {
  const key = `hood_${radius}`;
  return cached(key, () => {
    const pts = [
      new THREE.Vector2(0.005, -0.20 * (radius / 0.25)),
      new THREE.Vector2(0.14 * (radius / 0.25), -0.18 * (radius / 0.25)), // chin/neck wrap
      new THREE.Vector2(0.22 * (radius / 0.25), -0.08 * (radius / 0.25)), // jawline
      new THREE.Vector2(0.26 * (radius / 0.25), 0.04 * (radius / 0.25)),  // cheekbones / visor band
      new THREE.Vector2(0.255 * (radius / 0.25), 0.15 * (radius / 0.25)), // brow ridge
      new THREE.Vector2(0.20 * (radius / 0.25), 0.25 * (radius / 0.25)),  // crown
      new THREE.Vector2(0.09 * (radius / 0.25), 0.30 * (radius / 0.25)),  // sculpted hood crest
      new THREE.Vector2(0.005, 0.315 * (radius / 0.25))
    ];
    const g = new THREE.LatheGeometry(pts, 14);
    g.scale(0.95, 1.0, 1.06);
    g.computeVertexNormals();
    return g;
  });
}

// Sculpted Beveled Architectural Box (chamfered rounded edges — replaces raw BoxGeometry!)
export function makeBeveledBoxGeo(w, h, d, bevel = 0.06) {
  const b = Math.min(bevel, w * 0.22, h * 0.22, d * 0.22);
  const key = `bbox_${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}_${b.toFixed(3)}`;
  return cached(key, () => {
    const hw = Math.max(0.02, w * 0.5 - b);
    const hh = Math.max(0.02, h * 0.5 - b);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + b, -hh);
    shape.lineTo(hw - b, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + b);
    shape.lineTo(hw, hh - b);
    shape.quadraticCurveTo(hw, hh, hw - b, hh);
    shape.lineTo(-hw + b, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - b);
    shape.lineTo(-hw, -hh + b);
    shape.quadraticCurveTo(-hw, -hh, -hw + b, -hh);

    const depth = Math.max(0.02, d - b * 2);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
      curveSegments: 2
    });
    g.center();
    g.computeVertexNormals();
    return g;
  });
}

// Layered Curved Armor Pauldron (beveled extruded plate bent smoothly over the shoulder)
export function makeLayeredPauldron(primaryMat, trimMat, side = 1) {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.15, -0.14);
  shape.quadraticCurveTo(0, -0.18, 0.16, -0.12);
  shape.lineTo(0.18, 0.10);
  shape.quadraticCurveTo(0, 0.18, -0.16, 0.10);
  shape.closePath();

  const plateGeo = cached('pauldron_plate', () => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.02,
      bevelSegments: 2
    });
    g.center();
    g.computeVertexNormals();
    return g;
  });

  const upper = new THREE.Mesh(plateGeo, primaryMat);
  upper.rotation.set(0, side * Math.PI * 0.5, -side * 0.42);
  upper.castShadow = true;

  const lower = new THREE.Mesh(plateGeo, trimMat);
  lower.scale.set(0.86, 0.72, 0.85);
  lower.position.set(side * 0.05, -0.10, 0);
  lower.rotation.set(0, side * Math.PI * 0.5, -side * 0.25);

  group.add(upper, lower);
  return group;
}

// Layered Faceted Ice-Crystal Pauldrons (for Frost Spectre — custom beveled hexagonal crystal prisms, NOT raw cones!)
export function makeFacetedIceCrystalCluster(crystalMat, darkBaseMat, side = 1) {
  const group = new THREE.Group();
  const basePlate = makeLayeredPauldron(darkBaseMat, crystalMat, side);
  basePlate.scale.setScalar(0.92);
  group.add(basePlate);

  const shardGeo = cached('faceted_ice_prism', () => {
    const pts = [
      new THREE.Vector2(0.005, 0.0),
      new THREE.Vector2(0.068, 0.06),
      new THREE.Vector2(0.082, 0.20),
      new THREE.Vector2(0.052, 0.34),
      new THREE.Vector2(0.004, 0.44)
    ];
    const g = new THREE.LatheGeometry(pts, 6); // crisp 6-sided faceted crystal!
    g.computeVertexNormals();
    return g;
  });

  const specs = [
    { pos: [side * 0.05, 0.02, -0.02], rot: [0.12, 0.2, -side * 0.55], sc: [1.0, 1.05, 0.9] },
    { pos: [side * 0.02, 0.06, 0.08],  rot: [-0.32, 0.5, -side * 0.38], sc: [0.82, 0.88, 0.82] },
    { pos: [side * 0.08, -0.05, -0.08], rot: [0.35, -0.4, -side * 0.78], sc: [0.72, 0.76, 0.72] }
  ];
  for (const sp of specs) {
    const m = new THREE.Mesh(shardGeo, crystalMat);
    m.position.set(...sp.pos);
    m.rotation.set(...sp.rot);
    m.scale.set(...sp.sc);
    m.castShadow = true;
    group.add(m);
  }
  return group;
}

// Multi-Segment Flowing Scarf / Cape Ribbon (animated smoothly during run/idle!)
export function makeFlowingScarf(mainMat, glowMat, length = 0.78, width = 0.16) {
  const root = new THREE.Group();
  const segments = [];
  let parent = root;
  const segCount = 4;
  const segLen = length / segCount;

  for (let i = 0; i < segCount; i++) {
    const piv = new THREE.Group();
    if (i > 0) piv.position.set(0, -segLen * 0.75, segLen * 0.58);
    const w = width * (1.0 - i * 0.14);
    const geo = makeBeveledBoxGeo(w, 0.028, segLen * 1.08, 0.012);
    const mesh = new THREE.Mesh(geo, i === segCount - 1 ? glowMat : mainMat);
    mesh.position.set(0, -segLen * 0.35, segLen * 0.30);
    mesh.rotation.x = 0.52;
    mesh.castShadow = true;
    piv.add(mesh);
    parent.add(piv);
    segments.push(piv);
    parent = piv;
  }
  return { root, segments };
}

// Curved Horned Oni Mask (for Ember / Pyro Blade)
export function makeHornedOniMask(maskMat, hornMat, glowMat) {
  const g = new THREE.Group();
  const plateGeo = makeBeveledBoxGeo(0.32, 0.24, 0.10, 0.035);
  const plate = new THREE.Mesh(plateGeo, maskMat);
  plate.position.set(0, -0.02, -0.22);
  g.add(plate);

  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.11, 0.14, -0.15),
      new THREE.Vector3(s * 0.20, 0.28, -0.19),
      new THREE.Vector3(s * 0.16, 0.42, -0.12)
    ]);
    const hornGeo = new THREE.TubeGeometry(curve, 12, 0.032, 8, false);
    const horn = new THREE.Mesh(hornGeo, hornMat);
    g.add(horn);

    const fang = new THREE.Mesh(makeTaperedLimbGeo(0.024, 0.018, 0.004, 0.09), glowMat);
    fang.position.set(s * 0.09, -0.08, -0.26);
    fang.rotation.x = Math.PI;
    g.add(fang);
  }
  return g;
}

// =========================================================================
// SCULPTED 3D WEAPONS (Curved Katana, Twin Daggers, Serrated Kunai, Staff)
// =========================================================================

export function makeSculptedWeapon(weaponId, bladeMat, glowMat, handleMat) {
  const g = new THREE.Group();

  if (weaponId === 'dualDaggers') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.032, 0.18);
    shape.quadraticCurveTo(0.048, 0.36, 0.008, 0.56);
    shape.lineTo(-0.016, 0.42);
    shape.quadraticCurveTo(-0.024, 0.20, -0.018, 0);
    shape.closePath();
    const bladeGeo = cached('weapon_dagger', () => {
      const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
      eg.rotateX(-Math.PI / 2);
      eg.computeVertexNormals();
      return eg;
    });
    const grip = new THREE.Mesh(makeTaperedLimbGeo(0.024, 0.028, 0.022, 0.20), handleMat);
    grip.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.026, 0.034, 0.01), glowMat);
    guard.position.set(0, 0, -0.02);
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(0, 0.005, -0.04);
    const edgeGlow = new THREE.Mesh(makeBeveledBoxGeo(0.012, 0.014, 0.48, 0.004), glowMat);
    edgeGlow.position.set(0.02, 0.004, -0.29);
    g.add(grip, guard, blade, edgeGlow);
    return g;
  }

  if (weaponId === 'kunai' || weaponId === 'serratedKunai') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.075, 0.12);
    shape.lineTo(0.048, 0.22);
    shape.lineTo(0.072, 0.30);
    shape.lineTo(0.042, 0.40);
    shape.lineTo(0, 0.62);
    shape.lineTo(-0.042, 0.40);
    shape.lineTo(-0.072, 0.30);
    shape.lineTo(-0.048, 0.22);
    shape.lineTo(-0.075, 0.12);
    shape.closePath();
    const kunaiGeo = cached('weapon_kunai', () => {
      const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 });
      eg.rotateX(-Math.PI / 2);
      eg.computeVertexNormals();
      return eg;
    });
    const grip = new THREE.Mesh(makeTaperedLimbGeo(0.022, 0.025, 0.020, 0.22), handleMat);
    grip.rotation.x = Math.PI / 2;
    const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16), glowMat);
    pommel.position.set(0, 0, 0.25);
    const blade = new THREE.Mesh(kunaiGeo, bladeMat);
    blade.position.set(0, 0, -0.02);
    const spine = new THREE.Mesh(makeBeveledBoxGeo(0.024, 0.028, 0.46, 0.008), glowMat);
    spine.position.set(0, 0, -0.30);
    g.add(grip, pommel, blade, spine);
    return g;
  }

  if (weaponId === 'staff' || weaponId === 'energyStaff') {
    const shaft = new THREE.Mesh(makeTaperedLimbGeo(0.032, 0.036, 0.032, 1.56), handleMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0, 0.72);
    for (const z of [-0.74, 0.68]) {
      const emitter = new THREE.Mesh(makeBeveledBoxGeo(0.09, 0.09, 0.18, 0.025), glowMat);
      emitter.position.set(0, 0, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 16), glowMat);
      ring.position.set(0, 0, z);
      g.add(emitter, ring);
    }
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0, -0.68),
      new THREE.Vector3(0, 0.06, -0.25),
      new THREE.Vector3(-0.05, 0, 0.20),
      new THREE.Vector3(0, -0.06, 0.62)
    ]);
    const helix = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.012, 6, false), glowMat);
    g.add(shaft, helix);
    return g;
  }

  // Default: Sculpted Curved Katana (beveled spine, curved blade profile, tsuba guard, diamond grip)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.026, 0);
  shape.quadraticCurveTo(0.052, 0.50, 0.088, 1.02);
  shape.lineTo(0.042, 1.08);
  shape.quadraticCurveTo(0.012, 0.52, -0.012, 0);
  shape.closePath();
  const katanaGeo = cached('weapon_katana', () => {
    const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 });
    eg.rotateX(-Math.PI / 2);
    eg.rotateZ(Math.PI / 2);
    eg.computeVertexNormals();
    return eg;
  });
  const hilt = new THREE.Mesh(makeTaperedLimbGeo(0.025, 0.028, 0.024, 0.28), handleMat);
  hilt.rotation.x = Math.PI / 2;
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 16), glowMat);
  tsuba.rotation.x = Math.PI / 2;
  tsuba.position.set(0, 0, -0.02);
  const blade = new THREE.Mesh(katanaGeo, bladeMat);
  blade.position.set(0, 0, -0.03);
  const glowEdgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.028, -0.05),
    new THREE.Vector3(0, 0.054, -0.52),
    new THREE.Vector3(0, 0.090, -1.04)
  ]);
  const glowEdge = new THREE.Mesh(new THREE.TubeGeometry(glowEdgeCurve, 14, 0.009, 6, false), glowMat);
  g.add(hilt, tsuba, blade, glowEdge);
  return g;
}

// =========================================================================
// NON-HUMAN CREATURE SCULPTING HELPERS (Wings, Tails, Crystals, Lanterns, Snouts)
// =========================================================================

export function makeCrystalShardGeo(radius = 0.09, height = 0.48) {
  const key = `cshard_${radius.toFixed(2)}_${height.toFixed(2)}`;
  return cached(key, () => {
    const pts = [
      new THREE.Vector2(0.004, 0),
      new THREE.Vector2(radius * 0.85, height * 0.18),
      new THREE.Vector2(radius, height * 0.46),
      new THREE.Vector2(radius * 0.62, height * 0.78),
      new THREE.Vector2(0.004, height)
    ];
    const g = new THREE.LatheGeometry(pts, 6);
    g.computeVertexNormals();
    return g;
  });
}

export function makeLanternBodyGeo(radius = 0.34, height = 0.54) {
  const key = `lantern_${radius.toFixed(2)}_${height.toFixed(2)}`;
  return cached(key, () => {
    const pts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(radius * 0.55, height * 0.06),
      new THREE.Vector2(radius * 0.94, height * 0.28),
      new THREE.Vector2(radius * 1.04, height * 0.52),
      new THREE.Vector2(radius * 0.88, height * 0.78),
      new THREE.Vector2(radius * 0.54, height * 0.94),
      new THREE.Vector2(0.01, height)
    ];
    const g = new THREE.LatheGeometry(pts, 18);
    g.computeVertexNormals();
    return g;
  });
}

export function makeSculptedWing(primaryMat, accentMat, side = 1, span = 0.92, style = 'feathered') {
  const group = new THREE.Group();
  const count = style === 'crystal' ? 5 : 4;
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const len = span * (1.0 - t * 0.42);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(len * 0.45, 0.14 - t * 0.04, len, 0.04);
    shape.quadraticCurveTo(len * 0.55, -0.09, 0, -0.06);
    shape.closePath();
    const geo = cached(`wing_${style}_${i}_${span.toFixed(2)}`, () => {
      const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
      eg.computeVertexNormals();
      return eg;
    });
    const feather = new THREE.Mesh(geo, i === 0 || (style === 'crystal' && i % 2 === 0) ? accentMat : primaryMat);
    feather.scale.x = side;
    feather.position.set(0, -i * 0.075, i * 0.03);
    feather.rotation.set(0.08 * i, -side * (0.28 + i * 0.08), side * (0.38 - i * 0.24));
    feather.castShadow = true;
    group.add(feather);
  }
  return group;
}

export function makeSculptedTail(baseMat, tipMat, length = 0.92, curlUp = 0.48) {
  const piv = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, curlUp * 0.18, length * 0.36),
    new THREE.Vector3(0, curlUp * 0.65, length * 0.72),
    new THREE.Vector3(0, curlUp, length)
  ]);
  const baseTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.072, 8, false), baseMat);
  const tipFlame = new THREE.Mesh(makeCrystalShardGeo(0.11, 0.34), tipMat);
  tipFlame.position.set(0, curlUp, length);
  tipFlame.rotation.x = 0.55;
  piv.add(baseTube, tipFlame);
  return piv;
}

export function makeBeastHeadGroup(mainMat, accentMat, glowMat, style = 'fox') {
  const head = new THREE.Group();
  const cranium = new THREE.Mesh(makeSculptedHoodGeo(0.24), mainMat);
  cranium.scale.set(0.95, 0.88, 1.15);
  cranium.castShadow = true;
  head.add(cranium);

  // Sculpted protruding snout / beak
  const snoutLen = style === 'bird' ? 0.28 : 0.24;
  const snout = new THREE.Mesh(makeTaperedLimbGeo(0.13, 0.095, style === 'bird' ? 0.018 : 0.055, snoutLen), style === 'bird' ? accentMat : mainMat);
  snout.rotation.x = -Math.PI / 2 - 0.08;
  snout.position.set(0, -0.02, -0.18);
  head.add(snout);

  // Expressive glowing eyes
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(makeBeveledBoxGeo(0.085, 0.042, 0.04, 0.012), glowMat);
    eye.position.set(s * 0.115, 0.045, -0.21);
    eye.rotation.set(0, s * 0.24, -s * 0.18);
    head.add(eye);

    // Swept ears / horns / crest
    const ear = new THREE.Mesh(makeCrystalShardGeo(0.062, style === 'dragon' ? 0.36 : 0.26), style === 'dragon' ? accentMat : mainMat);
    ear.position.set(s * 0.13, 0.16, 0.02);
    ear.rotation.set(-0.36, 0, -s * 0.34);
    head.add(ear);
  }
  return head;
}

// =========================================================================
// EMISSIVE BLOOM HALO SPRITES (Exact sRGB colors for crisp additive glow!)
// =========================================================================

export function makeEmissiveHaloSprite(colorHex = 0x38f2ff, size = 1.4, opacity = 0.65) {
  const key = `halo_${colorHex}`;
  let tex = haloTexCache.get(key);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const r = (colorHex >> 16) & 255;
    const g = (colorHex >> 8) & 255;
    const b = colorHex & 255;
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, `rgba(255,255,255,0.95)`);
    grad.addColorStop(0.24, `rgba(${r},${g},${b},0.78)`);
    grad.addColorStop(0.56, `rgba(${r},${g},${b},0.22)`);
    grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex = new THREE.CanvasTexture(c);
    haloTexCache.set(key, tex);
  }
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  return sp;
}

// Grounded soft contact shadow decal under characters & architectural furniture
export function makeContactShadow(radiusX = 0.55, radiusZ = 0.55, opacity = 0.55) {
  let tex = haloTexCache.get('contact_shadow');
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0.0, 'rgba(2,4,10,0.85)');
    grad.addColorStop(0.58, 'rgba(2,4,10,0.45)');
    grad.addColorStop(1.0, 'rgba(2,4,10,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    tex = new THREE.CanvasTexture(c);
    haloTexCache.set('contact_shadow', tex);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radiusX * 2.2, radiusZ * 2.2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.018;
  return mesh;
}

// Sweeping curved mantis scythe / shoulder scimitar / cosmic glaive blade
export function makeCurvedScytheGeo(length = 0.72, curve = 0.24, width = 0.12) {
  const key = `scythe_${length.toFixed(2)}_${curve.toFixed(2)}_${width.toFixed(2)}`;
  return cached(key, () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(curve * 0.7, length * 0.42, curve * 0.18, length);
    s.quadraticCurveTo(curve * 1.15 + width, length * 0.46, width * 0.85, 0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.010,
      bevelSize: 0.008,
      bevelSegments: 2
    });
    g.center();
    g.computeVertexNormals();
    return g;
  });
}

// Sweeping Wyvern / Dragon Clawed Membrane Wing (completely distinct from feathered & crystal wings!)
export function makeDragonWing(membraneMat, boneMat, glowMat, side = 1, span = 1.25) {
  const group = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, 0.08);
  s.quadraticCurveTo(span * 0.38, span * 0.46, span * 0.72, span * 0.38);
  s.lineTo(span, span * 0.14);
  s.quadraticCurveTo(span * 0.82, -span * 0.08, span * 0.68, -span * 0.26);
  s.quadraticCurveTo(span * 0.50, -span * 0.08, span * 0.36, -span * 0.28);
  s.quadraticCurveTo(span * 0.18, -span * 0.10, 0, -0.18);
  s.closePath();
  const memGeo = cached(`dwing_${span.toFixed(2)}`, () => {
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 1 });
    g.computeVertexNormals();
    return g;
  });
  const membrane = new THREE.Mesh(memGeo, membraneMat);
  membrane.scale.x = side;
  membrane.castShadow = true;
  group.add(membrane);

  // Leading bone spar + glowing wing-tip claw
  const sparCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.06, 0.02),
    new THREE.Vector3(side * span * 0.40, span * 0.44, -0.02),
    new THREE.Vector3(side * span * 0.76, span * 0.36, -0.04),
    new THREE.Vector3(side * span * 0.98, span * 0.15, -0.02)
  ]);
  const spar = new THREE.Mesh(new THREE.TubeGeometry(sparCurve, 14, 0.032, 8, false), boneMat);
  const claw = new THREE.Mesh(makeCrystalShardGeo(0.045, 0.22), glowMat);
  claw.position.set(side * span * 0.72, span * 0.42, -0.02);
  claw.rotation.z = -side * 0.35;
  group.add(spar, claw);
  return group;
}

// Roaring multi-tongue 3D Flame Crest / Mane
export function makeFlameCrown(glowMat, secondaryMat, scale = 1.0) {
  const g = new THREE.Group();
  const tongues = [
    { x: 0, y: 0, z: 0, r: 0.11, h: 0.42, rx: -0.15, rz: 0, mat: glowMat },
    { x: -0.10, y: -0.03, z: 0.03, r: 0.08, h: 0.32, rx: -0.10, rz: 0.34, mat: secondaryMat },
    { x: 0.10, y: -0.03, z: 0.03, r: 0.08, h: 0.32, rx: -0.10, rz: -0.34, mat: secondaryMat },
    { x: 0, y: -0.04, z: 0.09, r: 0.09, h: 0.34, rx: -0.35, rz: 0, mat: glowMat }
  ];
  for (const t of tongues) {
    const m = new THREE.Mesh(makeCrystalShardGeo(t.r * scale, t.h * scale), t.mat);
    m.position.set(t.x * scale, t.y * scale, t.z * scale);
    m.rotation.set(t.rx, 0, t.rz);
    g.add(m);
  }
  return g;
}

// Sweeping Jagged Royal / Void Cloak (Extruded curved multi-point mantle)
export function makeTatteredCape(mainMat, trimMat, width = 0.78, length = 1.02) {
  const g = new THREE.Group();
  const hw = width * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw * 0.55, 0);
  s.lineTo(hw * 0.55, 0);
  s.lineTo(hw, -length * 0.85);
  s.lineTo(hw * 0.58, -length * 0.68);
  s.lineTo(hw * 0.25, -length);
  s.lineTo(0, -length * 0.76);
  s.lineTo(-hw * 0.25, -length);
  s.lineTo(-hw * 0.58, -length * 0.68);
  s.lineTo(-hw, -length * 0.85);
  s.closePath();
  const capeGeo = cached(`cape_${width.toFixed(2)}_${length.toFixed(2)}`, () => {
    const eg = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
    eg.computeVertexNormals();
    return eg;
  });
  const cape = new THREE.Mesh(capeGeo, mainMat);
  cape.rotation.x = 0.28;
  cape.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(hw * 0.52, 0.036, 8, 18, Math.PI), trimMat);
  collar.rotation.set(Math.PI / 2 - 0.15, 0, Math.PI);
  g.add(cape, collar);
  return g;
}

// Bold Swept Curved Horn / Antler / Tesla-Arc Pair
export function makeCurvedHornPair(hornMat, tipMat, spread = 0.28, height = 0.44, sweepBack = 0.16) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * spread * 0.38, 0.06, -0.02),
      new THREE.Vector3(s * spread * 0.92, height * 0.52, sweepBack * 0.35),
      new THREE.Vector3(s * spread * 0.72, height, sweepBack)
    ]);
    const horn = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.034, 8, false), hornMat);
    const tip = new THREE.Mesh(makeCrystalShardGeo(0.036, 0.16), tipMat);
    tip.position.set(s * spread * 0.72, height, sweepBack);
    tip.rotation.set(-0.25, 0, -s * 0.18);
    g.add(horn, tip);
  }
  return g;
}

// Celestial Star-Burst Halo Crown (Aurora-Seraph & The Archon Commander)
export function makeStarHaloCrown(glowMat, accentMat, radius = 0.42, spikes = 8) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.026, 8, 28), glowMat);
  g.add(ring);
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const sp = new THREE.Mesh(makeCrystalShardGeo(0.032, i % 2 === 0 ? 0.22 : 0.14), i % 2 === 0 ? glowMat : accentMat);
    sp.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    sp.rotation.z = a - Math.PI / 2;
    g.add(sp);
  }
  return g;
}


