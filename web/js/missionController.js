import { soundEngine } from './soundEngine.js';
import { computerScreenMaterial, makeFloatingLabel } from './textures.js';

// MissionController:
// - Enforces Ghost Heist zero-kill rules & artifact/Star Core steal
// - Runs live Hostage / Abducted Crew Escort Chain AI (crouch when ninja freezes, run when ninja runs,
//   individual guard detection checks & detention rush when spotted!)
// - Triggers interactive Sabotage Mini-Games (Wire-Cutting, Environmental 4-Digit Keypad, Alien Conduit)
// - Manages Speed Extraction countdown timer & VIP Assassination tracking

export class MissionController {
  constructor(engine) {
    this.engine = engine;
    this.reset();
  }

  reset() {
    this.activeMiniGame = null; // { terminal, type, passcode }
    this.discoveredCode = null;
    this.speedTimerRem = 0;
    this.speedTimerMax = 0;
    this.artifactsStolen = 0;
    this.vipsEliminated = 0;
    this.relaysDisabled = 0;
    this.escortHistory = []; // breadcrumb trail for smooth hostage chain following
  }

  configureForFloor(floor) {
    this.reset();
    if (floor.objective.type === 'speedExtraction') {
      this.speedTimerMax = floor.objective.timeLimit || 50;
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

  isObjectiveComplete() {
    const floor = this.engine.floor;
    if (!floor) return false;
    const obj = floor.objective;
    const fs = this.engine.floorState;
    if (obj.type === 'ghostHeist' || obj.type === 'speedExtraction') {
      return this.artifactsStolen >= (obj.targetArtifacts || 1);
    }
    if (obj.type === 'hostageRescue') {
      return this.freedHostageCount >= (obj.targetRescues || 1);
    }
    if (obj.type === 'sabotage') {
      return fs.hacks >= (obj.targetHacks || 1);
    }
    if (obj.type === 'assassination') {
      return this.vipsEliminated >= (obj.targetVIPs || 1);
    }
    if (obj.type === 'boss') {
      return fs.bossDefeated;
    }
    return fs.kos >= (obj.targetKOs || 1);
  }

  objectiveText() {
    const floor = this.engine.floor;
    if (!floor) return '';
    const obj = floor.objective;
    const fs = this.engine.floorState;

    if (this.isObjectiveComplete()) {
      if (obj.type === 'hostageRescue') return 'ESCORT TO EXIT LIFT';
      return 'BOARD EXIT LIFT';
    }
    if (obj.type === 'ghostHeist') {
      const lbl = floor.biome === 'alien' ? 'STAR CORE' : 'ARTIFACT';
      return `GHOST: STEAL ${lbl}`;
    }
    if (obj.type === 'speedExtraction') {
      return `GRAB CORE · ${Math.ceil(this.speedTimerRem)}s`;
    }
    if (obj.type === 'hostageRescue') {
      const lbl = floor.biome === 'alien' ? 'CREW' : 'ESCORT';
      return `${lbl}: ${this.freedHostageCount}/${obj.targetRescues}`;
    }
    if (obj.type === 'sabotage') {
      if (obj.miniGame === 'keypad') {
        return this.discoveredCode ? `KEYPAD PIN: ${this.discoveredCode}` : 'FIND 4-DIGIT PIN';
      }
      if (obj.miniGame === 'conduit') return 'ALIGN ALIEN CONDUIT';
      return 'SABOTAGE JUNCTION';
    }
    if (obj.type === 'assassination') {
      return `ELIMINATE VIP ${this.vipsEliminated}/${obj.targetVIPs}`;
    }
    if (obj.type === 'boss') {
      if (obj.targetRelays > 0 && this.relaysDisabled < obj.targetRelays) {
        return `RELAYS ${this.relaysDisabled}/${obj.targetRelays} · BOSS`;
      }
      return `DEFEAT ${(fs.bossName || 'BOSS').toUpperCase()}`;
    }
    return `KO ${fs.kos}/${obj.targetKOs || 4}`;
  }

  update(dt, isPlayerMoving) {
    const eng = this.engine;
    const floor = eng.floor;
    if (!floor) return;

    // 1. Speed Extraction Countdown Timer
    if (floor.objective.type === 'speedExtraction' && this.speedTimerRem > 0) {
      this.speedTimerRem = Math.max(0, this.speedTimerRem - dt);
      if (this.speedTimerRem <= 0.01 && !eng.transitioning) {
        eng.applyPlayerDamage(999, 'Lockdown Timer Expired');
        return;
      }
    }

    // 2. Environmental Password Hunt — reveal 4-digit PIN when approaching note!
    for (const note of floor.passcodeNotes) {
      if (note.label) note.label.position.y = 2.20 + Math.sin(eng.floorTime * 3.2) * 0.10;
      if (!note.discovered && Math.hypot(eng.player.x - note.x, eng.player.z - note.z) <= 2.9) {
        note.discovered = true;
        this.discoveredCode = note.code4;
        soundEngine.play('hackComplete', 0.85);
        eng.cb.onBanner?.(`🔑 PASSCODE FOUND: ${note.code4}! ENTER AT KEYPAD!`, 2800);
      }
    }

    // 3. Ghost Heist / Speed Extraction Artifacts (or Star Core)
    for (const a of floor.artifacts) {
      if (a.stolen) continue;
      a.gem.rotation.y += dt * 2.2;
      a.gem.position.y = 1.42 + Math.sin(eng.floorTime * 3.5) * 0.12;
      a.label.position.y = 2.55 + Math.sin(eng.floorTime * 3.0) * 0.10;
      if (Math.hypot(eng.player.x - a.x, eng.player.z - a.z) <= 1.85) {
        a.stolen = true;
        a.gem.visible = false;
        a.caseGlass.visible = false;
        a.ring.visible = false;
        a.halo.visible = false;
        a.label.visible = false;
        this.artifactsStolen += 1;
        eng.run.cash += 260;
        eng.run.xp += 70;
        soundEngine.play('hackComplete', 1.0);
        eng.spawnBurst(a.x, 1.3, a.z, floor.biome === 'alien' ? 0x4dff88 : 0xffd647, 2.0, 0.45);
        eng.cb.onBanner?.(floor.biome === 'alien' ? '⭐ STAR CORE ACQUIRED! REACH EXIT LIFT!' : '💎 ARTIFACT STOLEN! EXTRACT NOW!', 2200);
      }
    }

    // 4. Live Hostage / Abducted Crew Escort Chain AI!
    this.updateHostageEscort(dt, isPlayerMoving);
  }

  updateHostageEscort(dt, isPlayerMoving) {
    const eng = this.engine;
    const hostages = eng.floor?.hostages || [];
    if (!hostages.length) return;

    // Record player breadcrumb positions for smooth chained escort line!
    const last = this.escortHistory[0];
    if (!last || Math.hypot(eng.player.x - last.x, eng.player.z - last.z) >= 0.28) {
      this.escortHistory.unshift({ x: eng.player.x, z: eng.player.z });
      if (this.escortHistory.length > 60) this.escortHistory.pop();
    }

    let freeing = false, bestProg = 0;
    let chainSlot = 0;

    for (const h of hostages) {
      if (h.state === 'extracted') continue;

      if (h.state === 'captive') {
        if (h.label) h.label.position.y = 2.10 + Math.sin(eng.floorTime * 3.4) * 0.10;
        // Captives kneel/crouch waiting to be freed
        h.rig.bodyPivot.position.y = -0.24;
        h.rig.torsoPivot.rotation.x = 0.22;

        if (Math.hypot(eng.player.x - h.x, eng.player.z - h.z) <= 1.95 && eng.lockerState.mode === 'none') {
          freeing = true;
          h.progress = Math.min(1, h.progress + dt / 1.25);
          bestProg = Math.max(bestProg, h.progress);
          if (h.ring) h.ring.scale.set(1 - h.progress * 0.25, 1 - h.progress * 0.25, 1);
          if (h.progress >= 1) {
            h.state = 'following';
            if (h.ring) h.ring.visible = false;
            if (h.label) {
              const followLbl = makeFloatingLabel('✓ ESCORTING', 'rgba(8,36,24,0.88)', '#4cf5a6', '#38f59e');
              followLbl.scale.set(1.55, 0.40, 1);
              followLbl.position.set(0, 2.05, 0);
              h.rig.root.remove(h.label);
              h.rig.root.add(followLbl);
              h.label = followLbl;
            }
            soundEngine.play('hostageFree', 1.0);
            eng.spawnBurst(h.x, 1.0, h.z, 0x4cf5a6, 1.6, 0.4);
            eng.run.cash += 180;
            eng.run.xp += 55;
            eng.cb.onBanner?.(eng.floor.biome === 'alien' ? '🛸 CREW FREED! ESCORTING IN FORMATION!' : '🆘 HOSTAGE FREED! LEAD THEM TO EXIT LIFT!', 2000);
          }
        } else if (h.progress > 0) {
          h.progress = Math.max(0, h.progress - dt * 0.4);
        }
        continue;
      }

      // STATE === 'following': Physically trail the ninja in a chained line!
      chainSlot += 1;
      const trailIdx = Math.min(this.escortHistory.length - 1, chainSlot * 5);
      const targetPt = this.escortHistory[trailIdx] || { x: eng.player.x, z: eng.player.z };
      const dx = targetPt.x - h.x;
      const dz = targetPt.z - h.z;
      const dist = Math.hypot(dx, dz);

      const ninjaFrozen = !isPlayerMoving || eng.lockerState.mode === 'inside';
      if (dist > 0.42 && !ninjaFrozen) {
        const moveSpd = Math.min(6.4, Math.max(3.6, dist * 3.8));
        const next = eng.resolveWallsSubstepped(h.x, h.z, (dx / dist) * moveSpd * dt, (dz / dist) * moveSpd * dt, 0.42);
        h.x = next.x;
        h.z = next.z;
        h.yaw = eng.lerpAngle(h.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 11));
        h.walkPhase += dt * 12;
        const sw = Math.sin(h.walkPhase) * 0.55;
        h.rig.leftLeg.rotation.x = sw;
        h.rig.rightLeg.rotation.x = -sw;
        h.rig.leftArm.rotation.x = -sw * 0.7;
        h.rig.rightArm.rotation.x = sw * 0.7;
        h.rig.bodyPivot.position.y = Math.abs(Math.sin(h.walkPhase)) * 0.06;
        h.rig.torsoPivot.rotation.x = 0.16;
      } else {
        // Crouch immediately when the ninja freezes!
        h.rig.leftLeg.rotation.x *= 0.8;
        h.rig.rightLeg.rotation.x *= 0.8;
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

  // Trigger interactive Sabotage Mini-Game modal (Wire-Cut / Keypad / Alien Conduit)
  openMiniGame(terminal) {
    if (this.activeMiniGame || terminal.hacked) return;
    this.activeMiniGame = {
      terminal,
      type: terminal.miniGame,
      passcode: terminal.passcode || this.discoveredCode || '4829'
    };
    this.engine.phase = 'miniGame';
    this.engine.setJoystick(0, 0, false);
    this.engine.cb.onMiniGameOpen?.({
      type: terminal.miniGame,
      passcode: terminal.passcode,
      discoveredCode: this.discoveredCode
    });
  }

  completeMiniGame(success) {
    const mg = this.activeMiniGame;
    this.activeMiniGame = null;
    this.engine.phase = 'playing';
    if (!mg) return;

    const t = mg.terminal;
    if (success) {
      t.hacked = true;
      const okMat = computerScreenMaterial(true);
      t.screens.forEach(s => s.material = okMat);
      t.ring.material.color.setHex(0x38f58f);
      if (t.label) {
        const done = makeFloatingLabel('✓ SABOTAGED', 'rgba(8,36,24,0.92)', '#4cf5a6', '#38f58f');
        done.position.copy(t.label.position);
        t.label.parent.add(done);
        t.label.parent.remove(t.label);
        t.label = done;
      }
      soundEngine.play('hackComplete', 1.0);
      this.engine.run.hacks += 1;
      this.engine.floorState.hacks += 1;
      this.engine.run.xp += 65;
      this.engine.spawnCashOrbs(t.x, t.z, 220, 5);
      this.engine.cb.onBanner?.('✅ SABOTAGE COMPLETE! BOARD EXIT LIFT!', 2100);
    } else {
      // Failed mini-game triggers local alarm!
      t.progress = 0;
      soundEngine.play('keypadError', 1.0);
      this.engine.triggerRedAlert('Security Tamper Alarm', t.x, t.z);
    }
    this.engine.pushHUD(true);
  }
}
