import * as THREE from '../vendor/three.module.min.js';

// Vertical-First Portrait Chase Camera with Look-Ahead Bias & Strict Two-Finger Controls (v19):
// - Tilted forward elevated chase framing with generous look-ahead along player facing/movement
// - Strict two-finger FREE PAN, PINCH ZOOM, and 360° TWIST/ORBIT on touch
// - Desktop: Right-drag / Q / E orbit, Middle-drag pan, Wheel zoom, R recenter
// - Supports vertical cabin elevation tracking during Lift Ascent cutscenes

export class CameraController {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.25, 170);
    this.camera.up.set(0, 1, 0);
    // Vertical portrait-friendly forward chase angle (corridors stack cleanly ahead!)
    this.defaultYaw = 0.0;
    this.defaultDistance = 16.4;
    this.minDistance = 8.8;    // close tactical view
    this.maxDistance = 28.0;   // wide floor overview
    this.minPitch = 0.64;      // tilted forward tactical chase angle
    this.maxPitch = 1.16;      // high birds-eye overview when zoomed out
    this.maxScoutDistance = 14.0;

    this.currentYaw = this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.currentDistance = this.defaultDistance;
    this.targetDistance = this.defaultDistance;
    this.currentFocus = new THREE.Vector3();
    this.currentLookAhead = new THREE.Vector3(0, 0, -1.4);
    this.currentLookMag = 1.45;
    this.currentScout = new THREE.Vector3();
    this.targetScout = new THREE.Vector3();
    this.focusY = 0;
    this.targetFocusY = 0;
    this.boundsX = [-12, 12];
    this.boundsZ = [-15, 15];
    this.lastPlayerPos = { x: 0, z: 0 };

    this.isPanning = false;
    this.briefingTimer = 0;
    this.briefingTotal = 2.4;
    this.shakeIntensity = 0;
    this.shakePhase = 0;
    this.lastOffsetFlag = false;
    this.onOffsetChange = null;

    this.applyTransform();
  }

  resize(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  configureForFloor(spawn, halfW, halfD, playBriefingSweep = true) {
    // Keep camera focus strictly inside the floor's architectural bounds (never pans into empty void!)
    const padX = Math.min(3.2, Math.max(1.8, halfW * 0.20));
    const padZ = Math.min(3.2, Math.max(1.8, halfD * 0.16));
    this.boundsX = [-halfW + padX, halfW - padX];
    this.boundsZ = [-halfD + padZ, halfD - padZ];

    this.currentYaw = playBriefingSweep ? this.defaultYaw - 0.18 : this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.currentDistance = playBriefingSweep ? 22.5 : this.defaultDistance;
    this.targetDistance = this.defaultDistance;
    this.currentScout.set(0, 0, playBriefingSweep ? -3.4 : 0);
    this.targetScout.set(0, 0, 0);
    this.currentLookAhead.set(0, 0, -1.4);
    this.currentLookMag = 1.45;
    this.focusY = 0;
    this.targetFocusY = 0;
    this.shakeIntensity = 0;
    this.lastPlayerPos = { x: spawn.x, z: spawn.z };

    const initX = this.clampX(spawn.x);
    const initZ = this.clampZ(spawn.z - 1.4);
    this.currentFocus.set(initX, 0, initZ);
    this.briefingTimer = playBriefingSweep ? this.briefingTotal : 0;
    this.applyTransform();
    this.checkOffsetFlag(true);
  }

  clampX(x) {
    return Math.min(this.boundsX[1], Math.max(this.boundsX[0], x));
  }

  clampZ(z) {
    return Math.min(this.boundsZ[1], Math.max(this.boundsZ[0], z));
  }

  clampScoutToFloor() {
    const px = this.lastPlayerPos.x;
    const pz = this.lastPlayerPos.z;
    const maxOffsetX = this.boundsX[1] - px;
    const minOffsetX = this.boundsX[0] - px;
    const maxOffsetZ = this.boundsZ[1] - pz;
    const minOffsetZ = this.boundsZ[0] - pz;
    this.targetScout.x = Math.min(maxOffsetX, Math.max(minOffsetX, this.targetScout.x));
    this.targetScout.z = Math.min(maxOffsetZ, Math.max(minOffsetZ, this.targetScout.z));
    const len = Math.hypot(this.targetScout.x, this.targetScout.z);
    if (len > this.maxScoutDistance) {
      this.targetScout.x = (this.targetScout.x / len) * this.maxScoutDistance;
      this.targetScout.z = (this.targetScout.z / len) * this.maxScoutDistance;
    }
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
    this.isPanning = false;
    this.checkOffsetFlag(true);
  }

  // Straight-on level camera framing for Exit Lift boarding & enclosed vertical shaft ascent!
  frameLiftCutscene(dt, exitX, exitZ, liftY = 0, snapYaw = false, distOverride = 13.4) {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.isPanning = false;
    this.targetScout.set(0, 0, 0);
    this.currentScout.set(0, 0, 0);
    this.currentYaw = Math.atan2(Math.sin(this.currentYaw), Math.cos(this.currentYaw));
    this.targetYaw = 0.0;
    this.targetDistance = distOverride;
    this.targetFocusY = liftY * 0.72;
    this.shakeIntensity = 0;

    if (snapYaw) {
      this.currentYaw = 0.0;
    }
    const s = 1 - Math.exp(-9.5 * cdt);
    this.currentYaw += (this.targetYaw - this.currentYaw) * s;
    this.currentDistance += (this.targetDistance - this.currentDistance) * s;
    this.focusY += (this.targetFocusY - this.focusY) * s;
    this.currentFocus.x += (exitX - this.currentFocus.x) * s;
    this.currentFocus.z += ((exitZ - 0.55) - this.currentFocus.z) * s;
    this.applyTransform();
    this.checkOffsetFlag(false);
  }

  triggerShake(intensity = 0.16) {
    // Cap camera shake so combat feels punchy without micro-jitter!
    this.shakeIntensity = Math.min(0.24, Math.max(this.shakeIntensity, intensity * 0.72));
  }

  applyOrbitDelta(radDelta) {
    if (!Number.isFinite(radDelta)) return;
    const clamped = Math.max(-0.22, Math.min(0.22, radDelta));
    this.targetYaw += clamped * 1.05;
  }

  applyZoomRatio(scaleRatio) {
    if (Number.isFinite(scaleRatio) && scaleRatio > 0.25 && scaleRatio < 4.0) {
      this.targetDistance = Math.min(this.maxDistance, Math.max(this.minDistance, this.targetDistance / scaleRatio));
    }
  }

  // Strictly bounded 2D free pan across the floor in camera-relative XZ coordinates (strictly 2-finger on touch)
  applyFreePanDelta(pixelDX, pixelDY) {
    if (!Number.isFinite(pixelDX) || !Number.isFinite(pixelDY)) return;
    const panScale = 0.026 * (this.currentDistance / this.defaultDistance);
    const fwdX = -Math.sin(this.currentYaw);
    const fwdZ = -Math.cos(this.currentYaw);
    const rightX = Math.cos(this.currentYaw);
    const rightZ = -Math.sin(this.currentYaw);

    this.targetScout.x += (-rightX * pixelDX + fwdX * pixelDY) * panScale;
    this.targetScout.z += (-rightZ * pixelDX + fwdZ * pixelDY) * panScale;
    this.clampScoutToFloor();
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

  update(dt, playerPos, isPlayerMoving, opts = {}) {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.lastPlayerPos.x = playerPos.x;
    this.lastPlayerPos.z = playerPos.z;

    if (this.briefingTimer > 0) {
      this.briefingTimer = Math.max(0, this.briefingTimer - cdt);
      const t = 1 - this.briefingTimer / this.briefingTotal;
      const ease = 1 - Math.pow(1 - t, 3);
      this.currentYaw = (this.defaultYaw - 0.18) + 0.18 * ease;
      this.currentDistance = 22.5 + (this.defaultDistance - 22.5) * ease;
      this.currentScout.set(0, 0, -3.4 * (1 - ease));
      this.currentFocus.set(
        this.clampX(playerPos.x + this.currentScout.x),
        0,
        this.clampZ(playerPos.z - 1.4 + this.currentScout.z)
      );
      this.applyTransform();
      return;
    }

    if (isPlayerMoving && !this.isPanning) {
      const f = 1 - Math.exp(-3.2 * cdt);
      this.targetScout.x += (0 - this.targetScout.x) * f;
      this.targetScout.z += (0 - this.targetScout.z) * f;
      if (Math.hypot(this.targetScout.x, this.targetScout.z) < 0.04) {
        this.targetScout.set(0, 0, 0);
      }
    }
    this.clampScoutToFloor();

    // Critically damped smooth exponential tracking (eliminates sudden snaps & micro-shake!)
    const sYaw = 1 - Math.exp(-10.0 * cdt);
    const sDist = 1 - Math.exp(-9.0 * cdt);
    const sFocus = 1 - Math.exp(-(opts.ventSmooth ? 5.2 : 7.8) * cdt);
    const sLook = 1 - Math.exp(-3.6 * cdt);

    const yawDiff = Math.atan2(Math.sin(this.targetYaw - this.currentYaw), Math.cos(this.targetYaw - this.currentYaw));
    this.currentYaw += yawDiff * sYaw;
    this.currentDistance += (this.targetDistance - this.currentDistance) * sDist;
    this.currentScout.x += (this.targetScout.x - this.currentScout.x) * sYaw;
    this.currentScout.z += (this.targetScout.z - this.currentScout.z) * sYaw;
    this.focusY += (this.targetFocusY - this.focusY) * sDist;

    // Gentle look-ahead that never snaps on joystick release, locker hide, or vent travel!
    if (!opts.freezeLookAhead) {
      const camFwdX = -Math.sin(this.currentYaw);
      const camFwdZ = -Math.cos(this.currentYaw);
      const targetLookMag = isPlayerMoving ? 2.15 : 1.45;
      this.currentLookMag += (targetLookMag - this.currentLookMag) * sLook;
      let dirX = camFwdX, dirZ = camFwdZ;
      if (isPlayerMoving) {
        const pYaw = playerPos.yaw || 0;
        const faceX = -Math.sin(pYaw), faceZ = -Math.cos(pYaw);
        dirX = faceX * 0.55 + camFwdX * 0.45;
        dirZ = faceZ * 0.55 + camFwdZ * 0.45;
      }
      const targetLaX = dirX * this.currentLookMag;
      const targetLaZ = dirZ * this.currentLookMag;
      this.currentLookAhead.x += (targetLaX - this.currentLookAhead.x) * sLook;
      this.currentLookAhead.z += (targetLaZ - this.currentLookAhead.z) * sLook;
    }

    const desiredX = this.clampX(playerPos.x + this.currentLookAhead.x + this.currentScout.x);
    const desiredZ = this.clampZ(playerPos.z + this.currentLookAhead.z + this.currentScout.z);
    this.currentFocus.x += (desiredX - this.currentFocus.x) * sFocus;
    this.currentFocus.z += (desiredZ - this.currentFocus.z) * sFocus;

    if (this.shakeIntensity > 0.001) {
      this.shakePhase += cdt * 42;
      this.shakeIntensity *= Math.exp(-13 * cdt);
      if (this.shakeIntensity < 0.004) this.shakeIntensity = 0;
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
      sx = Math.sin(this.shakePhase * 1.1) * this.shakeIntensity;
      sy = Math.cos(this.shakePhase * 1.7) * this.shakeIntensity * 0.4;
      sz = Math.cos(this.shakePhase * 0.9) * this.shakeIntensity;
    }

    const fx = this.currentFocus.x + sx;
    const fy = this.focusY;
    const fz = this.currentFocus.z + sz;

    // Strictly lock camera roll to 0 (world-up Y axis) so perspective never tilts sideways!
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(
      fx + Math.sin(this.currentYaw) * horiz,
      fy + vert + sy,
      fz + Math.cos(this.currentYaw) * horiz
    );
    this.camera.lookAt(fx, fy + 0.45, fz);
  }

  checkOffsetFlag(force) {
    const scoutLen = Math.hypot(this.targetScout.x, this.targetScout.z);
    const yawDelta = Math.abs(Math.atan2(Math.sin(this.targetYaw - this.defaultYaw), Math.cos(this.targetYaw - this.defaultYaw)));
    const zoomDelta = Math.abs(this.targetDistance - this.defaultDistance);
    const isOffset = scoutLen > 1.0 || yawDelta > 0.18 || zoomDelta > 2.2;
    if (force || isOffset !== this.lastOffsetFlag) {
      this.lastOffsetFlag = isOffset;
      if (this.onOffsetChange) this.onOffsetChange(isOffset);
    }
  }
}
