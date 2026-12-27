import * as THREE from '../vendor/three.module.min.js';
import { ZONES } from './gameData.js';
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
import { makeEnemyRig } from './clayCharacters.js';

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
  constructor(floorIndex, width, depth, objective, missionBrief) {
    this.floorIndex = floorIndex;
    this.zone = ZONES[floorIndex] || ZONES[1];
    this.width = width;
    this.depth = depth;
    this.objective = objective;
    this.missionBrief = missionBrief;
    this.root = new THREE.Group();
    this.walls = [];
    this.metalGrates = [];
    this.silentCarpets = [];
    this.hidingSpots = [];
    this.coins = [];
    this.breakables = [];
    this.enemies = [];
    this.fuseBoxes = [];
    this.airVents = [];
    this.terminals = [];
    this.laserGrids = [];
    this.buildBase();
  }

  buildBase() {
    const floorTints = { 1: 0x9aa6b2, 2: 0x8e9ba8, 3: 0x99a8b5, 4: 0xa2a5ad, 5: 0x96a1ae };
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(this.width, 0.5, this.depth),
      modernFloorMaterial(this.width / 2.4, this.depth / 2.4, floorTints[this.floorIndex] || 0x9aa6b2)
    );
    slab.position.y = -0.25;
    slab.receiveShadow = true;
    this.root.add(slab);

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(this.width + 0.5, 0.45, this.depth + 0.5),
      metalMaterial(0x283546, 0.55, 0.25)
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

  addSolidWall([cx, cz], [sx, sy, sz], tintHex = 0xbecbc8) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      concreteWallMaterial(Math.max(1, sx / 3.0), Math.max(1, sy / 2.4), tintHex)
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

  // L-shaped stealth cover alcove (Stealth Master style room nook!)
  addCoverNook([cx, cz], flipX = 1, flipZ = 1) {
    this.addSolidWall([cx, cz], [2.4, 2.2, 0.65]);
    this.addSolidWall([cx + flipX * 0.9, cz + flipZ * 0.95], [0.65, 2.2, 1.9]);
  }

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
    // Include tabletop lip in collider so ninja never clips desk edges!
    this.walls.push({
      minX: cx - sx / 2 - 0.08, maxX: cx + sx / 2 + 0.08,
      minZ: cz - sz / 2 - 0.08, maxZ: cz + sz / 2 + 0.08,
      blocksVision: true, isGlass: false, active: true
    });
  }

  addPottedPlant([cx, cz]) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.22, 0.44, 12), clayMaterial(0xb8623d, 0.78));
    pot.position.y = 0.22;
    pot.castShadow = true;
    const leafMat = clayMaterial(0x3f8a48, 0.72);
    g.add(pot);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), leafMat);
      leaf.scale.set(0.7, 1.5, 0.5);
      leaf.position.set(Math.cos(a) * 0.16, 0.56, Math.sin(a) * 0.16);
      leaf.rotation.set(Math.sin(a) * 0.45, a, -Math.cos(a) * 0.45);
      leaf.castShadow = true;
      g.add(leaf);
    }
    this.root.add(g);
    // Solid collider so ninja never merges into potted plants!
    this.walls.push({ minX: cx - 0.36, maxX: cx + 0.36, minZ: cz - 0.36, maxZ: cz + 0.36, blocksVision: false, isGlass: false, active: true });
  }

  // STEALTH HIDING SPOT: Lush stylized privacy hedge / planter cluster you can duck inside to conceal yourself!
  addHideBush([cx, cz], radius = 1.15) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    // Subtle dark emerald stealth shadow pad on floor
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 22),
      new THREE.MeshBasicMaterial({ color: 0x164a34, transparent: true, opacity: 0.45, depthWrite: false })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.03, 6, 26),
      glowingMaterial(0x4cf5a6, 0.42)
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    g.add(pad, ring);

    // Soft matte clay foliage puffs arranged so ninja sits cozily inside!
    const leafDark = clayMaterial(0x2d6e42, 0.80);
    const leafBright = clayMaterial(0x449458, 0.76);
    const puffs = [
      [-0.55, 0.45, -0.45, 0.48, leafDark],
      [0.52, 0.44, -0.42, 0.46, leafBright],
      [-0.50, 0.42, 0.48, 0.45, leafBright],
      [0.55, 0.46, 0.45, 0.48, leafDark],
      [0, 0.56, -0.62, 0.42, leafBright],
      [0, 0.52, 0.60, 0.40, leafDark]
    ];
    for (const [px, py, pz, r, mat] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      m.position.set(px, py, pz);
      m.scale.set(1.05, 0.82, 1.05);
      m.castShadow = true;
      g.add(m);
    }

    const label = makeFloatingLabel('🌿 HIDE', 'rgba(10,36,24,0.82)', '#6ef5b4', '#38d98f');
    label.scale.set(1.25, 0.38, 1);
    label.position.set(0, 1.38, 0);
    g.add(label);

    this.root.add(g);
    this.hidingSpots.push({ x: cx, z: cz, radius: radius + 0.15, node: g, ring, label });
  }

  // BREAKABLE CERAMIC VASE / CRASHABLE PROP (shatters loudly into 3D shards & alerts guards if walked/dashed into!)
  addBreakableVase([cx, cz], style = 'vase') {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    let shardColor = 0xdbe6f2;

    if (style === 'vase') {
      shardColor = 0xe8eff5;
      // Sleek pedestal + porcelain vase with cobalt band
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.34, 12), metalMaterial(0x3a4654, 0.4));
      plinth.position.y = 0.17;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), clayMaterial(0xeef3f8, 0.25, 0.08));
      belly.scale.set(1.0, 1.25, 1.0);
      belly.position.y = 0.62;
      belly.castShadow = true;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.032, 8, 20), clayMaterial(0x2f6cb0, 0.3));
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.66;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.26, 12), clayMaterial(0xeef3f8, 0.25));
      neck.position.y = 0.96;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), clayMaterial(0x2f6cb0, 0.3));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.09;
      g.add(plinth, belly, band, neck, rim);
    } else {
      // Crashable stacked lab/office glass crates & bottles
      shardColor = 0xd99b52;
      const crateMat = clayMaterial(0xc98b49, 0.72);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.56), crateMat);
      b1.position.y = 0.22; b1.castShadow = true;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), clayMaterial(0xb37436, 0.74));
      b2.position.set(0.06, 0.62, -0.04); b2.rotation.y = 0.35; b2.castShadow = true;
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.34, 10), glassPartitionMaterial());
      bottle.position.set(-0.08, 0.96, 0.06);
      g.add(b1, b2, bottle);
    }

    // Subtle amber caution ring on floor so observant players can dodge (or intentionally smash!)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 6, 20), glowingMaterial(0xff9f43, 0.52));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    this.root.add(g);
    this.breakables.push({
      x: cx, z: cz,
      kind: style,
      node: g,
      shardColor,
      broken: false,
      radius: 0.74,
      noiseRadius: style === 'vase' ? 9.2 : 7.8
    });
  }

  // COLLECTIBLE SHINY 3D GOLDEN COIN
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
    // Solid collider so ninja doesn't clip through platform supports (sniper still within strike range from flanks!)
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
    // Solid collider so ninja walks beside the fuse box, never merges through it!
    this.walls.push({ minX: x - 0.52, maxX: x + 0.52, minZ: z - 0.36, maxZ: z + 0.36, blocksVision: true, isGlass: false, active: true });
    this.fuseBoxes.push({
      x, z,
      node: g,
      signs: [signFront, signBack],
      ring,
      label,
      triggered: false,
      rechargeTimer: 0,
      canRecharge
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
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.038, 8, 24), glowingMaterial(0x3de0ff, 0.85));
      glow.rotation.x = Math.PI / 2;
      glow.position.y = 0.07;
      const label = makeFloatingLabel('VENT', 'rgba(10,24,34,0.88)', '#7ef0ff', '#38d9ff');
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

  addTerminal([x, z]) {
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

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.055, 8, 32), glowingMaterial(0x38e4ff, 0.85));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);

    const label = makeFloatingLabel('💻 HACK', 'rgba(8,28,42,0.92)', '#63f0ff', '#38e4ff');
    label.position.set(0, 2.55, 0);
    g.add(label);

    this.root.add(g);
    // Solid collider for computer kiosk so ninja stands cleanly beside it to hack!
    this.walls.push({ minX: x - 0.64, maxX: x + 0.64, minZ: z - 0.50, maxZ: z + 0.58, blocksVision: true, isGlass: false, active: true });
    this.terminals.push({
      x, z,
      screens: [screen, backScreen],
      ring,
      label,
      progress: 0,
      hacked: false
    });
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
      this.walls.push({ minX: px - 0.20, maxX: px + 0.20, minZ: pz - 0.20, maxZ: pz + 0.20, blocksVision: false, isGlass: false, active: true });
    }
    const dx = bx - ax, dz = bz - az;
    const length = Math.hypot(dx, dz);
    const beamGroup = new THREE.Group();
    beamGroup.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    beamGroup.rotation.y = Math.atan2(dx, dz);
    const laserMat = glowingMaterial(0xff2938, 0.90);
    for (const h of [0.42, 0.84, 1.24]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, length, 8), laserMat);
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
      yaw = waypoints.length > 1
        ? Math.atan2(-(waypoints[1][0] - sx), -(waypoints[1][1] - sz))
        : Math.PI;
    }
    const rig = makeEnemyRig(archetype);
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

    const maxHealth = archetype === 'bossWarden' ? 4 : 1;
    this.enemies.push({
      id: Math.random().toString(36).slice(2),
      archetype,
      rig,
      x: sx,
      y: baseY,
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
      highAlertTimer: 0,
      searchQueue: [],
      sweepBaseYaw: yaw,
      sweepAngle: opts.sweepAngle || 0,
      sweepSpeed: opts.sweepSpeed || 0.8,
      sweepPhase: 0,
      sonarCooldown: 3.2,
      walkPhase: 0,
      visionCone,
      visionGeo,
      visionMat,
      laserBeam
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

    // Solid colliders for lift frame + dynamic locked door collider!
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
      zone: this.zone,
      objective: this.objective,
      missionBrief: this.missionBrief,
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
      corpses: [],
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
    const b = new FloorBuilder(
      1, 20, 26,
      { type: 'elimination', targetKOs: 4, targetHacks: 0 },
      'Eliminate 4 guards from behind (hide in 🌿 bushes & avoid crashing vases!), then take the EXIT LIFT'
    );
    b.addPerimeterWalls();
    b.addSolidWall([-4.8, 5.5], [4.0, 2.4, 0.9]);
    b.addSolidWall([4.8, 5.5], [4.0, 2.4, 0.9]);
    b.addOfficeDesk([0, 1.8], [3.8, 1.1, 1.3]);
    b.addGlassPartition([-4.6, -2.6], [5.0, 2.4, 0.22]);
    b.addGlassPartition([4.6, -2.6], [5.0, 2.4, 0.22]);
    b.addCoverNook([-4.0, -7.8], 1, -1);
    b.addCoverNook([4.0, -7.8], -1, -1);

    // Abundant Hiding Spots (Stealth Master bushes along walls & cover!)
    b.addHideBush([-7.8, 8.8]);
    b.addHideBush([7.8, 8.8]);
    b.addHideBush([-3.6, 1.6]);
    b.addHideBush([3.8, -5.2]);
    b.addHideBush([-7.8, -9.8]);

    // Breakable Ceramic Vases & Crashable Crates!
    b.addBreakableVase([-2.0, 5.4], 'vase');
    b.addBreakableVase([2.0, 5.4], 'vase');
    b.addBreakableVase([0.0, -2.6], 'vase');
    b.addBreakableVase([7.4, 1.2], 'crates');
    b.addBreakableVase([-5.4, -5.2], 'vase');

    // Collectible Shiny Gold Coins along stealth routes!
    b.addCoinLine([
      [-6.8, 6.8], [-5.2, 7.6], [6.8, 6.8], [5.2, 7.6],
      [-7.4, -0.5], [7.4, -4.6], [0, -5.2], [-2.0, -9.2], [2.0, -9.2], [6.8, -10.4]
    ]);

    b.addSilentCarpet([0, 6.4], 3.2, 7.2);
    b.addMetalGrate([-7.6, -2.5], 2.4, 4.2);
    b.addMetalGrate([7.6, -2.5], 2.4, 4.2);
    b.addFuseBox([-8.3, 4.2]);
    b.addAirVentPair([-8.0, 1.2], [-8.0, -6.2], 1, 2);

    b.addEnemy('patrolGuard', [[-6 * flip, 3.4], [6 * flip, 3.4]], 2.0, 6.4, 0.44);
    b.addEnemy('patrolGuard', [[-6.2, -0.5], [-1.5, -0.5], [-1.5, -5.5]], 2.1, 6.4, 0.44);
    b.addEnemy('patrolGuard', [[6.2, -5.5], [1.8, -5.5], [1.8, -0.5]], 2.1, 6.4, 0.44);
    b.addEnemy('patrolGuard', [[-5.0, -10.2], [5.0, -10.2]], 2.2, 6.6, 0.46);
    return b.finish([0, 10.6], [0, -12.8]);
  }

  if (index === 2) {
    const b = new FloorBuilder(
      2, 22, 28,
      { type: 'dataHeist', targetKOs: 0, targetHacks: 2 },
      'DATA HEIST: Hack 2 blue COMPUTER TERMINALS (watch out for vases & drones!), then board the EXIT LIFT'
    );
    b.addPerimeterWalls();
    b.addServerRack([-5.2, 6.0], [3.4, 2.4, 1.4]);
    b.addServerRack([5.2, 6.0], [3.4, 2.4, 1.4]);
    b.addServerRack([0, 0.8], [5.2, 2.4, 1.4]);
    b.addServerRack([-5.8, -4.6], [3.6, 2.4, 1.4]);
    b.addServerRack([5.8, -4.6], [3.6, 2.4, 1.4]);
    b.addOfficeDesk([0, -9.2], [3.8, 1.1, 1.3]);

    // Hiding bushes
    b.addHideBush([-8.6, 9.8]);
    b.addHideBush([8.6, 9.8]);
    b.addHideBush([-8.8, 0.8]);
    b.addHideBush([8.8, 0.8]);
    b.addHideBush([-8.6, -9.8]);
    b.addHideBush([8.6, -9.8]);

    // Breakable vases & lab crates
    b.addBreakableVase([-2.5, 6.0], 'vase');
    b.addBreakableVase([2.5, 6.0], 'crates');
    b.addBreakableVase([-3.2, -2.0], 'vase');
    b.addBreakableVase([3.2, -2.0], 'vase');
    b.addBreakableVase([0, -6.5], 'crates');

    // Coins
    b.addCoinLine([
      [-8.8, 4.6], [-8.8, -3.2], [8.8, 4.6], [8.8, -3.2],
      [-2.2, 3.0], [2.2, 3.0], [-5.8, -7.2], [5.8, -7.2], [-3.2, -11.4], [3.2, -11.4]
    ]);

    b.addMetalGrate([0, 4.0], 5.2, 2.8);
    b.addMetalGrate([0, -3.5], 4.4, 3.4);
    b.addSilentCarpet([-9.0, 0.5], 2.2, 10.6);
    b.addSilentCarpet([9.0, 0.5], 2.2, 10.6);
    b.addTerminal([-5.8, -2.0]);
    b.addTerminal([5.8, -2.0]);
    b.addFuseBox([9.2, 7.6]);
    b.addAirVentPair([-9.2, 7.8], [-9.2, -8.2], 1, 2);

    b.addEnemy('patrolGuard', [[-8 * flip, 3.2], [8 * flip, 3.2]], 2.15, 6.5, 0.44);
    b.addEnemy('detectorDrone', [[-6.0, -0.4], [-1.4, -0.4], [-1.4, -7.2], [-6.0, -7.2]], 2.05, 5.2, 0.48);
    b.addEnemy('detectorDrone', [[6.0, -7.2], [1.4, -7.2], [1.4, -0.4], [6.0, -0.4]], 2.05, 5.2, 0.48);
    b.addEnemy('patrolGuard', [[-7.0, -11.4], [7.0, -11.4]], 2.25, 6.8, 0.45);
    return b.finish([0, 11.6], [0, -13.8]);
  }

  if (index === 3) {
    const b = new FloorBuilder(
      3, 22, 30,
      { type: 'hybrid', targetKOs: 3, targetHacks: 1 },
      'KO 3 guards & hack 1 COMPUTER TERMINAL (don\'t let guards spot fallen bodies!), then take the EXIT LIFT'
    );
    b.addPerimeterWalls();
    b.addSolidWall([-4.2, 7.2], [2.8, 2.4, 1.3]);
    b.addSolidWall([4.2, 7.2], [2.8, 2.4, 1.3]);
    b.addGlassPartition([-5.8, 1.5], [7.2, 2.4, 0.22]);
    b.addGlassPartition([5.8, 1.5], [7.2, 2.4, 0.22]);
    b.addSolidWall([0, -3.4], [3.4, 2.4, 2.6]);
    b.addGlassPartition([-5.8, -8.2], [6.0, 2.4, 0.22]);
    b.addGlassPartition([5.8, -8.2], [6.0, 2.4, 0.22]);
    b.addSniperPlatform([-6.8, -1.2]);
    b.addSniperPlatform([6.8, -10.8]);

    // Hiding bushes
    b.addHideBush([-8.4, 9.6]);
    b.addHideBush([8.4, 9.6]);
    b.addHideBush([-3.6, -3.4]);
    b.addHideBush([3.6, -3.4]);
    b.addHideBush([-8.4, -12.6]);

    // Breakable vases & crates
    b.addBreakableVase([-1.6, 7.2], 'vase');
    b.addBreakableVase([1.6, 7.2], 'vase');
    b.addBreakableVase([3.4, -6.0], 'crates');
    b.addBreakableVase([-3.4, -6.0], 'vase');

    // Coins
    b.addCoinLine([
      [-6.8, 7.2], [6.8, 7.2], [-4.2, 4.4], [4.2, 4.4],
      [-5.6, -5.6], [7.4, -5.6], [-2.2, -11.4], [2.2, -11.4]
    ]);

    b.addSilentCarpet([0, 10.0], 3.6, 5.5);
    b.addMetalGrate([0, 1.5], 4.0, 2.8);
    b.addMetalGrate([0, -8.2], 4.4, 2.6);
    b.addLaserGrid([-2.0, 1.5], [2.0, 1.5], 4.2, 0);
    b.addLaserGrid([-2.6, -8.2], [2.6, -8.2], 4.6, 1.8);
    b.addTerminal([0, -6.2]);
    b.addFuseBox([-9.2, 4.2]);
    b.addAirVentPair([9.0, 5.2], [9.0, -1.8], 1, 2);
    b.addAirVentPair([-9.0, -4.4], [-9.0, -11.2], 3, 4);

    b.addEnemy('laserSniper', [[-6.8, -1.2]], 0, 11.0, 0.14, { initialYaw: Math.PI + 0.35 * flip, sweepAngle: 0.62, sweepSpeed: 0.72, elevatedY: 1.0 });
    b.addEnemy('laserSniper', [[6.8, -10.8]], 0, 11.0, 0.14, { initialYaw: Math.PI - 0.3, sweepAngle: 0.58, sweepSpeed: 0.78, elevatedY: 1.0 });
    b.addEnemy('patrolGuard', [[-7.4, 4.6], [7.4, 4.6]], 2.2, 6.4, 0.44);
    b.addEnemy('shieldGuard', [[5.2, -1.2], [5.2, -6.2]], 1.85, 6.0, 0.46);
    b.addEnemy('patrolGuard', [[-5.8, -11.4], [2.8, -11.4]], 2.25, 6.5, 0.45);
    return b.finish([0, 12.8], [0, -14.8]);
  }

  if (index === 4) {
    const b = new FloorBuilder(
      4, 24, 32,
      { type: 'hybrid', targetKOs: 4, targetHacks: 2 },
      'KO 4 guards & hack 2 COMPUTER TERMINALS (use 🌿 bushes & Fuse Boxes to outsmart patrols!), then take the EXIT LIFT'
    );
    b.addPerimeterWalls();
    b.addOfficeDesk([-5.5, 8.2], [3.8, 1.15, 1.4]);
    b.addOfficeDesk([5.5, 8.2], [3.8, 1.15, 1.4]);
    b.addSolidWall([-6.2, 2.2], [4.6, 2.5, 1.0]);
    b.addSolidWall([6.2, 2.2], [4.6, 2.5, 1.0]);
    b.addServerRack([0, -1.8], [4.2, 2.5, 1.6]);
    b.addGlassPartition([-6.8, -6.8], [6.0, 2.4, 0.22]);
    b.addGlassPartition([6.8, -6.8], [6.0, 2.4, 0.22]);
    b.addSolidWall([0, -10.8], [4.8, 2.5, 1.0]);
    b.addSniperPlatform([-7.6, -9.2]);

    // Hiding bushes
    b.addHideBush([-9.6, 11.4]);
    b.addHideBush([9.6, 11.4]);
    b.addHideBush([-3.2, -1.8]);
    b.addHideBush([3.2, -1.8]);
    b.addHideBush([-9.6, -13.2]);
    b.addHideBush([9.6, -13.2]);

    // Breakable vases & crates
    b.addBreakableVase([0, 5.4], 'vase');
    b.addBreakableVase([-5.2, -4.6], 'vase');
    b.addBreakableVase([5.2, -4.6], 'crates');
    b.addBreakableVase([0, -8.8], 'vase');

    // Coins
    b.addCoinLine([
      [-9.2, 5.0], [9.2, 5.0], [-4.0, 2.2], [4.0, 2.2],
      [-8.2, -4.4], [8.2, -4.4], [-3.8, -13.0], [3.8, -13.0]
    ]);

    b.addSilentCarpet([0, 9.0], 4.0, 9.0);
    b.addSilentCarpet([0, -5.8], 4.2, 6.4);
    b.addMetalGrate([-9.6, 2.2], 2.6, 5.5);
    b.addMetalGrate([9.6, 2.2], 2.6, 5.5);
    b.addLaserGrid([-3.8, 2.2], [3.8, 2.2], 4.0, 0.4);
    b.addLaserGrid([-3.6, -6.8], [3.6, -6.8], 4.4, 2.1);
    b.addTerminal([-8.2, -2.0]);
    b.addTerminal([8.2, -2.0]);
    b.addFuseBox([-10.2, 7.0]);
    b.addFuseBox([10.2, -4.4]);
    b.addAirVentPair([10.0, 8.8], [10.0, -9.4], 1, 2);

    b.addEnemy('shieldGuard', [[-6.2 * flip, 5.2], [6.2 * flip, 5.2]], 1.9, 6.2, 0.46);
    b.addEnemy('detectorDrone', [[-5.0, -0.2], [-5.0, -5.0], [-9.2, -5.0], [-9.2, -0.2]], 2.2, 5.4, 0.50);
    b.addEnemy('detectorDrone', [[5.0, -5.0], [5.0, -0.2], [9.2, -0.2], [9.2, -5.0]], 2.2, 5.4, 0.50);
    b.addEnemy('laserSniper', [[-7.6, -9.2]], 0, 11.2, 0.14, { initialYaw: Math.PI + 0.45, sweepAngle: 0.65, sweepSpeed: 0.85, elevatedY: 1.0 });
    b.addEnemy('shieldGuard', [[5.5, -9.2], [5.5, -13.0], [-5.5, -13.0]], 2.0, 6.4, 0.46);
    b.addEnemy('patrolGuard', [[-3.0, -4.6], [3.0, -4.6]], 2.25, 6.6, 0.45);
    return b.finish([0, 13.6], [0, -15.8]);
  }

  // Floor 5: Penthouse Boss Arena
  const b = new FloorBuilder(
    5, 24, 28,
    { type: 'boss', targetKOs: 0, targetHacks: 0 },
    'BOSS FLOOR: Hide in 🌿 bushes, cut Fuse Boxes & strike the Obsidian Warden from behind, then take the EXIT LIFT!'
  );
  b.addPerimeterWalls();
  b.addSolidWall([-5.8, 4.6], [2.4, 2.6, 2.4]);
  b.addSolidWall([5.8, 4.6], [2.4, 2.6, 2.4]);
  b.addSolidWall([-5.8, -4.6], [2.4, 2.6, 2.4]);
  b.addSolidWall([5.8, -4.6], [2.4, 2.6, 2.4]);
  b.addGlassPartition([-9.6, 0], [0.22, 2.2, 8.6]);
  b.addGlassPartition([9.6, 0], [0.22, 2.2, 8.6]);

  // Hiding bushes around boss pillars
  b.addHideBush([-3.6, 7.6]);
  b.addHideBush([3.6, 7.6]);
  b.addHideBush([-3.6, -7.6]);
  b.addHideBush([3.6, -7.6]);

  // Breakable display vases
  b.addBreakableVase([-5.8, 0], 'vase');
  b.addBreakableVase([5.8, 0], 'vase');

  // Coins
  b.addCoinLine([
    [-8.2, 0], [8.2, 0], [-3.2, 4.6], [3.2, 4.6],
    [-3.2, -4.6], [3.2, -4.6], [-5.2, -10.4], [5.2, -10.4]
  ], 45);

  b.addSilentCarpet([0, 0], 6.4, 6.4);
  b.addMetalGrate([0, 7.2], 6.0, 2.4);
  b.addMetalGrate([0, -7.2], 6.0, 2.4);
  b.addFuseBox([-10.2, 7.2], true);
  b.addFuseBox([10.2, -7.2], true);
  b.addAirVentPair([-8.2, 8.2], [8.2, -8.2], 1, 2);
  b.addAirVentPair([8.2, 8.2], [-8.2, -8.2], 3, 4);

  b.addEnemy('bossWarden', [[0, -2.5], [3.8 * flip, 0], [0, 2.5], [-3.8 * flip, 0]], 2.1, 8.2, 0.56);
  b.addEnemy('detectorDrone', [[-8.2, -6.5], [-8.2, 6.5]], 2.15, 5.0, 0.48);
  b.addEnemy('detectorDrone', [[8.2, 6.5], [8.2, -6.5]], 2.15, 5.0, 0.48);
  return b.finish([0, 11.4], [0, -13.8]);
}
