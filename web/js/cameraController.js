import * as THREE from '../vendor/three.module.min.js';

// Unrestricted Full 3D Tactical Camera:
// - Simultaneous two-finger FREE PAN anywhere across the map (XZ plane)
// - Two-finger PINCH zoom (birds-eye overview <-> tight tactical shoulder view)
// - Two-finger 360° TWIST/ROTATE orbital camera around current focus point
// - Desktop right-drag orbit, middle-drag / Alt-drag free pan, wheel zoom, Q/E rotate
// - Quick-tap Recenter button + 3-second Floor Briefing isometric sweep intro

export class CameraController {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.25, 160);
    this.defaultYaw = 0.62;
    this.defaultDistance = 17.5;
    this.minDistance = 7.8;    // tight tactical shoulder view
    this.maxDistance = 32.0;   // birds-eye floor overview
    this.minPitch = 0.56;      // sleek tactical angle when zoomed in
    this.maxPitch = 1.22;      // high birds-eye overview when zoomed out
    this.maxScoutDistance = 26.0;

    this.currentYaw = this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.currentDistance = this.defaultDistance;
    this.targetDistance = this.defaultDistance;
    this.currentFocus = new THREE.Vector3();
    this.currentScout = new THREE.Vector3();
    this.targetScout = new THREE.Vector3();
    this.boundsX = [-14, 14];
    this.boundsZ = [-18, 18];

    this.isPanning = false;
    this.briefingTimer = 0;
    this.briefingTotal = 3.0;
    this.shakeIntensity = 0;
    this.lastOffsetFlag = false;
    this.onOffsetChange = null;

    this.applyTransform();
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  configureForFloor(spawn, halfW, halfD, playBriefingSweep = true) {
    this.boundsX = [-halfW, halfW];
    this.boundsZ = [-halfD, halfD];
    this.currentYaw = playBriefingSweep ? this.defaultYaw - 0.55 : this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.currentDistance = playBriefingSweep ? 27.5 : this.defaultDistance;
    this.targetDistance = this.defaultDistance;
    this.currentScout.set(0, 0, playBriefingSweep ? -5.0 : 0);
    this.targetScout.set(0, 0, 0);
    this.currentFocus.set(spawn.x, 0, spawn.z);
    this.briefingTimer = playBriefingSweep ? this.briefingTotal : 0;
    this.applyTransform();
    this.checkOffsetFlag(true);
  }

  skipBriefingSweep() {
    this.briefingTimer = 0;
    this.targetScout.set(0, 0, 0);
    this.targetDistance = this.defaultDistance;
    this.targetYaw = this.defaultYaw;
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

  // Unrestricted 2D free pan across the entire map in camera-relative XZ coordinates!
  applyFreePanDelta(pixelDX, pixelDY) {
    const panScale = 0.032 * (this.currentDistance / this.defaultDistance);
    const fwdX = -Math.sin(this.currentYaw);
    const fwdZ = -Math.cos(this.currentYaw);
    const rightX = Math.cos(this.currentYaw);
    const rightZ = -Math.sin(this.currentYaw);

    this.targetScout.x += (-rightX * pixelDX + fwdX * pixelDY) * panScale;
    this.targetScout.z += (-rightZ * pixelDX + fwdZ * pixelDY) * panScale;

    const len = Math.hypot(this.targetScout.x, this.targetScout.z);
    if (len > this.maxScoutDistance) {
      this.targetScout.x = (this.targetScout.x / len) * this.maxScoutDistance;
      this.targetScout.z = (this.targetScout.z / len) * this.maxScoutDistance;
    }
  }

  applyScoutVerticalDelta(pixelDY) {
    this.applyFreePanDelta(0, pixelDY);
  }

  // Camera-relative movement direction (up on joystick/W always moves away from current camera yaw!)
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

    if (this.briefingTimer > 0) {
      this.briefingTimer = Math.max(0, this.briefingTimer - cdt);
      const t = 1 - this.briefingTimer / this.briefingTotal;
      const ease = 1 - Math.pow(1 - t, 3);
      this.currentYaw = (this.defaultYaw - 0.55) + 0.55 * ease;
      this.currentDistance = 27.5 + (this.defaultDistance - 27.5) * ease;
      this.currentScout.set(0, 0, -5.0 * (1 - ease));
      this.currentFocus.set(playerPos.x + this.currentScout.x, 0, playerPos.z + this.currentScout.z);
      this.applyTransform();
      return;
    }

    if (isPlayerMoving && !this.isPanning) {
      const f = Math.min(1, 2.8 * cdt);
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
    this.camera.lookAt(fx, 0.35, fz);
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
