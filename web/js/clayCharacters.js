import * as THREE from '../vendor/three.module.min.js';
import { clayMaterial, metalMaterial, glowingMaterial, walnutWoodMaterial } from './textures.js';

function makeShadowDisc(radius) {
  const geo = new THREE.CircleGeometry(radius, 20);
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

function makeAlertBadge() {
  const g = new THREE.Group();
  g.visible = false;
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.22, 6, 10), glowingMaterial(0xffd133));
  bar.position.y = 0.20;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), glowingMaterial(0xffd133));
  dot.position.y = -0.05;
  g.add(bar, dot);
  g.userData = { bar, dot };
  return g;
}

export function setAlertBadgeState(badge, state) {
  if (!badge) return;
  if (state === 'none') {
    badge.visible = false;
    return;
  }
  badge.visible = true;
  const color = state === 'alert' ? 0xff3842 : state === 'stunned' ? 0x73e6ff : 0xffcc33;
  badge.userData.bar.material.color.setHex(color);
  badge.userData.dot.material.color.setHex(color);
}

export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const weapon = loadout.weapon;

  const primary = clayMaterial(skin.primary, 0.78);
  const secondary = clayMaterial(skin.secondary, 0.74);
  const face = clayMaterial(0xe0bd9e, 0.72);
  const eyeMat = glowingMaterial(skin.eye);
  const elemGlow = glowingMaterial(elem.hex);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.45));

  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(0.50, 0.026, 8, 28),
    glowingMaterial(elem.hex, 0.56)
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.05;
  root.add(aura);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const legGeo = new THREE.CapsuleGeometry(0.13, 0.22, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, primary);
  leftLeg.position.set(-0.16, 0.22, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, primary);
  rightLeg.position.set(0.16, 0.22, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.30, 10, 16), primary);
  torso.position.set(0, 0.66, 0);
  torso.scale.set(1.02, 0.96, 0.9);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.062, 10, 20), secondary);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.53, 0);
  bodyPivot.add(belt);

  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), elemGlow);
  clasp.position.set(0, 0.53, -0.31);
  bodyPivot.add(clasp);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.072, 10, 20), secondary);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.96, 0);
  bodyPivot.add(collar);

  const tailGeo = new THREE.CapsuleGeometry(0.05, 0.22, 6, 10);
  const tailL = new THREE.Mesh(tailGeo, secondary);
  tailL.position.set(-0.08, 0.88, 0.28);
  tailL.rotation.set(0.55, 0, 0.22);
  const tailR = new THREE.Mesh(tailGeo, secondary);
  tailR.position.set(0.08, 0.86, 0.30);
  tailR.rotation.set(0.68, 0, -0.24);
  bodyPivot.add(tailL, tailR);

  const head = new THREE.Group();
  head.position.set(0, 1.24, 0);
  bodyPivot.add(head);

  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), primary);
  cowl.scale.set(1.04, 0.96, 1.0);
  cowl.castShadow = true;
  head.add(cowl);

  const band = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.042, 8, 22), secondary);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.08;
  head.add(band);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.04), elemGlow);
  crest.position.set(0, 0.09, -0.31);
  head.add(crest);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.13, 0.12), face);
  slit.position.set(0, -0.01, -0.25);
  head.add(slit);

  const eyeGeo = new THREE.SphereGeometry(0.046, 10, 10);
  const lEye = new THREE.Mesh(eyeGeo, eyeMat);
  lEye.position.set(-0.088, 0, -0.305);
  lEye.scale.set(1.15, 0.85, 0.7);
  const rEye = new THREE.Mesh(eyeGeo, eyeMat);
  rEye.position.set(0.088, 0, -0.305);
  rEye.scale.set(1.15, 0.85, 0.7);
  head.add(lEye, rEye);

  const armGeo = new THREE.CapsuleGeometry(0.105, 0.24, 8, 12);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 0.82, 0);
  const lMesh = new THREE.Mesh(armGeo, primary);
  lMesh.position.set(0, -0.14, -0.06);
  lMesh.rotation.set(0.35, 0, 0.18);
  leftArm.add(lMesh);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.82, 0);
  const rMesh = new THREE.Mesh(armGeo, primary);
  rMesh.position.set(0, -0.14, -0.06);
  rMesh.rotation.set(0.35, 0, -0.18);
  rightArm.add(rMesh);
  bodyPivot.add(rightArm);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.26, -0.18);
  rightArm.add(weaponMount);

  attachWeapon(weapon.id, elem.hex, weaponMount, leftArm);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, aura };
}

function attachWeapon(weaponId, elemHex, rightMount, leftArm) {
  const steel = metalMaterial(0xc7d4e0, 0.22, 0.88);
  const handle = clayMaterial(0x2e2b33);
  const glow = glowingMaterial(elemHex);

  if (weaponId === 'katana') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10), handle);
    hilt.rotation.x = Math.PI / 2.2;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 12), glow);
    guard.position.set(0, 0.02, -0.12);
    guard.rotation.x = Math.PI / 2.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.06, 0.84), steel);
    blade.position.set(0, 0.06, -0.52);
    blade.rotation.x = -0.08;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.80), glow);
    edge.position.set(0, 0.034, -0.52);
    edge.rotation.x = -0.08;
    rightMount.add(hilt, guard, blade, edge);
  } else if (weaponId === 'dualDaggers') {
    const makeDagger = () => {
      const g = new THREE.Group();
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), handle);
      hilt.rotation.x = Math.PI / 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.44, 4), steel);
      blade.position.set(0, 0, -0.26);
      blade.rotation.x = -Math.PI / 2;
      blade.scale.set(0.55, 1, 1);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.28), glow);
      core.position.set(0, 0, -0.22);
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
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.54, 4), steel);
    head.position.set(0, 0, -0.34);
    head.rotation.x = -Math.PI / 2;
    head.scale.set(1.0, 1.0, 0.35);
    rightMount.add(ring, grip, head);
  } else if (weaponId === 'staff') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.55, 10), walnutWoodMaterial());
    pole.position.set(0, 0.06, -0.22);
    pole.rotation.set(Math.PI / 2.6, 0, 0.16);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.16, 10), glow);
    capT.position.y = 0.72;
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.16, 10), glow);
    capB.position.y = -0.72;
    pole.add(capT, capB);
    rightMount.add(pole);
  }
}

export function makeEnemyRig(archetype) {
  if (archetype === 'detectorDrone') return makeDroneRig();
  if (archetype === 'bossWarden') return makeBossRig();

  const configs = {
    patrolGuard: { suit: 0x3d4f6b, accent: 0xe0bd47, visor: 0x242938, scale: [1.05, 0.98, 0.94] },
    laserSniper: { suit: 0x384540, accent: 0xf54047, visor: 0xff3d47, scale: [0.95, 1.0, 0.90] },
    shieldGuard: { suit: 0x424554, accent: 0xf29e2e, visor: 0xfab238, scale: [1.22, 1.04, 1.06] }
  };
  const cfg = configs[archetype] || configs.patrolGuard;
  const suitMat = clayMaterial(cfg.suit, 0.76);
  const accentMat = clayMaterial(cfg.accent, 0.68);
  const faceMat = clayMaterial(0xe6c2a8, 0.74);
  const eyeMat = clayMaterial(0x1f2129, 0.3);

  const root = new THREE.Group();
  root.add(makeShadowDisc(archetype === 'shieldGuard' ? 0.56 : 0.45));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const legGeo = new THREE.CapsuleGeometry(0.135, 0.22, 8, 12);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.17, 0.22, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.17, 0.22, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.32, 10, 14), suitMat);
  torso.position.set(0, 0.68, 0);
  torso.scale.set(...cfg.scale);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), accentMat);
  badge.position.set(0.12, 0.78, -0.28);
  bodyPivot.add(badge);

  const head = new THREE.Group();
  head.position.set(0, 1.26, 0);
  bodyPivot.add(head);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.30, 16, 14), faceMat);
  headSphere.castShadow = true;
  head.add(headSphere);

  const eyeGeo = new THREE.SphereGeometry(0.04, 8, 8);
  const le = new THREE.Mesh(eyeGeo, eyeMat); le.position.set(-0.09, 0.02, -0.27);
  const re = new THREE.Mesh(eyeGeo, eyeMat); re.position.set(0.09, 0.02, -0.27);
  head.add(le, re);

  if (archetype === 'patrolGuard') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), suitMat);
    cap.position.set(0, 0.08, 0.02);
    cap.scale.set(1, 0.72, 1.04);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.24), clayMaterial(cfg.visor, 0.35));
    brim.position.set(0, 0.10, -0.25);
    brim.rotation.x = 0.14;
    head.add(cap, brim);
  } else if (archetype === 'laserSniper') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 14), suitMat);
    hood.position.set(0, 0.04, 0.04);
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 12), glowingMaterial(cfg.visor));
    optic.position.set(0.09, 0.03, -0.29);
    optic.rotation.x = Math.PI / 2;
    head.add(hood, optic);
  } else if (archetype === 'shieldGuard') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), suitMat);
    helm.position.y = 0.05;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.16), glowingMaterial(cfg.visor));
    visor.position.set(0, 0.03, -0.28);
    head.add(helm, visor);
  }

  const armGeo = new THREE.CapsuleGeometry(0.11, 0.24, 8, 10);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.84, 0);
  const lm = new THREE.Mesh(armGeo, suitMat); lm.position.set(0, -0.14, -0.10); lm.rotation.x = 0.6;
  leftArm.add(lm);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.84, 0);
  const rm = new THREE.Mesh(armGeo, suitMat); rm.position.set(0, -0.14, -0.14); rm.rotation.x = 0.85;
  rightArm.add(rm);
  bodyPivot.add(leftArm, rightArm);

  if (archetype === 'patrolGuard') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 10), metalMaterial(0x444444));
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.18, -0.28);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), glowingMaterial(0xffeb73));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.18, -0.43);
    rightArm.add(tube, lens);
  } else if (archetype === 'laserSniper') {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.95), metalMaterial(0x2e333d, 0.35));
    rifle.position.set(-0.08, -0.14, -0.46);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), glowingMaterial(0xff333d));
    muzzle.position.set(-0.08, -0.14, -0.96);
    rightArm.add(rifle, muzzle);
  } else if (archetype === 'shieldGuard') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.16, 0.10), metalMaterial(0x384257, 0.32, 0.72));
    shield.position.set(0, 0.72, -0.58);
    shield.castShadow = true;
    const vp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.12), glowingMaterial(0xfab838, 0.86));
    vp.position.set(0, 0.26, -0.01);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.10, 0.11), accentMat);
    stripe.position.set(0, -0.24, -0.01);
    shield.add(vp, stripe);
    bodyPivot.add(shield);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.95, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, alertBadge };
}

function makeDroneRig() {
  const root = new THREE.Group();
  root.add(makeShadowDisc(0.38));

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 1.15;
  root.add(bodyPivot);

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 16), clayMaterial(0xd6deeb, 0.52, 0.18));
  sphere.scale.set(1.12, 0.86, 1.12);
  sphere.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 10, 24), metalMaterial(0x2e3342, 0.35));
  ring.rotation.x = Math.PI / 2;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), glowingMaterial(0xff8f2e));
  lens.position.set(0, 0, -0.34);
  bodyPivot.add(sphere, ring, lens);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 0.72, 0);
  bodyPivot.add(alertBadge);

  const dummy = new THREE.Group();
  return { root, bodyPivot, head: sphere, leftArm: dummy, rightArm: dummy, leftLeg: dummy, rightLeg: dummy, alertBadge };
}

function makeBossRig() {
  const armor = clayMaterial(0x262433, 0.62, 0.25);
  const trim = metalMaterial(0xd1a342, 0.26, 0.86);
  const core = glowingMaterial(0xff3d57);

  const root = new THREE.Group();
  root.add(makeShadowDisc(0.78));

  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.036, 8, 28), glowingMaterial(0xff3d57, 0.6));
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

  // Glowing weak-point core on back
  const backCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), core);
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

  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.98, 0.08), glowingMaterial(0xff4761, 0.38));
  shield.position.set(0, 0.74, -0.62);
  bodyPivot.add(shield);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.02, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, head, leftArm, rightArm, leftLeg, rightLeg, alertBadge };
}
