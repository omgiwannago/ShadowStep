import * as THREE from '../vendor/three.module.min.js';
import { clayMaterial, metalMaterial, glowingMaterial, iceCrystalMaterial, makeFloatingLabel } from './textures.js';
import {
  makeSculptedTorsoGeo,
  makeTaperedLimbGeo,
  makeSculptedHoodGeo,
  makeBeveledBoxGeo,
  makeLayeredPauldron,
  makeFacetedIceCrystalCluster,
  makeFlowingScarf,
  makeHornedOniMask,
  makeSculptedWeapon,
  makeEmissiveHaloSprite,
  makeContactShadow
} from './sculptedMeshes.js';

function makeAlertBadge() {
  const group = new THREE.Group();
  group.visible = false;
  const spSusp = makeFloatingLabel('?', 'rgba(30,20,6,0.95)', '#ffd166', '#f59e0b');
  spSusp.scale.set(0.82, 0.50, 1);
  const spAlert = makeFloatingLabel('!?', 'rgba(42,8,12,0.96)', '#ff6b78', '#ff2e44');
  spAlert.scale.set(0.95, 0.54, 1);
  const spSearch = makeFloatingLabel('⚠ HUNTING', 'rgba(42,16,8,0.96)', '#ff9f43', '#ff5a36');
  spSearch.scale.set(1.75, 0.48, 1);
  const spStun = makeFloatingLabel('⚡ STUNNED', 'rgba(10,24,40,0.95)', '#67e8f9', '#38bdf8');
  spStun.scale.set(1.75, 0.48, 1);
  const spFrozen = makeFloatingLabel('❄️ FROZEN', 'rgba(8,28,44,0.95)', '#bae6fd', '#38e8ff');
  spFrozen.scale.set(1.70, 0.48, 1);

  for (const sp of [spSusp, spAlert, spSearch, spStun, spFrozen]) sp.visible = false;
  group.add(spSusp, spAlert, spSearch, spStun, spFrozen);
  group.userData = { spSusp, spAlert, spSearch, spStun, spFrozen };
  return group;
}

export function setAlertBadgeState(badge, state) {
  if (!badge) return;
  const { spSusp, spAlert, spSearch, spStun, spFrozen } = badge.userData;
  if (state === 'none') { badge.visible = false; return; }
  badge.visible = true;
  spSusp.visible = (state === 'suspicious');
  spAlert.visible = (state === 'alert');
  spSearch.visible = (state === 'searching');
  spStun.visible = (state === 'stunned');
  spFrozen.visible = (state === 'frozen');
}

export function setNinjaExpression(rig, mode) {
  if (!rig?.visorSlit) return;
  if (mode === 'stealth') rig.visorSlit.scale.set(1.0, 0.58, 1.0);
  else if (mode === 'alert') rig.visorSlit.scale.set(1.18, 1.35, 1.0);
  else rig.visorSlit.scale.set(1.05, 0.92, 1.0);
}

// Helper: Build articulated 2-segment tapered limb (thigh+calf or upperArm+forearm)
function makeArticulatedLeg(suitMat, bootMat, glowMat, xOffset) {
  const hip = new THREE.Group();
  hip.position.set(xOffset, 0.54, 0);
  const thigh = new THREE.Mesh(makeTaperedLimbGeo(0.105, 0.095, 0.078, 0.28), suitMat);
  thigh.castShadow = true;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.set(0, -0.26, 0);
  const shin = new THREE.Mesh(makeTaperedLimbGeo(0.082, 0.076, 0.062, 0.28), bootMat);
  shin.castShadow = true;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.016, 6, 14), glowMat);
  strap.rotation.x = Math.PI / 2;
  strap.position.y = -0.09;
  const foot = new THREE.Mesh(makeBeveledBoxGeo(0.12, 0.08, 0.21, 0.025), bootMat);
  foot.position.set(0, -0.26, -0.045);
  knee.add(shin, strap, foot);
  hip.add(knee);
  return { hip, knee };
}

function makeArticulatedArm(suitMat, armorMat, glowMat, side) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.30, 1.12, 0);
  const upper = new THREE.Mesh(makeTaperedLimbGeo(0.088, 0.078, 0.066, 0.26), suitMat);
  upper.rotation.z = side * 0.14;
  upper.castShadow = true;
  shoulder.add(upper);

  const elbow = new THREE.Group();
  elbow.position.set(side * 0.035, -0.24, 0);
  const forearm = new THREE.Mesh(makeTaperedLimbGeo(0.072, 0.076, 0.056, 0.25), armorMat);
  forearm.rotation.x = 0.36;
  forearm.castShadow = true;
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.016, 6, 14), glowMat);
  cuff.rotation.x = Math.PI / 2 + 0.36;
  cuff.position.set(0, -0.18, -0.07);
  elbow.add(forearm, cuff);
  shoulder.add(elbow);

  const hand = new THREE.Group();
  hand.position.set(0, -0.23, -0.10);
  elbow.add(hand);
  return { shoulder, elbow, hand };
}

// =========================================================================
// ARTICULATED SCULPTED NINJA RIG (5 Distinct Skins + 4 Sculpted Weapons)
// =========================================================================

export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const weapon = loadout.weapon;
  const styleKey = skin.styleKey || 'baseShadow';

  const suitMat = clayMaterial(skin.primary, 0.64, 0.12);
  const armorMat = clayMaterial(skin.armor, 0.42, 0.38);
  const scarfMat = clayMaterial(skin.scarf, 0.56, 0.10, skin.glow, 0.16);
  const bootMat = clayMaterial(0x0c1018, 0.52, 0.22);
  const glowMat = glowingMaterial(elem.glowHex || skin.glow);
  const bladeMat = metalMaterial(0xdbe8f5, 0.18, 0.90);
  const handleMat = clayMaterial(0x161a24, 0.68, 0.2);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.54, 0.54, 0.62));

  // Glowing floor elemental ring + soft additive halo
  const auraSegs = elem.id === 'ice' ? 6 : (elem.id === 'thunder' ? 8 : 32);
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.50, 0.026, 8, auraSegs),
    glowingMaterial(elem.hex, 0.78)
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.04;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Articulated Legs (grounded cleanly at y = 0)
  const leftLegObj = makeArticulatedLeg(suitMat, bootMat, glowMat, -0.14);
  const rightLegObj = makeArticulatedLeg(suitMat, bootMat, glowMat, 0.14);
  bodyPivot.add(leftLegObj.hip, rightLegObj.hip);

  // Upper Body Breathing & Lean Pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  // Sculpted Lathe Torso
  const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.0, 1.0), suitMat);
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Layered Tactical Chest Armor + Waist Sash + Utility Pouches
  const chestPlate = new THREE.Mesh(makeBeveledBoxGeo(0.42, 0.30, 0.28, 0.055), armorMat);
  chestPlate.position.set(0, 0.44, -0.02);
  chestPlate.castShadow = true;
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.046, 8, 20), scarfMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.set(0, 0.16, 0);
  const buckle = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.08, 0.06, 0.02), glowMat);
  buckle.position.set(0, 0.16, -0.21);
  torsoPivot.add(chestPlate, sash, buckle);

  // Tactical hip pouches
  for (const s of [-1, 1]) {
    const pouch = new THREE.Mesh(makeBeveledBoxGeo(0.08, 0.11, 0.12, 0.02), armorMat);
    pouch.position.set(s * 0.22, 0.15, 0.04);
    torsoPivot.add(pouch);
  }

  // Sculpted Collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.056, 10, 22), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.69, 0);
  torsoPivot.add(collar);

  // Articulated Head + Sculpted Hood + Sharp Glowing Visor Slit
  const head = new THREE.Group();
  head.position.set(0, 0.90, 0);
  torsoPivot.add(head);

  const hood = new THREE.Mesh(makeSculptedHoodGeo(0.24), styleKey === 'voidArchon' ? armorMat : suitMat);
  hood.castShadow = true;
  head.add(hood);

  // Sculpted brow visor + sharp glowing eye slit
  const visorFrame = new THREE.Mesh(makeBeveledBoxGeo(0.30, 0.11, 0.12, 0.025), clayMaterial(0x0b0f17, 0.45, 0.35));
  visorFrame.position.set(0, 0.02, -0.20);
  const visorSlit = new THREE.Mesh(makeBeveledBoxGeo(0.22, 0.036, 0.04, 0.012), glowMat);
  visorSlit.position.set(0, 0.02, -0.255);
  const visorHalo = makeEmissiveHaloSprite(skin.glow, 0.58, 0.48);
  visorHalo.position.set(0, 0.02, -0.28);
  head.add(visorFrame, visorSlit, visorHalo);

  // Articulated Arms
  const leftArmObj = makeArticulatedArm(suitMat, armorMat, glowMat, -1);
  const rightArmObj = makeArticulatedArm(suitMat, armorMat, glowMat, 1);
  // Adjust shoulder Y relative to torsoPivot (torsoPivot is at y = 0.52)
  leftArmObj.shoulder.position.y = 0.60;
  rightArmObj.shoulder.position.y = 0.60;
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  // =========================================================================
  // 5 DISTINCT SILHOUETTE SKINS (Frost Spectre Contrast Fixed!)
  // =========================================================================
  let scarfRig = null;

  if (styleKey === 'frostSpectre') {
    // CONTRAST FIX: Dark obsidian bodysuit + layered FACETED ice-crystal pauldrons + hooded ice visor + flowing frost cape!
    const iceMat = iceCrystalMaterial(skin.crystal || 0x7dd3fc);
    for (const s of [-1, 1]) {
      const crystalPauldron = makeFacetedIceCrystalCluster(iceMat, armorMat, s);
      crystalPauldron.position.set(s * 0.31, 0.62, 0);
      torsoPivot.add(crystalPauldron);
    }
    // Sculpted overhanging ice-rimmed cowl brow
    const cowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 8, 18, Math.PI * 1.2), iceMat);
    cowlRim.position.set(0, 0.11, -0.06);
    cowlRim.rotation.set(0.55, 0, -Math.PI * 0.1);
    head.add(cowlRim);

    const chestCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), iceMat);
    chestCrystal.position.set(0, 0.46, -0.17);
    torsoPivot.add(chestCrystal);

    scarfRig = makeFlowingScarf(armorMat, iceMat, 0.88, 0.34);
    scarfRig.root.position.set(0, 0.64, 0.16);
    torsoPivot.add(scarfRig.root);
  } else if (styleKey === 'emberPyro') {
    // Horned Oni Mask + Layered Crimson Samurai Pauldrons + Scorched Ember Scarf
    const oniMask = makeHornedOniMask(armorMat, metalMaterial(0xe5b842, 0.25, 0.85), glowMat);
    head.add(oniMask);
    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(armorMat, glowMat, s);
      p.position.set(s * 0.32, 0.61, 0);
      torsoPivot.add(p);
    }
    const coreHalo = makeEmissiveHaloSprite(0xff5226, 0.65, 0.42);
    coreHalo.position.set(0, 0.44, -0.18);
    torsoPivot.add(coreHalo);

    scarfRig = makeFlowingScarf(scarfMat, glowMat, 0.84, 0.18);
    scarfRig.root.position.set(0, 0.66, 0.16);
    torsoPivot.add(scarfRig.root);
  } else if (styleKey === 'stormShaman') {
    // Spiked Storm Collar + Curved Electric Braid + Volt Pauldrons (100% grounded!)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(makeTaperedLimbGeo(0.032, 0.025, 0.005, 0.18), i % 2 === 0 ? glowMat : armorMat);
      spike.position.set(Math.cos(a) * 0.21, 0.72, Math.sin(a) * 0.21);
      spike.rotation.set(Math.sin(a) * 0.55 + Math.PI, 0, -Math.cos(a) * 0.55);
      torsoPivot.add(spike);
    }
    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(armorMat, glowMat, s);
      p.position.set(s * 0.32, 0.60, 0);
      torsoPivot.add(p);
    }
    // Curved segmented electric braid flowing from back of head!
    const braidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0.22),
      new THREE.Vector3(0.06, -0.18, 0.34),
      new THREE.Vector3(-0.04, -0.44, 0.40),
      new THREE.Vector3(0.02, -0.66, 0.46)
    ]);
    const braid = new THREE.Mesh(new THREE.TubeGeometry(braidCurve, 16, 0.042, 8, false), armorMat);
    const braidGlow = new THREE.Mesh(new THREE.TubeGeometry(braidCurve, 16, 0.018, 6, false), glowMat);
    head.add(braid, braidGlow);

    scarfRig = makeFlowingScarf(armorMat, glowMat, 0.76, 0.16);
    scarfRig.root.position.set(0, 0.66, 0.16);
    torsoPivot.add(scarfRig.root);
  } else if (styleKey === 'voidArchon') {
    // Alien Obsidian Exo-Helm + Floating Holographic Violet Mantle + Plasma Halo
    const exoRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 8, 24), glowMat);
    exoRing.position.set(0, 0.12, 0.26);
    head.add(exoRing);
    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(armorMat, scarfMat, s);
      p.position.set(s * 0.33, 0.62, 0);
      torsoPivot.add(p);
    }
    scarfRig = makeFlowingScarf(scarfMat, glowMat, 0.90, 0.36);
    scarfRig.root.position.set(0, 0.66, 0.17);
    torsoPivot.add(scarfRig.root);
  } else {
    // Base Shadow: Sleek dark matte bodysuit, sculpted hood peak, layered shoulder pads & glowing cyan scarf!
    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(armorMat, suitMat, s);
      p.scale.setScalar(0.84);
      p.position.set(s * 0.30, 0.59, 0);
      torsoPivot.add(p);
    }
    scarfRig = makeFlowingScarf(scarfMat, glowMat, 0.84, 0.17);
    scarfRig.root.position.set(0, 0.67, 0.16);
    torsoPivot.add(scarfRig.root);
  }

  // Sculpted Equipped Weapon in Right Hand (+ Offhand Dagger for Twin Daggers!)
  const weaponMesh = makeSculptedWeapon(weapon.id, bladeMat, glowMat, handleMat);
  rightArmObj.hand.add(weaponMesh);
  if (weapon.id === 'dualDaggers') {
    const offhand = makeSculptedWeapon('dualDaggers', bladeMat, glowMat, handleMat);
    leftArmObj.hand.add(offhand);
  }

  return {
    root,
    bodyPivot,
    torsoPivot,
    head,
    visorSlit,
    leftArm: leftArmObj.shoulder,
    rightArm: rightArmObj.shoulder,
    leftElbow: leftArmObj.elbow,
    rightElbow: rightArmObj.elbow,
    leftLeg: leftLegObj.hip,
    rightLeg: rightLegObj.hip,
    leftKnee: leftLegObj.knee,
    rightKnee: rightLegObj.knee,
    scarfSegments: scarfRig?.segments || [],
    aura
  };
}

// =========================================================================
// ARTICULATED BIOME-RESKINNED ENEMIES, ALIEN UNITS & 5 UNIQUE BOSSES!
// =========================================================================

export function makeEnemyRig(archetype, biome = 'corporate', bossStyle = 'warden') {
  if (archetype === 'detectorDrone') return makeDroneRig(biome);
  if (archetype === 'bossWarden') return makeBossRig(biome, bossStyle);
  if (archetype === 'eliteTracker' && (biome === 'jungle' || biome === 'academy')) {
    return makeCanineTrackerRig(biome);
  }

  const palettes = {
    corporate:  { suit: 0x2a3545, vest: 0x1a2230, accent: 0x38e8ff, visor: 0xff3b5c, skin: 0xdcb898 },
    jungle:     { suit: 0x243b2a, vest: 0x1c2b20, accent: 0x4cf59e, visor: 0xffb703, skin: 0xcfa482 },
    academy:    { suit: 0x252c44, vest: 0x181d2e, accent: 0xffd166, visor: 0x38e8ff, skin: 0xe0bc9c },
    industrial: { suit: 0x4a3126, vest: 0x262122, accent: 0xff7b38, visor: 0xffd166, skin: 0xd2ab8a },
    alien:      { suit: 0x1a1533, vest: 0x2a1f52, accent: 0xc04dff, visor: 0x4dff88, skin: 0x7692a6 }
  };
  const pal = palettes[biome] || palettes.corporate;

  const isHeavy = archetype === 'shieldGuard';
  const isVip = archetype === 'vipTarget';
  const isSound = archetype === 'soundSensorGuard';
  const isTracker = archetype === 'eliteTracker';
  const isAlien = biome === 'alien';

  const suitMat = clayMaterial(isVip ? 0x5c1828 : pal.suit, 0.62, isAlien ? 0.35 : 0.14);
  const vestMat = clayMaterial(isVip ? 0x21141c : pal.vest, 0.44, 0.42);
  const accentMat = glowingMaterial(isVip ? 0xffd647 : pal.accent);
  const visorMat = glowingMaterial(isSound ? 0x38e8ff : (isTracker ? 0xff9f43 : pal.visor));
  const bootMat = clayMaterial(0x10141e, 0.55, 0.25);
  const gunMat = metalMaterial(0x1e2633, 0.32, 0.78);

  const root = new THREE.Group();
  root.add(makeContactShadow(isHeavy ? 0.64 : 0.50, isHeavy ? 0.64 : 0.50, 0.60));

  const bodyPivot = new THREE.Group();
  const scale = isHeavy ? 1.18 : (isVip ? 1.06 : 1.0);
  bodyPivot.scale.set(scale, scale, scale);
  root.add(bodyPivot);

  const leftLegObj = makeArticulatedLeg(suitMat, bootMat, accentMat, -0.14);
  const rightLegObj = makeArticulatedLeg(suitMat, bootMat, accentMat, 0.14);
  bodyPivot.add(leftLegObj.hip, rightLegObj.hip);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(isHeavy ? 1.18 : 1.02, 1.0), suitMat);
  torso.castShadow = true;
  const vest = new THREE.Mesh(makeBeveledBoxGeo(isHeavy ? 0.52 : 0.44, 0.38, 0.32, 0.06), vestMat);
  vest.position.set(0, 0.42, 0);
  vest.castShadow = true;
  torsoPivot.add(torso, vest);

  // Armored shoulders for heavy / alien / tracker units
  if (isHeavy || isAlien || isTracker) {
    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(vestMat, accentMat, s);
      p.scale.setScalar(isHeavy ? 1.15 : 0.90);
      p.position.set(s * (isHeavy ? 0.36 : 0.30), 0.60, 0);
      torsoPivot.add(p);
    }
  }

  // Head & Biome Helmet / Alien Cranium
  const head = new THREE.Group();
  head.position.set(0, 0.90, 0);
  torsoPivot.add(head);

  if (isAlien) {
    // Sculpted elongated alien skull / exo-helmet (Grey Scout / Plasma Stalker / Carapace Brute)
    const helm = new THREE.Mesh(makeSculptedHoodGeo(isHeavy ? 0.28 : 0.25), isHeavy ? vestMat : clayMaterial(pal.skin, 0.52, 0.15));
    helm.scale.set(0.95, 1.14, 1.18);
    helm.castShadow = true;
    const bioVisor = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.10, 0.12, 0.03), visorMat);
    bioVisor.position.set(0, 0.02, -0.22);
    head.add(helm, bioVisor);
    if (archetype === 'laserSniper') {
      // Plasma Stalker rear motion sensor ring!
      const rearSensor = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 6, 18), glowingMaterial(0xff52c8, 0.92));
      rearSensor.position.set(0, 0.08, 0.24);
      head.add(rearSensor);
    }
  } else {
    const skull = new THREE.Mesh(makeSculptedHoodGeo(0.23), clayMaterial(pal.skin, 0.68, 0.05));
    skull.castShadow = true;
    const helm = new THREE.Mesh(makeBeveledBoxGeo(0.42, 0.22, 0.44, 0.08), isVip ? clayMaterial(0x181c28, 0.4, 0.3) : vestMat);
    helm.position.set(0, 0.14, 0.01);
    const visor = new THREE.Mesh(makeBeveledBoxGeo(0.30, 0.08, 0.10, 0.025), visorMat);
    visor.position.set(0, 0.03, -0.20);
    head.add(skull, helm, visor);
  }

  // Acoustic Sound-Sensor Guard: glowing ear-dish antenna + floor hearing ring!
  let acousticRing = null;
  if (isSound) {
    for (const s of [-1, 1]) {
      const dish = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 14), accentMat);
      dish.rotation.y = Math.PI / 2;
      dish.position.set(s * 0.26, 0.05, 0);
      head.add(dish);
    }
    acousticRing = new THREE.Mesh(
      new THREE.RingGeometry(4.45, 4.62, 36),
      glowingMaterial(0x38e8ff, 0.32)
    );
    acousticRing.rotation.x = -Math.PI / 2;
    acousticRing.position.y = 0.05;
    root.add(acousticRing);
  }

  // Articulated Arms + Weapon
  const leftArmObj = makeArticulatedArm(suitMat, vestMat, accentMat, -1);
  const rightArmObj = makeArticulatedArm(suitMat, vestMat, accentMat, 1);
  leftArmObj.shoulder.position.y = 0.60;
  rightArmObj.shoulder.position.y = 0.60;
  rightArmObj.shoulder.rotation.x = 0.65;
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  // Sculpted rifle / plasma carbine
  const rifle = new THREE.Mesh(makeBeveledBoxGeo(0.08, 0.12, archetype === 'laserSniper' ? 1.05 : 0.68, 0.02), gunMat);
  rifle.position.set(0, -0.02, -0.28);
  const muzzle = new THREE.Mesh(makeBeveledBoxGeo(0.05, 0.05, 0.12, 0.015), visorMat);
  muzzle.position.set(0, 0.01, archetype === 'laserSniper' ? -0.82 : -0.62);
  rightArmObj.hand.add(rifle, muzzle);

  // Heavy Riot Shield / Alien Carapace Exoskeleton Shield (immune from front!)
  let shieldMesh = null;
  if (isHeavy) {
    const shGroup = new THREE.Group();
    const shColor = isAlien ? 0x3b1f6e : 0x1e293b;
    const plate = new THREE.Mesh(makeBeveledBoxGeo(0.84, 1.06, 0.10, 0.04), clayMaterial(shColor, 0.38, 0.55));
    const slot = new THREE.Mesh(makeBeveledBoxGeo(0.56, 0.14, 0.12, 0.02), glowingMaterial(isAlien ? 0x4dff88 : 0x38e8ff, 0.85));
    slot.position.y = 0.24;
    shGroup.add(plate, slot);
    shGroup.position.set(-0.24, 0.36, -0.46);
    torsoPivot.add(shGroup);
    shieldMesh = shGroup;
  }

  // VIP Target golden crown marker
  if (isVip) {
    const vipLbl = makeFloatingLabel('🎯 VIP TARGET', 'rgba(46,12,18,0.95)', '#ffd647', '#ff3b5c');
    vipLbl.position.set(0, 2.35, 0);
    bodyPivot.add(vipLbl);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.98, 0);
  bodyPivot.add(alertBadge);

  return {
    root,
    bodyPivot,
    torsoPivot,
    head,
    leftArm: leftArmObj.shoulder,
    rightArm: rightArmObj.shoulder,
    leftLeg: leftLegObj.hip,
    rightLeg: rightLegObj.hip,
    leftKnee: leftLegObj.knee,
    rightKnee: rightLegObj.knee,
    shieldMesh,
    acousticRing,
    alertBadge
  };
}

// Quadruped Tracking Hound / Campus Patrol Canine (Biome 2 & 3 Elite Tracker)
function makeCanineTrackerRig(biome) {
  const root = new THREE.Group();
  root.add(makeContactShadow(0.58, 0.44, 0.58));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const fur = clayMaterial(biome === 'jungle' ? 0x3b2d22 : 0x222630, 0.78, 0.06);
  const collar = glowingMaterial(0xff9f43);
  const torso = new THREE.Mesh(makeBeveledBoxGeo(0.42, 0.34, 0.86, 0.12), fur);
  torso.position.set(0, 0.54, 0);
  torso.castShadow = true;

  const head = new THREE.Group();
  head.position.set(0, 0.70, -0.48);
  const snout = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.24, 0.36, 0.08), fur);
  const eyes = new THREE.Mesh(makeBeveledBoxGeo(0.22, 0.055, 0.06, 0.02), collar);
  eyes.position.set(0, 0.04, -0.17);
  head.add(snout, eyes);

  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 6, 16), collar);
  collarRing.position.set(0, 0.62, -0.32);

  const legGeo = makeTaperedLimbGeo(0.065, 0.055, 0.042, 0.44);
  const fl = new THREE.Mesh(legGeo, fur); fl.position.set(-0.15, 0.46, -0.28);
  const fr = new THREE.Mesh(legGeo, fur); fr.position.set(0.15, 0.46, -0.28);
  const bl = new THREE.Mesh(legGeo, fur); bl.position.set(-0.15, 0.46, 0.28);
  const br = new THREE.Mesh(legGeo, fur); br.position.set(0.15, 0.46, 0.28);
  bodyPivot.add(torso, head, collarRing, fl, fr, bl, br);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.48, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot: bodyPivot, head, leftLeg: fl, rightLeg: fr, leftArm: bl, rightArm: br, alertBadge };
}

// Biome-Reskinned Surveillance Drone / Falcon Drone / Security Cart / Crawler Bot / Tentacled Orbital Eye!
function makeDroneRig(biome) {
  const root = new THREE.Group();
  root.add(makeContactShadow(0.56, 0.56, 0.42));
  const bodyPivot = new THREE.Group();
  const isGround = biome === 'academy' || biome === 'industrial';
  bodyPivot.position.y = isGround ? 0.55 : 1.68;
  root.add(bodyPivot);

  const rotors = [];
  let eyeColor = 0xff3b5c;

  if (biome === 'alien') {
    // ORBITAL EYE: Floating Obsidian Sphere + Glowing Violet Iris + 6 Sculpted Trailing Tentacles!
    eyeColor = 0xc04dff;
    const shell = new THREE.Mesh(makeSculptedHoodGeo(0.38), metalMaterial(0x16102b, 0.22, 0.78));
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), glowingMaterial(0xc04dff));
    iris.position.set(0, 0, -0.32);
    const halo = makeEmissiveHaloSprite(0xc04dff, 1.35, 0.60);
    halo.position.set(0, 0, -0.36);
    bodyPivot.add(shell, iris, halo);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.22, -0.18, Math.sin(a) * 0.22),
        new THREE.Vector3(Math.cos(a) * 0.34, -0.58, Math.sin(a) * 0.34),
        new THREE.Vector3(Math.cos(a) * 0.18, -0.96, Math.sin(a) * 0.18)
      ]);
      const tent = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.036, 6, false), clayMaterial(0x281b4d, 0.42, 0.45));
      bodyPivot.add(tent);
      rotors.push(tent);
    }
  } else if (biome === 'jungle') {
    // MECHANICAL SCOUT FALCON: Sleek swept sculpted metallic wings!
    eyeColor = 0xffb703;
    const body = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.22, 0.72, 0.08), metalMaterial(0x2d3f32, 0.34, 0.72));
    const eye = new THREE.Mesh(makeBeveledBoxGeo(0.22, 0.08, 0.10, 0.02), glowingMaterial(eyeColor));
    eye.position.set(0, 0.02, -0.36);
    bodyPivot.add(body, eye);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(makeBeveledBoxGeo(0.76, 0.05, 0.34, 0.02), metalMaterial(0x3f5745, 0.3, 0.78));
      wing.position.set(s * 0.46, 0.04, 0.04);
      wing.rotation.z = s * 0.16;
      bodyPivot.add(wing);
    }
  } else if (biome === 'industrial') {
    // MULTI-LEGGED CRAWLER BOT: Armored hex chassis + 6 articulated industrial spider legs!
    eyeColor = 0xff7b38;
    const hull = new THREE.Mesh(makeBeveledBoxGeo(0.62, 0.30, 0.62, 0.10), metalMaterial(0x4a3428, 0.38, 0.76));
    const optic = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), glowingMaterial(eyeColor));
    optic.position.set(0, 0.04, -0.30);
    bodyPivot.add(hull, optic);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const leg = new THREE.Mesh(makeTaperedLimbGeo(0.055, 0.045, 0.025, 0.64), metalMaterial(0x262224));
      leg.position.set(Math.cos(a) * 0.34, -0.02, Math.sin(a) * 0.34);
      leg.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
      bodyPivot.add(leg);
    }
  } else {
    // Corporate Surveillance Quadcopter / Academy Security Cart
    eyeColor = biome === 'academy' ? 0xffd166 : 0x38e8ff;
    const chassis = new THREE.Mesh(makeBeveledBoxGeo(0.56, 0.24, 0.56, 0.08), metalMaterial(0x253042, 0.30, 0.78));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), glowingMaterial(eyeColor));
    eye.position.set(0, -0.02, -0.28);
    const halo = makeEmissiveHaloSprite(eyeColor, 0.9, 0.52);
    halo.position.set(0, -0.02, -0.32);
    bodyPivot.add(chassis, eye, halo);
    if (!isGround) {
      for (const [ax, az] of [[-0.44, -0.44], [0.44, -0.44], [-0.44, 0.44], [0.44, 0.44]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 16), metalMaterial(0x3a4a5e));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(ax, 0.06, az);
        const blade = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.015, 0.05, 0.005), glowingMaterial(eyeColor, 0.7));
        blade.position.set(ax, 0.08, az);
        bodyPivot.add(ring, blade);
        rotors.push(blade);
      }
    }
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 0.78, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot: bodyPivot, rotors, isGroundDrone: isGround, alertBadge };
}

// 5 UNIQUE FINAL BOSSES (Including Contract 5's THE ARCHON COMMANDER with Rotating Shield Dome!)
function makeBossRig(biome, bossStyle) {
  const isArchon = biome === 'alien' || bossStyle === 'archon';
  const cfg = {
    warden: { armor: 0x1a2232, trim: 0x38e8ff, core: 0xff3b5c, shield: 0x38e8ff },
    hunter: { armor: 0x1e3326, trim: 0xffb703, core: 0x4cf59e, shield: 0x4cf59e },
    magma:  { armor: 0x331914, trim: 0xff9f43, core: 0xff4d26, shield: 0xff6b38 },
    archon: { armor: 0x120b26, trim: 0x4dff88, core: 0xc04dff, shield: 0xc04dff }
  }[bossStyle] || { armor: 0x1a2232, trim: 0x38e8ff, core: 0xff3b5c, shield: 0x38e8ff };

  const armorMat = clayMaterial(cfg.armor, 0.36, 0.62);
  const trimMat = metalMaterial(cfg.trim, 0.25, 0.85);
  const coreMat = glowingMaterial(cfg.core);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.92, 0.92, 0.68));
  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.042, 8, isArchon ? 6 : 28), glowingMaterial(cfg.core, 0.85));
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.05;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.38);
  root.add(bodyPivot);

  const leftLegObj = makeArticulatedLeg(armorMat, armorMat, coreMat, -0.17);
  const rightLegObj = makeArticulatedLeg(armorMat, armorMat, coreMat, 0.17);
  bodyPivot.add(leftLegObj.hip, rightLegObj.hip);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.26, 1.08), armorMat);
  torso.castShadow = true;
  const backCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), coreMat);
  backCore.position.set(0, 0.48, 0.28);
  const coreHalo = makeEmissiveHaloSprite(cfg.core, 1.25, 0.62);
  coreHalo.position.set(0, 0.48, 0.32);
  torsoPivot.add(torso, backCore, coreHalo);

  for (const s of [-1, 1]) {
    const p = makeLayeredPauldron(armorMat, trimMat, s);
    p.scale.setScalar(1.28);
    p.position.set(s * 0.40, 0.64, 0);
    torsoPivot.add(p);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.96, 0);
  torsoPivot.add(head);
  const helm = new THREE.Mesh(makeSculptedHoodGeo(0.28), armorMat);
  const visor = new THREE.Mesh(makeBeveledBoxGeo(0.36, 0.09, 0.12, 0.03), coreMat);
  visor.position.set(0, 0.02, -0.24);
  head.add(helm, visor);

  if (isArchon) {
    // Archon Commander Crown Fins + Floating Alien Ring!
    const archonRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 8, 6), coreMat);
    archonRing.position.set(0, 0.16, 0.26);
    head.add(archonRing);
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(makeBeveledBoxGeo(0.08, 0.48, 0.16, 0.02), trimMat);
      fin.position.set(s * 0.24, 0.26, -0.02);
      fin.rotation.z = -s * 0.35;
      head.add(fin);
    }
  } else {
    const horns = makeHornedOniMask(armorMat, trimMat, coreMat);
    head.add(horns);
  }

  const leftArmObj = makeArticulatedArm(armorMat, armorMat, coreMat, -1);
  const rightArmObj = makeArticulatedArm(armorMat, armorMat, coreMat, 1);
  leftArmObj.shoulder.position.set(-0.42, 0.62, 0);
  rightArmObj.shoulder.position.set(0.42, 0.62, 0);
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  // Shield: Rotating Translucent Hexagonal Energy Dome for Archon Commander, Heavy Front Shield for others!
  let shieldMesh = null;
  if (isArchon) {
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 1),
      new THREE.MeshBasicMaterial({ color: cfg.shield, transparent: true, opacity: 0.24, wireframe: true })
    );
    dome.position.set(0, 0.85, 0);
    const domeCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.14, 1),
      glowingMaterial(cfg.shield, 0.14)
    );
    domeCore.position.set(0, 0.85, 0);
    const domeGroup = new THREE.Group();
    domeGroup.add(dome, domeCore);
    bodyPivot.add(domeGroup);
    shieldMesh = domeGroup;
  } else {
    shieldMesh = new THREE.Mesh(makeBeveledBoxGeo(0.96, 1.08, 0.09, 0.04), glowingMaterial(cfg.shield, 0.44));
    shieldMesh.position.set(0, 0.78, -0.62);
    bodyPivot.add(shieldMesh);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.08, 0);
  bodyPivot.add(alertBadge);

  return {
    root,
    bodyPivot,
    torsoPivot,
    head,
    leftArm: leftArmObj.shoulder,
    rightArm: rightArmObj.shoulder,
    leftLeg: leftLegObj.hip,
    rightLeg: rightLegObj.hip,
    shieldMesh,
    isArchonDome: isArchon,
    alertBadge
  };
}

// =========================================================================
// ARTICULATED HOSTAGE / ABDUCTED CREW RIG (Supports Live Escort Chain!)
// =========================================================================

export function makeHostageRig(biome = 'corporate') {
  const isAlienCrew = biome === 'alien';
  const suitMat = clayMaterial(isAlienCrew ? 0x2563eb : 0xeab308, 0.65, 0.12);
  const accentMat = glowingMaterial(isAlienCrew ? 0x4dff88 : 0x38f59e);
  const skinMat = clayMaterial(0xe6be9a, 0.72, 0.05);
  const bootMat = clayMaterial(0x161b26, 0.6, 0.2);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.42, 0.42, 0.50));

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(0.88);
  root.add(bodyPivot);

  const leftLegObj = makeArticulatedLeg(suitMat, bootMat, accentMat, -0.12);
  const rightLegObj = makeArticulatedLeg(suitMat, bootMat, accentMat, 0.12);
  bodyPivot.add(leftLegObj.hip, rightLegObj.hip);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(0.92, 0.96), suitMat);
  torso.castShadow = true;
  torsoPivot.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.88, 0);
  torsoPivot.add(head);
  const skull = new THREE.Mesh(makeSculptedHoodGeo(0.22), skinMat);
  skull.castShadow = true;
  const hair = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.16, 0.38, 0.08), clayMaterial(isAlienCrew ? 0xf8fafc : 0x241d2c, 0.75));
  hair.position.set(0, 0.14, 0.02);
  head.add(skull, hair);

  const leftArmObj = makeArticulatedArm(suitMat, suitMat, accentMat, -1);
  const rightArmObj = makeArticulatedArm(suitMat, suitMat, accentMat, 1);
  leftArmObj.shoulder.position.y = 0.58;
  rightArmObj.shoulder.position.y = 0.58;
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.048, 8, 28), glowingMaterial(0x38f59e, 0.85));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  root.add(ring);

  return {
    root,
    bodyPivot,
    torsoPivot,
    head,
    leftArm: leftArmObj.shoulder,
    rightArm: rightArmObj.shoulder,
    leftLeg: leftLegObj.hip,
    rightLeg: rightLegObj.hip,
    ring
  };
}

// =========================================================================
// SEPARATED LOBBY / LOADOUT PEDESTAL RENDERER (Grounded, Rim-Lit, Live Swap)
// =========================================================================

export class LobbyPedestalRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    this.camera.position.set(0, 1.48, 4.30);
    this.camera.lookAt(0, 0.90, 0);

    // Nocturnal studio lighting with crisp rim light so Frost Spectre & dark suits pop!
    this.scene.add(new THREE.AmbientLight(0x526b94, 0.95));
    const key = new THREE.DirectionalLight(0xe6f0ff, 1.95);
    key.position.set(2.4, 4.5, 3.6);
    this.scene.add(key);

    this.rimLight = new THREE.PointLight(0x38f2ff, 5.2, 10);
    this.rimLight.position.set(-2.0, 2.2, -1.9);
    this.scene.add(this.rimLight);

    const fill = new THREE.PointLight(0x6366f1, 1.8, 8);
    fill.position.set(2.2, 1.2, -1.5);
    this.scene.add(fill);

    // Grounded beveled obsidian pedestal + glowing trim ring
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.18, 0.18, 32), metalMaterial(0x141b28, 0.30, 0.82));
    base.position.y = -0.09;
    this.pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.025, 8, 36), glowingMaterial(0x38f2ff, 0.9));
    this.pedestalRing.rotation.x = Math.PI / 2;
    this.pedestalRing.position.y = 0.005;
    this.scene.add(base, this.pedestalRing);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);
    this.currentRig = null;
    this.t = 0;

    this.active = true;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  setLoadout(loadout) {
    this.turntable.clear();
    const rig = makeNinjaRig(loadout);
    rig.root.rotation.y = Math.PI;
    this.turntable.add(rig.root);
    this.currentRig = rig;
    const hex = loadout.element.hex;
    this.rimLight.color.setHex(hex);
    this.pedestalRing.material.color.setHex(hex);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      this.renderer.setSize(rect.width, rect.height, false);
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    if (!this.active) return;
    this.resize();
    this.t += 0.016;
    this.turntable.rotation.y += 0.010;
    // Smooth idle breathing & scarf flow on the pedestal!
    if (this.currentRig) {
      this.currentRig.torsoPivot.position.y = 0.52 + Math.sin(this.t * 2.6) * 0.018;
      this.currentRig.scarfSegments.forEach((seg, idx) => {
        seg.rotation.x = Math.sin(this.t * 3.2 - idx * 0.7) * 0.14;
      });
    }
    this.renderer.render(this.scene, this.camera);
  }
}
