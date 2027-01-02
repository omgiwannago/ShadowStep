import { soundEngine } from './soundEngine.js';
import { computerScreenMaterial, makeFloatingLabel } from './textures.js';

// MissionController v19:
// - Patrolling Keycard Courier + Alarm Mainframe objective (replaces redundant Junction)
// - Interactive Fuse-Box Wire-Cut mini-game lifecycle (click/tap fuse box -> animated snipping!)
// - Hostage Recapture AI on Bust: guards actively intercept abandoned hostages & march them back to their original cell!
// - Rebalanced scarce cash rewards (~55% lower) & clean keycard step-back unlock

export class MissionController {
  constructor(engine) {
    this.engine = engine;
    this.reset();
  }

  reset() {
    this.activeMiniGame = null;
    this.discoveredCode = null;
    this.hasCourierKeycard = false;
    this.speedTimerRem = 0;
    this.speedTimerMax = 0;
    this.artifactsStolen = 0;
    this.vipsEliminated = 0;
    this.relaysDisabled = 0;
    this.overwatchDisabled = false;
    this.escortHistory = [];
  }

  configureForFloor(floor) {
    this.reset();
    if (floor.objective.type === 'speedExtraction') {
      this.speedTimerMax = floor.objective.timeLimit || 150;
      this.speedTimerRem = this.speedTimerMax;
    }
  }

  get isGhostHeist() {
    return Boolean(this.engine.floor?.objective?.noKills);
  }

  get freedHostageCount() {
    if (!this.engine.floor?.hostages) return 0;
    return this.engine.floor.hostages.filter(h => h.state === 'following' || h.state === 'extracted').length;
  }

  get allHostagesFollowing() {
    const hs = this.engine.floor?.hostages || [];
    return hs.length > 0 && hs.every(h => h.state === 'following' || h.state === 'extracted');
  }

  get snipersRemaining() {
    if (!this.engine.floor?.enemies) return 0;
    return this.engine.floor.enemies.filter(e => e.alive && e.isOverwatchSniper).length;
  }

  isObjectiveComplete() {
    const floor = this.engine.floor;
    if (!floor) return false;
    const obj = floor.objective;
    const fs = this.engine.floorState;
    const hacksOk = !obj.targetHacks || fs.hacks >= obj.targetHacks;
    const artOk = !obj.targetArtifacts || this.artifactsStolen >= obj.targetArtifacts;
    const rescueOk = !obj.targetRescues || this.freedHostageCount >= obj.targetRescues;
    const vipOk = !obj.targetVIPs || this.vipsEliminated >= obj.targetVIPs;
    const relayOk = !obj.targetRelays || this.relaysDisabled >= obj.targetRelays;
    const sniperOk = obj.type !== 'sniperOverwatch' || this.overwatchDisabled || this.snipersRemaining === 0;
    const keycardOk = !obj.requiresCourierKeycard || this.hasCourierKeycard;
    if (obj.type === 'boss') return relayOk && fs.bossDefeated;
    return hacksOk && artOk && rescueOk && vipOk && sniperOk && keycardOk;
  }

  objectiveText() {
    const floor = this.engine.floor;
    if (!floor) return '';
    const obj = floor.objective;
    const fs = this.engine.floorState;

    if (this.isObjectiveComplete()) {
      return obj.type === 'hostageRescue' ? 'ESCORT TO LIFT' : 'BOARD EXIT LIFT';
    }
    const parts = [];
    if (obj.type === 'keycardCourier') {
      if (!this.hasCourierKeycard) parts.push('🔑 KO COURIER');
      else if (fs.hacks < (obj.targetHacks || 1)) parts.push('📡 BYPASS ALARM');
    }
    if (obj.type === 'sniperOverwatch') {
      if (!this.overwatchDisabled && this.snipersRemaining > 0) parts.push(`🎯 SNIPERS ${this.snipersRemaining}`);
      else parts.push('✓ OVERWATCH OFF');
    }
    if (obj.targetRelays > 0 && this.relaysDisabled < obj.targetRelays) {
      parts.push(`⚡ RELAYS ${this.relaysDisabled}/${obj.targetRelays}`);
    } else if (obj.type === 'boss') {
      parts.push(`👑 DEFEAT ${(fs.bossName || 'BOSS').toUpperCase()}`);
    }
    if (obj.type !== 'keycardCourier' && obj.targetHacks > 0 && fs.hacks < obj.targetHacks) {
      if (obj.miniGame === 'keypad' && !this.discoveredCode) parts.push('🔑 FIND PIN');
      else parts.push(`💻 HACK ${fs.hacks}/${obj.targetHacks}`);
    }
    if (obj.targetRescues > 0 && this.freedHostageCount < obj.targetRescues) {
      parts.push(`🆘 ${floor.biome === 'alien' ? 'CREW' : 'ESCORT'} ${this.freedHostageCount}/${obj.targetRescues}`);
    }
    if (obj.targetArtifacts > 0 && this.artifactsStolen < obj.targetArtifacts) {
      const label = floor.biome === 'alien' ? 'CORE' : 'INTEL';
      parts.push(obj.type === 'speedExtraction' ? `⏱ ${Math.ceil(this.speedTimerRem)}s · ${label}` : `💎 ${label} ${this.artifactsStolen}/${obj.targetArtifacts}`);
    }
    if (obj.targetVIPs > 0 && this.vipsEliminated < obj.targetVIPs) {
      parts.push(`🎯 VIP ${this.vipsEliminated}/${obj.targetVIPs}`);
    }
    return parts.join(' · ') || 'COMPLETE OBJECTIVE';
  }

  onCourierEliminated(courier) {
    if (this.hasCourierKeycard) return;
    this.hasCourierKeycard = true;
    soundEngine.play('hackComplete', 0.95);
    this.engine.spawnBurst(courier.x, 1.0, courier.z, 0xffd647, 1.6, 0.40);
    this.engine.cb.onBanner?.('🔑 KEYCARD SEIZED · BYPASS ALARM MAINFRAME!', 2300);
    this.engine.pushHUD(true);
  }

  update(dt, isPlayerMoving) {
    const eng = this.engine;
    const floor = eng.floor;
    if (!floor) return;

    if (floor.objective.type === 'speedExtraction' && this.speedTimerRem > 0) {
      this.speedTimerRem = Math.max(0, this.speedTimerRem - dt);
      if (this.speedTimerRem <= 0.01 && !eng.transitioning) {
        eng.applyPlayerDamage(999, 'Lockdown Timer Expired');
        return;
      }
    }

    for (const note of floor.passcodeNotes) {
      if (note.label) note.label.position.y = 1.42 + Math.sin(eng.floorTime * 3.2) * 0.06;
      if (!note.discovered && Math.hypot(eng.player.x - note.x, eng.player.z - note.z) <= 3.2) {
        note.discovered = true;
        this.discoveredCode = note.code4;
        soundEngine.play('hackComplete', 0.85);
        eng.cb.onBanner?.(`🔑 PASSCODE FOUND: ${note.code4}!`, 2600);
      }
    }

    for (const a of floor.artifacts) {
      if (a.stolen) continue;
      a.gem.rotation.y += dt * 2.2;
      a.gem.position.y = 1.42 + Math.sin(eng.floorTime * 3.5) * 0.12;
      a.label.position.y = 2.55 + Math.sin(eng.floorTime * 3.0) * 0.10;
      if (Math.hypot(eng.player.x - a.x, eng.player.z - a.z) <= 1.85) {
        a.stolen = true;
        a.gem.visible = false;
        a.caseGlass.visible = false;
        if (a.halo) a.halo.visible = false;
        a.label.visible = false;
        this.artifactsStolen += 1;
        eng.run.cash += 105; // Rebalanced scarce reward
        eng.run.xp += 65;
        soundEngine.play('hackComplete', 1.0);
        eng.spawnBurst(a.x, 1.3, a.z, floor.biome === 'alien' ? 0x4dff88 : 0xffd647, 1.8, 0.42);
        eng.cb.onBanner?.(floor.biome === 'alien' ? '⭐ STAR CORE ACQUIRED!' : '💎 INTEL STOLEN!', 2100);
      }
    }

    this.updateHostageEscort(dt, isPlayerMoving);
  }

  setHostageLabel(h, text, bg, fg, border) {
    if (h.label) h.label.visible = false;
    h.domTag = text;
    h.domTone = text.includes('✓') ? 'done' : 'warn';
  }

  updateHostageEscort(dt, isPlayerMoving) {
    const eng = this.engine;
    const hostages = eng.floor?.hostages || [];
    if (!hostages.length) return;

    const last = this.escortHistory[0];
    if (!last || Math.hypot(eng.player.x - last.x, eng.player.z - last.z) >= 0.28) {
      this.escortHistory.unshift({ x: eng.player.x, z: eng.player.z });
      if (this.escortHistory.length > 60) this.escortHistory.pop();
    }

    let freeing = false, bestProg = 0, chainSlot = 0;

    for (const h of hostages) {
      if (h.state === 'extracted') continue;

      // 1. CAPTIVE STATE (waiting at cell or dropped spot for player rescue)
      if (h.state === 'captive') {
        if (h.label) h.label.position.y = 2.08 + Math.sin(eng.floorTime * 3.4) * 0.08;
        h.rig.bodyPivot.position.y = -0.24;
        h.rig.torsoPivot.rotation.x = 0.22;

        if (Math.hypot(eng.player.x - h.x, eng.player.z - h.z) <= 1.95 && eng.lockerState.mode === 'none') {
          freeing = true;
          h.progress = Math.min(1, h.progress + dt / 1.15);
          bestProg = Math.max(bestProg, h.progress);
          if (h.progress >= 1) {
            h.state = 'following';
            h.captor = null;
            this.setHostageLabel(h, '✓ ESCORTING', 'rgba(8,36,24,0.88)', '#4cf5a6', '#38f59e');
            soundEngine.play('hostageFree', 1.0);
            eng.spawnBurst(h.x, 1.0, h.z, 0x4cf5a6, 1.4, 0.36);
            if (!h.cashAwarded) {
              h.cashAwarded = true;
              eng.run.cash += 75; // Rebalanced scarce reward (only paid once per captive!)
              eng.run.xp += 50;
            }
            eng.cb.onBanner?.(eng.floor.biome === 'alien' ? '🛸 CREW FREED!' : '🆘 CAPTIVE FREED!', 1900);
          }
        } else if (h.progress > 0) {
          h.progress = Math.max(0, h.progress - dt * 0.35);
        }
        continue;
      }

      // 2. RECAPTURED STATE (guard actively marching abandoned hostage back to original cell!)
      if (h.state === 'recaptured') {
        const cap = h.captor;
        if (!cap || !cap.alive || cap.stunRemaining > 0.1 || cap.frozenRem > 0.1) {
          // Player intercepted the escorting guard! Hostage drops back to captive right here!
          if (cap) cap.escortingHostage = null;
          h.captor = null;
          h.state = 'captive';
          h.progress = 0;
          this.setHostageLabel(h, '🆘 RESCUE AGAIN', 'rgba(42,20,8,0.92)', '#ffd647', '#ffb703');
          eng.cb.onBanner?.('⚡ ESCORT GUARD STOPPED · RE-RESCUE CAPTIVE!', 1800);
          continue;
        }

        // Follow 0.85u behind the escorting guard back toward home cell
        const behindX = cap.x + Math.sin(cap.yaw) * 0.85;
        const behindZ = cap.z + Math.cos(cap.yaw) * 0.85;
        const rdx = behindX - h.x, rdz = behindZ - h.z, rDist = Math.hypot(rdx, rdz);
        if (rDist > 0.18) {
          const spd = Math.min(4.8, Math.max(2.6, rDist * 3.5));
          const next = eng.floor.walkableGrid.slideCircle(h.x, h.z, (rdx / rDist) * spd * dt, (rdz / rDist) * spd * dt, 0.40, false);
          h.x = next.x; h.z = next.z;
          h.yaw = eng.lerpAngle(h.yaw, Math.atan2(-rdx, -rdz), Math.min(1, dt * 10));
          h.walkPhase += dt * 10;
          const sw = Math.sin(h.walkPhase) * 0.45;
          h.rig.leftLeg.rotation.x = sw; h.rig.rightLeg.rotation.x = -sw;
          h.rig.bodyPivot.position.y = Math.abs(Math.sin(h.walkPhase)) * 0.05;
          h.rig.torsoPivot.rotation.x = 0.12;
        }
        h.rig.root.position.set(h.x, 0, h.z);
        h.rig.root.rotation.y = h.yaw;

        // Check if guard returned hostage to original spot!
        if (Math.hypot(cap.x - h.homeX, cap.z - h.homeZ) <= 1.25 || Math.hypot(h.x - h.homeX, h.z - h.homeZ) <= 1.05) {
          cap.escortingHostage = null;
          h.captor = null;
          h.x = h.homeX; h.z = h.homeZ;
          h.state = 'captive';
          h.progress = 0;
          h.rig.root.position.set(h.x, 0, h.z);
          this.setHostageLabel(h, '🆘 RE-LOCKED · RESCUE', 'rgba(64,12,20,0.95)', '#ff6b78', '#ff3b5c');
          soundEngine.play('alarm', 0.75);
          eng.cb.onBanner?.('🚨 HOSTAGE RETURNED TO CELL · RESCUE AGAIN!', 2200);
          eng.pushHUD(true);
        }
        continue;
      }

      // 3. FOLLOWING STATE (check for abandonment recapture during Red Alert / player hiding!)
      const playerAbandoned = eng.lockerState.mode !== 'none' || eng.isInSafeZone(eng.player.x, eng.player.z) || Math.hypot(eng.player.x - h.x, eng.player.z - h.z) > 4.6;
      if (playerAbandoned && (eng.redAlertRem > 0.05 || eng.lockerState.mode !== 'none')) {
        for (const e of eng.floor.enemies) {
          if (!e.alive || e.stunRemaining > 0.1 || e.frozenRem > 0.1 || e.isOverwatchSniper || e.archetype === 'detectorDrone' || e.archetype === 'bossWarden' || e.escortingHostage) continue;
          const gd = Math.hypot(e.x - h.x, e.z - h.z);
          if (gd <= 1.65) {
            h.state = 'recaptured';
            h.captor = e;
            e.escortingHostage = h;
            e.investigateTarget = null;
            this.setHostageLabel(h, '🚨 RECAPTURED!', 'rgba(72,10,18,0.95)', '#ff6b78', '#ff3b5c');
            soundEngine.play('alarm', 0.9);
            eng.spawnBurst(h.x, 1.0, h.z, 0xff3b5c, 1.3, 0.34);
            eng.cb.onBanner?.('🚨 GUARD RECAPTURED HOSTAGE · RETURNING TO CELL!', 2300);
            eng.pushHUD(true);
            break;
          } else if (gd <= 11.0 && eng.redAlertRem > 0.05) {
            // Alert guards actively sprint to intercept the abandoned hostage!
            e.investigateTarget = { x: h.x, z: h.z };
            e.highAlertTimer = Math.max(e.highAlertTimer, 8.0);
          }
        }
        if (h.state === 'recaptured') continue;
      }

      chainSlot += 1;
      const trailIdx = Math.min(this.escortHistory.length - 1, chainSlot * 5);
      const targetPt = this.escortHistory[trailIdx] || { x: eng.player.x, z: eng.player.z };
      const dx = targetPt.x - h.x, dz = targetPt.z - h.z;
      const dist = Math.hypot(dx, dz);
      const ninjaFrozen = !isPlayerMoving || eng.lockerState.mode !== 'none';

      if (dist > 0.42 && !ninjaFrozen) {
        const moveSpd = Math.min(6.4, Math.max(3.6, dist * 3.8));
        const next = eng.floor.walkableGrid.slideCircle(h.x, h.z, (dx / dist) * moveSpd * dt, (dz / dist) * moveSpd * dt, 0.42, eng.exitUnlocked);
        h.x = next.x; h.z = next.z;
        h.yaw = eng.lerpAngle(h.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 11));
        h.walkPhase += dt * 12;
        const sw = Math.sin(h.walkPhase) * 0.55;
        h.rig.leftLeg.rotation.x = sw; h.rig.rightLeg.rotation.x = -sw;
        h.rig.leftArm.rotation.x = -sw * 0.7; h.rig.rightArm.rotation.x = sw * 0.7;
        h.rig.bodyPivot.position.y = Math.abs(Math.sin(h.walkPhase)) * 0.06;
        h.rig.torsoPivot.rotation.x = 0.16;
      } else {
        h.rig.leftLeg.rotation.x *= 0.8; h.rig.rightLeg.rotation.x *= 0.8;
        h.rig.bodyPivot.position.y += (-0.22 - h.rig.bodyPivot.position.y) * Math.min(1, dt * 10);
        h.rig.torsoPivot.rotation.x += (0.28 - h.rig.torsoPivot.rotation.x) * Math.min(1, dt * 10);
      }
      h.rig.root.position.set(h.x, 0, h.z);
      h.rig.root.rotation.y = h.yaw;
    }

    if (freeing) {
      eng.floorState.isHacking = true;
      eng.floorState.hackProgress = bestProg;
      eng.floorState.interactLabel = '🆘 FREEING CAPTIVE';
    }
  }

  // Interactive Fuse Box Wire-Cut Mini-Game (opened ONLY on explicit tap/click, never passive standing!)
  openFuseBoxMiniGame(fuseBox) {
    if (this.activeMiniGame || !fuseBox || fuseBox.cooldown > 0 || fuseBox.disabledByMainframe) return;
    this.activeMiniGame = { fuseBox, type: 'fuseCut' };
    this.engine.setPlayState('MINIGAME');
    this.engine.pushHUD(true);
    this.engine.cb.onMiniGameOpen?.({ type: 'fuseCut', isFuseBox: true });
  }

  // Clean decoupled Terminal / Mainframe Mini-Game Lifecycle!
  openMiniGame(terminal) {
    if (this.activeMiniGame || terminal.hacked || terminal.stepBackCooldown > 0) return;
    if (terminal.requiresKeycard && !this.hasCourierKeycard) {
      terminal.stepBackCooldown = 1.2;
      soundEngine.play('keypadError', 0.65);
      this.engine.cb.onBanner?.('🔑 KEYCARD REQUIRED · KO THE GOLD COURIER!', 1900);
      return;
    }
    const mgType = terminal.miniGame === 'wire' || terminal.miniGame === 'keycard' ? 'matrix' : (terminal.miniGame || 'matrix');
    this.activeMiniGame = {
      terminal,
      type: mgType,
      passcode: terminal.passcode || this.discoveredCode || '4829'
    };
    this.engine.setPlayState('MINIGAME');
    this.engine.pushHUD(true);
    this.engine.cb.onMiniGameOpen?.({
      type: mgType,
      isMainframe: Boolean(terminal.requiresKeycard),
      isRelay: Boolean(terminal.isRelay),
      isOverwatch: Boolean(terminal.isOverwatchKillSwitch),
      passcode: terminal.passcode,
      discoveredCode: this.discoveredCode
    });
  }

  abortMiniGame() {
    const mg = this.activeMiniGame;
    this.activeMiniGame = null;
    if (mg && mg.terminal) {
      mg.terminal.progress = Math.max(0.35, (mg.terminal.progress || 0.8) * 0.5);
      mg.terminal.stepBackCooldown = 1.6;
    }
    this.engine.restorePlayingCleanly();
    this.engine.cb.onBanner?.('↩ STEPPED BACK · INPUT UNLOCKED', 1300);
  }

  completeMiniGame(success) {
    const mg = this.activeMiniGame;
    this.activeMiniGame = null;
    this.engine.restorePlayingCleanly();
    if (!mg) return;

    // Interactive Fuse Box completion!
    if (mg.fuseBox) {
      if (success) {
        this.engine.triggerFuseBlackout(mg.fuseBox);
      } else {
        soundEngine.play('keypadError', 1.0);
        this.engine.triggerRedAlert('Fuse Box Short-Circuit', mg.fuseBox.x, mg.fuseBox.z);
      }
      this.engine.pushHUD(true);
      return;
    }

    const t = mg.terminal;
    if (success) {
      t.hacked = true;
      t.progress = 1;
      const okMat = computerScreenMaterial(true);
      t.screens.forEach(s => s.material = okMat);
      if (t.label) t.label.visible = false;
      t.domTag = '✓ BYPASSED';
      t.domTone = 'done';
      soundEngine.play('hackComplete', 1.0);
      if (t.isRelay) {
        this.relaysDisabled += 1;
        const boss = this.engine.floor.enemies.find(e => e.archetype === 'bossWarden' && e.alive);
        if (this.relaysDisabled >= 2) {
          if (boss) {
            boss.archonShieldActive = false;
            boss.hasFrontShield = false;
            if (boss.rig.barrierHalfA) boss.rig.barrierHalfA.visible = false;
            if (boss.rig.barrierHalfB) boss.rig.barrierHalfB.visible = false;
            if (boss.rig.shieldMesh) boss.rig.shieldMesh.visible = false;
            boss.stunRemaining = Math.max(boss.stunRemaining, 1.8);
            boss.hitStaggerRem = 0.65;
            this.engine.spawnBurst(boss.x, 1.25, boss.z, 0x38f59e, 2.2, 0.48);
            this.engine.spawnRipple(boss.x, boss.z, 4.6, 0x38f59e, 0.85);
            this.engine.cb.onBanner?.(`💥 SHIELD SHATTERED · STRIKE ${this.engine.floorState.bossName.toUpperCase()}!`, 2200);
          }
        } else {
          if (boss) {
            if (boss.rig.barrierHalfA) boss.rig.barrierHalfA.visible = false;
            boss.stunRemaining = Math.max(boss.stunRemaining, 1.15);
            boss.hitStaggerRem = 0.50;
            this.engine.spawnBurst(boss.x, 1.25, boss.z, 0xffd647, 1.7, 0.42);
            this.engine.spawnRipple(boss.x, boss.z, 3.4, 0xffd647, 0.78);
            this.engine.cb.onBanner?.(`⚡ RELAY 1/2 DOWN · BOSS SHIELD CRACKED!`, 2000);
          } else {
            this.engine.cb.onBanner?.(`⚡ RELAY ${this.relaysDisabled}/2 DISABLED!`, 1900);
          }
        }
      } else if (t.isOverwatchKillSwitch) {
        this.overwatchDisabled = true;
        this.engine.run.hacks += 1;
        this.engine.floorState.hacks += 1;
        for (const e of this.engine.floor.enemies) {
          if (e.alive && e.isOverwatchSniper) {
            e.stunRemaining = 999;
            if (e.laserBeam) e.laserBeam.visible = false;
            this.engine.spawnBurst(e.x, 1.1, e.z, 0x38e8ff, 1.5, 0.42);
          }
        }
        this.engine.disableFloorLasersAndBreakers?.('Overwatch Jammed');
        this.engine.run.xp += 75;
        this.engine.spawnCashOrbs(t.x, t.z, 100, 3);
        this.engine.cb.onBanner?.('📡 OVERWATCH JAMMED · SNIPERS & LASERS OFF!', 2300);
      } else {
        this.engine.run.hacks += 1;
        this.engine.floorState.hacks += 1;
        this.engine.run.xp += 55;
        this.engine.spawnCashOrbs(t.x, t.z, 85, 3);
        if (t.requiresKeycard) {
          // Alarm Mainframe bypass permanently powers down lasers & deactivates redundant breaker boxes!
          this.engine.disableFloorLasersAndBreakers?.('Mainframe Bypassed');
          this.engine.cb.onBanner?.('📡 MAINFRAME BYPASSED · LASERS & BREAKERS OFF!', 2100);
        } else {
          this.engine.cb.onBanner?.(this.isObjectiveComplete() ? '✅ ALL OBJECTIVES DONE · BOARD LIFT!' : '✅ TERMINAL BYPASSED!', 2000);
        }
      }
    } else {
      t.progress = 0.25;
      t.stepBackCooldown = 1.6;
      soundEngine.play('keypadError', 1.0);
      this.engine.triggerRedAlert('Security Tamper Alarm', t.x, t.z);
    }
    this.engine.pushHUD(true);
  }
}
