import * as THREE from '../vendor/three.module.min.js';
import { makeAnimatedRippleMesh } from './postFX.js';
import { cashBillStackMaterial, iceCrystalMaterial, glowingMaterial, clayMaterial } from './textures.js';
import { makeCrystalShardGeo } from './sculptedMeshes.js';

// Zero-Allocation Pre-Allocated & Pre-Warmed Combat VFX Pool (v17).
// Eliminates ALL mid-combat freezes, runtime Geometry/Material allocations & first-hit shader compiles!

export class VFXPool {
  constructor(parentGroup) {
    this.parent = parentGroup;
    this.prewarmed = false;

    // Shared immutable geometries (allocated ONCE for entire app lifetime)
    this.sparkGeo = new THREE.SphereGeometry(0.11, 6, 6);
    this.bulletGeo = new THREE.SphereGeometry(0.13, 6, 6);
    this.decalGeo = new THREE.CircleGeometry(1, 16);
    this.slashGeo = new THREE.TorusGeometry(0.92, 0.075, 6, 16, Math.PI * 1.15);
    this.cashGeo = new THREE.BoxGeometry(0.44, 0.14, 0.24);
    this.fireCoreGeo = new THREE.IcosahedronGeometry(0.26, 0);
    this.fireShellGeo = new THREE.IcosahedronGeometry(0.40, 0);
    this.frostShardGeo = makeCrystalShardGeo(0.11, 0.52);
    this.kunaiGeo = makeCrystalShardGeo(0.08, 0.48);
    this.iceBlockGeo = new THREE.CylinderGeometry(0.62, 0.72, 1.78, 6);
    this.iceFragGeo = new THREE.OctahedronGeometry(0.15, 0);

    // Shared immutable combat materials
    this.cashMat = cashBillStackMaterial();
    this.fireCoreMat = glowingMaterial(0xffc947, 0.98);
    this.fireShellMat = glowingMaterial(0xff521f, 0.42);
    this.frostMat = iceCrystalMaterial(0x7dd3fc);
    this.iceFragMat = iceCrystalMaterial(0x99f6ff);
    this.kunaiMat = glowingMaterial(0x38f2ff, 0.95);

    // 1. Pre-allocated Spark / Poof / Explosion Pool (64 meshes)
    this.sparks = [];
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.sparks.push({ active: false, mesh, vx: 0, vy: 0, vz: 0, age: 0, dur: 0.4, baseScale: 1, gravity: 4.5 });
    }

    // 2. Pre-allocated Enemy / Boss Bullet Pool (40 meshes)
    this.bullets = [];
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
      const mesh = new THREE.Mesh(this.bulletGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.bullets.push({ active: false, mesh, x: 0, y: 1.05, z: 0, vx: 0, vz: 0, age: 0, maxAge: 2.6, dmg: 18, source: '' });
    }

    // 3. Pre-allocated Animated Shader Ripple Pool (12 meshes)
    this.ripples = [];
    for (let i = 0; i < 12; i++) {
      const { mesh, mat } = makeAnimatedRippleMesh(0x38e8ff, 1.0, 0.7);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.ripples.push({ active: false, mesh, mat, age: 0, dur: 0.65, maxR: 3.0 });
    }

    // 4. Pre-allocated Floor Scorch / Crater Decal Pool (20 meshes)
    this.decals = [];
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x1a1414, transparent: true, opacity: 0.72, depthWrite: false });
      const mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.decals.push({ active: false, mesh, age: 0, dur: 9.0 });
    }
    this.decalCursor = 0;

    // 5. Pre-allocated Weapon Slash Arc Pool (8 meshes)
    this.slashes = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.92, depthWrite: false });
      const mesh = new THREE.Mesh(this.slashGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.slashes.push({ active: false, mesh, age: 0, dur: 0.22, startScale: 1, endScale: 2, spinY: 6.5 });
    }

    // 6. Pre-allocated Cash Bill Stack Pool (36 meshes sharing ONE cached cashMat)
    this.cashOrbs = [];
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(this.cashGeo, this.cashMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.cashOrbs.push({ active: false, mesh, x: 0, z: 0, value: 25 });
    }
    this.cashCursor = 0;

    // 7. Pre-allocated Forked Lightning Line Pool (12 mutable 8-vertex Line meshes — ZERO allocs!)
    this.bolts = [];
    for (let i = 0; i < 12; i++) {
      const arr = new Float32Array(8 * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe033, transparent: true, opacity: 1.0 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.parent.add(line);
      this.bolts.push({ active: false, line, geo, mat, age: 0, dur: 0.28, startOp: 1.0 });
    }

    // 8. Pre-allocated Shatter Ice Fragment Pool (16 meshes — ZERO allocs on Ice Shatter!)
    this.iceShards = [];
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(this.iceFragGeo, this.iceFragMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.parent.add(mesh);
      this.iceShards.push({ active: false, mesh, vx: 0, vy: 0, vz: 0, rot: 0, age: 0, dur: 0.72 });
    }

    // 9. Pre-allocated Player Projectile Pool (fireball / frostShard / kunai — ZERO allocs on shoot!)
    this.projSlots = { fireball: [], frostShard: [], kunai: [] };
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(this.fireCoreGeo, this.fireCoreMat);
      const shell = new THREE.Mesh(this.fireShellGeo, this.fireShellMat);
      g.add(core, shell);
      g.visible = false;
      this.parent.add(g);
      this.projSlots.fireball.push({ inUse: false, mesh: g });
    }
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const shard = new THREE.Mesh(this.frostShardGeo, this.frostMat);
      shard.rotation.x = -Math.PI / 2;
      g.add(shard);
      g.visible = false;
      this.parent.add(g);
      this.projSlots.frostShard.push({ inUse: false, mesh: g });
    }
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(this.kunaiGeo, this.kunaiMat);
      blade.rotation.x = -Math.PI / 2;
      g.add(blade);
      g.visible = false;
      this.parent.add(g);
      this.projSlots.kunai.push({ inUse: false, mesh: g });
    }

    // 10. Pre-allocated Reusable Magnetic Levitation Debris Vortex (ZERO allocs on Magnetic Lift!)
    this.liftDebris = new THREE.Group();
    this.liftDebris.position.y = 0.85;
    const rockMat = clayMaterial(0x2e2640, 0.6, 0.35);
    const liftRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.035, 6, 18), glowingMaterial(0xc04dff, 0.9));
    liftRing.rotation.x = Math.PI / 2;
    this.liftDebris.add(liftRing);
    const rockGeo = new THREE.DodecahedronGeometry(0.12, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(Math.cos(a) * 0.95, Math.sin(i * 1.3) * 0.35, Math.sin(a) * 0.95);
      this.liftDebris.add(rock);
    }
    this.liftDebris.visible = false;
    this.parent.add(this.liftDebris);

    // 11. Pre-allocated Reusable Ice Prison Block (ZERO allocs on Freeze!)
    this.iceBlocks = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.iceBlockGeo, this.frostMat);
      m.position.y = 0.89;
      m.visible = false;
      this.parent.add(m);
      this.iceBlocks.push({ inUse: false, mesh: m });
    }

    // 12. Pre-allocated Boss Hazard Pool (8 reusable Telegraphed Lob -> Rising Toxic Gas / Bomb groups — ZERO allocs!)
    this.bossHazards = [];
    const hazOrbGeo = new THREE.OctahedronGeometry(0.32, 1);
    const hazWarnRingGeo = new THREE.RingGeometry(0.90, 1.0, 22);
    const hazWarnFillGeo = new THREE.CircleGeometry(1.0, 22);
    const hazPuddleGeo = new THREE.CircleGeometry(1.0, 18);
    const gasPuffGeo = new THREE.IcosahedronGeometry(0.42, 0);
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const orbMat = new THREE.MeshBasicMaterial({ color: 0x4cf59e });
      const warnRingMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
      const warnFillMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
      const puddleMat = new THREE.MeshBasicMaterial({ color: 0x32d67c, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
      const puffMat = new THREE.MeshBasicMaterial({ color: 0x52ff9a, transparent: true, opacity: 0.34, depthWrite: false });

      const orb = new THREE.Mesh(hazOrbGeo, orbMat);
      orb.position.y = 0.35;

      const warnGroup = new THREE.Group();
      const warnRing = new THREE.Mesh(hazWarnRingGeo, warnRingMat);
      warnRing.rotation.x = -Math.PI / 2;
      warnRing.position.y = 0.03;
      const warnFill = new THREE.Mesh(hazWarnFillGeo, warnFillMat);
      warnFill.rotation.x = -Math.PI / 2;
      warnFill.position.y = 0.025;
      warnGroup.add(warnRing, warnFill);

      // Visible rising 3D toxic gas cloud (soft puddle + 4 billowing gas puffs — NO static hollow green donut!)
      const gasGroup = new THREE.Group();
      const puddle = new THREE.Mesh(hazPuddleGeo, puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.y = 0.024;
      gasGroup.add(puddle);
      const puffs = [];
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2;
        const puff = new THREE.Mesh(gasPuffGeo, puffMat);
        puff.position.set(Math.cos(a) * 0.65, 0.35 + p * 0.22, Math.sin(a) * 0.65);
        gasGroup.add(puff);
        puffs.push({ mesh: puff, angle: a, phase: p * 1.57 });
      }
      gasGroup.visible = false;

      g.add(orb, warnGroup, gasGroup);
      g.visible = false;
      this.parent.add(g);
      this.bossHazards.push({
        inUse: false, group: g, orb, orbMat,
        warnGroup, warnRing, warnFill, warnRingMat, warnFillMat,
        gasGroup, puddle, puddleMat, puffMat, puffs
      });
    }

    // 13. Pre-allocated Boss Bamboo Dash / Cleave Telegraph Lane (ZERO allocs during Boss fight!)
    const laneGroup = new THREE.Group();
    const laneFillMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
    const laneEdgeMat = new THREE.MeshBasicMaterial({ color: 0xff6b78, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const laneFill = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.0), laneFillMat);
    laneFill.rotation.x = -Math.PI / 2;
    laneFill.position.y = 0.04;
    const laneEdgeL = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 1.0), laneEdgeMat);
    laneEdgeL.rotation.x = -Math.PI / 2;
    laneEdgeL.position.set(-0.78, 0.045, 0);
    const laneEdgeR = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 1.0), laneEdgeMat);
    laneEdgeR.rotation.x = -Math.PI / 2;
    laneEdgeR.position.set(0.78, 0.045, 0);
    laneGroup.add(laneFill, laneEdgeL, laneEdgeR);
    laneGroup.visible = false;
    this.parent.add(laneGroup);
    this.bossLane = { group: laneGroup, fillMat: laneFillMat, edgeMat: laneEdgeMat };
  }

  // Compile EVERY combat shader program ONCE at floor load so first attack has 0ms shader stall!
  prewarm(renderer, scene, camera, focusX = 0, focusZ = 0, sampleEnemies = []) {
    if (this.prewarmed || !renderer || !scene || !camera) return;
    this.prewarmed = true;
    const samples = [
      this.sparks[0]?.mesh,
      this.bullets[0]?.mesh,
      this.ripples[0]?.mesh,
      this.decals[0]?.mesh,
      this.slashes[0]?.mesh,
      this.cashOrbs[0]?.mesh,
      this.bolts[0]?.line,
      this.iceShards[0]?.mesh,
      this.projSlots.fireball[0]?.mesh,
      this.projSlots.frostShard[0]?.mesh,
      this.projSlots.kunai[0]?.mesh,
      this.liftDebris,
      this.iceBlocks[0]?.mesh,
      this.bossHazards[0]?.group,
      this.bossLane?.group
    ].filter(Boolean);

    const toggledBadges = [];
    for (const e of sampleEnemies) {
      if (e?.rig?.alertBadge && !e.rig.alertBadge.visible) {
        e.rig.alertBadge.visible = true;
        toggledBadges.push(e.rig.alertBadge);
        break;
      }
    }

    for (const m of samples) {
      m.position.set(focusX, 0.5, focusZ);
      m.visible = true;
    }
    try {
      renderer.compile(scene, camera);
    } catch {}
    for (const m of samples) m.visible = false;
    for (const b of toggledBadges) b.visible = false;
  }

  resetAll() {
    for (const s of this.sparks) { s.active = false; s.mesh.visible = false; }
    for (const b of this.bullets) { b.active = false; b.mesh.visible = false; }
    for (const r of this.ripples) { r.active = false; r.mesh.visible = false; }
    for (const d of this.decals) { d.active = false; d.mesh.visible = false; }
    for (const sl of this.slashes) { sl.active = false; sl.mesh.visible = false; }
    for (const c of this.cashOrbs) { c.active = false; c.mesh.visible = false; }
    for (const lt of this.bolts) { lt.active = false; lt.line.visible = false; }
    for (const sh of this.iceShards) { sh.active = false; sh.mesh.visible = false; }
    for (const kind of ['fireball', 'frostShard', 'kunai']) {
      for (const p of this.projSlots[kind]) { p.inUse = false; p.mesh.visible = false; }
    }
    if (this.liftDebris.parent !== this.parent) this.parent.add(this.liftDebris);
    this.liftDebris.visible = false;
    for (const ib of this.iceBlocks) {
      if (ib.mesh.parent !== this.parent) this.parent.add(ib.mesh);
      ib.inUse = false;
      ib.mesh.visible = false;
    }
    for (const bh of this.bossHazards) {
      bh.inUse = false;
      bh.group.visible = false;
    }
    if (this.bossLane) this.bossLane.group.visible = false;
  }

  acquireBossHazard(kind, x, z, colorHex, radius = 2.0) {
    let slot = this.bossHazards.find(h => !h.inUse);
    if (!slot) slot = this.bossHazards[0];
    slot.inUse = true;
    slot.group.position.set(x, 0.02, z);
    slot.group.rotation.set(0, 0, 0);
    slot.orb.visible = true;
    slot.orb.position.set(0, 0.45, 0);
    slot.orb.scale.setScalar(1);
    slot.orbMat.color.setHex(colorHex);
    slot.warnGroup.visible = true;
    slot.warnRing.scale.set(radius, radius, 1);
    slot.warnFill.scale.set(0.18 * radius, 0.18 * radius, 1);
    slot.warnRingMat.color.setHex(kind === 'venomLob' ? 0x52ff9a : colorHex);
    slot.warnFillMat.color.setHex(kind === 'venomLob' ? 0x4cf59e : colorHex);
    slot.warnRingMat.opacity = 0.78;
    slot.warnFillMat.opacity = 0.24;
    slot.gasGroup.visible = false;
    slot.puddle.scale.set(radius, radius, 1);
    slot.puddleMat.color.setHex(colorHex);
    slot.puffMat.color.setHex(colorHex);
    slot.group.visible = true;
    return slot;
  }

  releaseBossHazard(slot) {
    if (!slot) return;
    slot.inUse = false;
    slot.group.visible = false;
  }

  showBossLane(ax, az, bx, bz, colorHex = 0xff3b5c) {
    if (!this.bossLane) return;
    const dx = bx - ax, dz = bz - az;
    const len = Math.max(0.5, Math.hypot(dx, dz));
    const yaw = Math.atan2(dx, dz);
    this.bossLane.group.position.set((ax + bx) * 0.5, 0, (az + bz) * 0.5);
    this.bossLane.group.rotation.set(0, yaw, 0);
    this.bossLane.group.scale.set(1, 1, len);
    this.bossLane.fillMat.color.setHex(colorHex);
    this.bossLane.edgeMat.color.setHex(colorHex);
    this.bossLane.fillMat.opacity = 0.28;
    this.bossLane.edgeMat.opacity = 0.88;
    this.bossLane.group.visible = true;
  }

  hideBossLane() {
    if (this.bossLane) this.bossLane.group.visible = false;
  }

  acquireProjectile(kind) {
    const list = this.projSlots[kind] || this.projSlots.kunai;
    let slot = list.find(s => !s.inUse);
    if (!slot) slot = list[0];
    slot.inUse = true;
    slot.mesh.visible = true;
    return slot;
  }

  releaseProjectile(slot) {
    if (!slot) return;
    slot.inUse = false;
    slot.mesh.visible = false;
  }

  acquireIceBlock(targetRoot) {
    let slot = this.iceBlocks.find(b => !b.inUse);
    if (!slot) slot = this.iceBlocks[0];
    slot.inUse = true;
    slot.mesh.position.set(0, 0.89, 0);
    slot.mesh.visible = true;
    targetRoot.add(slot.mesh);
    return slot;
  }

  releaseIceBlock(slot) {
    if (!slot) return;
    slot.inUse = false;
    slot.mesh.visible = false;
    this.parent.add(slot.mesh);
  }

  spawnForkedLightning(ax, ay, az, bx, by, bz, colorHex = 0xffe033) {
    const main = this.bolts.find(b => !b.active) || this.bolts[0];
    const arr = main.geo.attributes.position.array;
    const segs = 7;
    let midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5, midZ = (az + bz) * 0.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = (i === 0 || i === segs) ? 0 : 0.44;
      const px = ax + (bx - ax) * t + (Math.random() - 0.5) * jitter;
      const py = ay + (by - ay) * t + (Math.random() - 0.5) * jitter * 0.6;
      const pz = az + (bz - az) * t + (Math.random() - 0.5) * jitter;
      arr[i * 3] = px; arr[i * 3 + 1] = py; arr[i * 3 + 2] = pz;
      if (i === 3) { midX = px; midY = py; midZ = pz; }
    }
    main.geo.attributes.position.needsUpdate = true;
    main.geo.setDrawRange(0, segs + 1);
    main.mat.color.setHex(colorHex);
    main.mat.opacity = 1.0;
    main.active = true;
    main.age = 0;
    main.dur = 0.28;
    main.startOp = 1.0;
    main.line.visible = true;

    const fork = this.bolts.find(b => !b.active);
    if (fork) {
      const fa = fork.geo.attributes.position.array;
      fa[0] = midX; fa[1] = midY; fa[2] = midZ;
      fa[3] = midX + (Math.random() - 0.5) * 1.1; fa[4] = midY + 0.2; fa[5] = midZ + (Math.random() - 0.5) * 1.1;
      fa[6] = midX + (Math.random() - 0.5) * 1.6; fa[7] = midY - 0.2; fa[8] = midZ + (Math.random() - 0.5) * 1.6;
      fork.geo.attributes.position.needsUpdate = true;
      fork.geo.setDrawRange(0, 3);
      fork.mat.color.setHex(0x99f6ff);
      fork.mat.opacity = 0.9;
      fork.active = true;
      fork.age = 0;
      fork.dur = 0.24;
      fork.startOp = 0.9;
      fork.line.visible = true;
    }
  }

  spawnIceShatter(x, z, count = 8) {
    let spawned = 0;
    for (let i = 0; i < this.iceShards.length && spawned < count; i++) {
      const sh = this.iceShards[i];
      if (sh.active) continue;
      sh.active = true;
      sh.age = 0;
      sh.dur = 0.72;
      sh.mesh.scale.setScalar(0.7 + Math.random() * 0.65);
      sh.mesh.position.set(x, 0.9 + Math.random() * 0.5, z);
      const a = Math.random() * Math.PI * 2, spd = 2.4 + Math.random() * 3.8;
      sh.vx = Math.cos(a) * spd;
      sh.vy = 2.5 + Math.random() * 3.2;
      sh.vz = Math.sin(a) * spd;
      sh.rot = (Math.random() - 0.5) * 12;
      sh.mesh.visible = true;
      spawned += 1;
    }
  }

  spawnBurst(x, y, z, colorHex, scale = 1.0, dur = 0.36, count = 5) {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.dur = dur * (0.75 + Math.random() * 0.45);
      s.baseScale = scale * (0.42 + Math.random() * 0.42);
      s.gravity = 3.2;
      const a = (spawned / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (1.6 + Math.random() * 2.6) * Math.min(1.5, scale);
      s.vx = Math.cos(a) * spd;
      s.vy = 1.2 + Math.random() * 2.2;
      s.vz = Math.sin(a) * spd;
      s.mesh.position.set(x, y, z);
      s.mesh.scale.setScalar(s.baseScale);
      s.mesh.material.color.setHex(colorHex);
      s.mesh.material.opacity = 0.96;
      s.mesh.visible = true;
      spawned += 1;
    }
  }

  spawnSlashArc(x, z, yaw, colorHex, scale = 1.4) {
    let slot = this.slashes.find(s => !s.active);
    if (!slot) slot = this.slashes[0];
    slot.active = true;
    slot.age = 0;
    slot.dur = 0.22;
    slot.startScale = scale * 0.55;
    slot.endScale = scale * 1.35;
    slot.mesh.position.set(x, 0.92, z);
    slot.mesh.rotation.set(Math.PI / 2.2, yaw, 0.2);
    slot.mesh.scale.setScalar(slot.startScale);
    slot.mesh.material.color.setHex(colorHex);
    slot.mesh.material.opacity = 0.92;
    slot.mesh.visible = true;
  }

  spawnCashOrbs(cx, cz, total, count, walkableGrid) {
    const each = Math.max(20, Math.round(total / Math.max(1, count)));
    for (let i = 0; i < count; i++) {
      const slot = this.cashOrbs[this.cashCursor % this.cashOrbs.length];
      this.cashCursor += 1;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const tx = cx + Math.cos(a) * 0.85, tz = cz + Math.sin(a) * 0.85;
      const blocked = walkableGrid ? walkableGrid.overlapsAnyWall(tx, tz, 0.35) : false;
      const sx = blocked ? cx : tx;
      const sz = blocked ? cz : tz;
      slot.active = true;
      slot.x = sx;
      slot.z = sz;
      slot.value = each;
      slot.mesh.position.set(sx, 0.24, sz);
      slot.mesh.rotation.y = a;
      slot.mesh.visible = true;
    }
  }

  spawnBullet(x, y, z, vx, vz, colorHex, source, dmg = 18, scale = 1.0) {
    for (const b of this.bullets) {
      if (b.active) continue;
      b.active = true;
      b.x = x; b.y = y; b.z = z;
      b.vx = vx; b.vz = vz;
      b.age = 0;
      b.maxAge = 2.6;
      b.dmg = dmg;
      b.source = source;
      b.mesh.position.set(x, y, z);
      b.mesh.scale.setScalar(scale);
      b.mesh.material.color.setHex(colorHex);
      b.mesh.visible = true;
      return b;
    }
    return null;
  }

  spawnRipple(x, z, maxR = 3.0, colorHex = 0x38e8ff, opacity = 0.72, dur = 0.65) {
    let slot = this.ripples.find(r => !r.active);
    if (!slot) slot = this.ripples[0];
    slot.active = true;
    slot.age = 0;
    slot.dur = dur;
    slot.maxR = maxR;
    slot.mesh.position.set(x, 0.045, z);
    slot.mesh.scale.set(maxR, maxR, 1);
    const u = slot.mat?.uniforms;
    if (u) {
      u.uColor.value.setHex(colorHex);
      u.uProgress.value = 0;
      u.uOpacity.value = opacity;
    }
    slot.mesh.visible = true;
  }

  spawnDecal(x, z, radius = 1.2, colorHex = 0x1a1414, dur = 9.0) {
    const slot = this.decals[this.decalCursor % this.decals.length];
    this.decalCursor += 1;
    slot.active = true;
    slot.age = 0;
    slot.dur = dur;
    slot.mesh.position.set(x, 0.026, z);
    slot.mesh.scale.set(radius, radius, 1);
    slot.mesh.material.color.setHex(colorHex);
    slot.mesh.material.opacity = 0.68;
    slot.mesh.visible = true;
  }

  update(dt, floor, player, lockerMode, onPlayerHit, magnetR = 2.1, onCashPickup = null) {
    // 1. Update pooled sparks
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.dur) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.age / s.dur;
      s.vy -= s.gravity * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.06, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(s.baseScale * (1 - p * 0.65));
      s.mesh.material.opacity = 1 - p;
    }

    // 2. Update pooled weapon slash arcs
    for (let i = 0; i < this.slashes.length; i++) {
      const sl = this.slashes[i];
      if (!sl.active) continue;
      sl.age += dt;
      if (sl.age >= sl.dur) {
        sl.active = false;
        sl.mesh.visible = false;
        continue;
      }
      const t = sl.age / sl.dur;
      sl.mesh.scale.setScalar(sl.startScale + (sl.endScale - sl.startScale) * t);
      sl.mesh.rotation.z += sl.spinY * dt;
      sl.mesh.material.opacity = 0.92 * (1 - t);
    }

    // 3. Update pooled cash bill stacks
    for (let i = 0; i < this.cashOrbs.length; i++) {
      const o = this.cashOrbs[i];
      if (!o.active) continue;
      o.mesh.rotation.y += dt * 3.0;
      const dx = player.x - o.x, dz = player.z - o.z, d = Math.hypot(dx, dz);
      if (d <= magnetR) {
        o.x += (dx / Math.max(0.05, d)) * 10 * dt;
        o.z += (dz / Math.max(0.05, d)) * 10 * dt;
        o.mesh.position.set(o.x, 0.28, o.z);
      }
      if (d <= 0.85) {
        o.active = false;
        o.mesh.visible = false;
        if (onCashPickup) onCashPickup(o.value);
      }
    }

    // 4. Update pooled bullets
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      if (!b.active) continue;
      b.age += dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);
      if (lockerMode === 'none' && Math.hypot(b.x - player.x, b.z - player.z) <= 0.58) {
        b.active = false;
        b.mesh.visible = false;
        onPlayerHit(b.dmg, b.source);
      } else if (b.age > b.maxAge || floor.walkableGrid.overlapsAnyWall(b.x, b.z, 0.14)) {
        b.active = false;
        b.mesh.visible = false;
        this.spawnBurst(b.x, b.y, b.z, b.mesh.material.color.getHex(), 0.45, 0.22, 3);
      }
    }

    // 5. Update pooled animated shader ripples
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.dur) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      if (r.mat?.uniforms) {
        r.mat.uniforms.uProgress.value = r.age / r.dur;
      }
    }

    // 6. Update pooled floor decals
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.dur) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      if (d.age > d.dur * 0.72) {
        d.mesh.material.opacity = 0.68 * (1 - (d.age - d.dur * 0.72) / (d.dur * 0.28));
      }
    }

    // 7. Update pooled forked lightning bolts
    for (let i = 0; i < this.bolts.length; i++) {
      const lt = this.bolts[i];
      if (!lt.active) continue;
      lt.age += dt;
      if (lt.age >= lt.dur) {
        lt.active = false;
        lt.line.visible = false;
        continue;
      }
      lt.mat.opacity = lt.startOp * (1 - lt.age / lt.dur);
    }

    // 8. Update pooled shatter ice fragments
    for (let i = 0; i < this.iceShards.length; i++) {
      const sh = this.iceShards[i];
      if (!sh.active) continue;
      sh.age += dt;
      if (sh.age >= sh.dur) {
        sh.active = false;
        sh.mesh.visible = false;
        continue;
      }
      sh.vy -= 14 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y = Math.max(0.06, sh.mesh.position.y + sh.vy * dt);
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += sh.rot * dt;
      sh.mesh.rotation.y += sh.rot * dt;
    }
  }
}
