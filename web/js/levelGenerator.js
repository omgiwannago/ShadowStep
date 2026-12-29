import * as THREE from '../vendor/three.module.min.js';
import { CONTRACTS, getDifficultyParams } from './gameData.js';
import {
  biomeFloorMaterial,
  concreteWallMaterial,
  glassPartitionMaterial,
  metalGrateMaterial,
  silentCarpetMaterial,
  walnutWoodMaterial,
  serverRackFrontMaterial,
  metalMaterial,
  glowingMaterial,
  clayMaterial,
  computerScreenMaterial,
  keyboardMaterial,
  fuseWarningSignMaterial,
  liftHeaderMaterial,
  makePasscodeNoteMaterial,
  makeFloatingLabel
} from './textures.js';
import {
  makeBeveledBoxGeo,
  makeEmissiveHaloSprite,
  makeContactShadow
} from './sculptedMeshes.js';
import { makeEnemyRig, makeHostageRig } from './clayCharacters.js';

export const CONE_SEGMENTS = 28;

function makeDynamicVisionCone(range, halfAngle, colorHex = 0xffe566, opacity = 0.44) {
  const positions = new Float32Array((CONE_SEGMENTS + 2) * 3);
  positions[0] = 0; positions[1] = 0.07; positions[2] = 0;
  const indices = [];
  for (let i = 0; i <= CONE_SEGMENTS; i++) {
    const a = -halfAngle + (2 * halfAngle) * (i / CONE_SEGMENTS);
    const idx = (i + 1) * 3;
    positions[idx] = Math.sin(a) * range;
    positions[idx + 1] = 0.07;
    positions[idx + 2] = -Math.cos(a) * range;
  }
  for (let i = 1; i <= CONE_SEGMENTS; i++) indices.push(0, i + 1, i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  return { mesh, geo, mat };
}

class FloorBuilder {
  constructor(floorIndex, width, depth, objective, missionBrief, checklist, contract, diff) {
    this.floorIndex = floorIndex;
    this.contract = contract || CONTRACTS[0];
    this.biome = this.contract.biome;
    this.diff = diff;
    this.zone = this.contract.zones[floorIndex] || this.contract.zones[1];
    this.width = width;
    this.depth = depth;
    this.objective = objective;
    this.missionBrief = missionBrief;
    this.checklist = checklist;

    this.root = new THREE.Group();
    this.walls = [];
    this.metalGrates = [];
    this.silentCarpets = [];
    this.hidingSpots = [];
    this.bushes = [];
    this.coins = [];
    this.enemies = [];
    this.fuseBoxes = [];
    this.airVents = [];
    this.terminals = [];
    this.hostages = [];
    this.artifacts = [];
    this.passcodeNotes = [];
    this.laserGrids = [];
    this.steamVents = [];
    this.conveyors = [];
    this.tractorGrids = [];
    this.lowGravZones = [];
    this.bioSpores = [];
    this.energyPylons = [];
    this.trapVines = [];
    this.poolLights = [];

    // Nocturnal Architectural Diorama Floor Slab
    const floorTint = this.contract.floorTints[floorIndex] || 0x263242;
    const floorMesh = new THREE.Mesh(
      makeBeveledBoxGeo(width, 0.36, depth, 0.08),
      biomeFloorMaterial(this.biome, Math.max(4, Math.round(width / 2.6)), Math.max(4, Math.round(depth / 2.6)), floorTint)
    );
    floorMesh.position.y = -0.18;
    floorMesh.receiveShadow = true;
    this.root.add(floorMesh);

    const plinth = new THREE.Mesh(
      makeBeveledBoxGeo(width + 0.5, 0.58, depth + 0.5, 0.10),
      clayMaterial(this.contract.plinthHex || 0x0f1624, 0.85, 0.15)
    );
    plinth.position.y = -0.60;
    this.root.add(plinth);

    // Contract 5 Orbiter-X Deep-Space Glass Starfield Deck rim!
    if (this.biome === 'alien') {
      const starGeo = new THREE.BufferGeometry();
      const verts = [];
      for (let i = 0; i < 160; i++) {
        verts.push((Math.random() - 0.5) * 65, -2.5 - Math.random() * 8, (Math.random() - 0.5) * 65);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc9b8ff, size: 0.24, transparent: true, opacity: 0.85 }));
      this.root.add(stars);
    }

    // Localized Overhead Nocturnal Light Pools (replaces flat daytime lighting!)
    const poolColor = this.contract.accentHex;
    for (const [lx, lz] of [[0, depth * 0.25], [0, -depth * 0.25]]) {
      const pt = new THREE.PointLight(poolColor, 3.8, 17, 1.5);
      pt.position.set(lx, 5.4, lz);
      this.root.add(pt);
      this.poolLights.push(pt);
    }
  }

  addPerimeterWalls() {
    const h = 2.45, t = 0.60;
    const hw = this.width / 2, hd = this.depth / 2;
    this.addSolidWall([-hw - t / 2, 0], [t, h, this.depth + t * 2]);
    this.addSolidWall([hw + t / 2, 0], [t, h, this.depth + t * 2]);
    this.addSolidWall([0, hd + t / 2], [this.width + t * 2, h, t]);
    const sideLen = (this.width - 3.6) / 2;
    this.addSolidWall([-hw + sideLen / 2, -hd - t / 2], [sideLen, h, t]);
    this.addSolidWall([hw - sideLen / 2, -hd - t / 2], [sideLen, h, t]);
  }

  addSolidWall([cx, cz], [sx, sy, sz]) {
    const mat = concreteWallMaterial(Math.max(1, Math.round(Math.max(sx, sz) / 3)), 1, this.contract.wallTint, this.biome);
    const mesh = new THREE.Mesh(makeBeveledBoxGeo(sx, sy, sz, 0.06), mat);
    mesh.position.set(cx, sy / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    const trim = new THREE.Mesh(
      makeBeveledBoxGeo(sx + 0.04, 0.06, sz + 0.04, 0.02),
      this.biome === 'alien' ? glowingMaterial(this.contract.accentHex, 0.65) : metalMaterial(0x1f2836)
    );
    trim.position.set(cx, sy + 0.03, cz);
    this.root.add(trim);

    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
  }

  addGlassPartition([cx, cz], [sx, sy, sz]) {
    const tint = this.biome === 'alien' ? 0xc04dff : 0x56b4f5;
    const g = new THREE.Mesh(makeBeveledBoxGeo(sx, sy, sz, 0.03), glassPartitionMaterial(tint));
    g.position.set(cx, sy / 2, cz);
    const frameMat = metalMaterial(this.biome === 'alien' ? 0x261a47 : 0x2b3648, 0.28, 0.80);
    const topBar = new THREE.Mesh(makeBeveledBoxGeo(sx + 0.06, 0.09, sz + 0.12, 0.03), frameMat);
    topBar.position.set(cx, sy + 0.03, cz);
    const botBar = new THREE.Mesh(makeBeveledBoxGeo(sx + 0.06, 0.12, sz + 0.14, 0.03), frameMat);
    botBar.position.set(cx, 0.06, cz);
    this.root.add(g, topBar, botBar);

    const colX = Math.max(sx, 0.48), colZ = Math.max(sz, 0.48);
    this.walls.push({ minX: cx - colX / 2, maxX: cx + colX / 2, minZ: cz - colZ / 2, maxZ: cz + colZ / 2, blocksVision: false, isGlass: true, active: true });
  }

  // Biome-Specific Sculpted Cover Prop (Desks / Bamboo Groves / Science Tables / Refinery Machinery / Cryo-Pods!)
  addBiomeCover([cx, cz], [sx, sy, sz], variant = 0) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.add(makeContactShadow(sx * 0.56, sz * 0.56, 0.52));

    if (this.biome === 'alien') {
      // Translucent Glowing Cryo-Stasis Pod / Bio-Tank!
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.88, 0.34, 16), metalMaterial(0x1b1433, 0.26, 0.85));
      base.position.y = 0.17;
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 1.82, 18), glassPartitionMaterial(variant % 2 === 0 ? 0x38f2ff : 0x4dff88));
      tank.position.y = 1.15;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.45, 12), glowingMaterial(variant % 2 === 0 ? 0xc04dff : 0x4dff88, 0.65));
      core.position.y = 1.15;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.26, 16), metalMaterial(0x1b1433));
      cap.position.y = 2.15;
      const halo = makeEmissiveHaloSprite(variant % 2 === 0 ? 0xc04dff : 0x4dff88, 2.2, 0.35);
      halo.position.y = 1.25;
      g.add(base, tank, core, cap, halo);
      this.root.add(g);
      this.walls.push({ minX: cx - 0.88, maxX: cx + 0.88, minZ: cz - 0.88, maxZ: cz + 0.88, blocksVision: true, isGlass: false, active: true });
      return;
    }

    if (this.biome === 'jungle') {
      if (variant % 2 === 0) {
        // Sculpted Mossy Stone Temple Pillar / Ancient Statue
        const base = new THREE.Mesh(makeBeveledBoxGeo(sx, sy * 0.25, sz, 0.08), clayMaterial(0x2e3b32, 0.86));
        base.position.y = sy * 0.125;
        const shaft = new THREE.Mesh(makeBeveledBoxGeo(sx * 0.74, sy * 0.72, sz * 0.74, 0.10), clayMaterial(0x3a4a3f, 0.84));
        shaft.position.y = sy * 0.60;
        const rune = new THREE.Mesh(makeBeveledBoxGeo(sx * 0.78, 0.14, sz * 0.78, 0.03), glowingMaterial(0x4cf59e, 0.75));
        rune.position.y = sy * 0.78;
        g.add(base, shaft, rune);
      } else {
        // Hollow Sculpted Bamboo Grove Cluster
        const stalkMat = clayMaterial(0x2d6a45, 0.52);
        const nodeMat = clayMaterial(0x499463, 0.48);
        for (let i = 0; i < 6; i++) {
          const ox = (i % 3 - 1) * (sx * 0.28);
          const oz = (Math.floor(i / 3) - 0.5) * (sz * 0.44);
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.6 + (i % 2) * 0.4, 10), stalkMat);
          stalk.position.set(ox, 1.35, oz);
          stalk.castShadow = true;
          const joint = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 6, 12), nodeMat);
          joint.rotation.x = Math.PI / 2; joint.position.set(ox, 1.1, oz);
          g.add(stalk, joint);
        }
      }
      this.root.add(g);
      this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
      return;
    }

    if (this.biome === 'industrial') {
      // Heavy Refinery Machinery / Beveled Cargo Crate + Steam Pipes
      const body = new THREE.Mesh(makeBeveledBoxGeo(sx, sy, sz, 0.09), metalMaterial(0x3a2e2b, 0.46, 0.74));
      body.position.y = sy / 2; body.castShadow = true;
      const band = new THREE.Mesh(makeBeveledBoxGeo(sx + 0.04, 0.14, sz + 0.04, 0.03), clayMaterial(0xd97706, 0.55));
      band.position.y = sy * 0.72;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, sy + 0.45, 12), metalMaterial(0x524642, 0.35, 0.82));
      pipe.position.set(sx * 0.32, (sy + 0.45) / 2, 0);
      g.add(body, band, pipe);
      this.root.add(g);
      this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
      return;
    }

    if (this.biome === 'academy') {
      // Science Lab Workstation / Glowing Vending Machine / Trophy Display Case
      const base = new THREE.Mesh(makeBeveledBoxGeo(sx, sy, sz, 0.07), variant % 2 === 0 ? walnutWoodMaterial() : metalMaterial(0x283044, 0.35, 0.65));
      base.position.y = sy / 2; base.castShadow = true;
      const top = new THREE.Mesh(makeBeveledBoxGeo(sx + 0.10, 0.09, sz + 0.10, 0.03), clayMaterial(0x1f2636, 0.40, 0.3));
      top.position.y = sy + 0.04;
      const glowPanel = new THREE.Mesh(makeBeveledBoxGeo(sx * 0.65, sy * 0.45, 0.06, 0.02), glowingMaterial(variant % 2 === 0 ? 0x38e8ff : 0xffd166, 0.78));
      glowPanel.position.set(0, sy * 0.58, sz * 0.50);
      g.add(base, top, glowPanel);
      this.root.add(g);
      this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
      return;
    }

    // Default Biome 1: Beveled Modern Office Desk / Server Rack with Emissive Monitors & Metallic Trim!
    if (variant % 2 === 1) {
      const rack = new THREE.Mesh(makeBeveledBoxGeo(sx, 2.35, sz, 0.08), metalMaterial(0x1b2330, 0.32, 0.78));
      rack.position.y = 1.175; rack.castShadow = true;
      const front = new THREE.Mesh(new THREE.PlaneGeometry(sx - 0.18, 2.15), serverRackFrontMaterial(this.biome));
      front.position.set(0, 1.18, sz / 2 + 0.02);
      const back = front.clone(); back.position.z = -sz / 2 - 0.02; back.rotation.y = Math.PI;
      g.add(rack, front, back);
      this.root.add(g);
      this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
      return;
    }
    const base = new THREE.Mesh(makeBeveledBoxGeo(sx, sy, sz, 0.08), walnutWoodMaterial());
    base.position.y = sy / 2; base.castShadow = true;
    const top = new THREE.Mesh(makeBeveledBoxGeo(sx + 0.12, 0.10, sz + 0.12, 0.035), metalMaterial(0x2d3748, 0.36, 0.48));
    top.position.y = sy + 0.05;
    const mon = new THREE.Mesh(makeBeveledBoxGeo(0.92, 0.52, 0.07, 0.025), metalMaterial(0x161c26));
    mon.position.set(0, sy + 0.48, -0.08);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.40), glowingMaterial(0x1e6091, 0.92));
    scr.position.set(0, sy + 0.48, -0.04);
    const kb = new THREE.Mesh(makeBeveledBoxGeo(0.56, 0.04, 0.22, 0.012), keyboardMaterial());
    kb.position.set(0, sy + 0.12, 0.24);
    g.add(base, top, mon, scr, kb);
    this.root.add(g);
    this.walls.push({ minX: cx - sx / 2 - 0.06, maxX: cx + sx / 2 + 0.06, minZ: cz - sz / 2 - 0.06, maxZ: cz + sz / 2 + 0.06, blocksVision: true, isGlass: false, active: true });
  }

  // Hiding Locker / Cryo-Alcove (Full concealment when ducking inside!)
  addHideLocker([cx, cz], facing = 'south') {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const rotMap = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 };
    g.rotation.y = rotMap[facing] || 0;

    const cabMat = metalMaterial(this.biome === 'alien' ? 0x20153d : 0x2a3648, 0.35, 0.72);
    const doorMat = metalMaterial(this.biome === 'alien' ? 0x332261 : 0x3b4c63, 0.30, 0.76);
    const back = new THREE.Mesh(makeBeveledBoxGeo(1.48, 2.24, 0.16, 0.04), cabMat);
    back.position.set(0, 1.12, -0.52);
    const left = new THREE.Mesh(makeBeveledBoxGeo(0.16, 2.24, 1.12, 0.04), cabMat);
    left.position.set(-0.68, 1.12, 0);
    const right = new THREE.Mesh(makeBeveledBoxGeo(0.16, 2.24, 1.12, 0.04), cabMat);
    right.position.set(0.68, 1.12, 0);
    const top = new THREE.Mesh(makeBeveledBoxGeo(1.52, 0.16, 1.16, 0.04), cabMat);
    top.position.set(0, 2.26, 0);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.62, 1.10, 0.56);
    doorPivot.rotation.y = -1.12;
    const doorPanel = new THREE.Mesh(makeBeveledBoxGeo(1.24, 2.12, 0.07, 0.02), doorMat);
    doorPanel.position.set(0.62, 0, 0);
    const trim = new THREE.Mesh(makeBeveledBoxGeo(0.10, 0.32, 0.09, 0.02), glowingMaterial(this.contract.accentHex, 0.85));
    trim.position.set(1.10, 0.04, 0.02);
    doorPivot.add(doorPanel, trim);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.84, 24), glowingMaterial(0x4cf5a6, 0.45));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.04, 0.32);

    g.add(back, left, right, top, doorPivot, ring);
    this.root.add(g);

    const dir = { south: [0, 1], north: [0, -1], east: [1, 0], west: [-1, 0] }[facing] || [0, 1];
    this.hidingSpots.push({
      x: cx + dir[0] * 0.45,
      z: cz + dir[1] * 0.45,
      insideX: cx,
      insideZ: cz,
      exitX: cx + dir[0] * 1.15,
      exitZ: cz + dir[1] * 1.15,
      radius: 1.02,
      ring,
      doorPivot,
      doorAngle: -1.12
    });
  }

  // Soft Foliage Bush Cover (Jungle biome — hides player when crouching, rustles for Elite Trackers!)
  addBushCover([cx, cz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const mat = clayMaterial(0x1e4d30, 0.86);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), mat);
      tuft.position.set(Math.cos(a) * 0.36, 0.45, Math.sin(a) * 0.36);
      tuft.scale.set(1.15, 0.78, 1.15);
      g.add(tuft);
    }
    this.root.add(g);
    this.bushes.push({ x: cx, z: cz, radius: 1.15, node: g, disturbedTimer: 0 });
  }

  addMetalGrate([cx, cz], w, d) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), metalGrateMaterial(Math.max(1, Math.round(w / 1.5)), Math.max(1, Math.round(d / 1.5)), this.biome));
    m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.024, cz);
    this.root.add(m);
    this.metalGrates.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, isAlloy: this.biome === 'alien' });
  }

  addSilentCarpet([cx, cz], w, d) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), silentCarpetMaterial(Math.max(1, Math.round(w / 1.5)), Math.max(1, Math.round(d / 1.5)), this.biome));
    m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.022, cz);
    this.root.add(m);
    this.silentCarpets.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  // Contract 4 Moving Conveyor Belt!
  addConveyorBelt([cx, cz], w, d, dirX = 1, dirZ = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), metalGrateMaterial(3, 1, 'industrial'));
    m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.028, cz);
    const arrow = makeFloatingLabel(dirX > 0 ? '▶▶▶' : '◀◀◀', 'rgba(42,24,8,0.8)', '#ff9f43', '#ff7b38');
    arrow.scale.set(1.2, 0.34, 1); arrow.position.set(cx, 0.55, cz);
    this.root.add(m, arrow);
    this.conveyors.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, vx: dirX * 2.6, vz: dirZ * 2.6 });
  }

  // Contract 4 Hot Steam Vent / Contract 5 Cryo-Pod Steam Leak (Ice skill freezes it into solid cover!)
  addSteamVent([cx, cz], isCryo = false) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 0.24, 12), metalMaterial(0x3a4659));
    nozzle.position.y = 0.12;
    const steamMat = glowingMaterial(isCryo ? 0x7df3ff : 0xe2e8f0, 0.34);
    const steamCloud = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 2.2, 12), steamMat);
    steamCloud.position.y = 1.15;
    const iceBlock = new THREE.Mesh(makeBeveledBoxGeo(1.35, 2.1, 1.35, 0.12), glowingMaterial(0x7df3ff, 0.65));
    iceBlock.position.y = 1.05;
    iceBlock.visible = false;
    g.add(nozzle, steamCloud, iceBlock);
    this.root.add(g);

    const wallCol = { minX: cx - 0.72, maxX: cx + 0.72, minZ: cz - 0.72, maxZ: cz + 0.72, blocksVision: true, isGlass: false, active: false };
    this.walls.push(wallCol);
    this.steamVents.push({ x: cx, z: cz, isCryo, steamCloud, iceBlock, wallCol, frozenRem: 0, cycle: 4.6, phase: Math.random() * 4.6, active: true });
  }

  // Contract 5 Orbiter-X Hovering Alien Energy Pylon (Thunder Chain Arc jumps across these!)
  addEnergyPylon([cx, cz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.22, 6), metalMaterial(0x1b1433));
    base.position.y = 0.11;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), glowingMaterial(0x4dff88, 0.90));
    crystal.position.y = 1.35;
    const halo = makeEmissiveHaloSprite(0x4dff88, 2.2, 0.52);
    halo.position.y = 1.35;
    g.add(base, crystal, halo);
    this.root.add(g);
    this.walls.push({ minX: cx - 0.52, maxX: cx + 0.52, minZ: cz - 0.52, maxZ: cz + 0.52, blocksVision: false, isGlass: false, active: true });
    this.energyPylons.push({ x: cx, z: cz, crystal, halo, cooldown: 0 });
  }

  // Contract 5 Sweep-Beam Tractor Grid (pulls player toward center!)
  addTractorGrid([cx, cz], radius = 2.6) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.10, radius, 28), glowingMaterial(0xc04dff, 0.78));
    ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.05, cz);
    const core = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.45, 20), glowingMaterial(0xc04dff, 0.22));
    core.rotation.x = -Math.PI / 2; core.position.set(cx, 0.04, cz);
    this.root.add(ring, core);
    this.tractorGrids.push({ x: cx, z: cz, radius, ring, core });
  }

  // Contract 5 Low-Gravity Zone (silent floating steps + longer dash carry!)
  addLowGravZone([cx, cz], w, d) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, d), glowingMaterial(0x38f2ff, 0.14));
    plate.rotation.x = -Math.PI / 2; plate.position.set(cx, 0.032, cz);
    const lbl = makeFloatingLabel('🌌 LOW-G ZONE', 'rgba(12,18,38,0.85)', '#7df3ff', '#38f2ff');
    lbl.scale.set(1.45, 0.38, 1); lbl.position.set(cx, 0.7, cz);
    this.root.add(plate, lbl);
    this.lowGravZones.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  // Contract 5 Bio-Motion Spores (pulse alien alert if player runs fast through them!)
  addBioSpore([cx, cz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), glowingMaterial(0x4dff88, 0.78));
    orb.position.y = 0.78;
    const halo = makeEmissiveHaloSprite(0x4dff88, 1.5, 0.45);
    halo.position.y = 0.78;
    g.add(orb, halo);
    this.root.add(g);
    this.bioSpores.push({ x: cx, z: cz, orb, cooldown: 0 });
  }

  // Contract 2 Spiked Trap Vine
  addTrapVine([cx, cz]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.92, 16), glowingMaterial(0xff5252, 0.72));
    ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.04, cz);
    const spikes = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 6), clayMaterial(0x4d7c42, 0.7));
    spikes.position.set(cx, 0.27, cz);
    this.root.add(ring, spikes);
    this.trapVines.push({ x: cx, z: cz, radius: 0.95, cooldown: 0 });
  }

  addCoinLine(coords, value = 35) {
    const mat = metalMaterial(0xffd43b, 0.20, 0.90);
    for (const [x, z] of coords) {
      const g = new THREE.Group();
      g.position.set(x, 0.45, z);
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 16), mat);
      coin.rotation.x = Math.PI / 2;
      const halo = makeEmissiveHaloSprite(0xffd43b, 0.95, 0.36);
      g.add(coin, halo);
      this.root.add(g);
      this.coins.push({ x, z, value, mesh: g, collected: false });
    }
  }

  addFuseBox([x, z], canRecharge = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const box = new THREE.Mesh(makeBeveledBoxGeo(0.86, 1.32, 0.54, 0.06), metalMaterial(0x283242, 0.35, 0.75));
    box.position.y = 0.66; box.castShadow = true;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), fuseWarningSignMaterial(false));
    sign.position.set(0, 0.80, 0.28);
    const signB = sign.clone(); signB.position.z = -0.28; signB.rotation.y = Math.PI;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 8, 24), glowingMaterial(0xffd647, 0.82));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.04;
    const halo = makeEmissiveHaloSprite(0xffd647, 1.4, 0.42);
    halo.position.y = 1.1;
    const label = makeFloatingLabel('⚡ FUSE BOX', 'rgba(38,26,8,0.92)', '#ffe066', '#f59e0b');
    label.position.set(0, 2.35, 0);
    g.add(box, sign, signB, ring, halo, label);
    this.root.add(g);
    this.walls.push({ minX: x - 0.50, maxX: x + 0.50, minZ: z - 0.34, maxZ: z + 0.34, blocksVision: true, isGlass: false, active: true });
    this.fuseBoxes.push({ x, z, signs: [sign, signB], ring, label, triggered: false, canRecharge, rechargeTimer: 0 });
  }

  addAirVentPair([ax, az], [bx, bz], idA, idB) {
    const isWarp = this.biome === 'alien';
    const col = isWarp ? 0xc04dff : 0x38e8ff;
    const makeOne = (x, z, id, linkedId) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const frame = new THREE.Mesh(makeBeveledBoxGeo(1.28, 0.10, 1.28, 0.04), metalMaterial(isWarp ? 0x261847 : 0x2d3a4b));
      frame.position.y = 0.05;
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.042, 8, 24), glowingMaterial(col, 0.88));
      glow.rotation.x = Math.PI / 2; glow.position.y = 0.10;
      const halo = makeEmissiveHaloSprite(col, 1.6, 0.38);
      halo.position.y = 0.25;
      const lbl = makeFloatingLabel(isWarp ? '🌀 WARP PAD' : '💨 AIR VENT', 'rgba(10,18,34,0.90)', isWarp ? '#e879f9' : '#7df3ff', isWarp ? '#c04dff' : '#38e8ff');
      lbl.scale.set(1.5, 0.40, 1); lbl.position.set(0, 1.15, 0);
      g.add(frame, glow, halo, lbl);
      this.root.add(g);
      this.airVents.push({ id, linkedId, x, z, glow, isWarp });
    };
    makeOne(ax, az, idA, idB);
    makeOne(bx, bz, idB, idA);
  }

  addTerminal([x, z], opts = {}) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(makeBeveledBoxGeo(1.16, 1.08, 0.84, 0.08), metalMaterial(this.biome === 'alien' ? 0x1e153d : 0x253042, 0.32, 0.72));
    body.position.y = 0.54; body.castShadow = true;
    const hood = new THREE.Mesh(makeBeveledBoxGeo(1.08, 0.78, 0.52, 0.07), metalMaterial(0x161c28));
    hood.position.set(0, 1.46, -0.04);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.90, 0.58), computerScreenMaterial(false));
    scr.position.set(0, 1.46, 0.24);
    const scrB = scr.clone(); scrB.position.z = -0.32; scrB.rotation.y = Math.PI;
    const ringCol = opts.isDisruptor ? 0xc04dff : (opts.miniGame ? 0xff9f43 : 0x38e8ff);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.052, 8, 30), glowingMaterial(ringCol, 0.86));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
    const halo = makeEmissiveHaloSprite(ringCol, 1.8, 0.42);
    halo.position.y = 1.46;
    const label = makeFloatingLabel(opts.label || '💻 HACK', opts.labelBg || 'rgba(8,22,38,0.94)', opts.labelColor || '#63f0ff', opts.labelBorder || '#38e8ff');
    label.position.set(0, 2.55, 0);
    g.add(body, hood, scr, scrB, ring, halo, label);
    this.root.add(g);
    this.walls.push({ minX: x - 0.62, maxX: x + 0.62, minZ: z - 0.48, maxZ: z + 0.52, blocksVision: true, isGlass: false, active: true });
    this.terminals.push({
      x, z,
      screens: [scr, scrB],
      ring, label,
      progress: 0,
      hacked: false,
      isDisruptor: Boolean(opts.isDisruptor),
      miniGame: opts.miniGame || null, // 'wire' | 'keypad' | 'conduit' | null
      passcode: opts.passcode || null,
      rechargeTimer: 0
    });
  }

  // Environmental Password Hunt: Glowing in-world whiteboard/desk note displaying the 4-digit PIN!
  addPasscodeNote([x, z], code4) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const stand = new THREE.Mesh(makeBeveledBoxGeo(1.18, 1.38, 0.16, 0.04), metalMaterial(0x283242));
    stand.position.y = 0.95;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.54), makePasscodeNoteMaterial(code4));
    board.position.set(0, 1.24, 0.10);
    const boardB = board.clone(); boardB.position.z = -0.10; boardB.rotation.y = Math.PI;
    const halo = makeEmissiveHaloSprite(0xffd647, 1.7, 0.44);
    halo.position.y = 1.25;
    const lbl = makeFloatingLabel(`🔑 PIN: ${code4}`, 'rgba(38,28,6,0.95)', '#ffe066', '#ffd647');
    lbl.scale.set(1.65, 0.44, 1); lbl.position.set(0, 2.20, 0);
    g.add(stand, board, boardB, halo, lbl);
    this.root.add(g);
    this.passcodeNotes.push({ x, z, code4, discovered: false, label: lbl });
  }

  // Ghost Heist / Speed Extraction Target Artifact (or Star Core in Contract 5!)
  addArtifact([x, z], title = 'KEYCARD ARTIFACT') {
    const isStarCore = this.biome === 'alien';
    const col = isStarCore ? 0x4dff88 : 0xffd647;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const ped = new THREE.Mesh(makeBeveledBoxGeo(1.10, 0.96, 1.10, 0.08), metalMaterial(0x1b2333, 0.28, 0.78));
    ped.position.y = 0.48;
    const caseGlass = new THREE.Mesh(makeBeveledBoxGeo(0.92, 0.92, 0.92, 0.05), glassPartitionMaterial(col));
    caseGlass.position.y = 1.42;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowingMaterial(col));
    gem.position.y = 1.42;
    const halo = makeEmissiveHaloSprite(col, 2.3, 0.65);
    halo.position.y = 1.42;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.052, 8, 28), glowingMaterial(col, 0.88));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
    const label = makeFloatingLabel(isStarCore ? '⭐ STAR CORE' : `💎 ${title}`, 'rgba(34,24,6,0.95)', isStarCore ? '#4dff88' : '#ffe066', isStarCore ? '#4dff88' : '#ffd647');
    label.position.set(0, 2.55, 0);
    g.add(ped, caseGlass, gem, halo, ring, label);
    this.root.add(g);
    this.walls.push({ minX: x - 0.56, maxX: x + 0.56, minZ: z - 0.56, maxZ: z + 0.56, blocksVision: false, isGlass: true, active: true });
    this.artifacts.push({ x, z, gem, caseGlass, ring, label, halo, stolen: false });
  }

  // Hostage / Abducted Crew for Live Escort Chain!
  addHostage([x, z], facingYaw = 0) {
    const rig = makeHostageRig(this.biome);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = facingYaw;
    const isAlien = this.biome === 'alien';
    const label = makeFloatingLabel(isAlien ? '🛸 FREE CREW' : '🆘 RESCUE', 'rgba(8,34,24,0.95)', '#4cf5a6', '#38f59e');
    label.position.set(0, 2.10, 0);
    rig.root.add(label);
    this.root.add(rig.root);
    this.hostages.push({
      x, z, yaw: facingYaw, walkPhase: 0,
      rig, label, ring: rig.ring,
      state: 'captive', // 'captive' | 'following' | 'extracted'
      progress: 0
    });
  }

  addLaserGrid([ax, az], [bx, bz], cycle, phase) {
    const postMat = metalMaterial(0x283242);
    const emitterMat = glowingMaterial(0xff2e44);
    for (const [px, pz] of [[ax, az], [bx, bz]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.55, 10), postMat);
      post.position.set(px, 0.77, pz);
      this.root.add(post);
      const halo = makeEmissiveHaloSprite(0xff2e44, 0.9, 0.45);
      halo.position.set(px, 0.9, pz);
      this.root.add(halo);
      this.walls.push({ minX: px - 0.22, maxX: px + 0.22, minZ: pz - 0.22, maxZ: pz + 0.22, blocksVision: false, isGlass: false, active: true });
    }
    const dx = bx - ax, dz = bz - az;
    const length = Math.hypot(dx, dz);
    const beamGroup = new THREE.Group();
    beamGroup.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    beamGroup.rotation.y = Math.atan2(dx, dz);
    const laserMat = glowingMaterial(0xff2938, 0.94);
    for (const h of [0.42, 0.84, 1.24]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, length, 8), laserMat);
      b.position.y = h; b.rotation.x = Math.PI / 2;
      beamGroup.add(b);
    }
    this.root.add(beamGroup);
    this.laserGrids.push({ ax, az, bx, bz, beamGroup, cycle, activeFraction: 0.65, phase, active: true });
  }

  addEnemy(archetype, waypoints, speed, visionRange, halfAngle, opts = {}) {
    const [sx, sz] = waypoints[0];
    let yaw = opts.initialYaw;
    if (yaw === undefined) {
      yaw = waypoints.length > 1 ? Math.atan2(-(waypoints[1][0] - sx), -(waypoints[1][1] - sz)) : Math.PI;
    }
    const rig = makeEnemyRig(archetype, this.biome, this.contract.bossStyle);
    rig.root.position.set(sx, 0, sz);
    rig.root.rotation.y = yaw;
    this.root.add(rig.root);

    const effSpeed = speed * this.diff.patrolSpeedMul;
    const effRange = visionRange * this.diff.visionRangeMul;
    const coneColor = this.biome === 'alien'
      ? (archetype === 'bossWarden' ? 0xc04dff : 0x38f2ff)
      : (archetype === 'bossWarden' ? 0xff4d5e : 0xffe566);

    let visionCone = null, visionGeo = null, visionMat = null, laserBeam = null;
    if (archetype === 'laserSniper') {
      visionMat = glowingMaterial(this.biome === 'alien' ? 0xc04dff : 0xff2e3d, 0.94);
      laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 8), visionMat);
      laserBeam.rotation.x = Math.PI / 2;
      laserBeam.position.set(0, 1.0, -effRange / 2);
      laserBeam.scale.set(1, effRange, 1);
      rig.root.add(laserBeam);
    } else {
      const cone = makeDynamicVisionCone(effRange, halfAngle, coneColor, 0.40);
      visionCone = cone.mesh; visionGeo = cone.geo; visionMat = cone.mat;
      rig.root.add(visionCone);
    }

    const maxHp = archetype === 'bossWarden' ? 5 : 1;
    this.enemies.push({
      id: `enemy_${this.enemies.length}`,
      archetype,
      biome: this.biome,
      bossStyle: this.contract.bossStyle,
      bossName: this.contract.bossName,
      rig,
      visionCone, visionGeo, visionMat, laserBeam,
      waypoints, wpIndex: waypoints.length > 1 ? 1 : 0,
      x: sx, y: 0, z: sz, yaw,
      speed: effSpeed,
      visionRange: effRange,
      halfAngle,
      sweepBaseYaw: yaw,
      sweepAngle: opts.sweepAngle ?? 0.65,
      sweepSpeed: (opts.sweepSpeed ?? 0.85) * this.diff.sweepSpeedMul,
      sweepPhase: 0,
      sonarCooldown: archetype === 'bossWarden' ? 4.2 : 3.2,
      health: maxHp,
      maxHealth: maxHp,
      alive: true,
      suspicion: 0,
      stunRemaining: 0,
      frozenRemaining: 0,
      frozenBlock: null,
      lifted: false,
      chillRemaining: 0,
      burnRemaining: 0,
      burnAccum: 0,
      highAlertTimer: 0,
      bossInvulnRem: 0,
      bossSkillCD: 3.6,
      searchQueue: [],
      investigateTarget: null,
      investigateTimer: 0,
      walkPhase: 0,
      fireCD: 0.35
    });
  }

  buildExitLift(exitX, exitZ) {
    const g = new THREE.Group();
    g.position.set(exitX, 0, exitZ);
    const steel = metalMaterial(this.biome === 'alien' ? 0x261a47 : 0x3b4859, 0.25, 0.85);
    const darkSteel = metalMaterial(0x161d28, 0.40, 0.72);
    const jambL = new THREE.Mesh(makeBeveledBoxGeo(0.36, 2.8, 0.48, 0.05), darkSteel); jambL.position.set(-1.62, 1.4, 0.42);
    const jambR = new THREE.Mesh(makeBeveledBoxGeo(0.36, 2.8, 0.48, 0.05), darkSteel); jambR.position.set(1.62, 1.4, 0.42);
    const lintel = new THREE.Mesh(makeBeveledBoxGeo(3.6, 0.52, 0.48, 0.05), darkSteel); lintel.position.set(0, 2.66, 0.42);
    const leftDoor = new THREE.Mesh(makeBeveledBoxGeo(1.42, 2.38, 0.14, 0.03), steel); leftDoor.position.set(-0.72, 1.19, 0.38);
    const rightDoor = new THREE.Mesh(makeBeveledBoxGeo(1.42, 2.38, 0.14, 0.03), steel); rightDoor.position.set(0.72, 1.19, 0.38);
    const headerSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.46), liftHeaderMaterial(false));
    headerSign.position.set(0, 2.68, 0.68);
    const callLight = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), glowingMaterial(0xff4d5a));
    callLight.position.set(1.62, 1.28, 0.70);
    const floorMat = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), glowingMaterial(0xff525e, 0.35));
    floorMat.rotation.x = -Math.PI / 2; floorMat.position.set(0, 0.03, 1.05);
    const label = makeFloatingLabel('🔒 EXIT LOCKED', 'rgba(32,12,18,0.94)', '#ff858f', '#ff4d5a');
    label.scale.set(2.3, 0.58, 1); label.position.set(0, 3.45, 0.65);

    g.add(jambL, jambR, lintel, leftDoor, rightDoor, headerSign, callLight, floorMat, label);
    this.root.add(g);

    this.walls.push({ minX: exitX - 1.85, maxX: exitX - 1.40, minZ: exitZ - 1.75, maxZ: exitZ + 0.65, blocksVision: true, isGlass: false, active: true });
    this.walls.push({ minX: exitX + 1.40, maxX: exitX + 1.85, minZ: exitZ - 1.75, maxZ: exitZ + 0.65, blocksVision: true, isGlass: false, active: true });
    this.walls.push({ minX: exitX - 1.80, maxX: exitX + 1.80, minZ: exitZ - 1.80, maxZ: exitZ - 1.45, blocksVision: true, isGlass: false, active: true });
    const doorCollider = { minX: exitX - 1.45, maxX: exitX + 1.45, minZ: exitZ + 0.15, maxZ: exitZ + 0.62, blocksVision: true, isGlass: false, active: true };
    this.walls.push(doorCollider);
    return { group: g, leftDoor, rightDoor, headerSign, callLight, floorMat, label, doorCollider, doorOpenProgress: 0 };
  }

  finish(spawn, exit) {
    const lift = this.buildExitLift(exit[0], exit[1]);
    return {
      floorIndex: this.floorIndex,
      contract: this.contract,
      biome: this.biome,
      diff: this.diff,
      zone: this.zone,
      objective: this.objective,
      missionBrief: this.missionBrief,
      checklist: this.checklist,
      root: this.root,
      width: this.width,
      depth: this.depth,
      spawn: { x: spawn[0], z: spawn[1] },
      exit: { x: exit[0], z: exit[1] + 0.25 },
      lift,
      walls: this.walls,
      metalGrates: this.metalGrates,
      silentCarpets: this.silentCarpets,
      hidingSpots: this.hidingSpots,
      bushes: this.bushes,
      coins: this.coins,
      corpses: [],
      ashAnims: [],
      bossBombs: [],
      gasClouds: [],
      hazards: [],
      enemies: this.enemies,
      fuseBoxes: this.fuseBoxes,
      airVents: this.airVents,
      terminals: this.terminals,
      hostages: this.hostages,
      artifacts: this.artifacts,
      passcodeNotes: this.passcodeNotes,
      laserGrids: this.laserGrids,
      steamVents: this.steamVents,
      conveyors: this.conveyors,
      tractorGrids: this.tractorGrids,
      lowGravZones: this.lowGravZones,
      bioSpores: this.bioSpores,
      energyPylons: this.energyPylons,
      trapVines: this.trapVines
    };
  }
}

export function generateFloor(index, seed = 1, contract = CONTRACTS[0]) {
  const c = contract || CONTRACTS[0];
  const diff = getDifficultyParams(c.number, index);
  const flip = (seed % 2 === 0) ? 1 : -1;
  const missionType = c.missions[index] || 'sabotageWire';

  // FLOOR 5: BIOME BOSS FLOOR (With Archon Commander Cryo-Pods + 2 Deck Power Relays in Contract 5!)
  if (missionType === 'boss' || index === 5) {
    const isArchon = c.biome === 'alien';
    const b = new FloorBuilder(
      5, 24, 28,
      { type: 'boss', targetRelays: isArchon ? 2 : 0 },
      isArchon
        ? `ARCHON COMMAND BRIDGE: Disable both alien DECK POWER RELAYS to shatter The Archon Commander's rotating shield dome, dodge scanning orbs & cryo-pod teleports, and defeat the Archon (5 HP)!`
        : `${c.bossName.toUpperCase()} ARENA: Hack the purple ⚡ SHIELD RELAYS to drop the Boss's shield, dodge arcing bombs & toxic/elemental trails, and eliminate ${c.bossName} (5 HP)!`,
      isArchon
        ? ['Disable 2 Deck Power Relays to drop Archon shield dome', 'Defeat The Archon Commander (5 HP)', 'Board the EXIT LIFT to finish Orbiter-X!']
        : [`Defeat ${c.bossName} (5 HP)`, 'Hack ⚡ SHIELD RELAYS to stun the Boss', 'Board the EXIT LIFT to unlock next Contract!'],
      c, diff
    );
    b.addPerimeterWalls();
    b.addBiomeCover([-5.8, 4.6], [2.2, 2.2, 2.2], 0);
    b.addBiomeCover([5.8, 4.6], [2.2, 2.2, 2.2], 1);
    b.addBiomeCover([-5.8, -4.6], [2.2, 2.2, 2.2], 1);
    b.addBiomeCover([5.8, -4.6], [2.2, 2.2, 2.2], 0);
    b.addGlassPartition([-9.8, 0], [0.24, 2.2, 8.6]);
    b.addGlassPartition([9.8, 0], [0.24, 2.2, 8.6]);
    b.addLaserGrid([-4.4, 4.6], [4.4, 4.6], 5.0, 0.4);
    b.addLaserGrid([-4.4, -4.6], [4.4, -4.6], 5.0, 2.8);

    // 2 Deck Power Relays / Boss Shield Disruptors
    b.addTerminal([-8.2, 0], { isDisruptor: true, label: isArchon ? '⚡ DECK RELAY A' : '⚡ DISRUPT BOSS', labelBg: 'rgba(34,12,52,0.95)', labelColor: '#f0abfc', labelBorder: '#c04dff' });
    b.addTerminal([8.2, 0], { isDisruptor: true, label: isArchon ? '⚡ DECK RELAY B' : '⚡ DISRUPT BOSS', labelBg: 'rgba(34,12,52,0.95)', labelColor: '#f0abfc', labelBorder: '#c04dff' });

    b.addHideLocker([-10.95, 10.0], 'east');
    b.addHideLocker([10.95, 10.0], 'west');
    b.addHideLocker([-10.95, -10.0], 'east');
    b.addHideLocker([10.95, -10.0], 'west');

    b.addSilentCarpet([0, 0], 6.4, 6.4);
    b.addMetalGrate([0, 7.6], 6.0, 2.2);
    b.addMetalGrate([0, -7.6], 6.0, 2.2);
    b.addFuseBox([-10.2, 6.8], true);
    b.addFuseBox([10.2, -6.8], true);
    b.addAirVentPair([-8.0, 8.2], [8.0, -8.2], 1, 2);

    if (isArchon) {
      b.addEnergyPylon([-3.8, 0]);
      b.addEnergyPylon([3.8, 0]);
      b.addSteamVent([0, 6.2], true);
      b.addLowGravZone([0, 0], 6.4, 6.4);
    }

    b.addCoinLine([[-3.2, 7.6], [3.2, 7.6], [-3.2, -7.6], [3.2, -7.6]], 60);
    b.addEnemy('bossWarden', [[0, -2.5], [3.8 * flip, 0], [0, 2.5], [-3.8 * flip, 0]], 2.3, 8.2, 0.56);
    b.addEnemy('detectorDrone', [[-8.2, -6.2], [-8.2, 6.2]], 2.1, 5.2, 0.48);
    b.addEnemy('detectorDrone', [[8.2, 6.2], [8.2, -6.2]], 2.1, 5.2, 0.48);
    return b.finish([0, 11.4], [0, -13.8]);
  }

  // FLOORS 1-4: Varied Mission Types (Sabotage Mini-Games, Hostage Escort, Ghost Heist, VIP Assassination, Speed Extraction)
  const w = index >= 3 ? 24 : 22;
  const d = index >= 3 ? 30 : 28;
  const passcode = String(1000 + ((seed * 733 + index * 197 + c.number * 419) % 8999));

  let obj, brief, checklist;
  if (missionType === 'ghostHeist') {
    const itemLabel = c.biome === 'alien' ? 'STAR CORE' : 'KEYCARD ARTIFACT';
    obj = { type: 'ghostHeist', targetArtifacts: 1, noKills: true };
    brief = `GHOST HEIST — ZERO KILL (${c.name}): All attacks & elemental skills are DISABLED! Slip past patrols unseen, steal the glowing ${itemLabel}, and board the north EXIT LIFT undetected!`;
    checklist = [`Steal the ${itemLabel} (NO KILLS ALLOWED!)`, 'Use Lockers, Vents & Fuse Boxes to stay unseen', 'Extract via the north EXIT LIFT'];
  } else if (missionType === 'hostageRescue') {
    const count = index >= 3 ? 3 : 2;
    const hName = c.biome === 'alien' ? 'Abducted Crew' : 'Hostages';
    obj = { type: 'hostageRescue', targetRescues: count };
    brief = `HOSTAGE ESCORT (${c.name}): Free all ${count} ${hName} — they will physically FOLLOW you in a chained line! They crouch when you freeze and run when you run. Escort every captive safely to the north EXIT LIFT!`;
    checklist = [`Free all ${count} ${hName} & lead them in formation`, 'Keep your escort chain out of guard vision cones!', 'Reach the EXIT LIFT with every captive following'];
  } else if (missionType === 'sabotageKeypad') {
    obj = { type: 'sabotage', miniGame: 'keypad', targetHacks: 1, passcode };
    brief = `PASSWORD HUNT SABOTAGE (${c.name}): Locate the glowing SECURITY PIN note hidden in the room, then access the orange Keypad Console and enter the 4-digit code to disable security!`;
    checklist = ['Find the glowing 4-digit PIN note in the environment', 'Enter the PIN at the Keypad Console', 'Extract via the north EXIT LIFT'];
  } else if (missionType === 'sabotageAlien') {
    obj = { type: 'sabotage', miniGame: 'conduit', targetHacks: 1 };
    brief = `ALIEN CONDUIT SABOTAGE (${c.name}): Reach the glowing Plasma Conduit Console and rotate the alien glyph rings into alignment before lockdown!`;
    checklist = ['Align the Energy Conduit glyph rings', 'Watch for Tractor Grids, Bio-Spores & Grey Scouts', 'Extract via the north EXIT LIFT'];
  } else if (missionType === 'assassination') {
    obj = { type: 'assassination', targetVIPs: 1 };
    brief = `VIP ASSASSINATION (${c.name}): Infiltrate fortified security, neutralize the designated 🎯 VIP TARGET in the north wing, and escape via the EXIT LIFT!`;
    checklist = ['Neutralize the 🎯 VIP TARGET', 'Watch for Elite Trackers & Acoustic Sentries', 'Extract via the north EXIT LIFT'];
  } else if (missionType === 'speedExtraction') {
    obj = { type: 'speedExtraction', targetArtifacts: 1, timeLimit: Math.max(40, 58 - c.number * 3) };
    brief = `SPEED EXTRACTION (${c.name}): Retrieve the encrypted data core and reach the north EXIT LIFT before the lockdown timer hits zero!`;
    checklist = ['Grab the encrypted Data Core fast', `Reach EXIT LIFT within ${obj.timeLimit}s`, 'Use Vents & Elemental Skills to clear choke points'];
  } else {
    obj = { type: 'sabotage', miniGame: 'wire', targetHacks: 1 };
    brief = `WIRE-CUT SABOTAGE (${c.name}): Reach the Sabotage Junction Box and snip the frequency wires in the correct order before the timer expires, then board the EXIT LIFT!`;
    checklist = ['Complete the Wire-Cutting sabotage console', 'Use Lockers, Vents & Hold-to-Aim Elemental Skills', 'Board the north EXIT LIFT'];
  }

  const b = new FloorBuilder(index, w, d, obj, brief, checklist, c, diff);
  b.addPerimeterWalls();

  // Architectural dividers & glass security partition
  b.addBiomeCover([-5.8, 6.2], [3.4, 1.2, 1.4], 0);
  b.addBiomeCover([5.8, 6.2], [3.4, 1.2, 1.4], 1);
  b.addGlassPartition([-6.6, 1.2], [8.2, 2.3, 0.24]);
  b.addGlassPartition([6.6, 1.2], [8.2, 2.3, 0.24]);
  b.addLaserGrid([-2.4, 1.2], [2.4, 1.2], Math.max(3.2, 4.6 - c.number * 0.22), 0.3);

  b.addBiomeCover([0, -3.4], [3.8, 1.8, 1.5], 1);
  b.addBiomeCover([-6.2, -7.8], [3.2, 1.3, 1.4], 0);
  b.addBiomeCover([6.2, -7.8], [3.2, 1.3, 1.4], 1);

  // Hiding lockers / bushes
  const hx = w / 2 - 1.05;
  b.addHideLocker([-hx, 9.6], 'east');
  b.addHideLocker([hx, 9.6], 'west');
  b.addHideLocker([-hx, -1.6], 'east');
  b.addHideLocker([hx, -1.6], 'west');
  b.addHideLocker([-hx, -9.8], 'east');
  b.addHideLocker([hx, -9.8], 'west');

  // Biome-Specific Hazards & Interactive Props!
  if (c.biome === 'jungle') {
    b.addBushCover([-3.8, 3.8]);
    b.addBushCover([3.8, 3.8]);
    b.addBushCover([-4.4, -5.0]);
    b.addBushCover([4.4, -5.0]);
    b.addTrapVine([0, 4.4]);
    b.addTrapVine([-3.4, -6.2]);
  } else if (c.biome === 'industrial') {
    b.addConveyorBelt([0, -0.8], 7.4, 2.0, flip, 0);
    b.addSteamVent([-4.6, -4.4], false);
    b.addSteamVent([4.6, -4.4], false);
  } else if (c.biome === 'alien') {
    b.addLowGravZone([0, 5.2], 6.4, 4.0);
    b.addTractorGrid([0, -6.6], 2.7);
    b.addBioSpore([-4.2, 3.4]);
    b.addBioSpore([4.2, -4.8]);
    b.addEnergyPylon([-5.4, -2.0]);
    b.addEnergyPylon([5.4, -2.0]);
    b.addSteamVent([0, 2.8], true); // Cryo leak — freeze with Ice for instant cover!
  }

  // Acoustic Surfaces
  b.addSilentCarpet([0, 9.0], 3.8, 6.2);
  b.addMetalGrate([0, 1.2], 4.6, 2.6);
  b.addMetalGrate([0, -6.2], 4.4, 2.4);
  b.addFuseBox([hx - 0.8, 5.2]);
  b.addAirVentPair([-hx + 1.0, 5.4], [-hx + 1.0, -5.2], 1, 2);

  // Mission-Specific Objective Props!
  if (missionType === 'ghostHeist' || missionType === 'speedExtraction') {
    b.addArtifact([0, -9.8], missionType === 'speedExtraction' ? 'DATA CORE' : 'KEYCARD');
  } else if (missionType === 'hostageRescue') {
    b.addHostage([-6.8, -3.4], Math.PI / 2);
    b.addHostage([6.8, -3.4], -Math.PI / 2);
    if (obj.targetRescues >= 3) b.addHostage([0, -10.2], 0);
  } else if (missionType === 'sabotageKeypad') {
    // Hidden glowing passcode note on one side, Keypad Console in north wing!
    b.addPasscodeNote([flip > 0 ? 7.2 : -7.2, 3.6], passcode);
    b.addTerminal([0, -9.4], { miniGame: 'keypad', passcode, label: '🔢 KEYPAD LOCK', labelBg: 'rgba(42,20,8,0.95)', labelColor: '#ffd166', labelBorder: '#f59e0b' });
  } else if (missionType === 'sabotageAlien') {
    b.addTerminal([0, -9.4], { miniGame: 'conduit', label: '🔮 ALIEN CONDUIT', labelBg: 'rgba(28,12,48,0.95)', labelColor: '#e879f9', labelBorder: '#c04dff' });
  } else if (missionType === 'sabotageWire') {
    b.addTerminal([0, -9.4], { miniGame: 'wire', label: '✂️ WIRE JUNCTION', labelBg: 'rgba(46,16,12,0.95)', labelColor: '#ff9f43', labelBorder: '#ff5a36' });
  }

  b.addCoinLine([[-7.2, 10.6], [7.2, 10.6], [-4.6, -1.0], [4.6, -1.0], [-4.0, -11.4], [4.0, -11.4]], 40);

  // Enemies with Dynamic Floor-to-Floor & Contract-to-Contract Difficulty Ramp!
  b.addEnemy('patrolGuard', [[-6.8 * flip, 4.0], [6.8 * flip, 4.0]], 2.05, 6.4, 0.44);
  b.addEnemy(diff.unlocksSoundSensor ? 'soundSensorGuard' : 'patrolGuard', [[-6.8, -1.4], [6.8, -1.4]], 2.1, 6.2, 0.44);
  b.addEnemy(index >= 2 ? 'shieldGuard' : 'patrolGuard', [[6.2, -5.6], [-6.2, -5.6]], 1.95, 6.0, 0.46);
  b.addEnemy('detectorDrone', [[-5.6, -10.4], [5.6, -10.4]], 2.15, 5.4, 0.48);

  if (missionType === 'assassination') {
    b.addEnemy('vipTarget', [[-3.2, -9.8], [3.2, -9.8]], 1.85, 5.8, 0.46);
  }
  if (diff.extraGuards >= 1) {
    b.addEnemy(diff.unlocksTracker ? 'eliteTracker' : 'patrolGuard', [[-8.2, 2.2], [-8.2, -8.2]], 2.25, 6.5, 0.44);
  }
  if (diff.extraGuards >= 2) {
    b.addEnemy('laserSniper', [[8.0, -8.2]], 0, 10.5, 0.14, { initialYaw: Math.PI - 0.55, sweepAngle: 0.65, sweepSpeed: 0.85 });
  }
  if (diff.extraGuards >= 3) {
    b.addEnemy('patrolGuard', [[7.8, 8.2], [-3.2, 8.2]], 2.25, 6.4, 0.44);
  }

  return b.finish([0, d / 2 - 2.2], [0, -d / 2 + 0.2]);
}
