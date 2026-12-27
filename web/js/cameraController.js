import * as THREE from '../vendor/three.module.min.js';

// Full 3D tactical camera:
// - Simultaneous two-finger rotation (360° yaw orbit) + two-finger pinch zoom
// - One-finger vertical drag (top half, outside joystick zone) to scout rooms ahead
// - Quick recenter + soft spring-back when ninja resumes moving
// - Strict gesture isolation from floating joystick + desktop mouse/wheel support

export class CameraController {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.25, 150);
    this.defaultYaw = 0.62; // Classic 3/4 isometric architectural diorama angle
    this.defaultDistance = 16.8;
    this.minDistance = 9.2;
    this.maxDistance = 27.0;
    this.minPitch = 0.76;
    this.maxPitch = 1.06;
    this.maxScoutDistance = 15.0;

    this.currentYaw = this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.currentDistance = this.defaultDistance;
    this.targetDistance = this.defaultDistance;
    this.currentFocus = new THREE.Vector3();
    this.currentScout = new THREE.Vector3();
    this.targetScout = new THREE.Vector3();
    this.boundsX = [-12, 12];
    this.boundsZ = [-16, 16];

    this.isPanning = false;
    this.shakeIntensity = 0;
    this.lastOffsetFlag = false;
    this.onOffsetChange = null;

    this.applyTransform();
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  configureForFloor(spawn, halfW, halfD) {
    this.boundsX = [-halfW, halfW];
    this.boundsZ = [-halfD, halfD];
    this.currentYaw = this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.currentDistance = this.defaultDistance;
    this.targetDistance = this.defaultDistance;
    this.currentScout.set(0, 0, 0);
    this.targetScout.set(0, 0, 0);
    this.currentFocus.set(spawn.x, 0, spawn.z);
    this.applyTransform();
    this.checkOffsetFlag(true);
  }

  recenter() {
    this.targetScout.set(0, 0, 0);
    this.currentYaw = Math.atan2(Math.sin(this.currentYaw), Math.cos(this.currentYaw));
    this.targetYaw = this.defaultYaw;
    this.targetDistance = this.defaultDistance;
    this.checkOffsetFlag(true);
  }

  triggerShake(intensity = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  applyOrbitDelta(radDelta) {
    this.targetYaw += radDelta * 1.15;
  }

  applyZoomRatio(scaleRatio) {
    if (scaleRatio > 0.01) {
      this.targetDistance = Math.min(this.maxDistance, Math.max(this.minDistance, this.targetDistance / scaleRatio));
    }
  }

  applyScoutVerticalDelta(pixelDY) {
    const panScale = 0.034 * (this.currentDistance / this.defaultDistance);
    const fwdX = -Math.sin(this.currentYaw);
    const fwdZ = -Math.cos(this.currentYaw);
    this.targetScout.x += fwdX * pixelDY * panScale;
    this.targetScout.z += fwdZ * pixelDY * panScale;
    const len = Math.hypot(this.targetScout.x, this.targetScout.z);
    if (len > this.maxScoutDistance) {
      this.targetScout.x = (this.targetScout.x / len) * this.maxScoutDistance;
      this.targetScout.z = (this.targetScout.z / len) * this.maxScoutDistance;
    }
  }

  // Projects joystick (dx = right, dy = up) onto XZ floor relative to current 3D camera yaw
  worldMoveDir(dx, dy) {
    const fwdX = -Math.sin(this.currentYaw);
    const fwdZ = -Math.cos(this.currentYaw);
    const rightX = Math.cos(this.currentYaw);
    const rightZ = -Math.sin(this.currentYaw);
    const wx = fwdX * dy + rightX * dx;
    const wz = fwdZ * dy + rightZ * dx;
    const len = Math.hypot(wx, wz);
    if (len < 0.0001) return { x: 0, z: 0, mag: 0 };
    const clamped = Math.min(1, len);
    return { x: (wx / len) * clamped, z: (wz / len) * clamped, mag: clamped };
  }

  update(dt, playerPos, isPlayerMoving) {
    const cdt = Math.min(0.05, Math.max(0.001, dt));

    if (isPlayerMoving && !this.isPanning) {
      const f = Math.min(1, 3.2 * cdt);
      this.targetScout.x += (0 - this.targetScout.x) * f;
      this.targetScout.z += (0 - this.targetScout.z) * f;
      if (Math.hypot(this.targetScout.x, this.targetScout.z) < 0.04) {
        this.targetScout.set(0, 0, 0);
      }
    }

    const sFast = 1 - Math.exp(-12 * cdt);
    const sFocus = 1 - Math.exp(-9.5 * cdt);

    this.currentYaw += (this.targetYaw - this.currentYaw) * sFast;
    this.currentDistance += (this.targetDistance - this.currentDistance) * sFast;
    this.currentScout.x += (this.targetScout.x - this.currentScout.x) * sFast;
    this.currentScout.z += (this.targetScout.z - this.currentScout.z) * sFast;

    const dx = Math.min(this.boundsX[1], Math.max(this.boundsX[0], playerPos.x + this.currentScout.x));
    const dz = Math.min(this.boundsZ[1], Math.max(this.boundsZ[0], playerPos.z + this.currentScout.z));
    this.currentFocus.x += (dx - this.currentFocus.x) * sFocus;
    this.currentFocus.z += (dz - this.currentFocus.z) * sFocus;

    if (this.shakeIntensity > 0.001) {
      this.shakeIntensity *= Math.exp(-14 * cdt);
      if (this.shakeIntensity < 0.005) this.shakeIntensity = 0;
    }

    this.applyTransform();
    this.checkOffsetFlag(false);
  }

  applyTransform() {
    const zoomRatio = (this.currentDistance - this.minDistance) / Math.max(0.01, this.maxDistance - this.minDistance);
    const pitch = this.minPitch + (this.maxPitch - this.minPitch) * zoomRatio;

    const horiz = Math.cos(pitch) * this.currentDistance;
    const vert = Math.sin(pitch) * this.currentDistance;

    let sx = 0, sy = 0, sz = 0;
    if (this.shakeIntensity > 0.001) {
      sx = (Math.random() * 2 - 1) * this.shakeIntensity;
      sy = (Math.random() * 2 - 1) * this.shakeIntensity * 0.5;
      sz = (Math.random() * 2 - 1) * this.shakeIntensity;
    }

    const fx = this.currentFocus.x + sx;
    const fz = this.currentFocus.z + sz;

    this.camera.position.set(
      fx + Math.sin(this.currentYaw) * horiz,
      vert + sy,
      fz + Math.cos(this.currentYaw) * horiz
    );
    this.camera.lookAt(fx, 0, fz);
  }

  checkOffsetFlag(force) {
    const scoutLen = Math.hypot(this.targetScout.x, this.targetScout.z);
    const yawDelta = Math.abs(Math.atan2(Math.sin(this.targetYaw - this.defaultYaw), Math.cos(this.targetYaw - this.defaultYaw)));
    const zoomDelta = Math.abs(this.targetDistance - this.defaultDistance);
    const isOffset = scoutLen > 1.0 || yawDelta > 0.22 || zoomDelta > 2.2;
    if (force || isOffset !== this.lastOffsetFlag) {
      this.lastOffsetFlag = isOffset;
      if (this.onOffsetChange) this.onOffsetChange(isOffset);
    }
  }
}
