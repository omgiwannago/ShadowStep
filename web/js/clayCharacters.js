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

// Builds a handcrafted claymation Ninja whose headgear, shoulder armor, scarf, aura,
// orbiting orbs, and blade visibly transform based on the equipped Element & Upgrade Level!
export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const elemLv = loadout.elementLevel || 1;
  const weapon = loadout.weapon;

  // Blend skin primary with subtle elemental trim so every equipped skill feels immediately iconic!
  const elemAccents = {
    fire: { trim: 0xff6b38, glow: 0xff9438, eye: 0xffb84d },
    water: { trim: 0x2cb5e8, glow: 0x5ee4ff, eye: 0x70f0ff },
    ice: { trim: 0x8ad8f5, glow: 0xc2f5ff, eye: 0xb5f5ff },
    thunder: { trim: 0xf2c82e, glow: 0xffe85c, eye: 0xfff066 }
  };
  const ea = elemAccents[elem.id] || elemAccents.fire;

  const primary = clayMaterial(skin.primary, 0.72);
  const secondary = clayMaterial(skin.secondary, 0.68);
  const elemMat = clayMaterial(ea.trim, 0.56, 0.14);
  const elemGlow = glowingMaterial(ea.glow);
  const face = clayMaterial(0xe8c3a3, 0.70);
  const eyeMat = glowingMaterial(ea.eye);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.50));

  // Element-specific ground aura ring
  const auraSegs = elem.id === 'ice' ? 6 : (elem.id === 'thunder' ? 8 : 28);
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.032, 8, auraSegs),
    glowingMaterial(ea.glow, 0.72)
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.05;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Orbiting Elemental Orbs unlocked at Upgrade Lv 2+ (1 orb at Lv 2-3, 2 orbs at Lv 4-5!)
  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 0.95;
  const orbCount = elemLv >= 4 ? 2 : (elemLv >= 2 ? 1 : 0);
  for (let i = 0; i < orbCount; i++) {
    const a = (i / Math.max(1, orbCount)) * Math.PI * 2;
    const orbGeo = elem.id === 'ice'
      ? new THREE.OctahedronGeometry(0.11, 0)
      : new THREE.SphereGeometry(0.095, 10, 10);
    const orb = new THREE.Mesh(orbGeo, elemGlow);
    orb.position.set(Math.cos(a) * 0.64, Math.sin(a) * 0.08, Math.sin(a) * 0.64);
    orbitGroup.add(orb);
  }
  bodyPivot.add(orbitGroup);

  const legGeo = new THREE.CapsuleGeometry(0.135, 0.22, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, primary);
  leftLeg.position.set(-0.16, 0.22, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, primary);
  rightLeg.position.set(0.16, 0.22, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.30, 10, 16), primary);
  torso.position.set(0, 0.66, 0);
  torso.scale.set(1.04, 0.96, 0.92);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Belt & glowing elemental core clasp
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.064, 10, 20), elemMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.53, 0);
  bodyPivot.add(belt);

  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), elemGlow);
  clasp.position.set(0, 0.53, -0.31);
  bodyPivot.add(clasp);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.075, 10, 20), secondary);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.96, 0);
  bodyPivot.add(collar);

  // Flowing clay scarf tails tinted with equipped element tips
  const tailGeo = new THREE.CapsuleGeometry(0.058, 0.30, 6, 10);
  const tailL = new THREE.Mesh(tailGeo, elem.id === 'fire' ? elemGlow : secondary);
  tailL.position.set(-0.09, 0.88, 0.32);
  tailL.rotation.set(0.72, 0, 0.24);
  const tailR = new THREE.Mesh(tailGeo, elemMat);
  tailR.position.set(0.09, 0.85, 0.35);
  tailR.rotation.set(0.86, 0, -0.26);
  bodyPivot.add(tailL, tailR);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.24, 0);
  bodyPivot.add(head);

  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 16), primary);
  cowl.scale.set(1.05, 0.96, 1.0);
  cowl.castShadow = true;
  head.add(cowl);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.046, 8, 22), elemMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.09;
  head.add(band);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.14, 0.12), face);
  slit.position.set(0, -0.01, -0.26);
  head.add(slit);

  const eyeGeo = new THREE.SphereGeometry(0.048, 10, 10);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.09, 0, -0.315);
  lEye.scale.set(1.15, 0.85, 0.7);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.09, 0, -0.315);
  rEye.scale.set(1.15, 0.85, 0.7);
  head.add(lEye, rEye);

  // DISTINCT ELEMENTAL AVATAR APPEARANCE (Headgear + Shoulders + Back Ornament!)
  if (elem.id === 'fire') {
    // Blazing Ember Oni Horns + Molten Shoulder Guards
    const hornGeo = new THREE.ConeGeometry(0.065, 0.32, 8);
    const hL = new THREE.Mesh(hornGeo, elemGlow);
    hL.position.set(-0.18, 0.28, -0.08);
    hL.rotation.set(-0.25, 0, 0.45);
    const hR = new THREE.Mesh(hornGeo, elemGlow);
    hR.position.set(0.18, 0.28, -0.08);
    hR.rotation.set(-0.25, 0, -0.45);
    head.add(hL, hR);

    const flameCrest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), elemGlow);
    flameCrest.position.set(0, 0.32, -0.15);
    flameCrest.rotation.x = -0.35;
    head.add(flameCrest);

    const pGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const pL = new THREE.Mesh(pGeo, elemMat); pL.position.set(-0.34, 0.92, 0);
    const pR = new THREE.Mesh(pGeo, elemMat); pR.position.set(0.34, 0.92, 0);
    bodyPivot.add(pL, pR);
  } else if (elem.id === 'water') {
    // Sleek Tidal Wave Forehead Fin + Translucent Floating Water Ribbon Halo on Back!
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.34), elemGlow);
    fin.position.set(0, 0.30, -0.04);
    fin.rotation.x = 0.28;
    head.add(fin);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.045, 10, 28),
      glowingMaterial(0x5ee4ff, 0.62)
    );
    halo.position.set(0, 1.05, 0.26);
    bodyPivot.add(halo);

    const pGeo = new THREE.SphereGeometry(0.12, 10, 10);
    const pL = new THREE.Mesh(pGeo, elemGlow); pL.position.set(-0.35, 0.90, 0); pL.scale.set(1.2, 0.65, 1.1);
    const pR = new THREE.Mesh(pGeo, elemGlow); pR.position.set(0.35, 0.90, 0); pR.scale.set(1.2, 0.65, 1.1);
    bodyPivot.add(pL, pR);
  } else if (elem.id === 'ice') {
    // Faceted Frost Crystal Crown + Icy Crystal Shoulder Spikes!
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xaef2ff,
      emissive: 0x45c8f5,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.25,
      transparent: true,
      opacity: 0.90
    });
    for (let i = -1; i <= 1; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(i === 0 ? 0.13 : 0.095, 0), crystalMat);
      shard.scale.set(0.75, 1.85, 0.75);
      shard.position.set(i * 0.16, 0.28 + (i === 0 ? 0.06 : 0), -0.14);
      shard.rotation.z = -i * 0.38;
      head.add(shard);
    }
    const spGeo = new THREE.ConeGeometry(0.11, 0.36, 5);
    const sL = new THREE.Mesh(spGeo, crystalMat); sL.position.set(-0.38, 0.96, 0); sL.rotation.z = 0.65;
    const sR = new THREE.Mesh(spGeo, crystalMat); sR.position.set(0.38, 0.96, 0); sR.rotation.z = -0.65;
    bodyPivot.add(sL, sR);
  } else if (elem.id === 'thunder') {
    // Golden Twin Lightning Bolt Ear-Fins + Crackling Back Volt Ring & Gauntlets!
    const boltGeo = new THREE.ConeGeometry(0.055, 0.36, 4);
    const bL = new THREE.Mesh(boltGeo, elemGlow);
    bL.position.set(-0.30, 0.22, -0.02);
    bL.rotation.z = 0.82;
    const bR = new THREE.Mesh(boltGeo, elemGlow);
    bR.position.set(0.30, 0.22, -0.02);
    bR.rotation.z = -0.82;
    head.add(bL, bR);

    // Mini lightning drums ring on back (Raijin ninja aesthetic!)
    const arcRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 8), elemGlow);
    arcRing.position.set(0, 1.05, 0.28);
    bodyPivot.add(arcRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), elemGlow);
      node.position.set(Math.cos(a) * 0.42, 1.05 + Math.sin(a) * 0.42, 0.28);
      bodyPivot.add(node);
    }
  }

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.105, 0.24, 8, 12);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 0.82, 0);
  const lMesh = new THREE.Mesh(armGeo, primary);
  lMesh.position.set(0, -0.14, -0.06);
  lMesh.rotation.set(0.35, 0, 0.18);
  const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 6, 14), elemGlow);
  lCuff.rotation.x = Math.PI / 2;
  lCuff.position.set(0, -0.22, -0.10);
  leftArm.add(lMesh, lCuff);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.82, 0);
  const rMesh = new THREE.Mesh(armGeo, primary);
  rMesh.position.set(0, -0.14, -0.06);
  rMesh.rotation.set(0.35, 0, -0.18);
  const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 6, 14), elemGlow);
  rCuff.rotation.x = Math.PI / 2;
  rCuff.position.set(0, -0.22, -0.10);
  rightArm.add(rMesh, rCuff);
  bodyPivot.add(rightArm);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.26, -0.18);
  rightArm.add(weaponMount);

  attachWeapon(weapon.id, ea.glow, weaponMount, leftArm);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, aura, orbitGroup };
}

function attachWeapon(weaponId, elemHex, rightMount, leftArm) {
  const steel = metalMaterial(0xdbe5f0, 0.20, 0.86);
  const handle = clayMaterial(0x2e2b33);
  const glow = glowingMaterial(elemHex);

  if (weaponId === 'katana') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10), handle);
    hilt.rotation.x = Math.PI / 2.2;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 12), glow);
    guard.position.set(0, 0.02, -0.12);
    guard.rotation.x = Math.PI / 2.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.06, 0.90), steel);
    blade.position.set(0, 0.06, -0.54);
    blade.rotation.x = -0.08;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.86), glow);
    edge.position.set(0, 0.034, -0.54);
    edge.rotation.x = -0.08;
    rightMount.add(hilt, guard, blade, edge);
  } else if (weaponId === 'dualDaggers') {
    const makeDagger = () => {
      const g = new THREE.Group();
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), handle);
      hilt.rotation.x = Math.PI / 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.50, 4), steel);
      blade.position.set(0, 0, -0.28);
      blade.rotation.x = -Math.PI / 2;
      blade.scale.set(0.55, 1, 1);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.34), glow);
      core.position.set(0, 0, -0.25);
      g.add(hilt, blade, core);
      return g;
    };
    rightMount.add(makeDagger());
    const lm = new THREE.Group();
    lm.position.set(-0.02, -0.26, -0.18);
    lm.add(makeDagger());
    leftArm.add(lm);
  } else if (weaponId === 'kunaiBlade') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 16), glow);
    ring.position.set(0, 0, 0.14);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.20, 8), handle);
    grip.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.58, 4), steel);
    head.position.set(0, 0, -0.36);
    head.rotation.x = -Math.PI / 2;
    head.scale.set(1.0, 1.0, 0.35);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), glow);
    tip.position.set(0, 0, -0.56);
    tip.rotation.x = -Math.PI / 2;
    rightMount.add(ring, grip, head, tip);
  } else if (weaponId === 'staff') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.55, 10), walnutWoodMaterial());
    pole.position.set(0, 0.06, -0.22);
    pole.rotation.set(Math.PI / 2.6, 0, 0.16);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.20, 10), glow);
    capT.position.y = 0.72;
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.20, 10), glow);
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
