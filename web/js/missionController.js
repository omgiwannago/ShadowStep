import { soundEngine } from './soundEngine.js';
import { computerScreenMaterial, makeFloatingLabel } from './textures.js';

// MissionController v9:
// - Clean decoupled Mini-Game / Keycard Step-Back flow (aborting refunds partial progress & unlocks input!)
// - Ghost Heist zero-kill enforcement
// - Live Hostage / Abducted Crew Escort Chain AI (with WalkableGrid slide resolution)
// - Environmental Password Hunt & Speed Extraction countdown

export class MissionController {
  constructor(engine) {
    this.engine = engine;
    this.reset();
  }

  reset() {
    this.activeMiniGame = null;
    this.discoveredCode = null;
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
    if (obj.type === 'boss') return relayOk && fs.bossDefeated;
    return hacksOk && artOk && rescueOk && vipOk && sniperOk;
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
    if (obj.type === 'sniperOverwatch') {
      if (!this.overwatchDisabled && this.snipersRemaining > 0) parts.push(`🎯 SNIPERS ${this.snipersRemaining}`);
      else parts.push('✓ OVERWATCH OFF');
    }
    if (obj.targetRelays > 0 && this.relaysDisabled < obj.targetRelays) {
      parts.push(`⚡ RELAYS ${this.relaysDisabled}/${obj.targetRelays}`);
    } else if (obj.type === 'boss') {
      parts.push(`👑 DEFEAT ${(fs.bossName || 'BOSS').toUpperCase()}`);
    }
    if (obj.targetHacks > 0 && fs.hacks < obj.targetHacks) {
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
      if (note.label) note.label.position.y = 1.95 + Math.sin(eng.floorTime * 3.2) * 0.09;
      if (!note.discovered && Math.hypot(eng.player.x - note.x, eng.player.z - note.z) <= 2.9) {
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
        eng.run.cash += 260;
        eng.run.xp += 70;
        soundEngine.play('hackComplete', 1.0);
        eng.spawnBurst(a.x, 1.3, a.z, floor.biome === 'alien' ? 0x4dff88 : 0xffd647, 2.0, 0.45);
        eng.cb.onBanner?.(floor.biome === 'alien' ? '⭐ STAR CORE ACQUIRED!' : '💎 ARTIFACT STOLEN!', 2100);
      }
    }

    this.updateHostageEscort(dt, isPlayerMoving);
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
      if (h.state === 'captive') {
        if (h.label) h.label.position.y = 2.10 + Math.sin(eng.floorTime * 3.4) * 0.09;
        h.rig.bodyPivot.position.y = -0.24;
        h.rig.torsoPivot.rotation.x = 0.22;

        if (Math.hypot(eng.player.x - h.x, eng.player.z - h.z) <= 1.95 && eng.lockerState.mode === 'none') {
          freeing = true;
          h.progress = Math.min(1, h.progress + dt / 1.2);
          bestProg = Math.max(bestProg, h.progress);
          if (h.progress >= 1) {
            h.state = 'following';
            if (h.label) {
              const followLbl = makeFloatingLabel('✓ ESCORTING', 'rgba(8,36,24,0.88)', '#4cf5a6', '#38f59e');
              followLbl.scale.set(1.5, 0.38, 1);
              followLbl.position.set(0, 2.05, 0);
              h.rig.root.remove(h.label);
              h.rig.root.add(followLbl);
              h.label = followLbl;
            }
            soundEngine.play('hostageFree', 1.0);
            eng.spawnBurst(h.x, 1.0, h.z, 0x4cf5a6, 1.6, 0.4);
            eng.run.cash += 180;
            eng.run.xp += 55;
            eng.cb.onBanner?.(eng.floor.biome === 'alien' ? '🛸 CREW FREED!' : '🆘 CAPTIVE FREED!', 1900);
          }
        } else if (h.progress > 0) {
          h.progress = Math.max(0, h.progress - dt * 0.35);
        }
        continue;
      }

      chainSlot += 1;
      const trailIdx = Math.min(this.escortHistory.length - 1, chainSlot * 5);
      const targetPt = this.escortHistory[trailIdx] || { x: eng.player.x, z: eng.player.z };
      const dx = targetPt.x - h.x, dz = targetPt.z - h.z;
      const dist = Math.hypot(dx, dz);
      const ninjaFrozen = !isPlayerMoving || eng.lockerState.mode === 'inside';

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

  // HARD FIX #2: Clean decoupled Keycard / Mini-Game Modal Lifecycle!
  openMiniGame(terminal) {
    if (this.activeMiniGame || terminal.hacked || terminal.stepBackCooldown > 0) return;
    this.activeMiniGame = {
      terminal,
      type: terminal.miniGame,
      passcode: terminal.passcode || this.discoveredCode || '4829'
    };
    this.engine.setPlayState('MINIGAME');
    this.engine.cb.onMiniGameOpen?.({
      type: terminal.miniGame,
      passcode: terminal.passcode,
      discoveredCode: this.discoveredCode
    });
  }

  // Step-back / Escape / Cancel: ALWAYS restores state='PLAYING', inputLocked=false, refunds partial progress, and adds brief re-open grace cooldown!
  abortMiniGame() {
    const mg = this.activeMiniGame;
    this.activeMiniGame = null;
    if (mg && mg.terminal) {
      // Refund partial progress so player doesn't lose everything when stepping back!
      mg.terminal.progress = Math.max(0.35, (mg.terminal.progress || 0.8) * 0.5);
      mg.terminal.stepBackCooldown = 1.6;
    }
    this.engine.restorePlayingCleanly();
    this.engine.cb.onBanner?.('↩ STEPPED BACK · PARTIAL PROGRESS SAVED', 1400);
  }

  completeMiniGame(success) {
    const mg = this.activeMiniGame;
    this.activeMiniGame = null;
    this.engine.restorePlayingCleanly();
    if (!mg) return;

    const t = mg.terminal;
    if (success) {
      t.hacked = true;
      t.progress = 1;
      const okMat = computerScreenMaterial(true);
      t.screens.forEach(s => s.material = okMat);
      if (t.label) {
        const done = makeFloatingLabel('✓ COMPLETE', 'rgba(8,36,24,0.92)', '#4cf5a6', '#38f58f');
        done.position.copy(t.label.position);
        t.label.parent.add(done);
        t.label.parent.remove(t.label);
        t.label = done;
      }
      soundEngine.play('hackComplete', 1.0);
      if (t.isRelay) {
        this.relaysDisabled += 1;
        if (this.relaysDisabled >= 2) {
          const boss = this.engine.floor.enemies.find(e => e.archetype === 'bossWarden');
          if (boss) {
            boss.archonShieldActive = false;
            if (boss.rig.shieldMesh) boss.rig.shieldMesh.visible = false;
            this.engine.cb.onBanner?.(`⚡ ${this.engine.floorState.bossName.toUpperCase()} SHIELD DOWN!`, 2200);
          }
        } else {
          this.engine.cb.onBanner?.(`⚡ DECK RELAY ${this.relaysDisabled}/2 DISABLED!`, 1900);
        }
      } else if (t.isOverwatchKillSwitch) {
        this.overwatchDisabled = true;
        this.engine.run.hacks += 1;
        this.engine.floorState.hacks += 1;
        for (const e of this.engine.floor.enemies) {
          if (e.alive && e.isOverwatchSniper) {
            e.stunRemaining = 999;
            if (e.laserBeam) e.laserBeam.visible = false;
            this.engine.spawnBurst(e.x, 1.1, e.z, 0x38e8ff, 1.6, 0.45);
          }
        }
        this.engine.run.xp += 85;
        this.engine.spawnCashOrbs(t.x, t.z, 240, 5);
        this.engine.cb.onBanner?.('🎯 OVERWATCH OPTICS SHUT DOWN!', 2300);
      } else {
        this.engine.run.hacks += 1;
        this.engine.floorState.hacks += 1;
        this.engine.run.xp += 65;
        this.engine.spawnCashOrbs(t.x, t.z, 220, 5);
        this.engine.cb.onBanner?.(this.isObjectiveComplete() ? '✅ ALL OBJECTIVES DONE · BOARD LIFT!' : '✅ TERMINAL HACKED!', 2000);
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
