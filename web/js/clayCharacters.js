import * as THREE from '../vendor/three.module.min.js';
import { clayMaterial, metalMaterial, glowingMaterial, walnutWoodMaterial, makeFloatingLabel } from './textures.js';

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
    // focus (default crisp angled ninja eyes)
    lEye.scale.set(1.25, 0.72, 0.7);
    rEye.scale.set(1.25, 0.72, 0.7);
  }
}

// Protagonist Ninja Rig modeled directly after the Shadow Step Reference Sheet:
// - Athletic sleek hooded shadow-ninja silhouette (Midnight Navy #0F172A base)
// - Full elemental outfit transformations:
//   * Fire  -> Ember / Pyro Blade (#FF3E00): horned Oni visor, fiery torn sash & blazing scarf, magma cuffs
//   * Water -> Base Shadow / Cyber Cyan (#00F0FF): midnight stealth suit, flowing cyber-cyan scarf & glowing cyan blades
//   * Ice   -> Frost Spectre (#70E0FF): frost-white & glacial armor plates, spiked crystalline pauldrons, icy cloak
//   * Thunder -> Storm Shaman (#FFE600): dark storm coat with Volt Yellow lapels & chevrons, horned mask, braided tails
export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const elemLv = loadout.elementLevel || 1;
  const weapon = loadout.weapon;

  const palettes = {
    water: {
      suit: skin.id === 'midnightClay' ? 0x0f172a : skin.primary,
      armor: 0x1e293b,
      scarf: 0x00d8e8,
      glow: 0x00f0ff,
      trim: 0x00f0ff
    },
    fire: {
      suit: 0x1c1718,
      armor: 0x2b2020,
      scarf: 0xd93016,
      glow: 0xff3e00,
      trim: 0xff7b29
    },
    ice: {
      suit: 0xd8ecf7,
      armor: 0x9ed4ee,
      scarf: 0xb8e6fa,
      glow: 0x70e0ff,
      trim: 0xeaf8ff
    },
    thunder: {
      suit: 0x1d1630,
      armor: 0x2b2144,
      scarf: 0xffe600,
      glow: 0xffe600,
      trim: 0xffd000
    }
  };
  const pal = palettes[elem.id] || palettes.water;

  const suitMat = clayMaterial(pal.suit, 0.68, 0.08);
  const armorMat = clayMaterial(pal.armor, 0.52, 0.22);
  const scarfMat = clayMaterial(pal.scarf, 0.62, 0.06);
  const glowMat = glowingMaterial(pal.glow);
  const maskMat = clayMaterial(elem.id === 'ice' ? 0x8ecae6 : 0x141b29, 0.55, 0.12);
  const bootMat = clayMaterial(0x0d111a, 0.58, 0.15);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.46));

  // Clean Cyber/Elemental Floor Ring
  const auraSegs = elem.id === 'ice' ? 6 : (elem.id === 'thunder' ? 8 : 32);
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.48, 0.028, 8, auraSegs),
    glowingMaterial(pal.glow, 0.72)
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.05;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Orbiting Elemental Energy Orbs unlocked at Upgrade Lv 2+ (1 at Lv 2-3, 2 at Lv 4-5)
  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 1.05;
  const orbCount = elemLv >= 4 ? 2 : (elemLv >= 2 ? 1 : 0);
  for (let i = 0; i < orbCount; i++) {
    const a = (i / Math.max(1, orbCount)) * Math.PI * 2;
    const orbGeo = elem.id === 'ice'
      ? new THREE.OctahedronGeometry(0.10, 0)
      : new THREE.SphereGeometry(0.085, 10, 10);
    const orb = new THREE.Mesh(orbGeo, glowMat);
    orb.position.set(Math.cos(a) * 0.60, Math.sin(a) * 0.08, Math.sin(a) * 0.60);
    orbitGroup.add(orb);
  }
  bodyPivot.add(orbitGroup);

  // Athletic Legs + Shin Guards
  const makeLeg = (x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.50, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.20, 8, 12), suitMat);
    thigh.position.y = -0.10;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.22, 8, 12), bootMat);
    shin.position.y = -0.34;
    shin.castShadow = true;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.022, 6, 14), glowMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = -0.26;
    leg.add(thigh, shin, strap);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyPivot.add(leftLeg, rightLeg);

  // Athletic V-Tapered Ninja Torso + Chest Armor + Utility Belt
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.20, 0.56, 14), suitMat);
  torso.position.set(0, 0.82, 0);
  torso.scale.set(1.06, 1.0, 0.78);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Crossed Shinobi Vest Lapels
  const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.08), armorMat);
  lapelL.position.set(-0.08, 0.84, -0.19);
  lapelL.rotation.z = 0.26;
  const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.08), armorMat);
  lapelR.position.set(0.08, 0.84, -0.19);
  lapelR.rotation.z = -0.26;
  bodyPivot.add(lapelL, lapelR);

  // Waist Sash + Glowing Buckle
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 20), scarfMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.set(0, 0.58, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.06), glowMat);
  buckle.position.set(0, 0.58, -0.24);
  bodyPivot.add(sash, buckle);

  // Wrapped Flowing Scarf Collar + Dynamic Swept Twin Scarf Ribbons!
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.072, 10, 22), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.10, 0);
  bodyPivot.add(collar);

  const ribbonMat = elem.id === 'fire' ? glowMat : scarfMat;
  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.58), ribbonMat);
  tail1.position.set(-0.10, 1.06, 0.36);
  tail1.rotation.set(0.26, -0.22, 0.14);
  const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.48), elem.id === 'thunder' ? glowMat : scarfMat);
  tail2.position.set(0.12, 1.00, 0.32);
  tail2.rotation.set(0.38, 0.28, -0.18);
  bodyPivot.add(tail1, tail2);

  // Sleek Hooded Ninja Head & Angular Faceplate Mask (Matches Master Avatar Icon!)
  const head = new THREE.Group();
  head.position.set(0, 1.36, 0);
  bodyPivot.add(head);

  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 16), suitMat);
  hood.scale.set(0.96, 1.06, 1.04);
  hood.castShadow = true;
  head.add(hood);

  // Pointed Hood Peak at top-back
  const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 12), suitMat);
  hoodPeak.position.set(0, 0.16, 0.10);
  hoodPeak.rotation.x = -0.58;
  head.add(hoodPeak);

  // Angular Dark Faceplate Mask
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.18), maskMat);
  mask.position.set(0, -0.04, -0.19);
  head.add(mask);

  // Forehead Armor Plate
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.12), armorMat);
  brow.position.set(0, 0.11, -0.22);
  brow.rotation.x = 0.22;
  head.add(brow);

  // Glowing Piercing Angled Ninja Eyes (Left & Right slanted inward like reference sheet!)
  const eyeGeo = new THREE.BoxGeometry(0.095, 0.045, 0.04);
  const lEye = new THREE.Mesh(eyeGeo, glowMat);
  lEye.position.set(-0.088, 0.02, -0.275);
  lEye.rotation.z = -0.22;
  const rEye = new THREE.Mesh(eyeGeo, glowMat);
  rEye.position.set(0.088, 0.02, -0.275);
  rEye.rotation.z = 0.22;
  head.add(lEye, rEye);

  // ELEMENT-SPECIFIC PROGRESSION SKIN DETAILS (Directly matching Reference Sheet!)
  if (elem.id === 'fire') {
    // Ember / Pyro Blade: Curved Glowing Horns + Torn Flame Waist Coat + Blazing Shoulder Flame Spikes
    const hornGeo = new THREE.ConeGeometry(0.055, 0.30, 8);
    const hL = new THREE.Mesh(hornGeo, glowMat);
    hL.position.set(-0.15, 0.26, -0.10); hL.rotation.set(-0.20, 0, 0.35);
    const hR = new THREE.Mesh(hornGeo, glowMat);
    hR.position.set(0.15, 0.26, -0.10); hR.rotation.set(-0.20, 0, -0.35);
    head.add(hL, hR);

    // Torn ember waist tassets
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.32, 8, 1, true), scarfMat);
    skirt.position.set(0, 0.44, 0);
    bodyPivot.add(skirt);
  } else if (elem.id === 'ice') {
    // Frost Spectre: Glacial Spiked Pauldrons + Layered Ice Armor + Flowing Frost Cape!
    const iceCrystal = new THREE.MeshStandardMaterial({
      color: 0xb8f0ff,
      emissive: 0x38c2f0,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.25
    });
    const pL = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 5), iceCrystal);
    pL.position.set(-0.34, 1.04, 0); pL.rotation.z = 0.68;
    const pR = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 5), iceCrystal);
    pR.position.set(0.34, 1.04, 0); pR.rotation.z = -0.68;
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.05), iceCrystal);
    cape.position.set(0, 0.68, 0.25);
    cape.rotation.x = 0.22;
    bodyPivot.add(pL, pR, cape);
  } else if (elem.id === 'thunder') {
    // Storm Shaman: High Volt-Yellow Trench Coat Collar + Lightning Coat Tails + Horned Volt Crown!
    const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.36, 0.44, 10, 1, true), suitMat);
    coatSkirt.position.set(0, 0.42, 0);
    const coatTrim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 6, 12), glowMat);
    coatTrim.rotation.x = Math.PI / 2;
    coatTrim.position.set(0, 0.22, 0);
    // High spiked collar lapels
    const colL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 0.18), glowMat);
    colL.position.set(-0.22, 1.18, -0.02); colL.rotation.z = 0.28;
    const colR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 0.18), glowMat);
    colR.position.set(0.22, 1.18, -0.02); colR.rotation.z = -0.28;
    bodyPivot.add(coatSkirt, coatTrim, colL, colR);

    const vHornL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 4), glowMat);
    vHornL.position.set(-0.18, 0.25, -0.08); vHornL.rotation.z = 0.48;
    const vHornR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 4), glowMat);
    vHornR.position.set(0.18, 0.25, -0.08); vHornR.rotation.z = -0.48;
    head.add(vHornL, vHornR);
  } else {
    // Base Shadow / Cyber Cyan: Clean armored pauldrons
    const pGeo = new THREE.SphereGeometry(0.13, 10, 10);
    const pL = new THREE.Mesh(pGeo, armorMat); pL.position.set(-0.31, 1.02, 0); pL.scale.set(1.1, 0.72, 1.0);
    const pR = new THREE.Mesh(pGeo, armorMat); pR.position.set(0.31, 1.02, 0); pR.scale.set(1.1, 0.72, 1.0);
    bodyPivot.add(pL, pR);
  }

  // Athletic Arms + Armored Gauntlets
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 0.98, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 8, 10), suitMat);
    upper.position.set(0, -0.10, -0.04);
    upper.rotation.set(0.32, 0, -side * 0.15);
    const bracer = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.18, 8, 10), armorMat);
    bracer.position.set(side * 0.02, -0.26, -0.12);
    bracer.rotation.set(0.55, 0, -side * 0.10);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.024, 6, 14), glowMat);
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

  attachWeapon(weapon.id, pal.glow, weaponMount, leftArm);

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

function attachWeapon(weaponId, elemHex, rightMount, leftArm) {
  const steel = metalMaterial(0xdbe5f0, 0.18, 0.88);
  const handle = clayMaterial(0x181c26);
  const glow = glowingMaterial(elemHex);

  if (weaponId === 'katana') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 10), handle);
    hilt.rotation.x = Math.PI / 2.2;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 12), glow);
    guard.position.set(0, 0.02, -0.12);
    guard.rotation.x = Math.PI / 2.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.056, 0.94), steel);
    blade.position.set(0, 0.06, -0.56);
    blade.rotation.x = -0.07;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.92), glow);
    edge.position.set(0, 0.042, -0.56);
    edge.rotation.x = -0.07;
    rightMount.add(hilt, guard, blade, edge);
  } else if (weaponId === 'dualDaggers') {
    const makeBlade = () => {
      const g = new THREE.Group();
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.18, 8), handle);
      hilt.rotation.x = Math.PI / 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.052, 0.64), glow);
      blade.position.set(0, 0, -0.38);
      g.add(hilt, blade);
      return g;
    };
    rightMount.add(makeBlade());
    const lm = new THREE.Group();
    lm.position.set(-0.02, -0.34, -0.22);
    lm.add(makeBlade());
    leftArm.add(lm);
  } else if (weaponId === 'kunaiBlade') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 16), glow);
    ring.position.set(0, 0, 0.14);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.20, 8), handle);
    grip.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.62, 4), steel);
    head.position.set(0, 0, -0.38);
    head.rotation.x = -Math.PI / 2;
    head.scale.set(1.0, 1.0, 0.35);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.064, 0.26, 4), glow);
    tip.position.set(0, 0, -0.58);
    tip.rotation.x = -Math.PI / 2;
    rightMount.add(ring, grip, head, tip);
  } else if (weaponId === 'staff') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1.58, 10), walnutWoodMaterial());
    pole.position.set(0, 0.06, -0.22);
    pole.rotation.set(Math.PI / 2.6, 0, 0.16);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.24, 10), glow);
    capT.position.y = 0.72;
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.24, 10), glow);
    capB.position.y = -0.72;
    pole.add(capT, capB);
    rightMount.add(pole);
  }
}

export function makeEnemyRig(archetype) {
  if (archetype === 'detectorDrone') return makeQuadcopterDroneRig();
  if (archetype === 'bossWarden') return makeBossRig();

  const configs = {
    patrolGuard: { suit: 0x4b5c49, vest: 0x3b4856, beret: 0xc2363c, scale: [1.06, 0.98, 0.96] },
    laserSniper: { suit: 0x495944, vest: 0x2e3638, beret: 0xd6363c, scale: [0.96, 1.0, 0.92] },
    shieldGuard: { suit: 0x3c4554, vest: 0x272f3d, beret: 0xf09c2b, scale: [1.22, 1.04, 1.06] }
  };
  const cfg = configs[archetype] || configs.patrolGuard;
  const suitMat = clayMaterial(cfg.suit, 0.74);
  const vestMat = clayMaterial(cfg.vest, 0.70);
  const beretMat = clayMaterial(cfg.beret, 0.72);
  const faceMat = clayMaterial(0xecc4a4, 0.72);
  const bootMat = clayMaterial(0x28262b, 0.65);
  const eyeMat = clayMaterial(0x181a20, 0.25);

  const root = new THREE.Group();
  root.add(makeShadowDisc(archetype === 'shieldGuard' ? 0.56 : 0.46));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const legGeo = new THREE.CapsuleGeometry(0.135, 0.22, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, bootMat);
  leftLeg.position.set(-0.17, 0.22, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, bootMat);
  rightLeg.position.set(0.17, 0.22, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.30, 10, 14), suitMat);
  torso.position.set(0, 0.68, 0);
  torso.scale.set(...cfg.scale);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.44), vestMat);
  vest.position.set(0, 0.70, 0);
  bodyPivot.add(vest);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.048, 8, 18), bootMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.50, 0);
  bodyPivot.add(belt);

  const head = new THREE.Group();
  head.position.set(0, 1.26, 0);
  bodyPivot.add(head);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 14), faceMat);
  headSphere.castShadow = true;
  head.add(headSphere);

  const eyeGeo = new THREE.SphereGeometry(0.042, 8, 8);
  const le = new THREE.Mesh(eyeGeo, eyeMat); le.position.set(-0.095, 0.02, -0.28);
  const re = new THREE.Mesh(eyeGeo, eyeMat); re.position.set(0.095, 0.02, -0.28);
  head.add(le, re);

  if (archetype === 'patrolGuard' || archetype === 'laserSniper') {
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), beretMat);
    beret.position.set(0.03, 0.16, 0.01);
    beret.scale.set(1.08, 0.52, 1.06);
    beret.rotation.z = -0.18;
    beret.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 20), bootMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.09;
    head.add(beret, band);
  } else if (archetype === 'shieldGuard') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 14), vestMat);
    helm.position.y = 0.06;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.18), glowingMaterial(0xffb838));
    visor.position.set(0, 0.03, -0.28);
    head.add(helm, visor);
  }

  const armGeo = new THREE.CapsuleGeometry(0.11, 0.24, 8, 10);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.84, 0);
  const lm = new THREE.Mesh(armGeo, suitMat); lm.position.set(0, -0.14, -0.10); lm.rotation.x = 0.65;
  leftArm.add(lm);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.84, 0);
  const rm = new THREE.Mesh(armGeo, suitMat); rm.position.set(0, -0.14, -0.14); rm.rotation.x = 0.85;
  rightArm.add(rm);
  bodyPivot.add(leftArm, rightArm);

  if (archetype === 'patrolGuard') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.72), metalMaterial(0x2a2e36, 0.35));
    body.position.set(-0.08, -0.18, -0.32);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), glowingMaterial(0xfff08a));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(-0.08, -0.18, -0.69);
    rightArm.add(body, lens);
  } else if (archetype === 'laserSniper') {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 1.05), metalMaterial(0x232830, 0.35));
    rifle.position.set(-0.08, -0.14, -0.48);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 10), metalMaterial(0x181c22));
    scope.rotation.x = Math.PI / 2;
    scope.position.set(-0.08, -0.05, -0.42);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), glowingMaterial(0xff333d));
    muzzle.position.set(-0.08, -0.14, -1.02);
    rightArm.add(rifle, scope, muzzle);
  } else if (archetype === 'shieldGuard') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.18, 0.10), metalMaterial(0x3a4659, 0.30, 0.72));
    shield.position.set(0, 0.72, -0.58);
    shield.castShadow = true;
    const vp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.12), glowingMaterial(0xffb838, 0.88));
    vp.position.set(0, 0.26, -0.01);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.11, 0.11), beretMat);
    stripe.position.set(0, -0.24, -0.01);
    shield.add(vp, stripe);
    bodyPivot.add(shield);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.02, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, alertBadge };
}

function makeQuadcopterDroneRig() {
  const root = new THREE.Group();
  root.add(makeShadowDisc(0.42));

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.65;
  root.add(bodyPivot);

  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), clayMaterial(0xdbe3ee, 0.40, 0.25));
  hull.scale.set(1.15, 0.62, 1.15);
  hull.castShadow = true;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 22), metalMaterial(0x2e3645));
  trim.rotation.x = Math.PI / 2;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), glowingMaterial(0xffdf6b));
  eye.position.set(0, -0.16, -0.18);
  bodyPivot.add(hull, trim, eye);

  const armMat = metalMaterial(0x3a4252);
  const rotorMat = glowingMaterial(0xd6e4f5, 0.45);
  const rotors = [];
  for (const [ax, az] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.05), armMat);
    strut.position.set(ax * 0.5, 0.04, az * 0.5);
    strut.rotation.y = Math.atan2(ax, az) + Math.PI / 2;
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 18), armMat);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(ax, 0.06, az);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 0.045), rotorMat);
    blade.position.set(ax, 0.07, az);
    rotors.push(blade);
    bodyPivot.add(strut, guard, blade);
  }

  const spotCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 1.65, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe478, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
  );
  spotCone.position.set(0, -0.82, 0);
  bodyPivot.add(spotCone);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 0.72, 0);
  bodyPivot.add(alertBadge);

  const dummy = new THREE.Group();
  return { root, bodyPivot, head: hull, leftArm: dummy, rightArm: dummy, leftLeg: dummy, rightLeg: dummy, alertBadge, rotors };
}

function makeBossRig() {
  const armor = clayMaterial(0x282636, 0.58, 0.28);
  const trim = metalMaterial(0xd9a944, 0.26, 0.85);
  const core = glowingMaterial(0xff3d57);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.78));

  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.036, 8, 28), glowingMaterial(0xff3d57, 0.65));
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.06;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.36);
  root.add(bodyPivot);

  const legGeo = new THREE.CapsuleGeometry(0.16, 0.24, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, armor); leftLeg.position.set(-0.20, 0.23, 0);
  const rightLeg = new THREE.Mesh(legGeo, armor); rightLeg.position.set(0.20, 0.23, 0);
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.37, 0.36, 10, 16), armor);
  torso.position.set(0, 0.72, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const backCore = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), core);
  backCore.position.set(0, 0.78, 0.35);
  bodyPivot.add(backCore);

  const pauldronGeo = new THREE.SphereGeometry(0.22, 12, 12);
  const pL = new THREE.Mesh(pauldronGeo, trim); pL.position.set(-0.44, 0.94, 0); pL.scale.set(1.1, 0.75, 1);
  const pR = new THREE.Mesh(pauldronGeo, trim); pR.position.set(0.44, 0.94, 0); pR.scale.set(1.1, 0.75, 1);
  bodyPivot.add(pL, pR);

  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);
  bodyPivot.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), armor));
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.18), core);
  visor.position.set(0, 0.02, -0.28);
  head.add(visor);
  const hornGeo = new THREE.ConeGeometry(0.06, 0.36, 8);
  const hL = new THREE.Mesh(hornGeo, trim); hL.position.set(-0.18, 0.28, -0.06); hL.rotation.set(-0.2, 0, 0.45);
  const hR = new THREE.Mesh(hornGeo, trim); hR.position.set(0.18, 0.28, -0.06); hR.rotation.set(-0.2, 0, -0.45);
  head.add(hL, hR);

  const armGeo = new THREE.CapsuleGeometry(0.13, 0.26, 8, 12);
  const leftArm = new THREE.Mesh(armGeo, armor); leftArm.position.set(-0.46, 0.72, -0.10);
  const rightArm = new THREE.Mesh(armGeo, armor); rightArm.position.set(0.46, 0.72, -0.10);
  bodyPivot.add(leftArm, rightArm);

  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.98, 0.08), glowingMaterial(0xff4761, 0.42));
  shield.position.set(0, 0.74, -0.62);
  bodyPivot.add(shield);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.02, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, alertBadge };
}
