import * as THREE from '../vendor/three.module.min.js';
import { makeAnimatedRippleMesh } from './postFX.js';

// Zero-Allocation Pre-Allocated VFX, Bullet & Ripple Pool for Shadow Step v14.
// Eliminates mid-combat / vent frame-drop spikes caused by runtime Geometry/ShaderMaterial allocations!

export class VFXPool {
  constructor(parentGroup) {
    this.parent = parentGroup;

    // Shared immutable geometries (allocated ONCE for entire app lifetime)
    this.sparkGeo = new THREE.SphereGeometry(0.11, 7, 7);
    this.bulletGeo = new THREE.SphereGeometry(0.13, 8, 8);
    this.decalGeo = new THREE.CircleGeometry(1, 18);

    // 1. Pre-allocated Spark / Poof / Explosion Pool (72 meshes)
    this.sparks = [];
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.visible = false;
      this.parent.add(mesh);
      this.sparks.push({ active: false, mesh, vx: 0, vy: 0, vz: 0, age: 0, dur: 0.4, baseScale: 1, gravity: 4.5 });
    }

    // 2. Pre-allocated Enemy / Boss Bullet Pool (48 meshes)
    this.bullets = [];
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
      const mesh = new THREE.Mesh(this.bulletGeo, mat);
      mesh.visible = false;
      this.parent.add(mesh);
      this.bullets.push({ active: false, mesh, x: 0, y: 1.05, z: 0, vx: 0, vz: 0, age: 0, maxAge: 2.6, dmg: 18, source: '' });
    }

    // 3. Pre-allocated Animated Shader Ripple Pool (18 pre-compiled ShaderMaterials — ZERO mid-combat compile!)
    this.ripples = [];
    for (let i = 0; i < 18; i++) {
      const mesh = makeAnimatedRippleMesh(0x38e8ff, 1.0, 0.7);
      mesh.visible = false;
      this.parent.add(mesh);
      this.ripples.push({ active: false, mesh, age: 0, dur: 0.65, maxR: 3.0 });
    }

    // 4. Pre-allocated Floor Scorch / Crater Decal Pool (28 meshes)
    this.decals = [];
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x1a1414, transparent: true, opacity: 0.72, depthWrite: false });
      const mesh = new THREE.Mesh(this.decalGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.parent.add(mesh);
      this.decals.push({ active: false, mesh, age: 0, dur: 9.0 });
    }
    this.decalCursor = 0;
  }

  resetAll() {
    for (const s of this.sparks) { s.active = false; s.mesh.visible = false; }
    for (const b of this.bullets) { b.active = false; b.mesh.visible = false; }
    for (const r of this.ripples) { r.active = false; r.mesh.visible = false; }
    for (const d of this.decals) { d.active = false; d.mesh.visible = false; }
  }

  spawnBurst(x, y, z, colorHex, scale = 1.0, dur = 0.36, count = 6) {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.dur = dur * (0.75 + Math.random() * 0.45);
      s.baseScale = scale * (0.42 + Math.random() * 0.45);
      s.gravity = 3.2;
      const a = (spawned / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (1.6 + Math.random() * 2.8) * Math.min(1.6, scale);
      s.vx = Math.cos(a) * spd;
      s.vy = 1.2 + Math.random() * 2.4;
      s.vz = Math.sin(a) * spd;
      s.mesh.position.set(x, y, z);
      s.mesh.scale.setScalar(s.baseScale);
      s.mesh.material.color.setHex(colorHex);
      s.mesh.material.opacity = 0.96;
      s.mesh.visible = true;
      spawned += 1;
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
    slot.mesh.scale.set(maxR * 2, maxR * 2, 1);
    const u = slot.mesh.material.uniforms;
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

  update(dt, floor, player, lockerMode, onPlayerHit) {
    // 1. Update pooled sparks
    for (const s of this.sparks) {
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

    // 2. Update pooled bullets
    for (const b of this.bullets) {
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

    // 3. Update pooled animated shader ripples
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.dur) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      if (r.mesh.material.uniforms) {
        r.mesh.material.uniforms.uProgress.value = r.age / r.dur;
      }
    }

    // 4. Update pooled floor decals
    for (const d of this.decals) {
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
  }
}
