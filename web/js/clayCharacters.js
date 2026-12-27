import * as THREE from '../vendor/three.module.min.js';
import { clayMaterial, metalMaterial, glowingMaterial, makeFloatingLabel } from './textures.js';

function makeShadowDisc(radius) {
  const geo = new THREE.CircleGeometry(radius, 22);
  const mat = new THREE.MeshBasicMaterial({ color: 0x0b111c, transparent: true, opacity: 0.34, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

function makeAlertBadge() {
  const group = new THREE.Group();
  group.visible = false;
  const spSusp = makeFloatingLabel('?', 'rgba(255,248,230,0.96)', '#d97706', '#f59e0b');
  spSusp.scale.set(0.85, 0.52, 1);
  const spAlert = makeFloatingLabel('!?', 'rgba(255,245,245,0.98)', '#dc2626', '#ef4444');
  spAlert.scale.set(0.95, 0.56, 1);
  const spSearch = makeFloatingLabel('⚠ ALERT!', 'rgba(42,14,14,0.96)', '#ff7a45', '#ff4d2e');
  spSearch.scale.set(1.65, 0.50, 1);
  const spStun = makeFloatingLabel('⚡ STUN', 'rgba(14,25,38,0.95)', '#67e8f9', '#38bdf8');
  spStun.scale.set(1.45, 0.48, 1);

  spSusp.visible = false;
  spAlert.visible = false;
  spSearch.visible = false;
  spStun.visible = false;
  group.add(spSusp, spAlert, spSearch, spStun);
  group.userData = { spSusp, spAlert, spSearch, spStun };
  return group;
}

export function setAlertBadgeState(badge, state) {
  if (!badge) return;
  const { spSusp, spAlert, spSearch, spStun } = badge.userData;
  if (state === 'none') {
    badge.visible = false;
    return;
  }
  badge.visible = true;
  spSusp.visible = (state === 'suspicious');
  spAlert.visible = (state === 'alert');
  spSearch.visible = (state === 'searching');
  spStun.visible = (state === 'stunned');
}

export function setNinjaExpression(rig, mode) {
  if (!rig || !rig.eyes) return;
  const [lEye, rEye] = rig.eyes;
  if (mode === 'stealth') {
    lEye.scale.set(1.0, 0.45, 0.6);
    rEye.scale.set(1.0, 0.45, 0.6);
  } else if (mode === 'alert') {
    lEye.scale.set(1.35, 1.05, 0.8);
    rEye.scale.set(1.35, 1.05, 0.8);
  } else {
    lEye.scale.set(1.25, 0.72, 0.7);
    rEye.scale.set(1.25, 0.72, 0.7);
  }
}

// 20 DRASTICALLY DIFFERENT ELEMENTAL SKINS (5 per Element) + Elemental Power Hand Focuses!
export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const elemLv = loadout.elementLevel || 1;
  const power = loadout.power;
  const styleKey = skin.styleKey || 'ember';

  const suitMat = clayMaterial(skin.primary, 0.62, 0.12);
  const armorMat = clayMaterial(skin.armor, 0.44, 0.30);
  const scarfMat = clayMaterial(skin.scarf, 0.56, 0.08);
  const glowMat = glowingMaterial(skin.glow);
  const metalGold = metalMaterial(0xe5b842, 0.25, 0.85);
  const metalSilver = metalMaterial(0xcbd8e6, 0.25, 0.80);
  const iceCrystal = new THREE.MeshStandardMaterial({
    color: 0xb8f0ff, emissive: 0x38bdf8, emissiveIntensity: 0.35,
    roughness: 0.16, metalness: 0.22, transparent: true, opacity: 0.88
  });
  const maskMat = clayMaterial(elem.id === 'ice' ? 0x6eaed1 : 0x141b29, 0.52, 0.14);
  const bootMat = clayMaterial(0x0d111a, 0.55, 0.18);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.46));

  // Floor Elemental Ring
  const auraSegs = elem.id === 'ice' ? 6 : (elem.id === 'thunder' ? 8 : 32);
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.50, 0.030, 8, auraSegs),
    glowingMaterial(skin.glow, 0.75)
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.05;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Orbiting Elemental Orbs (Lv 2+: 1 orb, Lv 4+: 2 orbs)
  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 1.05;
  const orbCount = elemLv >= 4 ? 2 : (elemLv >= 2 ? 1 : 0);
  for (let i = 0; i < orbCount; i++) {
    const a = (i / Math.max(1, orbCount)) * Math.PI * 2;
    const orbGeo = elem.id === 'ice'
      ? new THREE.OctahedronGeometry(0.10, 0)
      : new THREE.SphereGeometry(0.085, 10, 10);
    const orb = new THREE.Mesh(orbGeo, glowMat);
    orb.position.set(Math.cos(a) * 0.64, Math.sin(a) * 0.08, Math.sin(a) * 0.64);
    orbitGroup.add(orb);
  }
  bodyPivot.add(orbitGroup);

  // Legs
  const makeLeg = (x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.50, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.108, 0.20, 8, 12), suitMat);
    thigh.position.y = -0.10;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 8, 12), styleKey === 'mecha' ? armorMat : bootMat);
    shin.position.y = -0.34;
    shin.castShadow = true;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.022, 6, 14), glowMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = -0.26;
    leg.add(thigh, shin, strap);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(
    styleKey === 'mecha' ? new THREE.BoxGeometry(0.56, 0.56, 0.40) : new THREE.CylinderGeometry(0.27, 0.20, 0.56, 14),
    suitMat
  );
  torso.position.set(0, 0.82, 0);
  if (styleKey !== 'mecha') torso.scale.set(1.06, 1.0, 0.78);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Chest Armor / Lapels
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.09), armorMat);
  lapelL.position.set(-0.08, 0.84, -0.19);
  lapelL.rotation.z = 0.26;
  const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.09), armorMat);
  lapelR.position.set(0.08, 0.84, -0.19);
  lapelR.rotation.z = -0.26;
  bodyPivot.add(lapelL, lapelR);

  // Waist Sash + Buckle
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 20), scarfMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.set(0, 0.58, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.07), glowMat);
  buckle.position.set(0, 0.58, -0.24);
  bodyPivot.add(sash, buckle);

  // Collar + Default Scarf Ribbons (some skins add huge wings/tails/drums/tanks on top!)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.072, 10, 22), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.10, 0);
  bodyPivot.add(collar);

  // Head Group
  const head = new THREE.Group();
  head.position.set(0, 1.36, 0);
  bodyPivot.add(head);

  const hood = new THREE.Mesh(
    styleKey === 'mecha' ? new THREE.BoxGeometry(0.46, 0.44, 0.44) : new THREE.SphereGeometry(0.27, 18, 16),
    styleKey === 'knight' ? armorMat : suitMat
  );
  if (styleKey !== 'mecha') hood.scale.set(0.96, 1.06, 1.04);
  hood.castShadow = true;
  head.add(hood);

  // Faceplate & Piercing Glowing Eyes
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.18), maskMat);
  mask.position.set(0, -0.04, -0.19);
  head.add(mask);

  const eyeGeo = new THREE.BoxGeometry(0.095, 0.046, 0.04);
  const lEye = new THREE.Mesh(eyeGeo, glowMat);
  lEye.position.set(-0.088, 0.02, -0.28);
  lEye.rotation.z = -0.22;
  const rEye = new THREE.Mesh(eyeGeo, glowMat);
  rEye.position.set(0.088, 0.02, -0.28);
  rEye.rotation.z = 0.22;
  head.add(lEye, rEye);

  // =========================================================================
  // 20 DISTINCT 3D COSTUME SILHOUETTES (5 FIRE / 5 WATER / 5 ICE / 5 THUNDER)
  // =========================================================================

  const addRibbonTails = (mat1, mat2) => {
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.60), mat1);
    t1.position.set(-0.10, 1.06, 0.36); t1.rotation.set(0.26, -0.22, 0.14);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.50), mat2);
    t2.position.set(0.12, 1.00, 0.32); t2.rotation.set(0.38, 0.28, -0.18);
    bodyPivot.add(t1, t2);
  };

  const addKasaHat = (hatMat, rimMat) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.28, 18), hatMat);
    cone.position.set(0, 0.24, 0);
    cone.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.028, 8, 24), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.11, 0);
    head.add(cone, rim);
  };

  const addCape = (mat, w = 0.56, h = 0.86) => {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), mat);
    cape.position.set(0, 0.68, 0.28);
    cape.rotation.x = 0.24;
    bodyPivot.add(cape);
  };

  const addWings = (wingMat, accentMat) => {
    for (const side of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(side * 0.16, 0.96, 0.24);
      wg.rotation.y = side * 0.42;
      for (let f = 0; f < 3; f++) {
        const feather = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62 - f * 0.12, 0.04), f === 0 ? accentMat : wingMat);
        feather.position.set(side * (0.20 + f * 0.14), 0.18 - f * 0.14, 0.08);
        feather.rotation.z = -side * (0.38 + f * 0.24);
        wg.add(feather);
      }
      bodyPivot.add(wg);
    }
  };

  // --- FIRE SKINS ---
  if (styleKey === 'ember') {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 12), suitMat);
    peak.position.set(0, 0.16, 0.10); peak.rotation.x = -0.58;
    head.add(peak);
    const hornGeo = new THREE.ConeGeometry(0.055, 0.30, 8);
    const hL = new THREE.Mesh(hornGeo, glowMat); hL.position.set(-0.15, 0.26, -0.10); hL.rotation.set(-0.2, 0, 0.35);
    const hR = new THREE.Mesh(hornGeo, glowMat); hR.position.set(0.15, 0.26, -0.10); hR.rotation.set(-0.2, 0, -0.35);
    head.add(hL, hR);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.34, 8, 1, true), scarfMat);
    skirt.position.set(0, 0.44, 0);
    bodyPivot.add(skirt);
    addRibbonTails(glowMat, scarfMat);
  } else if (styleKey === 'oni') {
    // Crimson Samurai Kabuto Helmet + Gold Crescent + Oversized Layered Pauldrons!
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), suitMat);
    dome.position.y = 0.06;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.14, 10, 1, true), armorMat);
    brim.position.set(0, 0.02, 0.04);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 6, 16, Math.PI), metalGold);
    crest.position.set(0, 0.26, -0.22); crest.rotation.z = Math.PI;
    const tuskL = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 6), metalGold);
    tuskL.position.set(-0.14, -0.09, -0.27); tuskL.rotation.set(-0.3, 0, 0.25);
    const tuskR = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.22, 6), metalGold);
    tuskR.position.set(0.14, -0.09, -0.27); tuskR.rotation.set(-0.3, 0, -0.25);
    head.add(dome, brim, crest, tuskL, tuskR);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.30, 0.34), suitMat);
      p.position.set(s * 0.38, 1.00, 0); p.rotation.z = -s * 0.35;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.36), metalGold);
      trim.position.set(s * 0.38, 1.12, 0); trim.rotation.z = -s * 0.35;
      bodyPivot.add(p, trim);
    }
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.36, 8), armorMat);
    skirt.position.set(0, 0.42, 0);
    bodyPivot.add(skirt);
  } else if (styleKey === 'ronin') {
    // Wide Conical Straw Kasa Hat with Molten Rim + Flowing Scorched Cape!
    addKasaHat(clayMaterial(0x523426, 0.72), glowMat);
    addCape(scarfMat, 0.62, 0.92);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.08), glowMat);
    band.position.set(0, 0.30, 0.37); band.rotation.x = 0.24;
    bodyPivot.add(band);
  } else if (styleKey === 'phoenix') {
    // Solar Phoenix: Ivory-Gold Armor + Twin Blazing Wings + Golden Halo!
    addWings(metalGold, glowMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 24), glowMat);
    halo.position.set(0, 0.28, 0.22);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.34, 6), metalGold);
    crest.position.set(0, 0.28, -0.10); crest.rotation.x = -0.35;
    head.add(halo, crest);
    const chestSun = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), glowMat);
    chestSun.position.set(0, 0.88, -0.24);
    bodyPivot.add(chestSun);
  } else if (styleKey === 'demon') {
    // Ashen Demon: Floating 4-Spike Flame Crown + Magma Core + Spiked Back!
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.36, 6), glowMat);
      sp.position.set(Math.cos(a) * 0.28, 0.32, Math.sin(a) * 0.28);
      sp.rotation.z = -Math.cos(a) * 0.35;
      sp.rotation.x = Math.sin(a) * 0.35;
      head.add(sp);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), glowMat);
    core.position.set(0, 0.86, -0.20);
    bodyPivot.add(core);
    addCape(clayMaterial(0x1b0e10, 0.8), 0.54, 0.88);
    addRibbonTails(glowMat, glowMat);
  }

  // --- WATER SKINS ---
  else if (styleKey === 'shadow') {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 12), suitMat);
    peak.position.set(0, 0.16, 0.10); peak.rotation.x = -0.58;
    head.add(peak);
    const pGeo = new THREE.SphereGeometry(0.13, 10, 10);
    const pL = new THREE.Mesh(pGeo, armorMat); pL.position.set(-0.31, 1.02, 0);
    const pR = new THREE.Mesh(pGeo, armorMat); pR.position.set(0.31, 1.02, 0);
    bodyPivot.add(pL, pR);
    addRibbonTails(scarfMat, glowMat);
  } else if (styleKey === 'diver') {
    // Deep-Sea Brass Diving Helmet + Glowing Porthole + Twin Oxygen Hydro Tanks!
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 10, 20), armorMat);
    brassRing.position.set(0, 0.0, -0.23);
    const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.19, 18), glowMat);
    porthole.position.set(0, 0.0, -0.25);
    porthole.rotation.y = Math.PI;
    const topValve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 10), armorMat);
    topValve.position.y = 0.30;
    head.add(brassRing, porthole, topValve);
    for (const sx of [-0.13, 0.13]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.36, 8, 12), metalSilver);
      tank.position.set(sx, 0.88, 0.28);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), glowMat);
      cap.position.set(sx, 1.15, 0.28);
      bodyPivot.add(tank, cap);
    }
  } else if (styleKey === 'coral') {
    // Pearl-White Coral Ronin: Wide Ocean Hat + Twin Floating Aqua Water Rings!
    addKasaHat(armorMat, glowMat);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.032, 8, 24), glowMat);
    ring1.position.set(0, 1.05, 0.26);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.025, 8, 20), scarfMat);
    ring2.position.set(0, 1.05, 0.30);
    bodyPivot.add(ring1, ring2);
    addCape(suitMat, 0.56, 0.82);
  } else if (styleKey === 'kraken') {
    // Abyssal Kraken Phantom: 4 Sweeping Bioluminescent Tentacle Tails!
    const peak = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.42, 12), suitMat);
    peak.position.set(0, 0.18, 0.12); peak.rotation.x = -0.5;
    head.add(peak);
    for (let i = 0; i < 4; i++) {
      const side = (i - 1.5) * 0.42;
      const tent = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.92, 8), i % 2 === 0 ? armorMat : scarfMat);
      tent.position.set(side * 0.42, 0.68 + Math.abs(side) * 0.14, 0.44);
      tent.rotation.set(1.05, 0, -side * 0.65);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), glowMat);
      tip.position.set(side * 0.72, 0.46 + Math.abs(side) * 0.22, 0.78);
      bodyPivot.add(tent, tip);
    }
  } else if (styleKey === 'shogun') {
    // Tsunami Shogun: Giant Golden Crescent Moon Kabuto + Royal Cobalt Wave Armor!
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.18, 12), armorMat);
    helm.position.y = 0.08;
    const moon = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.042, 8, 20, Math.PI * 1.15), metalGold);
    moon.position.set(0, 0.34, -0.20); moon.rotation.z = Math.PI * 0.92;
    head.add(helm, moon);
    for (const s of [-1, 1]) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.34), armorMat);
      guard.position.set(s * 0.38, 1.00, 0); guard.rotation.z = -s * 0.32;
      const wave = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.36), glowMat);
      wave.position.set(s * 0.38, 0.88, 0); wave.rotation.z = -s * 0.32;
      bodyPivot.add(guard, wave);
    }
    addCape(scarfMat, 0.60, 0.88);
  }

  // --- ICE SKINS ---
  else if (styleKey === 'spectre') {
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), iceCrystal);
      p.position.set(side * 0.34, 1.04, 0); p.scale.set(1.1, 0.85, 0.9);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.30, 5), iceCrystal);
      spike.position.set(side * 0.40, 1.20, 0); spike.rotation.z = -side * 0.45;
      bodyPivot.add(p, spike);
    }
    addCape(iceCrystal, 0.56, 0.86);
  } else if (styleKey === 'yeti') {
    // Heavy Arctic Fur-Trimmed Snow Parka + Ski Goggles + Giant Frosted Gauntlets!
    const furRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 10, 18), clayMaterial(0xffffff, 0.9));
    furRing.position.set(0, 0.02, -0.14);
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.14), glowMat);
    goggles.position.set(0, 0.05, -0.25);
    head.add(furRing, goggles);
    const parka = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.58, 12), suitMat);
    parka.position.set(0, 0.72, 0);
    const furHem = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 8, 18), clayMaterial(0xffffff, 0.9));
    furHem.rotation.x = Math.PI / 2; furHem.position.set(0, 0.44, 0);
    bodyPivot.add(parka, furHem);
  } else if (styleKey === 'valkyrie') {
    // Diamond-Ice Tiara Crown + Twin Crystal Angel Wings!
    addWings(iceCrystal, glowMat);
    for (let i = -2; i <= 2; i++) {
      const cr = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24 - Math.abs(i) * 0.035, 4), iceCrystal);
      cr.position.set(i * 0.085, 0.26, -0.18 + Math.abs(i) * 0.03);
      cr.rotation.z = -i * 0.16;
      head.add(cr);
    }
  } else if (styleKey === 'knight') {
    // Medieval Arctic Plate Helm with Glowing T-Visor + Tall Icicle Pauldrons!
    const helmBox = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.44, 8), armorMat);
    const tHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.06), glowMat);
    tHoriz.position.set(0, 0.04, -0.28);
    const tVert = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), glowMat);
    tVert.position.set(0, -0.06, -0.28);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), iceCrystal);
    plume.position.set(0, 0.34, 0.08); plume.rotation.x = -0.6;
    head.add(helmBox, tHoriz, tVert, plume);
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.28), metalSilver);
      sh.position.set(s * 0.36, 1.02, 0);
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.36, 5), iceCrystal);
      ic.position.set(s * 0.42, 1.24, 0); ic.rotation.z = -s * 0.35;
      bodyPivot.add(sh, ic);
    }
  } else if (styleKey === 'aurora') {
    // Aurora Monk: Floating Prism Halo + Glowing Mint Robe!
    const prismRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 6), glowMat);
    prismRing.position.set(0, 0.22, 0.26);
    head.add(prismRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), iceCrystal);
      gem.position.set(Math.cos(a) * 0.42, 0.22 + Math.sin(a) * 0.42, 0.26);
      head.add(gem);
    }
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.38, 0.50, 12), armorMat);
    robe.position.set(0, 0.42, 0);
    bodyPivot.add(robe);
  }

  // --- THUNDER SKINS ---
  else if (styleKey === 'shaman') {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.44, 10, 1, true), armorMat);
    coat.position.set(0, 0.44, 0);
    bodyPivot.add(coat);
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 4), glowMat);
      h.position.set(s * 0.18, 0.25, -0.08); h.rotation.z = -s * 0.48;
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.26), glowMat);
      lapel.position.set(s * 0.32, 1.06, 0);
      bodyPivot.add(lapel);
      head.add(h);
    }
    addRibbonTails(glowMat, scarfMat);
  } else if (styleKey === 'raijin') {
    // Cyber Raijin: Iconic Ring of 6 Floating Golden Thunder Drums behind back!
    const ringTrack = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 8, 24), glowMat);
    ringTrack.position.set(0, 1.18, 0.30);
    bodyPivot.add(ringTrack);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.08, 12), metalGold);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(Math.cos(a) * 0.56, 1.18 + Math.sin(a) * 0.56, 0.30);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), glowMat);
      face.position.set(0, 0.045, 0); face.rotation.x = -Math.PI / 2;
      drum.add(face);
      bodyPivot.add(drum);
    }
    const spikeHair = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 5), glowMat);
    spikeHair.position.set(0, 0.32, 0.02);
    head.add(spikeHair);
  } else if (styleKey === 'mecha') {
    // Volt Mecha: Angular Robotic V-Fin Antenna + Twin Cyan Jetpack Thrusters!
    const vL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.04), glowMat);
    vL.position.set(-0.14, 0.28, -0.24); vL.rotation.z = -0.45;
    const vR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.04), glowMat);
    vR.position.set(0.14, 0.28, -0.24); vR.rotation.z = 0.45;
    head.add(vL, vR);
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.34), suitMat);
      sh.position.set(s * 0.38, 1.02, 0);
      const thr = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.36, 8), armorMat);
      thr.position.set(s * 0.15, 0.90, 0.28); thr.rotation.x = 0.22;
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 8), glowMat);
      jet.position.set(s * 0.15, 0.64, 0.34); jet.rotation.x = Math.PI + 0.22;
      bodyPivot.add(sh, thr, jet);
    }
  } else if (styleKey === 'kitsune') {
    // Neon Kitsune: Electric Fox Ears + 3 Radiant Fanning Fox Energy Tails!
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 4), suitMat);
      ear.position.set(s * 0.16, 0.30, -0.02); ear.rotation.z = -s * 0.22;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 4), glowMat);
      inner.position.set(s * 0.16, 0.29, -0.06); inner.rotation.z = -s * 0.22;
      head.add(ear, inner);
    }
    for (const s of [-1, 0, 1]) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.88, 8), s === 0 ? glowMat : scarfMat);
      tail.position.set(s * 0.28, 0.68, 0.46);
      tail.rotation.set(1.05, 0, -s * 0.48);
      bodyPivot.add(tail);
    }
  } else if (styleKey === 'ghost') {
    // Plasma Ghost: Neon-Rimmed Cyber Fedora Hat + Glowing Straight Visor + Trench Coat!
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.04, 18), armorMat);
    brim.position.y = 0.16;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, 14), suitMat);
    crown.position.y = 0.28;
    const neonBand = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.026, 6, 18), glowMat);
    neonBand.rotation.x = Math.PI / 2; neonBand.position.y = 0.20;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.06), glowMat);
    visor.position.set(0, 0.02, -0.28);
    head.add(brim, crown, neonBand, visor);
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.38, 0.56, 10, 1, true), armorMat);
    coat.position.set(0, 0.40, 0);
    bodyPivot.add(coat);
  }

  // Arms + Armored Gauntlets
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 0.98, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 8, 10), suitMat);
    upper.position.set(0, -0.10, -0.04);
    upper.rotation.set(0.32, 0, -side * 0.15);
    const bracer = new THREE.Mesh(new THREE.CapsuleGeometry(0.090, 0.18, 8, 10), armorMat);
    bracer.position.set(side * 0.02, -0.26, -0.12);
    bracer.rotation.set(0.55, 0, -side * 0.10);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 6, 14), glowMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.02, -0.24, -0.11);
    arm.add(upper, bracer, cuff);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.34, -0.22);
  rightArm.add(weaponMount);

  attachPowerFocus(power, skin.glow, weaponMount, leftArm);

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    aura,
    orbitGroup,
    eyes: [lEye, rEye]
  };
}

// Visual 3D Elemental Power Channeling Artifacts in Hands (matches equipped Auto-Power!)
function attachPowerFocus(power, glowHex, rightMount, leftArm) {
  const kind = power?.kind || 'dash';
  const glow = glowingMaterial(glowHex);
  const steel = metalMaterial(0xdbe5f0, 0.18, 0.88);
  const handle = clayMaterial(0x181c26);

  if (kind === 'fireball' || kind === 'nova') {
    // Hovering Blazing Elemental Energy Sphere + Ring in both palms!
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), glow);
    orb.position.set(0, 0.02, -0.16);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 16), glow);
    ring.position.set(0, 0.02, -0.16);
    rightMount.add(orb, ring);
    const lOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), glow);
    lOrb.position.set(-0.02, -0.34, -0.32);
    leftArm.add(lOrb);
  } else if (kind === 'pull') {
    // Magnetic Vortex / Electromagnetic Grasp Ring + Dual Prongs!
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 8, 18), glow);
    coil.position.set(0, 0, -0.22);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), steel);
    core.position.set(0, 0, -0.22);
    rightMount.add(coil, core);
    const lCoil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 8, 16), glow);
    lCoil.position.set(-0.02, -0.34, -0.34);
    leftArm.add(lCoil);
  } else if (kind === 'strike' || kind === 'blink') {
    // Crackling Twin Elemental Gauntlet Blades / Lightning Rod!
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.85, 6), steel);
    rod.rotation.x = Math.PI / 2; rod.position.set(0, 0, -0.34);
    const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.42, 4), glow);
    bolt.rotation.x = -Math.PI / 2; bolt.position.set(0, 0, -0.72);
    rightMount.add(rod, bolt);
    const lSpike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), glow);
    lSpike.rotation.x = -Math.PI / 2; lSpike.position.set(-0.02, -0.34, -0.40);
    leftArm.add(lSpike);
  } else if (kind === 'projectile' || kind === 'arc') {
    // Floating Fan of 3 Glowing Shards / Hydro Blades!
    for (const off of [-0.12, 0, 0.12]) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.50, 4), glow);
      shard.rotation.x = -Math.PI / 2;
      shard.rotation.z = off * 1.4;
      shard.position.set(off, 0.03, -0.36);
      rightMount.add(shard);
    }
  } else {
    // Classic Elemental Katana Blade (for Dash powers)
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 10), handle);
    hilt.rotation.x = Math.PI / 2.2;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 12), glow);
    guard.position.set(0, 0.02, -0.12); guard.rotation.x = Math.PI / 2.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.056, 0.94), steel);
    blade.position.set(0, 0.06, -0.56); blade.rotation.x = -0.07;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.92), glow);
    edge.position.set(0, 0.042, -0.56); edge.rotation.x = -0.07;
    rightMount.add(hilt, guard, blade, edge);
  }
}

// =========================================================================
// CONTRACT-THEMED GUARDS (4 Distinct Styles) & 4 UNIQUE FINAL BOSSES!
// =========================================================================

export function makeEnemyRig(archetype, guardStyle = 'corporate', bossStyle = 'warden') {
  if (archetype === 'detectorDrone') return makeQuadcopterDroneRig(guardStyle);
  if (archetype === 'bossWarden') return makeBossRig(bossStyle);

  const stylePalettes = {
    corporate: {
      patrolGuard: { suit: 0x4b5c49, vest: 0x3b4856, accent: 0xc2363c, headType: 'beret', visor: null, scale: [1.06, 0.98, 0.96] },
      laserSniper: { suit: 0x495944, vest: 0x2e3638, accent: 0xd6363c, headType: 'beret', visor: 0xff3b47, scale: [0.96, 1.0, 0.92] },
      shieldGuard: { suit: 0x3c4554, vest: 0x272f3d, accent: 0xf09c2b, headType: 'helmet', visor: 0xffb703, scale: [1.22, 1.04, 1.06] }
    },
    foundry: {
      patrolGuard: { suit: 0xc25423, vest: 0x363438, accent: 0xf5b700, headType: 'hardhat', visor: 0xffa62b, scale: [1.08, 1.0, 0.98] },
      laserSniper: { suit: 0x9c3d19, vest: 0x2b282b, accent: 0xff5a1f, headType: 'hardhat', visor: 0xff4d2e, scale: [0.98, 1.0, 0.94] },
      shieldGuard: { suit: 0x523128, vest: 0x262123, accent: 0xff8c00, headType: 'helmet', visor: 0xff6b00, scale: [1.26, 1.06, 1.08] }
    },
    cryo: {
      patrolGuard: { suit: 0xdbe9f4, vest: 0x4f7896, accent: 0x38bdf8, headType: 'cryoHelm', visor: 0x00f0ff, scale: [1.06, 1.0, 0.98] },
      laserSniper: { suit: 0xc4ddf0, vest: 0x2c4e6b, accent: 0x0ea5e9, headType: 'cryoHelm', visor: 0x70e0ff, scale: [0.96, 1.0, 0.94] },
      shieldGuard: { suit: 0x94bad6, vest: 0x243f59, accent: 0x67e8f9, headType: 'helmet', visor: 0x38f2ff, scale: [1.24, 1.05, 1.08] }
    },
    cyber: {
      patrolGuard: { suit: 0x1e1b2e, vest: 0x31244d, accent: 0xe879f9, headType: 'cyberVisor', visor: 0xf43f5e, scale: [1.04, 1.0, 0.96] },
      laserSniper: { suit: 0x161424, vest: 0x3b1d5c, accent: 0x38f2ff, headType: 'cyberVisor', visor: 0x00f0ff, scale: [0.96, 1.02, 0.92] },
      shieldGuard: { suit: 0x271b3d, vest: 0x161224, accent: 0xfacc15, headType: 'helmet', visor: 0xe879f9, scale: [1.24, 1.05, 1.06] }
    }
  };

  const theme = stylePalettes[guardStyle] || stylePalettes.corporate;
  const cfg = theme[archetype] || theme.patrolGuard;
  const suitMat = clayMaterial(cfg.suit, 0.72);
  const vestMat = clayMaterial(cfg.vest, 0.60);
  const accentMat = clayMaterial(cfg.accent, 0.48);
  const skinMat = clayMaterial(0xf0ceb0, 0.68);
  const bootMat = clayMaterial(0x1f242c, 0.62);
  const gunMat = metalMaterial(0x28303b, 0.40, 0.55);

  const root = new THREE.Group();
  root.add(makeShadowDisc(archetype === 'shieldGuard' ? 0.56 : 0.46));

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.set(...cfg.scale);
  root.add(bodyPivot);

  const legGeo = new THREE.CapsuleGeometry(0.115, 0.24, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, suitMat); leftLeg.position.set(-0.15, 0.24, 0); leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, suitMat); rightLeg.position.set(0.15, 0.24, 0); rightLeg.castShadow = true;
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), bootMat); lBoot.position.set(0, -0.18, -0.04); leftLeg.add(lBoot);
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), bootMat); rBoot.position.set(0, -0.18, -0.04); rightLeg.add(rBoot);
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.34, 10, 14), suitMat);
  torso.position.set(0, 0.74, 0); torso.scale.set(1.04, 1.0, 0.85); torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.40, 0.42), vestMat);
  vest.position.set(0, 0.78, 0);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.09, 14), bootMat);
  belt.position.set(0, 0.54, 0);
  bodyPivot.add(torso, vest, belt);

  // Head with contract-specific headgear!
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);
  bodyPivot.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.265, 16, 14), cfg.headType === 'cryoHelm' || cfg.headType === 'cyberVisor' ? vestMat : skinMat);
  skull.castShadow = true;
  head.add(skull);

  if (cfg.headType === 'beret') {
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 12), accentMat);
    beret.scale.set(1.08, 0.48, 1.08); beret.position.set(0.03, 0.19, 0.02); beret.rotation.z = -0.18;
    const eyeMat = clayMaterial(0x161920, 0.3);
    const lE = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat); lE.position.set(-0.09, 0.01, -0.24);
    const rE = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat); rE.position.set(0.09, 0.01, -0.24);
    head.add(beret, lE, rE);
  } else if (cfg.headType === 'hardhat') {
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), accentMat);
    hat.position.y = 0.06;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 14), accentMat);
    brim.position.y = 0.07;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.12), glowingMaterial(cfg.visor || 0xffa62b));
    visor.position.set(0, -0.02, -0.23);
    head.add(hat, brim, visor);
  } else if (cfg.headType === 'cryoHelm') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.15, 0.12), glowingMaterial(cfg.visor || 0x00f0ff));
    visor.position.set(0, 0.02, -0.23);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.34), accentMat);
    fin.position.set(0, 0.25, 0.02);
    head.add(visor, fin);
  } else if (cfg.headType === 'cyberVisor') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.12), glowingMaterial(cfg.visor || 0xf43f5e));
    visor.position.set(0, 0.02, -0.24);
    const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.06), accentMat);
    hornL.position.set(-0.22, 0.22, 0); hornL.rotation.z = 0.25;
    const hornR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.06), accentMat);
    hornR.position.set(0.22, 0.22, 0); hornR.rotation.z = -0.25;
    head.add(visor, hornL, hornR);
  } else {
    // Heavy Riot Helmet (Shield Guard)
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), vestMat);
    helm.position.y = 0.06;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.10), glowingMaterial(cfg.visor || 0xffb703));
    visor.position.set(0, 0.02, -0.24);
    head.add(helm, visor);
  }

  // Arms + Rifle
  const armGeo = new THREE.CapsuleGeometry(0.095, 0.24, 8, 10);
  const leftArm = new THREE.Mesh(armGeo, suitMat); leftArm.position.set(-0.34, 0.78, -0.14); leftArm.rotation.x = 0.95;
  const rightArm = new THREE.Mesh(armGeo, suitMat); rightArm.position.set(0.34, 0.78, -0.14); rightArm.rotation.x = 0.95;
  bodyPivot.add(leftArm, rightArm);

  const rifleLen = archetype === 'laserSniper' ? 0.92 : 0.62;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, rifleLen), gunMat);
  rifle.position.set(0.14, 0.74, -0.44 - (rifleLen - 0.62) * 0.4);
  rifle.castShadow = true;
  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    glowingMaterial(archetype === 'laserSniper' ? 0xff2e3d : (cfg.visor || 0xffd23f))
  );
  muzzle.position.set(0, 0, -rifleLen * 0.52);
  rifle.add(muzzle);
  bodyPivot.add(rifle);

  if (archetype === 'shieldGuard') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, 0.09), metalMaterial(0x3a4659, 0.30, 0.70));
    shield.position.set(0, 0.72, -0.48);
    shield.castShadow = true;
    const shieldBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.11), glowingMaterial(cfg.visor || 0xffaa2b));
    shieldBar.position.set(0, 0.16, 0);
    shield.add(shieldBar);
    bodyPivot.add(shield);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.02, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, alertBadge };
}

function makeQuadcopterDroneRig(guardStyle = 'corporate') {
  const tints = {
    corporate: { hull: 0x3b4859, ring: 0xffe066, eye: 0xff3b47 },
    foundry: { hull: 0x4d352d, ring: 0xff7b29, eye: 0xff4d00 },
    cryo: { hull: 0xc2d9eb, ring: 0x00f0ff, eye: 0x38bdf8 },
    cyber: { hull: 0x241a3d, ring: 0xe879f9, eye: 0xf43f5e }
  };
  const pal = tints[guardStyle] || tints.corporate;
  const root = new THREE.Group();
  root.add(makeShadowDisc(0.50));

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.65;
  root.add(bodyPivot);

  const hullMat = clayMaterial(pal.hull, 0.42, 0.45);
  const armMat = metalMaterial(0x1f2630, 0.35, 0.7);
  const rotorMat = metalMaterial(0x94a3b8, 0.3, 0.8);
  const eyeMat = glowingMaterial(pal.eye);

  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), hullMat);
  hull.scale.set(1.15, 0.58, 1.15);
  hull.castShadow = true;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), eyeMat);
  eye.position.set(0, -0.06, -0.32);
  bodyPivot.add(hull, eye);

  const rotors = [];
  for (const [ax, az] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 0.68), armMat);
    boom.position.set(ax * 0.5, 0.04, az * 0.5);
    boom.rotation.y = Math.atan2(ax, az);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.025, 6, 16), glowingMaterial(pal.ring, 0.65));
    guard.rotation.x = Math.PI / 2; guard.position.set(ax, 0.06, az);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.05), rotorMat);
    blade.position.set(ax, 0.08, az);
    rotors.push(blade);
    bodyPivot.add(boom, guard, blade);
  }

  const spotCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.82, 1.55, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: pal.ring, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  spotCone.position.set(0, -0.82, 0);
  bodyPivot.add(spotCone);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 0.72, 0);
  bodyPivot.add(alertBadge);

  const dummy = new THREE.Group();
  return { root, bodyPivot, head: hull, leftArm: dummy, rightArm: dummy, leftLeg: dummy, rightLeg: dummy, alertBadge, rotors };
}

function makeBossRig(bossStyle = 'warden') {
  const styles = {
    warden: { armor: 0x282636, trim: 0xd9a944, core: 0xff3d57, shield: 0xff4761 },
    magma: { armor: 0x3b1c18, trim: 0xff7b00, core: 0xff3300, shield: 0xff5a1f },
    cryo: { armor: 0xbce3f7, trim: 0x38bdf8, core: 0x00f0ff, shield: 0x70e0ff },
    phantom: { armor: 0x161229, trim: 0xe879f9, core: 0xffe600, shield: 0xd946ef }
  };
  const st = styles[bossStyle] || styles.warden;
  const armor = clayMaterial(st.armor, 0.52, 0.32);
  const trim = metalMaterial(st.trim, 0.25, 0.85);
  const core = glowingMaterial(st.core);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.84));

  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.042, 8, 28), glowingMaterial(st.core, 0.70));
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.06;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.42);
  root.add(bodyPivot);

  const legGeo = new THREE.CapsuleGeometry(0.16, 0.24, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, armor); leftLeg.position.set(-0.20, 0.23, 0);
  const rightLeg = new THREE.Mesh(legGeo, armor); rightLeg.position.set(0.20, 0.23, 0);
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.37, 0.36, 10, 16), armor);
  torso.position.set(0, 0.72, 0); torso.castShadow = true;
  bodyPivot.add(torso);

  // Glowing weak-point core on back!
  const backCore = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), core);
  backCore.position.set(0, 0.78, 0.36);
  bodyPivot.add(backCore);

  const pauldronGeo = new THREE.SphereGeometry(0.24, 12, 12);
  const pL = new THREE.Mesh(pauldronGeo, trim); pL.position.set(-0.46, 0.96, 0); pL.scale.set(1.15, 0.8, 1);
  const pR = new THREE.Mesh(pauldronGeo, trim); pR.position.set(0.46, 0.96, 0); pR.scale.set(1.15, 0.8, 1);
  bodyPivot.add(pL, pR);

  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);
  bodyPivot.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), armor));
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.18), core);
  visor.position.set(0, 0.02, -0.28);
  head.add(visor);

  // Boss-specific crown/silhouette!
  if (bossStyle === 'magma') {
    for (const s of [-1, 1]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.42, 8), trim);
      stack.position.set(s * 0.34, 1.26, 0.18); stack.rotation.z = -s * 0.25;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), core);
      flame.position.set(s * 0.38, 1.54, 0.18);
      bodyPivot.add(stack, flame);
    }
  } else if (bossStyle === 'cryo') {
    for (let i = -2; i <= 2; i++) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36 - Math.abs(i) * 0.04, 5), core);
      spire.position.set(i * 0.11, 0.34, -0.06);
      head.add(spire);
    }
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.96, 0.06), glowingMaterial(0x70e0ff, 0.55));
    cape.position.set(0, 0.62, 0.42); cape.rotation.x = 0.22;
    bodyPivot.add(cape);
  } else if (bossStyle === 'phantom') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.036, 8, 24), core);
    halo.position.set(0, 1.12, 0.34);
    bodyPivot.add(halo);
    const vFin = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16, Math.PI), trim);
    vFin.position.set(0, 0.34, -0.18); vFin.rotation.z = Math.PI;
    head.add(vFin);
  } else {
    const hornGeo = new THREE.ConeGeometry(0.065, 0.38, 8);
    const hL = new THREE.Mesh(hornGeo, trim); hL.position.set(-0.18, 0.28, -0.06); hL.rotation.set(-0.2, 0, 0.45);
    const hR = new THREE.Mesh(hornGeo, trim); hR.position.set(0.18, 0.28, -0.06); hR.rotation.set(-0.2, 0, -0.45);
    head.add(hL, hR);
  }

  const armGeo = new THREE.CapsuleGeometry(0.13, 0.26, 8, 12);
  const leftArm = new THREE.Mesh(armGeo, armor); leftArm.position.set(-0.46, 0.72, -0.10);
  const rightArm = new THREE.Mesh(armGeo, armor); rightArm.position.set(0.46, 0.72, -0.10);
  bodyPivot.add(leftArm, rightArm);

  const shieldMesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.02, 0.08), glowingMaterial(st.shield, 0.44));
  shieldMesh.position.set(0, 0.74, -0.64);
  bodyPivot.add(shieldMesh);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.08, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, alertBadge, shieldMesh };
}

// Expressive kneeling VIP Hostage rig for Hostage Rescue missions
export function makeHostageRig(themeAccent = 0x38f2ff) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const suit = clayMaterial(0xf5b731, 0.72); // high-vis civilian jumpsuit
  const shirt = clayMaterial(0xf4f7fb, 0.78);
  const skin = clayMaterial(0xecc29c, 0.78);
  const hair = clayMaterial(0x2a2433, 0.82);
  const rope = clayMaterial(0x9a7b4f, 0.88);
  const darkEye = clayMaterial(0x161922, 0.4);

  // Kneeling legs
  const legGeo = new THREE.CapsuleGeometry(0.10, 0.20, 6, 10);
  const legL = new THREE.Mesh(legGeo, suit);
  legL.position.set(-0.14, 0.14, 0.10); legL.rotation.x = Math.PI / 2.2;
  const legR = new THREE.Mesh(legGeo, suit);
  legR.position.set(0.14, 0.14, 0.10); legR.rotation.x = Math.PI / 2.2;
  bodyPivot.add(legL, legR);

  // Torso + collar
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 8, 12), suit);
  torso.position.set(0, 0.48, 0); torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.16, 12), shirt);
  vest.position.set(0, 0.56, 0);
  bodyPivot.add(torso, vest);

  // Arms tied behind back + rope band
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.22, 6, 8);
  const armL = new THREE.Mesh(armGeo, suit);
  armL.position.set(-0.22, 0.46, 0.12); armL.rotation.set(0.55, 0, -0.35);
  const armR = new THREE.Mesh(armGeo, suit);
  armR.position.set(0.22, 0.46, 0.12); armR.rotation.set(0.55, 0, 0.35);
  const ropeRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 6, 14), rope);
  ropeRing.position.set(0, 0.40, 0.22);
  bodyPivot.add(armL, armR, ropeRing);

  // Expressive head
  const head = new THREE.Group();
  head.position.set(0, 0.92, -0.02);
  bodyPivot.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skin);
  skull.castShadow = true;
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), hair);
  hairCap.position.y = 0.04;
  const eyeGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const eL = new THREE.Mesh(eyeGeo, darkEye); eL.position.set(-0.085, 0.02, -0.21);
  const eR = new THREE.Mesh(eyeGeo, darkEye); eR.position.set(0.085, 0.02, -0.21);
  const gag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.04), shirt);
  gag.position.set(0, -0.08, -0.22);
  head.add(skull, hairCap, eL, eR, gag);

  // Glowing rescue floor ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.055, 8, 28), glowingMaterial(themeAccent, 0.85));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  root.add(ring);

  return { root, bodyPivot, head, ring };
}

