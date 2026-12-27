import * as THREE from '../vendor/three.module.min.js';
import { ZONES } from './gameData.js';
import {
  darkSlateFloorMaterial,
  concreteWallMaterial,
  glassPartitionMaterial,
  metalGrateMaterial,
  silentCarpetMaterial,
  walnutWoodMaterial,
  serverRackFrontMaterial,
  metalMaterial,
  glowingMaterial
} from './textures.js';
import { makeEnemyRig } from './clayCharacters.js';

function makeVisionConeMesh(range, halfAngle, colorHex = 0xffe03d, opacity = 0.34, segments = 18) {
  const positions = [0, 0.06, 0];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = -halfAngle + 2 * halfAngle * t;
    positions.push(Math.sin(a) * range, 0.06, -Math.cos(a) * range);
  }
  for (let i = 1; i <= segments; i++) {
    indices.push(0, i + 1, i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return { mesh: new THREE.Mesh(geo, mat), mat };
}

class FloorBuilder {
  constructor(floorIndex, width, depth, objective) {
    this.floorIndex = floorIndex;
    this.zone = ZONES[floorIndex] || ZONES[1];
    this.width = width;
    this.depth = depth;
    this.objective = objective;
    this.root = new THREE.Group();
    this.walls = [];
    this.metalGrates = [];
    this.silentCarpets = [];
    this.enemies = [];
    this.fuseBoxes = [];
    this.airVents = [];
    this.terminals = [];
    this.laserGrids = [];
    this.buildBase();
  }

  buildBase() {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(this.width, 0.4, this.depth),
      darkSlateFloorMaterial(this.width / 2.6, this.depth / 2.6)
    );
    slab.position.y = -0.2;
    slab.receiveShadow = true;
    this.root.add(slab);

    const stripMat = glowingMaterial(this.zone.accent, 0.85);
    const sN = new THREE.Mesh(new THREE.BoxGeometry(this.width - 0.8, 0.06, 0.08), stripMat);
    sN.position.set(0, 0.06, -this.depth / 2 + 0.42);
    const sS = new THREE.Mesh(new THREE.BoxGeometry(this.width - 0.8, 0.06, 0.08), stripMat);
    sS.position.set(0, 0.06, this.depth / 2 - 0.42);
    this.root.add(sN, sS);
  }

  addPerimeterWalls() {
    const wallH = 2.6, wallT = 0.7;
    this.addSolidWall([0, -this.depth / 2 - wallT / 2 + 0.35], [this.width + wallT * 2, wallH, wallT]);
    this.addSolidWall([0, this.depth / 2 + wallT / 2 - 0.35], [this.width + wallT * 2, 0.95, wallT]);
    this.addSolidWall([-this.width / 2 - wallT / 2 + 0.35, 0], [wallT, wallH, this.depth]);
    this.addSolidWall([this.width / 2 + wallT / 2 - 0.35, 0], [wallT, wallH, this.depth]);
  }

  addSolidWall([cx, cz], [sx, sy, sz]) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      concreteWallMaterial(Math.max(1, sx / 3), Math.max(1, sy / 2.4))
    );
    mesh.position.set(cx, sy / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.04, 0.08, sz + 0.04), metalMaterial(0x282e38, 0.4));
    cap.position.set(cx, sy + 0.03, cz);
    this.root.add(cap);

    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true });
  }

  addGlassPartition([cx, cz], [sx, sy, sz]) {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), glassPartitionMaterial());
    glass.position.set(cx, sy / 2, cz);
    const frameMat = metalMaterial(0x576170, 0.32);
    const top = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.10, sz + 0.08), frameMat);
    top.position.set(cx, sy, cz);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.14, sz + 0.08), frameMat);
    bot.position.set(cx, 0.07, cz);
    this.root.add(glass, top, bot);
    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: false });
  }

  addWalnutDesk([cx, cz], [sx, sy, sz]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), walnutWoodMaterial());
    base.position.set(cx, sy / 2, cz);
    base.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.12, 0.10, sz + 0.12), metalMaterial(0x242933, 0.26));
    top.position.set(cx, sy + 0.04, cz);
    this.root.add(base, top);
    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true });
  }

  addServerRack([cx, cz], [sx, sy, sz]) {
    const side = metalMaterial(0x1f242e, 0.36);
    const front = serverRackFrontMaterial(this.zone.accent);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), [side, side, side, side, front, front]);
    mesh.position.set(cx, sy / 2, cz);
    mesh.castShadow = true;
    this.root.add(mesh);
    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true });
  }

  addMetalGrate([cx, cz], w, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), metalGrateMaterial(Math.max(1, w / 1.4), Math.max(1, d / 1.4)));
    m.position.set(cx, 0.018, cz);
    m.receiveShadow = true;
    this.root.add(m);
    this.metalGrates.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  addSilentCarpet([cx, cz], w, d) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.028, d), silentCarpetMaterial(this.zone.accent));
    m.position.set(cx, 0.016, cz);
    m.receiveShadow = true;
    this.root.add(m);
    this.silentCarpets.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  addFuseBox([x, z], canRecharge = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.35, 0.55), metalMaterial(0x3d4552, 0.35));
    body.position.y = 0.68;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.58), glowingMaterial(0xffc72e));
    stripe.position.y = 1.04;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.035, 8, 24), glowingMaterial(0xffcc33, 0.72));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    g.add(body, stripe, ring);
    this.root.add(g);
    this.fuseBoxes.push({ x, z, node: g, indicator: stripe, triggered: false, rechargeTimer: 0, canRecharge });
  }

  addAirVentPair([ax, az], [bx, bz], idA, idB) {
    const buildVent = (vx, vz) => {
      const g = new THREE.Group();
      g.position.set(vx, 0, vz);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 1.35), metalGrateMaterial(1, 1));
      frame.position.y = 0.07;
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.034, 8, 24), glowingMaterial(0x47e0ff, 0.8));
      glow.rotation.x = Math.PI / 2;
      glow.position.y = 0.06;
      g.add(frame, glow);
      this.root.add(g);
      return { node: g, glow };
    };
    const va = buildVent(ax, az);
    const vb = buildVent(bx, bz);
    this.airVents.push({ id: idA, linkedId: idB, x: ax, z: az, glow: va.glow });
    this.airVents.push({ id: idB, linkedId: idA, x: bx, z: bz, glow: vb.glow });
  }

  addTerminal([x, z]) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.15, 0.70), metalMaterial(0x293040, 0.34));
    ped.position.y = 0.58;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.48, 0.08), glowingMaterial(0x38e0ff));
    screen.position.y = 1.32;
    screen.rotation.x = -0.35;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.04, 8, 28), glowingMaterial(0x38e0ff, 0.65));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ped, screen, ring);
    this.root.add(g);
    this.terminals.push({ x, z, screen, ring, progress: 0, hacked: false });
  }

  addLaserGrid([ax, az], [bx, bz], cycle, phase) {
    const postMat = metalMaterial(0x383d47);
    for (const [px, pz] of [[ax, az], [bx, bz]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.45, 10), postMat);
      post.position.set(px, 0.72, pz);
      this.root.add(post);
    }
    const dx = bx - ax, dz = bz - az;
    const length = Math.hypot(dx, dz);
    const beamGroup = new THREE.Group();
    beamGroup.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    beamGroup.rotation.y = Math.atan2(dx, dz);
    const laserMat = glowingMaterial(0xff2938, 0.88);
    for (const h of [0.42, 0.84, 1.24]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, length, 8), laserMat);
      b.position.y = h;
      b.rotation.x = Math.PI / 2;
      beamGroup.add(b);
    }
    this.root.add(beamGroup);
    this.laserGrids.push({ ax, az, bx, bz, beamGroup, cycle, activeFraction: 0.62, phase, active: true });
  }

  addEnemy(archetype, waypoints, speed, visionRange, halfAngle, opts = {}) {
    const [sx, sz] = waypoints[0];
    let yaw = opts.initialYaw;
    if (yaw === undefined) {
      if (waypoints.length > 1) {
        yaw = Math.atan2(-(waypoints[1][0] - sx), -(waypoints[1][1] - sz));
      } else {
        yaw = Math.PI;
      }
    }
    const rig = makeEnemyRig(archetype);
    rig.root.position.set(sx, 0, sz);
    rig.root.rotation.y = yaw;
    this.root.add(rig.root);

    let visionCone = null, visionMat = null, laserBeam = null;
    if (archetype === 'laserSniper') {
      visionMat = glowingMaterial(0xff2e3d, 0.92);
      laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, visionRange, 8), visionMat);
      laserBeam.rotation.x = Math.PI / 2;
      laserBeam.position.set(0, 0.86, -visionRange / 2);
      rig.root.add(laserBeam);
    } else {
      const col = archetype === 'bossWarden' ? 0xff5c3d : 0xffe03d;
      const res = makeVisionConeMesh(visionRange, halfAngle, col, 0.36);
      visionCone = res.mesh;
      visionMat = res.mat;
      rig.root.add(visionCone);
    }

    const maxHealth = archetype === 'bossWarden' ? 4 : 1;
    this.enemies.push({
      id: Math.random().toString(36).slice(2),
      archetype,
      rig,
      x: sx,
      z: sz,
      yaw,
      waypoints,
      wpIndex: 0,
      speed,
      visionRange,
      halfAngle,
      alive: true,
      health: maxHealth,
      maxHealth,
      stunRemaining: 0,
      chillRemaining: 0,
      burnRemaining: 0,
      burnAccum: 0,
      suspicion: 0,
      investigateTarget: null,
      investigateTimer: 0,
      sweepBaseYaw: yaw,
      sweepAngle: opts.sweepAngle || 0,
      sweepSpeed: opts.sweepSpeed || 0.8,
      sweepPhase: 0,
      sonarCooldown: 3.2,
      walkPhase: 0,
      visionCone,
      visionMat,
      laserBeam
    });
  }

  finish(spawn, exit) {
    const g = new THREE.Group();
    g.position.set(exit[0], 0, exit[1]);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.08, 24), metalMaterial(0x29303d));
    pad.position.y = 0.04;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.055, 10, 28), glowingMaterial(0xf2594d, 0.78));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 3.6, 20, 1, true), glowingMaterial(0x38f2a6, 0.22));
    beacon.position.y = 1.85;
    beacon.visible = false;
    g.add(pad, ring, beacon);
    this.root.add(g);

    return {
      floorIndex: this.floorIndex,
      zone: this.zone,
      objective: this.objective,
      root: this.root,
      width: this.width,
      depth: this.depth,
      spawn: { x: spawn[0], z: spawn[1] },
      exit: { x: exit[0], z: exit[1] },
      exitRing: ring,
      exitBeacon: beacon,
      walls: this.walls,
      metalGrates: this.metalGrates,
      silentCarpets: this.silentCarpets,
      enemies: this.enemies,
      fuseBoxes: this.fuseBoxes,
      airVents: this.airVents,
      terminals: this.terminals,
      laserGrids: this.laserGrids
    };
  }
}

export function generateFloor(index, seed = 1) {
  const flip = (seed % 2 === 0) ? 1 : -1;

  if (index === 1) {
    const b = new FloorBuilder(1, 20, 26, { type: 'elimination', targetKOs: 4, targetHacks: 0 });
    b.addPerimeterWalls();
    b.addSolidWall([-4.8, 5.5], [4.2, 2.5, 1.1]);
    b.addSolidWall([4.8, 5.5], [4.2, 2.5, 1.1]);
    b.addWalnutDesk([0, 1.8], [4.4, 1.25, 1.4]);
    b.addGlassPartition([-4.6, -2.6], [5.2, 2.4, 0.25]);
    b.addGlassPartition([4.6, -2.6], [5.2, 2.4, 0.25]);
    b.addSolidWall([-3.4, -7.8], [2.4, 2.5, 2.2]);
    b.addSolidWall([3.4, -7.8], [2.4, 2.5, 2.2]);
    b.addSilentCarpet([0, 6.2], 3.4, 8.0);
    b.addMetalGrate([-7.6, -2.5], 2.6, 4.5);
    b.addMetalGrate([7.6, -2.5], 2.6, 4.5);
    b.addFuseBox([-8.4, 4.2]);
    b.addAirVentPair([-8.0, 1.0], [-8.0, -6.2], 1, 2);
    b.addEnemy('patrolGuard', [[-6 * flip, 3.0], [6 * flip, 3.0]], 2.1, 6.4, 0.44);
    b.addEnemy('patrolGuard', [[-6.2, -0.5], [-1.5, -0.5], [-1.5, -5.5]], 2.2, 6.4, 0.44);
    b.addEnemy('patrolGuard', [[6.2, -5.5], [1.8, -5.5], [1.8, -0.5]], 2.2, 6.4, 0.44);
    b.addEnemy('patrolGuard', [[-5.0, -10.0], [5.0, -10.0]], 2.35, 6.6, 0.46);
    return b.finish([0, 10.6], [0, -11.2]);
  }

  if (index === 2) {
    const b = new FloorBuilder(2, 22, 28, { type: 'dataHeist', targetKOs: 0, targetHacks: 2 });
    b.addPerimeterWalls();
    b.addServerRack([-5.2, 6.0], [3.4, 2.4, 1.4]);
    b.addServerRack([5.2, 6.0], [3.4, 2.4, 1.4]);
    b.addServerRack([0, 0.8], [5.6, 2.4, 1.4]);
    b.addServerRack([-5.8, -4.6], [3.6, 2.4, 1.4]);
    b.addServerRack([5.8, -4.6], [3.6, 2.4, 1.4]);
    b.addSolidWall([0, -9.2], [4.2, 2.5, 1.0]);
    b.addMetalGrate([0, 4.0], 5.5, 3.0);
    b.addMetalGrate([0, -3.5], 4.5, 3.6);
    b.addSilentCarpet([-9.0, 0.5], 2.2, 11.0);
    b.addSilentCarpet([9.0, 0.5], 2.2, 11.0);
    b.addTerminal([-5.8, -2.5]);
    b.addTerminal([5.8, -2.5]);
    b.addFuseBox([9.4, 7.6]);
    b.addAirVentPair([-9.2, 8.2], [-9.2, -8.4], 1, 2);
    b.addEnemy('patrolGuard', [[-8 * flip, 3.2], [8 * flip, 3.2]], 2.3, 6.5, 0.44);
    b.addEnemy('detectorDrone', [[-6.0, -1.2], [-1.4, -1.2], [-1.4, -7.2], [-6.0, -7.2]], 2.2, 5.2, 0.48);
    b.addEnemy('detectorDrone', [[6.0, -7.2], [1.4, -7.2], [1.4, -1.2], [6.0, -1.2]], 2.2, 5.2, 0.48);
    b.addEnemy('patrolGuard', [[-7.0, -11.2], [7.0, -11.2]], 2.4, 6.8, 0.45);
    return b.finish([0, 11.6], [0, -12.4]);
  }

  if (index === 3) {
    const b = new FloorBuilder(3, 22, 30, { type: 'hybrid', targetKOs: 3, targetHacks: 1 });
    b.addPerimeterWalls();
    b.addSolidWall([-4.2, 7.2], [2.8, 2.5, 1.4]);
    b.addSolidWall([4.2, 7.2], [2.8, 2.5, 1.4]);
    b.addGlassPartition([-5.8, 1.5], [7.6, 2.5, 0.25]);
    b.addGlassPartition([5.8, 1.5], [7.6, 2.5, 0.25]);
    b.addSolidWall([0, -3.4], [3.4, 2.5, 3.0]);
    b.addGlassPartition([-5.8, -8.2], [6.4, 2.5, 0.25]);
    b.addGlassPartition([5.8, -8.2], [6.4, 2.5, 0.25]);
    b.addSilentCarpet([0, 10.0], 3.6, 5.5);
    b.addMetalGrate([0, 1.5], 4.0, 2.8);
    b.addMetalGrate([0, -8.2], 4.4, 2.6);
    b.addLaserGrid([-2.0, 1.5], [2.0, 1.5], 4.2, 0);
    b.addLaserGrid([-2.6, -8.2], [2.6, -8.2], 4.6, 1.8);
    b.addTerminal([0, -6.0]);
    b.addFuseBox([-9.4, 4.2]);
    b.addAirVentPair([9.2, 5.2], [9.2, -1.8], 1, 2);
    b.addAirVentPair([-9.2, -4.4], [-9.2, -11.2], 3, 4);
    b.addEnemy('laserSniper', [[-6.4, -1.2]], 0, 10.5, 0.14, { initialYaw: Math.PI + 0.35 * flip, sweepAngle: 0.62, sweepSpeed: 0.72 });
    b.addEnemy('laserSniper', [[6.4, -10.8]], 0, 10.5, 0.14, { initialYaw: Math.PI - 0.3, sweepAngle: 0.58, sweepSpeed: 0.78 });
    b.addEnemy('patrolGuard', [[-7.4, 4.6], [7.4, 4.6]], 2.35, 6.4, 0.44);
    b.addEnemy('shieldGuard', [[5.2, -1.2], [5.2, -6.2]], 1.85, 6.0, 0.46);
    b.addEnemy('patrolGuard', [[-5.8, -11.2], [2.8, -11.2]], 2.4, 6.5, 0.45);
    return b.finish([0, 12.8], [0, -13.4]);
  }

  if (index === 4) {
    const b = new FloorBuilder(4, 24, 32, { type: 'hybrid', targetKOs: 4, targetHacks: 2 });
    b.addPerimeterWalls();
    b.addWalnutDesk([-5.5, 8.2], [4.2, 1.35, 1.5]);
    b.addWalnutDesk([5.5, 8.2], [4.2, 1.35, 1.5]);
    b.addSolidWall([-6.2, 2.2], [4.6, 2.6, 1.2]);
    b.addSolidWall([6.2, 2.2], [4.6, 2.6, 1.2]);
    b.addServerRack([0, -1.8], [4.4, 2.5, 1.6]);
    b.addGlassPartition([-6.8, -6.8], [6.2, 2.5, 0.25]);
    b.addGlassPartition([6.8, -6.8], [6.2, 2.5, 0.25]);
    b.addSolidWall([0, -10.8], [5.2, 2.6, 1.2]);
    b.addSilentCarpet([0, 9.0], 4.0, 9.0);
    b.addSilentCarpet([0, -5.8], 4.2, 6.4);
    b.addMetalGrate([-9.6, 2.2], 2.6, 5.5);
    b.addMetalGrate([9.6, 2.2], 2.6, 5.5);
    b.addLaserGrid([-3.8, 2.2], [3.8, 2.2], 4.0, 0.4);
    b.addLaserGrid([-3.6, -6.8], [3.6, -6.8], 4.4, 2.1);
    b.addTerminal([-8.2, -2.0]);
    b.addTerminal([8.2, -2.0]);
    b.addFuseBox([-10.4, 7.0]);
    b.addFuseBox([10.4, -4.4]);
    b.addAirVentPair([10.2, 8.8], [10.2, -9.4], 1, 2);
    b.addEnemy('shieldGuard', [[-6.2 * flip, 5.2], [6.2 * flip, 5.2]], 1.9, 6.2, 0.46);
    b.addEnemy('detectorDrone', [[-5.0, -0.2], [-5.0, -5.0], [-9.2, -5.0], [-9.2, -0.2]], 2.35, 5.4, 0.50);
    b.addEnemy('detectorDrone', [[5.0, -5.0], [5.0, -0.2], [9.2, -0.2], [9.2, -5.0]], 2.35, 5.4, 0.50);
    b.addEnemy('laserSniper', [[-7.6, -9.2]], 0, 11.0, 0.14, { initialYaw: Math.PI + 0.45, sweepAngle: 0.65, sweepSpeed: 0.85 });
    b.addEnemy('shieldGuard', [[5.5, -9.2], [5.5, -13.0], [-5.5, -13.0]], 2.0, 6.4, 0.46);
    b.addEnemy('patrolGuard', [[-3.0, -4.6], [3.0, -4.6]], 2.4, 6.6, 0.45);
    return b.finish([0, 13.6], [0, -14.2]);
  }

  // Floor 5: Penthouse Boss Arena
  const b = new FloorBuilder(5, 24, 28, { type: 'boss', targetKOs: 0, targetHacks: 0 });
  b.addPerimeterWalls();
  b.addSolidWall([-5.8, 4.6], [2.4, 2.8, 2.4]);
  b.addSolidWall([5.8, 4.6], [2.4, 2.8, 2.4]);
  b.addSolidWall([-5.8, -4.6], [2.4, 2.8, 2.4]);
  b.addSolidWall([5.8, -4.6], [2.4, 2.8, 2.4]);
  b.addGlassPartition([-9.6, 0], [0.25, 2.2, 8.6]);
  b.addGlassPartition([9.6, 0], [0.25, 2.2, 8.6]);
  b.addSilentCarpet([0, 0], 6.4, 6.4);
  b.addMetalGrate([0, 7.2], 6.0, 2.4);
  b.addMetalGrate([0, -7.2], 6.0, 2.4);
  b.addFuseBox([-10.4, 7.2], true);
  b.addFuseBox([10.4, -7.2], true);
  b.addAirVentPair([-8.2, 8.2], [8.2, -8.2], 1, 2);
  b.addAirVentPair([8.2, 8.2], [-8.2, -8.2], 3, 4);
  b.addEnemy('bossWarden', [[0, -2.5], [3.8 * flip, 0], [0, 2.5], [-3.8 * flip, 0]], 2.15, 8.2, 0.56);
  b.addEnemy('detectorDrone', [[-8.2, -6.5], [-8.2, 6.5]], 2.3, 5.0, 0.48);
  b.addEnemy('detectorDrone', [[8.2, 6.5], [8.2, -6.5]], 2.3, 5.0, 0.48);
  return b.finish([0, 11.4], [0, -12.0]);
}
