import * as THREE from '../vendor/three.module.min.js';
import { CONTRACTS } from './gameData.js';
import {
  modernFloorMaterial,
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
  makeFloatingLabel
} from './textures.js';
import { makeEnemyRig, makeHostageRig } from './clayCharacters.js';

export const CONE_SEGMENTS = 28;

function makeDynamicVisionCone(range, halfAngle, colorHex = 0xffe566, opacity = 0.42) {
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
  for (let i = 1; i <= CONE_SEGMENTS; i++) {
    indices.push(0, i + 1, i);
  }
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
  constructor(floorIndex, width, depth, objective, missionBrief, checklist, contract = CONTRACTS[0], mode = 'stealth') {
    this.floorIndex = floorIndex;
    this.contract = contract || CONTRACTS[0];
    this.mode = mode; // 'stealth' | 'sniper'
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
    this.coins = [];
    this.breakables = [];
    this.barrels = [];
    this.hostages = [];
    this.sabotageTargets = [];
    this.enemies = [];
    this.fuseBoxes = [];
    this.airVents = [];
    this.terminals = [];
    this.laserGrids = [];
    this.buildBase();
  }

  buildBase() {
    const floorTint = this.contract.floorTints?.[this.floorIndex] || 0x9aa6b2;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(this.width, 0.5, this.depth),
      modernFloorMaterial(this.width / 2.4, this.depth / 2.4, floorTint)
    );
    slab.position.y = -0.25;
    slab.receiveShadow = true;
    this.root.add(slab);

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(this.width + 0.5, 0.45, this.depth + 0.5),
      metalMaterial(this.contract.plinthHex || 0x283546, 0.55, 0.25)
    );
    plinth.position.y = -0.58;
    this.root.add(plinth);
  }

  addPerimeterWalls() {
    const wallH = 2.6, wallT = 0.72;
    const sideLen = (this.width - 3.6) / 2;
    this.addSolidWall([-3.6 / 2 - sideLen / 2, -this.depth / 2 - wallT / 2 + 0.3], [sideLen + wallT, wallH, wallT]);
    this.addSolidWall([3.6 / 2 + sideLen / 2, -this.depth / 2 - wallT / 2 + 0.3], [sideLen + wallT, wallH, wallT]);
    this.addSolidWall([0, this.depth / 2 + wallT / 2 - 0.3], [this.width + wallT * 2, 0.55, wallT]);
    this.addSolidWall([-this.width / 2 - wallT / 2 + 0.3, 0], [wallT, wallH, this.depth]);
    this.addSolidWall([this.width / 2 + wallT / 2 - 0.3, 0], [wallT, 0.72, this.depth]);
  }

  addSolidWall([cx, cz], [sx, sy, sz], tintHex = null) {
    const tint = tintHex ?? this.contract.wallTint ?? 0xbecbc8;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      concreteWallMaterial(Math.max(1, sx / 3.0), Math.max(1, sy / 2.4), tint)
    );
    mesh.position.set(cx, sy / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.04, 0.10, sz + 0.04), metalMaterial(0x4c5a67, 0.45, 0.2));
    cap.position.set(cx, sy + 0.04, cz);
    this.root.add(cap);

    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
  }

  // Empty Side Office / Corridor Alcove Room (Realistic architectural hiding corner with open doorway!)
  addSideOfficeAlcove([cx, cz], w, d, doorSide = 'east') {
    const t = 0.55;
    const h = 2.25;
    // Top & bottom walls
    this.addSolidWall([cx, cz - d / 2], [w, h, t]);
    this.addSolidWall([cx, cz + d / 2], [w, h, t]);
    if (doorSide === 'east') {
      // Partial wall on east leaving a clean 2.2m doorway
      this.addSolidWall([cx + w / 2, cz - d / 2 + 0.85], [t, h, 1.5]);
    } else if (doorSide === 'west') {
      this.addSolidWall([cx - w / 2, cz - d / 2 + 0.85], [t, h, 1.5]);
    }
    // Dark plush carpet floor pad inside the empty office room
    this.addSilentCarpet([cx, cz], w - 0.6, d - 0.6);
  }

  // Airtight Glass Partition (designed to seal flush into perimeter walls with ZERO side sneak gaps!)
  addGlassPartition([cx, cz], [sx, sy, sz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(sx, sy - 0.18, sz), glassPartitionMaterial());
    glass.position.y = sy / 2;
    g.add(glass);

    const frameMat = metalMaterial(0x52606e, 0.30, 0.65);
    const top = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.12, sz + 0.10), frameMat);
    top.position.y = sy;
    const bot = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.18, sz + 0.10), frameMat);
    bot.position.y = 0.09;
    g.add(top, bot);

    const span = Math.max(sx, sz);
    const alongX = sx >= sz;
    const count = Math.max(2, Math.round(span / 2.2) + 1);
    for (let i = 0; i < count; i++) {
      const offset = -span / 2 + (span * i) / (count - 1);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.10, sy, 0.14), frameMat);
      mullion.position.set(alongX ? offset : 0, sy / 2, alongX ? 0 : offset);
      g.add(mullion);
    }
    this.root.add(g);

    const colX = Math.max(sx, 0.50);
    const colZ = Math.max(sz, 0.50);
    this.walls.push({
      minX: cx - colX / 2, maxX: cx + colX / 2,
      minZ: cz - colZ / 2, maxZ: cz + colZ / 2,
      blocksVision: false, isGlass: true, active: true
    });
  }

  addOfficeDesk([cx, cz], [sx, sy, sz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), walnutWoodMaterial());
    base.position.y = sy / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.14, 0.10, sz + 0.14), clayMaterial(0xd8cfc2, 0.55));
    top.position.y = sy + 0.05;
    top.castShadow = true;
    g.add(base, top);

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.22, 8), metalMaterial(0x2e3540));
    stand.position.set(0, sy + 0.18, -0.1);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.50, 0.07), metalMaterial(0x232a35));
    mon.position.set(0, sy + 0.48, -0.1);
    const monGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.40, 0.02), glowingMaterial(0x284359));
    monGlass.position.set(0, sy + 0.48, -0.055);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.22), keyboardMaterial());
    kb.position.set(0, sy + 0.12, 0.24);
    g.add(stand, mon, monGlass, kb);

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 10), metalMaterial(0x3a4350));
    lampBase.position.set(sx * 0.34, sy + 0.12, -0.12);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), metalMaterial(0x3a4350));
    lampStem.position.set(sx * 0.34, sy + 0.32, -0.12);
    const lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 12), clayMaterial(0xe0a848, 0.45));
    lampHead.position.set(sx * 0.30, sy + 0.52, -0.08);
    lampHead.rotation.z = 0.4;
    g.add(lampBase, lampStem, lampHead);

    this.root.add(g);
    this.walls.push({
      minX: cx - sx / 2 - 0.08, maxX: cx + sx / 2 + 0.08,
      minZ: cz - sz / 2 - 0.08, maxZ: cz + sz / 2 + 0.08,
      blocksVision: true, isGlass: false, active: true
    });
  }

  // OFFICE STEALTH HIDING LOCKER / FILING CABINET (Full hinged door closes completely shut when hiding!)
  // facing: 'south' (+Z), 'north' (-Z), 'east' (+X), 'west' (-X)
  addHideLocker([cx, cz], facing = 'south') {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const rotMap = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 };
    g.rotation.y = rotMap[facing] || 0;

    const cabMat = metalMaterial(0x3e4d5e, 0.38, 0.62);
    const doorMat = metalMaterial(0x52657a, 0.34, 0.68);
    const darkInterior = clayMaterial(0x0d131d, 0.90);

    // Tall metallic storage cabinet shell
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.25, 0.16), cabMat);
    back.position.set(0, 1.125, -0.52);
    back.castShadow = true;
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 1.12), cabMat);
    left.position.set(-0.68, 1.125, 0);
    left.castShadow = true;
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 1.12), cabMat);
    right.position.set(0.68, 1.125, 0);
    right.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 1.16), cabMat);
    top.position.set(0, 2.28, 0);
    const floorDark = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.04, 1.02), darkInterior);
    floorDark.position.set(0, 0.025, 0);

    // Full-width hinged steel locker door (swings from open -1.12 rad to completely closed 0 rad!)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.62, 1.10, 0.56);
    doorPivot.rotation.y = -1.12;

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.14, 0.07), doorMat);
    doorPanel.position.set(0.62, 0, 0);
    doorPanel.castShadow = true;

    // Louvered vent slats on upper locker door
    const slatMat = clayMaterial(0x232d3a, 0.8);
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.055, 0.085), slatMat);
      slat.position.set(0.62, 0.66 - i * 0.12, 0.01);
      doorPivot.add(slat);
    }

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.09), metalMaterial(0xdbe5f0));
    handle.position.set(1.10, 0.0, 0.055);
    const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.04), glowingMaterial(0x00f0ff, 0.65));
    statusLed.position.set(1.06, 0.24, 0.045);
    doorPivot.add(doorPanel, handle, statusLed);

    // Subtle cyan floor hide zone indicator right in the doorway
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.62, 24), glowingMaterial(0x00f0ff, 0.45));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.04, 0.52);

    const label = makeFloatingLabel('🗄️ LOCKER', 'rgba(12,24,38,0.88)', '#7ef0ff', '#00f0ff');
    label.scale.set(1.55, 0.42, 1);
    label.position.set(0, 2.75, 0);

    g.add(back, left, right, top, floorDark, doorPivot, ring, label);
    this.root.add(g);

    // Compute world-space trigger/inside/exit points
    const fwdX = Math.sin(g.rotation.y);
    const fwdZ = Math.cos(g.rotation.y);
    const hideX = cx + fwdX * 0.55;
    const hideZ = cz + fwdZ * 0.55;
    const exitX = cx + fwdX * 0.88;
    const exitZ = cz + fwdZ * 0.88;

    // Solid back collider so guards can't see through the cabinet back
    const bx = cx - fwdX * 0.45;
    const bz = cz - fwdZ * 0.45;
    const bw = Math.abs(fwdZ) > 0.5 ? 1.52 : 0.46;
    const bd = Math.abs(fwdZ) > 0.5 ? 0.46 : 1.52;
    this.walls.push({ minX: bx - bw / 2, maxX: bx + bw / 2, minZ: bz - bd / 2, maxZ: bz + bd / 2, blocksVision: true, isGlass: false, active: true });

    this.hidingSpots.push({
      x: hideX,
      z: hideZ,
      insideX: cx,
      insideZ: cz,
      exitX,
      exitZ,
      facingYaw: g.rotation.y,
      radius: 1.12,
      node: g,
      doorPivot,
      statusLed,
      doorAngle: -1.12,
      occupied: false,
      ring,
      label,
      kind: 'locker'
    });
  }

  // REALISTIC BREAKABLE OFFICE / LAB GLASS OBJECTS (Zero weird vases or cardboard boxes!)
  // style: 'waterCooler' | 'glassDisplay' | 'coffeeTable'
  addBreakableOfficeProp([cx, cz], style = 'glassDisplay') {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    let shardColor = 0xb8ecff;
    let labelName = 'GLASS DISPLAY';
    let noiseRadius = 8.8;

    if (style === 'waterCooler') {
      shardColor = 0x70d8ff;
      labelName = 'WATER COOLER';
      noiseRadius = 8.6;
      // Sleek white-grey office water dispenser + translucent blue 5-gallon jug!
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.96, 0.54), clayMaterial(0xe4eaf0, 0.45));
      body.position.y = 0.48;
      body.castShadow = true;
      const recess = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.14), clayMaterial(0x283240));
      recess.position.set(0, 0.68, 0.24);
      const jug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.58, 16),
        new THREE.MeshPhysicalMaterial({ color: 0x55c8ff, roughness: 0.1, transparent: true, opacity: 0.62 })
      );
      jug.position.y = 1.24;
      jug.castShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.10, 12), clayMaterial(0x1f75c9));
      cap.position.y = 0.98;
      g.add(body, recess, cap, jug);
    } else if (style === 'coffeeTable') {
      shardColor = 0xd6f4ff;
      labelName = 'GLASS TABLE';
      noiseRadius = 8.2;
      // Sleek modern glass lounge coffee table with ceramic mugs
      const legMat = metalMaterial(0x2f3947);
      for (const [lx, lz] of [[-0.48, -0.28], [0.48, -0.28], [-0.48, 0.28], [0.48, 0.28]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8), legMat);
        leg.position.set(lx, 0.23, lz);
        g.add(leg);
      }
      const glassTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.72), glassPartitionMaterial());
      glassTop.position.y = 0.48;
      const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.15, 10), clayMaterial(0xf5f7fa));
      mug1.position.set(-0.22, 0.58, 0.05);
      const mug2 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.15, 10), clayMaterial(0xe05a47));
      mug2.position.set(0.18, 0.58, -0.06);
      g.add(glassTop, mug1, mug2);
    } else {
      // 'glassDisplay': Sleek Corporate / Lab Glass Prototype Display Case
      shardColor = 0xa8ecff;
      labelName = 'GLASS CASE';
      noiseRadius = 9.4;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.76), metalMaterial(0x2c3645, 0.35));
      ped.position.y = 0.36;
      ped.castShadow = true;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.68, 0.70), glassPartitionMaterial());
      cube.position.y = 1.06;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.72), metalMaterial(0x637487));
      frame.position.y = 1.41;
      const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowingMaterial(0xffd23f));
      relic.position.y = 1.02;
      g.add(ped, cube, frame, relic);
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.024, 6, 20), glowingMaterial(0xff9f43, 0.50));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    this.root.add(g);
    this.breakables.push({
      x: cx, z: cz,
      kind: style,
      labelName,
      node: g,
      shardColor,
      broken: false,
      radius: 0.76,
      noiseRadius
    });
  }

  addCoin([cx, cz], value = 30) {
    const g = new THREE.Group();
    g.position.set(cx, 0.48, cz);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xffa600,
      emissiveIntensity: 0.32,
      roughness: 0.22,
      metalness: 0.88
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.075, 16), goldMat);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 6, 16), goldMat);
    g.add(disc, rim);
    this.root.add(g);
    this.coins.push({ x: cx, z: cz, value, mesh: g, collected: false, phase: Math.random() * Math.PI * 2 });
  }

  addCoinLine(points, value = 30) {
    for (const pt of points) this.addCoin(pt, value);
  }

  addSniperPlatform([cx, cz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const wood = walnutWoodMaterial();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 2.4), wood);
    deck.position.y = 0.95;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    for (const [px, pz] of [[-1.05, -1.05], [1.05, -1.05], [-1.05, 1.05], [1.05, 1.05]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.65, 0.18), wood);
      leg.position.set(px, 0.82, pz);
      leg.castShadow = true;
      g.add(leg);
    }
    const railF = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.10, 0.10), wood);
    railF.position.set(0, 1.55, 1.05);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 2.3), wood);
    railL.position.set(-1.05, 1.55, 0);
    g.add(railF, railL);
    this.root.add(g);
    this.walls.push({ minX: cx - 1.15, maxX: cx + 1.15, minZ: cz - 1.15, maxZ: cz + 1.15, blocksVision: false, isGlass: false, active: true });
  }

  addServerRack([cx, cz], [sx, sy, sz]) {
    const side = metalMaterial(0x28303d, 0.38);
    const front = serverRackFrontMaterial(this.zone.accent);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), [side, side, side, side, front, front]);
    mesh.position.set(cx, sy / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.walls.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, blocksVision: true, isGlass: false, active: true });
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

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 0.32), metalMaterial(0x3a4350));
    post.position.set(0, 0.78, -0.18);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.12, 0.44), metalMaterial(0x5d6978, 0.42, 0.55));
    box.position.set(0, 1.05, 0);
    box.castShadow = true;
    g.add(post, box);

    const pipeMat = metalMaterial(0x8896a6, 0.32, 0.78);
    for (const px of [-0.22, 0.22]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.65, 8), pipeMat);
      pipe.position.set(px, 1.85, -0.05);
      g.add(pipe);
    }

    const signMat = fuseWarningSignMaterial(false);
    const signFront = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.04), signMat);
    signFront.position.set(0, 1.10, 0.23);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.04), signMat);
    signBack.position.set(0, 1.10, -0.23);
    g.add(signFront, signBack);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.08), clayMaterial(0xe53935, 0.45));
    lever.position.set(0.50, 1.08, 0);
    g.add(lever);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.045, 8, 28), glowingMaterial(0xffcf2e, 0.85));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.045;
    g.add(ring);

    const label = makeFloatingLabel('⚡ FUSE BOX', 'rgba(30,24,10,0.92)', '#ffd647', '#ffb800');
    label.position.set(0, 2.55, 0);
    g.add(label);

    this.root.add(g);
    this.walls.push({ minX: x - 0.52, maxX: x + 0.52, minZ: z - 0.36, maxZ: z + 0.36, blocksVision: true, isGlass: false, active: true });
    this.fuseBoxes.push({
      x, z, node: g, signs: [signFront, signBack], ring, label, triggered: false, rechargeTimer: 0, canRecharge
    });
  }

  addAirVentPair([ax, az], [bx, bz], idA, idB) {
    const buildVent = (vx, vz) => {
      const g = new THREE.Group();
      g.position.set(vx, 0, vz);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 1.45), metalGrateMaterial(1, 1));
      frame.position.y = 0.06;
      const border = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.56), metalMaterial(0x526273));
      border.position.y = 0.04;
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.038, 8, 24), glowingMaterial(0x00f0ff, 0.85));
      glow.rotation.x = Math.PI / 2;
      glow.position.y = 0.07;
      const label = makeFloatingLabel('VENT', 'rgba(10,24,34,0.88)', '#7ef0ff', '#00f0ff');
      label.scale.set(1.25, 0.42, 1);
      label.position.set(0, 1.05, 0);
      g.add(border, frame, glow, label);
      this.root.add(g);
      return { node: g, glow };
    };
    const va = buildVent(ax, az);
    const vb = buildVent(bx, bz);
    this.airVents.push({ id: idA, linkedId: idB, x: ax, z: az, glow: va.glow });
    this.airVents.push({ id: idB, linkedId: idA, x: bx, z: bz, glow: vb.glow });
  }

  addTerminal([x, z], opts = {}) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.08, 0.86), metalMaterial(0x3a4654, 0.38, 0.55));
    body.position.y = 0.54;
    body.castShadow = true;
    g.add(body);

    const kbShelf = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.46), metalMaterial(0x4b5868));
    kbShelf.position.set(0, 1.04, 0.34);
    kbShelf.rotation.x = 0.25;
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.36), keyboardMaterial());
    kb.position.set(0, 1.10, 0.36);
    kb.rotation.x = 0.25;
    g.add(kbShelf, kb);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.82, 0.56), metalMaterial(0x2c3542, 0.35, 0.48));
    hood.position.set(0, 1.48, -0.05);
    hood.castShadow = true;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.64, 0.05), computerScreenMaterial(false));
    screen.position.set(0, 1.48, 0.24);
    const backScreen = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.64, 0.05), computerScreenMaterial(false));
    backScreen.position.set(0, 1.48, -0.34);
    g.add(hood, screen, backScreen);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.055, 8, 32), glowingMaterial(0x00f0ff, 0.85));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);

    const label = makeFloatingLabel(opts.label || '💻 HACK', opts.labelBg || 'rgba(8,28,42,0.92)', opts.labelColor || '#63f0ff', opts.labelBorder || '#00f0ff');
    label.position.set(0, 2.55, 0);
    g.add(label);

    this.root.add(g);
    this.walls.push({ minX: x - 0.64, maxX: x + 0.64, minZ: z - 0.50, maxZ: z + 0.58, blocksVision: true, isGlass: false, active: true });
    this.terminals.push({
      x, z,
      screens: [screen, backScreen],
      ring, label,
      progress: 0,
      hacked: false,
      isDisruptor: Boolean(opts.isDisruptor),
      rechargeTimer: 0
    });
  }

  addShieldDisruptor([x, z]) {
    this.addTerminal([x, z], {
      isDisruptor: true,
      label: '⚡ DISRUPT BOSS',
      labelBg: 'rgba(34,12,48,0.94)',
      labelColor: '#f0abfc',
      labelBorder: '#d946ef'
    });
  }

  addExplosiveBarrel([x, z]) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.18, 14), clayMaterial(0xd62828, 0.42));
    body.position.y = 0.59; body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.445, 0.445, 0.24, 14), glowingMaterial(0xffb703, 0.92));
    stripe.position.y = 0.62;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 14), metalMaterial(0x2b303a));
    cap.position.y = 1.18;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.032, 6, 20), glowingMaterial(0xff5a36, 0.65));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.04;
    const label = makeFloatingLabel('💥 FUEL', 'rgba(44,12,12,0.92)', '#ff9442', '#ff4d2e');
    label.scale.set(1.25, 0.38, 1);
    label.position.set(0, 1.72, 0);
    g.add(body, stripe, cap, ring, label);
    this.root.add(g);
    this.walls.push({ minX: x - 0.46, maxX: x + 0.46, minZ: z - 0.46, maxZ: z + 0.46, blocksVision: false, isGlass: false, active: true });
    this.barrels.push({ x, z, node: g, exploded: false, blastRadius: 4.8 });
  }

  addLaserGrid([ax, az], [bx, bz], cycle, phase) {
    const postMat = metalMaterial(0x3b4450);
    const emitterMat = glowingMaterial(0xff3340);
    for (const [px, pz] of [[ax, az], [bx, bz]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.55, 10), postMat);
      post.position.set(px, 0.77, pz);
      post.castShadow = true;
      this.root.add(post);
      for (const h of [0.42, 0.84, 1.24]) {
        const node = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), emitterMat);
        node.position.set(px, h, pz);
        this.root.add(node);
      }
      this.walls.push({ minX: px - 0.22, maxX: px + 0.22, minZ: pz - 0.22, maxZ: pz + 0.22, blocksVision: false, isGlass: false, active: true });
    }
    const dx = bx - ax, dz = bz - az;
    const length = Math.hypot(dx, dz);
    const beamGroup = new THREE.Group();
    beamGroup.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    beamGroup.rotation.y = Math.atan2(dx, dz);
    const laserMat = glowingMaterial(0xff2938, 0.90);
    for (const h of [0.42, 0.84, 1.24]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, length, 8), laserMat);
      b.position.y = h;
      b.rotation.x = Math.PI / 2;
      beamGroup.add(b);
    }
    this.root.add(beamGroup);
    this.laserGrids.push({ ax, az, bx, bz, beamGroup, cycle, activeFraction: 0.65, phase, active: true });
  }

  addEnemy(archetype, waypoints, speed, visionRange, halfAngle, opts = {}) {
    const [sx, sz] = waypoints[0];
    let yaw = opts.initialYaw;
    if (yaw === undefined) {
      yaw = waypoints.length > 1
        ? Math.atan2(-(waypoints[1][0] - sx), -(waypoints[1][1] - sz))
        : Math.PI;
    }
    const rig = makeEnemyRig(archetype, this.contract.guardStyle, this.contract.bossStyle);
    const baseY = opts.elevatedY || 0;
    rig.root.position.set(sx, baseY, sz);
    rig.root.rotation.y = yaw;
    this.root.add(rig.root);

    let visionCone = null, visionGeo = null, visionMat = null, laserBeam = null;
    if (archetype === 'laserSniper') {
      visionMat = glowingMaterial(0xff2e3d, 0.94);
      laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.0, 8), visionMat);
      laserBeam.rotation.x = Math.PI / 2;
      laserBeam.position.set(0, 0.92, -0.5);
      rig.root.add(laserBeam);
    } else {
      const col = archetype === 'bossWarden' ? 0xff6b47 : 0xffe566;
      const res = makeDynamicVisionCone(visionRange, halfAngle, col, 0.42);
      visionCone = res.mesh;
      visionGeo = res.geo;
      visionMat = res.mat;
      rig.root.add(visionCone);
    }

    const maxHealth = archetype === 'bossWarden' ? 5 : 1;
    this.enemies.push({
      id: Math.random().toString(36).slice(2),
      archetype, rig,
      bossStyle: this.contract.bossStyle,
      bossName: this.contract.bossName,
      x: sx, y: baseY, z: sz, yaw,
      waypoints, wpIndex: 0, speed, visionRange, halfAngle,
      alive: true, health: maxHealth, maxHealth,
      stunRemaining: 0, chillRemaining: 0, burnRemaining: 0, burnAccum: 0,
      suspicion: 0, investigateTarget: null, investigateTimer: 0,
      highAlertTimer: 0, searchQueue: [],
      sweepBaseYaw: yaw, sweepAngle: opts.sweepAngle || 0, sweepSpeed: opts.sweepSpeed || 0.8, sweepPhase: 0,
      sonarCooldown: 3.2, walkPhase: 0,
      bossSkillCD: 3.4, bossEscapeRem: 0, bossInvulnRem: 0,
      visionCone, visionGeo, visionMat, laserBeam
    });
  }

  buildExitLift(exitX, exitZ) {
    const g = new THREE.Group();
    g.position.set(exitX, 0, exitZ);

    const steel = metalMaterial(0x8c9aa8, 0.28, 0.82);
    const darkSteel = metalMaterial(0x3a4450, 0.35, 0.72);
    const cabinWood = walnutWoodMaterial();

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.75, 0.25), cabinWood);
    backWall.position.set(0, 1.375, -1.65);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.75, 2.1), cabinWood);
    sideL.position.set(-1.55, 1.375, -0.65);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.75, 2.1), cabinWood);
    sideR.position.set(1.55, 1.375, -0.65);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 2.2), darkSteel);
    roof.position.set(0, 2.78, -0.65);
    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.06, 2.1), glowingMaterial(0x38f2a6, 0.32));
    cabinFloor.position.set(0, 0.04, -0.60);
    g.add(backWall, sideL, sideR, roof, cabinFloor);

    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.8, 0.42), steel);
    jambL.position.set(-1.62, 1.4, 0.42);
    const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.8, 0.42), steel);
    jambR.position.set(1.62, 1.4, 0.42);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.52, 0.48), darkSteel);
    lintel.position.set(0, 2.66, 0.42);
    g.add(jambL, jambR, lintel);

    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.38, 0.14), steel);
    leftDoor.position.set(-0.72, 1.19, 0.38);
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.38, 0.14), steel);
    rightDoor.position.set(0.72, 1.19, 0.38);
    g.add(leftDoor, rightDoor);

    const headerSign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.44, 0.08), liftHeaderMaterial(false));
    headerSign.position.set(0, 2.68, 0.68);
    g.add(headerSign);

    const btnPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.06), darkSteel);
    btnPlate.position.set(1.62, 1.25, 0.65);
    const callLight = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), glowingMaterial(0xff4d5a));
    callLight.position.set(1.62, 1.28, 0.70);
    g.add(btnPlate, callLight);

    const floorMat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 1.4), glowingMaterial(0xff525e, 0.35));
    floorMat.position.set(0, 0.03, 1.05);
    g.add(floorMat);

    const label = makeFloatingLabel('EXIT LIFT (LOCKED)', 'rgba(32,14,18,0.92)', '#ff858f', '#ff4d5a');
    label.scale.set(2.35, 0.60, 1);
    label.position.set(0, 3.45, 0.65);
    g.add(label);

    this.root.add(g);

    this.walls.push({ minX: exitX - 1.85, maxX: exitX - 1.40, minZ: exitZ - 1.75, maxZ: exitZ + 0.65, blocksVision: true, isGlass: false, active: true });
    this.walls.push({ minX: exitX + 1.40, maxX: exitX + 1.85, minZ: exitZ - 1.75, maxZ: exitZ + 0.65, blocksVision: true, isGlass: false, active: true });
    this.walls.push({ minX: exitX - 1.80, maxX: exitX + 1.80, minZ: exitZ - 1.80, maxZ: exitZ - 1.45, blocksVision: true, isGlass: false, active: true });
    const doorCollider = { minX: exitX - 1.45, maxX: exitX + 1.45, minZ: exitZ + 0.15, maxZ: exitZ + 0.62, blocksVision: true, isGlass: false, active: true };
    this.walls.push(doorCollider);

    return { group: g, leftDoor, rightDoor, headerSign, callLight, floorMat, label, doorCollider, doorOpenProgress: 0 };
  }

  addHostage([x, z], facingYaw = 0) {
    const rig = makeHostageRig(0x38f59e);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = facingYaw;

    const label = makeFloatingLabel('🆘 RESCUE', 'rgba(8,38,28,0.94)', '#5cf5b0', '#38f59e');
    label.position.set(0, 2.05, 0);
    rig.root.add(label);

    this.root.add(rig.root);
    this.hostages.push({
      x, z,
      rig,
      label,
      ring: rig.ring,
      progress: 0,
      rescued: false,
      extractAnim: 0
    });
  }

  addSabotageCore([x, z]) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.34, 12), metalMaterial(0x2d3748, 0.32, 0.72));
    base.position.y = 0.17; base.castShadow = true;
    const coreMat = glowingMaterial(0xff5a36, 0.94);
    const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.56, 14), coreMat);
    coreMesh.position.y = 1.06; coreMesh.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.28, 12), metalMaterial(0x3a4659, 0.3, 0.75));
    cap.position.y = 1.94; cap.castShadow = true;

    const rings = [];
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 8, 20), glowingMaterial(0xffb703, 0.92));
      r.position.y = 0.82 + i * 0.50;
      r.rotation.x = Math.PI / 2 + (i === 0 ? 0.25 : -0.25);
      g.add(r);
      rings.push(r);
    }

    // 4 protective steel struts around the core
    const strutMat = metalMaterial(0x4b5868);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.66, 0.10), strutMat);
      strut.position.set(Math.cos(a) * 0.58, 1.08, Math.sin(a) * 0.58);
      g.add(strut);
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.055, 8, 30), glowingMaterial(0xff6b38, 0.85));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;

    const label = makeFloatingLabel('💣 SABOTAGE', 'rgba(46,16,12,0.94)', '#ffad5c', '#ff5a36');
    label.position.set(0, 2.62, 0);
    g.add(base, coreMesh, cap, ring, label);

    this.root.add(g);
    this.walls.push({ minX: x - 0.82, maxX: x + 0.82, minZ: z - 0.82, maxZ: z + 0.82, blocksVision: true, isGlass: false, active: true });
    this.sabotageTargets.push({
      x, z,
      group: g,
      coreMesh,
      rings,
      ring,
      label,
      progress: 0,
      state: 'intact', // 'intact' | 'armed' | 'destroyed'
      fuseRem: 0,
      beepTimer: 0,
      c4Mesh: null
    });
  }

  addSniperBalcony(zEdge, depthBalcony) {
    // Raised sleek steel sniper deck along the south edge (walkable perch overlooking courtyard!)
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(this.width - 0.8, 0.14, depthBalcony),
      metalMaterial(0x283546, 0.45, 0.55)
    );
    deck.position.set(0, 0.07, zEdge + depthBalcony * 0.5);
    deck.receiveShadow = true;
    this.root.add(deck);

    // Waist-high glass/steel parapet separating Sniper Balcony from Courtyard below
    // (blocks walking across, does NOT block vision or gunfire so sniper & retaliating guards can shoot over it!)
    const railGlass = new THREE.Mesh(
      new THREE.BoxGeometry(this.width - 0.8, 0.82, 0.18),
      glassPartitionMaterial()
    );
    railGlass.position.set(0, 0.48, zEdge);
    const railTop = new THREE.Mesh(
      new THREE.BoxGeometry(this.width - 0.7, 0.10, 0.28),
      metalMaterial(0x52657a, 0.25, 0.75)
    );
    railTop.position.set(0, 0.92, zEdge);
    const railGlow = new THREE.Mesh(
      new THREE.BoxGeometry(this.width - 1.0, 0.04, 0.04),
      glowingMaterial(this.contract.accentHex, 0.85)
    );
    railGlow.position.set(0, 0.98, zEdge);
    this.root.add(railGlass, railTop, railGlow);

    this.walls.push({
      minX: -this.width / 2, maxX: this.width / 2,
      minZ: zEdge - 0.26, maxZ: zEdge + 0.26,
      blocksVision: false, isGlass: true, isParapet: true, active: true
    });
  }

  finish(spawn, exit) {
    const lift = this.mode === 'sniper' ? null : this.buildExitLift(exit[0], exit[1]);
    return {
      floorIndex: this.floorIndex,
      contract: this.contract,
      mode: this.mode,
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
      coins: this.coins,
      breakables: this.breakables,
      barrels: this.barrels,
      hostages: this.hostages,
      sabotageTargets: this.sabotageTargets,
      corpses: [],
      hazards: [],
      bossBombs: [],
      gasClouds: [],
      enemies: this.enemies,
      fuseBoxes: this.fuseBoxes,
      airVents: this.airVents,
      terminals: this.terminals,
      laserGrids: this.laserGrids
    };
  }
}

// Per-Contract Mission Schedule (every contract blends Stealth, Hostage Rescue, Sabotage, Mobile Sniper & Boss!)
const CONTRACT_SCHEDULES = {
  obsidianSpire:  { 1: 'elimination', 2: 'rescue',    3: 'sniper', 4: 'sabotage', 5: 'boss' },
  crimsonFoundry: { 1: 'sabotage',    2: 'dataHeist', 3: 'sniper', 4: 'rescue',   5: 'boss' },
  glacierLab:     { 1: 'rescue',      2: 'sabotage',  3: 'sniper', 4: 'hybrid',   5: 'boss' },
  neonCitadel:    { 1: 'dataHeist',   2: 'rescue',    3: 'sniper', 4: 'sabotage', 5: 'boss' }
};

function buildEliminationFloor(index, flip, c) {
  const b = new FloorBuilder(
    index, 20, 26,
    { type: 'elimination', targetKOs: 4, targetHacks: 0 },
    `ELIMINATION (${c.name}): Approach guards to auto-unleash your elemental power! Eliminate 4 guards, use the Air Vent or Fuse Box to cross the sealed glass barrier, hide inside Security Lockers, and board the EXIT LIFT.`,
    ['Eliminate 4 guards with your auto-power', 'Use VENT or Fuse Box to cross the sealed glass', 'Board the north EXIT LIFT when unlocked'],
    c, 'stealth'
  );
  b.addPerimeterWalls();

  b.addSolidWall([-6.4, 5.8], [7.2, 2.4, 0.7]);
  b.addSolidWall([6.4, 5.8], [7.2, 2.4, 0.7]);
  b.addOfficeDesk([0, 1.8], [3.6, 1.1, 1.3]);

  b.addGlassPartition([-6.0, -2.6], [8.0, 2.4, 0.24]);
  b.addGlassPartition([6.0, -2.6], [8.0, 2.4, 0.24]);
  b.addLaserGrid([-2.0, -2.6], [2.0, -2.6], 4.4, 0.3);

  b.addSideOfficeAlcove([-6.8, -8.2], 5.6, 4.4, 'east');
  b.addSideOfficeAlcove([6.8, -8.2], 5.6, 4.4, 'west');

  b.addHideLocker([-8.95, 9.2], 'east');
  b.addHideLocker([8.95, 9.2], 'west');
  b.addHideLocker([-8.95, -0.4], 'east');
  b.addHideLocker([8.95, -5.2], 'west');

  b.addBreakableOfficeProp([-3.4, 4.6], 'waterCooler');
  b.addBreakableOfficeProp([3.4, 4.6], 'glassDisplay');
  b.addBreakableOfficeProp([5.6, -0.2], 'coffeeTable');
  b.addBreakableOfficeProp([-2.8, -6.2], 'glassDisplay');

  b.addCoinLine([
    [-6.0, 8.2], [6.0, 8.2], [-4.8, 0.4], [5.4, 3.0],
    [-6.4, -8.2], [6.4, -8.2], [0, -6.2], [-2.2, -10.8], [2.2, -10.8]
  ]);

  b.addSilentCarpet([0, 7.6], 3.2, 6.2);
  b.addMetalGrate([0, -2.6], 3.8, 2.6);
  b.addFuseBox([-8.4, 3.8]);
  b.addAirVentPair([-7.8, 1.2], [-7.8, -5.0], 1, 2);

  b.addEnemy('patrolGuard', [[-6 * flip, 3.4], [6 * flip, 3.4]], 2.0, 6.4, 0.44);
  b.addEnemy('patrolGuard', [[-6.2, -0.4], [4.2, -0.4]], 2.05, 6.4, 0.44);
  b.addEnemy('patrolGuard', [[5.4, -4.8], [-3.2, -4.8]], 2.1, 6.4, 0.44);
  b.addEnemy('patrolGuard', [[-3.6, -10.8], [3.6, -10.8]], 2.15, 6.6, 0.46);
  return b.finish([0, 10.6], [0, -12.8]);
}

function buildDataHeistFloor(index, flip, c) {
  const b = new FloorBuilder(
    index, 22, 28,
    { type: 'dataHeist', targetKOs: 0, targetHacks: 2 },
    `DATA HEIST (${c.name}): Hack both blue COMPUTER TERMINALS (stand in their cyan rings for 2s), then escape via the north EXIT LIFT. Clear with 0 alarms for a +$220 Ghost Bonus!`,
    ['Hack 2 Computer Terminals (hold 2s each)', 'Use West VENT or Fuse Box past sealed glass', 'Board the EXIT LIFT (0 alarms = Ghost Bonus)'],
    c, 'stealth'
  );
  b.addPerimeterWalls();

  b.addGlassPartition([-6.6, 4.6], [8.8, 2.4, 0.24]);
  b.addGlassPartition([6.6, 4.6], [8.8, 2.4, 0.24]);
  b.addLaserGrid([-2.2, 4.6], [2.2, 4.6], 4.4, 0.2);

  b.addServerRack([-5.8, -0.4], [3.6, 2.4, 1.4]);
  b.addServerRack([5.8, -0.4], [3.6, 2.4, 1.4]);
  b.addServerRack([0, -4.8], [4.4, 2.4, 1.4]);
  b.addOfficeDesk([0, -9.8], [3.8, 1.1, 1.3]);

  b.addHideLocker([-9.95, 9.2], 'east');
  b.addHideLocker([9.95, 9.2], 'west');
  b.addHideLocker([-9.95, 1.4], 'east');
  b.addHideLocker([9.95, 1.4], 'west');
  b.addHideLocker([-9.95, -9.4], 'east');
  b.addHideLocker([9.95, -9.4], 'west');

  b.addBreakableOfficeProp([-3.4, 6.1], 'waterCooler');
  b.addBreakableOfficeProp([3.4, 6.1], 'glassDisplay');
  b.addBreakableOfficeProp([-3.0, -2.6], 'glassDisplay');
  b.addBreakableOfficeProp([3.0, -2.6], 'glassDisplay');

  b.addCoinLine([
    [-8.2, 11.0], [8.2, 11.0], [-8.4, -3.2], [8.4, -3.2],
    [-2.8, 1.6], [2.8, 1.6], [-5.8, -7.8], [5.8, -7.8], [-3.0, -11.8], [3.0, -11.8]
  ]);

  b.addMetalGrate([0, 4.6], 4.2, 2.8);
  b.addMetalGrate([0, -1.6], 4.0, 3.2);
  b.addSilentCarpet([-9.0, -3.4], 2.2, 8.6);
  b.addSilentCarpet([9.0, -3.4], 2.2, 8.6);
  b.addTerminal([-5.8, -3.2]);
  b.addTerminal([5.8, -3.2]);
  b.addFuseBox([9.2, 7.8]);
  b.addAirVentPair([-9.2, 7.4], [-9.2, -6.2], 1, 2);

  b.addEnemy('patrolGuard', [[-7.6 * flip, 7.6], [7.6 * flip, 7.6]], 2.1, 6.5, 0.44);
  b.addEnemy('detectorDrone', [[-6.0, 1.8], [-1.6, 1.8], [-1.6, -7.2], [-6.0, -7.2]], 2.0, 5.2, 0.48);
  b.addEnemy('detectorDrone', [[6.0, -7.2], [1.6, -7.2], [1.6, 1.8], [6.0, 1.8]], 2.0, 5.2, 0.48);
  b.addEnemy('patrolGuard', [[-7.0, -11.6], [7.0, -11.6]], 2.2, 6.8, 0.45);
  return b.finish([0, 11.6], [0, -13.8]);
}

function buildHostageRescueFloor(index, flip, c) {
  const count = index >= 4 ? 3 : 2;
  const b = new FloorBuilder(
    index, 22, 28,
    { type: 'rescue', targetRescues: count, targetKOs: 0, targetHacks: 0 },
    `HOSTAGE RESCUE (${c.name}): Infiltrate the detention cells and stand beside all ${count} VIP Hostages (green 🆘 RESCUE rings) for 1.5s to untie & extract them! Watch out for patrolling guards and escape via the north EXIT LIFT.`,
    [`Rescue all ${count} VIP Hostages (hold 1.5s beside each)`, 'Use Air Vents & Lockers to slip past cell guards', 'Board the EXIT LIFT once all hostages are safe'],
    c, 'stealth'
  );
  b.addPerimeterWalls();

  // Detention cell alcoves & glass viewing walls
  b.addSideOfficeAlcove([-7.2, 3.6], 6.4, 5.2, 'east');
  b.addSideOfficeAlcove([7.2, 3.6], 6.4, 5.2, 'west');

  b.addGlassPartition([-6.6, -2.6], [8.8, 2.4, 0.24]);
  b.addGlassPartition([6.6, -2.6], [8.8, 2.4, 0.24]);
  b.addLaserGrid([-2.2, -2.6], [2.2, -2.6], 4.2, 0.6);

  b.addSolidWall([0, -7.2], [4.6, 2.4, 1.2]);
  b.addOfficeDesk([-6.2, -7.8], [3.2, 1.1, 1.3]);
  b.addOfficeDesk([6.2, -7.8], [3.2, 1.1, 1.3]);

  // Hostages held in guarded rooms!
  b.addHostage([-7.6, 3.6], Math.PI / 2);
  b.addHostage([7.6, 3.6], -Math.PI / 2);
  if (count >= 3) {
    b.addHostage([0, -9.8], 0);
  }

  b.addHideLocker([-9.95, 10.0], 'east');
  b.addHideLocker([9.95, 10.0], 'west');
  b.addHideLocker([-9.95, -5.2], 'east');
  b.addHideLocker([9.95, -5.2], 'west');

  b.addBreakableOfficeProp([-3.0, 6.2], 'waterCooler');
  b.addBreakableOfficeProp([3.0, 6.2], 'coffeeTable');
  b.addBreakableOfficeProp([-3.2, -4.8], 'glassDisplay');
  b.addBreakableOfficeProp([3.2, -4.8], 'glassDisplay');

  b.addCoinLine([
    [-5.8, 10.2], [5.8, 10.2], [0, 3.6], [-4.0, -0.4], [4.0, -0.4],
    [-6.6, -11.0], [6.6, -11.0]
  ]);

  b.addSilentCarpet([0, 6.4], 3.8, 8.2);
  b.addMetalGrate([0, -2.6], 4.2, 2.6);
  b.addFuseBox([-9.2, 0.2]);
  b.addAirVentPair([9.0, 7.6], [9.0, -7.2], 1, 2);

  b.addEnemy('patrolGuard', [[-3.4 * flip, 6.6], [3.4 * flip, 6.6], [3.4 * flip, 0.4], [-3.4 * flip, 0.4]], 2.1, 6.4, 0.44);
  b.addEnemy('shieldGuard', [[-6.8, -0.2], [6.8, -0.2]], 1.9, 6.0, 0.46);
  b.addEnemy('detectorDrone', [[-7.2, -5.2], [7.2, -5.2]], 2.1, 5.2, 0.48);
  b.addEnemy('patrolGuard', [[-6.5, -11.4], [6.5, -11.4]], 2.2, 6.6, 0.45);
  return b.finish([0, 11.6], [0, -13.8]);
}

function buildSabotageFloor(index, flip, c) {
  const count = index >= 4 ? 3 : 2;
  const b = new FloorBuilder(
    index, 24, 30,
    { type: 'sabotage', targetSabotages: count, targetKOs: 0, targetHacks: 0 },
    `C4 SABOTAGE (${c.name}): Stand beside each glowing Reactor Core (💣 SABOTAGE ring) for 1.6s to plant a timed C4 charge! Sprint clear before the 2.5s detonation blast — explosions also eliminate nearby guards & alert the floor, so relocate fast!`,
    [`Plant C4 & destroy all ${count} Reactor Cores`, 'Sprint clear before the 2.5s C4 blast detonates!', 'Relocate to cover/lockers when explosions alert guards', 'Board the EXIT LIFT once all cores are destroyed'],
    c, 'stealth'
  );
  b.addPerimeterWalls();

  b.addSolidWall([-6.8, 6.6], [7.6, 2.4, 0.85]);
  b.addSolidWall([6.8, 6.6], [7.6, 2.4, 0.85]);
  b.addServerRack([0, 2.4], [4.0, 2.4, 1.4]);

  b.addGlassPartition([-7.4, -2.4], [8.8, 2.4, 0.24]);
  b.addGlassPartition([7.4, -2.4], [8.8, 2.4, 0.24]);
  b.addLaserGrid([-3.0, -2.4], [3.0, -2.4], 4.2, 0.4);

  b.addServerRack([-6.4, -8.4], [3.4, 2.4, 1.4]);
  b.addServerRack([6.4, -8.4], [3.4, 2.4, 1.4]);

  // Glowing Reactor Cores to sabotage with timed C4!
  b.addSabotageCore([-7.2, 1.6]);
  b.addSabotageCore([7.2, 1.6]);
  if (count >= 3) {
    b.addSabotageCore([0, -9.2]);
  }

  // Bonus Explosive Fuel Barrels for creative chain blasts!
  b.addExplosiveBarrel([-3.4, -5.6]);
  b.addExplosiveBarrel([3.4, -5.6]);

  b.addHideLocker([-10.95, 10.6], 'east');
  b.addHideLocker([10.95, 10.6], 'west');
  b.addHideLocker([-10.95, -0.4], 'east');
  b.addHideLocker([10.95, -0.4], 'west');
  b.addHideLocker([-10.95, -11.6], 'east');
  b.addHideLocker([10.95, -11.6], 'west');

  b.addBreakableOfficeProp([-3.2, 8.6], 'waterCooler');
  b.addBreakableOfficeProp([3.2, 8.6], 'glassDisplay');

  b.addCoinLine([
    [-7.8, 11.4], [7.8, 11.4], [-3.8, 4.4], [3.8, 4.4],
    [-8.2, -5.4], [8.2, -5.4], [-4.2, -12.2], [4.2, -12.2]
  ]);

  b.addSilentCarpet([0, 9.6], 3.8, 6.2);
  b.addMetalGrate([0, -2.4], 5.6, 2.6);
  b.addFuseBox([-10.0, 4.6]);
  b.addFuseBox([10.0, -6.2]);
  b.addAirVentPair([-9.6, 8.2], [-9.6, -6.6], 1, 2);
  b.addAirVentPair([9.6, 8.2], [9.6, -6.6], 3, 4);

  b.addEnemy('patrolGuard', [[-8.0 * flip, 4.4], [8.0 * flip, 4.4]], 2.15, 6.5, 0.44);
  b.addEnemy('shieldGuard', [[-4.8, -0.2], [4.8, -0.2]], 1.95, 6.2, 0.46);
  b.addEnemy('detectorDrone', [[-7.6, -5.8], [-1.8, -5.8], [-1.8, -11.6], [-7.6, -11.6]], 2.1, 5.2, 0.48);
  b.addEnemy('detectorDrone', [[7.6, -11.6], [1.8, -11.6], [1.8, -5.8], [7.6, -5.8]], 2.1, 5.2, 0.48);
  b.addEnemy('patrolGuard', [[-5.6, -12.4], [5.6, -12.4]], 2.25, 6.6, 0.45);
  return b.finish([0, 12.6], [0, -14.8]);
}

function buildSniperFloor(index, flip, c) {
  // FLOOR 3: MOBILE SNIPER OVERWATCH! Walkable Sniper Balcony + Cover Pillars + Lockers + Guard Retaliation!
  const b = new FloorBuilder(
    index, 26, 28,
    { type: 'sniper', targetKOs: 5, targetHacks: 0 },
    `MOBILE SNIPER OVERWATCH (${c.name}): Move along the south Sniper Balcony with the joystick, drag the top area to aim your laser crosshair, toggle 🔭 SCOPE for 2.5× zoom, and tap 🎯 FIRE! When guards find a body or hear shots, they RETALIATE at your last firing position — relocate behind cover or duck inside a Locker!`,
    ['Snipe all 5 patrolling targets in the courtyard below', 'Move between cover pillars & lockers when guards retaliate', 'Shoot red 💥 FUEL barrels for explosive chain KOs'],
    c, 'sniper'
  );
  b.addPerimeterWalls();

  // Walkable Sniper Balcony along south side (z = 7.4 .. 13.6) with parapet at z = 7.4!
  b.addSniperBalcony(7.4, 6.2);

  // 3 Solid Sniper Cover Pillars along the balcony so player can duck/reposition under counter-fire!
  b.addSolidWall([-7.2, 8.9], [2.4, 2.2, 0.85]);
  b.addSolidWall([0, 8.9], [2.6, 2.2, 0.85]);
  b.addSolidWall([7.2, 8.9], [2.4, 2.2, 0.85]);

  // 3 Security Lockers along back wall of the Sniper Balcony for total concealment during retaliation!
  b.addHideLocker([-9.4, 12.85], 'north');
  b.addHideLocker([0, 12.85], 'north');
  b.addHideLocker([9.4, 12.85], 'north');
  b.addSilentCarpet([0, 10.9], 20.0, 2.6);

  // Courtyard below (z = -12.6 .. +6.4) with desks, walls, glass skylights & explosive fuel barrels!
  b.addOfficeDesk([-6.2, 3.0], [3.6, 1.1, 1.4]);
  b.addOfficeDesk([6.2, 3.0], [3.6, 1.1, 1.4]);
  b.addSolidWall([0, -1.0], [4.2, 2.2, 1.2]);
  b.addGlassPartition([-7.5, -4.4], [5.8, 2.1, 0.24]);
  b.addGlassPartition([7.5, -4.4], [5.8, 2.1, 0.24]);
  b.addServerRack([-5.2, -8.8], [3.4, 2.2, 1.3]);
  b.addServerRack([5.2, -8.8], [3.4, 2.2, 1.3]);

  // Explosive Fuel Barrels placed near patrol choke points!
  b.addExplosiveBarrel([-3.4, 2.6]);
  b.addExplosiveBarrel([3.4, -3.0]);
  b.addExplosiveBarrel([0, -8.6]);

  b.addFuseBox([-9.8, -1.2]);
  b.addMetalGrate([0, -4.6], 6.4, 2.6);

  // 5 active roaming targets across the sniper courtyard below!
  b.addEnemy('patrolGuard', [[-9.2 * flip, 5.0], [9.2 * flip, 5.0]], 2.2, 6.8, 0.44);
  b.addEnemy('patrolGuard', [[-9.0, 0.4], [-2.8, 0.4], [-2.8, -6.0], [-9.0, -6.0]], 2.25, 6.8, 0.44);
  b.addEnemy('shieldGuard', [[9.0, -6.0], [2.8, -6.0], [2.8, 0.4], [9.0, 0.4]], 2.1, 6.4, 0.46);
  b.addEnemy('detectorDrone', [[-6.5, -10.8], [6.5, -10.8]], 2.35, 5.6, 0.48);
  b.addEnemy('patrolGuard', [[7.2, -11.4], [-7.2, -11.4]], 2.3, 6.8, 0.45);
  return b.finish([0, 10.9], [0, -13.6]);
}

function buildHybridFloor(index, flip, c) {
  const b = new FloorBuilder(
    index, 24, 32,
    { type: 'hybrid', targetKOs: 4, targetHacks: 2 },
    `HIGH SECURITY (${c.name}): Eliminate 4 guards (watch Shield Guards & Laser Snipers!) and hack both COMPUTER TERMINALS, then take the EXIT LIFT. Use Vents or Fuse Boxes to cross sealed barriers.`,
    ['Eliminate 4 security targets', 'Hack 2 Computer Terminals', 'Cross sealed barriers via Vents / Fuse Boxes', 'Board the EXIT LIFT'],
    c, 'stealth'
  );
  b.addPerimeterWalls();

  b.addOfficeDesk([-5.5, 8.6], [3.8, 1.15, 1.4]);
  b.addOfficeDesk([5.5, 8.6], [3.8, 1.15, 1.4]);

  b.addSolidWall([-7.7, 2.2], [8.6, 2.5, 0.9]);
  b.addSolidWall([7.7, 2.2], [8.6, 2.5, 0.9]);
  b.addLaserGrid([-3.4, 2.2], [3.4, 2.2], 4.0, 0.4);

  b.addServerRack([0, -1.8], [4.2, 2.5, 1.6]);

  b.addGlassPartition([-7.7, -6.8], [8.6, 2.4, 0.24]);
  b.addGlassPartition([7.7, -6.8], [8.6, 2.4, 0.24]);
  b.addLaserGrid([-3.4, -6.8], [3.4, -6.8], 4.4, 2.1);

  b.addSolidWall([0, -11.0], [4.6, 2.5, 0.9]);
  b.addSniperPlatform([-7.6, -9.4]);

  b.addHideLocker([-10.95, 11.4], 'east');
  b.addHideLocker([10.95, 11.4], 'west');
  b.addHideLocker([-10.95, -1.8], 'east');
  b.addHideLocker([10.95, -1.8], 'west');
  b.addHideLocker([-10.95, -13.2], 'east');
  b.addHideLocker([10.95, -13.2], 'west');

  b.addBreakableOfficeProp([0, 7.2], 'coffeeTable');
  b.addBreakableOfficeProp([-3.4, -2.2], 'glassDisplay');
  b.addBreakableOfficeProp([3.4, -2.2], 'waterCooler');
  b.addBreakableOfficeProp([0, -8.8], 'coffeeTable');

  b.addCoinLine([
    [-9.2, 5.2], [9.2, 5.2], [-3.2, 0.2], [3.2, 0.2],
    [-8.2, -4.6], [8.2, -4.6], [-3.8, -13.2], [3.8, -13.2]
  ]);

  b.addSilentCarpet([0, 9.2], 3.8, 8.4);
  b.addSilentCarpet([0, -4.8], 4.0, 4.4);
  b.addMetalGrate([0, 2.2], 6.4, 2.6);
  b.addMetalGrate([0, -6.8], 6.4, 2.6);
  b.addTerminal([-8.0, -2.0]);
  b.addTerminal([8.0, -2.0]);
  b.addFuseBox([-10.2, 7.0]);
  b.addFuseBox([10.2, -4.4]);
  b.addAirVentPair([10.0, 8.8], [10.0, -9.6], 1, 2);

  b.addEnemy('shieldGuard', [[-6.2 * flip, 5.2], [6.2 * flip, 5.2]], 1.9, 6.2, 0.46);
  b.addEnemy('detectorDrone', [[-5.0, -0.2], [-5.0, -4.8], [-8.8, -4.8], [-8.8, -0.2]], 2.15, 5.4, 0.50);
  b.addEnemy('detectorDrone', [[5.0, -4.8], [5.0, -0.2], [8.8, -0.2], [8.8, -4.8]], 2.15, 5.4, 0.50);
  b.addEnemy('laserSniper', [[-7.6, -9.4]], 0, 11.2, 0.14, { initialYaw: Math.PI + 0.45, sweepAngle: 0.65, sweepSpeed: 0.85, elevatedY: 1.0 });
  b.addEnemy('shieldGuard', [[5.5, -9.2], [5.5, -13.0], [-5.5, -13.0]], 2.0, 6.4, 0.46);
  b.addEnemy('patrolGuard', [[-3.0, -4.6], [3.0, -4.6]], 2.2, 6.6, 0.45);
  return b.finish([0, 13.6], [0, -15.8]);
}

function buildBossFloor(index, flip, c) {
  const b = new FloorBuilder(
    index, 24, 28,
    { type: 'boss', targetKOs: 0, targetHacks: 0 },
    `TOP FLOOR BOSS — ${c.bossName.toUpperCase()}: Defeat the ${c.bossName} (5 HP)! It throws arcing bombs, leaves toxic/elemental hazard trails when escaping, and fires 3-shot bursts. Hack the purple ⚡ DISRUPT BOSS consoles to shatter its shield & stun it, dodge bombs & toxic clouds, and board the EXIT LIFT!`,
    [`Defeat ${c.bossName} (5 HP — throws bombs & escapes with hazard trails!)`, 'Hack ⚡ DISRUPT BOSS consoles to stun & break shield', 'Dodge arcing bombs & lingering toxic/elemental clouds', 'Board the EXIT LIFT to clear the contract'],
    c, 'stealth'
  );
  b.addPerimeterWalls();

  b.addSolidWall([-5.8, 4.6], [2.4, 2.6, 2.4]);
  b.addSolidWall([5.8, 4.6], [2.4, 2.6, 2.4]);
  b.addSolidWall([-5.8, -4.6], [2.4, 2.6, 2.4]);
  b.addSolidWall([5.8, -4.6], [2.4, 2.6, 2.4]);
  b.addGlassPartition([-9.8, 0], [0.24, 2.2, 8.8]);
  b.addGlassPartition([9.8, 0], [0.24, 2.2, 8.8]);

  b.addLaserGrid([-4.5, 4.6], [4.5, 4.6], 5.2, 0.5);
  b.addLaserGrid([-4.5, -4.6], [4.5, -4.6], 5.2, 3.1);

  b.addShieldDisruptor([-8.2, 0]);
  b.addShieldDisruptor([8.2, 0]);

  b.addHideLocker([-10.95, 10.0], 'east');
  b.addHideLocker([10.95, 10.0], 'west');
  b.addHideLocker([-10.95, -10.0], 'east');
  b.addHideLocker([10.95, -10.0], 'west');

  b.addCoinLine([
    [-3.2, 7.6], [3.2, 7.6], [-3.2, 0], [3.2, 0],
    [-3.2, -7.6], [3.2, -7.6], [-5.2, -10.4], [5.2, -10.4]
  ], 50);

  b.addSilentCarpet([0, 0], 6.4, 6.4);
  b.addMetalGrate([0, 7.6], 6.0, 2.2);
  b.addMetalGrate([0, -7.6], 6.0, 2.2);
  b.addFuseBox([-10.2, 6.8], true);
  b.addFuseBox([10.2, -6.8], true);
  b.addAirVentPair([-8.0, 8.2], [8.0, -8.2], 1, 2);
  b.addAirVentPair([8.0, 8.2], [-8.0, -8.2], 3, 4);

  b.addEnemy('bossWarden', [[0, -2.5], [3.8 * flip, 0], [0, 2.5], [-3.8 * flip, 0]], 2.35, 8.6, 0.58);
  b.addEnemy('detectorDrone', [[-8.2, -6.2], [-8.2, 6.2]], 2.1, 5.0, 0.48);
  b.addEnemy('detectorDrone', [[8.2, 6.2], [8.2, -6.2]], 2.1, 5.0, 0.48);
  return b.finish([0, 11.4], [0, -13.8]);
}

export function generateFloor(index, seed = 1, contract = CONTRACTS[0]) {
  const flip = (seed % 2 === 0) ? 1 : -1;
  const c = contract || CONTRACTS[0];
  const schedule = CONTRACT_SCHEDULES[c.id] || CONTRACT_SCHEDULES.obsidianSpire;
  const missionType = schedule[index] || 'elimination';

  if (missionType === 'rescue') return buildHostageRescueFloor(index, flip, c);
  if (missionType === 'sabotage') return buildSabotageFloor(index, flip, c);
  if (missionType === 'sniper') return buildSniperFloor(index, flip, c);
  if (missionType === 'dataHeist') return buildDataHeistFloor(index, flip, c);
  if (missionType === 'hybrid') return buildHybridFloor(index, flip, c);
  if (missionType === 'boss') return buildBossFloor(index, flip, c);
  return buildEliminationFloor(index, flip, c);
}

