import * as THREE from '../vendor/three.module.min.js';
import { clayMaterial, metalMaterial, glowingMaterial, iceCrystalMaterial } from './textures.js';
import { assetLoader, getCharacterGLBSpec, getEnemyGLBSpec } from './assetLoader.js';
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
  makeBeastHeadGroup
} from './sculptedMeshes.js';

// =========================================================================
// SHARED ARTICULATED LIMBS & ALERT BADGE
// =========================================================================

function makeArticulatedLeg(thighMat, bootMat, trimMat, xOffset) {
  const hip = new THREE.Group();
  hip.position.set(xOffset, 0.54, 0);
  const thigh = new THREE.Mesh(makeTaperedLimbGeo(0.092, 0.10, 0.070, 0.27), thighMat);
  thigh.castShadow = true;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.set(0, -0.25, 0);
  const shin = new THREE.Mesh(makeTaperedLimbGeo(0.072, 0.068, 0.056, 0.27), bootMat);
  shin.castShadow = true;
  const foot = new THREE.Mesh(makeBeveledBoxGeo(0.13, 0.085, 0.22, 0.025), bootMat);
  foot.position.set(0, -0.25, -0.04);
  foot.castShadow = true;
  const guard = new THREE.Mesh(makeBeveledBoxGeo(0.10, 0.06, 0.06, 0.015), trimMat);
  guard.position.set(0, -0.03, -0.055);
  knee.add(shin, foot, guard);
  hip.add(knee);
  return { hip, knee };
}

function makeArticulatedArm(upperMat, gauntletMat, trimMat, side = 1) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.30, 0.58, 0);
  const upper = new THREE.Mesh(makeTaperedLimbGeo(0.072, 0.076, 0.058, 0.25), upperMat);
  upper.castShadow = true;
  shoulder.add(upper);

  const elbow = new THREE.Group();
  elbow.position.set(0, -0.23, 0);
  elbow.rotation.x = 0.24;
  const forearm = new THREE.Mesh(makeTaperedLimbGeo(0.060, 0.064, 0.048, 0.25), gauntletMat);
  forearm.castShadow = true;
  const hand = new THREE.Group();
  hand.position.set(0, -0.24, 0);
  const fist = new THREE.Mesh(makeBeveledBoxGeo(0.095, 0.095, 0.10, 0.028), trimMat);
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
  if (!badge) return;
  const { stem, dot } = badge.userData;
  if (mode === 'none') { badge.visible = false; return; }
  badge.visible = true;
  const col = mode === 'alert' ? 0xff2e44 : mode === 'suspicious' ? 0xffb703 : mode === 'stunned' ? 0x38e8ff : 0xc084fc;
  stem.material.color.setHex(col);
  dot.material.color.setHex(col);
}

// =========================================================================
// 20 EXTRAVAGANT NON-HUMAN ELEMENT-LOCKED PLAYER RIGS
// Anchored directly to creatures_fire_ice.png & creatures_thunder_mag.png!
// NO ugly static ground rings — crisp contact shadows + animated wings/tails/orbits!
// =========================================================================

export function makeNinjaRig(loadout) {
  const skin = loadout.skin;
  const elem = loadout.element;
  const weapon = loadout.weapon;
  const form = skin.bodyForm || 'fire_lantern';
  const tier = skin.tier || 1;

  const primaryMat = clayMaterial(skin.primary, 0.46, 0.24);
  const secondaryMat = clayMaterial(skin.secondary, 0.38, 0.36);
  const accentMat = skin.elementId === 'ice'
    ? iceCrystalMaterial(skin.accent)
    : metalMaterial(skin.accent, 0.26, 0.72);
  const glowMat = glowingMaterial(skin.glow, 0.98);
  const bladeMat = metalMaterial(0xe2e8f0, 0.16, 0.92);
  const handleMat = clayMaterial(0x161b26, 0.72, 0.15);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.56 + tier * 0.04, 0.56 + tier * 0.04, 0.54));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  // Articulated rig animation handles (uniform API across floating, quadruped, and sovereign forms!)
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

  // Helper to attach equipped weapon to right hand or flank cleanly
  const attachWeapon = (parent, pos = [0, 0, -0.06], rot = [0, 0, 0], dualLeftParent = null) => {
    weaponPivot = new THREE.Group();
    weaponPivot.position.set(...pos);
    weaponPivot.rotation.set(...rot);
    const wMesh = makeSculptedWeapon(weapon.id, bladeMat, glowMat, handleMat);
    weaponPivot.add(wMesh);
    parent.add(weaponPivot);
    if (weapon.id === 'dualDaggers' && dualLeftParent) {
      const wLeft = makeSculptedWeapon('dualDaggers', bladeMat, glowMat, handleMat);
      wLeft.position.set(0, 0, -0.05);
      dualLeftParent.add(wLeft);
    }
  };

  // -----------------------------------------------------------------------
  // CATEGORY A: FLOATING / HOVERING TIER 1 SPIRITS & CONSTRUCTS
  // (Magma Spirit Lantern, Frost-Crystal Wisp, Sparking Coil-Beetle Wisp, Ferro-Core Orb)
  // -----------------------------------------------------------------------
  if (form === 'fire_lantern' || form === 'ice_wisp' || form === 'thunder_beetle' || form === 'mag_orb') {
    isHovering = true;
    torsoPivot.position.set(0, 0.74, 0);
    head.position.set(0, 0.36, 0);
    torsoPivot.add(head);

    if (form === 'fire_lantern') {
      // Tier 1 Fire: Magma Spirit Lantern (charred-iron lantern, glowing flame grin, blazing crown, magma claws)
      const body = new THREE.Mesh(makeLanternBodyGeo(0.36, 0.56), primaryMat);
      body.position.y = -0.10;
      body.castShadow = true;
      const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 18), secondaryMat);
      rimTop.rotation.x = Math.PI / 2; rimTop.position.y = 0.44;
      const flameCrown = new THREE.Mesh(makeCrystalShardGeo(0.14, 0.38), glowMat);
      flameCrown.position.y = 0.45;
      const flameTail = new THREE.Mesh(makeCrystalShardGeo(0.12, 0.32), glowMat);
      flameTail.rotation.x = Math.PI; flameTail.position.y = -0.08;
      const coreHalo = makeEmissiveHaloSprite(skin.glow, 1.35, 0.65);
      coreHalo.position.set(0, 0.20, -0.22);
      // Glowing jack-o'-flame eyes & grin
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(makeBeveledBoxGeo(0.09, 0.06, 0.04, 0.012), glowMat);
        eye.position.set(s * 0.13, 0.22, -0.34);
        eye.rotation.z = -s * 0.25;
        torsoPivot.add(eye);
      }
      const grin = new THREE.Mesh(makeBeveledBoxGeo(0.24, 0.055, 0.04, 0.015), glowMat);
      grin.position.set(0, 0.10, -0.35);
      torsoPivot.add(body, rimTop, flameCrown, flameTail, grin, coreHalo);
      const lArm = makeArticulatedArm(primaryMat, secondaryMat, glowMat, -1);
      const rArm = makeArticulatedArm(primaryMat, secondaryMat, glowMat, 1);
      lArm.shoulder.position.set(-0.38, 0.22, 0);
      rArm.shoulder.position.set(0.38, 0.22, 0);
      torsoPivot.add(lArm.shoulder, rArm.shoulder);
      leftArm = lArm.shoulder; rightArm = rArm.shoulder;
      attachWeapon(rArm.hand, [0, 0, -0.04], [0, 0, 0], lArm.hand);

    } else if (form === 'ice_wisp') {
      // Tier 1 Ice: Frost-Crystal Wisp (luminous spirit body, flame-ice hair, glowing diamond chest, orbiting shards!)
      const spiritBody = new THREE.Mesh(makeSculptedTorsoGeo(0.75, 0.78), accentMat);
      spiritBody.position.y = -0.18;
      const tailSpike = new THREE.Mesh(makeCrystalShardGeo(0.11, 0.34), accentMat);
      tailSpike.rotation.x = Math.PI + 0.25; tailSpike.position.set(0, -0.14, 0.05);
      const headOrb = new THREE.Mesh(makeSculptedHoodGeo(0.25), accentMat);
      headOrb.position.y = 0.44;
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(makeBeveledBoxGeo(0.085, 0.065, 0.04, 0.018), glowMat);
        eye.position.set(s * 0.10, 0.45, -0.23);
        torsoPivot.add(eye);
      }
      const crown = new THREE.Mesh(makeCrystalShardGeo(0.11, 0.32), glowMat);
      crown.position.set(0, 0.68, 0.04); crown.rotation.x = -0.2;
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
      diamond.position.set(0, 0.16, -0.18);
      const halo = makeEmissiveHaloSprite(skin.glow, 1.35, 0.62);
      halo.position.set(0, 0.25, 0);
      torsoPivot.add(spiritBody, tailSpike, headOrb, crown, diamond, halo);

      // Orbiting ice shards!
      const orbitGrp = new THREE.Group();
      orbitGrp.position.y = 0.24;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sh = new THREE.Mesh(makeCrystalShardGeo(0.045, 0.22), accentMat);
        sh.position.set(Math.cos(a) * 0.56, Math.sin(i * 1.4) * 0.16, Math.sin(a) * 0.56);
        sh.rotation.z = a;
        orbitGrp.add(sh);
      }
      torsoPivot.add(orbitGrp);
      orbiters.push({ group: orbitGrp, speed: 1.6 });

      const rHand = new THREE.Group(); rHand.position.set(0.32, 0.18, -0.10);
      const lHand = new THREE.Group(); lHand.position.set(-0.32, 0.18, -0.10);
      torsoPivot.add(rHand, lHand);
      rightArm = rHand; leftArm = lHand;
      attachWeapon(rHand, [0, 0, -0.05], [0, 0, 0], lHand);

    } else if (form === 'thunder_beetle') {
      // Tier 1 Thunder: Sparking Coil-Beetle Wisp (navy-gold carapace, curved stag lightning pincers, translucent buzzing wings)
      const carapace = new THREE.Mesh(makeLanternBodyGeo(0.30, 0.50), primaryMat);
      carapace.rotation.x = 0.45; carapace.position.set(0, 0.04, 0.08);
      carapace.castShadow = true;
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 18), accentMat);
      goldBand.rotation.x = Math.PI / 2 + 0.4; goldBand.position.set(0, 0.18, 0.04);
      torsoPivot.add(carapace, goldBand);

      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(makeBeveledBoxGeo(0.085, 0.055, 0.05, 0.02), glowMat);
        eye.position.set(s * 0.14, 0.24, -0.22);
        // Curved stag-beetle tesla pincer horns!
        const hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.10, 0.34, -0.12),
          new THREE.Vector3(s * 0.24, 0.56, -0.22),
          new THREE.Vector3(s * 0.12, 0.72, -0.26)
        ]);
        const pincer = new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 12, 0.028, 8, false), primaryMat);
        const tipGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), glowMat);
        tipGlow.position.set(s * 0.12, 0.72, -0.26);
        const wing = makeSculptedWing(iceCrystalMaterial(0x99f6ff), glowMat, s, 0.62, 'crystal');
        wing.position.set(s * 0.16, 0.26, 0.18);
        torsoPivot.add(eye, pincer, tipGlow, wing);
        animatedWings.push({ mesh: wing, side: s, baseZ: 0.25, speed: 14 });
      }
      const halo = makeEmissiveHaloSprite(skin.glow, 1.2, 0.55);
      halo.position.set(0, 0.26, 0);
      torsoPivot.add(halo);
      const rHand = new THREE.Group(); rHand.position.set(0.32, 0.12, -0.10);
      const lHand = new THREE.Group(); lHand.position.set(-0.32, 0.12, -0.10);
      torsoPivot.add(rHand, lHand);
      rightArm = rHand; leftArm = lHand;
      attachWeapon(rHand, [0, 0, -0.04], [0, 0, 0], lHand);

    } else {
      // Tier 1 Magnetic: Ferro-Core Orb (segmented dark metallic core + glowing violet singularity eye + orbiting shards!)
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), primaryMat);
      core.position.y = 0.24; core.castShadow = true;
      const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 20), accentMat);
      eyeRing.position.set(0, 0.24, -0.30);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), glowMat);
      pupil.position.set(0, 0.24, -0.31);
      const halo = makeEmissiveHaloSprite(skin.accent, 1.5, 0.68);
      halo.position.set(0, 0.24, 0);
      torsoPivot.add(core, eyeRing, pupil, halo);

      const orbitA = new THREE.Group();
      orbitA.position.y = 0.24;
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 8, 28), glowMat);
      ringA.rotation.x = Math.PI / 2 + 0.32;
      orbitA.add(ringA);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), secondaryMat);
        shard.position.set(Math.cos(a) * 0.56, Math.sin(a * 2) * 0.14, Math.sin(a) * 0.56);
        orbitA.add(shard);
      }
      torsoPivot.add(orbitA);
      orbiters.push({ group: orbitA, speed: 1.9 });

      const rHand = new THREE.Group(); rHand.position.set(0.46, 0.20, -0.10);
      const lHand = new THREE.Group(); lHand.position.set(-0.46, 0.20, -0.10);
      torsoPivot.add(rHand, lHand);
      rightArm = rHand; leftArm = lHand;
      attachWeapon(rHand, [0, 0, -0.05], [0, 0, 0], lHand);
    }

  // -----------------------------------------------------------------------
  // CATEGORY B: QUADRUPED BEASTS & CHIMERAS
  // (Volcanic Fox-Chimera, Glacial Mantis-Lynx, Rime Prowler, Ember Lava Stalker)
  // -----------------------------------------------------------------------
  } else if (form === 'fire_fox_chimera' || form === 'ice_mantis_lynx' || form === 'fire_stalker' || form === 'ice_prowler') {
    isQuadruped = true;
    const isIce = skin.elementId === 'ice';
    const scaleF = tier >= 3 ? 1.08 : 0.94;
    torsoPivot.position.set(0, 0.56, 0);
    bodyPivot.scale.setScalar(scaleF);

    // Horizontal muscular quadruped body + magma/frost glowing seams
    const spineBody = new THREE.Mesh(makeSculptedTorsoGeo(1.05, 1.15), primaryMat);
    spineBody.rotation.x = Math.PI / 2;
    spineBody.position.set(0, 0.14, 0.36);
    spineBody.castShadow = true;
    torsoPivot.add(spineBody);

    // Glowing elemental dorsal mane / crystal ridge
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(makeCrystalShardGeo(0.08 - i * 0.01, 0.34 - i * 0.03), isIce ? accentMat : glowMat);
      fin.position.set(0, 0.28, -0.22 + i * 0.20);
      fin.rotation.x = 0.55;
      torsoPivot.add(fin);
    }

    // 4 Articulated beast legs
    const fl = makeArticulatedLeg(primaryMat, secondaryMat, glowMat, -0.21);
    const fr = makeArticulatedLeg(primaryMat, secondaryMat, glowMat, 0.21);
    const bl = makeArticulatedLeg(primaryMat, secondaryMat, glowMat, -0.21);
    const br = makeArticulatedLeg(primaryMat, secondaryMat, glowMat, 0.21);
    fl.hip.position.set(-0.21, 0.52, -0.26);
    fr.hip.position.set(0.21, 0.52, -0.26);
    bl.hip.position.set(-0.21, 0.52, 0.32);
    br.hip.position.set(0.21, 0.52, 0.32);
    bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);
    leftLeg = fl.hip; rightLeg = fr.hip; backLeftLeg = bl.hip; backRightLeg = br.hip;

    // Beast head with snout, glowing eyes & swept ears
    head = makeBeastHeadGroup(primaryMat, accentMat, glowMat, isIce ? 'lynx' : 'fox');
    head.position.set(0, 0.28, -0.44);
    torsoPivot.add(head);

    // Flowing blazing / frost tail
    const tail = makeSculptedTail(secondaryMat, isIce ? accentMat : glowMat, 0.86, 0.52);
    tail.position.set(0, 0.16, 0.44);
    torsoPivot.add(tail);
    animatedTails.push({ mesh: tail, phase: 0 });

    if (form === 'ice_mantis_lynx') {
      // Translucent faceted crystal wings + curved mantis ice fore-blades!
      for (const s of [-1, 1]) {
        const wing = makeSculptedWing(accentMat, glowMat, s, 0.88, 'crystal');
        wing.position.set(s * 0.18, 0.30, -0.05);
        torsoPivot.add(wing);
        animatedWings.push({ mesh: wing, side: s, baseZ: 0.35, speed: 3.4 });

        const scythe = new THREE.Mesh(makeCrystalShardGeo(0.06, 0.55), accentMat);
        scythe.position.set(s * 0.28, -0.10, -0.34);
        scythe.rotation.set(-0.9, 0, s * 0.2);
        torsoPivot.add(scythe);
      }
    }
    if (form === 'fire_fox_chimera') {
      // Blazing collar mane + flank weapon harness!
      const mane = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 8, 16), glowMat);
      mane.position.set(0, 0.24, -0.32);
      torsoPivot.add(mane);
    }

    const flankMount = new THREE.Group();
    flankMount.position.set(0.30, 0.18, -0.20);
    const leftFlank = new THREE.Group();
    leftFlank.position.set(-0.30, 0.18, -0.20);
    torsoPivot.add(flankMount, leftFlank);
    rightArm = flankMount; leftArm = leftFlank;
    attachWeapon(flankMount, [0, 0, -0.06], [0, 0, 0], leftFlank);

  // -----------------------------------------------------------------------
  // CATEGORY C: UPRIGHT EXTRAVAGANT BEAST-WARRIORS, CONSTRUCTS & TIER 5 SOVEREIGNS
  // (All remaining Tiers 2–5: Kitsune-Dragon, Aurora-Seraph, Raijin-Lynx, Thunderbird,
  //  Raijin-Wyvern, Lodestone Sentry/Golem, Vortex Sentinel, Astral Singularity Titan)
  // -----------------------------------------------------------------------
  } else {
    const isMassive = tier >= 4;
    const scaleU = tier === 5 ? 1.15 : tier === 4 ? 1.08 : 1.0;
    bodyPivot.scale.setScalar(scaleU);
    if (form === 'ice_aurora_seraph' || form === 'mag_sentry' || form === 'mag_singularity_titan') {
      isHovering = true;
    }

    const lLeg = makeArticulatedLeg(primaryMat, secondaryMat, accentMat, -0.15);
    const rLeg = makeArticulatedLeg(primaryMat, secondaryMat, accentMat, 0.15);
    bodyPivot.add(lLeg.hip, rLeg.hip);
    leftLeg = lLeg.hip; rightLeg = rLeg.hip;

    const torso = new THREE.Mesh(makeSculptedTorsoGeo(isMassive ? 1.18 : 1.02, 1.04), primaryMat);
    torso.castShadow = true;
    const chestPlate = new THREE.Mesh(makeBeveledBoxGeo(isMassive ? 0.44 : 0.36, 0.28, 0.24, 0.05), secondaryMat);
    chestPlate.position.set(0, 0.46, -0.08);
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), glowMat);
    chestCore.position.set(0, 0.46, -0.21);
    const coreHalo = makeEmissiveHaloSprite(skin.glow, tier === 5 ? 1.65 : 1.15, 0.55);
    coreHalo.position.set(0, 0.46, -0.16);
    torsoPivot.add(torso, chestPlate, chestCore, coreHalo);

    // Articulated arms (detached floating for Lodestone Sentry / Golem!)
    const lArm = makeArticulatedArm(primaryMat, secondaryMat, accentMat, -1);
    const rArm = makeArticulatedArm(primaryMat, secondaryMat, accentMat, 1);
    const armSpread = form === 'mag_sentry' || form === 'mag_golem' ? 0.42 : (isMassive ? 0.36 : 0.31);
    lArm.shoulder.position.set(-armSpread, 0.58, 0);
    rArm.shoulder.position.set(armSpread, 0.58, 0);
    torsoPivot.add(lArm.shoulder, rArm.shoulder);
    leftArm = lArm.shoulder; rightArm = rArm.shoulder;

    // Distinct Sculpted Head per Creature Archetype
    if (form === 'mag_singularity_titan') {
      // Faceless Black-Hole Event-Horizon Head with glowing violet accretion halo!
      head = new THREE.Group();
      head.position.set(0, 0.90, 0);
      const voidHole = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), clayMaterial(0x030208, 0.95, 0.0));
      const horizon = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.042, 10, 26), glowMat);
      const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 8, 28), accentMat);
      outerHalo.rotation.x = 0.45;
      head.add(voidHole, horizon, outerHalo);
      orbiters.push({ group: outerHalo, speed: 2.2 });
    } else if (form === 'thunder_bird') {
      head = makeBeastHeadGroup(primaryMat, accentMat, glowMat, 'bird');
      head.position.set(0, 0.88, 0);
    } else if (form === 'fire_kitsune_dragon' || form === 'thunder_wyvern') {
      head = makeBeastHeadGroup(primaryMat, accentMat, glowMat, 'dragon');
      head.position.set(0, 0.90, 0);
    } else if (form === 'thunder_raijin_lynx' || form === 'thunder_chaser') {
      head = makeBeastHeadGroup(primaryMat, accentMat, glowMat, 'lynx');
      head.position.set(0, 0.88, 0);
    } else {
      // Armored Construct / Seraph / Brute Helmet + Visor
      head = new THREE.Group();
      head.position.set(0, 0.88, 0);
      const helm = new THREE.Mesh(makeSculptedHoodGeo(0.25), primaryMat);
      const visor = new THREE.Mesh(makeBeveledBoxGeo(0.30, 0.075, 0.10, 0.025), glowMat);
      visor.position.set(0, 0.02, -0.22);
      head.add(helm, visor);
      if (form === 'fire_brute' || form === 'mag_vortex' || form === 'ice_aurora_seraph') {
        head.add(makeHornedOniMask(secondaryMat, accentMat, glowMat));
      }
    }
    torsoPivot.add(head);

    // Shoulder Pauldrons (Ice crystals / Levitating Asteroid Monoliths / Winged / Layered Armor)
    for (const s of [-1, 1]) {
      let pauldron;
      if (skin.elementId === 'ice') {
        pauldron = makeFacetedIceCrystalCluster(accentMat, primaryMat, s);
      } else if (skin.elementId === 'magnetic') {
        pauldron = new THREE.Group();
        const monolith = new THREE.Mesh(new THREE.DodecahedronGeometry(tier >= 4 ? 0.22 : 0.17, 0), secondaryMat);
        monolith.scale.set(0.9, 1.25, 0.85);
        const vein = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 6, 14), glowMat);
        vein.rotation.x = Math.PI / 2;
        pauldron.add(monolith, vein);
      } else {
        pauldron = makeLayeredPauldron(secondaryMat, accentMat, s);
      }
      pauldron.position.set(s * (armSpread + 0.03), 0.64, 0);
      torsoPivot.add(pauldron);
    }

    // Extravagant Tier-Specific Back Silhouettes matching reference sheets!
    if (form === 'fire_kitsune_dragon') {
      // 6 Sweeping Blazing Fox Tails + Floating Solar Halo Ring!
      for (let i = 0; i < 6; i++) {
        const fan = (i - 2.5) * 0.34;
        const tail = makeSculptedTail(secondaryMat, glowMat, 0.96, 0.68);
        tail.position.set(Math.sin(fan) * 0.22, 0.22, 0.20);
        tail.rotation.y = fan;
        tail.rotation.z = -fan * 0.55;
        torsoPivot.add(tail);
        animatedTails.push({ mesh: tail, phase: i * 0.6 });
      }
      const solarRing = new THREE.Group();
      solarRing.position.set(0, 0.72, 0.26);
      const ringTorus = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.030, 8, 28), glowMat);
      solarRing.add(ringTorus);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const orb = new THREE.Mesh(makeCrystalShardGeo(0.06, 0.22), glowMat);
        orb.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
        orb.rotation.z = a - Math.PI / 2;
        solarRing.add(orb);
      }
      torsoPivot.add(solarRing);
      orbiters.push({ group: solarRing, speed: 0.9 });

    } else if (form === 'ice_aurora_seraph') {
      // 4 Iridescent Aurora-Crystal Wings + Floating Star Halo Crown!
      for (const s of [-1, 1]) {
        const upperWing = makeSculptedWing(accentMat, glowMat, s, 1.15, 'crystal');
        upperWing.position.set(s * 0.20, 0.68, 0.16);
        const lowerWing = makeSculptedWing(secondaryMat, accentMat, s, 0.82, 'crystal');
        lowerWing.position.set(s * 0.16, 0.44, 0.18);
        lowerWing.rotation.z = -s * 0.35;
        torsoPivot.add(upperWing, lowerWing);
        animatedWings.push({ mesh: upperWing, side: s, baseZ: 0.28, speed: 2.6 });
        animatedWings.push({ mesh: lowerWing, side: s, baseZ: -0.20, speed: 2.6 });
      }
      const starHalo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 8, 8), glowMat);
      starHalo.position.set(0, 1.06, 0.14);
      torsoPivot.add(starHalo);
      orbiters.push({ group: starHalo, speed: 1.1 });

    } else if (form === 'thunder_wyvern') {
      // Massive Scaled Lightning Wings + Ring of 5 Floating Raijin Taiko Thunder Drums!
      for (const s of [-1, 1]) {
        const wing = makeSculptedWing(primaryMat, accentMat, s, 1.16, 'feathered');
        wing.position.set(s * 0.22, 0.62, 0.16);
        torsoPivot.add(wing);
        animatedWings.push({ mesh: wing, side: s, baseZ: 0.22, speed: 3.1 });
      }
      const drumRing = new THREE.Group();
      drumRing.position.set(0, 0.78, 0.24);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.024, 8, 24), glowMat);
      drumRing.add(arc);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), accentMat);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0);
        drumRing.add(drum);
      }
      torsoPivot.add(drumRing);
      orbiters.push({ group: drumRing, speed: 1.2 });

    } else if (form === 'thunder_bird') {
      for (const s of [-1, 1]) {
        const wing = makeSculptedWing(secondaryMat, accentMat, s, 0.88, 'feathered');
        wing.position.set(s * 0.20, 0.60, 0.16);
        torsoPivot.add(wing);
        animatedWings.push({ mesh: wing, side: s, baseZ: 0.20, speed: 3.8 });
      }

    } else if (form === 'mag_vortex' || form === 'mag_singularity_titan') {
      // Orbiting Gravity Rings & Floating Rail-Blades!
      const orbitGrp = new THREE.Group();
      orbitGrp.position.set(0, 0.52, 0);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.028, 8, 28), glowMat);
      r1.rotation.set(Math.PI / 2 + 0.42, 0.25, 0);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.022, 8, 28), accentMat);
      r2.rotation.set(Math.PI / 2 - 0.38, -0.35, 0);
      orbitGrp.add(r1, r2);
      if (form === 'mag_singularity_titan') {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const rb = new THREE.Mesh(makeCrystalShardGeo(0.055, 0.42), glowMat);
          rb.position.set(Math.cos(a) * 0.72, 0.15, Math.sin(a) * 0.72);
          rb.rotation.x = Math.PI / 2;
          orbitGrp.add(rb);
        }
      }
      torsoPivot.add(orbitGrp);
      orbiters.push({ group: orbitGrp, speed: 1.7 });
    }

    // Flowing elemental scarf/cloak ribbon for upright warriors
    const scarf = makeFlowingScarf(secondaryMat, glowMat, 0.80, 0.18);
    scarf.root.position.set(0, 0.66, 0.18);
    torsoPivot.add(scarf.root);
    scarfSegments.push(...scarf.segments);

    attachWeapon(rArm.hand, [0, 0, -0.05], [0, 0, 0], lArm.hand);
  }

  const rig = {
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

  // Mount real CC0 .glb character mesh when spec is defined (keeps elemental wings/tails/orbiters/halos!)
  const charSpec = getCharacterGLBSpec(skin);
  if (charSpec) {
    const glbHolder = new THREE.Group();
    bodyPivot.add(glbHolder);
    assetLoader.attachToRig(glbHolder, charSpec.path, charSpec, (inst) => {
      rig.glbInstance = inst;
      // Hide procedural fallback limbs/head while preserving elemental wings, tails, orbiters & weapon
      if (leftLeg) leftLeg.visible = false;
      if (rightLeg) rightLeg.visible = false;
      if (backLeftLeg) backLeftLeg.visible = false;
      if (backRightLeg) backRightLeg.visible = false;
      if (head) head.visible = false;
      const keepSet = new Set([
        ...animatedWings.map(w => w.mesh),
        ...(!isQuadruped ? animatedTails.map(t => t.mesh) : []),
        ...orbiters.map(o => o.group),
        weaponPivot
      ]);
      for (const child of torsoPivot.children) {
        if (!keepSet.has(child) && !child.isSprite) child.visible = false;
      }
    });
  }

  return rig;
}

export function setNinjaExpression() {
  // Handled dynamically by glowing eye intensity & elemental bloom
}

function attachEnemyGLB(rig, archetype, biome) {
  const spec = getEnemyGLBSpec(archetype, biome);
  const glbHolder = new THREE.Group();
  rig.bodyPivot.add(glbHolder);
  rig.glbInstance = null;
  assetLoader.attachToRig(glbHolder, spec.path, spec, (inst) => {
    rig.glbInstance = inst;
    for (const child of rig.bodyPivot.children) {
      if (child === glbHolder || child === rig.alertBadge || child === rig.shieldMesh) continue;
      child.visible = false;
    }
  });
  return rig;
}

// =========================================================================
// BIOME-RESKINNED ARTICULATED ENEMIES (Matching enemies_archetypes.png!)
// ZERO static ground hoops — crisp contact shadows & real animated CC0 GLBs!
// =========================================================================

export function makeEnemyRig(archetype, biome = 'corporate', bossStyle = 'warden') {
  if (archetype === 'bossWarden') return attachEnemyGLB(makeBossRig(biome, bossStyle), archetype, biome);
  if (archetype === 'detectorDrone') return attachEnemyGLB(makeDroneArchetypeRig(biome), archetype, biome);
  if (archetype === 'eliteTracker' && biome === 'jungle') return attachEnemyGLB(makeArmoredHoundRig(), archetype, biome);
  return attachEnemyGLB(makeStandardEnemyRig(archetype, biome), archetype, biome);
}

function makeStandardEnemyRig(archetype, biome = 'corporate') {

  const root = new THREE.Group();
  root.add(makeContactShadow(0.48, 0.48, 0.52));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const isAlien = biome === 'alien';
  const isIndustrial = biome === 'industrial';
  const isAcademy = biome === 'academy';
  const isJungle = biome === 'jungle';
  const isHeavy = archetype === 'shieldGuard' || archetype === 'vipTarget';

  const palettes = {
    corporate:  { armor: 0x263244, vest: 0x1a2230, trim: 0x38e8ff, visor: 0x38f2ff },
    jungle:     { armor: 0x2e4a2b, vest: 0x456b38, trim: 0xffb703, visor: 0xffd647 },
    academy:    { armor: 0x2e2a24, vest: 0x4a3f30, trim: 0xffd166, visor: 0xff5252 }, // Clockwork Midnight Warden!
    industrial: { armor: 0x4a382b, vest: 0x6b4d35, trim: 0xff9f43, visor: 0xff7b26 }, // Heavy Steam Exo-Unit!
    alien:      { armor: 0x354059, vest: 0x241d42, trim: 0xc04dff, visor: 0x4dffea }  // Grey Scout / Plasma Stalker / Carapace Brute!
  };
  const pal = palettes[biome] || palettes.corporate;

  const armorMat = clayMaterial(isAlien && archetype === 'shieldGuard' ? 0x3a1c36 : pal.armor, 0.48, isIndustrial ? 0.55 : 0.25);
  const vestMat = clayMaterial(pal.vest, 0.44, 0.35);
  const trimMat = metalMaterial(pal.trim, 0.28, 0.78);
  const visorMat = glowingMaterial(archetype === 'vipTarget' ? 0xffd647 : (archetype === 'laserSniper' ? 0xff3b5c : pal.visor));

  const scale = archetype === 'shieldGuard' ? 1.15 : (archetype === 'vipTarget' ? 1.12 : 1.0);
  bodyPivot.scale.setScalar(scale);

  const leftLegObj = makeArticulatedLeg(armorMat, armorMat, trimMat, -0.14);
  const rightLegObj = makeArticulatedLeg(armorMat, armorMat, trimMat, 0.14);
  bodyPivot.add(leftLegObj.hip, rightLegObj.hip);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const torso = new THREE.Mesh(makeSculptedTorsoGeo(isHeavy ? 1.20 : 1.0, 1.02), armorMat);
  torso.castShadow = true;
  const vest = new THREE.Mesh(makeBeveledBoxGeo(isHeavy ? 0.48 : 0.38, 0.36, 0.30, 0.05), vestMat);
  vest.position.set(0, 0.42, 0);
  torsoPivot.add(torso, vest);

  // Industrial Dual Exhaust Smokestacks on Exo-Armor Guards!
  if (isIndustrial) {
    for (const s of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 8), trimMat);
      pipe.position.set(s * 0.16, 0.84, 0.14);
      torsoPivot.add(pipe);
    }
    const furnaceCore = new THREE.Mesh(makeBeveledBoxGeo(0.20, 0.14, 0.08, 0.02), visorMat);
    furnaceCore.position.set(0, 0.44, -0.16);
    torsoPivot.add(furnaceCore);
  }

  // Head per Biome Archetype
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0);
  torsoPivot.add(head);

  if (isAlien && archetype === 'patrolGuard') {
    // 4-Armed Grey Scout with bulbous glowing cyan cranium!
    const cranium = new THREE.Mesh(makeLanternBodyGeo(0.26, 0.40), iceCrystalMaterial(0x7dd3fc));
    cranium.position.y = -0.10;
    const eyes = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.08, 0.08, 0.025), visorMat);
    eyes.position.set(0, 0.02, -0.22);
    head.add(cranium, eyes);
  } else if (isAlien && archetype === 'shieldGuard') {
    // Horned Carapace Brute!
    const skull = new THREE.Mesh(makeSculptedHoodGeo(0.26), armorMat);
    head.add(skull, makeHornedOniMask(vestMat, trimMat, visorMat));
  } else if (isJungle) {
    // Reptilian Camo Jungle Hunter head!
    const beast = makeBeastHeadGroup(armorMat, vestMat, visorMat, 'fox');
    head.add(beast);
  } else {
    const helm = new THREE.Mesh(makeSculptedHoodGeo(0.24), armorMat);
    const visor = new THREE.Mesh(makeBeveledBoxGeo(0.30, 0.085, 0.10, 0.025), visorMat);
    visor.position.set(0, 0.02, -0.21);
    head.add(helm, visor);
    if (archetype === 'vipTarget') {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 8, 18), glowingMaterial(0xffd647));
      crown.rotation.x = Math.PI / 2; crown.position.y = 0.24;
      head.add(crown);
    }
  }

  for (const s of [-1, 1]) {
    const p = makeLayeredPauldron(vestMat, trimMat, s);
    p.position.set(s * (isHeavy ? 0.36 : 0.30), 0.62, 0);
    torsoPivot.add(p);
  }

  const leftArmObj = makeArticulatedArm(armorMat, vestMat, trimMat, -1);
  const rightArmObj = makeArticulatedArm(armorMat, vestMat, trimMat, 1);
  leftArmObj.shoulder.position.x = isHeavy ? -0.36 : -0.30;
  rightArmObj.shoulder.position.x = isHeavy ? 0.36 : 0.30;
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  // Extra arms for Academy Clockwork Night Warden & Alien Grey Scout!
  if (isAcademy || (isAlien && archetype === 'patrolGuard')) {
    const l2 = makeArticulatedArm(armorMat, vestMat, trimMat, -1);
    const r2 = makeArticulatedArm(armorMat, vestMat, trimMat, 1);
    l2.shoulder.position.set(-0.28, 0.38, 0.04); l2.shoulder.scale.setScalar(0.8);
    r2.shoulder.position.set(0.28, 0.38, 0.04); r2.shoulder.scale.setScalar(0.8);
    torsoPivot.add(l2.shoulder, r2.shoulder);
  }

  // Distinct Archetype Equipment
  let shieldMesh = null;
  if (archetype === 'shieldGuard') {
    shieldMesh = new THREE.Mesh(
      makeBeveledBoxGeo(0.76, 0.94, 0.08, 0.03),
      isAlien ? glowingMaterial(0xc04dff, 0.42) : glowingMaterial(0x38e8ff, 0.40)
    );
    shieldMesh.position.set(-0.18, 0.66, -0.52);
    bodyPivot.add(shieldMesh);
  } else if (archetype === 'laserSniper') {
    const rifle = new THREE.Mesh(makeBeveledBoxGeo(0.08, 0.11, 0.88, 0.02), metalMaterial(0x161b26, 0.25, 0.88));
    rifle.position.set(0, 0, -0.36);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), visorMat);
    scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.08, -0.25);
    rightArmObj.hand.add(rifle, scope);
  } else if (isAcademy) {
    // Clockwork Warden Lantern Staff!
    const staff = new THREE.Mesh(makeTaperedLimbGeo(0.028, 0.03, 0.026, 1.35), trimMat);
    staff.position.set(0, 0.72, -0.14);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.09, 0.18, 10), visorMat);
    lantern.position.set(0, 0.78, -0.14);
    rightArmObj.hand.add(staff, lantern);
  } else if (isJungle) {
    // Bone Longbow!
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.45, -0.10),
      new THREE.Vector3(0, 0, -0.28),
      new THREE.Vector3(0, 0.45, -0.10)
    ]);
    const bow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 12, 0.026, 6, false), trimMat);
    leftArmObj.hand.add(bow);
  } else {
    // Shock Baton / Plasma Rifle
    const baton = new THREE.Mesh(makeTaperedLimbGeo(0.03, 0.03, 0.025, 0.56), trimMat);
    baton.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(makeBeveledBoxGeo(0.05, 0.05, 0.20, 0.015), visorMat);
    tip.position.set(0, 0, -0.46);
    rightArmObj.hand.add(baton, tip);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.65, 0);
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
    alertBadge
  };
}

// Armored Jungle Tracking Hound (Only spawned in Contract 2 Jungle — NEVER in Academy!)
function makeArmoredHoundRig() {
  const root = new THREE.Group();
  root.add(makeContactShadow(0.56, 0.46, 0.52));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const steelMat = metalMaterial(0x4b5563, 0.34, 0.78);
  const darkMat = clayMaterial(0x1f2937, 0.52, 0.35);
  const glowMat = glowingMaterial(0xff7b26);
  const sonarMat = glowingMaterial(0x38e8ff);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.52, 0);
  bodyPivot.add(torsoPivot);

  const body = new THREE.Mesh(makeSculptedTorsoGeo(0.95, 1.15), steelMat);
  body.rotation.x = Math.PI / 2; body.position.set(0, 0.12, 0.36); body.castShadow = true;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 16), sonarMat);
  collar.position.set(0, 0.18, -0.26);
  torsoPivot.add(body, collar);

  const head = makeBeastHeadGroup(steelMat, darkMat, glowMat, 'fox');
  head.position.set(0, 0.24, -0.44);
  torsoPivot.add(head);

  const fl = makeArticulatedLeg(steelMat, darkMat, glowMat, -0.20);
  const fr = makeArticulatedLeg(steelMat, darkMat, glowMat, 0.20);
  const bl = makeArticulatedLeg(steelMat, darkMat, glowMat, -0.20);
  const br = makeArticulatedLeg(steelMat, darkMat, glowMat, 0.20);
  fl.hip.position.set(-0.20, 0.50, -0.25); fr.hip.position.set(0.20, 0.50, -0.25);
  bl.hip.position.set(-0.20, 0.50, 0.30);  br.hip.position.set(0.20, 0.50, 0.30);
  bodyPivot.add(fl.hip, fr.hip, bl.hip, br.hip);

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 1.35, 0);
  bodyPivot.add(alertBadge);

  return {
    root, bodyPivot, torsoPivot, head,
    leftArm: bl.hip, rightArm: br.hip, leftLeg: fl.hip, rightLeg: fr.hip,
    shieldMesh: null, alertBadge
  };
}

// Biome-Specific Autonomous Drones / Crawlers / Orbital Eyes (Matching enemies_archetypes.png!)
function makeDroneArchetypeRig(biome) {
  const root = new THREE.Group();
  root.add(makeContactShadow(0.46, 0.46, 0.44));
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const torsoPivot = new THREE.Group();
  bodyPivot.add(torsoPivot);

  const dummy = () => new THREE.Group();

  if (biome === 'alien') {
    // Tentacled Orbital Eye with glowing violet iris & orbiting plasma rings!
    torsoPivot.position.y = 1.25;
    const eyeMat = metalMaterial(0xcbd5e1, 0.25, 0.65);
    const violetGlow = glowingMaterial(0xc04dff);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 18), eyeMat);
    const iris = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16), violetGlow);
    iris.rotation.x = Math.PI / 2; iris.position.z = -0.35;
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 8, 24), violetGlow);
    ringA.rotation.set(0.7, 0.4, 0);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 8, 24), glowingMaterial(0x4dffea));
    ringB.rotation.set(-0.7, -0.4, 0);
    torsoPivot.add(sphere, iris, ringA, ringB);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tent = new THREE.Mesh(makeTaperedLimbGeo(0.05, 0.04, 0.012, 0.56), clayMaterial(0x6b21a8, 0.5));
      tent.position.set(Math.cos(a) * 0.18, -0.22, Math.sin(a) * 0.18);
      tent.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
      torsoPivot.add(tent);
    }
  } else if (biome === 'industrial') {
    // 6-Legged Spider Crawler Bot with top laser turret!
    torsoPivot.position.y = 0.58;
    const steelMat = metalMaterial(0x52525b, 0.36, 0.78);
    const redGlow = glowingMaterial(0xff3b5c);
    const chassis = new THREE.Mesh(makeBeveledBoxGeo(0.68, 0.32, 0.78, 0.08), steelMat);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.54, 8), steelMat);
    turret.rotation.x = Math.PI / 2; turret.position.set(0, 0.26, -0.22);
    const eye = new THREE.Mesh(makeBeveledBoxGeo(0.28, 0.08, 0.06, 0.02), redGlow);
    eye.position.set(0, 0.02, -0.39);
    torsoPivot.add(chassis, turret, eye);
    for (const s of [-1, 1]) {
      for (const zOff of [-0.26, 0, 0.26]) {
        const leg = new THREE.Mesh(makeTaperedLimbGeo(0.048, 0.042, 0.02, 0.62), steelMat);
        leg.position.set(s * 0.36, 0.0, zOff);
        leg.rotation.z = s * 0.55;
        torsoPivot.add(leg);
      }
    }
  } else if (biome === 'jungle') {
    // Mechanical Scout Falcon with articulated wings & twin spotlights!
    torsoPivot.position.y = 1.42;
    const steelMat = metalMaterial(0x64748b, 0.28, 0.80);
    const goldGlow = glowingMaterial(0xffd647);
    const body = new THREE.Mesh(makeSculptedTorsoGeo(0.75, 0.82), steelMat);
    body.rotation.x = Math.PI / 2; body.position.z = 0.28;
    const head = makeBeastHeadGroup(steelMat, goldGlow, goldGlow, 'bird');
    head.position.set(0, 0.12, -0.36);
    torsoPivot.add(body, head);
    for (const s of [-1, 1]) {
      const wing = makeSculptedWing(steelMat, goldGlow, s, 0.92, 'feathered');
      wing.position.set(s * 0.16, 0.08, 0);
      torsoPivot.add(wing);
    }
  } else {
    // Corporate Hover Surveillance Drone
    torsoPivot.position.y = 1.32;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.24, 16), metalMaterial(0x283548, 0.26, 0.82));
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), glowingMaterial(0xff3b5c));
    lens.position.set(0, -0.02, -0.28);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 24), glowingMaterial(0x38e8ff));
    ring.rotation.x = Math.PI / 2;
    torsoPivot.add(shell, lens, ring);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.05, 0);
  bodyPivot.add(alertBadge);

  return {
    root, bodyPivot, torsoPivot, head: torsoPivot,
    leftArm: dummy(), rightArm: dummy(), leftLeg: dummy(), rightLeg: dummy(),
    shieldMesh: null, alertBadge
  };
}

// =========================================================================
// 5 UNIQUE FINAL BOSSES (Including Contract 5's THE ARCHON COMMANDER!)
// =========================================================================

function makeBossRig(biome, bossStyle) {
  const isArchon = biome === 'alien' || bossStyle === 'archon';
  const cfg = {
    warden: { armor: 0x1a2232, trim: 0x38e8ff, core: 0xff3b5c, shield: 0x38e8ff },
    hunter: { armor: 0x1e3326, trim: 0xffb703, core: 0x4cf59e, shield: 0x4cf59e },
    magma:  { armor: 0x331914, trim: 0xff9f43, core: 0xff4d26, shield: 0xff6b38 },
    archon: { armor: 0x130b26, trim: 0xffd647, core: 0xc04dff, shield: 0xc04dff }
  }[bossStyle] || { armor: 0x1a2232, trim: 0x38e8ff, core: 0xff3b5c, shield: 0x38e8ff };

  const armorMat = clayMaterial(cfg.armor, 0.36, 0.62);
  const trimMat = metalMaterial(cfg.trim, 0.25, 0.85);
  const coreMat = glowingMaterial(cfg.core);

  const root = new THREE.Group();
  root.add(makeContactShadow(0.95, 0.95, 0.66));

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
  const coreHalo = makeEmissiveHaloSprite(cfg.core, 1.4, 0.68);
  coreHalo.position.set(0, 0.48, 0.32);
  torsoPivot.add(torso, backCore, coreHalo);

  for (const s of [-1, 1]) {
    const p = makeLayeredPauldron(armorMat, trimMat, s);
    p.scale.setScalar(1.30);
    p.position.set(s * 0.40, 0.64, 0);
    torsoPivot.add(p);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.96, 0);
  torsoPivot.add(head);
  const helm = new THREE.Mesh(makeSculptedHoodGeo(0.28), armorMat);
  const visor = new THREE.Mesh(makeBeveledBoxGeo(0.36, 0.09, 0.12, 0.03), coreMat);
  visor.position.set(0, 0.02, -0.24);
  head.add(helm, visor, makeHornedOniMask(armorMat, trimMat, coreMat));

  if (isArchon) {
    // Archon Commander Celestial Halo + Orbiting Gravity Orbs + Cosmic Glaive!
    const celestialHalo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 8, 24), glowingMaterial(0xffd647));
    celestialHalo.rotation.x = Math.PI / 2;
    celestialHalo.position.set(0, 0.42, 0);
    head.add(celestialHalo);
    for (const s of [-1, 1]) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), coreMat);
      orb.position.set(s * 0.72, 0.65, 0.10);
      const orbRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 6, 16), trimMat);
      orbRing.position.copy(orb.position);
      orbRing.rotation.x = Math.PI / 2.5;
      torsoPivot.add(orb, orbRing);
    }
  }

  const leftArmObj = makeArticulatedArm(armorMat, armorMat, coreMat, -1);
  const rightArmObj = makeArticulatedArm(armorMat, armorMat, coreMat, 1);
  leftArmObj.shoulder.position.set(-0.42, 0.62, 0);
  rightArmObj.shoulder.position.set(0.42, 0.62, 0);
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  let shieldMesh = null;
  if (isArchon) {
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 1),
      new THREE.MeshBasicMaterial({ color: cfg.shield, transparent: true, opacity: 0.24, wireframe: true })
    );
    dome.position.set(0, 0.85, 0);
    const domeCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.14, 1), glowingMaterial(cfg.shield, 0.14));
    domeCore.position.set(0, 0.85, 0);
    const domeGroup = new THREE.Group();
    domeGroup.add(dome, domeCore);
    bodyPivot.add(domeGroup);
    shieldMesh = domeGroup;
  } else {
    shieldMesh = new THREE.Mesh(makeBeveledBoxGeo(0.96, 1.08, 0.09, 0.04), glowingMaterial(cfg.shield, 0.42));
    shieldMesh.position.set(0, 0.78, -0.62);
    bodyPivot.add(shieldMesh);
  }

  const alertBadge = makeAlertBadge();
  alertBadge.position.set(0, 2.08, 0);
  bodyPivot.add(alertBadge);

  return {
    root, bodyPivot, torsoPivot, head,
    leftArm: leftArmObj.shoulder, rightArm: rightArmObj.shoulder,
    leftLeg: leftLegObj.hip, rightLeg: rightLegObj.hip,
    shieldMesh, isArchonDome: isArchon, alertBadge
  };
}

// =========================================================================
// ARTICULATED HOSTAGE / ABDUCTED CREW RIG (No Static Ground Ring!)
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
  const hair = new THREE.Mesh(makeBeveledBoxGeo(0.38, 0.16, 0.38, 0.08), clayMaterial(isAlienCrew ? 0xf8fafc : 0x241d2c, 0.75));
  hair.position.set(0, 0.14, 0.02);
  head.add(skull, hair);

  const leftArmObj = makeArticulatedArm(suitMat, suitMat, accentMat, -1);
  const rightArmObj = makeArticulatedArm(suitMat, suitMat, accentMat, 1);
  leftArmObj.shoulder.position.y = 0.58;
  rightArmObj.shoulder.position.y = 0.58;
  torsoPivot.add(leftArmObj.shoulder, rightArmObj.shoulder);

  return {
    root, bodyPivot, torsoPivot, head,
    leftArm: leftArmObj.shoulder, rightArm: rightArmObj.shoulder,
    leftLeg: leftLegObj.hip, rightLeg: rightLegObj.hip,
    ring: null
  };
}

// =========================================================================
// SEPARATED LOBBY / LOADOUT PEDESTAL RENDERER (Grounded, Rim-Lit, Animated Wings/Tails/Orbits!)
// =========================================================================

export class LobbyPedestalRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    this.camera.position.set(0, 1.62, 4.75);
    this.camera.lookAt(0, 0.96, 0);

    this.scene.add(new THREE.AmbientLight(0x5d79a6, 1.05));
    const key = new THREE.DirectionalLight(0xedf4ff, 2.05);
    key.position.set(2.4, 4.6, 3.6);
    this.scene.add(key);

    this.rimLight = new THREE.PointLight(0xff5a26, 5.5, 11);
    this.rimLight.position.set(-2.2, 2.4, -2.0);
    this.scene.add(this.rimLight);

    const fill = new THREE.PointLight(0x6366f1, 2.0, 9);
    fill.position.set(2.2, 1.3, -1.5);
    this.scene.add(fill);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.28, 0.18, 32), metalMaterial(0x131a28, 0.28, 0.82));
    base.position.y = -0.09;
    this.pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.026, 8, 36), glowingMaterial(0xff5a26, 0.92));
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
    const rig = this.currentRig;
    if (rig) {
      const baseY = rig.isHovering ? 0.74 : (rig.isQuadruped ? 0.56 : 0.52);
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
      if (rig.glbInstance?.mixer) {
        rig.glbInstance.mixer.update(0.016);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
