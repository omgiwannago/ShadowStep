import * as THREE from '../vendor/three.module.min.js';
import { clayMaterial, metalMaterial, glowingMaterial, iceCrystalMaterial } from './textures.js';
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
  makeContactShadow,
  makeCrystalShardGeo,
  makeLanternBodyGeo,
  makeSculptedWing,
  makeSculptedTail,
  makeBeastHeadGroup,
  makeCurvedScytheGeo,
  makeDragonWing,
  makeFlameCrown,
  makeTatteredCape,
  makeCurvedHornPair,
  makeStarHaloCrown
} from './sculptedMeshes.js';

// =========================================================================
// SHARED ARTICULATED LIMBS & ALERT BADGE
// =========================================================================

function makeArticulatedLeg(thighMat, bootMat, trimMat, xOffset, scale = 1.0) {
  const hip = new THREE.Group();
  hip.position.set(xOffset, 0.54 * scale, 0);
  const thigh = new THREE.Mesh(makeTaperedLimbGeo(0.098 * scale, 0.106 * scale, 0.074 * scale, 0.28 * scale), thighMat);
  thigh.castShadow = true;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.set(0, -0.25 * scale, 0);
  const shin = new THREE.Mesh(makeTaperedLimbGeo(0.076 * scale, 0.072 * scale, 0.060 * scale, 0.27 * scale), bootMat);
  shin.castShadow = true;
  const foot = new THREE.Mesh(makeBeveledBoxGeo(0.14 * scale, 0.088 * scale, 0.23 * scale, 0.025 * scale), bootMat);
  foot.position.set(0, -0.246 * scale, -0.04 * scale);
  foot.castShadow = true;
  const guard = new THREE.Mesh(makeBeveledBoxGeo(0.11 * scale, 0.065 * scale, 0.065 * scale, 0.015 * scale), trimMat);
  guard.position.set(0, -0.03 * scale, -0.058 * scale);
  knee.add(shin, foot, guard);
  hip.add(knee);
  return { hip, knee };
}

// Solid sculpted pelvis/hip connector anchored inside bodyPivot so torso & legs NEVER visually detach during walk, stagger, or KO!
function makePelvisBridge(mat, w = 0.36, h = 0.20, d = 0.26, y = 0.52) {
  const pelvis = new THREE.Mesh(makeBeveledBoxGeo(w, h, d, 0.05), mat);
  pelvis.position.set(0, y, 0);
  pelvis.castShadow = true;
  return pelvis;
}

function makeArticulatedArm(upperMat, gauntletMat, trimMat, side = 1, scale = 1.0, detached = false) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.30 * scale, 0.58 * scale, 0);
  if (!detached) {
    const upper = new THREE.Mesh(makeTaperedLimbGeo(0.074 * scale, 0.078 * scale, 0.060 * scale, 0.25 * scale), upperMat);
    upper.castShadow = true;
    shoulder.add(upper);
  } else {
    // Magnetically levitating gap with glowing energy link!
    const floatNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * scale, 0), trimMat);
    floatNode.position.set(0, -0.10 * scale, 0);
    shoulder.add(floatNode);
  }

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.24 * scale, 0);
  elbow.rotation.x = 0.26;
  const forearm = new THREE.Mesh(makeTaperedLimbGeo(0.064 * scale, 0.068 * scale, 0.050 * scale, 0.25 * scale), gauntletMat);
  forearm.castShadow = true;
  const hand = new THREE.Group();
  hand.position.set(0, -0.24 * scale, 0);
  const fist = new THREE.Mesh(makeBeveledBoxGeo(0.10 * scale, 0.10 * scale, 0.11 * scale, 0.028 * scale), trimMat);
  hand.add(fist);
  elbow.add(forearm, hand);
  shoulder.add(elbow);
  return { shoulder, elbow, hand };
}

function makeAlertBadge() {
  const group = new THREE.Group();
  group.visible = false;
  const stem = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.34, 0.11, 0.03), glowingMaterial(0xffb703));
  stem.position.y = 0.20;
  const dot = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.11, 0.11, 0.03), glowingMaterial(0xffb703));
  dot.position.y = -0.05;
  group.add(stem, dot);
  group.userData = { stem, dot };
  return group;
}

export function setAlertBadgeState(badge, mode) {
  if (!badge || badge.userData.mode === mode) return;
  badge.userData.mode = mode;
  const { stem, dot } = badge.userData;
  if (mode === 'none') { badge.visible = false; return; }
  badge.visible = true;
  const col = mode === 'alert' ? 0xff2e44 : mode === 'suspicious' ? 0xffb703 : mode === 'stunned' ? 0x38e8ff : 0xc084fc;
  stem.material.color.setHex(col);
  dot.material.color.setHex(col);
}

// =========================================================================
// 20 GENUINELY DISTINCT, EXTRAVAGANT NON-HUMAN ELEMENTAL FORMS
// Zero ordinary animal clones — every single tier (5 × 4) has a bespoke
// sculpted silhouette anchored to creatures_fire_ice.png & creatures_thunder_mag.png!
// =========================================================================

export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const weapon = loadout.weapon;
  const form = skin.bodyForm || 'fire_lantern';
  const tier = skin.tier || 1;

  const primaryMat = clayMaterial(skin.primary, 0.42, 0.28);
  const secondaryMat = clayMaterial(skin.secondary, 0.34, 0.42);
  const accentMat = skin.elementId === 'ice'
    ? iceCrystalMaterial(skin.accent)
    : metalMaterial(skin.accent, 0.24, 0.78);
  const glowMat = glowingMaterial(skin.glow, 0.98);
  const altGlowMat = glowingMaterial(skin.accent, 0.92);
  const bladeMat = metalMaterial(0xe2e8f0, 0.16, 0.92);
  const handleMat = clayMaterial(0x161b26, 0.70, 0.18);
  const goldMat = metalMaterial(0xfbbf24, 0.22, 0.88);
  const darkObsidian = clayMaterial(0x111522, 0.48, 0.32);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.56 + tier * 0.05, 0.56 + tier * 0.05, 0.54));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const dummy = () => new THREE.Group();
  let leftLeg = dummy(), rightLeg = dummy(), leftArm = dummy(), rightArm = dummy();
  let backLeftLeg = null, backRightLeg = null;
  let head = new THREE.Group();
  let weaponPivot = new THREE.Group();
  const scarfSegments = [];
  const animatedWings = [];
  const animatedTails = [];
  const orbiters = [];
  let isHovering = false;
  let isQuadruped = false;

  const attachWeapon = (parent, pos = [0, 0, -0.06], rot = [0, 0, 0], dualLeftParent = null) => {
    weaponPivot = new THREE.Group();
    weaponPivot.position.set(...pos);
    weaponPivot.rotation.set(...rot);
    weaponPivot.add(makeSculptedWeapon(weapon.id, bladeMat, glowMat, handleMat));
    parent.add(weaponPivot);
    if (weapon.id === 'dualDaggers' && dualLeftParent) {
      const wLeft = makeSculptedWeapon('dualDaggers', bladeMat, glowMat, handleMat);
      wLeft.position.set(0, 0, -0.05);
      dualLeftParent.add(wLeft);
    }
  };

  // =========================================================================
  // FIRE ELEMENT — 5 EXTRAVAGANT NON-HUMAN FORMS
  // =========================================================================
  if (form === 'fire_lantern') {
    // T1: Magma Spirit Lantern — charred iron ribbed cauldron, glowing jack-o'-flame face, 3-tongue crown, flame jet!
    isHovering = true;
    torsoPivot.position.set(0, 0.72, 0);
    const body = new THREE.Mesh(makeLanternBodyGeo(0.38, 0.58), darkObsidian);
    body.position.y = -0.10; body.castShadow = true;
    // Ornate brass cage ribs around lantern
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.022, 6, 18), secondaryMat);
      rib.rotation.y = (i / 6) * Math.PI;
      rib.position.y = 0.19;
      torsoPivot.add(rib);
    }
    const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.048, 8, 20), goldMat);
    rimTop.rotation.x = Math.PI / 2; rimTop.position.y = 0.45;
    const crown = makeFlameCrown(glowMat, altGlowMat, 1.15);
    crown.position.y = 0.46;
    const jet = makeFlameCrown(glowMat, secondaryMat, 0.9);
    jet.rotation.x = Math.PI; jet.position.y = -0.06;
    const coreHalo = makeEmissiveHaloSprite(skin.glow, 1.55, 0.65);
    coreHalo.position.set(0, 0.22, -0.20);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.07, 0.05, 0.015), glowMat);
      eye.position.set(s * 0.14, 0.24, -0.36); eye.rotation.z = -s * 0.28;
      torsoPivot.add(eye);
    }
    const grin = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.065, 0.05, 0.015), glowMat);
    grin.position.set(0, 0.10, -0.37);
    torsoPivot.add(body, rimTop, crown, jet, grin, coreHalo);
    const lArm = makeArticulatedArm(darkObsidian, secondaryMat, glowMat, -1, 0.92);
    const rArm = makeArticulatedArm(darkObsidian, secondaryMat, glowMat, 1, 0.92);
    lArm.shoulder.position.set(-0.40, 0.24, 0);
    rArm.shoulder.position.set(0.40, 0.24, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.04], [0, 0, 0], lArm.hand);

  } else if (form === 'fire_stalker') {
    // T2: Ember Salamander-Drake — crouched horned volcanic reptile with jagged obsidian frill, blazing spine fins & whip tail!
    isQuadruped = true;
    torsoPivot.position.set(0, 0.44, 0);
    const body = new THREE.Mesh(makeSculptedTorsoGeo(0.95, 1.26), darkObsidian);
    body.rotation.x = Math.PI / 2 + 0.12; body.position.set(0, 0.12, 0.40); body.castShadow = true;
    // Glowing lava belly & rib seams
    for (let i = 0; i < 4; i++) {
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 6, 14), glowMat);
      seam.position.set(0, 0.14, -0.18 + i * 0.18);
      const ridge = new THREE.Mesh(makeCrystalShardGeo(0.065, 0.34), i % 2 === 0 ? glowMat : secondaryMat);
      ridge.position.set(0, 0.32, -0.20 + i * 0.18); ridge.rotation.x = 0.58;
      torsoPivot.add(seam, ridge);
    }
    // Spiked volcanic lizard frill around neck!
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.4;
      const frillSpike = new THREE.Mesh(makeCrystalShardGeo(0.048, 0.28), i % 2 === 0 ? secondaryMat : glowMat);
      frillSpike.position.set(Math.sin(a) * 0.24, 0.22 + Math.cos(a) * 0.18, -0.34);
      frillSpike.rotation.set(-0.35, 0, -a);
      torsoPivot.add(frillSpike);
    }
    head = makeBeastHeadGroup(darkObsidian, glowMat, glowMat, 'dragon');
    head.position.set(0, 0.24, -0.48);
    head.add(makeCurvedHornPair(secondaryMat, glowMat, 0.22, 0.32, 0.14));
    torsoPivot.add(body, head);

    const fl = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, -0.26, 0.85);
    const fr = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, 0.26, 0.85);
    const bl = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, -0.26, 0.85);
    const br = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, 0.26, 0.85);
    fl.hip.position.set(-0.26, 0.44, -0.24); fr.hip.position.set(0.26, 0.44, -0.24);
    bl.hip.position.set(-0.26, 0.44, 0.30);  br.hip.position.set(0.26, 0.44, 0.30);
    bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);
    leftLeg = fl.hip; rightLeg = fr.hip; backLeftLeg = bl.hip; backRightLeg = br.hip;

    const whipTail = makeSculptedTail(darkObsidian, glowMat, 1.15, 0.36);
    whipTail.position.set(0, 0.12, 0.48);
    torsoPivot.add(whipTail);
    animatedTails.push({ mesh: whipTail, phase: 0 });
    const flank = new THREE.Group(); flank.position.set(0.32, 0.16, -0.22);
    const lFlank = new THREE.Group(); lFlank.position.set(-0.32, 0.16, -0.22);
    torsoPivot.add(flank, lFlank);
    rightArm = flank; leftArm = lFlank;
    attachWeapon(flank, [0, 0, -0.05], [0, 0, 0], lFlank);

  } else if (form === 'fire_fox_chimera') {
    // T3: Volcanic Fox-Chimera — matching creatures_fire_ice.png!
    // Sleek obsidian magma-veined chimera, roaring golden-flame shoulder mane, TWIN CURVED FLAMING SHOULDER SCIMITARS & giant flame tail!
    isQuadruped = true;
    torsoPivot.position.set(0, 0.56, 0);
    bodyPivot.scale.setScalar(1.06);

    const body = new THREE.Mesh(makeSculptedTorsoGeo(1.02, 1.24), darkObsidian);
    body.rotation.x = Math.PI / 2; body.position.set(0, 0.14, 0.38); body.castShadow = true;
    // Glowing cracked-magma veins across chest & shoulders
    for (let i = 0; i < 3; i++) {
      const crack = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 6, 16), glowMat);
      crack.position.set(0, 0.16, -0.20 + i * 0.22);
      crack.rotation.z = i * 0.4;
      torsoPivot.add(crack);
    }
    // Roaring fiery mane along neck and back
    for (let i = 0; i < 5; i++) {
      const manePlume = makeFlameCrown(glowMat, secondaryMat, 0.82 - i * 0.08);
      manePlume.position.set(0, 0.30 - i * 0.015, -0.34 + i * 0.15);
      manePlume.rotation.x = 0.45;
      torsoPivot.add(manePlume);
    }
    // SIGNATURE TWIN FLAMING SHOULDER SCIMITARS strapped to flanks!
    for (const s of [-1, 1]) {
      const scimitar = new THREE.Mesh(makeCurvedScytheGeo(0.86, 0.28, 0.12), glowMat);
      scimitar.position.set(s * 0.32, 0.42, -0.10);
      scimitar.rotation.set(0.32, s * 0.28, -s * 0.52);
      const hilt = new THREE.Mesh(makeBeveledBoxGeo(0.10, 0.14, 0.10, 0.02), goldMat);
      hilt.position.set(s * 0.22, 0.18, -0.22);
      torsoPivot.add(scimitar, hilt);
    }
    head = makeBeastHeadGroup(darkObsidian, glowMat, glowMat, 'fox');
    head.position.set(0, 0.30, -0.48);
    torsoPivot.add(body, head);

    const fl = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, -0.22);
    const fr = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, 0.22);
    const bl = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, -0.22);
    const br = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, 0.22);
    fl.hip.position.set(-0.22, 0.52, -0.28); fr.hip.position.set(0.22, 0.52, -0.28);
    bl.hip.position.set(-0.22, 0.52, 0.32);  br.hip.position.set(0.22, 0.52, 0.32);
    bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);
    leftLeg = fl.hip; rightLeg = fr.hip; backLeftLeg = bl.hip; backRightLeg = br.hip;

    // Giant roaring multi-plume fiery tail
    const mainTail = makeSculptedTail(secondaryMat, glowMat, 0.98, 0.65);
    mainTail.position.set(0, 0.18, 0.48);
    const sidePlumeL = makeSculptedTail(glowMat, altGlowMat, 0.72, 0.52);
    sidePlumeL.position.set(-0.10, 0.22, 0.50); sidePlumeL.rotation.y = -0.28;
    const sidePlumeR = makeSculptedTail(glowMat, altGlowMat, 0.72, 0.52);
    sidePlumeR.position.set(0.10, 0.22, 0.50); sidePlumeR.rotation.y = 0.28;
    torsoPivot.add(mainTail, sidePlumeL, sidePlumeR);
    animatedTails.push({ mesh: mainTail, phase: 0 }, { mesh: sidePlumeL, phase: 0.8 }, { mesh: sidePlumeR, phase: 1.6 });

    const flank = new THREE.Group(); flank.position.set(0.32, 0.18, -0.24);
    const lFlank = new THREE.Group(); lFlank.position.set(-0.32, 0.18, -0.24);
    torsoPivot.add(flank, lFlank);
    rightArm = flank; leftArm = lFlank;
    attachWeapon(flank, [0, 0, -0.05], [0, 0, 0], lFlank);

  } else if (form === 'fire_brute') {
    // T4: Inferno Oni-Colossus — towering volcanic juggernaut with exposed furnace-rib cage, twin ERUPTING SHOULDER VOLCANO VENTS & giant golden oni horns!
    bodyPivot.scale.setScalar(1.12);
    const lLeg = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, -0.19, 1.05);
    const rLeg = makeArticulatedLeg(darkObsidian, secondaryMat, glowMat, 0.19, 1.05);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.32, 1.08), darkObsidian);
    torso.castShadow = true;
    // Blazing magma furnace core exposed in chest!
    const furnace = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), glowMat);
    furnace.position.set(0, 0.44, -0.14);
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(makeBeveledBoxGeo(0.46, 0.045, 0.06, 0.012), goldMat);
      bar.position.set(0, 0.34 + i * 0.10, -0.26);
      torsoPivot.add(bar);
    }
    const coreHalo = makeEmissiveHaloSprite(0xff5500, 1.65, 0.65);
    coreHalo.position.set(0, 0.44, -0.22);
    torsoPivot.add(torso, furnace, coreHalo);

    // Twin Volcanic Erupting Shoulder Chimneys!
    for (const s of [-1, 1]) {
      const ventBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.34, 8), darkObsidian);
      ventBase.position.set(s * 0.42, 0.72, 0.05);
      ventBase.rotation.z = -s * 0.28;
      const eruption = makeFlameCrown(glowMat, secondaryMat, 0.92);
      eruption.position.set(s * 0.48, 0.88, 0.05);
      torsoPivot.add(ventBase, eruption);
    }
    // Giant horned volcanic Oni helm
    head = new THREE.Group();
    head.position.set(0, 0.90, 0);
    head.add(new THREE.Mesh(makeSculptedHoodGeo(0.26), darkObsidian));
    head.add(makeHornedOniMask(secondaryMat, goldMat, glowMat));
    head.add(makeCurvedHornPair(goldMat, glowMat, 0.34, 0.52, 0.12));
    torsoPivot.add(head);

    const lArm = makeArticulatedArm(darkObsidian, secondaryMat, glowMat, -1, 1.15);
    const rArm = makeArticulatedArm(darkObsidian, secondaryMat, glowMat, 1, 1.15);
    lArm.shoulder.position.set(-0.42, 0.60, 0);
    rArm.shoulder.position.set(0.42, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.06], [0, 0, 0], lArm.hand);

  } else if (form === 'fire_kitsune_dragon') {
    // T5: Celestial Kitsune-Dragon Sovereign — matching creatures_fire_ice.png!
    // Golden-horned draconic sovereign, royal crimson cape, floating ring of 6 BLAZING FIRE-ORB LANTERNS, 6 SWEEPING BLAZING KITSUNE TAILS!
    bodyPivot.scale.setScalar(1.16);
    const lLeg = makeArticulatedLeg(darkObsidian, goldMat, glowMat, -0.17);
    const rLeg = makeArticulatedLeg(darkObsidian, goldMat, glowMat, 0.17);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.12, 1.06), darkObsidian);
    const chestArmor = new THREE.Mesh(makeBeveledBoxGeo(0.42, 0.34, 0.28, 0.05), goldMat);
    chestArmor.position.set(0, 0.48, -0.08);
    const solarGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
    solarGem.position.set(0, 0.48, -0.24);
    const cape = makeTatteredCape(clayMaterial(0x991b1b, 0.50, 0.20), goldMat, 0.86, 0.96);
    cape.position.set(0, 0.68, 0.22);
    torsoPivot.add(torso, chestArmor, solarGem, cape);

    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(goldMat, glowMat, s);
      p.scale.setScalar(1.22);
      p.position.set(s * 0.36, 0.66, 0);
      torsoPivot.add(p);
    }
    head = makeBeastHeadGroup(goldMat, glowMat, glowMat, 'dragon');
    head.position.set(0, 0.92, 0);
    head.add(makeCurvedHornPair(goldMat, glowMat, 0.32, 0.48, 0.22));
    const headMane = makeFlameCrown(glowMat, secondaryMat, 1.05);
    headMane.position.set(0, 0.16, 0.16); headMane.rotation.x = -0.35;
    head.add(headMane);
    torsoPivot.add(head);

    // Floating Ring of 6 Blazing Fire-Orb Lanterns behind head/shoulders!
    const solarRing = new THREE.Group();
    solarRing.position.set(0, 0.88, 0.26);
    solarRing.add(new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.026, 8, 28), glowMat));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 1), glowMat);
      orb.position.set(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0);
      const orbFlame = makeFlameCrown(glowMat, secondaryMat, 0.45);
      orbFlame.position.copy(orb.position);
      solarRing.add(orb, orbFlame);
    }
    torsoPivot.add(solarRing);
    orbiters.push({ group: solarRing, speed: 0.9 });

    // 6 Sweeping Blazing Kitsune Tails!
    for (let i = 0; i < 6; i++) {
      const fan = (i - 2.5) * 0.34;
      const tail = makeSculptedTail(secondaryMat, glowMat, 1.08, 0.74);
      tail.position.set(Math.sin(fan) * 0.22, 0.22, 0.22);
      tail.rotation.y = fan; tail.rotation.z = -fan * 0.58;
      torsoPivot.add(tail);
      animatedTails.push({ mesh: tail, phase: i * 0.55 });
    }
    const lArm = makeArticulatedArm(darkObsidian, goldMat, glowMat, -1);
    const rArm = makeArticulatedArm(darkObsidian, goldMat, glowMat, 1);
    lArm.shoulder.position.set(-0.36, 0.60, 0);
    rArm.shoulder.position.set(0.36, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);

  // =========================================================================
  // ICE ELEMENT — 5 EXTRAVAGANT NON-HUMAN FORMS
  // =========================================================================
  } else if (form === 'ice_wisp') {
    // T1: Frost-Crystal Wisp — matching creatures_fire_ice.png!
    // Ethereal hovering glacier spirit, sweeping frost-flame hair, luminous cyan eyes, glowing diamond chest, wispy tail & 6 orbiting crystal shards!
    isHovering = true;
    torsoPivot.position.set(0, 0.72, 0);
    const spiritBody = new THREE.Mesh(makeSculptedTorsoGeo(0.76, 0.80), accentMat);
    spiritBody.position.y = -0.18;
    const wispTail = makeSculptedTail(accentMat, glowMat, 0.52, -0.25);
    wispTail.position.set(0, -0.12, 0.06);
    const headOrb = new THREE.Mesh(makeSculptedHoodGeo(0.27), accentMat);
    headOrb.position.y = 0.44;
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(makeBeveledBoxGeo(0.095, 0.075, 0.045, 0.022), glowMat);
      eye.position.set(s * 0.11, 0.45, -0.25);
      torsoPivot.add(eye);
    }
    const frostHair = makeFlameCrown(glowMat, accentMat, 1.05);
    frostHair.position.set(0, 0.64, 0.05); frostHair.rotation.x = -0.25;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), glowMat);
    diamond.position.set(0, 0.16, -0.20);
    const halo = makeEmissiveHaloSprite(0x66e8ff, 1.55, 0.62);
    halo.position.set(0, 0.25, 0);
    torsoPivot.add(spiritBody, wispTail, headOrb, frostHair, diamond, halo);

    const orbitGrp = new THREE.Group();
    orbitGrp.position.y = 0.26;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sh = new THREE.Mesh(makeCrystalShardGeo(0.055, 0.28), i % 2 === 0 ? accentMat : glowMat);
      sh.position.set(Math.cos(a) * 0.58, Math.sin(i * 1.4) * 0.18, Math.sin(a) * 0.58);
      sh.rotation.z = a;
      orbitGrp.add(sh);
    }
    torsoPivot.add(orbitGrp);
    orbiters.push({ group: orbitGrp, speed: 1.7 });

    const rHand = new THREE.Group(); rHand.position.set(0.36, 0.18, -0.10);
    const lHand = new THREE.Group(); lHand.position.set(-0.36, 0.18, -0.10);
    torsoPivot.add(rHand, lHand);
    rightArm = rHand; leftArm = lHand;
    attachWeapon(rHand, [0, 0, -0.05], [0, 0, 0], lHand);

  } else if (form === 'ice_prowler') {
    // T2: Rime Saber-Prowler — crouched predatory frost-panther with GIANT TRANSLUCENT ICE SABER-FANGS & crystalline icicle ruff!
    isQuadruped = true;
    torsoPivot.position.set(0, 0.52, 0);
    const body = new THREE.Mesh(makeSculptedTorsoGeo(0.96, 1.18), primaryMat);
    body.rotation.x = Math.PI / 2; body.position.set(0, 0.14, 0.36); body.castShadow = true;
    // Jagged icicle ruff around neck & dorsal spine
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ruff = new THREE.Mesh(makeCrystalShardGeo(0.048, 0.30), accentMat);
      ruff.position.set(Math.cos(a) * 0.22, 0.22 + Math.sin(a) * 0.16, -0.32);
      ruff.rotation.set(-0.55, 0, -a);
      torsoPivot.add(ruff);
    }
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(makeCrystalShardGeo(0.06, 0.32), glowMat);
      sp.position.set(0, 0.30, -0.15 + i * 0.20); sp.rotation.x = 0.62;
      torsoPivot.add(sp);
    }
    head = makeBeastHeadGroup(primaryMat, accentMat, glowMat, 'lynx');
    head.position.set(0, 0.26, -0.46);
    // Giant Ice Saber-Fangs!
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(makeCrystalShardGeo(0.032, 0.24), glowMat);
      fang.position.set(s * 0.085, -0.06, -0.36);
      fang.rotation.x = Math.PI + 0.15;
      head.add(fang);
    }
    torsoPivot.add(body, head);

    const fl = makeArticulatedLeg(primaryMat, accentMat, glowMat, -0.21);
    const fr = makeArticulatedLeg(primaryMat, accentMat, glowMat, 0.21);
    const bl = makeArticulatedLeg(primaryMat, accentMat, glowMat, -0.21);
    const br = makeArticulatedLeg(primaryMat, accentMat, glowMat, 0.21);
    fl.hip.position.set(-0.21, 0.50, -0.26); fr.hip.position.set(0.21, 0.50, -0.26);
    bl.hip.position.set(-0.21, 0.50, 0.30);  br.hip.position.set(0.21, 0.50, 0.30);
    bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);
    leftLeg = fl.hip; rightLeg = fr.hip; backLeftLeg = bl.hip; backRightLeg = br.hip;

    const tail = makeSculptedTail(primaryMat, accentMat, 0.88, 0.52);
    tail.position.set(0, 0.16, 0.44);
    torsoPivot.add(tail);
    animatedTails.push({ mesh: tail, phase: 0 });
    const flank = new THREE.Group(); flank.position.set(0.30, 0.16, -0.20);
    const lFlank = new THREE.Group(); lFlank.position.set(-0.30, 0.16, -0.20);
    torsoPivot.add(flank, lFlank);
    rightArm = flank; leftArm = lFlank;
    attachWeapon(flank, [0, 0, -0.05], [0, 0, 0], lFlank);

  } else if (form === 'ice_mantis_lynx') {
    // T3: Glacial Mantis-Lynx — matching creatures_fire_ice.png!
    // Armored glacier-plate lynx with HUGE CURVED TRANSLUCENT ICE MANTIS SCYTHE FORELIMBS & TWIN FACETED ICE-CRYSTAL WINGS!
    isQuadruped = true;
    torsoPivot.position.set(0, 0.58, 0);
    bodyPivot.scale.setScalar(1.08);

    const body = new THREE.Mesh(makeSculptedTorsoGeo(1.04, 1.22), secondaryMat);
    body.rotation.x = Math.PI / 2; body.position.set(0, 0.14, 0.36); body.castShadow = true;
    // Overlapping layered glacier armor shell on back
    for (let i = 0; i < 4; i++) {
      const shell = new THREE.Mesh(makeBeveledBoxGeo(0.46 - i * 0.04, 0.10, 0.22, 0.03), accentMat);
      shell.position.set(0, 0.30 - i * 0.02, -0.20 + i * 0.20);
      shell.rotation.x = -0.18;
      torsoPivot.add(shell);
    }
    head = makeBeastHeadGroup(secondaryMat, accentMat, glowMat, 'lynx');
    head.position.set(0, 0.30, -0.46);
    const browCrystal = new THREE.Mesh(makeCrystalShardGeo(0.055, 0.26), glowMat);
    browCrystal.position.set(0, 0.18, -0.10); browCrystal.rotation.x = -0.35;
    head.add(browCrystal);
    torsoPivot.add(body, head);

    // SIGNATURE GIANT CURVED ICE MANTIS SCYTHES + TWIN CRYSTAL WINGS!
    for (const s of [-1, 1]) {
      const wing = makeSculptedWing(accentMat, glowMat, s, 1.12, 'crystal');
      wing.position.set(s * 0.20, 0.34, -0.06);
      torsoPivot.add(wing);
      animatedWings.push({ mesh: wing, side: s, baseZ: 0.40, speed: 3.2 });

      const mantisArm = new THREE.Group();
      mantisArm.position.set(s * 0.32, 0.18, -0.32);
      const blade = new THREE.Mesh(makeCurvedScytheGeo(0.82, 0.32, 0.14), accentMat);
      blade.rotation.set(-0.78, s * 0.25, s * 0.18);
      blade.position.set(s * 0.10, -0.16, -0.24);
      const edge = new THREE.Mesh(makeCurvedScytheGeo(0.76, 0.30, 0.05), glowMat);
      edge.rotation.copy(blade.rotation); edge.position.copy(blade.position);
      mantisArm.add(blade, edge);
      torsoPivot.add(mantisArm);
    }
    const fl = makeArticulatedLeg(secondaryMat, accentMat, glowMat, -0.22);
    const fr = makeArticulatedLeg(secondaryMat, accentMat, glowMat, 0.22);
    const bl = makeArticulatedLeg(secondaryMat, accentMat, glowMat, -0.22);
    const br = makeArticulatedLeg(secondaryMat, accentMat, glowMat, 0.22);
    fl.hip.position.set(-0.22, 0.52, -0.26); fr.hip.position.set(0.22, 0.52, -0.26);
    bl.hip.position.set(-0.22, 0.52, 0.32);  br.hip.position.set(0.22, 0.52, 0.32);
    bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);
    leftLeg = fl.hip; rightLeg = fr.hip; backLeftLeg = bl.hip; backRightLeg = br.hip;

    const tail = makeSculptedTail(secondaryMat, accentMat, 0.86, 0.55);
    tail.position.set(0, 0.16, 0.44);
    torsoPivot.add(tail);
    animatedTails.push({ mesh: tail, phase: 0 });
    const flank = new THREE.Group(); flank.position.set(0.32, 0.18, -0.24);
    const lFlank = new THREE.Group(); lFlank.position.set(-0.32, 0.18, -0.24);
    torsoPivot.add(flank, lFlank);
    rightArm = flank; leftArm = lFlank;
    attachWeapon(flank, [0, 0, -0.05], [0, 0, 0], lFlank);

  } else if (form === 'ice_shard_stalker') {
    // T4: Glacier Wraith-Sovereign — levitating legless frost-reaper hovering on a SWIRLING ICICLE BLIZZARD VORTEX, jagged frost crown & floating shard mantle!
    isHovering = true;
    torsoPivot.position.set(0, 0.68, 0);
    bodyPivot.scale.setScalar(1.08);

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.08, 1.12), darkObsidian);
    const iceRib = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.32, 0.24, 0.04), accentMat);
    iceRib.position.set(0, 0.46, -0.08);
    const robe = makeTatteredCape(darkObsidian, accentMat, 0.92, 1.12);
    robe.position.set(0, 0.68, 0.18);
    torsoPivot.add(torso, iceRib, robe);

    // Swirling Icicle Vortex beneath instead of legs!
    const vortex = new THREE.Group();
    vortex.position.y = -0.18;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const icicle = new THREE.Mesh(makeCrystalShardGeo(0.065, 0.48), i % 2 === 0 ? accentMat : glowMat);
      icicle.position.set(Math.cos(a) * 0.34, Math.sin(i) * 0.10, Math.sin(a) * 0.34);
      icicle.rotation.set(Math.PI + 0.2, 0, a * 0.2);
      vortex.add(icicle);
    }
    torsoPivot.add(vortex);
    orbiters.push({ group: vortex, speed: 2.3 });

    for (const s of [-1, 1]) {
      const p = makeFacetedIceCrystalCluster(accentMat, darkObsidian, s);
      p.scale.setScalar(1.25);
      p.position.set(s * 0.38, 0.66, 0);
      torsoPivot.add(p);
    }
    head = new THREE.Group();
    head.position.set(0, 0.90, 0);
    head.add(new THREE.Mesh(makeSculptedHoodGeo(0.28), darkObsidian));
    const eyeSlit = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.06, 0.10, 0.02), glowMat);
    eyeSlit.position.set(0, 0.02, -0.24);
    head.add(eyeSlit, makeCurvedHornPair(accentMat, glowMat, 0.30, 0.48, 0.12));
    torsoPivot.add(head);

    const lArm = makeArticulatedArm(darkObsidian, accentMat, glowMat, -1);
    const rArm = makeArticulatedArm(darkObsidian, accentMat, glowMat, 1);
    lArm.shoulder.position.set(-0.36, 0.60, 0);
    rArm.shoulder.position.set(0.36, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.06], [0, 0, 0], lArm.hand);

  } else if (form === 'ice_aurora_seraph') {
    // T5: Aurora-Seraph Construct — matching creatures_fire_ice.png!
    // 4 MASSIVE IRIDESCENT AURORA WINGS (cyan + lavender prism), STAR-HALO CROWN, horned glacier helm & hovering glacier crystal throne beneath!
    isHovering = true;
    torsoPivot.position.set(0, 0.70, 0);
    bodyPivot.scale.setScalar(1.14);

    const prismViolet = iceCrystalMaterial(0xb794f4);
    const prismMint = iceCrystalMaterial(0x5eead4);
    const lLeg = makeArticulatedLeg(secondaryMat, accentMat, glowMat, -0.14);
    const rLeg = makeArticulatedLeg(secondaryMat, accentMat, glowMat, 0.14);
    lLeg.hip.position.set(-0.14, 0.06, 0);
    rLeg.hip.position.set(0.14, 0.06, 0);
    lLeg.knee.rotation.x = 0.20;
    rLeg.knee.rotation.x = 0.12;
    torsoPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.06, 1.08), accentMat);
    const pelvis = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.18, 0.26, 0.05), secondaryMat);
    pelvis.position.set(0, 0.05, 0);
    const chestDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
    chestDiamond.position.set(0, 0.48, -0.22);
    const coreHalo = makeEmissiveHaloSprite(0x7df3ff, 1.85, 0.65);
    coreHalo.position.set(0, 0.52, 0);
    torsoPivot.add(torso, pelvis, chestDiamond, coreHalo);

    // 4 Massive Iridescent Aurora Wings!
    for (const s of [-1, 1]) {
      const upper = makeSculptedWing(prismMint, prismViolet, s, 1.38, 'crystal');
      upper.position.set(s * 0.22, 0.74, 0.16);
      const lower = makeSculptedWing(accentMat, glowMat, s, 0.98, 'crystal');
      lower.position.set(s * 0.18, 0.46, 0.18);
      lower.rotation.z = -s * 0.36;
      const p = makeFacetedIceCrystalCluster(accentMat, secondaryMat, s);
      p.position.set(s * 0.34, 0.66, 0);
      torsoPivot.add(upper, lower, p);
      animatedWings.push({ mesh: upper, side: s, baseZ: 0.32, speed: 2.5 }, { mesh: lower, side: s, baseZ: -0.22, speed: 2.5 });
    }
    head = new THREE.Group();
    head.position.set(0, 0.92, 0);
    head.add(new THREE.Mesh(makeSculptedHoodGeo(0.24), accentMat));
    const visor = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.06, 0.10, 0.02), glowMat);
    visor.position.set(0, 0.02, -0.22);
    const crown = makeStarHaloCrown(glowMat, prismViolet, 0.46, 8);
    crown.position.set(0, 0.22, 0.14);
    head.add(visor, makeCurvedHornPair(accentMat, glowMat, 0.28, 0.46, 0.08), crown);
    orbiters.push({ group: crown, speed: 1.0 });
    torsoPivot.add(head);

    // Jagged Glacier Spikes Ring orbiting its feet!
    const baseCrystals = new THREE.Group();
    baseCrystals.position.y = 0.04;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.Mesh(makeCrystalShardGeo(0.08, 0.42), i % 2 === 0 ? accentMat : prismViolet);
      sp.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
      sp.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32);
      baseCrystals.add(sp);
    }
    bodyPivot.add(baseCrystals);
    orbiters.push({ group: baseCrystals, speed: -0.8 });

    const lArm = makeArticulatedArm(secondaryMat, accentMat, glowMat, -1);
    const rArm = makeArticulatedArm(secondaryMat, accentMat, glowMat, 1);
    lArm.shoulder.position.set(-0.34, 0.60, 0);
    rArm.shoulder.position.set(0.34, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);

  // =========================================================================
  // THUNDER ELEMENT — 5 EXTRAVAGANT NON-HUMAN FORMS
  // =========================================================================
  } else if (form === 'thunder_beetle') {
    // T1: Sparking Coil-Beetle Wisp — matching creatures_thunder_mag.png!
    // Biomechanical indigo-and-brass scarab beetle, curved tesla pincers with glowing arc bridge, 4 fast-buzzing electric wings!
    isHovering = true;
    torsoPivot.position.set(0, 0.74, 0);
    const carapace = new THREE.Mesh(makeLanternBodyGeo(0.33, 0.54), primaryMat);
    carapace.rotation.x = 0.42; carapace.position.set(0, 0.02, 0.08); carapace.castShadow = true;
    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 20), goldMat);
    goldBand.rotation.x = Math.PI / 2 + 0.4; goldBand.position.set(0, 0.18, 0.04);
    // Electric spark arc bridge between pincer tips!
    const arcBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 6), glowMat);
    arcBridge.rotation.z = Math.PI / 2; arcBridge.position.set(0, 0.76, -0.26);
    torsoPivot.add(carapace, goldBand, arcBridge);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(makeBeveledBoxGeo(0.095, 0.06, 0.05, 0.02), glowMat);
      eye.position.set(s * 0.15, 0.24, -0.24);
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.10, 0.34, -0.12),
        new THREE.Vector3(s * 0.28, 0.58, -0.22),
        new THREE.Vector3(s * 0.14, 0.76, -0.26)
      ]);
      const pincer = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.032, 8, false), goldMat);
      const tipGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), glowMat);
      tipGlow.position.set(s * 0.14, 0.76, -0.26);
      const wingU = makeSculptedWing(iceCrystalMaterial(0x99f6ff), glowMat, s, 0.74, 'crystal');
      wingU.position.set(s * 0.18, 0.28, 0.16);
      const wingL = makeSculptedWing(iceCrystalMaterial(0x60a5fa), glowMat, s, 0.52, 'crystal');
      wingL.position.set(s * 0.16, 0.16, 0.20); wingL.rotation.z = -s * 0.35;
      torsoPivot.add(eye, pincer, tipGlow, wingU, wingL);
      animatedWings.push({ mesh: wingU, side: s, baseZ: 0.26, speed: 15 }, { mesh: wingL, side: s, baseZ: -0.20, speed: 15 });
    }
    const halo = makeEmissiveHaloSprite(0xffd633, 1.35, 0.58);
    halo.position.set(0, 0.28, 0);
    torsoPivot.add(halo);
    const rHand = new THREE.Group(); rHand.position.set(0.34, 0.12, -0.10);
    const lHand = new THREE.Group(); lHand.position.set(-0.34, 0.12, -0.10);
    torsoPivot.add(rHand, lHand);
    rightArm = rHand; leftArm = lHand;
    attachWeapon(rHand, [0, 0, -0.04], [0, 0, 0], lHand);

  } else if (form === 'thunder_chaser') {
    // T2: Volt Chaser — matching creatures_thunder_mag.png!
    // Hunched predatory blue-black lightning beast-ninja with spiky golden-bolt mane, glowing thunder rib scars & ZIGZAG LIGHTNING TAIL!
    const lLeg = makeArticulatedLeg(primaryMat, darkObsidian, glowMat, -0.16);
    const rLeg = makeArticulatedLeg(primaryMat, darkObsidian, glowMat, 0.16);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    torsoPivot.rotation.x = 0.22; // fierce predatory forward hunch!
    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.00, 1.00), primaryMat);
    const sash = new THREE.Mesh(makeBeveledBoxGeo(0.36, 0.12, 0.26, 0.03), goldMat);
    sash.position.set(0, 0.36, -0.06); sash.rotation.z = 0.42;
    torsoPivot.add(torso, sash);
    // Spiky crackling lightning-bolt crest along back & shoulders
    for (let i = 0; i < 4; i++) {
      const bolt = new THREE.Mesh(makeCrystalShardGeo(0.055, 0.38 - i * 0.04), glowMat);
      bolt.position.set(0, 0.72 - i * 0.14, 0.18 + i * 0.05);
      bolt.rotation.x = -0.65;
      torsoPivot.add(bolt);
    }
    head = makeBeastHeadGroup(primaryMat, glowMat, glowMat, 'fox');
    head.position.set(0, 0.84, -0.08);
    torsoPivot.add(head);

    // Signature Zigzag Lightning-Bolt Tail!
    const zigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.18, 0.18),
      new THREE.Vector3(0.14, 0.30, 0.46),
      new THREE.Vector3(-0.14, 0.44, 0.68),
      new THREE.Vector3(0.08, 0.66, 0.94)
    ]);
    const zigTail = new THREE.Mesh(new THREE.TubeGeometry(zigCurve, 12, 0.045, 6, false), glowMat);
    torsoPivot.add(zigTail);
    animatedTails.push({ mesh: zigTail, phase: 0 });

    const lArm = makeArticulatedArm(primaryMat, secondaryMat, glowMat, -1);
    const rArm = makeArticulatedArm(primaryMat, secondaryMat, glowMat, 1);
    lArm.shoulder.position.set(-0.33, 0.58, 0);
    rArm.shoulder.position.set(0.33, 0.58, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);

  } else if (form === 'thunder_raijin_lynx') {
    // T3: Storm-Raijin Lynx — matching creatures_thunder_mag.png!
    // Fierce upright SILVER-WHITE furred lynx warrior, TALL CRACKLING GOLDEN TESLA-ANTLER HORNS, tattered storm-indigo wind scarf & spark gauntlets!
    const whiteFur = clayMaterial(0xe2e8f0, 0.55, 0.12);
    const lLeg = makeArticulatedLeg(whiteFur, primaryMat, goldMat, -0.15);
    const rLeg = makeArticulatedLeg(whiteFur, primaryMat, goldMat, 0.15);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.04, 1.04), whiteFur);
    const waistWrap = new THREE.Mesh(makeBeveledBoxGeo(0.36, 0.18, 0.28, 0.04), primaryMat);
    waistWrap.position.set(0, 0.22, 0);
    const beltGold = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 8, 18), goldMat);
    beltGold.rotation.x = Math.PI / 2; beltGold.position.y = 0.24;
    const scarf = makeFlowingScarf(primaryMat, glowMat, 0.96, 0.22);
    scarf.root.position.set(0, 0.68, 0.16);
    scarfSegments.push(...scarf.segments);
    torsoPivot.add(torso, waistWrap, beltGold, scarf.root);

    head = makeBeastHeadGroup(whiteFur, goldMat, glowMat, 'lynx');
    head.position.set(0, 0.88, 0);
    // Tall crackling golden Tesla-Antler Horns!
    head.add(makeCurvedHornPair(goldMat, glowMat, 0.34, 0.58, 0.10));
    torsoPivot.add(head);

    const lynxTail = makeSculptedTail(whiteFur, glowMat, 0.86, 0.42);
    lynxTail.position.set(0, 0.18, 0.20);
    torsoPivot.add(lynxTail);
    animatedTails.push({ mesh: lynxTail, phase: 0 });

    const lArm = makeArticulatedArm(whiteFur, primaryMat, glowMat, -1);
    const rArm = makeArticulatedArm(whiteFur, primaryMat, glowMat, 1);
    lArm.shoulder.position.set(-0.32, 0.58, 0);
    rArm.shoulder.position.set(0.32, 0.58, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);

  } else if (form === 'thunder_bird') {
    // T4: Thunderbird Shinobi — matching creatures_thunder_mag.png!
    // Regal avian raptor-ninja with sharp golden hawk beak & swept lightning crest, winged indigo-gold pauldrons, SPREAD FEATHERED LIGHTNING WINGS & feathered tail fan!
    bodyPivot.scale.setScalar(1.08);
    const lLeg = makeArticulatedLeg(primaryMat, goldMat, glowMat, -0.15);
    const rLeg = makeArticulatedLeg(primaryMat, goldMat, glowMat, 0.15);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.04, 1.06), primaryMat);
    const harness = new THREE.Mesh(makeBeveledBoxGeo(0.40, 0.32, 0.26, 0.04), goldMat);
    harness.position.set(0, 0.48, -0.07);
    torsoPivot.add(torso, harness);

    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(goldMat, primaryMat, s);
      p.position.set(s * 0.34, 0.66, 0);
      const wing = makeSculptedWing(primaryMat, goldMat, s, 1.15, 'feathered');
      wing.position.set(s * 0.20, 0.64, 0.18);
      torsoPivot.add(p, wing);
      animatedWings.push({ mesh: wing, side: s, baseZ: 0.24, speed: 3.8 });
    }
    head = makeBeastHeadGroup(primaryMat, goldMat, glowMat, 'bird');
    head.position.set(0, 0.90, 0);
    // Sharp swept golden eagle lightning crest!
    for (let i = 0; i < 3; i++) {
      const feather = new THREE.Mesh(makeCrystalShardGeo(0.045, 0.38 - i * 0.05), i === 0 ? glowMat : goldMat);
      feather.position.set(0, 0.20 - i * 0.03, 0.06 + i * 0.06);
      feather.rotation.x = -0.75;
      head.add(feather);
    }
    torsoPivot.add(head);

    // Feathered Raptor Tail Fan
    for (let i = -2; i <= 2; i++) {
      const tf = new THREE.Mesh(makeCrystalShardGeo(0.045, 0.48), i % 2 === 0 ? primaryMat : goldMat);
      tf.position.set(i * 0.07, 0.16, 0.24);
      tf.rotation.set(1.1, i * 0.18, 0);
      torsoPivot.add(tf);
    }
    const lArm = makeArticulatedArm(primaryMat, goldMat, glowMat, -1);
    const rArm = makeArticulatedArm(primaryMat, goldMat, glowMat, 1);
    lArm.shoulder.position.set(-0.34, 0.58, 0);
    rArm.shoulder.position.set(0.34, 0.58, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);

  } else if (form === 'thunder_wyvern') {
    // T5: Raijin-Wyvern Sovereign — matching creatures_thunder_mag.png!
    // Mythic horned dragon-wyvern sovereign, MASSIVE CLAWED DRAGON WINGS, FLOATING RING OF 5 GLOWING RAIJIN TAIKO DRUMS & lightning arcs!
    bodyPivot.scale.setScalar(1.16);
    const lLeg = makeArticulatedLeg(primaryMat, goldMat, glowMat, -0.17);
    const rLeg = makeArticulatedLeg(primaryMat, goldMat, glowMat, 0.17);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.18, 1.08), primaryMat);
    const warPlate = new THREE.Mesh(makeBeveledBoxGeo(0.46, 0.36, 0.28, 0.05), goldMat);
    warPlate.position.set(0, 0.48, -0.08);
    const chestArc = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
    chestArc.position.set(0, 0.48, -0.24);
    torsoPivot.add(torso, warPlate, chestArc);

    for (const s of [-1, 1]) {
      const p = makeLayeredPauldron(goldMat, primaryMat, s);
      p.scale.setScalar(1.24); p.position.set(s * 0.38, 0.66, 0);
      // Massive Clawed Dragon Membrane Wings!
      const wing = makeDragonWing(primaryMat, goldMat, glowMat, s, 1.38);
      wing.position.set(s * 0.22, 0.66, 0.16);
      torsoPivot.add(p, wing);
      animatedWings.push({ mesh: wing, side: s, baseZ: 0.22, speed: 2.8 });
    }
    head = makeBeastHeadGroup(primaryMat, goldMat, glowMat, 'dragon');
    head.position.set(0, 0.92, 0);
    head.add(makeCurvedHornPair(goldMat, glowMat, 0.36, 0.56, 0.20));
    torsoPivot.add(head);

    // Floating Ring of 5 Ornate Raijin Taiko Thunder Drums!
    const drumRing = new THREE.Group();
    drumRing.position.set(0, 0.88, 0.28);
    drumRing.add(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.026, 8, 28), glowMat));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 14), goldMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 12), glowMat);
      face.rotation.x = Math.PI / 2; face.position.copy(drum.position);
      drumRing.add(drum, face);
    }
    torsoPivot.add(drumRing);
    orbiters.push({ group: drumRing, speed: 1.1 });

    const dragTail = makeSculptedTail(primaryMat, goldMat, 1.05, 0.42);
    dragTail.position.set(0, 0.18, 0.22);
    torsoPivot.add(dragTail);
    animatedTails.push({ mesh: dragTail, phase: 0 });

    const lArm = makeArticulatedArm(primaryMat, goldMat, glowMat, -1);
    const rArm = makeArticulatedArm(primaryMat, goldMat, glowMat, 1);
    lArm.shoulder.position.set(-0.38, 0.60, 0);
    rArm.shoulder.position.set(0.38, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);

  // =========================================================================
  // MAGNETIC / GRAVITY ELEMENT — 5 EXTRAVAGANT NON-HUMAN FORMS
  // =========================================================================
  } else if (form === 'mag_orb') {
    // T1: Ferro-Core Orb — sleek floating dark-iron core with glowing violet singularity eye & sculpted levitating shoulder fins (NO spinning orbital ring cage!)
    isHovering = true;
    torsoPivot.position.set(0, 0.72, 0);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), metalMaterial(0x3a3f54, 0.30, 0.82));
    core.position.y = 0.24; core.castShadow = true;
    const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 8, 20), accentMat);
    eyeRing.position.set(0, 0.24, -0.32);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), glowMat);
    pupil.position.set(0, 0.24, -0.33);
    const halo = makeEmissiveHaloSprite(0xc04dff, 1.35, 0.56);
    halo.position.set(0, 0.24, 0);
    torsoPivot.add(core, eyeRing, pupil, halo);

    // Compact sculpted emissive ferro-fins flanking the core (clean silhouette, zero spinning ring cage)
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(makeCrystalShardGeo(0.085, 0.42), secondaryMat);
      fin.position.set(s * 0.40, 0.32, 0.04);
      fin.rotation.z = -s * 0.48;
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), glowMat);
      tip.position.set(s * 0.44, 0.44, 0.04);
      torsoPivot.add(fin, tip);
    }

    const rHand = new THREE.Group(); rHand.position.set(0.46, 0.20, -0.10);
    const lHand = new THREE.Group(); lHand.position.set(-0.46, 0.20, -0.10);
    torsoPivot.add(rHand, lHand);
    rightArm = rHand; leftArm = lHand;
    attachWeapon(rHand, [0, 0, -0.05], [0, 0, 0], lHand);

  } else if (form === 'mag_sentry') {
    // T2: Lodestone Sentry — angular faceted dark-iron automaton with magnetically detached floating arms & glowing violet core
    isHovering = true;
    const ironMat = metalMaterial(0x3f4458, 0.28, 0.85);
    const lLeg = makeArticulatedLeg(ironMat, darkObsidian, glowMat, -0.14);
    const rLeg = makeArticulatedLeg(ironMat, darkObsidian, glowMat, 0.14);
    lLeg.hip.position.set(-0.14, 0.06, 0);
    rLeg.hip.position.set(0.14, 0.06, 0);
    lLeg.knee.rotation.x = 0.18;
    rLeg.knee.rotation.x = 0.12;
    torsoPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), ironMat);
    torso.scale.set(1.05, 1.35, 0.78); torso.position.set(0, 0.42, 0);
    const pelvis = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.16, 0.22, 0.04), darkObsidian);
    pelvis.position.set(0, 0.05, 0);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
    core.position.set(0, 0.44, -0.22);
    torsoPivot.add(torso, pelvis, core);

    head = new THREE.Group();
    head.position.set(0, 0.90, 0);
    const facetHelm = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), ironMat);
    facetHelm.scale.set(0.92, 1.12, 1.05);
    const visor = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.055, 0.08, 0.015), glowMat);
    visor.position.set(0, 0.02, -0.22);
    head.add(facetHelm, visor);
    torsoPivot.add(head);

    const lArm = makeArticulatedArm(ironMat, ironMat, glowMat, -1, 1.0, true);
    const rArm = makeArticulatedArm(ironMat, ironMat, glowMat, 1, 1.0, true);
    lArm.shoulder.position.set(-0.46, 0.56, 0);
    rArm.shoulder.position.set(0.46, 0.56, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.06], [0, 0, 0], lArm.hand);

  } else if (form === 'mag_golem') {
    // T3: Lodestone-Golem Stalker — hulking mineral brute with levitating monolith boulder pauldrons & twin rail-blades
    bodyPivot.scale.setScalar(1.10);
    const stoneMat = clayMaterial(0x2e2a3d, 0.62, 0.42);
    const lLeg = makeArticulatedLeg(stoneMat, darkObsidian, glowMat, -0.20, 1.05);
    const rLeg = makeArticulatedLeg(stoneMat, darkObsidian, glowMat, 0.20, 1.05);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.36, 1.05), stoneMat);
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
    chestCore.position.set(0, 0.46, -0.22);
    torsoPivot.add(torso, chestCore);

    for (const s of [-1, 1]) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), stoneMat);
      boulder.scale.set(1.0, 1.35, 0.9);
      boulder.position.set(s * 0.48, 0.78, 0.04);
      const railBlade = new THREE.Mesh(makeCrystalShardGeo(0.065, 0.62), glowMat);
      railBlade.position.set(s * 0.56, 0.24, -0.18); railBlade.rotation.x = -Math.PI / 2;
      torsoPivot.add(boulder, railBlade);
    }
    head = new THREE.Group();
    head.position.set(0, 0.88, -0.06);
    head.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat));
    const visor = new THREE.Mesh(makeBeveledBoxGeo(0.26, 0.065, 0.08, 0.015), glowMat);
    visor.position.set(0, 0.02, -0.20);
    head.add(visor);
    torsoPivot.add(head);

    const lArm = makeArticulatedArm(stoneMat, darkObsidian, glowMat, -1, 1.18, true);
    const rArm = makeArticulatedArm(stoneMat, darkObsidian, glowMat, 1, 1.18, true);
    lArm.shoulder.position.set(-0.46, 0.58, 0);
    rArm.shoulder.position.set(0.46, 0.58, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.06], [0, 0, 0], lArm.hand);

  } else if (form === 'mag_vortex') {
    // T4: Gravity Vortex Sentinel — armored cosmic sentinel with emissive shoulder prisms & crushing gravity gauntlets (NO bulky orbital ring cage!)
    bodyPivot.scale.setScalar(1.12);
    const steelMat = metalMaterial(0x3a3552, 0.26, 0.84);
    const lLeg = makeArticulatedLeg(steelMat, darkObsidian, glowMat, -0.18, 1.05);
    const rLeg = makeArticulatedLeg(steelMat, darkObsidian, glowMat, 0.18, 1.05);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.22, 1.06), steelMat);
    const chestCore = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), glowMat);
    chestCore.position.set(0, 0.48, -0.22);
    torsoPivot.add(torso, chestCore);

    // Sleek sculpted back-mounted emissive gravity fins (clean silhouette!)
    for (const s of [-1, 1]) {
      const prism = new THREE.Mesh(makeCrystalShardGeo(0.09, 0.52), s < 0 ? glowMat : glowingMaterial(0x38e8ff, 0.92));
      prism.position.set(s * 0.42, 0.72, 0.16);
      prism.rotation.z = -s * 0.36;
      torsoPivot.add(prism);
    }

    head = new THREE.Group();
    head.position.set(0, 0.92, 0);
    head.add(new THREE.Mesh(makeSculptedHoodGeo(0.25), steelMat));
    const visor = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.065, 0.10, 0.02), glowMat);
    visor.position.set(0, 0.02, -0.22);
    const centerCrest = new THREE.Mesh(makeCrystalShardGeo(0.05, 0.34), glowMat);
    centerCrest.position.set(0, 0.22, 0);
    head.add(visor, centerCrest, makeCurvedHornPair(steelMat, glowMat, 0.28, 0.42, 0.06));
    torsoPivot.add(head);

    const lArm = makeArticulatedArm(steelMat, darkObsidian, glowMat, -1, 1.20);
    const rArm = makeArticulatedArm(steelMat, darkObsidian, glowMat, 1, 1.20);
    lArm.shoulder.position.set(-0.42, 0.60, 0);
    rArm.shoulder.position.set(0.42, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.06], [0, 0, 0], lArm.hand);

  } else {
    // T5: Astral Singularity Titan — faceless black-hole helm, levitating monolith pauldrons, starry void cloak & crisp back crystal accents (NO wide orbital ring cage!)
    isHovering = true;
    torsoPivot.position.set(0, 0.66, 0);
    bodyPivot.scale.setScalar(1.16);

    const voidPlate = metalMaterial(0x1f1638, 0.25, 0.86);
    const lLeg = makeArticulatedLeg(voidPlate, darkObsidian, glowMat, -0.15);
    const rLeg = makeArticulatedLeg(voidPlate, darkObsidian, glowMat, 0.15);
    lLeg.hip.position.set(-0.15, 0.06, 0);
    rLeg.hip.position.set(0.15, 0.06, 0);
    lLeg.knee.rotation.x = 0.20;
    rLeg.knee.rotation.x = 0.12;
    torsoPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.16, 1.08), voidPlate);
    const pelvis = new THREE.Mesh(makeBeveledBoxGeo(0.40, 0.18, 0.26, 0.05), voidPlate);
    pelvis.position.set(0, 0.05, 0);
    const starChest = makeStarHaloCrown(glowMat, glowingMaterial(0xffffff), 0.18, 6);
    starChest.position.set(0, 0.48, -0.24);
    const voidCape = makeTatteredCape(clayMaterial(0x190e33, 0.45, 0.25), glowMat, 0.98, 1.10);
    voidCape.position.set(0, 0.70, 0.20);
    const coreHalo = makeEmissiveHaloSprite(0xd46bff, 1.55, 0.56);
    coreHalo.position.set(0, 0.50, 0);
    torsoPivot.add(torso, pelvis, starChest, voidCape, coreHalo);

    // Levitating Asteroid-Shard Monolith Pauldrons + twin emissive back rail-blades
    for (const s of [-1, 1]) {
      const ast = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), voidPlate);
      ast.scale.set(0.95, 1.35, 0.9); ast.position.set(s * 0.46, 0.74, 0);
      const rb = new THREE.Mesh(makeCrystalShardGeo(0.065, 0.52), s < 0 ? glowMat : glowingMaterial(0x38e8ff));
      rb.position.set(s * 0.36, 0.86, 0.22);
      rb.rotation.z = -s * 0.32;
      torsoPivot.add(ast, rb);
    }

    // Faceless Black-Hole Event-Horizon Head (tight emissive corona without huge cage rings)
    head = new THREE.Group();
    head.position.set(0, 0.96, 0);
    const blackHole = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 18), new THREE.MeshBasicMaterial({ color: 0x020105 }));
    const accretionInner = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.030, 8, 24), glowingMaterial(0xffffff));
    const accretionOuter = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 24), glowMat);
    head.add(blackHole, accretionInner, accretionOuter);
    torsoPivot.add(head);

    const lArm = makeArticulatedArm(voidPlate, darkObsidian, glowMat, -1, 1.05, true);
    const rArm = makeArticulatedArm(voidPlate, darkObsidian, glowMat, 1, 1.05, true);
    lArm.shoulder.position.set(-0.42, 0.60, 0);
    rArm.shoulder.position.set(0.42, 0.60, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;
    attachWeapon(rArm.hand, [0, 0, -0.06], [0, 0, 0], lArm.hand);
  }

  return {
    root,
    bodyPivot,
    torsoPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    backLeftLeg,
    backRightLeg,
    weaponPivot,
    scarfSegments,
    animatedWings,
    animatedTails,
    orbiters,
    isHovering,
    isQuadruped,
    elementHex: elem.hex,
    glbInstance: null
  };
}

// =========================================================================
// UPGRADED BIOME-LOCKED ENEMY & BOSS ARCHETYPES
// Anchored 100% faithfully to enemies_archetypes.png across all 5 contracts!
// =========================================================================

export function makeEnemyRig(archetype, biome = 'corporate', bossStyle = 'warden') {
  if (archetype === 'bossWarden') return makeBossRig(biome, bossStyle);
  if (archetype === 'detectorDrone') return makeDroneArchetypeRig(biome);
  if (archetype === 'eliteTracker' && biome === 'jungle') return makeArmoredHoundRig();
  if (biome === 'jungle') return makeReptilianHunterRig(archetype);
  if (biome === 'academy') return makeClockworkWardenRig(archetype);
  if (biome === 'industrial') return makeSteamExoBruteRig(archetype);
  if (biome === 'alien') {
    if (archetype === 'shieldGuard') return makeCarapaceBruteRig();
    if (archetype === 'laserSniper') return makePlasmaStalkerRig();
    return makeGreyBioScoutRig(archetype);
  }
  return makeCorporateEnforcerRig(archetype);
}

// 1. CONTRACT 1 (NEO-TOKYO): Cyber-Tactical Enforcer & Aegis Riot Shield Brute
function makeCorporateEnforcerRig(archetype) {
  const isHeavy = archetype === 'shieldGuard';
  const isSniper = archetype === 'laserSniper';
  const isVip = archetype === 'vipTarget';

  const armorMat = metalMaterial(isVip ? 0x581c87 : (isHeavy ? 0x263248 : 0x334155), 0.30, 0.78);
  const darkMat = clayMaterial(0x161e2e, 0.50, 0.35);
  const visorMat = glowingMaterial(isVip ? 0xffd647 : (isSniper ? 0xff3b5c : 0x38e8ff));
  const trimMat = metalMaterial(0x64748b, 0.25, 0.85);

  const root = new THREE.Group();
  root.add(makeContactShadow(isHeavy ? 0.62 : 0.48, isHeavy ? 0.62 : 0.48, 0.54));
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(isHeavy ? 1.14 : 1.0);
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(armorMat, darkMat, visorMat, -0.16);
  const rLeg = makeArticulatedLeg(armorMat, darkMat, visorMat, 0.16);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(darkMat, isHeavy ? 0.46 : 0.38, 0.22, 0.28, 0.52));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.50, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(isHeavy ? 1.24 : 1.06, 1.04), armorMat);
  const chestPlate = new THREE.Mesh(makeBeveledBoxGeo(isHeavy ? 0.46 : 0.38, 0.32, 0.26, 0.04), darkMat);
  chestPlate.position.set(0, 0.46, -0.07);
  const chestCore = new THREE.Mesh(makeBeveledBoxGeo(0.14, 0.08, 0.05, 0.015), visorMat);
  chestCore.position.set(0, 0.48, -0.21);
  torsoPivot.add(torso, chestPlate, chestCore);

  for (const s of [-1, 1]) {
    const p = makeLayeredPauldron(armorMat, visorMat, s);
    p.scale.setScalar(isHeavy ? 1.24 : 1.05);
    p.position.set(s * (isHeavy ? 0.38 : 0.32), 0.64, 0);
    torsoPivot.add(p);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.90, 0);
  head.add(new THREE.Mesh(makeSculptedHoodGeo(0.25), armorMat));
  const visor = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.09, 0.10, 0.025), visorMat);
  visor.position.set(0, 0.02, -0.22);
  head.add(visor);
  if (isSniper) {
    // Triple red optic recon lenses!
    for (const ox of [-0.09, 0, 0.09]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 10), visorMat);
      lens.rotation.x = Math.PI / 2; lens.position.set(ox, 0.04, -0.26);
      head.add(lens);
    }
  }
  torsoPivot.add(head);

  const lArm = makeArticulatedArm(armorMat, darkMat, visorMat, -1);
  const rArm = makeArticulatedArm(armorMat, darkMat, visorMat, 1);
  lArm.shoulder.position.x = isHeavy ? -0.38 : -0.32;
  rArm.shoulder.position.x = isHeavy ? 0.38 : 0.32;
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  let shieldMesh = null;
  if (isHeavy) {
    // Cyber-Riot Aegis Energy Shield (armored frame + glowing translucent cyan force barrier + light bar!)
    shieldMesh = new THREE.Group();
    const frame = new THREE.Mesh(makeBeveledBoxGeo(0.76, 1.02, 0.08, 0.03), armorMat);
    const barrier = new THREE.Mesh(makeBeveledBoxGeo(0.64, 0.88, 0.09, 0.02), glowingMaterial(0x38e8ff, 0.42));
    const slot = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.10, 0.11, 0.02), glowingMaterial(0x7df9ff));
    slot.position.y = 0.20;
    shieldMesh.add(frame, barrier, slot);
    shieldMesh.position.set(-0.22, 0.70, -0.54);
    bodyPivot.add(shieldMesh);
  }
  if (isSniper) {
    const rifle = new THREE.Mesh(makeBeveledBoxGeo(0.09, 0.12, 0.96, 0.02), darkMat);
    rifle.position.set(0, 0, -0.38);
    const rail = new THREE.Mesh(makeBeveledBoxGeo(0.04, 0.04, 0.84, 0.01), visorMat);
    rail.position.set(0, 0.06, -0.40);
    rArm.hand.add(rifle, rail);
  } else {
    // Crackling Cyber Shock Baton!
    const handle = new THREE.Mesh(makeTaperedLimbGeo(0.032, 0.032, 0.026, 0.62), trimMat);
    handle.rotation.x = Math.PI / 2;
    const stunTip = new THREE.Mesh(makeBeveledBoxGeo(0.07, 0.07, 0.28, 0.02), visorMat);
    stunTip.position.set(0, 0, -0.48);
    rArm.hand.add(handle, stunTip);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.68, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, shieldMesh, alertBadge };
}

// 2A. CONTRACT 2 (JUNGLE): Reptilian Leaf-Cloaked Hunter with Bone Longbow!
function makeReptilianHunterRig(archetype) {
  const isHeavy = archetype === 'shieldGuard';
  const scaleMat = clayMaterial(0x3f8f4b, 0.48, 0.20);
  const leafMat = clayMaterial(0x286636, 0.62, 0.10);
  const boneMat = clayMaterial(0xe7dec8, 0.55, 0.08);
  const amberGlow = glowingMaterial(0xffb703);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.52, 0.52, 0.50));
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(isHeavy ? 1.12 : 1.0);
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(scaleMat, leafMat, boneMat, -0.15);
  const rLeg = makeArticulatedLeg(scaleMat, leafMat, boneMat, 0.15);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(leafMat, 0.38, 0.22, 0.28, 0.52));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.50, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.04, 1.02), scaleMat);
  const leafMantle = makeTatteredCape(leafMat, scaleMat, 0.84, 0.72);
  leafMantle.position.set(0, 0.68, 0.16);
  const strap = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.08, 0.26, 0.02), clayMaterial(0x5c3d28, 0.7));
  strap.position.set(0, 0.42, -0.02); strap.rotation.z = 0.5;
  const tail = makeSculptedTail(scaleMat, leafMat, 0.88, 0.20);
  tail.position.set(0, 0.14, 0.20);
  torsoPivot.add(torso, leafMantle, strap, tail);

  // Leafy feathered shoulder spikes
  for (const s of [-1, 1]) {
    const p = makeSculptedWing(leafMat, scaleMat, s, 0.44, 'feathered');
    p.position.set(s * 0.28, 0.66, 0);
    torsoPivot.add(p);
  }

  // Reptilian Lizard-Warrior Head with snout, leaf-crest & glowing amber eyes!
  const head = makeBeastHeadGroup(scaleMat, leafMat, amberGlow, 'dragon');
  head.position.set(0, 0.88, 0);
  for (let i = 0; i < 4; i++) {
    const crest = new THREE.Mesh(makeCrystalShardGeo(0.042, 0.22), leafMat);
    crest.position.set(0, 0.18 - i * 0.03, 0.04 + i * 0.06); crest.rotation.x = -0.65;
    head.add(crest);
  }
  torsoPivot.add(head);

  const lArm = makeArticulatedArm(scaleMat, leafMat, boneMat, -1);
  const rArm = makeArticulatedArm(scaleMat, leafMat, boneMat, 1);
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  // Curved Bone-Carved Longbow + Arrow Quiver!
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.52, -0.10),
    new THREE.Vector3(0, 0, -0.34),
    new THREE.Vector3(0, 0.52, -0.10)
  ]);
  const bow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 14, 0.032, 8, false), boneMat);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.0, 6), amberGlow);
  string.position.z = -0.10;
  lArm.hand.add(bow, string);

  let shieldMesh = null;
  if (isHeavy) {
    shieldMesh = new THREE.Mesh(makeBeveledBoxGeo(0.74, 0.92, 0.09, 0.04), clayMaterial(0x3b5932, 0.55));
    shieldMesh.position.set(-0.20, 0.68, -0.52);
    bodyPivot.add(shieldMesh);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.65, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, shieldMesh, alertBadge };
}

// 2B. CONTRACT 2 (JUNGLE): Spiked Armored Cyber-Hound (Elite Tracker!)
function makeArmoredHoundRig() {
  const root = new THREE.Group();
  root.add(makeContactShadow(0.62, 0.50, 0.54));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const steelMat = metalMaterial(0x64748b, 0.30, 0.84);
  const darkMat = clayMaterial(0x1f2937, 0.48, 0.38);
  const fireGlow = glowingMaterial(0xff6b26);
  const sonarMat = glowingMaterial(0x38e8ff);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const body = new THREE.Mesh(makeSculptedTorsoGeo(1.00, 1.20), steelMat);
  body.rotation.x = Math.PI / 2; body.position.set(0, 0.14, 0.38); body.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.046, 8, 18), sonarMat);
  collar.position.set(0, 0.18, -0.26);
  // Spiked steel dorsal spine plates!
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(makeCrystalShardGeo(0.055, 0.24), steelMat);
    spike.position.set(0, 0.34, -0.18 + i * 0.18); spike.rotation.x = 0.4;
    torsoPivot.add(spike);
  }
  const tail = makeSculptedTail(steelMat, darkMat, 0.65, 0.35);
  tail.position.set(0, 0.16, 0.44);
  torsoPivot.add(body, collar, tail);

  const head = makeBeastHeadGroup(steelMat, darkMat, fireGlow, 'fox');
  head.position.set(0, 0.26, -0.46);
  // Glowing fiery mechanical jaw!
  const jawGlow = new THREE.Mesh(makeBeveledBoxGeo(0.16, 0.05, 0.14, 0.015), fireGlow);
  jawGlow.position.set(0, -0.08, -0.28);
  head.add(jawGlow);
  torsoPivot.add(head);

  const fl = makeArticulatedLeg(steelMat, darkMat, sonarMat, -0.22);
  const fr = makeArticulatedLeg(steelMat, darkMat, sonarMat, 0.22);
  const bl = makeArticulatedLeg(steelMat, darkMat, sonarMat, -0.22);
  const br = makeArticulatedLeg(steelMat, darkMat, sonarMat, 0.22);
  fl.hip.position.set(-0.22, 0.50, -0.26); fr.hip.position.set(0.22, 0.50, -0.26);
  bl.hip.position.set(-0.22, 0.50, 0.32);  br.hip.position.set(0.22, 0.50, 0.32);
  bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.42, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: bl.hip, rightArm: br.hip, leftLeg: fl.hip, rightLeg: fr.hip, shieldMesh: null, alertBadge };
}

// 3. CONTRACT 3 (ACADEMY): 4-Armed Clockwork Night Warden with Spotlight Staff & Keyring!
function makeClockworkWardenRig(archetype) {
  const isHeavy = archetype === 'shieldGuard';
  const brassMat = metalMaterial(0xb48a4e, 0.28, 0.85);
  const bronzeMat = metalMaterial(0x4a3d31, 0.38, 0.72);
  const redEyeMat = glowingMaterial(0xff3b30);
  const lanternGlow = glowingMaterial(0xffe082);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.52, 0.52, 0.52));
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(isHeavy ? 1.12 : 1.04);
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(bronzeMat, brassMat, brassMat, -0.15);
  const rLeg = makeArticulatedLeg(bronzeMat, brassMat, brassMat, 0.15);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(bronzeMat, 0.38, 0.22, 0.28, 0.52));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.50, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.02, 1.06), bronzeMat);
  const vest = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.34, 0.24, 0.04), brassMat);
  vest.position.set(0, 0.46, -0.06);
  const coatSkirt = makeTatteredCape(clayMaterial(0x272320, 0.65), brassMat, 0.72, 0.78);
  coatSkirt.position.set(0, 0.62, 0.16);
  torsoPivot.add(torso, vest, coatSkirt);

  for (const s of [-1, 1]) {
    const p = makeLayeredPauldron(brassMat, bronzeMat, s);
    p.position.set(s * 0.34, 0.64, 0);
    torsoPivot.add(p);
  }

  // Eerie Horned Owl-Clockwork Head with Glowing Red Monocle Lens!
  const head = new THREE.Group();
  head.position.set(0, 0.90, 0);
  head.add(new THREE.Mesh(makeSculptedHoodGeo(0.24), bronzeMat));
  const monocle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.08, 14), redEyeMat);
  monocle.rotation.x = Math.PI / 2; monocle.position.set(0, 0.04, -0.22);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 16), brassMat);
  ring.position.set(0, 0.04, -0.25);
  head.add(monocle, ring, makeCurvedHornPair(brassMat, bronzeMat, 0.22, 0.32, 0.04));
  torsoPivot.add(head);

  // SIGNATURE 4 ARTICULATED CLOCKWORK ARMS!
  const lArm = makeArticulatedArm(bronzeMat, brassMat, brassMat, -1);
  const rArm = makeArticulatedArm(bronzeMat, brassMat, brassMat, 1);
  const lArm2 = makeArticulatedArm(bronzeMat, brassMat, brassMat, -1, 0.82);
  const rArm2 = makeArticulatedArm(bronzeMat, brassMat, brassMat, 1, 0.82);
  lArm2.shoulder.position.set(-0.30, 0.38, 0.04);
  rArm2.shoulder.position.set(0.30, 0.38, 0.04);
  torsoPivot.add(lArm.shoulder, rArm.shoulder, lArm2.shoulder, rArm2.shoulder);

  // Giant Antique Brass Spotlight Lantern Staff!
  const staff = new THREE.Mesh(makeTaperedLimbGeo(0.032, 0.032, 0.028, 1.52), brassMat);
  staff.position.set(0, 0.86, -0.14);
  const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 12), brassMat);
  lampHead.rotation.x = Math.PI / 2; lampHead.position.set(0, 0.92, -0.18);
  const lampLens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), lanternGlow);
  lampLens.rotation.x = Math.PI / 2; lampLens.position.set(0, 0.92, -0.30);
  rArm.hand.add(staff, lampHead, lampLens);

  // Jangling Golden Keyring on lower left arm!
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.015, 8, 16), brassMat);
  keyRing.position.set(0, -0.06, -0.04);
  for (let i = -1; i <= 1; i++) {
    const key = new THREE.Mesh(makeBeveledBoxGeo(0.028, 0.14, 0.018, 0.005), brassMat);
    key.position.set(i * 0.045, -0.18, -0.04);
    lArm2.hand.add(key);
  }
  lArm2.hand.add(keyRing);

  let shieldMesh = null;
  if (isHeavy) {
    shieldMesh = new THREE.Mesh(makeBeveledBoxGeo(0.76, 0.96, 0.09, 0.03), brassMat);
    shieldMesh.position.set(-0.20, 0.68, -0.54);
    bodyPivot.add(shieldMesh);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.72, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, shieldMesh, alertBadge };
}

// 4. CONTRACT 4 (INDUSTRIAL): Twin-Stack Steam Exoskeleton Brute with Hazard Piston Fists!
function makeSteamExoBruteRig(archetype) {
  const isHeavy = archetype === 'shieldGuard';
  const copperMat = metalMaterial(0x9a643c, 0.36, 0.78);
  const ironMat = metalMaterial(0x3f3f46, 0.38, 0.80);
  const hazardMat = clayMaterial(0xf59e0b, 0.45, 0.25);
  const furnaceGlow = glowingMaterial(0xff6b1a);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.68, 0.68, 0.56));
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(isHeavy ? 1.18 : 1.08);
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(ironMat, copperMat, hazardMat, -0.22, 1.05);
  const rLeg = makeArticulatedLeg(ironMat, copperMat, hazardMat, 0.22, 1.05);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(ironMat, 0.56, 0.26, 0.40, 0.55));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  // Bulky riveted diesel-mech torso + glowing furnace belly grate (anchored cleanly onto pelvis!)
  const chassis = new THREE.Mesh(makeBeveledBoxGeo(0.76, 0.74, 0.54, 0.08), copperMat);
  chassis.position.set(0, 0.37, 0); chassis.castShadow = true;
  const furnaceBelly = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.20, 0.08, 0.02), furnaceGlow);
  furnaceBelly.position.set(0, 0.28, -0.26);
  const hazardStrip = new THREE.Mesh(makeBeveledBoxGeo(0.54, 0.08, 0.06, 0.015), hazardMat);
  hazardStrip.position.set(0, 0.48, -0.27);
  torsoPivot.add(chassis, furnaceBelly, hazardStrip);

  // Twin Vertical Smoking Exhaust Chimney Stacks on Back!
  for (const s of [-1, 1]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.58, 10), ironMat);
    stack.position.set(s * 0.22, 0.92, 0.14);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 6, 12), copperMat);
    rim.rotation.x = Math.PI / 2; rim.position.set(s * 0.22, 1.20, 0.14);
    const pauldron = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.32, 12), copperMat);
    pauldron.rotation.z = Math.PI / 2; pauldron.position.set(s * 0.46, 0.60, 0);
    torsoPivot.add(stack, rim, pauldron);
  }

  // Recessed Armored Helmet with Glowing Amber Furnace Eyes
  const head = new THREE.Group();
  head.position.set(0, 0.70, -0.16);
  head.add(new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.28, 0.26, 0.06), ironMat));
  const visor = new THREE.Mesh(makeBeveledBoxGeo(0.22, 0.075, 0.06, 0.015), furnaceGlow);
  visor.position.set(0, 0.02, -0.13);
  head.add(visor);
  torsoPivot.add(head);

  // Huge Hazard-Striped Hydraulic Piston Arms & Fists!
  const lArm = makeArticulatedArm(ironMat, copperMat, hazardMat, -1, 1.28);
  const rArm = makeArticulatedArm(ironMat, copperMat, hazardMat, 1, 1.28);
  lArm.shoulder.position.set(-0.50, 0.58, 0);
  rArm.shoulder.position.set(0.50, 0.58, 0);
  for (const hand of [lArm.hand, rArm.hand]) {
    const bigFist = new THREE.Mesh(makeBeveledBoxGeo(0.24, 0.26, 0.26, 0.04), hazardMat);
    const knuckle = new THREE.Mesh(makeBeveledBoxGeo(0.26, 0.12, 0.10, 0.02), ironMat);
    knuckle.position.set(0, -0.06, -0.12);
    hand.add(bigFist, knuckle);
  }
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  let shieldMesh = null;
  if (isHeavy) {
    shieldMesh = new THREE.Mesh(makeBeveledBoxGeo(0.86, 1.02, 0.10, 0.03), ironMat);
    const bar = new THREE.Mesh(makeBeveledBoxGeo(0.76, 0.14, 0.12, 0.02), hazardMat);
    bar.position.y = 0.24;
    shieldMesh.add(bar);
    shieldMesh.position.set(-0.22, 0.72, -0.58);
    bodyPivot.add(shieldMesh);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.88, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, shieldMesh, alertBadge };
}

// 5A. CONTRACT 5 (ALIEN): 4-Armed Translucent Brain-Dome Grey Bio-Scout!
function makeGreyBioScoutRig() {
  const greySkin = clayMaterial(0x94b8c8, 0.44, 0.16);
  const cyanGlow = glowingMaterial(0x4dffea);
  const brainMat = clayMaterial(0xf472b6, 0.35, 0.10);
  const glassDomeMat = iceCrystalMaterial(0x7df9ff);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.46, 0.46, 0.45));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(greySkin, greySkin, cyanGlow, -0.13, 0.96);
  const rLeg = makeArticulatedLeg(greySkin, greySkin, cyanGlow, 0.13, 0.96);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(greySkin, 0.32, 0.20, 0.22, 0.50));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.48, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(0.78, 1.04), greySkin);
  torsoPivot.add(torso);

  // Translucent Cranium Dome with Pulsing Glowing Alien Brain inside!
  const head = new THREE.Group();
  head.position.set(0, 0.92, 0);
  const face = new THREE.Mesh(makeSculptedHoodGeo(0.22), greySkin);
  face.scale.set(0.88, 1.05, 0.95);
  const brain = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), brainMat);
  brain.position.set(0, 0.16, 0.04); brain.scale.set(0.95, 0.85, 1.15);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 16), glassDomeMat);
  dome.position.set(0, 0.18, 0.04); dome.scale.set(0.95, 0.95, 1.15);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.07, 0.04, 0.025), cyanGlow);
    eye.position.set(s * 0.09, -0.02, -0.20); eye.rotation.z = -s * 0.25;
    head.add(eye);
  }
  head.add(face, brain, dome);
  torsoPivot.add(head);

  // 4 Slender Alien Arms!
  const lArm = makeArticulatedArm(greySkin, greySkin, cyanGlow, -1, 0.88);
  const rArm = makeArticulatedArm(greySkin, greySkin, cyanGlow, 1, 0.88);
  const lArm2 = makeArticulatedArm(greySkin, greySkin, cyanGlow, -1, 0.78);
  const rArm2 = makeArticulatedArm(greySkin, greySkin, cyanGlow, 1, 0.78);
  lArm.shoulder.position.set(-0.26, 0.60, 0); rArm.shoulder.position.set(0.26, 0.60, 0);
  lArm2.shoulder.position.set(-0.24, 0.40, 0.04); rArm2.shoulder.position.set(0.24, 0.40, 0.04);
  torsoPivot.add(lArm.shoulder, rArm.shoulder, lArm2.shoulder, rArm2.shoulder);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.72, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, shieldMesh: null, alertBadge };
}

// 5B. CONTRACT 5 (ALIEN): Floating Violet Plasma Stalker Sniper!
function makePlasmaStalkerRig() {
  const armorMat = metalMaterial(0x5b4b8a, 0.22, 0.85);
  const darkMat = clayMaterial(0x1e1636, 0.40, 0.45);
  const plasmaGlow = glowingMaterial(0xd946ef);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.46, 0.46, 0.44));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.74, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(0.96, 1.04), armorMat);
  // Orbiting Violet Plasma Ribbons!
  const rib1 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 8, 26), plasmaGlow);
  rib1.position.y = 0.42; rib1.rotation.set(0.7, 0.5, 0);
  const rib2 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 8, 26), glowingMaterial(0x38e8ff));
  rib2.position.y = 0.42; rib2.rotation.set(-0.7, -0.5, 0);
  torsoPivot.add(torso, rib1, rib2);

  // Jet-Thruster Hover Pods instead of feet!
  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(makeTaperedLimbGeo(0.08, 0.09, 0.05, 0.34), armorMat);
    pod.position.set(s * 0.16, 0.06, 0);
    const jet = new THREE.Mesh(makeCrystalShardGeo(0.055, 0.24), plasmaGlow);
    jet.rotation.x = Math.PI; jet.position.set(s * 0.16, -0.28, 0);
    torsoPivot.add(pod, jet);
  }

  // Crested Alien Sniper Helm
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0);
  const helm = new THREE.Mesh(makeSculptedHoodGeo(0.24), armorMat);
  helm.scale.set(0.85, 1.15, 1.25);
  const crest = new THREE.Mesh(makeCrystalShardGeo(0.06, 0.36), armorMat);
  crest.position.set(0, 0.22, 0.12); crest.rotation.x = -0.65;
  const visor = new THREE.Mesh(makeBeveledBoxGeo(0.22, 0.06, 0.10, 0.02), plasmaGlow);
  visor.position.set(0, 0.02, -0.24);
  head.add(helm, crest, visor);
  torsoPivot.add(head);

  const lArm = makeArticulatedArm(armorMat, darkMat, plasmaGlow, -1);
  const rArm = makeArticulatedArm(armorMat, darkMat, plasmaGlow, 1);
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  // Long Glowing Violet Plasma Sniper Rifle!
  const barrel = new THREE.Mesh(makeBeveledBoxGeo(0.10, 0.13, 1.18, 0.02), darkMat);
  barrel.position.set(0, 0, -0.48);
  const plasmaRail = new THREE.Mesh(makeBeveledBoxGeo(0.05, 0.05, 1.05, 0.01), plasmaGlow);
  plasmaRail.position.set(0, 0.07, -0.50);
  rArm.hand.add(barrel, plasmaRail);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.92, 0);
  bodyPivot.add(alertBadge);

  const dummy = () => new THREE.Group();
  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: dummy(), rightLeg: dummy(), shieldMesh: null, isHovering: true, alertBadge };
}

// 5C. CONTRACT 5 (ALIEN): Horned Chitinous Carapace Shield Brute!
function makeCarapaceBruteRig() {
  const chitinMat = clayMaterial(0x3b2447, 0.36, 0.45);
  const fleshMat = clayMaterial(0x6b3248, 0.55, 0.18);
  const hornMat = clayMaterial(0xffb74d, 0.40, 0.20);
  const magmaGlow = glowingMaterial(0xf43f5e);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.72, 0.72, 0.58));
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.18);
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(fleshMat, chitinMat, hornMat, -0.24, 1.04);
  const rLeg = makeArticulatedLeg(fleshMat, chitinMat, hornMat, 0.24, 1.04);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(chitinMat, 0.56, 0.24, 0.36, 0.54));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.42, 1.08), fleshMat);
  const backShell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), chitinMat);
  backShell.position.set(0, 0.52, 0.14); backShell.scale.set(1.15, 1.05, 0.82);
  torsoPivot.add(torso, backShell);

  // Spiked Crustacean Shoulder Plates!
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), chitinMat);
    sh.position.set(s * 0.46, 0.68, 0);
    const sp = new THREE.Mesh(makeCrystalShardGeo(0.065, 0.32), hornMat);
    sp.position.set(s * 0.54, 0.86, 0); sp.rotation.z = -s * 0.35;
    torsoPivot.add(sh, sp);
  }

  // Monstrous Horned Chitinous Alien Head with Giant Forehead Rhino Horn!
  const head = makeBeastHeadGroup(chitinMat, hornMat, magmaGlow, 'dragon');
  head.position.set(0, 0.84, -0.14);
  const rhinoHorn = new THREE.Mesh(makeCrystalShardGeo(0.075, 0.42), hornMat);
  rhinoHorn.position.set(0, 0.14, -0.28); rhinoHorn.rotation.x = 0.55;
  head.add(rhinoHorn);
  torsoPivot.add(head);

  const lArm = makeArticulatedArm(fleshMat, chitinMat, hornMat, -1, 1.26);
  const rArm = makeArticulatedArm(fleshMat, chitinMat, hornMat, 1, 1.26);
  lArm.shoulder.position.set(-0.50, 0.58, 0);
  rArm.shoulder.position.set(0.50, 0.58, 0);
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  // Translucent Violet Alien Bio-Shield!
  const shieldMesh = new THREE.Mesh(makeBeveledBoxGeo(0.84, 1.04, 0.09, 0.04), glowingMaterial(0xc04dff, 0.42));
  shieldMesh.position.set(-0.22, 0.72, -0.60);
  bodyPivot.add(shieldMesh);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.84, 0);
  bodyPivot.add(alertBadge);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, shieldMesh, alertBadge };
}

// 6. BIOME-SPECIFIC DRONES / CRAWLERS / ORBITAL EYES (enemies_archetypes.png!)
function makeDroneArchetypeRig(biome) {
  const root = new THREE.Group();
  root.add(makeContactShadow(0.50, 0.50, 0.46));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const torsoPivot = new THREE.Group();
  bodyPivot.add(torsoPivot);
  const dummy = () => new THREE.Group();

  if (biome === 'alien') {
    // Tentacled Orbital Eye with Glowing Violet Iris, Twin Plasma Rings, 6 Writhing Tentacles & Tractor Cone!
    torsoPivot.position.y = 1.32;
    const eyeMat = metalMaterial(0xdbeafe, 0.22, 0.72);
    const violetGlow = glowingMaterial(0xc04dff);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.40, 20, 20), eyeMat);
    const irisOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.08, 18), violetGlow);
    irisOuter.rotation.x = Math.PI / 2; irisOuter.position.z = -0.36;
    const pupil = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.10, 14), new THREE.MeshBasicMaterial({ color: 0x05020a }));
    pupil.rotation.x = Math.PI / 2; pupil.position.z = -0.37;
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.026, 8, 28), violetGlow);
    ringA.rotation.set(0.75, 0.4, 0);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.026, 8, 28), glowingMaterial(0x4dffea));
    ringB.rotation.set(-0.75, -0.4, 0);
    const tractor = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.15, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xc04dff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    tractor.position.y = -0.78;
    torsoPivot.add(sphere, irisOuter, pupil, ringA, ringB, tractor);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.16, -0.28, Math.sin(a) * 0.16),
        new THREE.Vector3(Math.cos(a) * 0.30, -0.58, Math.sin(a) * 0.30),
        new THREE.Vector3(Math.cos(a) * 0.18, -0.86, Math.sin(a) * 0.18)
      ]);
      torsoPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tCurve, 10, 0.032, 6, false), glowingMaterial(0xa855f7, 0.75)));
    }
  } else if (biome === 'industrial') {
    // 6-Legged Spider Turret Crawler Bot with 5 Red Eyes, Front Pincers & Top Laser Cannon!
    torsoPivot.position.y = 0.56;
    const steelMat = metalMaterial(0x64748b, 0.32, 0.80);
    const darkMat = metalMaterial(0x27272a, 0.38, 0.78);
    const redGlow = glowingMaterial(0xff3b5c);

    const chassis = new THREE.Mesh(makeBeveledBoxGeo(0.74, 0.36, 0.86, 0.10), steelMat);
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 12), darkMat);
    turretBase.position.set(0, 0.24, 0.06);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.72, 10), darkMat);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.28, -0.26);
    const laserTip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), redGlow);
    laserTip.position.set(0, 0.28, -0.62);
    torsoPivot.add(chassis, turretBase, barrel, laserTip);

    // Cluster of 5 glowing red spider-eyes + front serrated pincers!
    for (const [ex, ey] of [[-0.14, 0.02], [-0.07, 0.06], [0, 0.02], [0.07, 0.06], [0.14, 0.02]]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), redGlow);
      eye.position.set(ex, ey, -0.43);
      torsoPivot.add(eye);
    }
    for (const s of [-1, 1]) {
      const pincer = new THREE.Mesh(makeCurvedScytheGeo(0.38, 0.16, 0.06), darkMat);
      pincer.rotation.set(-Math.PI / 2, 0, s * 0.45);
      pincer.position.set(s * 0.22, -0.06, -0.56);
      torsoPivot.add(pincer);
      for (const zOff of [-0.28, 0, 0.28]) {
        const legCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.34, 0.04, zOff),
          new THREE.Vector3(s * 0.66, 0.22, zOff * 1.1),
          new THREE.Vector3(s * 0.78, -0.52, zOff * 1.25)
        ]);
        torsoPivot.add(new THREE.Mesh(new THREE.TubeGeometry(legCurve, 10, 0.042, 6, false), darkMat));
      }
    }
  } else if (biome === 'jungle') {
    // Sculpted Mechanical Scout Falcon (aerodynamic chest, crest head, flapping feathered wings, fanned tail & brass talons!)
    torsoPivot.position.y = 1.48;
    const steelMat = metalMaterial(0x3a4e46, 0.28, 0.82);
    const bronzeMat = metalMaterial(0xb8863b, 0.26, 0.86);
    const featherMat = clayMaterial(0x1f3a2e, 0.52, 0.24);
    const goldGlow = glowingMaterial(0xffd647);

    // Sleek sculpted aerodynamic raptor fuselage + armored bronze breastplate
    const body = new THREE.Mesh(makeSculptedTorsoGeo(0.76, 1.05), steelMat);
    body.rotation.x = Math.PI / 2 - 0.14;
    body.position.set(0, 0.04, 0.16);
    const chestPlate = new THREE.Mesh(makeBeveledBoxGeo(0.42, 0.28, 0.56, 0.08), bronzeMat);
    chestPlate.position.set(0, -0.05, -0.02);

    // Sculpted hawk head with brow crest, glowing optical visor eyes & hooked bronze beak
    const head = new THREE.Group();
    head.position.set(0, 0.18, -0.44);
    const skull = new THREE.Mesh(makeSculptedHoodGeo(0.21), steelMat);
    skull.scale.set(0.95, 0.88, 1.15);
    const beak = new THREE.Mesh(makeCrystalShardGeo(0.075, 0.26), bronzeMat);
    beak.rotation.x = -Math.PI / 2 + 0.26;
    beak.position.set(0, -0.03, -0.22);
    const crest = new THREE.Mesh(makeCrystalShardGeo(0.06, 0.26), goldGlow);
    crest.rotation.x = 0.72;
    crest.position.set(0, 0.16, 0.06);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(makeBeveledBoxGeo(0.08, 0.045, 0.06, 0.01), goldGlow);
      eye.position.set(s * 0.11, 0.03, -0.14);
      eye.rotation.y = s * 0.35;
      head.add(eye);
    }
    head.add(skull, beak, crest);

    // Layered multi-feather tail fan
    const tailGrp = new THREE.Group();
    tailGrp.position.set(0, 0.05, 0.44);
    for (let i = -2; i <= 2; i++) {
      const f = new THREE.Mesh(makeBeveledBoxGeo(0.11, 0.03, 0.48, 0.01), i % 2 === 0 ? featherMat : bronzeMat);
      f.position.set(i * 0.075, -0.02, 0.20);
      f.rotation.y = i * 0.18;
      f.rotation.x = -0.12;
      tailGrp.add(f);
    }

    // Tucked raptor talons beneath fuselage
    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(makeCurvedScytheGeo(0.20, 0.06, 0.04), bronzeMat);
      claw.position.set(s * 0.14, -0.22, 0.06);
      claw.rotation.x = 0.45;
      torsoPivot.add(claw);
    }

    torsoPivot.add(body, chestPlate, head, tailGrp);
    const droneWings = [];
    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.22, 0.12, -0.04);
      const wing = makeSculptedWing(featherMat, goldGlow, s, 1.24, 'feathered');
      const wingTrim = new THREE.Mesh(makeBeveledBoxGeo(0.55, 0.045, 0.14, 0.015), bronzeMat);
      wingTrim.position.set(s * 0.30, 0.04, -0.10);
      wingPivot.add(wing, wingTrim);
      torsoPivot.add(wingPivot);
      droneWings.push({ mesh: wingPivot, side: s, speed: 7.2 });
    }
    torsoPivot.userData.droneWings = droneWings;
  } else {
    // Corporate Aero-Gyro Hover Surveillance Drone
    torsoPivot.position.y = 1.34;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.30, 0.26, 18), metalMaterial(0x334155, 0.24, 0.86));
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), glowingMaterial(0xff3b5c));
    lens.position.set(0, -0.02, -0.30);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.028, 8, 26), glowingMaterial(0x38e8ff));
    ring.rotation.x = Math.PI / 2;
    torsoPivot.add(shell, lens, ring);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.15, 0);
  bodyPivot.add(alertBadge);

  return {
    root, bodyPivot, torsoPivot, head: torsoPivot,
    leftArm: dummy(), rightArm: dummy(), leftLeg: dummy(), rightLeg: dummy(),
    shieldMesh: null, alertBadge,
    animatedWings: torsoPivot.userData.droneWings || []
  };
}

// =========================================================================
// 5 EXTRAVAGANT BIOME FINAL BOSSES (Including THE ARCHON COMMANDER!)
// =========================================================================

function makeBossRig(biome, bossStyle) {
  const isArchon = biome === 'alien' || bossStyle === 'archon';
  const isClockwork = biome === 'academy';
  const isVulcan = biome === 'industrial' || bossStyle === 'magma';
  const isJungle = biome === 'jungle' || bossStyle === 'hunter';

  const cfg = isArchon
    ? { armor: 0x241442, trim: 0xfbbf24, core: 0xc04dff, shield: 0xc04dff }
    : isVulcan
      ? { armor: 0x6b3a24, trim: 0xf59e0b, core: 0xff5500, shield: 0xff6b38 }
      : isClockwork
        ? { armor: 0x5c462f, trim: 0xfbbf24, core: 0xff3b30, shield: 0xffd166 }
        : isJungle
          ? { armor: 0x1e4d33, trim: 0xfbbf24, core: 0x4cf59e, shield: 0x4cf59e }
          : { armor: 0x1e293b, trim: 0x38e8ff, core: 0xff3b5c, shield: 0x38e8ff };

  const armorMat = metalMaterial(cfg.armor, 0.30, 0.78);
  const trimMat = metalMaterial(cfg.trim, 0.22, 0.88);
  const coreMat = glowingMaterial(cfg.core);

  const root = new THREE.Group();
  root.add(makeContactShadow(1.05, 1.05, 0.66));

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.38);
  root.add(bodyPivot);

  const lLeg = makeArticulatedLeg(armorMat, armorMat, trimMat, -0.18);
  const rLeg = makeArticulatedLeg(armorMat, armorMat, trimMat, 0.18);
  bodyPivot.add(lLeg.hip, rLeg.hip, makePelvisBridge(armorMat, 0.46, 0.24, 0.32, 0.52));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.50, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(1.28, 1.08), armorMat);
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), coreMat);
  chestCore.position.set(0, 0.48, -0.24);
  const coreHalo = makeEmissiveHaloSprite(cfg.core, 1.65, 0.68);
  coreHalo.position.set(0, 0.48, 0);
  const royalCape = makeTatteredCape(clayMaterial(cfg.armor, 0.5), trimMat, 1.05, 1.08);
  royalCape.position.set(0, 0.68, 0.22);
  torsoPivot.add(torso, chestCore, coreHalo, royalCape);

  for (const s of [-1, 1]) {
    const p = makeLayeredPauldron(armorMat, trimMat, s);
    p.scale.setScalar(1.36); p.position.set(s * 0.42, 0.66, 0);
    torsoPivot.add(p);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.96, 0);
  head.add(new THREE.Mesh(makeSculptedHoodGeo(0.27), armorMat));
  const visor = new THREE.Mesh(makeBeveledBoxGeo(0.34, 0.085, 0.12, 0.025), coreMat);
  visor.position.set(0, 0.02, -0.24);
  head.add(visor, makeHornedOniMask(armorMat, trimMat, coreMat), makeCurvedHornPair(trimMat, coreMat, 0.36, 0.52, 0.14));
  torsoPivot.add(head);

  // Unique Extravagant Boss Backpieces per Contract!
  if (isArchon) {
    const starCrown = makeStarHaloCrown(glowingMaterial(0xffe066), coreMat, 0.46, 6);
    starCrown.position.set(0, 0.56, 0);
    head.add(starCrown);
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const yOff = i % 2 === 0 ? 0.88 : 0.48;
      const xOff = side * (i % 2 === 0 ? 0.72 : 0.88);
      const planet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), i % 2 === 0 ? coreMat : glowingMaterial(0x38e8ff));
      planet.position.set(xOff, yOff, 0.12);
      const pRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 18), trimMat);
      pRing.position.copy(planet.position); pRing.rotation.x = Math.PI / 2.4;
      torsoPivot.add(planet, pRing);
    }
  } else if (isClockwork) {
    const cog = makeStarHaloCrown(trimMat, coreMat, 0.62, 12);
    cog.position.set(0, 0.74, 0.28);
    torsoPivot.add(cog);
  } else if (isVulcan) {
    for (const s of [-1, 1]) {
      for (const z of [0.10, 0.24]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.62, 8), armorMat);
        stack.position.set(s * 0.26, 0.96, z);
        const flame = makeFlameCrown(coreMat, trimMat, 0.6);
        flame.position.set(s * 0.26, 1.24, z);
        torsoPivot.add(stack, flame);
      }
    }
  } else if (isJungle) {
    const spiritHalo = makeStarHaloCrown(coreMat, trimMat, 0.58, 8);
    spiritHalo.position.set(0, 0.82, 0.28);
    torsoPivot.add(spiritHalo);
  } else {
    for (const s of [-1, 1]) {
      const pod = new THREE.Mesh(makeBeveledBoxGeo(0.22, 0.28, 0.30, 0.04), trimMat);
      pod.position.set(s * 0.44, 0.92, 0.08);
      torsoPivot.add(pod);
    }
  }

  const lArm = makeArticulatedArm(armorMat, armorMat, coreMat, -1, 1.12);
  const rArm = makeArticulatedArm(armorMat, armorMat, coreMat, 1, 1.12);
  lArm.shoulder.position.set(-0.44, 0.62, 0);
  rArm.shoulder.position.set(0.44, 0.62, 0);
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  // Towering Boss Halberd / Glaive (butt sits cleanly above floor!)
  const pole = new THREE.Mesh(makeTaperedLimbGeo(0.036, 0.036, 0.030, 1.60), trimMat);
  pole.position.set(0, 1.18, -0.16);
  const halberdBlade = new THREE.Mesh(makeCurvedScytheGeo(0.68, 0.22, 0.16), coreMat);
  halberdBlade.position.set(0, 1.28, -0.22);
  rArm.hand.add(pole, halberdBlade);

  // 2-Part Relay-Linked Translucent Energy Barrier Dome on EVERY Boss (cracks on Relay 1/2, shatters on Relay 2/2!)
  const domeGroup = new THREE.Group();
  domeGroup.position.set(0, 1.05, 0);
  const wireMatA = new THREE.MeshBasicMaterial({ color: cfg.shield, transparent: true, opacity: 0.32, wireframe: true });
  const shellMatA = new THREE.MeshBasicMaterial({ color: cfg.shield, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const wireMatB = new THREE.MeshBasicMaterial({ color: cfg.shield, transparent: true, opacity: 0.32, wireframe: true });
  const shellMatB = new THREE.MeshBasicMaterial({ color: cfg.shield, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });

  const barrierHalfA = new THREE.Group();
  barrierHalfA.add(
    new THREE.Mesh(new THREE.SphereGeometry(1.12, 12, 10, 0, Math.PI), wireMatA),
    new THREE.Mesh(new THREE.SphereGeometry(1.08, 12, 10, 0, Math.PI), shellMatA)
  );
  const barrierHalfB = new THREE.Group();
  barrierHalfB.add(
    new THREE.Mesh(new THREE.SphereGeometry(1.12, 12, 10, Math.PI, Math.PI), wireMatB),
    new THREE.Mesh(new THREE.SphereGeometry(1.08, 12, 10, Math.PI, Math.PI), shellMatB)
  );
  domeGroup.add(barrierHalfA, barrierHalfB);
  bodyPivot.add(domeGroup);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.24, 0);
  bodyPivot.add(alertBadge);

  return {
    root, bodyPivot, torsoPivot, head,
    leftArm: lArm.shoulder, rightArm: rArm.shoulder,
    leftLeg: lLeg.hip, rightLeg: rLeg.hip,
    shieldMesh: domeGroup,
    barrierHalfA,
    barrierHalfB,
    isArchonDome: true,
    alertBadge
  };
}

// =========================================================================
// ARTICULATED HOSTAGE / ABDUCTED CREW RIG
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

  const lLeg = makeArticulatedLeg(suitMat, bootMat, accentMat, -0.12);
  const rLeg = makeArticulatedLeg(suitMat, bootMat, accentMat, 0.12);
  bodyPivot.add(lLeg.hip, rLeg.hip);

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
  const hair = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.16, 0.38, 0.08), clayMaterial(isAlienCrew ? 0xf8fafc : 0x241d2c, 0.75));
  hair.position.set(0, 0.14, 0.02);
  head.add(skull, hair);

  const lArm = makeArticulatedArm(suitMat, suitMat, accentMat, -1);
  const rArm = makeArticulatedArm(suitMat, suitMat, accentMat, 1);
  lArm.shoulder.position.y = 0.58;
  rArm.shoulder.position.y = 0.58;
  torsoPivot.add(lArm.shoulder, rArm.shoulder);

  return { root, bodyPivot, torsoPivot, head, leftArm: lArm.shoulder, rightArm: rArm.shoulder, leftLeg: lLeg.hip, rightLeg: rLeg.hip, ring: null };
}

// =========================================================================
// SEPARATED LOBBY / LOADOUT PEDESTAL RENDERER (Bright Studio Rim-Lit Showcase!)
// =========================================================================

export class LobbyPedestalRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    this.camera.position.set(0, 1.65, 5.10);
    this.camera.lookAt(0, 1.00, 0);

    this.scene.add(new THREE.AmbientLight(0x88a8d8, 1.25));
    const key = new THREE.DirectionalLight(0xf5f9ff, 2.25);
    key.position.set(2.4, 4.8, 3.8);
    this.scene.add(key);

    this.rimLight = new THREE.PointLight(0xff5a26, 6.2, 12);
    this.rimLight.position.set(-2.4, 2.5, -2.0);
    this.scene.add(this.rimLight);

    const fill = new THREE.PointLight(0x818cf8, 2.6, 10);
    fill.position.set(2.4, 1.5, -1.4);
    this.scene.add(fill);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.18, 32), metalMaterial(0x162033, 0.28, 0.82));
    base.position.y = -0.09;
    this.pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(1.19, 0.028, 8, 36), glowingMaterial(0xff5a26, 0.94));
    this.pedestalRing.rotation.x = Math.PI / 2;
    this.pedestalRing.position.y = 0.005;
    this.scene.add(base, this.pedestalRing);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);
    this.currentRig = null;
    this.t = 0;

    this._active = false;
    this._rafId = null;
    this.animate = this.animate.bind(this);
    this.active = true;
  }

  get active() { return this._active; }
  set active(val) {
    const next = Boolean(val);
    if (next === this._active) return;
    this._active = next;
    if (next) {
      if (!this._rafId) this._rafId = requestAnimationFrame(this.animate);
    } else if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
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
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w > 10 && h > 10 && (w !== this._lastW || h !== this._lastH)) {
      this._lastW = w;
      this._lastH = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  animate() {
    this._rafId = null;
    if (!this._active) return;
    this._rafId = requestAnimationFrame(this.animate);
    this.resize();
    this.t += 0.016;
    this.turntable.rotation.y += 0.010;
    const rig = this.currentRig;
    if (rig) {
      const baseY = rig.isHovering ? 0.70 : (rig.isQuadruped ? 0.54 : 0.52);
      const bob = rig.isHovering ? Math.sin(this.t * 3.0) * 0.08 : Math.sin(this.t * 2.5) * 0.018;
      rig.torsoPivot.position.y = baseY + bob;
      rig.scarfSegments.forEach((seg, idx) => {
        seg.rotation.x = Math.sin(this.t * 3.2 - idx * 0.7) * 0.14;
      });
      rig.animatedWings.forEach(w => {
        w.mesh.rotation.y = -w.side * (0.28 + Math.sin(this.t * w.speed) * 0.18);
      });
      rig.animatedTails.forEach(tl => {
        tl.mesh.rotation.x = Math.sin(this.t * 3.4 + tl.phase) * 0.14;
      });
      rig.orbiters.forEach(o => {
        o.group.rotation.y += 0.016 * o.speed;
      });
    }
    this.renderer.render(this.scene, this.camera);
  }
}
