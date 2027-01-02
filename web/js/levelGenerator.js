import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import {
  CONTRACTS,
  BIOME_REGISTRIES,
  getDifficultyParams,
  getBiomeEnemyLabel
} from './gameData.js';
import { makeEnemyRig, makeHostageRig } from './clayCharacters.js';
import { assetLoader, MODEL_PATHS } from './assetLoader.js';
import { makeBeveledBoxGeo, makeEmissiveHaloSprite, makeContactShadow, makeCrystalShardGeo } from './sculptedMeshes.js';
import { WalkableGrid } from './walkableGrid.js';
import { makeSoftSightConeMaterial } from './postFX.js';
import {
  clayMaterial,
  metalMaterial,
  glowingMaterial,
  iceCrystalMaterial,
  biomeFloorMaterial,
  jungleStreamMaterial,
  concreteWallMaterial,
  metalGrateMaterial,
  silentCarpetMaterial as carpetMaterial,
  walnutWoodMaterial as woodMaterial,
  computerScreenMaterial,
  fuseWarningSignMaterial,
  liftHeaderMaterial,
  makePasscodeNoteMaterial,
  makeFloatingLabel
} from './textures.js';

export const CONE_SEGMENTS = 18;

const IS_MOBILE_GPU = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (typeof window !== 'undefined' && window.innerWidth <= 900));

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class FloorBuilder {
  constructor(floorIndex, width, depth, objective, shortObjective, missionBrief, checklist, contract, diff, templateName) {
    this.floorIndex = floorIndex;
    this.width = width;
    this.depth = depth;
    this.objective = objective;
    this.shortObjective = shortObjective;
    this.missionBrief = missionBrief;
    this.checklist = checklist;
    this.contract = contract;
    this.biome = contract.biome;
    this.registry = BIOME_REGISTRIES[this.biome] || BIOME_REGISTRIES.corporate;
    this.diff = diff;
    this.templateName = templateName;

    this.root = new THREE.Group();
    this._wallGeos = [];
    this.walls = [];
    this.surfaces = [];
    this.enemies = [];
    this.terminals = [];
    this.passcodeNotes = [];
    this.artifacts = [];
    this.hostages = [];
    this.fuseBoxes = [];
    this.vents = [];
    this.lasers = [];
    this.hideSpots = [];
    this.bushes = [];
    this.conveyors = [];
    this.steamVents = [];
    this.energyPylons = [];
    this.tractorGrids = [];
    this.lowGravZones = [];
    this.bioSpores = [];
    this.trapVines = [];
    this.collectibles = [];
    this.pointLights = [];
    this.propTypes = new Set();
    this.enemyArchetypes = new Set();
    this.walkableGrid = null;

    this.spawn = { x: 0, z: depth * 0.5 - 2.5 };
    this.exit = { x: 0, z: -depth * 0.5 + 0.55 };
    this.safeZone = { minX: -4.4, maxX: 4.4, minZ: depth * 0.5 - 5.4, maxZ: depth * 0.5 };
    this.entryDoor = null;

    this.wallMat = concreteWallMaterial(2, 1, contract.wallTint, this.biome);
    this.glassMat = new THREE.MeshStandardMaterial({
      color: this.biome === 'alien' ? 0x6d28d9 : 0x70c4e8,
      emissive: this.biome === 'alien' ? 0x3b0764 : 0x0c4a6e,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });

    this.buildBaseShell();
  }

  assertPropAllowed(propType) {
    if (this.registry.forbiddenProps.includes(propType)) {
      throw new Error(`BIOME VIOLATION: Forbidden prop "${propType}" requested in biome "${this.biome}"`);
    }
    this.propTypes.add(propType);
  }

  assertEnemyAllowed(archetype) {
    if (this.registry.forbiddenEnemies.includes(archetype) || !this.registry.allowedEnemies.includes(archetype)) {
      throw new Error(`BIOME VIOLATION: Forbidden enemy "${archetype}" requested in biome "${this.biome}"`);
    }
    this.enemyArchetypes.add(archetype);
  }

  buildBaseShell() {
    const { width: w, depth: d, contract: c, biome } = this;
    const floorTint = c.floorTints[this.floorIndex] || 0x263448;

    const plinth = new THREE.Mesh(makeBeveledBoxGeo(w + 1.0, 0.72, d + 1.0, 0.10), clayMaterial(c.plinthHex, 0.85, 0.2));
    plinth.position.set(0, -0.44, 0);
    this.root.add(plinth);

    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      biome === 'academy' ? woodMaterial(Math.max(4, Math.round(w / 4)), Math.max(5, Math.round(d / 4))) : biomeFloorMaterial(biome, Math.max(5, Math.round(w / 3.4)), Math.max(6, Math.round(d / 3.4)), floorTint)
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.002;
    floorMesh.receiveShadow = true;
    this.root.add(floorMesh);

    // Subtle edge trim neon / LED / wood trim matching biomes_5_contracts.png!
    const trimColor = biome === 'alien' ? 0xc04dff : (biome === 'corporate' ? 0x38e8ff : (biome === 'industrial' ? 0xff7b38 : (biome === 'academy' ? 0xffd166 : 0x4cf59e)));
    const trimMat = glowingMaterial(trimColor, biome === 'jungle' ? 0.35 : 0.78);
    const trimS = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.10), trimMat);
    trimS.position.set(0, 0.04, d / 2 - 0.12);
    this.root.add(trimS);

    // Zero PointLights per floor for 4x faster PBR shaders across mobile, iPad, and laptop GPUs!

    // Perimeter Walls (North split around Exit Lift, East, West, Low South sill)
    const wallH = 2.65, t = 0.55, gap = 2.55;
    const segW = (w - gap) / 2;
    this.addWallMesh(-w / 2 + segW / 2, -d / 2, segW, wallH, t, true, false);
    this.addWallMesh(w / 2 - segW / 2, -d / 2, segW, wallH, t, true, false);
    this.addWallMesh(-w / 2, 0, t, wallH, d, true, false);
    this.addWallMesh(w / 2, 0, t, wallH, d, true, false);
    const southSill = new THREE.Mesh(makeBeveledBoxGeo(w + t, 0.48, t, 0.06), this.wallMat);
    southSill.position.set(0, 0.24, d / 2);
    this.root.add(southSill);
    this.walls.push({ minX: -w / 2 - 0.5, maxX: w / 2 + 0.5, minZ: d / 2 - t / 2, maxZ: d / 2 + 0.5, blocksVision: false, isSolidWall: true, active: true });

    // Contract 5: Deep Space Starfield Backdrop Window!
    if (biome === 'alien') {
      const stars = new THREE.Group();
      for (let i = 0; i < 42; i++) {
        const s = new THREE.Mesh(
          new THREE.SphereGeometry(0.08 + (i % 3) * 0.04, 6, 6),
          glowingMaterial(i % 3 === 0 ? 0x38f2ff : (i % 3 === 1 ? 0xc04dff : 0xffffff))
        );
        s.position.set((i * 7.3 % (w + 18)) - (w + 18) / 2, 0.8 + (i * 2.9 % 6), -d / 2 - 3.5 - (i % 5) * 1.4);
        stars.add(s);
      }
      this.root.add(stars);
    }

    this.buildSafeEntryFoyer();
    this.buildExitLift(0, -d / 2);
  }

  // Enclosed Safe Entry Waiting Room / Foyer / Airlock at South Spawn on EVERY floor!
  buildSafeEntryFoyer() {
    const hd = this.depth * 0.5;
    const foyerW = 8.8;
    const foyerD = 5.4;
    const northZ = hd - foyerD;
    const wallH = 2.55;
    const t = 0.50;
    const doorGap = 2.8;
    const sideW = (foyerW - doorGap) / 2;

    // Solid side walls enclosing the waiting room (zero enemy sightlines into spawn!)
    this.addWallMesh(-foyerW / 2, hd - foyerD / 2, t, wallH, foyerD, true, false);
    this.addWallMesh(foyerW / 2, hd - foyerD / 2, t, wallH, foyerD, true, false);
    // North bulkhead wall with central doorway into the main arena
    this.addWallMesh(-doorGap / 2 - sideW / 2, northZ, sideW, wallH, t, true, false);
    this.addWallMesh(doorGap / 2 + sideW / 2, northZ, sideW, wallH, t, true, false);

    // Subtle biome-matched safe-zone floor mat & threshold strip
    const isJungle = this.biome === 'jungle';
    const safeStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(foyerW - 0.8, foyerD - 0.8),
      isJungle ? woodMaterial(2, 2) : clayMaterial(0x16293d, 0.72, 0.15)
    );
    safeStrip.rotation.x = -Math.PI / 2;
    safeStrip.position.set(0, 0.014, hd - foyerD / 2);
    safeStrip.receiveShadow = true;
    const thresh = new THREE.Mesh(new THREE.BoxGeometry(doorGap + 0.2, 0.05, 0.18), glowingMaterial(isJungle ? 0xffb703 : 0x4cf5a6, 0.78));
    thresh.position.set(0, 0.03, northZ);

    // Automatic Sliding Entry Doors (carved wooden shrine doors in Jungle, glass/plasma in tech biomes!)
    const doorMat = isJungle
      ? woodMaterial(1, 2)
      : (this.biome === 'alien' ? glowingMaterial(0xc04dff, 0.45) : this.glassMat);
    const frameMat = isJungle ? clayMaterial(0x4a3222, 0.78, 0.08) : metalMaterial(0x283548, 0.28, 0.82);
    const doorGrp = new THREE.Group();
    doorGrp.position.set(0, 0, northZ);
    const leftLeaf = new THREE.Mesh(makeBeveledBoxGeo(doorGap * 0.48, 2.28, 0.12, 0.02), doorMat);
    leftLeaf.position.set(-doorGap * 0.25, 1.14, 0);
    const rightLeaf = new THREE.Mesh(makeBeveledBoxGeo(doorGap * 0.48, 2.28, 0.12, 0.02), doorMat);
    rightLeaf.position.set(doorGap * 0.25, 1.14, 0);
    const lintel = new THREE.Mesh(makeBeveledBoxGeo(doorGap + 0.8, 0.34, 0.56, 0.04), frameMat);
    lintel.position.set(0, 2.42, 0);
    if (isJungle) {
      // Warm amber shrine lanterns flanking the wooden foyer doorway
      for (const s of [-1, 1]) {
        const lan = new THREE.Mesh(makeBeveledBoxGeo(0.24, 0.32, 0.24, 0.04), glowingMaterial(0xffc947, 0.92));
        lan.position.set(s * (doorGap * 0.5 + 0.38), 2.15, 0.28);
        doorGrp.add(lan);
      }
    }
    const lbl = makeFloatingLabel('🛡️ SAFE FOYER', 'rgba(8,28,22,0.92)', '#4cf5a6', '#4cf5a6');
    lbl.scale.set(1.95, 0.48, 1);
    lbl.position.set(0, 2.95, 0.15);
    lbl.visible = false; // Rendered via clamped DOM world-label layer (auto-fades on exit!)
    doorGrp.add(leftLeaf, rightLeaf, lintel, lbl);

    this.root.add(safeStrip, thresh, doorGrp);
    const doorVisionCol = {
      minX: -doorGap / 2, maxX: doorGap / 2,
      minZ: northZ - 0.16, maxZ: northZ + 0.16,
      blocksVision: true, isSolidWall: false, active: true
    };
    this.entryDoor = { x: 0, z: northZ, leftLeaf, rightLeaf, openRatio: 0, doorGap, wallCol: doorVisionCol, label: lbl };
  }

  buildExitLift(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const frameMat = metalMaterial(this.biome === 'alien' ? 0x3f2975 : (this.biome === 'jungle' ? 0x3b4d3e : 0x3a4b63), 0.30, 0.78);
    const doorMat = metalMaterial(this.biome === 'alien' ? 0x5c3da1 : (this.biome === 'jungle' ? 0x5c4733 : 0x6c829e), 0.25, 0.84);
    const cabinWallMat = metalMaterial(this.biome === 'alien' ? 0x2a1c4d : 0x273549, 0.38, 0.65);
    const accent = this.contract.accentHex;

    // Stationary outer portal frame & enclosed vertical elevator shaft (height = 9.6u)
    // Ensures the cabin rises cleanly inside a solid shaft and never floats detached in space!
    const shaftH = 9.6;
    const shaftMat = metalMaterial(this.biome === 'alien' ? 0x1b1233 : (this.biome === 'jungle' ? 0x263329 : 0x1d293b), 0.42, 0.62);
    const railMat = metalMaterial(0x7d93b0, 0.25, 0.88);

    const shaftBack = new THREE.Mesh(makeBeveledBoxGeo(3.26, shaftH, 0.26, 0.04), shaftMat);
    shaftBack.position.set(0, shaftH * 0.5, -2.32);
    const shaftLeft = new THREE.Mesh(makeBeveledBoxGeo(0.28, shaftH, 2.68, 0.04), shaftMat);
    shaftLeft.position.set(-1.50, shaftH * 0.5, -1.12);
    const shaftRight = new THREE.Mesh(makeBeveledBoxGeo(0.28, shaftH, 2.68, 0.04), shaftMat);
    shaftRight.position.set(1.50, shaftH * 0.5, -1.12);
    const shaftTransom = new THREE.Mesh(makeBeveledBoxGeo(3.26, shaftH - 2.82, 0.34, 0.04), shaftMat);
    shaftTransom.position.set(0, 2.82 + (shaftH - 2.82) * 0.5, 0.16);
    const shaftCap = new THREE.Mesh(makeBeveledBoxGeo(3.48, 0.24, 2.92, 0.05), frameMat);
    shaftCap.position.set(0, shaftH + 0.12, -1.10);
    g.add(shaftBack, shaftLeft, shaftRight, shaftTransom, shaftCap);

    // Interior steel guide rails + glowing vertical ascent indicator strips
    for (const s of [-1, 1]) {
      const jamb = new THREE.Mesh(makeBeveledBoxGeo(0.28, 2.80, 0.68, 0.04), frameMat);
      jamb.position.set(s * 1.32, 1.40, 0);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, shaftH - 0.3, 0.10), railMat);
      rail.position.set(s * 1.34, shaftH * 0.5, -1.05);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, shaftH - 3.1, 0.06), glowingMaterial(accent, 0.72));
      strip.position.set(s * 1.34, 2.95 + (shaftH - 3.1) * 0.5, 0.34);
      g.add(jamb, rail, strip);
    }
    const header = new THREE.Mesh(makeBeveledBoxGeo(2.92, 0.52, 0.72, 0.05), frameMat);
    header.position.set(0, 2.58, 0);
    g.add(header);

    const signMat = liftHeaderMaterial(false);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.34), signMat);
    sign.position.set(0, 2.58, 0.37);
    g.add(sign);

    // Rising enclosed 3D Lift Cabin (floor, left/right/back walls, ceiling, sliding doors!)
    const cabinGroup = new THREE.Group();
    const cabinFloor = new THREE.Mesh(makeBeveledBoxGeo(2.44, 0.14, 2.15, 0.02), metalMaterial(0x1f2d40, 0.35, 0.60));
    cabinFloor.position.set(0, 0.02, -1.05);
    const cabinTrim = new THREE.Mesh(new THREE.BoxGeometry(2.30, 0.05, 0.10), glowingMaterial(accent, 0.90));
    cabinTrim.position.set(0, 0.08, -0.05);
    const leftWall = new THREE.Mesh(makeBeveledBoxGeo(0.16, 2.48, 2.15, 0.02), cabinWallMat);
    leftWall.position.set(-1.22, 1.24, -1.05);
    const rightWall = new THREE.Mesh(makeBeveledBoxGeo(0.16, 2.48, 2.15, 0.02), cabinWallMat);
    rightWall.position.set(1.22, 1.24, -1.05);
    const backWall = new THREE.Mesh(makeBeveledBoxGeo(2.58, 2.48, 0.18, 0.02), cabinWallMat);
    backWall.position.set(0, 1.24, -2.10);
    const roof = new THREE.Mesh(makeBeveledBoxGeo(2.58, 0.16, 2.20, 0.03), frameMat);
    roof.position.set(0, 2.52, -1.05);

    const leftDoor = new THREE.Mesh(makeBeveledBoxGeo(1.18, 2.34, 0.14, 0.025), doorMat);
    leftDoor.position.set(-0.59, 1.18, 0.04);
    const rightDoor = new THREE.Mesh(makeBeveledBoxGeo(1.18, 2.34, 0.14, 0.025), doorMat);
    rightDoor.position.set(0.59, 1.18, 0.04);
    cabinGroup.add(cabinFloor, cabinTrim, leftWall, rightWall, backWall, roof, leftDoor, rightDoor);
    g.add(cabinGroup);

    const halo = makeEmissiveHaloSprite(accent, 3.2, 0.34);
    halo.position.set(0, 1.35, 0.25);
    g.add(halo);

    const lbl = makeFloatingLabel('EXIT LIFT', 'rgba(12,18,32,0.92)', '#ffffff', '#38e8ff');
    lbl.position.set(0, 3.16, 0.15);
    lbl.visible = false; // Rendered via clamped DOM world-label layer!
    g.add(lbl);

    // Hard interior lift cabin collision bounds (prevents player & hostages from EVER clipping outside!)
    this.walls.push(
      { minX: x - 1.48, maxX: x - 1.10, minZ: z - 2.35, maxZ: z + 0.18, blocksVision: true, isSolidWall: true, isLiftCabinWall: true, active: true },
      { minX: x + 1.10, maxX: x + 1.48, minZ: z - 2.35, maxZ: z + 0.18, blocksVision: true, isSolidWall: true, isLiftCabinWall: true, active: true },
      { minX: x - 1.48, maxX: x + 1.48, minZ: z - 2.45, maxZ: z - 1.98, blocksVision: true, isSolidWall: true, isLiftCabinWall: true, active: true }
    );

    this.root.add(g);
    this.exitLift = {
      group: g,
      cabinGroup,
      leftDoor,
      rightDoor,
      sign,
      halo,
      label: lbl,
      opened: false,
      cabinBounds: { minX: x - 0.88, maxX: x + 0.88, minZ: z - 1.72, maxZ: z - 0.42 }
    };
  }

  addWallMesh(cx, cz, w, h, d, blocksVision = true, registerAsCover = true) {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(cx, h / 2, cz);
    this._wallGeos.push(geo);
    const col = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, blocksVision, isSolidWall: true, active: true };
    this.walls.push(col);
    return col;
  }

  // =========================================================================
  // BIOME-SPECIFIC ARCHITECTURAL PROPS (Strict Whitelist Enforced!)
  // =========================================================================

  addGlassPartition(cx, cz, w, d) {
    this.assertPropAllowed('glassPartition');
    const h = 2.15;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.glassMat);
    pane.position.y = h / 2;
    const base = new THREE.Mesh(makeBeveledBoxGeo(w + 0.04, 0.16, d + 0.04, 0.03), metalMaterial(0x1e293b, 0.25, 0.8));
    base.position.y = 0.08;
    const led = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.04, d + 0.02), glowingMaterial(0x38e8ff, 0.92));
    led.position.y = h + 0.02;
    g.add(pane, base, led);
    this.root.add(g);
    this.walls.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, blocksVision: true, isSolidWall: true, active: true });
  }

  addOfficeDesk(cx, cz, rotY = 0) {
    this.assertPropAllowed('officeDesk');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = rotY;
    const w = 2.15, d = 1.05;
    const fallback = new THREE.Group();
    const top = new THREE.Mesh(makeBeveledBoxGeo(w, 0.10, d, 0.03), metalMaterial(0x1e293b, 0.35, 0.65));
    top.position.y = 0.84;
    const body = new THREE.Mesh(makeBeveledBoxGeo(w - 0.18, 0.80, d - 0.18, 0.04), clayMaterial(0x141b28, 0.72, 0.2));
    body.position.y = 0.40;
    const screen = new THREE.Mesh(makeBeveledBoxGeo(0.72, 0.42, 0.05, 0.015), computerScreenMaterial(false));
    screen.position.set(0, 1.15, -0.18);
    fallback.add(top, body, screen);
    g.add(fallback, makeContactShadow(w * 0.52, d * 0.52, 0.42));
    assetLoader.attachToRig(g, MODEL_PATHS.officeDesk, { height: 0.92, tint: 0x1e293b, tintStrength: 0.55 }, () => {
      fallback.visible = false;
      assetLoader.attachToRig(g, MODEL_PATHS.computerScreen, { height: 0.46, yLift: 0.86, tint: 0x38e8ff, emissive: 0x0ea5e9, emissiveIntensity: 0.42 });
    });
    this.root.add(g);
    const rot90 = Math.abs(Math.sin(rotY)) > 0.7;
    const hw = (rot90 ? d : w) / 2, hd = (rot90 ? w : d) / 2;
    this.walls.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd, blocksVision: true, isSolidWall: false, active: true });
  }

  addServerRack(cx, cz) {
    this.assertPropAllowed('serverRack');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const body = new THREE.Mesh(makeBeveledBoxGeo(1.18, 2.24, 0.96, 0.05), metalMaterial(0x111827, 0.30, 0.78));
    body.position.y = 1.12; body.castShadow = true;
    g.add(body, makeContactShadow(0.65, 0.58, 0.48));
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.04), glowingMaterial(i % 2 === 0 ? 0x38e8ff : 0x4cf5a6, 0.9));
      strip.position.set(0, 0.52 + i * 0.44, 0.49);
      g.add(strip);
    }
    this.root.add(g);
    this.walls.push({ minX: cx - 0.62, maxX: cx + 0.62, minZ: cz - 0.52, maxZ: cz + 0.52, blocksVision: true, isSolidWall: true, active: true });
  }

  addBambooGrove(cx, cz) {
    this.assertPropAllowed('bambooGrove');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const fallback = new THREE.Group();
    const stalkMat = clayMaterial(0x2d6a4f, 0.55, 0.08);
    const leafMat = clayMaterial(0x40916c, 0.78, 0.04);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.38;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 2.6 + (i % 2) * 0.5, 8), stalkMat);
      stalk.position.set(Math.cos(a) * r, 1.3, Math.sin(a) * r);
      stalk.castShadow = true;
      fallback.add(stalk);
    }
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 1), leafMat);
    canopy.scale.set(1.1, 0.55, 1.1);
    canopy.position.y = 2.45;
    fallback.add(canopy);
    g.add(fallback, makeContactShadow(0.76, 0.76, 0.46));
    assetLoader.attachToRig(g, MODEL_PATHS.jungleTree, { height: 2.95, tint: 0x2d6a4f, tintStrength: 0.42 }, () => { fallback.visible = false; });
    this.root.add(g);
    this.walls.push({ minX: cx - 0.68, maxX: cx + 0.68, minZ: cz - 0.68, maxZ: cz + 0.68, blocksVision: true, isSolidWall: true, active: true });
  }

  addStoneShrine(cx, cz) {
    this.assertPropAllowed('stoneShrine');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const stone = clayMaterial(0x526158, 0.85, 0.05);
    const moss = clayMaterial(0x2d6a4f, 0.88, 0.02);
    const base = new THREE.Mesh(makeBeveledBoxGeo(1.45, 0.45, 1.25, 0.06), stone);
    base.position.y = 0.22;
    const house = new THREE.Mesh(makeBeveledBoxGeo(1.05, 1.15, 0.95, 0.05), stone);
    house.position.y = 0.95; house.castShadow = true;
    const roof = new THREE.Mesh(makeBeveledBoxGeo(1.62, 0.26, 1.38, 0.06), moss);
    roof.position.y = 1.66;
    const glow = new THREE.Mesh(makeBeveledBoxGeo(0.42, 0.42, 0.10, 0.02), glowingMaterial(0xffb703, 0.92));
    glow.position.set(0, 0.98, 0.48);
    g.add(base, house, roof, glow, makeContactShadow(0.82, 0.72, 0.48));
    this.root.add(g);
    this.walls.push({ minX: cx - 0.76, maxX: cx + 0.76, minZ: cz - 0.66, maxZ: cz + 0.66, blocksVision: true, isSolidWall: true, active: true });
  }

  addJungleStream(cx, cz, w, d) {
    this.assertPropAllowed('stream');
    const g = new THREE.Group();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      jungleStreamMaterial(1, Math.max(4, Math.round(d / 3.8)))
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, 0.022, cz);
    g.add(water);

    // Mossy cobblestone embankment curbing along both sides of the brook
    const bankMat = clayMaterial(0x3b4d42, 0.85, 0.06);
    for (const s of [-1, 1]) {
      const bank = new THREE.Mesh(makeBeveledBoxGeo(0.26, 0.14, d + 0.2, 0.04), bankMat);
      bank.position.set(cx + s * (w * 0.5 + 0.08), 0.06, cz);
      g.add(bank);
    }

    // Two warm wooden plank footbridges for natural stream crossings
    const bridgeMat = woodMaterial(2, 1);
    const railMat = clayMaterial(0x4a3222, 0.78, 0.08);
    for (const bz of [4.2, -5.8]) {
      const deck = new THREE.Mesh(makeBeveledBoxGeo(w + 0.72, 0.12, 2.1, 0.03), bridgeMat);
      deck.position.set(cx, 0.09, bz);
      g.add(deck);
      for (const rz of [-0.95, 0.95]) {
        const rail = new THREE.Mesh(makeBeveledBoxGeo(w + 0.66, 0.10, 0.10, 0.02), railMat);
        rail.position.set(cx, 0.36, bz + rz);
        g.add(rail);
      }
    }
    this.root.add(g);
  }

  addFoliageBush(cx, cz, r = 1.1) {
    this.assertPropAllowed('bush');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const fallback = new THREE.Group();
    const mat = clayMaterial(0x1b5e3a, 0.88, 0.02);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.56, 1), mat);
      puff.position.set(Math.cos(a) * r * 0.34, 0.42, Math.sin(a) * r * 0.34);
      fallback.add(puff);
    }
    g.add(fallback);
    assetLoader.attachToRig(g, MODEL_PATHS.jungleFoliage, { height: 1.05, tint: 0x1b5e3a, tintStrength: 0.45 }, () => { fallback.visible = false; });
    this.root.add(g);
    this.bushes.push({ x: cx, z: cz, r });
  }

  // Contract 3 Academy Classroom & Science Lab Props (ZERO dogs, ZERO servers, ZERO bamboo!)
  addChalkboard(cx, cz) {
    this.assertPropAllowed('chalkboard');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const frame = new THREE.Mesh(makeBeveledBoxGeo(3.6, 1.35, 0.12, 0.03), woodMaterial(1, 1));
    frame.position.y = 1.65;
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.35, 1.12, 0.14), clayMaterial(0x1b3b2f, 0.82, 0.05));
    board.position.y = 1.65;
    const podium = new THREE.Mesh(makeBeveledBoxGeo(0.95, 1.05, 0.72, 0.04), woodMaterial(1, 1));
    podium.position.set(0, 0.52, 0.95);
    g.add(frame, board, podium);
    this.root.add(g);
    this.assertPropAllowed('teacherPodium');
    this.walls.push({ minX: cx - 0.52, maxX: cx + 0.52, minZ: cz + 0.56, maxZ: cz + 1.34, blocksVision: false, isSolidWall: false, active: true });
  }

  addSchoolDesk(cx, cz) {
    this.assertPropAllowed('schoolDesk');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const fallback = new THREE.Group();
    const top = new THREE.Mesh(makeBeveledBoxGeo(1.38, 0.09, 0.86, 0.025), woodMaterial(1, 1));
    top.position.y = 0.78;
    const base = new THREE.Mesh(makeBeveledBoxGeo(1.22, 0.74, 0.72, 0.03), metalMaterial(0x334155, 0.45, 0.65));
    base.position.y = 0.37;
    const book = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.05, 0.24, 0.01), clayMaterial(0x2563eb, 0.7));
    book.position.set(-0.28, 0.85, 0);
    fallback.add(top, base, book);
    g.add(fallback, makeContactShadow(0.76, 0.52, 0.38));
    assetLoader.attachToRig(g, MODEL_PATHS.schoolDesk, { height: 0.86, tint: 0x8b6239, tintStrength: 0.45 }, () => {
      fallback.visible = false;
      assetLoader.attachToRig(g, MODEL_PATHS.books, { height: 0.22, yLift: 0.84 });
    });
    this.root.add(g);
    this.walls.push({ minX: cx - 0.72, maxX: cx + 0.72, minZ: cz - 0.46, maxZ: cz + 0.46, blocksVision: false, isSolidWall: false, active: true });
  }

  addLabBench(cx, cz) {
    this.assertPropAllowed('labBench');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const table = new THREE.Mesh(makeBeveledBoxGeo(2.35, 0.92, 1.02, 0.04), clayMaterial(0x1f2937, 0.45, 0.3));
    table.position.y = 0.46; table.castShadow = true;
    const slate = new THREE.Mesh(makeBeveledBoxGeo(2.42, 0.09, 1.08, 0.025), metalMaterial(0x111827, 0.25, 0.5));
    slate.position.y = 0.95;
    g.add(table, slate, makeContactShadow(1.25, 0.62, 0.44));
    for (let i = 0; i < 3; i++) {
      const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.28, 10), glowingMaterial(i === 0 ? 0x38e8ff : i === 1 ? 0x4cf5a6 : 0xc084fc, 0.88));
      flask.position.set(-0.65 + i * 0.65, 1.14, 0);
      g.add(flask);
    }
    this.root.add(g);
    this.walls.push({ minX: cx - 1.22, maxX: cx + 1.22, minZ: cz - 0.55, maxZ: cz + 0.55, blocksVision: true, isSolidWall: false, active: true });
  }

  // Contract 4 Industrial Refinery Props (Furnaces, Copper Steam Pipes, Conveyors, Crates)
  addFurnace(cx, cz) {
    this.assertPropAllowed('furnace');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const body = new THREE.Mesh(makeBeveledBoxGeo(1.85, 2.20, 1.45, 0.08), metalMaterial(0x4a3529, 0.42, 0.72));
    body.position.y = 1.10; body.castShadow = true;
    const mouth = new THREE.Mesh(makeBeveledBoxGeo(1.05, 0.76, 0.14, 0.03), glowingMaterial(0xff6b26, 0.95));
    mouth.position.set(0, 0.72, 0.70);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 1.2, 12), metalMaterial(0xb45309, 0.30, 0.85));
    pipe.position.set(0.45, 2.6, 0);
    const halo = makeEmissiveHaloSprite(0xff6b26, 2.4, 0.48);
    halo.position.set(0, 0.78, 0.88);
    g.add(body, mouth, pipe, halo, makeContactShadow(1.02, 0.82, 0.50));
    this.root.add(g);
    this.walls.push({ minX: cx - 0.95, maxX: cx + 0.95, minZ: cz - 0.75, maxZ: cz + 0.75, blocksVision: true, isSolidWall: true, active: true });
  }

  addCargoCrate(cx, cz) {
    this.assertPropAllowed('cargoCrate');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const fallback = new THREE.Group();
    const crate = new THREE.Mesh(makeBeveledBoxGeo(1.28, 1.24, 1.28, 0.06), clayMaterial(0x6b4f35, 0.76, 0.14));
    crate.position.y = 0.62; crate.castShadow = true;
    const strap = new THREE.Mesh(makeBeveledBoxGeo(1.32, 0.14, 1.32, 0.02), metalMaterial(0x27272a, 0.35, 0.8));
    strap.position.y = 0.62;
    fallback.add(crate, strap);
    g.add(fallback, makeContactShadow(0.72, 0.72, 0.45));
    assetLoader.attachToRig(g, MODEL_PATHS.cargoCrate, { height: 1.22, tint: 0x6b4f35, tintStrength: 0.5 }, () => { fallback.visible = false; });
    this.root.add(g);
    this.walls.push({ minX: cx - 0.66, maxX: cx + 0.66, minZ: cz - 0.66, maxZ: cz + 0.66, blocksVision: true, isSolidWall: false, active: true });
  }

  addConveyor(cx, cz, w, d, dirX, dirZ) {
    this.assertPropAllowed('conveyor');
    const mat = metalGrateMaterial(Math.max(1, Math.round(w / 1.5)), Math.max(1, Math.round(d / 1.5)), 'industrial');
    const belt = new THREE.Mesh(makeBeveledBoxGeo(w, 0.10, d, 0.02), mat);
    belt.position.set(cx, 0.05, cz);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.03, 0.12), glowingMaterial(0xffb703, 0.82));
    stripe.position.set(cx, 0.11, cz);
    this.root.add(belt, stripe);
    this.conveyors.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, dirX, dirZ, speed: 2.3 });
  }

  // Contract 5 Alien UFO Mothership Props (Cryo-Pods, Energy Pylons, Warp Rings, Tractor Grids, Low-G)
  addCryoPod(cx, cz) {
    this.assertPropAllowed('cryoPod');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.76, 0.34, 16), metalMaterial(0x1e1638, 0.25, 0.82));
    base.position.y = 0.17;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.88, 16), iceCrystalMaterial(0x38f2ff));
    tube.position.y = 1.25;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.28, 16), metalMaterial(0x1e1638, 0.25, 0.82));
    cap.position.y = 2.26;
    const halo = makeEmissiveHaloSprite(0x38f2ff, 2.0, 0.45);
    halo.position.y = 1.25;
    g.add(base, tube, cap, halo, makeContactShadow(0.75, 0.75, 0.45));
    this.root.add(g);
    this.walls.push({ minX: cx - 0.72, maxX: cx + 0.72, minZ: cz - 0.72, maxZ: cz + 0.72, blocksVision: true, isSolidWall: true, active: true });
  }

  addAlienEnergyPylon(cx, cz) {
    this.assertPropAllowed('alienPylon');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 0.32, 8), metalMaterial(0x1a1333, 0.28, 0.84));
    ped.position.y = 0.16;
    const crystal = new THREE.Mesh(makeCrystalShardGeo(0.28, 1.45), glowingMaterial(0x4dff88, 0.92));
    crystal.position.y = 0.45;
    const halo = makeEmissiveHaloSprite(0x4dff88, 2.4, 0.58);
    halo.position.y = 1.15;
    g.add(ped, crystal, halo, makeContactShadow(0.62, 0.62, 0.45));
    assetLoader.attachToRig(g, MODEL_PATHS.alienDish, { height: 1.55, tint: 0x261a4d, emissive: 0x4dff88, emissiveIntensity: 0.48 }, () => { ped.visible = false; });
    this.root.add(g);
    this.walls.push({ minX: cx - 0.52, maxX: cx + 0.52, minZ: cz - 0.52, maxZ: cz + 0.52, blocksVision: true, isSolidWall: true, active: true });
    this.energyPylons.push({ x: cx, z: cz, crystal, halo });
  }

  addTractorGrid(cx, cz, r = 2.4) {
    this.assertPropAllowed('tractorGrid');
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(r, 24),
      new THREE.MeshBasicMaterial({ color: 0xc04dff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(cx, 0.03, cz);
    this.root.add(disc);
    this.tractorGrids.push({ x: cx, z: cz, r, mesh: disc });
  }

  addLowGravZone(cx, cz, w, d) {
    this.assertPropAllowed('lowGravZone');
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ color: 0x38f2ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx, 0.028, cz);
    this.root.add(pad);
    this.lowGravZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  addBioSpore(cx, cz) {
    this.assertPropAllowed('bioSpore');
    const pod = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), glowingMaterial(0x4dff88, 0.85));
    pod.position.set(cx, 0.34, cz);
    this.root.add(pod);
    this.bioSpores.push({ x: cx, z: cz, mesh: pod, cooldown: 0 });
  }

  addSteamVent(cx, cz) {
    this.assertPropAllowed('steamVent');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.24, 12), metalMaterial(0x3f3f46, 0.35, 0.8));
    nozzle.position.y = 0.12;
    const steamCloud = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.32, 1.85, 10), glowingMaterial(this.biome === 'alien' ? 0x38f2ff : 0xe2e8f0, 0.28));
    steamCloud.position.y = 1.05;
    const iceBlock = new THREE.Mesh(makeBeveledBoxGeo(1.15, 1.85, 1.15, 0.12), iceCrystalMaterial(0x7dd3fc));
    iceBlock.position.y = 0.92;
    iceBlock.visible = false;
    g.add(nozzle, steamCloud, iceBlock);
    this.root.add(g);
    const wallCol = { minX: cx - 0.60, maxX: cx + 0.60, minZ: cz - 0.60, maxZ: cz + 0.60, blocksVision: true, isSolidWall: false, active: false };
    this.walls.push(wallCol);
    this.steamVents.push({ x: cx, z: cz, steamCloud, iceBlock, wallCol, active: true, frozenRem: 0, phase: Math.random() * 6 });
  }

  addTrapVine(cx, cz) {
    this.assertPropAllowed('trapVine');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const mossMat = clayMaterial(0x1f4726, 0.88, 0.04);
    const brambleMat = clayMaterial(0x3a5224, 0.82, 0.06);
    const thornMat = clayMaterial(0xa16207, 0.65, 0.12);
    // Organic moss patch + criss-crossed twisted thorn brambles (NO static hollow green donut!)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.3;
      const vine = new THREE.Mesh(makeBeveledBoxGeo(1.35, 0.09, 0.13, 0.03), i % 2 === 0 ? brambleMat : mossMat);
      vine.position.set(0, 0.05 + (i % 2) * 0.03, 0);
      vine.rotation.y = a;
      g.add(vine);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const thorn = new THREE.Mesh(makeCrystalShardGeo(0.05, 0.20), thornMat);
      thorn.position.set(Math.cos(a) * 0.48, 0.08, Math.sin(a) * 0.48);
      thorn.rotation.z = Math.cos(a) * 0.35;
      g.add(thorn);
    }
    this.root.add(g);
    this.trapVines.push({ x: cx, z: cz, r: 0.90, mesh: g });
  }

  addHideLocker(cx, cz, facingYaw = 0) {
    this.assertPropAllowed('locker');
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = facingYaw;
    const col = this.biome === 'academy' ? 0x3b5998 : (this.biome === 'industrial' ? 0x574c44 : 0x263547);
    const body = new THREE.Mesh(makeBeveledBoxGeo(1.18, 2.08, 0.86, 0.05), metalMaterial(col, 0.36, 0.72));
    body.position.y = 1.04; body.castShadow = true;
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.56, 1.04, 0.44);
    const door = new THREE.Mesh(makeBeveledBoxGeo(1.12, 1.98, 0.07, 0.02), metalMaterial(col + 0x101010, 0.32, 0.78));
    door.position.x = 0.56;
    doorPivot.add(door);
    const lbl = makeFloatingLabel('🚪 HIDE', 'rgba(8,16,28,0.94)', '#4cf5a6', '#4cf5a6');
    lbl.scale.set(1.75, 0.44, 1);
    lbl.position.set(0, 2.48, 0);
    g.add(body, doorPivot, lbl, makeContactShadow(0.65, 0.52, 0.46));
    this.root.add(g);
    this.walls.push({ minX: cx - 0.60, maxX: cx + 0.60, minZ: cz - 0.46, maxZ: cz + 0.46, blocksVision: true, isSolidWall: true, active: true });
    this.hideSpots.push({ x: cx, z: cz, doorPivot, exitX: cx + Math.sin(facingYaw) * 1.15, exitZ: cz + Math.cos(facingYaw) * 1.15 });
  }

  addSurface(cx, cz, w, d, type) {
    const propName = type === 'grate' ? (this.biome === 'alien' ? 'alloyGrate' : 'metalGrate')
      : type === 'leaves' ? 'leafPatch'
      : type === 'gel' ? 'gelFloor'
      : 'carpet';
    this.assertPropAllowed(propName);
    let mat;
    if (type === 'grate') mat = metalGrateMaterial(Math.max(1, Math.round(w / 1.5)), Math.max(1, Math.round(d / 1.5)), this.biome);
    else if (type === 'leaves') mat = clayMaterial(0x2d5a3c, 0.92, 0.02);
    else if (type === 'gel') mat = new THREE.MeshStandardMaterial({ color: 0x16384c, emissive: 0x0e445e, emissiveIntensity: 0.35, roughness: 0.25 });
    else mat = carpetMaterial(Math.max(1, Math.round(w / 1.8)), Math.max(1, Math.round(d / 1.8)));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0.022, cz);
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.surfaces.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, type });
  }

  addLaserGate(ax, az, bx, bz, period = 3.8, offset = 0) {
    this.assertPropAllowed('laserGate');
    const rawDx = bx - ax, rawDz = bz - az, rawLen = Math.hypot(rawDx, rawDz);
    if (rawLen < 1.0) return;

    // Clip segment [0, 1] against EVERY wall/solid obstacle (padded by 0.18u so posts & beams never touch walls)
    const pad = 0.18;
    const blocked = [];
    for (const w of this.walls) {
      if (w.active === false) continue;
      let tmin = 0, tmax = 1;
      const minX = w.minX - pad, maxX = w.maxX + pad;
      const minZ = w.minZ - pad, maxZ = w.maxZ + pad;
      if (Math.abs(rawDx) < 1e-6) {
        if (ax < minX || ax > maxX) continue;
      } else {
        let t1 = (minX - ax) / rawDx, t2 = (maxX - ax) / rawDx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      if (Math.abs(rawDz) < 1e-6) {
        if (az < minZ || az > maxZ) continue;
      } else {
        let t1 = (minZ - az) / rawDz, t2 = (maxZ - az) / rawDz;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      if (tmax > 0 && tmin < 1) {
        blocked.push([Math.max(0, tmin), Math.min(1, tmax)]);
      }
    }

    // Merge blocked intervals & keep the longest unobstructed clear span
    blocked.sort((u, v) => u[0] - v[0]);
    const merged = [];
    for (const iv of blocked) {
      if (!merged.length || iv[0] > merged[merged.length - 1][1]) merged.push([iv[0], iv[1]]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
    let bestA = 0, bestB = 0, cursor = 0;
    for (const [b0, b1] of merged) {
      if (b0 - cursor > bestB - bestA) { bestA = cursor; bestB = b0; }
      cursor = Math.max(cursor, b1);
    }
    if (1 - cursor > bestB - bestA) { bestA = cursor; bestB = 1; }

    const cax = ax + rawDx * bestA, caz = az + rawDz * bestA;
    const cbx = ax + rawDx * bestB, cbz = az + rawDz * bestB;
    const dx = cbx - cax, dz = cbz - caz, len = Math.hypot(dx, dz);
    if (len < 1.35) return; // Too short after clipping — never spawn a beam inside a wall!

    const beamMat = glowingMaterial(0xff2644, 0.92);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 8), beamMat);
    beam.position.set((cax + cbx) / 2, 0.95, (caz + cbz) / 2);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dz).normalize());
    this.root.add(beam);
    for (const [px, pz] of [[cax, caz], [cbx, cbz]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.45, 8), metalMaterial(0x1f2937, 0.3, 0.8));
      post.position.set(px, 0.72, pz);
      this.root.add(post);
    }
    this.lasers.push({
      ax: cax, az: caz, bx: cbx, bz: cbz, beam, period, offset,
      active: true,
      disabled: false,
      blocksExit: caz <= -11.2 && cbz <= -11.2
    });
  }

  // =========================================================================
  // SINGLE SOURCE-OF-TRUTH WALKABLE GRID FINALIZATION!
  // Called strictly BEFORE spawning guards, hostages, vents, terminals, notes, artifacts!
  // =========================================================================
  finalizeWalkableGrid() {
    this.walkableGrid = new WalkableGrid(this.width, this.depth, 0.75);
    this.walkableGrid.rebuildFromWalls(this.walls, 0.48);
    this.spawn = this.walkableGrid.nearestWalkable(this.spawn.x, this.spawn.z, 0.52);
  }

  addFuseBox(rx, rz) {
    this.assertPropAllowed('fuseBox');
    const hw = this.width * 0.5;
    const isWestWall = rx < 0;
    // Mount flush against perimeter side wall with conduit pipe running up the wall (never floating mid-room!)
    const wallX = isWestWall ? (-hw + 0.54) : (hw - 0.54);
    const avoid = [...this.hideSpots, ...this.vents, ...this.fuseBoxes];
    const safeZPt = this.walkableGrid.nearestWalkable(isWestWall ? (-hw + 1.15) : (hw - 1.15), rz, 0.58, avoid, 2.2);
    const pt = { x: wallX, z: safeZPt.z };

    const g = new THREE.Group();
    g.position.set(pt.x, 0, pt.z);
    g.rotation.y = isWestWall ? (Math.PI / 2) : (-Math.PI / 2);

    const steelMat = metalMaterial(0x36465d, 0.34, 0.78);
    const darkCavityMat = clayMaterial(0x0d1422, 0.85, 0.15);
    const ceramicMat = clayMaterial(0xeef2f7, 0.35, 0.08);
    const brassMat = metalMaterial(0xd99b26, 0.24, 0.85);

    // Wall-mounted steel conduit pipe + recessed cabinet bolted flush to the wall
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.45, 8), metalMaterial(0x232f42, 0.4, 0.8));
    conduit.position.set(0.24, 1.24, -0.14);
    const mountPlate = new THREE.Mesh(makeBeveledBoxGeo(1.02, 1.32, 0.08, 0.02), metalMaterial(0x1f2937, 0.4, 0.78));
    mountPlate.position.set(0, 1.16, -0.20);
    const cabinet = new THREE.Mesh(makeBeveledBoxGeo(0.92, 1.22, 0.38, 0.04), steelMat);
    cabinet.position.set(0, 1.16, 0);

    // Recessed interior cavity bay
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.86, 0.12), darkCavityMat);
    cavity.position.set(0, 1.16, 0.16);

    // 3 Cylindrical white ceramic cartridge fuses with gleaming brass end-caps inside the recess
    for (let i = -1; i <= 1; i++) {
      const fx = i * 0.20;
      const fuseBody = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.34, 10), ceramicMat);
      fuseBody.position.set(fx, 1.24, 0.21);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.08, 10), brassMat);
      capTop.position.set(fx, 1.42, 0.21);
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.08, 10), brassMat);
      capBot.position.set(fx, 1.06, 0.21);
      g.add(fuseBody, capTop, capBot);
    }

    // Hinged left-side breaker door cracked open so ceramic fuses & LEDs are visible
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.44, 1.16, 0.19);
    doorPivot.rotation.y = -0.44;
    const doorLeaf = new THREE.Mesh(makeBeveledBoxGeo(0.42, 1.12, 0.05, 0.015), metalMaterial(0x475a75, 0.30, 0.78));
    doorLeaf.position.set(0.21, 0, 0);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.56), fuseWarningSignMaterial(false));
    sign.position.set(0.21, 0, 0.032);
    doorPivot.add(doorLeaf, sign);

    // Top indicator LEDs (green live + amber load -> flip to crimson tripped when snipped!)
    const ledA = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowingMaterial(0x4cf5a6));
    ledA.position.set(-0.22, 1.68, 0.20);
    const ledB = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowingMaterial(0xffb703));
    ledB.position.set(-0.04, 1.68, 0.20);

    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 2.45, 2.15),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = 1.15;

    const lbl = makeFloatingLabel('✂️ BREAKER BOX', 'rgba(28,22,6,0.96)', '#ffe033', '#ffe033');
    lbl.scale.set(2.25, 0.55, 1); lbl.position.set(0, 2.18, 0);
    lbl.visible = false; // Clamped DOM world-label layer renders this cleanly!

    g.add(conduit, mountPlate, cabinet, cavity, doorPivot, ledA, ledB, hitMesh, lbl);
    this.root.add(g);
    this.fuseBoxes.push({
      x: safeZPt.x, z: safeZPt.z, wallX: pt.x, mesh: g, hitMesh, sign,
      leds: [ledA, ledB], label: lbl, used: false, disabledByMainframe: false, cooldown: 0
    });
  }

  // Enforces strict >= 3.0u separation from ALL lockers/hideSpots/fuses AND >= 10.5u cross-room separation between paired endpoints!
  addVentPair(ax, az, bx, bz) {
    const isWarp = this.biome === 'alien';
    this.assertPropAllowed(isWarp ? 'warpRing' : 'vent');
    const VENT_PAIRS = [
      { code: 'A', hex: 0x38e8ff, css: '#38e8ff', tone: 'vent-a' },
      { code: 'B', hex: 0xffb703, css: '#ffb703', tone: 'vent-b' },
      { code: 'C', hex: 0xf472b6, css: '#f472b6', tone: 'vent-c' },
      { code: 'D', hex: 0x84cc16, css: '#84cc16', tone: 'vent-d' }
    ];
    const pairIdx = Math.floor(this.vents.length / 2);
    const pair = VENT_PAIRS[pairIdx % VENT_PAIRS.length];
    const minPairDist = 10.5;

    const avoidA = [...this.hideSpots, ...this.vents, ...this.fuseBoxes, this.spawn];
    const pA = this.walkableGrid.nearestWalkable(ax, az, 0.65, avoidA, 3.0);
    const avoidB = [...this.hideSpots, ...this.vents, ...this.fuseBoxes, this.spawn, pA];
    let pB = this.walkableGrid.nearestWalkable(bx, bz, 0.65, avoidB, 3.0);

    // Enforce meaningful cross-room/cross-wing separation between paired vent endpoints
    if (Math.hypot(pB.x - pA.x, pB.z - pA.z) < minPairDist) {
      const hw = this.width * 0.5 - 2.2;
      const maxNorthZ = -this.depth * 0.5 + 2.4;
      const maxSouthZ = (this.safeZone ? this.safeZone.minZ - 2.0 : this.depth * 0.5 - 4.0);
      const candidates = [
        { x: -pA.x, z: pA.z > 0 ? maxNorthZ + 2.5 : maxSouthZ - 1.5 },
        { x: pA.x >= 0 ? -hw : hw, z: pA.z >= -2 ? maxNorthZ + 1.8 : maxSouthZ - 1.5 },
        { x: pA.x >= 0 ? -hw + 1.5 : hw - 1.5, z: -pA.z },
        { x: -hw, z: maxNorthZ + 2.0 },
        { x: hw, z: maxNorthZ + 2.0 },
        { x: -hw, z: maxSouthZ - 1.2 },
        { x: hw, z: maxSouthZ - 1.2 },
        { x: 0, z: maxNorthZ + 1.6 },
        { x: 0, z: maxSouthZ - 1.2 }
      ];
      let bestPt = pB;
      let bestDist = Math.hypot(pB.x - pA.x, pB.z - pA.z);
      for (const c of candidates) {
        const cand = this.walkableGrid.nearestWalkable(c.x, c.z, 0.65, avoidB, 3.0);
        if (this.safeZone && cand.z >= this.safeZone.minZ - 0.8) continue;
        const clearAll = avoidB.every(o => Math.hypot(cand.x - o.x, cand.z - o.z) >= 2.85);
        if (!clearAll) continue;
        const d = Math.hypot(cand.x - pA.x, cand.z - pA.z);
        if (d > bestDist) {
          bestDist = d;
          bestPt = cand;
        }
      }
      pB = bestPt;
    }

    const makeNode = (pt, partnerPt, id, partnerId) => {
      const g = new THREE.Group();
      g.position.set(pt.x, 0, pt.z);
      const rimMat = new THREE.MeshLambertMaterial({
        color: pair.hex,
        emissive: pair.hex,
        emissiveIntensity: 0.62
      });
      const slatMat = new THREE.MeshBasicMaterial({
        color: pair.hex,
        transparent: true,
        opacity: 0.72
      });
      let rimMesh = null;

      if (isWarp) {
        rimMesh = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.085, 10, 24), rimMat);
        rimMesh.position.y = 0.92;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.80, 0.12, 18), metalMaterial(0x1b1530, 0.28, 0.82));
        pad.position.y = 0.06;
        const coreDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.135, 18), slatMat);
        coreDisc.position.y = 0.068;
        g.add(rimMesh, pad, coreDisc);
      } else {
        // Dark brushed-steel vent housing + pair-colored glowing perimeter frame + pair-tinted interior slats!
        const housing = new THREE.Mesh(makeBeveledBoxGeo(1.24, 0.09, 1.24, 0.03), metalMaterial(0x1c2534, 0.34, 0.78));
        housing.position.y = 0.045;
        const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.92), clayMaterial(0x060a12, 0.9, 0.05));
        cavity.position.y = 0.07;

        rimMesh = new THREE.Group();
        const barH = 0.06;
        const barT = 0.095;
        const barLen = 1.22;
        const nBar = new THREE.Mesh(new THREE.BoxGeometry(barLen, barH, barT), rimMat);
        nBar.position.set(0, 0.105, -0.56);
        const sBar = new THREE.Mesh(new THREE.BoxGeometry(barLen, barH, barT), rimMat);
        sBar.position.set(0, 0.105, 0.56);
        const wBar = new THREE.Mesh(new THREE.BoxGeometry(barT, barH, barLen), rimMat);
        wBar.position.set(-0.56, 0.105, 0);
        const eBar = new THREE.Mesh(new THREE.BoxGeometry(barT, barH, barLen), rimMat);
        eBar.position.set(0.56, 0.105, 0);
        rimMesh.add(nBar, sBar, wBar, eBar);

        for (let si = -2; si <= 2; si++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.035, 0.065), slatMat);
          slat.position.set(0, 0.102, si * 0.175);
          g.add(slat);
        }
        g.add(housing, cavity, rimMesh);
      }

      // Subtle directional chevron cue oriented toward partner exit (pulses brighter when approaching!)
      const dirCue = new THREE.Group();
      const cueMat = new THREE.MeshBasicMaterial({ color: pair.hex, transparent: true, opacity: 0.36 });
      const chevL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.34), cueMat);
      chevL.position.set(-0.10, 0.115, -0.82);
      chevL.rotation.y = -0.52;
      const chevR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.34), cueMat);
      chevR.position.set(0.10, 0.115, -0.82);
      chevR.rotation.y = 0.52;
      dirCue.add(chevL, chevR);
      const toPartnerYaw = Math.atan2(-(partnerPt.x - pt.x), -(partnerPt.z - pt.z));
      dirCue.rotation.y = toPartnerYaw;
      g.add(dirCue);

      const lbl = makeFloatingLabel(isWarp ? `🌀 WARP ${pair.code}` : `💨 VENT ${pair.code}`, 'rgba(8,16,30,0.95)', pair.css, pair.css);
      lbl.scale.set(1.92, 0.48, 1); lbl.position.set(0, 1.72, 0);
      lbl.visible = false; // Clamped DOM world-label layer renders this cleanly!
      g.add(lbl);
      this.root.add(g);
      return {
        id, partnerId, x: pt.x, z: pt.z, mesh: g, isWarp,
        pairCode: pair.code, pairHex: pair.hex, pairCss: pair.css, pairTone: pair.tone,
        rimMat, rimMesh, slatMat, dirCue, cueMat
      };
    };
    const idA = `vent_${this.vents.length}_a`, idB = `vent_${this.vents.length}_b`;
    this.vents.push(makeNode(pA, pB, idA, idB), makeNode(pB, pA, idB, idA));
  }

  addSabotageTerminal(rx, rz, miniGameType = 'keypad', passcode = '4829', isRelay = false, isOverwatchKillSwitch = false, requiresKeycard = false) {
    this.assertPropAllowed('terminal');
    const pt = this.walkableGrid.nearestWalkable(rx, rz, 0.70, [this.spawn, ...this.terminals, ...this.hideSpots], 3.2);
    const g = new THREE.Group();
    g.position.set(pt.x, 0, pt.z);
    const screens = [];
    const haloHex = isRelay ? (this.biome === 'jungle' ? 0x4cf59e : 0xc04dff) : (isOverwatchKillSwitch ? 0xff3b5c : (requiresKeycard ? 0xffd647 : 0x38e8ff));

    if (isRelay) {
      // Upgraded Towering Sculpted POWER RELAY Pylon (armored plinth, twin energy coils, glowing core & crown!)
      const isJungle = this.biome === 'jungle';
      const bodyMat = isJungle ? clayMaterial(0x3a4a3f, 0.76, 0.14) : metalMaterial(this.biome === 'alien' ? 0x1e1538 : 0x26344a, 0.30, 0.80);
      const trimMat = metalMaterial(isJungle ? 0xb8863b : 0x475569, 0.28, 0.84);
      const coreMat = computerScreenMaterial(false);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.32, 8), bodyMat);
      plinth.position.y = 0.16;
      const column = new THREE.Mesh(makeBeveledBoxGeo(0.84, 1.55, 0.76, 0.06), bodyMat);
      column.position.y = 1.08;
      const cap = new THREE.Mesh(makeBeveledBoxGeo(1.06, 0.24, 0.96, 0.05), trimMat);
      cap.position.y = 1.94;
      const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 12), coreMat);
      coreTube.position.set(0, 1.12, 0.34);
      screens.push(coreTube);
      for (const s of [-1, 1]) {
        const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.42, 10), trimMat);
        coil.position.set(s * 0.52, 1.04, 0);
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowingMaterial(haloHex, 0.94));
        orb.position.set(s * 0.52, 1.86, 0);
        g.add(coil, orb);
      }
      const fin = new THREE.Mesh(makeCrystalShardGeo(0.16, 0.56), glowingMaterial(haloHex, 0.92));
      fin.position.set(0, 2.28, 0);
      g.add(plinth, column, cap, coreTube, fin, makeContactShadow(0.86, 0.86, 0.50));
    } else {
      const base = new THREE.Mesh(makeBeveledBoxGeo(1.05, 1.05, 0.72, 0.05), metalMaterial(this.biome === 'alien' ? 0x1e1538 : 0x26344a, 0.30, 0.80));
      base.position.y = 0.52; base.castShadow = true;
      const scrMat = computerScreenMaterial(false);
      const screen = new THREE.Mesh(makeBeveledBoxGeo(0.84, 0.52, 0.08, 0.02), scrMat);
      screen.position.set(0, 1.25, -0.06);
      screen.rotation.x = -0.18;
      screens.push(screen);
      g.add(base, screen, makeContactShadow(0.62, 0.48, 0.45));
    }

    const halo = makeEmissiveHaloSprite(haloHex, isRelay ? 2.2 : 1.85, 0.48);
    halo.position.set(0, isRelay ? 1.55 : 1.22, 0);
    const tag = isRelay
      ? '⚡ POWER RELAY'
      : (isOverwatchKillSwitch
        ? '🎯 OVERWATCH'
        : (requiresKeycard
          ? '📡 MAINFRAME'
          : (miniGameType === 'keypad' ? '🔐 KEYPAD' : (miniGameType === 'conduit' ? '🛸 CONDUIT' : '📡 TERMINAL'))));
    const fg = isOverwatchKillSwitch ? '#ff7a88' : (requiresKeycard ? '#ffe066' : '#38e8ff');
    const bd = isOverwatchKillSwitch ? '#ff3b5c' : (requiresKeycard ? '#ffd647' : '#38e8ff');
    const lbl = makeFloatingLabel(tag, 'rgba(6,18,32,0.95)', fg, bd);
    lbl.position.set(0, isRelay ? 2.65 : 2.12, 0);
    lbl.visible = false; // Clamped DOM world-label layer renders this cleanly!
    g.add(halo, lbl);
    this.root.add(g);
    this.terminals.push({
      x: pt.x, z: pt.z, hacked: false, progress: 0,
      miniGame: miniGameType, passcode, isRelay, isOverwatchKillSwitch, requiresKeycard,
      screens, halo, label: lbl, domTag: tag, ring: null
    });
  }

  addPasscodeNote(rx, rz, code4) {
    this.assertPropAllowed('passcodeNote');
    const pt = this.walkableGrid.nearestWalkable(rx, rz, 0.60, [this.spawn], 3.0);
    const g = new THREE.Group();
    g.position.set(pt.x, 0, pt.z);
    const stand = new THREE.Mesh(makeBeveledBoxGeo(0.70, 0.92, 0.52, 0.04), metalMaterial(0x1f2937, 0.35, 0.72));
    stand.position.y = 0.46;
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.50), makePasscodeNoteMaterial(code4));
    note.rotation.x = -Math.PI / 3.4;
    note.position.set(0, 1.05, 0.08);
    const lbl = makeFloatingLabel(`🔑 CODE: ${code4}`, 'rgba(24,18,4,0.96)', '#ffe566', '#ffd647');
    lbl.scale.set(2.45, 0.62, 1);
    lbl.position.set(0, 2.05, 0);
    lbl.visible = false;
    g.add(stand, note, lbl);
    this.root.add(g);
    this.passcodeNotes.push({ x: pt.x, z: pt.z, code4, discovered: false, label: lbl });
  }

  addArtifact(rx, rz) {
    this.assertPropAllowed('displayCase');
    const pt = this.walkableGrid.nearestWalkable(rx, rz, 0.75, [this.spawn], 4.5);
    const g = new THREE.Group();
    g.position.set(pt.x, 0, pt.z);
    const ped = new THREE.Mesh(makeBeveledBoxGeo(1.02, 0.92, 1.02, 0.05), metalMaterial(0x141b2b, 0.28, 0.8));
    ped.position.y = 0.46;
    const caseGlass = new THREE.Mesh(makeBeveledBoxGeo(0.88, 1.05, 0.88, 0.04), this.glassMat);
    caseGlass.position.y = 1.44;
    const gemColor = this.biome === 'alien' ? 0x4dff88 : 0xffd647;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowingMaterial(gemColor, 0.98));
    gem.position.y = 1.42;
    const halo = makeEmissiveHaloSprite(gemColor, 2.2, 0.65);
    halo.position.y = 1.42;
    const lbl = makeFloatingLabel(this.biome === 'alien' ? '⭐ STAR CORE' : '💎 ARTIFACT', 'rgba(30,22,8,0.92)', '#ffd647', '#ffd647');
    lbl.position.set(0, 2.55, 0);
    lbl.visible = false;
    g.add(ped, caseGlass, gem, halo, lbl, makeContactShadow(0.62, 0.62, 0.46));
    this.root.add(g);
    this.artifacts.push({ x: pt.x, z: pt.z, stolen: false, gem, caseGlass, halo, label: lbl, ring: null });
  }

  addHostage(rx, rz) {
    const pt = this.walkableGrid.nearestWalkable(rx, rz, 0.56, [this.spawn], 4.0);
    const rig = makeHostageRig(this.biome);
    rig.root.position.set(pt.x, 0, pt.z);
    const lbl = makeFloatingLabel(this.biome === 'alien' ? '🛸 FREE CREW' : '🆘 RESCUE', 'rgba(8,36,24,0.90)', '#4cf5a6', '#38f59e');
    lbl.position.set(0, 2.10, 0);
    lbl.visible = false;
    rig.root.add(lbl);
    this.root.add(rig.root);
    this.hostages.push({
      x: pt.x, z: pt.z, homeX: pt.x, homeZ: pt.z,
      yaw: 0, walkPhase: 0, state: 'captive', progress: 0,
      captor: null, cashAwarded: false, rig, ring: null, label: lbl
    });
  }

  addEnemy(archetype, rawWaypoints, opts = {}) {
    this.assertEnemyAllowed(archetype);
    const isBoss = archetype === 'bossWarden';
    const radius = isBoss ? 0.64 : 0.48;
    // Strictly clamp all enemy waypoints north of the Safe Entry Waiting Room!
    const safeLimitZ = this.safeZone.minZ - 1.6;
    const clampedRaw = rawWaypoints.map(p => ({ x: p.x, z: Math.min(p.z, safeLimitZ) }));
    const waypoints = this.walkableGrid.validateWaypoints(clampedRaw, radius);
    const start = waypoints[0];

    const rig = makeEnemyRig(archetype, this.biome, this.contract.bossStyle);
    rig.root.position.set(start.x, 0, start.z);
    if (opts.isKeycardCourier) {
      const courierLbl = makeFloatingLabel('🔑 COURIER', 'rgba(38,24,4,0.96)', '#ffe066', '#ffd647');
      courierLbl.scale.set(1.85, 0.46, 1);
      courierLbl.position.set(0, 2.28, 0);
      courierLbl.visible = false;
      rig.root.add(courierLbl);
      rig.courierLabel = courierLbl;
      const briefcase = new THREE.Mesh(makeBeveledBoxGeo(0.32, 0.24, 0.10, 0.02), metalMaterial(0xffc933, 0.22, 0.85));
      briefcase.position.set(-0.34, 0.54, -0.08);
      rig.bodyPivot.add(briefcase);
    }
    this.root.add(rig.root);

    const isDrone = archetype === 'detectorDrone';
    const isSniper = archetype === 'laserSniper';
    const perchY = (isSniper && (opts.isOverwatchSniper || waypoints.length === 1)) ? 0.10 : 0;
    if (perchY > 0) {
      // Distinct corner sniper vantage nest (armored tactical pad + glowing crimson corner bollards!)
      const perch = new THREE.Group();
      perch.position.set(start.x, 0, start.z);
      const base = new THREE.Mesh(makeBeveledBoxGeo(1.48, perchY, 1.48, 0.03), metalMaterial(0x1e293b, 0.34, 0.78));
      base.position.y = perchY * 0.5;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 1.52), glowingMaterial(this.biome === 'alien' ? 0xd946ef : 0xff3b5c, 0.88));
      trim.position.y = perchY + 0.01;
      perch.add(base, trim);
      for (const bx of [-0.66, 0.66]) {
        for (const bz of [-0.66, 0.66]) {
          const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 6), metalMaterial(0x334155, 0.32, 0.8));
          bollard.position.set(bx, 0.21, bz);
          perch.add(bollard);
        }
      }
      this.root.add(perch);
      rig.root.position.set(start.x, perchY, start.z);
    }

    const baseRange = (opts.visionRange || (isSniper ? 14.5 : (isDrone ? 4.8 : 6.8))) * this.diff.visionRangeMul;
    const halfAngle = opts.halfAngle || (isSniper ? 0.12 : (isDrone ? Math.PI : 0.50));
    const coneColor = this.biome === 'alien' ? 0x38f2ff : 0xffe566;

    let visionGeo = null, visionMat = null, visionMesh = null, laserBeam = null;
    if (isSniper) {
      laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1, 8), glowingMaterial(this.biome === 'alien' ? 0xd946ef : 0xff2e44, 0.92));
      laserBeam.rotation.x = Math.PI / 2;
      laserBeam.position.set(0, 1.02, -0.5);
      rig.root.add(laserBeam);
    } else if (!isDrone) {
      visionGeo = new THREE.BufferGeometry();
      const verts = new Float32Array((CONE_SEGMENTS + 2) * 3);
      const indices = [];
      for (let i = 1; i <= CONE_SEGMENTS; i++) indices.push(0, i, i + 1);
      visionGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      visionGeo.setIndex(indices);
      // Soft, low-alpha directional sight cone (zero loud overlapping lime/yellow circles!)
      visionMat = makeSoftSightConeMaterial(coneColor, baseRange, halfAngle, 0.21);
      visionMesh = new THREE.Mesh(visionGeo, visionMat);
      rig.root.add(visionMesh);
    }

    const hp = isBoss ? (4 + Math.min(2, Math.floor(this.contract.number / 2))) : (archetype === 'vipTarget' ? 2 : 1);
    const enemy = {
      id: `enemy_${this.enemies.length}`,
      archetype,
      label: opts.isKeycardCourier ? 'Keycard Courier' : getBiomeEnemyLabel(archetype, this.biome),
      isOverwatchSniper: Boolean(opts.isOverwatchSniper),
      isKeycardCourier: Boolean(opts.isKeycardCourier),
      isReinforcement: false,
      escortingHostage: null,
      x: start.x,
      z: start.z,
      y: perchY,
      radius,
      yaw: opts.yaw || 0,
      baseYaw: opts.yaw || 0,
      waypoints,
      wpIndex: waypoints.length > 1 ? 1 : 0,
      patrolPath: [],
      pauseTimer: opts.pauseOffset || 0,
      pauseBeatDur: opts.pauseBeatDur || 0,
      speed: (opts.speed || (archetype === 'eliteTracker' ? 3.5 : (isBoss ? 3.3 : 2.35))) * this.diff.patrolSpeedMul,
      sweepSpeed: (opts.sweepSpeed || (opts.isOverwatchSniper ? 0.78 : 1.15)) * this.diff.sweepSpeedMul,
      sweepArc: opts.sweepArc || (opts.isOverwatchSniper ? 1.12 : 0.72),
      visionRange: baseRange,
      halfAngle,
      hearingRange: archetype === 'soundSensorGuard' ? 7.4 : 4.4,
      hasFrontShield: archetype === 'shieldGuard',
      archonShieldActive: isBoss,
      alive: true,
      health: hp,
      maxHealth: hp,
      suspicion: 0,
      stunRemaining: 0,
      frozenRem: 0,
      iceBlockMesh: null,
      burnRem: 0,
      burnTick: 0,
      ashRem: 0,
      highAlertTimer: 0,
      investigateTarget: null,
      investigateSweepRem: 0,
      lifted: false,
      liftDebris: null,
      walkPhase: Math.random() * 6,
      sonarTimer: Math.random() * 2.5,
      shootCD: 0.4,
      hitStaggerRem: 0,
      deathAnim: null,
      bossPhase: isBoss ? 'patrol' : null,
      bossPhaseTimer: 0,
      bossEscapeDest: null,
      bossEngaged: false,
      stuckTimer: 0,
      stuckCheckX: start.x,
      stuckCheckZ: start.z,
      watchdogYaw: opts.yaw || 0,
      rig,
      visionGeo,
      visionMat,
      visionMesh,
      laserBeam
    };
    this.enemies.push(enemy);
    return enemy;
  }

  build() {
    if (this._wallGeos && this._wallGeos.length) {
      const mergedWalls = mergeGeometries(this._wallGeos, false);
      for (const g of this._wallGeos) g.dispose();
      this._wallGeos = [];
      if (mergedWalls) {
        const wallMesh = new THREE.Mesh(mergedWalls, this.wallMat);
        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;
        this.root.add(wallMesh);
      }
    }
    return {
      floorIndex: this.floorIndex,
      width: this.width,
      depth: this.depth,
      contract: this.contract,
      biome: this.biome,
      zone: this.contract.zones[this.floorIndex] || { name: 'SECTOR', accent: this.contract.accentHex },
      templateName: this.templateName,
      objective: this.objective,
      shortObjective: this.shortObjective,
      missionBrief: this.missionBrief,
      checklist: this.checklist,
      root: this.root,
      walls: this.walls,
      walkableGrid: this.walkableGrid,
      surfaces: this.surfaces,
      enemies: this.enemies,
      terminals: this.terminals,
      passcodeNotes: this.passcodeNotes,
      artifacts: this.artifacts,
      hostages: this.hostages,
      fuseBoxes: this.fuseBoxes,
      vents: this.vents,
      lasers: this.lasers,
      hideSpots: this.hideSpots,
      bushes: this.bushes,
      conveyors: this.conveyors,
      steamVents: this.steamVents,
      energyPylons: this.energyPylons,
      tractorGrids: this.tractorGrids,
      lowGravZones: this.lowGravZones,
      bioSpores: this.bioSpores,
      trapVines: this.trapVines,
      collectibles: this.collectibles,
      pointLights: this.pointLights,
      propTypes: Array.from(this.propTypes),
      enemyArchetypes: Array.from(this.enemyArchetypes),
      spawn: this.spawn,
      safeZone: this.safeZone,
      entryDoor: this.entryDoor,
      exit: this.exit,
      exitLift: this.exitLift
    };
  }
}

// =========================================================================
// 5 DISTINCT MULTI-ROOM COMPOUND TEMPLATES (28×34 · Zero Recycled Floorplans!)
// atriumHub = Atrium Ring | splitLabs = Dual-Wing Split | lCorridor = Narrow Flank Corridors
// mazeWing = Central Security Core | commandBridge = Anteroom + Boss Sanctum
// =========================================================================

function buildRoomTemplate(b, templateName) {
  const hw = b.width * 0.5, hd = b.depth * 0.5;
  const biome = b.biome;

  // 1. Distinct Architectural Partition Topologies per Template
  if (templateName === 'atriumHub') {
    // Atrium Ring: Central octagon/square glass-walled security island with wide perimeter ring + alcove corners!
    b.addWallMesh(-3.8, -2.0, 0.55, 2.55, 6.2, true);
    b.addWallMesh(3.8, -2.0, 0.55, 2.55, 6.2, true);
    b.addWallMesh(-hw * 0.62, 5.4, hw * 0.44, 2.55, 0.55, true);
    b.addWallMesh(hw * 0.62, -7.8, hw * 0.44, 2.55, 0.55, true);
    if (biome === 'corporate') {
      b.addGlassPartition(0, 1.1, 7.0, 0.16);
      b.addGlassPartition(0, -5.1, 7.0, 0.16);
    } else {
      b.addWallMesh(0, -5.1, 4.6, 2.55, 0.55, true);
    }
  } else if (templateName === 'splitLabs') {
    // Split Dual-Wing Compound: Central north-south divider with staggered breach doorways + twin observation rooms!
    b.addWallMesh(0, -9.8, 0.55, 2.55, 5.8, true);
    b.addWallMesh(0, 1.8, 0.55, 2.55, 7.2, true);
    b.addWallMesh(-hw * 0.56, -3.4, hw * 0.52, 2.55, 0.55, true);
    b.addWallMesh(hw * 0.56, -3.4, hw * 0.52, 2.55, 0.55, true);
    b.addWallMesh(-hw * 0.52, 6.6, hw * 0.40, 2.55, 0.55, true);
    b.addWallMesh(hw * 0.52, 6.6, hw * 0.40, 2.55, 0.55, true);
    if (biome === 'corporate') {
      b.addGlassPartition(-4.8, -9.8, 0.16, 4.6);
      b.addGlassPartition(4.8, -9.8, 0.16, 4.6);
    }
  } else if (templateName === 'lCorridor') {
    // Narrow Flank Corridors: Asymmetric zigzag hallways with recessed side alcoves!
    b.addWallMesh(-hw * 0.24, 5.2, hw * 0.92, 2.55, 0.55, true);
    b.addWallMesh(hw * 0.24, -1.0, hw * 0.92, 2.55, 0.55, true);
    b.addWallMesh(-hw * 0.24, -7.8, hw * 0.88, 2.55, 0.55, true);
    b.addWallMesh(hw * 0.50, 5.4, 0.55, 2.55, 5.4, true);
    b.addWallMesh(-hw * 0.50, -4.4, 0.55, 2.55, 5.2, true);
  } else if (templateName === 'mazeWing') {
    // Central Security Core: Fortified inner core room surrounded by 4 staggered cross-corridor baffles!
    b.addWallMesh(-4.4, -4.2, 0.55, 2.55, 5.8, true);
    b.addWallMesh(4.4, -4.2, 0.55, 2.55, 5.8, true);
    b.addWallMesh(0, -7.1, 6.2, 2.55, 0.55, true);
    b.addWallMesh(-8.6, 2.2, 5.4, 2.55, 0.55, true);
    b.addWallMesh(8.6, 2.2, 5.4, 2.55, 0.55, true);
    b.addWallMesh(-7.4, -10.2, 4.6, 2.55, 0.55, true);
    b.addWallMesh(7.4, -10.2, 4.6, 2.55, 0.55, true);
  } else {
    // commandBridge (Boss Arena): Buffer Hallway + Sanctum Bulkhead at z=2.6 separating Safe Foyer from North Boss Sanctum!
    b.addWallMesh(-6.2, 7.6, 5.4, 2.55, 0.55, true);
    b.addWallMesh(6.2, 7.6, 5.4, 2.55, 0.55, true);
    b.addWallMesh(-7.4, 2.6, 10.6, 2.55, 0.55, true);
    b.addWallMesh(7.4, 2.6, 10.6, 2.55, 0.55, true);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.addWallMesh(sx * 5.8, -7.2 + sz * 3.8, 1.65, 2.6, 1.65, true);
      }
    }
  }

  // 2. Strict Biome-Whitelisted Props & Surfaces — Varied per Template so F1–F5 never look identical!
  if (biome === 'corporate') {
    if (templateName === 'atriumHub') {
      b.addSurface(0, -2.0, 6.6, 5.4, 'carpet');
      b.addSurface(-9.2, -2.0, 4.2, 8.0, 'grate');
      b.addSurface(9.2, -2.0, 4.2, 8.0, 'grate');
      b.addOfficeDesk(-8.6, -10.2, 0);
      b.addOfficeDesk(8.6, 3.8, Math.PI);
      b.addOfficeDesk(0, -2.0, 0);
      b.addServerRack(-hw + 1.5, -5.8);
      b.addServerRack(hw - 1.5, -10.2);
      b.addHideLocker(hw - 1.0, 8.8, -Math.PI / 2);
      b.addHideLocker(-hw + 1.0, -11.4, Math.PI / 2);
      b.addLaserGate(-2.8, -13.4, 2.8, -13.4, 3.8, 0.4);
      b.addLaserGate(4.4, -2.0, 12.6, -2.0, 4.2, 1.6);
    } else if (templateName === 'splitLabs') {
      b.addSurface(-7.2, 1.2, 5.8, 5.8, 'carpet');
      b.addSurface(7.2, -8.2, 5.8, 5.4, 'grate');
      b.addOfficeDesk(-8.8, -7.2, Math.PI / 2);
      b.addOfficeDesk(8.8, 1.6, -Math.PI / 2);
      b.addServerRack(-hw + 1.5, 2.2);
      b.addServerRack(hw - 1.5, -6.2);
      b.addServerRack(-2.2, -10.4);
      b.addServerRack(2.2, -10.4);
      b.addHideLocker(-hw + 1.0, -7.6, Math.PI / 2);
      b.addHideLocker(hw - 1.0, 9.6, -Math.PI / 2);
      b.addLaserGate(-2.8, -13.4, 2.8, -13.4, 3.6, 0.8);
      b.addLaserGate(-3.1, -3.4, -0.55, -3.4, 4.0, 1.4);
    } else if (templateName === 'lCorridor') {
      b.addSurface(0, 8.4, 8.2, 3.8, 'carpet');
      b.addSurface(0, -4.4, 10.0, 3.6, 'grate');
      b.addOfficeDesk(-8.4, 8.4, 0);
      b.addOfficeDesk(8.2, -4.6, Math.PI);
      b.addServerRack(hw - 1.5, 2.2);
      b.addServerRack(-hw + 1.5, -10.8);
      b.addHideLocker(-hw + 1.0, 2.0, Math.PI / 2);
      b.addHideLocker(hw - 1.0, -11.4, -Math.PI / 2);
      b.addLaserGate(-2.8, -13.4, 2.8, -13.4, 3.8, 0.5);
      b.addLaserGate(5.2, -7.8, 12.6, -7.8, 4.2, 1.9);
    } else if (templateName === 'mazeWing') {
      b.addSurface(0, -4.2, 7.6, 5.2, 'grate');
      b.addSurface(-9.0, 6.2, 4.6, 4.6, 'carpet');
      b.addSurface(9.0, 6.2, 4.6, 4.6, 'carpet');
      b.addOfficeDesk(0, -4.2, 0);
      b.addOfficeDesk(-8.8, -5.6, Math.PI / 2);
      b.addOfficeDesk(8.8, -5.6, -Math.PI / 2);
      b.addServerRack(-hw + 1.5, -1.8);
      b.addServerRack(hw - 1.5, -1.8);
      b.addHideLocker(hw - 1.0, 6.8, -Math.PI / 2);
      b.addHideLocker(-hw + 1.0, -12.0, Math.PI / 2);
      b.addLaserGate(-2.8, -13.4, 2.8, -13.4, 3.6, 0.3);
      b.addLaserGate(-11.4, -2.0, -5.0, -2.0, 4.0, 1.5);
    } else {
      // commandBridge (Boss)
      b.addSurface(0, 6.4, 6.8, 4.4, 'carpet');
      b.addSurface(0, -7.2, 8.8, 6.8, 'grate');
      b.addServerRack(-hw + 1.5, 5.2);
      b.addServerRack(hw - 1.5, 5.2);
      b.addHideLocker(-hw + 1.0, 9.4, Math.PI / 2);
      b.addHideLocker(hw - 1.0, -11.4, -Math.PI / 2);
    }
  } else if (biome === 'jungle') {
    const streamX = templateName === 'splitLabs' ? 0 : (templateName === 'lCorridor' ? -3.4 : (templateName === 'mazeWing' ? 3.4 : 0));
    b.addJungleStream(streamX, -2.2, 2.9, b.depth - 9.0);
    b.addSurface(-7.2, templateName === 'splitLabs' ? -4.2 : 3.8, 5.0, 6.2, 'leaves');
    b.addSurface(7.2, templateName === 'splitLabs' ? 4.2 : -4.8, 5.0, 6.2, 'leaves');
    b.addBambooGrove(-hw + 2.0, templateName === 'lCorridor' ? -8.4 : -11.2);
    b.addBambooGrove(hw - 2.0, templateName === 'lCorridor' ? 2.4 : 7.6);
    b.addBambooGrove(-hw + 2.0, 4.8);
    b.addBambooGrove(hw - 2.0, -10.4);
    b.addStoneShrine(templateName === 'mazeWing' ? 0 : 8.2, templateName === 'mazeWing' ? -4.2 : -10.6);
    b.addStoneShrine(-8.2, templateName === 'splitLabs' ? 2.2 : -4.6);
    b.addFoliageBush(-8.4, templateName === 'lCorridor' ? 1.8 : 9.2, 1.35);
    b.addFoliageBush(8.4, templateName === 'splitLabs' ? -7.6 : 2.4, 1.30);
    b.addFoliageBush(-4.4, -10.8, 1.25);
    b.addTrapVine(-4.2, templateName === 'splitLabs' ? 4.2 : -2.6);
    b.addTrapVine(4.4, 5.2);
    b.addTrapVine(4.2, -8.8);
  } else if (biome === 'academy') {
    b.addSurface(0, templateName === 'splitLabs' ? -1.4 : 6.2, 7.2, 4.6, 'carpet');
    b.addSurface(0, templateName === 'splitLabs' ? -9.2 : -6.2, 6.4, 4.8, 'grate');
    b.addChalkboard(0, -hd + 0.52);
    if (templateName === 'splitLabs') {
      b.addSchoolDesk(-8.2, -8.2);
      b.addSchoolDesk(-4.6, -8.2);
      b.addSchoolDesk(-8.2, 3.6);
      b.addLabBench(7.6, 2.2);
      b.addLabBench(7.6, -7.8);
      b.addHideLocker(hw - 1.0, 9.4, -Math.PI / 2);
      b.addHideLocker(-hw + 1.0, -11.4, Math.PI / 2);
    } else {
      b.addSchoolDesk(-8.2, 4.2);
      b.addSchoolDesk(-4.6, 4.2);
      b.addSchoolDesk(8.2, 4.2);
      b.addSchoolDesk(-8.2, -6.4);
      b.addLabBench(7.6, -6.8);
      b.addLabBench(7.6, -11.2);
      b.addHideLocker(-hw + 1.0, 9.8, Math.PI / 2);
      b.addHideLocker(hw - 1.0, -10.6, -Math.PI / 2);
    }
  } else if (biome === 'industrial') {
    b.addSurface(0, -2.0, 7.2, 9.2, 'grate');
    b.addFurnace(-hw + 2.0, -10.6);
    b.addFurnace(hw - 2.0, templateName === 'lCorridor' ? -2.2 : 7.8);
    b.addFurnace(hw - 2.0, -10.2);
    b.addCargoCrate(-8.4, templateName === 'mazeWing' ? -2.0 : 7.2);
    b.addCargoCrate(8.4, -5.8);
    b.addCargoCrate(-8.2, -4.4);
    b.addConveyor(-6.4, -2.0, 2.2, 8.2, 0, templateName === 'splitLabs' ? -1 : 1);
    b.addConveyor(6.4, 0.8, 2.2, 8.2, 0, templateName === 'splitLabs' ? 1 : -1);
    b.addSteamVent(0, -8.8);
    b.addSteamVent(0, 5.4);
    b.addHideLocker(templateName === 'lCorridor' ? (hw - 1.0) : (-hw + 1.0), 10.2, templateName === 'lCorridor' ? -Math.PI / 2 : Math.PI / 2);
    b.addHideLocker(hw - 1.0, -12.0, -Math.PI / 2);
    b.addLaserGate(-2.8, -13.4, 2.8, -13.4, 3.6, 1.0);
  } else if (biome === 'alien') {
    b.addSurface(0, templateName === 'splitLabs' ? -3.0 : 5.4, 6.8, 5.4, 'gel');
    b.addSurface(0, templateName === 'splitLabs' ? 6.0 : -5.2, 6.2, 6.2, 'grate');
    b.addCryoPod(-hw + 1.8, -10.8);
    b.addCryoPod(-hw + 1.8, 3.6);
    b.addCryoPod(hw - 1.8, -10.2);
    b.addCryoPod(hw - 1.8, 5.4);
    b.addAlienEnergyPylon(-6.8, -2.2);
    b.addAlienEnergyPylon(6.8, 3.2);
    b.addAlienEnergyPylon(-6.4, -9.8);
    b.addTractorGrid(0, templateName === 'mazeWing' ? -4.2 : -2.2, 2.65);
    b.addLowGravZone(-7.8, 7.6, 5.4, 5.2);
    b.addLowGravZone(7.8, -6.2, 5.2, 5.2);
    b.addSteamVent(6.8, -4.6);
    b.addBioSpore(-4.2, 5.6);
    b.addBioSpore(4.2, -9.4);
  }
}

// Distinct per-template utility placements (Breaker Boxes & Vent/Warp Pairs — NEVER the same corner cluster!)
function getTemplateUtilities(templateName) {
  if (templateName === 'atriumHub') {
    return {
      fuses: [[-10.4, 1.6], [10.4, -9.2]],
      vents: [[-10.2, 8.2, 10.2, -4.4], [9.8, 3.2, -9.8, -8.8]]
    };
  }
  if (templateName === 'splitLabs') {
    return {
      fuses: [[10.4, 4.4], [-10.4, -10.4]],
      vents: [[-6.8, 8.8, -6.8, -5.6], [7.2, -1.0, 6.8, -11.6]]
    };
  }
  if (templateName === 'lCorridor') {
    return {
      fuses: [[-10.4, -3.6], [10.4, 8.2]],
      vents: [[9.6, 9.4, -9.6, 2.2], [-9.4, -10.2, 9.6, -10.8]]
    };
  }
  if (templateName === 'mazeWing') {
    return {
      fuses: [[10.4, -1.6], [-10.4, 7.8]],
      vents: [[-7.2, -0.4, 7.2, -11.4], [7.2, 8.8, -7.2, -11.4]]
    };
  }
  // commandBridge (Boss)
  return {
    fuses: [[-10.0, 5.2], [10.0, -7.2]],
    vents: [[-9.6, 9.2, -9.6, -8.4], [9.6, 9.2, 9.6, -8.4]]
  };
}

// Distinct per-template patrol loops (Atrium Ring, Split Dual-Wing Crossings, Dogleg Sweeps, Core Watchpoints!)
function getTemplatePatrolRoutes(templateName) {
  if (templateName === 'atriumHub') {
    return [
      [{ x: -7.2, z: 3.4 }, { x: 7.2, z: 3.4 }, { x: 7.2, z: -7.4 }, { x: -7.2, z: -7.4 }], // Full Atrium Ring!
      [{ x: 7.2, z: -7.4 }, { x: -7.2, z: -7.4 }, { x: -7.2, z: 3.4 }, { x: 7.2, z: 3.4 }], // Counter-ring!
      [{ x: -10.6, z: 7.2 }, { x: -10.6, z: -10.4 }],
      [{ x: 10.6, z: -10.4 }, { x: 10.6, z: 7.2 }],
      [{ x: -5.4, z: -12.0 }, { x: 5.4, z: -12.0 }],
      [{ x: -8.6, z: 8.6 }, { x: 8.6, z: 8.6 }],
      [{ x: -6.4, z: -1.8 }, { x: -10.8, z: -1.8 }],
      [{ x: 6.4, z: -1.8 }, { x: 10.8, z: -1.8 }]
    ];
  }
  if (templateName === 'splitLabs') {
    return [
      [{ x: -9.8, z: 8.4 }, { x: -2.4, z: 8.4 }, { x: -2.4, z: -1.2 }, { x: -9.8, z: -1.2 }], // West Wing Loop
      [{ x: 9.8, z: 8.4 }, { x: 2.4, z: 8.4 }, { x: 2.4, z: -1.2 }, { x: 9.8, z: -1.2 }],    // East Wing Loop
      [{ x: -9.8, z: -5.6 }, { x: -2.4, z: -5.6 }, { x: -2.4, z: -12.0 }],                    // NW Lab Patrol
      [{ x: 9.8, z: -5.6 }, { x: 2.4, z: -5.6 }, { x: 2.4, z: -12.0 }],                       // NE Lab Patrol
      [{ x: -6.2, z: -12.2 }, { x: 6.2, z: -12.2 }],
      [{ x: -9.6, z: 4.4 }, { x: -9.6, z: -9.8 }],
      [{ x: 9.6, z: -9.8 }, { x: 9.6, z: 4.4 }],
      [{ x: -4.2, z: 3.4 }, { x: 4.2, z: 3.4 }]
    ];
  }
  if (templateName === 'lCorridor') {
    return [
      [{ x: -10.4, z: 8.2 }, { x: 9.6, z: 8.2 }],
      [{ x: 9.6, z: 2.2 }, { x: -10.4, z: 2.2 }],
      [{ x: -10.4, z: -4.4 }, { x: 9.6, z: -4.4 }],
      [{ x: 9.6, z: -11.4 }, { x: -10.4, z: -11.4 }],
      [{ x: 10.6, z: 8.0 }, { x: 10.6, z: -10.8 }],
      [{ x: -10.6, z: -10.8 }, { x: -10.6, z: 8.0 }],
      [{ x: -4.2, z: 2.2 }, { x: 4.2, z: -4.4 }],
      [{ x: 4.2, z: 2.2 }, { x: -4.2, z: -4.4 }]
    ];
  }
  if (templateName === 'mazeWing') {
    return [
      [{ x: -7.2, z: -0.4 }, { x: 7.2, z: -0.4 }, { x: 7.2, z: -9.2 }, { x: -7.2, z: -9.2 }], // Core Security Ring
      [{ x: -10.6, z: 6.2 }, { x: -2.2, z: 6.2 }, { x: -2.2, z: -1.6 }],
      [{ x: 10.6, z: 6.2 }, { x: 2.2, z: 6.2 }, { x: 2.2, z: -1.6 }],
      [{ x: -10.6, z: -4.6 }, { x: -10.6, z: -12.0 }, { x: -2.2, z: -12.0 }],
      [{ x: 10.6, z: -4.6 }, { x: 10.6, z: -12.0 }, { x: 2.2, z: -12.0 }],
      [{ x: -2.4, z: -3.2 }, { x: 2.4, z: -3.2 }], // Inner Core Watchers
      [{ x: -6.4, z: 8.8 }, { x: 6.4, z: 8.8 }],
      [{ x: -5.4, z: -12.2 }, { x: 5.4, z: -12.2 }]
    ];
  }
  return [
    [{ x: -9.2, z: 5.8 }, { x: 9.2, z: 5.8 }],
    [{ x: -9.4, z: -1.4 }, { x: 9.4, z: -1.4 }],
    [{ x: -10.2, z: -11.4 }, { x: -10.2, z: 4.8 }],
    [{ x: 10.2, z: -11.4 }, { x: 10.2, z: 4.8 }],
    [{ x: -5.4, z: -12.2 }, { x: 5.4, z: -12.2 }],
    [{ x: -4.2, z: -6.4 }, { x: 4.2, z: -6.4 }]
  ];
}

export function generateFloor(floorIndex, seed, contract = CONTRACTS[0]) {
  const c = contract || CONTRACTS[0];
  const diff = getDifficultyParams(c.number, floorIndex);
  const rng = makeRng(seed + floorIndex * 101 + c.number * 997);
  const missionKind = c.missions[floorIndex] || 'keycardCourier';
  const templateName = c.templates?.[floorIndex] || 'atriumHub';
  // Expanded multi-room footprints tuned for 3–4 minute stealth runs!
  const w = floorIndex === 5 ? 26.0 : 28.0;
  const d = 34.0;

  let obj, shortObj, brief, checklist;
  if (missionKind === 'keycardCourier') {
    obj = { type: 'keycardCourier', requiresCourierKeycard: true, targetHacks: 1, targetArtifacts: 1 };
    shortObj = 'KO COURIER · BYPASS ALARM · INTEL';
    brief = 'Intercept the gold Keycard Courier, swipe the keycard at the Alarm Mainframe, steal Intel, and extract.';
    checklist = ['KO Gold Keycard Courier for Keycard', 'Bypass Alarm Mainframe Terminal', 'Steal Intel & board EXIT LIFT'];
  } else if (missionKind === 'sniperOverwatch') {
    const item = c.biome === 'alien' ? 'STAR INTEL' : 'SECURITY INTEL';
    obj = { type: 'sniperOverwatch', targetArtifacts: 1, targetHacks: 0 };
    shortObj = 'JAM OVERWATCH · STEAL INTEL';
    brief = 'Evade elevated corner sniper beams, jam the Overwatch console (or flank snipers), grab Intel, and extract.';
    checklist = ['Jam Overwatch Console (or KO Snipers)', `Steal ${item}`, 'Board north EXIT LIFT'];
  } else if (missionKind === 'ghostHeist') {
    const item = c.biome === 'alien' ? 'STAR CORE' : 'VAULT ARTIFACT';
    obj = { type: 'ghostHeist', noKills: true, targetHacks: 1, targetArtifacts: 1 };
    shortObj = `GHOST HEIST · HACK + ${item}`;
    brief = `Zero kills allowed: bypass the Vault Terminal, steal the ${item}, and extract undetected.`;
    checklist = ['Bypass Vault Security Terminal', `Steal ${item} (No Kills)`, 'Extract via EXIT LIFT'];
  } else if (missionKind === 'hostageRescue') {
    const count = 2;
    const who = c.biome === 'alien' ? 'CREW' : 'CAPTIVES';
    obj = { type: 'hostageRescue', targetHacks: 1, targetRescues: count };
    shortObj = `UNLOCK CELLS · ESCORT ${count} ${who}`;
    brief = `Hack the detention lock, free ${count} ${who.toLowerCase()}, and escort them safely to the lift.`;
    checklist = ['Hack Detention Lock Console', `Free & escort ${count} ${who.toLowerCase()}`, 'Lead formation to EXIT LIFT'];
  } else if (missionKind === 'sabotageKeypad') {
    obj = { type: 'sabotage', miniGame: 'keypad', targetHacks: 1, targetArtifacts: 1 };
    shortObj = 'FIND PIN · UNLOCK · STEAL DATA';
    brief = 'Locate the 4-digit PIN note, unlock the keypad console, grab the encrypted data, and extract.';
    checklist = ['Locate 4-digit PIN note', 'Enter PIN at Security Keypad', 'Grab Encrypted Data & extract'];
  } else if (missionKind === 'sabotageAlien') {
    obj = { type: 'sabotage', miniGame: 'conduit', targetHacks: 2, targetArtifacts: 1 };
    shortObj = 'ALIGN 2 CONDUITS · STEAL SHARD';
    brief = 'Overload both alien conduits across the wings, seize the Star Shard, and board the lift.';
    checklist = ['Align 2 Alien Energy Conduits', 'Seize the Star Shard', 'Extract via north EXIT LIFT'];
  } else if (missionKind === 'assassination') {
    obj = { type: 'assassination', targetHacks: 1, targetVIPs: 1 };
    shortObj = 'HACK INTEL · ELIMINATE VIP';
    brief = 'Breach the security terminal, neutralize the marked VIP Target, and escape through the lift.';
    checklist = ['Breach Security Terminal', 'Eliminate VIP Target', 'Extract via north EXIT LIFT'];
  } else if (missionKind === 'speedExtraction') {
    const limit = Math.max(125, 165 - c.number * 8);
    obj = { type: 'speedExtraction', targetHacks: 1, targetArtifacts: 1, timeLimit: limit };
    shortObj = `BREACH + GRAB CORE · ${limit}S`;
    brief = `Breach the security console, grab the encrypted core, and extract within ${limit}s.`;
    checklist = ['Disable Lockdown Terminal', 'Grab encrypted Data Core', `Board EXIT LIFT within ${limit}s`];
  } else {
    const relays = 2;
    obj = { type: 'boss', targetRelays: relays };
    shortObj = `BREAK 2 RELAYS · DEFEAT ${c.bossName.toUpperCase()}`;
    brief = `Disable both flank Power Relays, defeat ${c.bossName} in the North Sanctum, and extract!`;
    checklist = ['Disable 2 Wing Power Relays', `Defeat ${c.bossName}`, 'Board north EXIT LIFT'];
  }

  const b = new FloorBuilder(floorIndex, w, d, obj, shortObj, brief, checklist, c, diff, templateName);
  buildRoomTemplate(b, templateName);

  // CRITICAL: Build single-source-of-truth WalkableGrid BEFORE placing any interactive actors or guards!
  b.finalizeWalkableGrid();

  // Place Distinct Per-Template Utilities (Breaker Boxes + Vent/Warp Pairs strictly spaced >=3u from lockers!)
  const utils = getTemplateUtilities(templateName);
  for (const [fx, fz] of utils.fuses) b.addFuseBox(fx, fz);
  for (const [ax, az, bx, bz] of utils.vents) b.addVentPair(ax, az, bx, bz);

  // Place Chained Multi-Room Objectives (Distinct mini-game per mission role: Mainframe = Matrix, Overwatch = Signal Jammer!)
  const code4 = `${1 + Math.floor(rng() * 8)}${Math.floor(rng() * 10)}${Math.floor(rng() * 10)}${1 + Math.floor(rng() * 8)}`;
  if (obj.type === 'keycardCourier') {
    b.addSabotageTerminal(8.8, -5.6, 'matrix', code4, false, false, true); // Alarm Mainframe: Keycard + Orthogonal Key-Routing Matrix!
    b.addArtifact(0, -12.6);
  } else if (obj.type === 'sniperOverwatch') {
    b.addSabotageTerminal(-9.4, -1.6, 'jammer', code4, false, true); // Overwatch Console: Distinct Directional Signal-Jammer!
    b.addArtifact(0, -12.4);
  } else if (obj.type === 'ghostHeist' || obj.type === 'speedExtraction') {
    b.addSabotageTerminal(templateName === 'lCorridor' ? 8.8 : -9.2, -3.2, c.biome === 'alien' ? 'conduit' : 'matrix', code4, false);
    b.addArtifact(0, -12.4);
  } else if (obj.type === 'hostageRescue') {
    b.addSabotageTerminal(-8.8, 2.2, c.biome === 'alien' ? 'conduit' : 'matrix', code4, false);
    b.addHostage(-9.4, -10.2);
    b.addHostage(9.4, -10.4);
  } else if (obj.type === 'sabotage') {
    if (obj.miniGame === 'keypad') {
      b.addPasscodeNote(-9.6, 5.2, code4);
      b.addSabotageTerminal(9.4, -6.2, 'keypad', code4, false);
    } else {
      b.addSabotageTerminal(-9.2, -4.6, obj.miniGame, code4, false);
      b.addSabotageTerminal(9.2, -6.8, obj.miniGame, code4, false);
    }
    b.addArtifact(0, -12.6);
  } else if (obj.type === 'assassination') {
    b.addSabotageTerminal(8.8, -2.6, 'jammer', code4, false);
  } else if (obj.type === 'boss') {
    b.addSabotageTerminal(-9.4, -3.2, c.biome === 'alien' ? 'conduit' : 'matrix', code4, true);
    b.addSabotageTerminal(9.4, -3.2, c.biome === 'alien' ? 'conduit' : 'jammer', code4, true);
  }

  // Place Biome-Whitelisted Enemies on Template-Specific WalkableGrid-Validated Patrol Loops!
  const allowed = b.registry.allowedEnemies;
  const patrolRoutes = getTemplatePatrolRoutes(templateName);

  if (obj.type === 'boss') {
    // Boss positioned deep in the Northern Sanctum behind the z=2.6 buffer bulkhead!
    b.addEnemy('bossWarden', [
      { x: 0, z: -12.4 },
      { x: -7.6, z: -10.8 },
      { x: 7.6, z: -10.8 },
      { x: 0, z: -8.6 }
    ]);
    b.addEnemy('patrolGuard', patrolRoutes[0]);
    b.addEnemy('shieldGuard', patrolRoutes[1]);
    if (allowed.includes('detectorDrone')) b.addEnemy('detectorDrone', patrolRoutes[5]);
    else b.addEnemy('soundSensorGuard', patrolRoutes[5]);
  } else {
    const baseCount = Math.min(8, 5 + Math.floor(diff.extraGuards * 0.75));
    const pool = ['patrolGuard', 'shieldGuard', 'soundSensorGuard'];
    if (allowed.includes('detectorDrone')) pool.push('detectorDrone');
    if (allowed.includes('eliteTracker')) pool.push('eliteTracker');

    for (let i = 0; i < baseCount; i++) {
      const arch = i === 0 ? 'patrolGuard' : pool[(i + floorIndex) % pool.length];
      const isCourier = obj.type === 'keycardCourier' && i === 1;
      const pauseBeatDur = (i % 3 === 2) ? 0.55 : 0; // Staggered brief watchpoint beats on every 3rd guard
      b.addEnemy(
        isCourier ? 'patrolGuard' : arch,
        patrolRoutes[i % patrolRoutes.length],
        isCourier ? { isKeycardCourier: true, speed: 2.55 } : { pauseBeatDur }
      );
    }
    if (obj.type === 'sniperOverwatch') {
      // Dedicated Elevated Corner Overwatch Snipers sweeping opposite diagonal sightlines!
      b.addEnemy('laserSniper', [{ x: -10.6, z: -12.4 }], { yaw: Math.PI - 0.42, visionRange: 16.5, sweepArc: 0.95, isOverwatchSniper: true });
      b.addEnemy('laserSniper', [{ x: 10.6, z: -12.4 }], { yaw: Math.PI + 0.42, visionRange: 16.5, sweepArc: 0.95, isOverwatchSniper: true });
    } else if (allowed.includes('laserSniper') && floorIndex >= 2) {
      // Single elevated corner sniper watchpoint on higher non-Overwatch floors
      const sx = floorIndex % 2 === 0 ? 10.6 : -10.6;
      b.addEnemy('laserSniper', [{ x: sx, z: -12.2 }], { yaw: Math.PI + (sx > 0 ? 0.35 : -0.35), visionRange: 14.2, sweepArc: 0.85 });
    }
    if (obj.type === 'assassination') {
      b.addEnemy('vipTarget', [{ x: 0, z: -12.0 }, { x: 5.2, z: -12.0 }, { x: -5.2, z: -12.0 }]);
    }
  }

  return b.build();
}
