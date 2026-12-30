import * as THREE from '../vendor/three.module.min.js';
import { ENEMY_STATS, PERKS } from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { makeNinjaRig, setAlertBadgeState } from './clayCharacters.js';
import { CameraController } from './cameraController.js';
import { generateFloor, CONE_SEGMENTS } from './levelGenerator.js';
import { MissionController } from './missionController.js';
import { EffectComposer, makeAnimatedRippleMesh } from './postFX.js';
import { makeBeveledBoxGeo, makeEmissiveHaloSprite, makeCrystalShardGeo } from './sculptedMeshes.js';
import {
  glowingMaterial,
  iceCrystalMaterial,
  liftHeaderMaterial,
  cashBillStackMaterial,
  clayMaterial,
  fuseWarningSignMaterial
} from './textures.js';

const PLAYER_RADIUS = 0.50;

export class GameEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth <= 900;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e192b);
    this.scene.fog = new THREE.Fog(0x0e192b, 26, 62);

    this.cameraCtrl = new CameraController(window.innerWidth / Math.max(1, window.innerHeight));
    this.cameraCtrl.onOffsetChange = (isOffset) => this.cb.onRecenterVisible?.(isOffset);
    this.composer = new EffectComposer(this.renderer, this.scene, this.cameraCtrl.camera);
    // On mobile, render directly to the hardware-MSAA Retina canvas for razor-sharp labels & 60 FPS!
    this.composer.enabled = !this.isMobile;
    this.missionCtrl = new MissionController(this);

    // Architectural Lighting (crisp directional key + hemisphere fill + localized pools)
    this.ambientLight = new THREE.AmbientLight(0x5c7ca8, 1.05);
    this.scene.add(this.ambientLight);
    this.hemiLight = new THREE.HemisphereLight(0x88b4ed, 0x131d30, 0.95);
    this.scene.add(this.hemiLight);
    this.baseLight = { amb: 1.05, hemi: 0.95, sun: 1.95 };

    this.sunLight = new THREE.DirectionalLight(0xcfe4ff, 1.95);
    this.sunLight.position.set(12, 24, 14);
    this.sunLight.castShadow = true;
    const sRes = this.isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(sRes, sRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const sc = 22;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.055;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.PointLight(0xff5a26, 2.8, 12.5, 1.5);
    this.fillLight.position.set(0, 3.6, 0);
    this.scene.add(this.fillLight);

    this.alarmLight = new THREE.PointLight(0xff1e33, 0, 52, 1.2);
    this.alarmLight.position.set(0, 14, 0);
    this.scene.add(this.alarmLight);

    this.floorContainer = new THREE.Group();
    this.vfxContainer = new THREE.Group();
    this.scene.add(this.floorContainer, this.vfxContainer);

    // Clean decoupled state machine & explicit inputLocked flag!
    this.state = 'IDLE'; // 'IDLE' | 'BRIEFING' | 'PLAYING' | 'PAUSED' | 'MINIGAME' | 'SHOP' | 'PERK' | 'DOWNED' | 'FINISHED'
    this.inputLocked = false;
    this.run = null;
    this.loadout = null;
    this.contract = null;
    this.floor = null;
    this.ninja = null;
    this.player = { x: 0, z: 0, yaw: 0, walkPhase: 0, crouch: false, lowGrav: false, swingAnim: 0 };
    this.input = { dx: 0, dy: 0, held: false, crouchKey: false, wasHeld: false };

    // Elemental Skill State
    this.skillAim = { active: false, cancelled: false, dirX: 0, dirZ: -1, yaw: 0, liftedEnemy: null, visualGroup: null };
    this.skillCDRem = 0;
    this.skillCDTotal = 5.2;

    this.vfx = [];
    this.ripples = [];
    this.projectiles = []; // 3D Fireballs, Frost Shards, Thrown Kunai!
    this.decals = [];      // Scorch decals & ash piles!
    this.shards = [];
    this.cashOrbs = [];
    this.bullets = [];
    this.bossHazards = []; // Armed boss bombs, toxic gas clouds & molten pools!
    this.pendingFollowups = []; // Delayed followups (Dual Daggers / Magnetic slam)
    this.footprints = [];
    this.footprintTimer = 0;
    this.lastTime = 0;
    this.floorTime = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  get phase() { return this.state; }

  setPlayState(nextState) {
    this.state = nextState;
    this.inputLocked = nextState !== 'PLAYING';
    if (this.inputLocked) {
      this.input.dx = 0;
      this.input.dy = 0;
      this.input.held = false;
      this.cameraCtrl.isPanning = false;
      if (nextState !== 'PLAYING' && this.skillAim.active) this.cancelSkillAim();
    }
  }

  restorePlayingCleanly() {
    this.state = 'PLAYING';
    this.inputLocked = false;
    this.input.dx = 0;
    this.input.dy = 0;
    this.input.held = false;
    this.cameraCtrl.isPanning = false;
    this.pushHUD(true);
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return false;
    this.setPlayState('PAUSED');
    return true;
  }

  resumeGame() {
    if (this.state === 'PAUSED' || this.state === 'SHOP') {
      this.restorePlayingCleanly();
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cameraCtrl.resize(w, h);
    this.composer.setSize(w, h);
  }

  setJoystick(dx, dy, held) {
    if (this.inputLocked) {
      this.input.dx = 0; this.input.dy = 0; this.input.held = false;
      return;
    }
    this.input.dx = dx;
    this.input.dy = dy;
    this.input.held = held;
  }

  setCrouch(crouching) {
    this.input.crouchKey = Boolean(crouching);
  }

  hasPerk(id) {
    return Boolean(this.run?.perks?.includes(id));
  }

  // MARK: - Contract Lifecycle

  startNewContract(loadout, contract) {
    this.loadout = loadout;
    this.contract = contract;
    this.run = {
      seed: Math.floor(Math.random() * 100000),
      contractNumber: contract.number,
      floorIndex: 1,
      totalFloors: 5,
      floorsCleared: 0,
      cash: 0,
      xp: 0,
      kos: 0,
      hacks: 0,
      ghostFloors: 0,
      combo: 1.0,
      comboTimer: 0,
      comboMax: 4.5,
      maxCombo: 1.0,
      hp: 100,
      maxHp: 100,
      armor: 0,
      maxArmor: 50,
      replayCount: 0,
      perks: []
    };
    this.loadFloor(1, false);
  }

  finishBriefing() {
    if (this.state === 'BRIEFING') {
      this.cameraCtrl.skipBriefingSweep();
      this.restorePlayingCleanly();
    }
  }

  selectPerkAndAdvance(perkId) {
    if (!this.run) return;
    if (perkId && !this.run.perks.includes(perkId)) this.run.perks.push(perkId);
    if (perkId === 'comboMaster') this.run.comboMax = 7.5;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + 25);
    this.run.floorIndex += 1;
    this.loadFloor(this.run.floorIndex, false);
  }

  getReplayCost() {
    const fi = this.run?.floorIndex || 1;
    return 100 + (fi - 1) * 35 + (this.run?.replayCount || 0) * 40;
  }

  applyBandage() {
    if (!this.run) return;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + 55);
    this.lowHpPromptShown = (this.run.hp <= this.run.maxHp * 0.40);
    soundEngine.play('bandageHeal', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x4cf5a6, 1.4, 0.42);
    this.cb.onBanner?.('🩹 BANDAGE (+55 HP)');
    this.pushHUD(true);
  }

  applyProtectiveGear() {
    if (!this.run) return;
    this.run.armor = this.run.maxArmor;
    soundEngine.play('gearEquip', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x38e8ff, 1.4, 0.42);
    this.cb.onBanner?.('🛡️ PROTECTIVE GEAR (+50 ARMOR)');
    this.pushHUD(true);
  }

  replayCurrentFloor(cashDeductedFromRun = 0) {
    if (!this.run) return;
    const snap = this.floorStartSnapshot;
    if (snap) {
      this.run.cash = Math.max(0, snap.cash - cashDeductedFromRun);
      this.run.xp = snap.xp;
      this.run.kos = snap.kos;
      this.run.hacks = snap.hacks;
      this.run.ghostFloors = snap.ghostFloors;
      this.run.maxCombo = snap.maxCombo;
    }
    this.run.hp = this.run.maxHp;
    this.run.armor = 0;
    this.run.combo = 1.0;
    this.run.comboTimer = 0;
    this.run.replayCount += 1;
    this.loadFloor(this.run.floorIndex, true);
    this.cb.onBanner?.(`🔄 FLOOR ${this.run.floorIndex} REPLAY`);
  }

  forfeitContract(source) {
    if (!this.run) return;
    this.setPlayState('FINISHED');
    this.run.cash = 0; this.run.xp = 0; this.run.floorsCleared = 0;
    this.cb.onRunFinished?.(false, `Eliminated by ${source} — forfeited ($0)`, this.run, true);
  }

  loadFloor(index, isReplay = false) {
    this.floorContainer.clear();
    this.vfxContainer.clear();
    this.vfx = [];
    this.ripples = [];
    this.projectiles = [];
    this.decals = [];
    this.shards = [];
    this.cashOrbs = [];
    this.bullets = [];
    this.bossHazards = [];
    this.pendingFollowups = [];
    this.footprints = [];
    this.cancelSkillAim();

    if (!isReplay && this.run) {
      this.floorStartSnapshot = {
        cash: this.run.cash, xp: this.run.xp, kos: this.run.kos,
        hacks: this.run.hacks, ghostFloors: this.run.ghostFloors, maxCombo: this.run.maxCombo
      };
    }

    this.floor = generateFloor(index, this.run.seed + index * 37, this.contract);
    this.floorContainer.add(this.floor.root);
    this.missionCtrl.configureForFloor(this.floor);

    this.ninja = makeNinjaRig(this.loadout);
    const cleanSpawn = this.floor.walkableGrid.nearestWalkable(this.floor.spawn.x, this.floor.spawn.z, PLAYER_RADIUS);
    this.player = { x: cleanSpawn.x, z: cleanSpawn.z, yaw: 0, walkPhase: 0, crouch: true, lowGrav: false, swingAnim: 0 };
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.floorContainer.add(this.ninja.root);

    const c = this.floor.contract;
    const baseAmb = c.biome === 'academy' ? 1.25 : (c.biome === 'jungle' ? 1.15 : 1.05);
    const baseHemi = 0.95;
    const baseSun = c.biome === 'alien' ? 1.75 : 1.95;
    this.baseLight = { amb: baseAmb, hemi: baseHemi, sun: baseSun };

    this.scene.background.setHex(c.bgHex);
    this.scene.fog.color.setHex(c.bgHex);
    this.ambientLight.color.setHex(c.ambientHex);
    this.ambientLight.intensity = baseAmb;
    this.hemiLight.color.setHex(c.sunHex);
    this.hemiLight.groundColor.setHex(c.floorTints[1] || 0x263448);
    this.hemiLight.intensity = baseHemi;
    this.sunLight.color.setHex(c.sunHex);
    this.sunLight.intensity = baseSun;
    this.fillLight.color.setHex(this.loadout.element.hex);
    this.alarmLight.intensity = 0;

    this.cameraCtrl.configureForFloor(this.player, this.floor.width * 0.5, this.floor.depth * 0.5, !isReplay);

    this.floorTime = 0;
    this.weaponCD = 0;
    this.lungeState = { active: false, timer: 0, dur: 0.14, vx: 0, vz: 0 };
    this.skillCDTotal = this.loadout.element.cooldown * (this.hasPerk('quickCooldown') ? 0.72 : 1.0);
    this.skillCDRem = 0;
    this.ventCD = 0;
    this.lockerExitCD = 0;
    this.smokeCD = 0;
    this.smokePos = null;
    this.smokeRem = 0;
    this.blackoutRem = 0;
    this.redAlertRem = 0;
    this.bodyAlertRem = 0;
    this.bodyAlertMax = 12.0;
    this.bodyAlertLabel = 'BODY ALERT';
    this.alarmPulseTimer = 0;
    this.laserHitCD = 0;
    this.damageFlashRem = 0;
    this.lowHpPromptShown = (this.run.hp <= this.run.maxHp * 0.40);
    this.footstepTimer = 0;
    this.exitUnlocked = false;
    this.transitioning = false;
    this.reinforcementsSpawned = false;
    this.input.wasHeld = false;

    this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 };
    this.ventAnim = { mode: 'none', fromVent: null, toVent: null, timer: 0 };

    this.floorState = {
      kos: 0,
      hacks: 0,
      bossDefeated: false,
      alerts: 0,
      suspicion: 0,
      isHiding: true,
      inHideLocker: false,
      inBush: false,
      isHacking: false,
      hackProgress: 0,
      interactLabel: '💻 INTERACTING',
      bossHp: 0,
      bossMaxHp: 0,
      bossName: c.bossName
    };

    const boss = this.floor.enemies.find(e => e.archetype === 'bossWarden');
    if (boss) {
      this.floorState.bossHp = boss.health;
      this.floorState.bossMaxHp = boss.maxHealth;
      this.floorState.bossName = c.bossName;
    }

    for (const e of this.floor.enemies) this.updateClippedVisionVisual(e, e.visionRange);

    if (isReplay) {
      this.restorePlayingCleanly();
    } else {
      this.setPlayState('BRIEFING');
    }

    this.cb.onMissionBrief?.({
      floorIndex: index,
      totalFloors: this.run.totalFloors,
      contractName: c.name,
      biome: c.biome,
      zoneName: this.floor.zone.name,
      title: `FLOOR ${index}/5 · ${this.floor.zone.name}`,
      shortObjective: this.floor.shortObjective,
      brief: this.floor.missionBrief,
      checklist: this.floor.checklist,
      objective: this.floor.objective,
      isReplay
    });
    this.pushHUD(true);
  }

  get isStealthed() {
    if (this.floorState.inBush && this.player.crouch) return true;
    if (this.smokePos && this.smokeRem > 0.01 && Math.hypot(this.player.x - this.smokePos.x, this.player.z - this.smokePos.z) <= 1.95) return true;
    return false;
  }

  // =========================================================================
  // DISTINCT 4-WEAPON COMBAT (Zero Generic Auto-Pull-and-KO Homogenization!)
  // =========================================================================

  triggerWeaponAttack(manualDir = null) {
    if (this.state !== 'PLAYING' || !this.floor || this.weaponCD > 0.01 || this.lockerState.mode !== 'none') return false;
    if (this.missionCtrl.isGhostHeist) {
      soundEngine.play('shieldBlock', 0.45);
      this.cb.onBanner?.('👻 GHOST HEIST · NO KILLS ALLOWED', 1400);
      return false;
    }

    const w = this.loadout.weapon;
    const reachMul = this.hasPerk('extendedReach') ? 1.20 : 1.0;
    const range = w.attackRange * reachMul;
    this.weaponCD = w.cooldown;
    this.player.swingAnim = 0.24;

    // Aim toward nearest valid enemy in weapon arc if no manual direction provided
    let dirX = -Math.sin(this.player.yaw);
    let dirZ = -Math.cos(this.player.yaw);
    if (manualDir) {
      dirX = manualDir.x; dirZ = manualDir.z;
    } else {
      const target = this.findNearestEnemyInRange(range);
      if (target) {
        const dx = target.x - this.player.x, dz = target.z - this.player.z;
        const d = Math.hypot(dx, dz) || 1;
        dirX = dx / d; dirZ = dz / d;
        this.player.yaw = Math.atan2(-dirX, -dirZ);
        this.ninja.root.rotation.y = this.player.yaw;
      }
    }

    // 1. KUNAI / KUSARIGAMA: Long-range thrown chain-kunai with knockback (NO auto-pulling player!)
    if (w.rangedSnap) {
      soundEngine.play('strike', 0.9);
      this.spawnProjectile({
        kind: 'kunai',
        x: this.player.x + dirX * 0.55,
        y: 0.92,
        z: this.player.z + dirZ * 0.55,
        vx: dirX * 16.5,
        vz: dirZ * 16.5,
        maxDist: range,
        traveled: 0,
        knockback: w.knockback,
        color: this.loadout.element.glowHex
      });
      return true;
    }

    // 2. BO-STAFF: Wide 180° sweeping vault that SHATTERS shields & knocks down enemies!
    if (w.breaksShield) {
      soundEngine.play('magSlam', 0.85);
      this.cameraCtrl.triggerShake(0.20);
      this.lungeState = { active: true, timer: 0, dur: 0.14, vx: dirX * (w.lungeDist / 0.14), vz: dirZ * (w.lungeDist / 0.14) };
      this.spawnSlashArc(this.player.x + dirX * 0.5, this.player.z + dirZ * 0.5, this.player.yaw, 0xffd647, 2.15);
      this.spawnRipple(this.player.x, this.player.z, range * 0.95, 0xffd647, 0.55);
      this.applyMeleeArc(dirX, dirZ, range, w.cleaveHalfAngle, { breaksShield: true, knockback: w.knockback, stun: w.knockdownStun, style: 'staff' });
      return true;
    }

    // 3. DUAL DAGGERS: Rapid double-tap twin strikes + fast backstab window!
    if (w.hits === 2) {
      soundEngine.play('strike', 0.95);
      this.lungeState = { active: true, timer: 0, dur: 0.10, vx: dirX * (w.lungeDist / 0.10), vz: dirZ * (w.lungeDist / 0.10) };
      this.spawnSlashArc(this.player.x + dirX * 0.65, this.player.z + dirZ * 0.65, this.player.yaw - 0.28, this.loadout.element.glowHex, 1.35);
      this.applyMeleeArc(dirX, dirZ, range, w.cleaveHalfAngle, { knockback: w.knockback, style: 'daggers' });
      // Schedule crisp second tap 0.11s later!
      this.pendingFollowups.push({
        delay: 0.11,
        fn: () => {
          soundEngine.play('strike', 0.82);
          this.spawnSlashArc(this.player.x + dirX * 0.72, this.player.z + dirZ * 0.72, this.player.yaw + 0.30, this.loadout.element.hex, 1.45);
          this.applyMeleeArc(dirX, dirZ, range + 0.25, w.cleaveHalfAngle, { knockback: w.knockback, style: 'daggers' });
        }
      });
      return true;
    }

    // 4. KATANA: Balanced 140° sweeping cleave arc + medium forward lunge!
    soundEngine.play('strike', 1.0);
    this.cameraCtrl.triggerShake(0.14);
    this.lungeState = { active: true, timer: 0, dur: 0.13, vx: dirX * (w.lungeDist / 0.13), vz: dirZ * (w.lungeDist / 0.13) };
    this.spawnSlashArc(this.player.x + dirX * 0.75, this.player.z + dirZ * 0.75, this.player.yaw, this.loadout.element.glowHex, 1.75);
    this.applyMeleeArc(dirX, dirZ, range, w.cleaveHalfAngle, { knockback: w.knockback, style: 'katana' });
    return true;
  }

  findNearestEnemyInRange(range) {
    let best = null, bestD = range;
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d <= bestD && this.hasLOS(this.player.x, this.player.z, e.x, e.z)) {
        bestD = d; best = e;
      }
    }
    return best;
  }

  applyMeleeArc(dirX, dirZ, range, halfAngle, opts = {}) {
    const cosLimit = Math.cos(halfAngle);
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.player.x, dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > range + 0.28 || d < 0.01) continue;
      const dot = (dx / d) * dirX + (dz / d) * dirZ;
      if (dot < cosLimit && d > 0.95) continue;
      if (!this.hasLOS(this.player.x, this.player.z, e.x, e.z)) continue;

      // Shield Check: Bo-Staff breaks frontal shields! Others must flank or stun first!
      if (this.isBlockedByFrontShield(e)) {
        if (opts.breaksShield) {
          e.hasFrontShield = false;
          if (e.rig.shieldMesh && !e.rig.isArchonDome) e.rig.shieldMesh.visible = false;
          e.stunRemaining = Math.max(e.stunRemaining, opts.stun || 2.8);
          setAlertBadgeState(e.rig.alertBadge, 'stunned');
          this.spawnBurst(e.x, 1.0, e.z, 0xffd647, 1.5, 0.36);
          this.cb.onBanner?.('🪄 SHIELD SHATTERED & GUARD KNOCKED DOWN!', 1500);
        } else {
          soundEngine.play('shieldBlock', 0.9);
          this.spawnBurst(e.x, 0.95, e.z, 0x38e8ff, 0.9, 0.25);
          this.cb.onBanner?.('🛡️ FRONT SHIELD BLOCKED! FLANK OR USE STAFF!', 1300);
          continue;
        }
      }

      if (opts.knockback > 0 && e.alive) {
        const pushed = this.floor.walkableGrid.slideCircle(e.x, e.z, (dx / d) * opts.knockback, (dz / d) * opts.knockback, e.radius, false);
        e.x = pushed.x; e.z = pushed.z;
        e.rig.root.position.set(e.x, e.y || 0, e.z);
      }

      // Shatter frozen enemies cleanly!
      if (e.frozenRem > 0.05) {
        this.shatterFrozenEnemy(e);
      } else {
        this.damageEnemy(e, opts.style || 'melee');
      }
    }
  }

  // Smooth Auto-Strike: automatically triggers equipped weapon's distinct attack when inside reach (NO separate Strike button!)
  checkContextualMeleeEngage() {
    if (this.missionCtrl.isGhostHeist || this.weaponCD > 0.01 || this.lockerState.mode !== 'none' || this.skillAim.active) return;
    const w = this.loadout.weapon;
    const reachMul = this.hasPerk('extendedReach') ? 1.20 : 1.0;
    const engageRange = (w.rangedSnap ? Math.min(4.8, w.attackRange * 0.85) : Math.min(2.65, w.attackRange * 0.96)) * reachMul;
    let bestTarget = null;
    let bestDist = engageRange;
    for (const e of this.floor.enemies) {
      if (!e.alive || e.lifted) continue;
      const dx = this.player.x - e.x, dz = this.player.z - e.z;
      const d = Math.hypot(dx, dz);
      if (d > bestDist) continue;
      if (!this.hasLOS(this.player.x, this.player.z, e.x, e.z)) continue;
      // Shield guards & Archon dome require flanking, stun/freeze, or Staff shield-break
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
      const inFront = ((dx / Math.max(0.01, d)) * fx + (dz / Math.max(0.01, d)) * fz) > 0.25;
      const frontBlocked = (e.shieldFront || e.archonShieldActive) && inFront && e.stunRemaining <= 0.05 && e.frozenRem <= 0.05 && !w.breaksShield;
      if (frontBlocked) continue;
      bestDist = d;
      bestTarget = e;
    }
    if (bestTarget) {
      const tx = bestTarget.x - this.player.x, tz = bestTarget.z - this.player.z;
      const td = Math.hypot(tx, tz) || 1;
      this.triggerWeaponAttack({ x: tx / td, z: tz / td });
    }
  }

  // =========================================================================
  // AUTO-AIM & AUTO-FIRE ELEMENTAL SKILLS (No Manual Aim Required!)
  // Automatically locks onto the nearest visible enemy within range and fires!
  // =========================================================================

  findNearestElementTarget(range) {
    let best = null, bestD = range;
    for (const e of this.floor.enemies) {
      if (!e.alive || e.lifted) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d <= bestD && d > 0.15 && this.hasLOS(this.player.x, this.player.z, e.x, e.z)) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  checkAutoElementSkill() {
    if (this.state !== 'PLAYING' || !this.floor || this.skillCDRem > 0.01) return;
    if (this.missionCtrl.isGhostHeist || this.lockerState.mode !== 'none' || this.isStealthed) return;
    const elem = this.loadout.element;
    const range = Math.min(elem.range, 7.2) * (this.hasPerk('extendedReach') ? 1.20 : 1.0);
    const target = this.findNearestElementTarget(range);
    if (!target) return;
    this.fireAutoElementAt(target);
  }

  triggerAutoElementSkill() {
    if (this.state !== 'PLAYING' || !this.floor || this.skillCDRem > 0.01 || this.lockerState.mode !== 'none') return false;
    if (this.missionCtrl.isGhostHeist) {
      soundEngine.play('shieldBlock', 0.5);
      this.cb.onBanner?.('👻 GHOST HEIST · SKILLS DISABLED', 1500);
      return false;
    }
    const elem = this.loadout.element;
    const range = elem.range * (this.hasPerk('extendedReach') ? 1.20 : 1.0);
    const target = this.findNearestElementTarget(range);
    if (target) {
      this.fireAutoElementAt(target);
      return true;
    }
    const dirX = -Math.sin(this.player.yaw);
    const dirZ = -Math.cos(this.player.yaw);
    this.executeAimedElementSkill(dirX, dirZ, this.player.yaw, null);
    return true;
  }

  fireAutoElementAt(target) {
    const dx = target.x - this.player.x;
    const dz = target.z - this.player.z;
    const d = Math.hypot(dx, dz) || 1;
    const dirX = dx / d;
    const dirZ = dz / d;
    const yaw = Math.atan2(-dirX, -dirZ);

    // Magnetic auto-skill: briefly levitates target with orbiting stones, then slams it automatically!
    if (this.loadout.element.id === 'magnetic') {
      const elem = this.loadout.element;
      this.skillCDTotal = elem.cooldown * (this.hasPerk('quickCooldown') ? 0.72 : 1.0);
      this.skillCDRem = this.skillCDTotal;
      this.player.yaw = yaw;
      this.ninja.root.rotation.y = yaw;
      this.player.swingAnim = 0.28;
      this.applyEnemyLiftVisual(target);
      this.pendingFollowups.push({
        delay: 0.36,
        fn: () => {
          if (this.state === 'PLAYING' && target.alive) {
            this.executeMagneticSlam(target, dirX, dirZ);
          } else {
            this.clearEnemyLiftVisual(target);
          }
        }
      });
      return;
    }

    this.executeAimedElementSkill(dirX, dirZ, yaw, target);
  }

  applyEnemyLiftVisual(target) {
    if (!target || target.lifted) return;
    target.lifted = true;
    const debris = new THREE.Group();
    debris.position.y = 0.85;
    const rockMat = clayMaterial(0x2e2640, 0.6, 0.35);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.035, 8, 22), glowingMaterial(0xc04dff, 0.9));
    ring.rotation.x = Math.PI / 2;
    debris.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rockMat);
      rock.position.set(Math.cos(a) * 0.95, Math.sin(i * 1.3) * 0.35, Math.sin(a) * 0.95);
      debris.add(rock);
    }
    target.rig.root.add(debris);
    target.liftDebris = debris;
    soundEngine.play('magLift', 0.95);
  }

  executeMagneticSlam(tgt, dirX, dirZ) {
    if (tgt && tgt.alive) {
      this.clearEnemyLiftVisual(tgt);
      const safe = this.floor.walkableGrid.nearestWalkable(tgt.x, tgt.z, tgt.radius);
      tgt.x = safe.x; tgt.z = safe.z;
      tgt.rig.root.position.set(safe.x, 0, safe.z);

      soundEngine.play('magSlam', 1.0);
      this.cameraCtrl.triggerShake(0.42);
      this.spawnBurst(safe.x, 0.65, safe.z, 0xb86bff, 3.0, 0.48);
      this.spawnRipple(safe.x, safe.z, 4.4, 0xd49eff, 0.90);
      this.spawnScorchDecal(safe.x, safe.z, 1.85, 0x581c87);

      tgt.hasFrontShield = false;
      this.damageEnemy(tgt, 'magnetic');
      for (const other of this.floor.enemies) {
        if (other !== tgt && other.alive && Math.hypot(other.x - safe.x, other.z - safe.z) <= 4.0) {
          other.stunRemaining = Math.max(other.stunRemaining, 4.2);
          setAlertBadgeState(other.rig.alertBadge, 'stunned');
          this.spawnBurst(other.x, 0.95, other.z, 0xc04dff, 1.0, 0.32);
        }
      }
      this.cb.onBanner?.('🧲 GRAVITY SLAM! CRATER SHOCKWAVE!', 1700);
    } else {
      soundEngine.play('magSlam', 0.65);
      this.spawnRipple(this.player.x + dirX * 2.8, this.player.z + dirZ * 2.8, 3.2, 0xb86bff, 0.72);
    }
  }

  beginSkillAim() { return this.triggerAutoElementSkill(); }
  updateSkillAimVector() {}
  cancelSkillAim() { this.skillAim.active = false; this.skillAim.cancelled = false; }
  releaseSkillAim() { this.skillAim.active = false; this.skillAim.cancelled = false; }

  buildSkillAimVisual() {
    if (this.skillAim.visualGroup) this.vfxContainer.remove(this.skillAim.visualGroup);
    const elem = this.loadout.element;
    const range = elem.range * (this.hasPerk('extendedReach') ? 1.20 : 1.0);
    const g = new THREE.Group();
    g.position.set(this.player.x, 0.09, this.player.z);
    g.rotation.y = this.skillAim.yaw;

    const arcGeo = new THREE.RingGeometry(0.45, range, 20, 1, -elem.arcHalfAngle - Math.PI / 2, elem.arcHalfAngle * 2);
    const arcMesh = new THREE.Mesh(arcGeo, glowingMaterial(elem.hex, 0.24));
    arcMesh.rotation.x = -Math.PI / 2;
    arcMesh.rotation.z = Math.PI;

    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, range), glowingMaterial(elem.glowHex, 0.88));
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, -range / 2);

    const tip = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.50, 20), glowingMaterial(elem.glowHex, 0.92));
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(0, 0.03, -range * 0.90);

    g.add(arcMesh, line, tip);
    this.vfxContainer.add(g);
    this.skillAim.visualGroup = g;
  }

  clearEnemyLiftVisual(e) {
    if (!e) return;
    e.lifted = false;
    e.rig.root.position.y = e.y || 0;
    if (e.liftDebris) {
      e.rig.root.remove(e.liftDebris);
      e.liftDebris = null;
    }
  }

  // Magnetic Element: Hold-to-Suspend levitates enemy upward WITH orbiting dark stone debris!
  updateMagneticLiftPreview() {
    if (this.loadout.element.id !== 'magnetic' || !this.floor) return;
    const range = this.loadout.element.range * (this.hasPerk('extendedReach') ? 1.20 : 1.0);
    const target = this.findEnemyInAimCone(this.skillAim.dirX, this.skillAim.dirZ, range, 0.54);
    if (this.skillAim.liftedEnemy && this.skillAim.liftedEnemy !== target) {
      this.clearEnemyLiftVisual(this.skillAim.liftedEnemy);
    }
    this.skillAim.liftedEnemy = target;
    if (target && !target.lifted) {
      target.lifted = true;
      const debris = new THREE.Group();
      debris.position.y = 0.85;
      const rockMat = clayMaterial(0x2e2640, 0.6, 0.35);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.035, 8, 22), glowingMaterial(0xc04dff, 0.9));
      ring.rotation.x = Math.PI / 2;
      debris.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rockMat);
        rock.position.set(Math.cos(a) * 0.95, Math.sin(i * 1.3) * 0.35, Math.sin(a) * 0.95);
        debris.add(rock);
      }
      target.rig.root.add(debris);
      target.liftDebris = debris;
      soundEngine.play('magLift', 0.95);
    }
  }

  releaseLiftedEnemy() {
    if (this.skillAim.liftedEnemy) {
      this.clearEnemyLiftVisual(this.skillAim.liftedEnemy);
      this.skillAim.liftedEnemy = null;
    }
  }

  findEnemyInAimCone(dirX, dirZ, range, halfAngle) {
    let best = null, bestD = range + 0.5;
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.player.x, dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > range || d < 0.05) continue;
      const dot = (dx / d) * dirX + (dz / d) * dirZ;
      if (dot >= Math.cos(halfAngle) && d < bestD && this.hasLOS(this.player.x, this.player.z, e.x, e.z)) {
        bestD = d; best = e;
      }
    }
    return best;
  }

  executeAimedElementSkill(dirX, dirZ, yaw, preLiftedEnemy = null) {
    const elem = this.loadout.element;
    const range = elem.range * (this.hasPerk('extendedReach') ? 1.20 : 1.0);
    this.skillCDTotal = elem.cooldown * (this.hasPerk('quickCooldown') ? 0.72 : 1.0);
    this.skillCDRem = this.skillCDTotal;
    this.player.yaw = yaw;
    this.ninja.root.rotation.y = yaw;
    this.player.swingAnim = 0.28;

    // 1. FIRE: Real Traveling 3D Fireball Projectile -> Explosion -> Scorch Decal + Burn DoT + 2s Corpse Cremation!
    if (elem.id === 'fire') {
      soundEngine.play('fireLash', 1.0);
      this.spawnProjectile({
        kind: 'fireball',
        x: this.player.x + dirX * 0.65,
        y: 1.05,
        z: this.player.z + dirZ * 0.65,
        vx: dirX * 12.5,
        vz: dirZ * 12.5,
        maxDist: range,
        traveled: 0,
        color: 0xff5a26
      });
      this.cb.onBanner?.('🔥 PYRO FIREBALL LAUNCHED!', 1300);
      return;
    }

    // 2. ICE: 3-Shard 3D Frost Volley -> Translucent Faceted Ice Block Encasement (Strike to Shatter + AoE Chill!)
    if (elem.id === 'ice') {
      soundEngine.play('icePrison', 1.0);
      const spreads = [-0.20, 0, 0.20];
      for (const ang of spreads) {
        const c = Math.cos(ang), s = Math.sin(ang);
        const sx = dirX * c - dirZ * s;
        const sz = dirX * s + dirZ * c;
        this.spawnProjectile({
          kind: 'frostShard',
          x: this.player.x + sx * 0.6,
          y: 1.0,
          z: this.player.z + sz * 0.6,
          vx: sx * 15.0,
          vz: sz * 15.0,
          maxDist: range,
          traveled: 0,
          color: 0x7dd3fc
        });
      }
      this.cb.onBanner?.('❄️ FROST SHARD VOLLEY!', 1300);
      return;
    }

    // 3. THUNDER: Forked 3D Jagged Lightning Bolt (`THREE.Line` + Flash) Chaining Across Guards & Electronics!
    if (elem.id === 'thunder') {
      soundEngine.play('thunderChain', 1.0);
      this.cameraCtrl.triggerShake(0.28);
      const visited = new Set();
      let curX = this.player.x, curZ = this.player.z;
      let chainCount = 0;

      // Also check electronics (fuse boxes & alien pylons) as chain conduits!
      const conductors = [
        ...this.floor.fuseBoxes.map(f => ({ x: f.x, z: f.z, type: 'fuse', ref: f })),
        ...this.floor.energyPylons.map(p => ({ x: p.x, z: p.z, type: 'pylon', ref: p }))
      ];

      // Seed first jump along aim cone
      let first = this.findEnemyInAimCone(dirX, dirZ, range, 0.50);
      if (!first) {
        let bestCond = null, bestD = range;
        for (const cd of conductors) {
          const d = Math.hypot(cd.x - curX, cd.z - curZ);
          if (d <= bestD) { bestD = d; bestCond = cd; }
        }
        if (bestCond) {
          this.spawnForkedLightning(curX, 1.1, curZ, bestCond.x, 1.1, bestCond.z, 0xffe033);
          if (bestCond.type === 'fuse') this.triggerFuseBlackout(bestCond.ref);
          curX = bestCond.x; curZ = bestCond.z;
        } else {
          this.spawnForkedLightning(curX, 1.1, curZ, curX + dirX * range * 0.85, 1.0, curZ + dirZ * range * 0.85, 0xffe033);
        }
      }

      // Chain up to 4 hops across nearby enemies!
      for (let hop = 0; hop < 4; hop++) {
        let next = hop === 0 && first ? first : null;
        if (!next) {
          let bestD = 5.4;
          for (const e of this.floor.enemies) {
            if (!e.alive || visited.has(e)) continue;
            const d = Math.hypot(e.x - curX, e.z - curZ);
            if (d <= bestD) { bestD = d; next = e; }
          }
        }
        if (!next) break;
        visited.add(next);
        this.spawnForkedLightning(curX, 1.15, curZ, next.x, 1.15, next.z, 0xffe033);
        this.spawnBurst(next.x, 1.1, next.z, 0xffe033, 1.15, 0.30);
        next.stunRemaining = Math.max(next.stunRemaining, 4.2);
        setAlertBadgeState(next.rig.alertBadge, 'stunned');
        if (hop === 0 || next.archetype === 'detectorDrone') this.damageEnemy(next, 'thunder');
        curX = next.x; curZ = next.z;
        chainCount += 1;
      }
      this.cb.onBanner?.(chainCount >= 2 ? `⚡ CHAIN BOLT! ${chainCount} TARGETS ARCED!` : '⚡ CHAIN BOLT!', 1600);
      return;
    }

    // 4. MAGNETIC / GRAVITY: Slam Suspended Target Down for Crater Shockwave (Never Pulls Player!)
    if (elem.id === 'magnetic') {
      const tgt = preLiftedEnemy || this.findEnemyInAimCone(dirX, dirZ, range, 0.56);
      if (tgt && tgt.alive) {
        this.clearEnemyLiftVisual(tgt);
        const safe = this.floor.walkableGrid.nearestWalkable(tgt.x, tgt.z, tgt.radius);
        tgt.x = safe.x; tgt.z = safe.z;
        tgt.rig.root.position.set(safe.x, 0, safe.z);

        soundEngine.play('magSlam', 1.0);
        this.cameraCtrl.triggerShake(0.42);
        this.spawnBurst(safe.x, 0.65, safe.z, 0xb86bff, 3.0, 0.48);
        this.spawnRipple(safe.x, safe.z, 4.4, 0xd49eff, 0.90);
        this.spawnScorchDecal(safe.x, safe.z, 1.85, 0x581c87);

        // Crushes shields & Carapace Brutes!
        tgt.hasFrontShield = false;
        this.damageEnemy(tgt, 'magnetic');
        for (const other of this.floor.enemies) {
          if (other !== tgt && other.alive && Math.hypot(other.x - safe.x, other.z - safe.z) <= 4.0) {
            other.stunRemaining = Math.max(other.stunRemaining, 4.2);
            setAlertBadgeState(other.rig.alertBadge, 'stunned');
            this.spawnBurst(other.x, 0.95, other.z, 0xc04dff, 1.0, 0.32);
          }
        }
        this.cb.onBanner?.('🧲 GRAVITY SLAM! CRATER SHOCKWAVE!', 1700);
      } else {
        soundEngine.play('magSlam', 0.65);
        this.spawnRipple(this.player.x + dirX * 2.8, this.player.z + dirZ * 2.8, 3.2, 0xb86bff, 0.72);
      }
    }
  }

  // =========================================================================
  // REAL 3D PROJECTILES, SCORCH DECALS, FORKED LIGHTNING & ICE SHATTER
  // =========================================================================

  spawnProjectile(p) {
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    if (p.kind === 'fireball') {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), glowingMaterial(0xffb732, 0.98));
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), glowingMaterial(0xff4d1f, 0.52));
      const halo = makeEmissiveHaloSprite(0xff6b26, 1.65, 0.85);
      g.add(core, shell, halo);
    } else if (p.kind === 'frostShard') {
      const shard = new THREE.Mesh(makeCrystalShardGeo(0.11, 0.52), iceCrystalMaterial(0x7dd3fc));
      shard.rotation.x = -Math.PI / 2;
      const halo = makeEmissiveHaloSprite(0x4de8ff, 1.15, 0.68);
      g.add(shard, halo);
      g.rotation.y = Math.atan2(-p.vx, -p.vz);
    } else {
      // Thrown Kunai / Kusarigama snap blade
      const blade = new THREE.Mesh(makeCrystalShardGeo(0.08, 0.48), glowingMaterial(p.color || 0x38f2ff, 0.95));
      blade.rotation.x = -Math.PI / 2;
      g.add(blade);
      g.rotation.y = Math.atan2(-p.vx, -p.vz);
    }
    this.vfxContainer.add(g);
    this.projectiles.push({ ...p, mesh: g, age: 0 });
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      if (p.done) continue;
      const stepX = p.vx * dt, stepZ = p.vz * dt;
      p.x += stepX; p.z += stepZ;
      p.traveled += Math.hypot(stepX, stepZ);
      p.age += dt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.kind === 'fireball') {
        p.mesh.rotation.x += dt * 9; p.mesh.rotation.y += dt * 7;
        if (Math.random() < 0.45) this.spawnBurst(p.x, p.y, p.z, 0xff7b26, 0.38, 0.22);
      }

      // Check Contract 5 Cryo Steam Freeze for Frost Shards!
      if (p.kind === 'frostShard') {
        for (const sv of this.floor.steamVents) {
          if (Math.hypot(p.x - sv.x, p.z - sv.z) <= 1.15 && sv.frozenRem <= 0.1) {
            sv.frozenRem = 9.0;
            sv.iceBlock.visible = true;
            sv.steamCloud.visible = false;
            sv.wallCol.active = true;
            this.spawnBurst(sv.x, 1.0, sv.z, 0x7dd3fc, 1.6, 0.4);
            this.cb.onBanner?.('❄️ STEAM FROZEN INTO COVER (9s)', 1500);
          }
        }
      }

      // Check enemy hit
      let hitEnemy = null;
      for (const e of this.floor.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(p.x - e.x, p.z - e.z) <= e.radius + 0.45) { hitEnemy = e; break; }
      }
      const hitWall = this.floor.walkableGrid.overlapsAnyWall(p.x, p.z, 0.22);
      if (hitEnemy || hitWall || p.traveled >= p.maxDist) {
        p.done = true;
        this.vfxContainer.remove(p.mesh);

        if (p.kind === 'fireball') {
          this.detonateFireball(p.x, p.z);
        } else if (p.kind === 'frostShard' && hitEnemy) {
          if (this.isBlockedByFrontShield(hitEnemy)) {
            soundEngine.play('shieldBlock', 0.8);
          } else {
            this.freezeEnemyInIceBlock(hitEnemy, 6.5);
            this.cb.onBanner?.('❄️ FROZEN SOLID! STRIKE TO SHATTER!', 1500);
          }
        } else if (p.kind === 'kunai' && hitEnemy) {
          if (this.isBlockedByFrontShield(hitEnemy)) {
            soundEngine.play('shieldBlock', 0.8);
          } else {
            const sp = Math.hypot(p.vx, p.vz) || 1;
            const pushed = this.floor.walkableGrid.slideCircle(hitEnemy.x, hitEnemy.z, (p.vx / sp) * (p.knockback || 2.2), (p.vz / sp) * (p.knockback || 2.2), hitEnemy.radius, false);
            hitEnemy.x = pushed.x; hitEnemy.z = pushed.z;
            hitEnemy.rig.root.position.set(hitEnemy.x, hitEnemy.y || 0, hitEnemy.z);
            this.spawnBurst(hitEnemy.x, 1.0, hitEnemy.z, 0x38f2ff, 1.1, 0.28);
            if (hitEnemy.frozenRem > 0.05) this.shatterFrozenEnemy(hitEnemy);
            else this.damageEnemy(hitEnemy, 'kunai');
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => !p.done);
  }

  detonateFireball(x, z) {
    soundEngine.play('fireLash', 1.0);
    this.cameraCtrl.triggerShake(0.32);
    this.spawnBurst(x, 0.9, z, 0xff5a26, 2.8, 0.45);
    this.spawnRipple(x, z, 3.2, 0xff9238, 0.85);
    this.spawnScorchDecal(x, z, 1.65, 0x240b06);
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - x, e.z - z) <= 2.95) {
        if (this.isBlockedByFrontShield(e)) { soundEngine.play('shieldBlock', 0.75); continue; }
        e.burnRem = 4.0;
        e.burnTick = 0.45;
        this.damageEnemy(e, 'fire');
      }
    }
  }

  spawnScorchDecal(x, z, radius = 1.5, colorHex = 0x1a0905) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 18), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.026, z);
    this.vfxContainer.add(mesh);
    this.decals.push({ mesh, mat, age: 0, dur: 9.0 });
  }

  spawnForkedLightning(ax, ay, az, bx, by, bz, colorHex = 0xffe033) {
    const segs = 7;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = (i === 0 || i === segs) ? 0 : 0.44;
      pts.push(new THREE.Vector3(
        ax + (bx - ax) * t + (Math.random() - 0.5) * jitter,
        ay + (by - ay) * t + (Math.random() - 0.5) * jitter * 0.6,
        az + (bz - az) * t + (Math.random() - 0.5) * jitter
      ));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1.0 });
    const line = new THREE.Line(geo, mat);
    this.vfxContainer.add(line);
    this.vfx.push({ mesh: line, mat, age: 0, dur: 0.28, startOp: 1.0, scaleTo: 1.0 });

    // Add one jagged side-fork branch!
    const mid = pts[Math.floor(segs / 2)];
    const forkPts = [
      mid.clone(),
      mid.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.2, (Math.random() - 0.5) * 1.1)),
      mid.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, -0.2, (Math.random() - 0.5) * 1.6))
    ];
    const fMat = new THREE.LineBasicMaterial({ color: 0x99f6ff, transparent: true, opacity: 0.9 });
    const fLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(forkPts), fMat);
    this.vfxContainer.add(fLine);
    this.vfx.push({ mesh: fLine, mat: fMat, age: 0, dur: 0.24, startOp: 0.9, scaleTo: 1.0 });
  }

  freezeEnemyInIceBlock(e, dur = 6.5) {
    e.frozenRem = dur;
    e.stunRemaining = Math.max(e.stunRemaining, dur);
    setAlertBadgeState(e.rig.alertBadge, 'stunned');
    if (e.iceBlockMesh) e.rig.root.remove(e.iceBlockMesh);
    const block = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 1.78, 6), iceCrystalMaterial(0x7dd3fc));
    block.position.y = 0.89;
    e.rig.root.add(block);
    e.iceBlockMesh = block;
    this.spawnBurst(e.x, 1.0, e.z, 0x7dd3fc, 1.35, 0.35);
  }

  shatterFrozenEnemy(e) {
    soundEngine.play('iceShatter', 1.0);
    this.cameraCtrl.triggerShake(0.32);
    if (e.iceBlockMesh) { e.rig.root.remove(e.iceBlockMesh); e.iceBlockMesh = null; }
    e.frozenRem = 0;
    const shardMat = iceCrystalMaterial(0x99f6ff);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + Math.random() * 0.10, 0), shardMat);
      m.position.set(e.x, 0.9 + Math.random() * 0.5, e.z);
      const a = Math.random() * Math.PI * 2, spd = 2.4 + Math.random() * 3.8;
      this.vfxContainer.add(m);
      this.shards.push({ mesh: m, vx: Math.cos(a) * spd, vy: 2.5 + Math.random() * 3.2, vz: Math.sin(a) * spd, rot: (Math.random() - 0.5) * 12, age: 0, dur: 0.72 });
    }
    // AoE Chill Ripple slows nearby guards!
    this.spawnRipple(e.x, e.z, 4.0, 0x7dd3fc, 0.88);
    for (const o of this.floor.enemies) {
      if (o !== e && o.alive && Math.hypot(o.x - e.x, o.z - e.z) <= 3.8) {
        o.stunRemaining = Math.max(o.stunRemaining, 2.5);
        setAlertBadgeState(o.rig.alertBadge, 'stunned');
      }
    }
    this.eliminateEnemy(e, 'shatter');
    this.cb.onBanner?.('❄️ SHATTERED! AoE CHILL!', 1600);
  }

  // =========================================================================
  // MAIN SIMULATION LOOP (Clean Pause Freeze + 0.3x Slow-Mo + Bloom Render!)
  // =========================================================================

  loop(now) {
    requestAnimationFrame(this.loop);
    if (!this.lastTime) this.lastTime = now;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.floor) {
      if (this.state === 'BRIEFING') {
        this.cameraCtrl.update(rawDt, this.player, false);
        this.animatePlayerIdleAndFeatures(rawDt, false, 0);
      } else if (this.state === 'PLAYING') {
        const dt = this.skillAim.active ? rawDt * 0.30 : rawDt;
        this.floorTime += dt;
        this.stepGameplay(dt);
        this.cameraCtrl.update(rawDt, this.player, this.input.held);
      }
      // When PAUSED / MINIGAME / SHOP / PERK / DOWNED: AI, timers & animations are completely frozen!
    }
    this.composer.render();
  }

  stepGameplay(dt) {
    if (this.weaponCD > 0) this.weaponCD = Math.max(0, this.weaponCD - dt);
    if (this.skillCDRem > 0) this.skillCDRem = Math.max(0, this.skillCDRem - dt);
    if (this.ventCD > 0) this.ventCD = Math.max(0, this.ventCD - dt);
    if (this.lockerExitCD > 0) this.lockerExitCD = Math.max(0, this.lockerExitCD - dt);
    if (this.smokeCD > 0) this.smokeCD = Math.max(0, this.smokeCD - dt);
    if (this.smokeRem > 0) this.smokeRem = Math.max(0, this.smokeRem - dt);
    if (this.blackoutRem > 0) this.blackoutRem = Math.max(0, this.blackoutRem - dt);
    if (this.laserHitCD > 0) this.laserHitCD = Math.max(0, this.laserHitCD - dt);
    if (this.damageFlashRem > 0) this.damageFlashRem = Math.max(0, this.damageFlashRem - dt);

    // Terminal step-back grace cooldowns
    for (const t of this.floor.terminals) {
      if (t.stepBackCooldown > 0) t.stepBackCooldown = Math.max(0, t.stepBackCooldown - dt);
    }

    // Dual Dagger delayed double-tap strikes
    for (const f of this.pendingFollowups) {
      f.delay -= dt;
      if (f.delay <= 0) { f.done = true; f.fn(); }
    }
    this.pendingFollowups = this.pendingFollowups.filter(f => !f.done);

    if (this.redAlertRem > 0) {
      this.redAlertRem = Math.max(0, this.redAlertRem - dt);
      this.alarmLight.intensity = 3.5 + Math.sin(this.floorTime * 16) * 2.5;
      if (this.redAlertRem <= 0.01) {
        this.alarmLight.intensity = 0;
        this.cb.onBanner?.('✅ ALERT CLEARED', 1400);
      }
    }
    if (this.bodyAlertRem > 0) this.bodyAlertRem = Math.max(0, this.bodyAlertRem - dt);
    if (this.run.comboTimer > 0) {
      this.run.comboTimer = Math.max(0, this.run.comboTimer - dt);
      if (this.run.comboTimer <= 0.01) this.run.combo = 1.0;
    }

    this.floorState.isHacking = false;
    this.floorState.hackProgress = 0;

    this.updatePlayerMovement(dt);
    this.updateBiomeHazards(dt);
    this.updateLockersAndVents(dt);
    this.updateTerminalsAndFuseBoxes(dt);
    this.missionCtrl.update(dt, this.input.held);
    this.checkContextualMeleeEngage();
    this.checkAutoElementSkill();
    // Dynamic Fuse Box Blackout Darkness (visibly dims room lights + cuts overhead pools!)
    const isBlackout = this.blackoutRem > 0.05;
    const lerpRate = Math.min(1, dt * 6.5);
    const targetAmb = isBlackout ? 0.16 : this.baseLight.amb;
    const targetHemi = isBlackout ? 0.10 : this.baseLight.hemi;
    const targetSun = isBlackout ? 0.18 : this.baseLight.sun;
    this.ambientLight.intensity += (targetAmb - this.ambientLight.intensity) * lerpRate;
    this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * lerpRate;
    this.sunLight.intensity += (targetSun - this.sunLight.intensity) * lerpRate;
    if (this.floor.pointLights) {
      const targetPt = isBlackout ? 0.0 : 3.6;
      for (const pt of this.floor.pointLights) {
        pt.intensity += (targetPt - pt.intensity) * lerpRate;
      }
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateBullets(dt);
    this.updateBossHazards(dt);
    this.updateCashOrbs(dt);
    this.updateVFX(dt);
    this.updateRipples(dt);
    this.updateDecals(dt);
    this.updateShards(dt);
    this.checkExitLift(dt);

    this.fillLight.position.set(this.player.x, 3.6, this.player.z);
    this.hudTimer = (this.hudTimer || 0) + dt;
    if (this.hudTimer >= 0.065) {
      this.hudTimer = 0;
      this.pushHUD(false);
    }
  }

  updatePlayerMovement(dt) {
    if (this.lockerState.mode === 'inside') {
      if (this.input.held && Math.hypot(this.input.dx, this.input.dy) > 0.25) {
        const s = this.lockerState.spot;
        this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 };
        this.lockerExitCD = 1.1;
        this.player.x = s.exitX; this.player.z = s.exitZ;
        this.ninja.root.visible = true;
        this.ninja.root.position.set(this.player.x, 0, this.player.z);
        this.spawnBurst(this.player.x, 0.9, this.player.z, 0x94a3b8, 1.0, 0.28);
        soundEngine.play('ventWarp', 0.65);
      }
      this.floorState.inHideLocker = true;
      return;
    }
    this.floorState.inHideLocker = false;

    // Lunge displacement (Katana / Staff / Daggers — strictly wall-clamped!)
    if (this.lungeState.active) {
      this.lungeState.timer += dt;
      const next = this.floor.walkableGrid.slideCircle(this.player.x, this.player.z, this.lungeState.vx * dt, this.lungeState.vz * dt, PLAYER_RADIUS, this.exitUnlocked);
      this.player.x = next.x; this.player.z = next.z;
      if (this.lungeState.timer >= this.lungeState.dur) this.lungeState.active = false;
    }

    const dir = this.cameraCtrl.worldMoveDir(this.input.dx, this.input.dy);
    const moving = this.input.held && dir.mag > 0.08 && !this.skillAim.active;

    // Smoke on Release perk
    if (!moving && this.input.wasHeld && this.hasPerk('smokeOnRelease') && this.smokeCD <= 0.01) {
      this.smokeCD = 6.0; this.smokeRem = 2.5;
      this.smokePos = { x: this.player.x, z: this.player.z };
      this.spawnBurst(this.player.x, 0.85, this.player.z, 0x94a3b8, 2.1, 0.75);
    }
    this.input.wasHeld = moving;

    this.player.crouch = !moving || this.input.crouchKey;
    const baseSpeed = 5.95 * (this.hasPerk('silentSpeed') ? 1.22 : 1.0) * (this.input.crouchKey ? 0.65 : 1.0);

    if (moving) {
      const next = this.floor.walkableGrid.slideCircle(
        this.player.x, this.player.z,
        dir.x * baseSpeed * dt, dir.z * baseSpeed * dt,
        PLAYER_RADIUS, this.exitUnlocked
      );
      this.player.x = next.x; this.player.z = next.z;
      this.player.yaw = this.lerpAngle(this.player.yaw, Math.atan2(-dir.x, -dir.z), Math.min(1, dt * 15));

      // Acoustic footsteps + animated shader ripple ONLY on actual step events!
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = this.input.crouchKey ? 0.42 : 0.27;
        const surf = this.getSurfaceAt(this.player.x, this.player.z);
        const damp = this.hasPerk('ghostStep') ? 0.45 : 1.0;
        let noiseR = 2.1 * damp;
        if (this.player.lowGrav || surf === 'gel') { soundEngine.play('stepGel', 0.35); noiseR = 0.8; }
        else if (surf === 'carpet') { soundEngine.play('stepCarpet', 0.45); noiseR = 1.1; }
        else if (surf === 'leaves') { soundEngine.play('stepLeaves', 0.75); noiseR = 4.6 * damp; }
        else if (surf === 'grate') { soundEngine.play(this.floor.biome === 'alien' ? 'stepAlloy' : 'stepMetal', 0.88); noiseR = 5.6 * damp; }
        else { soundEngine.play('stepConcrete', 0.50); noiseR = 2.3 * damp; }

        if (noiseR >= 2.2) {
          this.spawnRipple(this.player.x, this.player.z, noiseR * 0.68, surf === 'grate' ? 0xffb703 : 0x38e8ff, 0.55);
          this.alertHearingGuards(this.player.x, this.player.z, noiseR);
        }
      }
    }

    // Check foliage concealment
    this.floorState.inBush = this.floor.bushes.some(b => Math.hypot(this.player.x - b.x, this.player.z - b.z) <= b.r);

    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.ninja.root.rotation.y = this.player.yaw;
    this.animatePlayerIdleAndFeatures(dt, moving, dir.mag);
  }

  animatePlayerIdleAndFeatures(dt, moving, mag) {
    const rig = this.ninja;
    if (!rig) return;
    if (this.player.swingAnim > 0) this.player.swingAnim = Math.max(0, this.player.swingAnim - dt);

    const baseY = rig.isHovering ? 0.74 : (rig.isQuadruped ? 0.56 : 0.52);
    const crouchDrop = this.player.crouch && !rig.isHovering ? -0.14 : 0;

    if (moving) {
      this.player.walkPhase += dt * (11.5 + mag * 3.5);
      const sw = Math.sin(this.player.walkPhase) * 0.68;
      rig.leftLeg.rotation.x = sw;
      rig.rightLeg.rotation.x = -sw;
      if (rig.backLeftLeg && rig.backRightLeg) {
        rig.backLeftLeg.rotation.x = -sw;
        rig.backRightLeg.rotation.x = sw;
      }
      rig.leftArm.rotation.x = -sw * 0.65;
      rig.rightArm.rotation.x = sw * 0.55;
      rig.torsoPivot.position.y = baseY + crouchDrop + Math.abs(Math.sin(this.player.walkPhase)) * 0.06;
      rig.torsoPivot.rotation.x = rig.isQuadruped ? 0.06 : 0.22;
    } else {
      rig.leftLeg.rotation.x *= 0.80;
      rig.rightLeg.rotation.x *= 0.80;
      if (rig.backLeftLeg && rig.backRightLeg) {
        rig.backLeftLeg.rotation.x *= 0.80;
        rig.backRightLeg.rotation.x *= 0.80;
      }
      rig.leftArm.rotation.x *= 0.80;
      rig.rightArm.rotation.x *= 0.80;
      const breath = rig.isHovering ? Math.sin(this.floorTime * 3.2) * 0.09 : Math.sin(this.floorTime * 2.6) * 0.018;
      rig.torsoPivot.position.y = baseY + crouchDrop + breath;
      rig.torsoPivot.rotation.x = this.player.crouch && !rig.isQuadruped ? 0.24 : 0.04;
    }

    // Crisp weapon swing animation!
    if (this.player.swingAnim > 0) {
      const t = 1 - this.player.swingAnim / 0.24;
      rig.rightArm.rotation.x = -1.35 + t * 2.2;
      rig.rightArm.rotation.y = -0.8 + t * 1.6;
    } else {
      rig.rightArm.rotation.y *= 0.78;
    }

    rig.scarfSegments.forEach((seg, idx) => {
      seg.rotation.x = Math.sin(this.floorTime * (moving ? 9.5 : 3.2) - idx * 0.7) * (moving ? 0.24 : 0.12);
    });
    rig.animatedWings.forEach(w => {
      w.mesh.rotation.y = -w.side * (0.28 + Math.sin(this.floorTime * w.speed) * 0.22);
    });
    rig.animatedTails.forEach(tl => {
      tl.mesh.rotation.x = Math.sin(this.floorTime * 4.2 + tl.phase) * 0.16;
    });
    rig.orbiters.forEach(o => {
      o.group.rotation.y += dt * o.speed;
    });
    if (rig.glbInstance?.mixer) {
      rig.glbInstance.playClip(moving ? ['run', 'gallop', 'walk', 'fly'] : ['idle', 'survey', 'standing']);
      rig.glbInstance.mixer.update(dt);
    }
  }

  getSurfaceAt(x, z) {
    for (const s of this.floor.surfaces) {
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) return s.type;
    }
    return 'concrete';
  }

  updateBiomeHazards(dt) {
    // Conveyors (Industrial)
    for (const cv of this.floor.conveyors) {
      if (this.player.x >= cv.minX && this.player.x <= cv.maxX && this.player.z >= cv.minZ && this.player.z <= cv.maxZ) {
        const next = this.floor.walkableGrid.slideCircle(this.player.x, this.player.z, cv.dirX * cv.speed * dt, cv.dirZ * cv.speed * dt, PLAYER_RADIUS, this.exitUnlocked);
        this.player.x = next.x; this.player.z = next.z;
      }
    }
    // Tractor Grids (Alien)
    for (const tg of this.floor.tractorGrids) {
      const dx = tg.x - this.player.x, dz = tg.z - this.player.z, d = Math.hypot(dx, dz);
      if (d < tg.r && d > 0.25) {
        const next = this.floor.walkableGrid.slideCircle(this.player.x, this.player.z, (dx / d) * 2.1 * dt, (dz / d) * 2.1 * dt, PLAYER_RADIUS, this.exitUnlocked);
        this.player.x = next.x; this.player.z = next.z;
      }
    }
    // Low-Gravity Zones (Alien)
    this.player.lowGrav = this.floor.lowGravZones.some(z => this.player.x >= z.minX && this.player.x <= z.maxX && this.player.z >= z.minZ && this.player.z <= z.maxZ);
    // Bio-Spores (Alien)
    for (const sp of this.floor.bioSpores) {
      if (sp.cooldown > 0) sp.cooldown -= dt;
      if (sp.cooldown <= 0 && this.input.held && !this.input.crouchKey && Math.hypot(this.player.x - sp.x, this.player.z - sp.z) <= 1.55) {
        sp.cooldown = 5.0;
        soundEngine.play('alienPing', 0.9);
        this.spawnRipple(sp.x, sp.z, 5.2, 0x4dff88, 0.85);
        this.alertHearingGuards(sp.x, sp.z, 6.2);
        this.cb.onBanner?.('🧬 BIO-SPORE DISTURBED!', 1400);
      }
    }
    // Steam Vents (Industrial / Alien)
    for (const sv of this.floor.steamVents) {
      if (sv.frozenRem > 0) {
        sv.frozenRem = Math.max(0, sv.frozenRem - dt);
        if (sv.frozenRem <= 0.01) { sv.iceBlock.visible = false; sv.wallCol.active = false; }
      } else {
        const on = Math.sin(this.floorTime * 1.4 + sv.phase) > 0;
        sv.steamCloud.visible = on;
        if (on && this.laserHitCD <= 0 && Math.hypot(this.player.x - sv.x, this.player.z - sv.z) <= 1.0) {
          this.laserHitCD = 0.8;
          this.applyPlayerDamage(18, 'Hot Steam Vent');
        }
      }
    }
    // Lasers
    for (const l of this.floor.lasers) {
      const on = ((this.floorTime + l.offset) % l.period) < l.period * 0.58 && this.blackoutRem <= 0.05;
      l.active = on;
      l.beam.visible = on;
      if (on && this.laserHitCD <= 0 && this.distPointSeg(this.player.x, this.player.z, l.ax, l.az, l.bx, l.bz) <= 0.45) {
        this.laserHitCD = 0.9;
        this.applyPlayerDamage(24, 'Laser Grid');
        this.triggerRedAlert('Laser Tripwire', this.player.x, this.player.z);
      }
    }
    // Jungle Trap Vines
    for (const v of this.floor.trapVines) {
      if (this.laserHitCD <= 0 && this.input.held && Math.hypot(this.player.x - v.x, this.player.z - v.z) <= v.r) {
        this.laserHitCD = 1.1;
        this.applyPlayerDamage(14, 'Spiked Trap Vine');
      }
    }
  }

  updateLockersAndVents(dt) {
    if (this.lockerState.mode === 'none' && this.lockerExitCD <= 0 && !this.input.held) {
      for (const s of this.floor.hideSpots) {
        if (Math.hypot(this.player.x - s.exitX, this.player.z - s.exitZ) <= 1.05) {
          this.lockerState = { mode: 'inside', spot: s, timer: 0, startX: this.player.x, startZ: this.player.z };
          this.ninja.root.visible = false;
          this.spawnBurst(s.exitX, 0.9, s.exitZ, 0x94a3b8, 1.0, 0.25);
          soundEngine.play('ventWarp', 0.6);
          break;
        }
      }
    }
    if (this.ventCD <= 0) {
      for (const v of this.floor.vents) {
        if (Math.hypot(this.player.x - v.x, this.player.z - v.z) <= 0.95) {
          const dest = this.floor.vents.find(o => o.id === v.partnerId);
          if (dest) {
            this.ventCD = 2.0;
            this.spawnBurst(this.player.x, 0.8, this.player.z, v.isWarp ? 0xc04dff : 0x38e8ff, 1.2, 0.3);
            this.player.x = dest.x; this.player.z = dest.z;
            this.ninja.root.position.set(dest.x, 0, dest.z);
            this.spawnBurst(dest.x, 0.8, dest.z, v.isWarp ? 0x4dff88 : 0x38e8ff, 1.2, 0.3);
            soundEngine.play(v.isWarp ? 'warpWhoosh' : 'ventWarp', 0.95);
            this.cb.onBanner?.(v.isWarp ? '🌀 PLASMA WARP' : '💨 AIR VENT WARP', 1200);
            break;
          }
        }
      }
    }
  }

  triggerFuseBlackout(f) {
    if (f.cooldown > 0) return;
    f.cooldown = 16.0;
    f.used = true;
    if (f.sign) f.sign.material = fuseWarningSignMaterial(true);
    const dur = 7.0 + (this.hasPerk('blackoutAmp') ? 4.0 : 0);
    this.blackoutRem = Math.max(this.blackoutRem, dur);
    soundEngine.play('fuseBox', 1.0);
    this.spawnBurst(f.x, 1.05, f.z, 0xffe033, 1.8, 0.42);
    this.spawnRipple(f.x, f.z, 6.2, 0xffe033, 0.90);
    this.cb.onBanner?.(`⚡ POWER CUT · BLACKOUT (${Math.round(dur)}s)`, 1800);
    this.pushHUD(true);
  }

  updateTerminalsAndFuseBoxes(dt) {
    for (const f of this.floor.fuseBoxes) {
      if (f.cooldown > 0) {
        f.cooldown = Math.max(0, f.cooldown - dt);
        if (f.cooldown <= 0 && f.used) {
          f.used = false;
          if (f.sign) f.sign.material = fuseWarningSignMaterial(false);
        }
      }
      if (f.cooldown <= 0 && this.lockerState.mode === 'none' && Math.hypot(this.player.x - f.x, this.player.z - f.z) <= 2.15) {
        this.triggerFuseBlackout(f);
      }
    }
    for (const t of this.floor.terminals) {
      if (t.hacked || t.stepBackCooldown > 0) continue;
      if (Math.hypot(this.player.x - t.x, this.player.z - t.z) <= 1.85 && this.lockerState.mode === 'none') {
        t.progress = Math.min(1, t.progress + dt / 0.75);
        this.floorState.isHacking = true;
        this.floorState.hackProgress = t.progress;
        this.floorState.interactLabel = t.isRelay ? '⚡ RELAY' : '💻 ACCESSING';
        if (t.progress >= 1) {
          this.missionCtrl.openMiniGame(t);
          return;
        }
      } else if (t.progress > 0) {
        t.progress = Math.max(0, t.progress - dt * 0.25);
      }
    }
  }

  // =========================================================================
  // ENEMY AI + WALKABLE-GRID SLIDE + GUARD WALL-STUCK DETECTOR!
  // =========================================================================

  updateEnemies(dt) {
    let maxSusp = 0;

    for (const e of this.floor.enemies) {
      // Corpse Cremation (Fire Element turns downed enemies to ash in 2s!)
      if (!e.alive) {
        if (e.ashRem > 0) {
          e.ashRem = Math.max(0, e.ashRem - dt);
          const s = Math.max(0.01, e.ashRem / 2.0);
          e.rig.root.scale.set(1, s, 1);
          if (Math.random() < 0.25) this.spawnBurst(e.x, 0.25, e.z, 0xff6b26, 0.35, 0.3);
          if (e.ashRem <= 0.01) {
            e.rig.root.visible = false;
            e.cremated = true;
            this.spawnScorchDecal(e.x, e.z, 0.65, 0x1a1414);
          }
        }
        continue;
      }

      // Burn DoT from Fireball!
      if (e.burnRem > 0) {
        e.burnRem = Math.max(0, e.burnRem - dt);
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.85;
          this.spawnBurst(e.x, 1.0, e.z, 0xff6b26, 0.55, 0.26);
          if (e.health > 1) this.damageEnemy(e, 'fire');
        }
      }

      // Magnetic Levitation Animation + Orbiting Debris Spin!
      if (e.lifted) {
        e.rig.root.position.y += (2.55 - e.rig.root.position.y) * Math.min(1, dt * 8);
        e.rig.root.rotation.y += dt * 3.8;
        if (e.liftDebris) e.liftDebris.rotation.y += dt * 4.5;
        continue;
      }

      // Frozen / Stunned
      if (e.frozenRem > 0) {
        e.frozenRem = Math.max(0, e.frozenRem - dt);
        if (e.frozenRem <= 0.01 && e.iceBlockMesh) { e.rig.root.remove(e.iceBlockMesh); e.iceBlockMesh = null; }
      }
      if (e.stunRemaining > 0) {
        e.stunRemaining = Math.max(0, e.stunRemaining - dt);
        if (e.stunRemaining <= 0.01) setAlertBadgeState(e.rig.alertBadge, 'none');
        if (e.visionMesh) e.visionMesh.visible = false;
        if (e.laserBeam) e.laserBeam.visible = false;
        continue;
      }

      if (e.visionMesh) {
        e.visionMesh.visible = true;
        if (e.visionMat?.uniforms?.uTime) e.visionMat.uniforms.uTime.value = this.floorTime;
      }
      if (e.laserBeam) e.laserBeam.visible = true;

      // Hit stagger animation
      if (e.hitStaggerRem > 0) {
        e.hitStaggerRem = Math.max(0, e.hitStaggerRem - dt);
        e.rig.torsoPivot.rotation.x = -0.35 * (e.hitStaggerRem / 0.25);
      }

      // Steering Target (Investigate -> Patrol A* Path -> Patrol Waypoint)
      const effSpeed = e.speed * (this.redAlertRem > 0.05 ? 1.38 : (e.highAlertTimer > 0.05 ? 1.22 : 1.0));
      let goal = e.investigateTarget || (e.patrolPath.length ? e.patrolPath[0] : (e.waypoints.length > 1 ? e.waypoints[e.wpIndex] : null));
      let movedNow = false;

      if (goal) {
        const dx = goal.x - e.x, dz = goal.z - e.z, dist = Math.hypot(dx, dz);
        if (dist <= 0.45) {
          if (e.investigateTarget && goal === e.investigateTarget) e.investigateTarget = null;
          else if (e.patrolPath.length && goal === e.patrolPath[0]) e.patrolPath.shift();
          else if (e.waypoints.length > 1) e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
        } else {
          // HARD FIX #1: Circle-vs-AABB Slide Resolution via WalkableGrid!
          const next = this.floor.walkableGrid.slideCircle(e.x, e.z, (dx / dist) * effSpeed * dt, (dz / dist) * effSpeed * dt, e.radius, false);
          e.x = next.x; e.z = next.z;
          e.yaw = this.lerpAngle(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8));
          movedNow = true;
        }

        // HARD FIX #1: Guard Stuck-Detector (displacement < 0.15 units over 1.5s -> re-path or snap to valid node + console.warn!)
        e.stuckTimer += dt;
        if (e.stuckTimer >= 1.5) {
          const disp = Math.hypot(e.x - e.stuckCheckX, e.z - e.stuckCheckZ);
          if (disp < 0.15) {
            console.warn(`[ShadowStep GuardStuck] Guard ${e.id} (${e.archetype}) displaced ${disp.toFixed(3)}u in 1.5s — re-pathing.`);
            const targetWp = e.investigateTarget || e.waypoints[e.wpIndex];
            const path = this.floor.walkableGrid.findPath(e.x, e.z, targetWp.x, targetWp.z);
            if (path && path.length > 1) {
              e.patrolPath = path;
            } else {
              const safe = this.floor.walkableGrid.nearestWalkable(e.x, e.z, e.radius);
              e.x = safe.x; e.z = safe.z;
              e.investigateTarget = null;
              if (e.waypoints.length > 1) e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
            }
          }
          e.stuckTimer = 0;
          e.stuckCheckX = e.x;
          e.stuckCheckZ = e.z;
        }
      } else {
        e.yaw = e.baseYaw + Math.sin(this.floorTime * e.sweepSpeed) * e.sweepArc;
      }

      // Active Boss Combat AI: turns to track & retaliate against the player with biome special attacks!
      if (e.archetype === 'bossWarden') {
        const pdx = this.player.x - e.x, pdz = this.player.z - e.z;
        const pDist = Math.hypot(pdx, pdz);
        const canSeePlayer = this.lockerState.mode === 'none' && !this.isStealthed && pDist <= 11.5 && this.hasLOS(e.x, e.z, this.player.x, this.player.z);
        if (canSeePlayer) {
          e.bossEngaged = true;
          e.highAlertTimer = Math.max(e.highAlertTimer, 8.0);
        }
        if (e.bossEngaged && this.lockerState.mode === 'none' && !this.isStealthed) {
          const targetYaw = Math.atan2(-pdx, -pdz);
          e.yaw = this.lerpAngle(e.yaw, targetYaw, Math.min(1, dt * 6.5));
          setAlertBadgeState(e.rig.alertBadge, 'alert');
          e.bossAttackCD = (e.bossAttackCD ?? 1.4) - dt;
          if (e.bossAttackCD <= 0 && pDist <= 12.5 && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
            e.bossAttackCD = 2.35;
            e.bossAttackStep = (e.bossAttackStep || 0) + 1;
            if (e.bossAttackStep % 2 === 1) {
              this.fireBossSpreadVolley(e, 3);
            } else {
              this.spawnBossHazard(e, this.player.x, this.player.z);
            }
          }
        }
      }

      // Drone / Orbital Eye Periodic Sonar Ping (Animated Shader Ripple ONLY on ping!)
      if (e.archetype === 'detectorDrone') {
        e.sonarTimer -= dt;
        if (e.sonarTimer <= 0) {
          e.sonarTimer = 2.8;
          this.spawnRipple(e.x, e.z, e.visionRange, this.floor.biome === 'alien' ? 0xc04dff : 0x38e8ff, 0.72);
          if (!this.isStealthed && this.lockerState.mode === 'none' && Math.hypot(this.player.x - e.x, this.player.z - e.z) <= e.visionRange && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
            this.triggerRedAlert(e.label, this.player.x, this.player.z);
          }
        }
      }

      // Vision Cone + Corpse Discovery + Escort Hostage Detection
      const effRange = e.visionRange * (this.blackoutRem > 0.05 ? 0.48 : 1.0);
      this.updateClippedVisionVisual(e, effRange);

      const seesPlayer = e.archetype !== 'detectorDrone' && this.checkPlayerInVision(e, effRange);
      const seesHostage = e.archetype !== 'detectorDrone' && this.floor.hostages.some(h => h.state === 'following' && this.checkPointInVision(e, h.x, h.z, effRange));

      if (seesPlayer || seesHostage) {
        e.suspicion = Math.min(1, e.suspicion + dt * 1.45 * this.floor.diff.reactionMul);
        setAlertBadgeState(e.rig.alertBadge, e.suspicion > 0.65 ? 'alert' : 'suspicious');
        if (e.suspicion >= 1) {
          this.triggerRedAlert(e.label, this.player.x, this.player.z);
          e.shootCD -= dt;
          if (e.shootCD <= 0) {
            e.shootCD = e.archetype === 'bossWarden' ? 0.85 : 1.15;
            if (e.archetype === 'bossWarden') this.fireBossSpreadVolley(e, 3);
            else this.fireGuardBullet(e);
          }
        }
      } else {
        e.suspicion = Math.max(0, e.suspicion - dt * 0.45);
        if (e.suspicion <= 0.05 && !e.bossEngaged) setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0.05 ? 'suspicious' : 'none');
      }

      // Corpse Discovery (Skipped for Fire-cremated ash & Ice-shattered enemies!)
      for (const dead of this.floor.enemies) {
        if (dead.alive || dead.cremated || dead.shattered || dead.discovered) continue;
        if (this.checkPointInVision(e, dead.x, dead.z, effRange)) {
          dead.discovered = true;
          this.bodyAlertRem = this.bodyAlertMax;
          this.bodyAlertLabel = 'BODY FOUND';
          e.highAlertTimer = this.bodyAlertMax;
          e.investigateTarget = { x: dead.x, z: dead.z };
          soundEngine.play('alarm', 0.8);
          this.cb.onBanner?.('☠️ BODY FOUND! GUARDS ALERTED!', 2000);
        }
      }

      if (e.highAlertTimer > 0) e.highAlertTimer = Math.max(0, e.highAlertTimer - dt);
      maxSusp = Math.max(maxSusp, e.suspicion);
      this.updateConeColor(e);

      // Smooth enemy limb walk animation + embedded GLB skeletal mixer
      if (movedNow) {
        e.walkPhase += dt * 9.5;
        const sw = Math.sin(e.walkPhase) * 0.52;
        e.rig.leftLeg.rotation.x = sw; e.rig.rightLeg.rotation.x = -sw;
        e.rig.leftArm.rotation.x = -sw * 0.5; e.rig.rightArm.rotation.x = sw * 0.5;
      } else {
        e.rig.leftLeg.rotation.x *= 0.8; e.rig.rightLeg.rotation.x *= 0.8;
      }
      if (e.rig.glbInstance?.mixer) {
        e.rig.glbInstance.playClip(movedNow ? ['walk', 'run', 'gallop', 'fly'] : ['idle', 'survey', 'standing']);
        e.rig.glbInstance.mixer.update(dt);
      }
      if (e.rig.isArchonDome && e.rig.shieldMesh) e.rig.shieldMesh.rotation.y += dt * 1.4;
      e.rig.root.position.set(e.x, e.y || 0, e.z);
      e.rig.root.rotation.y = e.yaw;
    }

    this.floorState.suspicion = maxSusp;
  }

  alertHearingGuards(x, z, radius) {
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0) continue;
      if (Math.hypot(e.x - x, e.z - z) <= Math.max(radius, e.hearingRange)) {
        e.investigateTarget = this.floor.walkableGrid.nearestWalkable(x, z, e.radius);
        e.highAlertTimer = Math.max(e.highAlertTimer, 6.0);
        setAlertBadgeState(e.rig.alertBadge, 'suspicious');
      }
    }
  }

  triggerRedAlert(sourceName, tx, tz) {
    const first = this.redAlertRem <= 0.05;
    this.redAlertRem = this.floor.diff.alertDuration;
    this.floorState.alerts += 1;
    if (first) {
      soundEngine.play('alarm', 0.95);
      this.cb.onBanner?.(`🚨 RED ALERT · ${sourceName.toUpperCase()}`, 2200);
    }
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      e.investigateTarget = this.floor.walkableGrid.nearestWalkable(tx, tz, e.radius);
      e.highAlertTimer = this.redAlertRem;
    }
  }

  fireGuardBullet(e) {
    soundEngine.play('gunshot', 0.85);
    const dx = this.player.x - e.x, dz = this.player.z - e.z, d = Math.hypot(dx, dz) || 1;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), glowingMaterial(0xff3b5c));
    mesh.position.set(e.x, 1.05, e.z);
    this.vfxContainer.add(mesh);
    this.bullets.push({ x: e.x, z: e.z, vx: (dx / d) * 14.5, vz: (dz / d) * 14.5, source: e.label, mesh, age: 0 });
  }

  fireBossSpreadVolley(e, count = 3) {
    soundEngine.play('gunshot', 1.0);
    const dx = this.player.x - e.x, dz = this.player.z - e.z, d = Math.hypot(dx, dz) || 1;
    const baseAng = Math.atan2(dz, dx);
    const col = this.floor.biome === 'alien' ? 0xc04dff : (this.floor.biome === 'jungle' ? 0x4cf59e : (this.floor.biome === 'industrial' ? 0xff6b26 : 0xff3b5c));
    const half = (count - 1) * 0.5;
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - half) * 0.24;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), glowingMaterial(col));
      mesh.position.set(e.x, 1.15, e.z);
      this.vfxContainer.add(mesh);
      this.bullets.push({ x: e.x, z: e.z, vx: Math.cos(ang) * 12.2, vz: Math.sin(ang) * 12.2, source: e.label, mesh, age: 0 });
    }
    this.spawnBurst(e.x, 1.15, e.z, col, 1.1, 0.28);
  }

  spawnBossHazard(e, tx, tz) {
    const safe = this.floor.walkableGrid.nearestWalkable(tx, tz, 0.6);
    const biome = this.floor.biome;
    if (biome === 'jungle') {
      // Toxic Venom Gas Cloud!
      const g = new THREE.Group();
      g.position.set(safe.x, 0.08, safe.z);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(2.15, 22), glowingMaterial(0x4cf59e, 0.34));
      pool.rotation.x = -Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.92, 2.18, 24), glowingMaterial(0x84ff66, 0.85));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
      g.add(pool, ring);
      this.vfxContainer.add(g);
      this.bossHazards.push({ kind: 'gas', x: safe.x, z: safe.z, r: 2.15, rem: 5.5, tick: 0.2, mesh: g, source: e.label });
      this.cb.onBanner?.('☣️ TOXIC VENOM CLOUD!', 1300);
    } else {
      // Armed Shock / Molten / Plasma Bomb with ticking countdown ring!
      const col = biome === 'alien' ? 0xc04dff : (biome === 'industrial' ? 0xff6b26 : 0xff3b5c);
      const g = new THREE.Group();
      g.position.set(safe.x, 0.06, safe.z);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), glowingMaterial(col));
      orb.position.y = 0.35;
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.15, 2.40, 24), glowingMaterial(col, 0.78));
      ring.rotation.x = -Math.PI / 2;
      const fill = new THREE.Mesh(new THREE.CircleGeometry(2.30, 22), glowingMaterial(col, 0.16));
      fill.rotation.x = -Math.PI / 2;
      g.add(orb, ring, fill);
      this.vfxContainer.add(g);
      soundEngine.play('alarm', 0.55);
      this.bossHazards.push({ kind: 'bomb', x: safe.x, z: safe.z, r: 2.40, rem: 1.35, maxRem: 1.35, color: col, orb, mesh: g, source: e.label });
      this.cb.onBanner?.(biome === 'industrial' ? '💣 MOLTEN BOMB ARMED!' : '💣 SHOCK BOMB ARMED!', 1200);
    }
  }

  updateBossHazards(dt) {
    for (const h of this.bossHazards) {
      h.rem -= dt;
      if (h.kind === 'bomb') {
        const pulse = 1 + Math.sin(this.floorTime * 22) * 0.25;
        if (h.orb) h.orb.scale.setScalar(pulse);
        if (h.rem <= 0) {
          h.done = true;
          this.vfxContainer.remove(h.mesh);
          soundEngine.play('fireLash', 1.0);
          this.cameraCtrl.triggerShake(0.35);
          this.spawnBurst(h.x, 0.8, h.z, h.color, 2.8, 0.48);
          this.spawnRipple(h.x, h.z, h.r + 0.8, h.color, 0.88);
          this.spawnScorchDecal(h.x, h.z, 1.45, 0x1a1414);
          if (this.lockerState.mode === 'none' && Math.hypot(this.player.x - h.x, this.player.z - h.z) <= h.r) {
            this.applyPlayerDamage(24, h.source);
          }
        }
      } else if (h.kind === 'gas') {
        h.tick -= dt;
        h.mesh.rotation.y += dt * 1.4;
        if (h.tick <= 0) {
          h.tick = 0.85;
          if (this.lockerState.mode === 'none' && Math.hypot(this.player.x - h.x, this.player.z - h.z) <= h.r) {
            this.applyPlayerDamage(12, `${h.source} Venom`);
          }
        }
        if (h.rem <= 0) {
          h.done = true;
          this.vfxContainer.remove(h.mesh);
        }
      }
    }
    this.bossHazards = this.bossHazards.filter(h => !h.done);
  }

  updateBullets(dt) {
    for (const b of this.bullets) {
      b.age += dt;
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.mesh.position.set(b.x, 1.05, b.z);
      if (this.lockerState.mode === 'none' && Math.hypot(b.x - this.player.x, b.z - this.player.z) <= 0.58) {
        b.done = true;
        this.vfxContainer.remove(b.mesh);
        this.applyPlayerDamage(18, b.source);
      } else if (b.age > 2.2 || this.floor.walkableGrid.overlapsAnyWall(b.x, b.z, 0.14)) {
        b.done = true;
        this.vfxContainer.remove(b.mesh);
      }
    }
    this.bullets = this.bullets.filter(b => !b.done);
  }

  applyPlayerDamage(amount, source) {
    if (!this.run || this.state !== 'PLAYING') return;
    let rem = amount;
    if (this.run.armor > 0) {
      const absorb = Math.min(this.run.armor, rem);
      this.run.armor -= absorb;
      rem -= absorb;
    }
    this.run.hp = Math.max(0, this.run.hp - rem);
    this.damageFlashRem = 0.35;
    this.cameraCtrl.triggerShake(0.28);
    soundEngine.play('hurt', 0.9);

    if (this.run.hp <= 0) {
      this.setPlayState('DOWNED');
      this.cb.onPlayerDowned?.({ source, floorIndex: this.run.floorIndex, replayCost: this.getReplayCost(), runCash: this.run.cash });
    } else if (this.run.hp <= this.run.maxHp * 0.40 && !this.lowHpPromptShown) {
      this.lowHpPromptShown = true;
      this.setPlayState('SHOP');
      this.cb.onLowHpOffer?.();
    }
    this.pushHUD(true);
  }

  isBlockedByFrontShield(e) {
    if (e.archonShieldActive) return true;
    if (!e.hasFrontShield || e.stunRemaining > 0.05 || e.frozenRem > 0.05) return false;
    const dx = this.player.x - e.x, dz = this.player.z - e.z, d = Math.hypot(dx, dz) || 1;
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    return ((dx / d) * fx + (dz / d) * fz) > 0.35;
  }

  damageEnemy(e, style = 'melee') {
    if (!e.alive) return;
    if (e.archonShieldActive) {
      soundEngine.play('shieldBlock', 0.9);
      this.cb.onBanner?.('⚡ DISABLE 2 DECK RELAYS TO DROP SHIELD!', 1600);
      return;
    }
    e.health -= 1;
    e.hitStaggerRem = 0.25;
    if (e.archetype === 'bossWarden') this.floorState.bossHp = Math.max(0, e.health);

    if (e.health <= 0) {
      this.eliminateEnemy(e, style);
    } else {
      soundEngine.play('strike', 0.9);
      this.spawnBurst(e.x, 1.0, e.z, 0xffd647, 1.4, 0.35);
      // Any surviving enemy immediately turns toward the attacker & goes high alert!
      e.yaw = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
      e.suspicion = 1.0;
      e.highAlertTimer = 10.0;
      e.investigateTarget = { x: this.player.x, z: this.player.z };
      setAlertBadgeState(e.rig.alertBadge, 'alert');

      // Boss immediately retaliates with biome hazard + counter-volley, then shifts to the farthest waypoint facing player!
      if (e.archetype === 'bossWarden') {
        e.bossEngaged = true;
        e.bossAttackCD = 1.9;
        this.triggerRedAlert(this.floorState.bossName, this.player.x, this.player.z);
        this.spawnBossHazard(e, e.x, e.z);
        this.fireBossSpreadVolley(e, 3);
        if (e.waypoints.length > 1) {
          let bestIdx = (e.wpIndex + 1) % e.waypoints.length;
          let bestDist = -1;
          for (let i = 0; i < e.waypoints.length; i++) {
            const wp = e.waypoints[i];
            const d = Math.hypot(wp.x - this.player.x, wp.z - this.player.z);
            if (d > bestDist) { bestDist = d; bestIdx = i; }
          }
          e.wpIndex = bestIdx;
          const dest = e.waypoints[bestIdx];
          e.x = dest.x; e.z = dest.z;
          e.yaw = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
          e.rig.root.position.set(e.x, 0, e.z);
          e.rig.root.rotation.y = e.yaw;
          this.spawnBurst(e.x, 1.1, e.z, 0xc04dff, 2.2, 0.45);
          this.cb.onBanner?.(`⚡ ${this.floorState.bossName.toUpperCase()} COUNTER-ATTACKED & SHIFTED! (${e.health}/${e.maxHealth} HP)`, 1800);
        }
      }
    }
  }

  eliminateEnemy(e, style = 'melee') {
    e.alive = false;
    if (e.visionMesh) e.visionMesh.visible = false;
    if (e.laserBeam) e.laserBeam.visible = false;
    setAlertBadgeState(e.rig.alertBadge, 'none');

    const stat = ENEMY_STATS[e.archetype] || ENEMY_STATS.patrolGuard;
    this.run.kos += 1;
    this.floorState.kos += 1;
    this.run.combo = Math.min(this.run.comboMax, this.run.combo + 0.5);
    this.run.comboTimer = this.hasPerk('comboMaster') ? 7.5 : 4.5;
    this.run.maxCombo = Math.max(this.run.maxCombo, this.run.combo);
    const cashVal = Math.round(stat.cash * this.run.combo * (this.hasPerk('coinMagnet') ? 1.2 : 1.0));
    this.run.xp += stat.xp;
    this.spawnCashOrbs(e.x, e.z, cashVal, e.archetype === 'bossWarden' ? 7 : 3);

    if (e.archetype === 'vipTarget') {
      this.missionCtrl.vipsEliminated += 1;
      this.cb.onBanner?.('🎯 VIP ELIMINATED! BOARD LIFT!', 2100);
    } else if (e.archetype === 'bossWarden') {
      this.floorState.bossDefeated = true;
      this.cb.onBanner?.(`🏆 ${this.floorState.bossName.toUpperCase()} DEFEATED!`, 2400);
    }

    // Elemental Death States vs Varied KO Slump Poses!
    if (style === 'shatter') {
      e.shattered = true;
      e.rig.root.visible = false;
    } else if (style === 'fire') {
      e.ashRem = 2.0; // Cremates to ash/embers in 2s!
      soundEngine.play('ashHiss', 0.85);
      e.rig.bodyPivot.rotation.x = Math.PI / 2;
      e.rig.bodyPivot.position.y = 0.22;
    } else if (style === 'magnetic') {
      // Gravity implosion collapse!
      e.rig.bodyPivot.scale.set(1.25, 0.25, 1.25);
      e.rig.bodyPivot.position.y = 0.14;
    } else {
      // Varied natural KO slump poses (never identical wooden blocks!)
      const pose = Math.floor(Math.random() * 3);
      e.rig.bodyPivot.position.y = 0.22;
      e.rig.bodyPivot.rotation.x = pose === 0 ? Math.PI / 2.1 : -Math.PI / 2.15;
      e.rig.bodyPivot.rotation.z = (pose - 1) * 0.42;
      e.rig.leftArm.rotation.z = -0.65;
      e.rig.rightArm.rotation.z = 0.55;
      e.rig.leftLeg.rotation.x = 0.35;
    }
  }

  checkExitLift(dt) {
    const done = this.missionCtrl.isObjectiveComplete();
    const lift = this.floor.exitLift;
    if (done && !this.exitUnlocked) {
      this.exitUnlocked = true;
      lift.sign.material = liftHeaderMaterial(true);
      soundEngine.play('hackComplete', 0.9);
      this.cb.onBanner?.('▲ EXIT LIFT OPEN!', 1800);
    }
    if (this.exitUnlocked) {
      lift.leftDoor.position.x += (-1.22 - lift.leftDoor.position.x) * Math.min(1, dt * 6);
      lift.rightDoor.position.x += (1.22 - lift.rightDoor.position.x) * Math.min(1, dt * 6);
      if (!this.transitioning && Math.hypot(this.player.x - this.floor.exit.x, this.player.z - this.floor.exit.z) <= 1.55) {
        this.transitioning = true;
        this.run.floorsCleared += 1;
        if (this.floorState.alerts === 0) {
          this.run.ghostFloors += 1;
          this.run.cash += 220;
          this.cb.onBanner?.('👻 GHOST BONUS +$220!', 1600);
        }
        if (this.run.floorIndex >= this.run.totalFloors) {
          this.setPlayState('FINISHED');
          this.cb.onRunFinished?.(true, null, this.run, false);
        } else {
          this.setPlayState('PERK');
          const pool = [...PERKS].filter(p => !this.run.perks.includes(p.id)).sort(() => Math.random() - 0.5).slice(0, 3);
          this.cb.onPerkOffer?.(this.run.floorIndex, pool);
        }
      }
    }
  }

  // =========================================================================
  // VISION RAYCASTING, ANIMATED SHADER RIPPLES & VFX CLEANUP
  // =========================================================================

  raycastSolidWalls(ox, oz, dx, dz, maxDist) {
    let best = maxDist;
    for (const w of this.floor.walls) {
      if (w.active === false || !w.blocksVision) continue;
      let tmin = 0, tmax = best;
      if (Math.abs(dx) < 1e-6) { if (ox < w.minX || ox > w.maxX) continue; }
      else {
        let t1 = (w.minX - ox) / dx, t2 = (w.maxX - ox) / dx;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dz) < 1e-6) { if (oz < w.minZ || oz > w.maxZ) continue; }
      else {
        let t1 = (w.minZ - oz) / dz, t2 = (w.maxZ - oz) / dz;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmin > 0 && tmin < best) best = tmin;
    }
    return best;
  }

  updateClippedVisionVisual(e, effRange) {
    if (e.laserBeam) {
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
      const hit = this.raycastSolidWalls(e.x, e.z, fx, fz, effRange);
      e.laserBeam.scale.set(1, Math.max(0.2, hit), 1);
      e.laserBeam.position.set(0, 1.0, -hit / 2);
      return;
    }
    if (!e.visionGeo) return;
    if (e.visionMat?.uniforms?.uRange) e.visionMat.uniforms.uRange.value = effRange;
    const pos = e.visionGeo.attributes.position, arr = pos.array;
    arr[0] = 0; arr[1] = 0.06; arr[2] = 0;
    const cosY = Math.cos(e.yaw), sinY = Math.sin(e.yaw);
    for (let i = 0; i <= CONE_SEGMENTS; i++) {
      const localA = -e.halfAngle + (2 * e.halfAngle) * (i / CONE_SEGMENTS);
      const lx = Math.sin(localA), lz = -Math.cos(localA);
      const wx = lx * cosY + lz * sinY, wz = -lx * sinY + lz * cosY;
      const hit = this.raycastSolidWalls(e.x, e.z, wx, wz, effRange);
      const idx = (i + 1) * 3;
      arr[idx] = lx * hit; arr[idx + 1] = 0.06; arr[idx + 2] = lz * hit;
    }
    pos.needsUpdate = true;
  }

  checkPointInVision(e, px, pz, range) {
    const dx = px - e.x, dz = pz - e.z, d = Math.hypot(dx, dz);
    if (d > range || d < 0.01) return false;
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    if ((dx / d) * fx + (dz / d) * fz < Math.cos(e.halfAngle)) return false;
    return d <= this.raycastSolidWalls(e.x, e.z, dx / d, dz / d, range) + 0.05;
  }

  checkPlayerInVision(e, range) {
    if (this.isStealthed || this.lockerState.mode === 'inside') return false;
    return this.checkPointInVision(e, this.player.x, this.player.z, range);
  }

  updateConeColor(e) {
    if (!e.visionMat?.uniforms?.uColor) return;
    if (e.suspicion > 0.65 || this.redAlertRem > 0.01) e.visionMat.uniforms.uColor.value.setHex(0xff3b5c);
    else if (e.suspicion > 0.15 || e.highAlertTimer > 0.01) e.visionMat.uniforms.uColor.value.setHex(0xff9f43);
    else e.visionMat.uniforms.uColor.value.setHex(this.floor.biome === 'alien' ? 0x38f2ff : 0xffe566);
  }

  spawnCashOrbs(cx, cz, total, count) {
    const each = Math.max(20, Math.round(total / Math.max(1, count)));
    const mat = cashBillStackMaterial();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const safe = this.floor.walkableGrid.nearestWalkable(cx + Math.cos(a) * 0.9, cz + Math.sin(a) * 0.9, 0.35);
      const mesh = new THREE.Mesh(makeBeveledBoxGeo(0.46, 0.15, 0.25, 0.03), mat);
      mesh.position.set(safe.x, 0.24, safe.z);
      this.vfxContainer.add(mesh);
      this.cashOrbs.push({ mesh, x: safe.x, z: safe.z, value: each, collected: false });
    }
  }

  updateCashOrbs(dt) {
    const magnetR = this.hasPerk('coinMagnet') ? 4.8 : 2.1;
    for (const o of this.cashOrbs) {
      if (o.collected) continue;
      o.mesh.rotation.y += dt * 3.0;
      const dx = this.player.x - o.x, dz = this.player.z - o.z, d = Math.hypot(dx, dz);
      if (d <= magnetR) {
        o.x += (dx / Math.max(0.05, d)) * 10 * dt;
        o.z += (dz / Math.max(0.05, d)) * 10 * dt;
        o.mesh.position.set(o.x, 0.28, o.z);
      }
      if (d <= 0.85) {
        o.collected = true;
        this.vfxContainer.remove(o.mesh);
        this.run.cash += o.value;
        soundEngine.play('coin', 0.65);
      }
    }
    this.cashOrbs = this.cashOrbs.filter(o => !o.collected);
  }

  spawnBurst(x, y, z, color, radius, dur) {
    const mat = glowingMaterial(color, 0.62);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.42, 10, 10), mat);
    mesh.position.set(x, y, z);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur, startOp: 0.62, scaleTo: 2.2 });
  }

  spawnSlashArc(x, z, yaw, color, scale = 1.4) {
    const mat = glowingMaterial(color, 0.92);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.07, 8, 20, Math.PI * 1.15), mat);
    mesh.position.set(x, 0.92, z);
    mesh.rotation.set(Math.PI / 2.2, yaw, 0.2);
    mesh.scale.setScalar(scale * 0.55);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.22, startOp: 0.92, scaleTo: scale * 1.35, spinY: 6.5 });
  }

  // Animated Shader Ripple (Replaces static ground rings!)
  spawnRipple(x, z, maxR, color, opacity = 0.72) {
    const { mesh, mat } = makeAnimatedRippleMesh(color, maxR, opacity);
    mesh.position.set(x, 0.045, z);
    this.vfxContainer.add(mesh);
    this.ripples.push({ mesh, mat, age: 0, dur: 0.68 });
  }

  updateRipples(dt) {
    for (const r of this.ripples) {
      r.age += dt;
      const t = Math.min(1, r.age / r.dur);
      r.mat.uniforms.uProgress.value = t;
      if (t >= 1) this.vfxContainer.remove(r.mesh);
    }
    this.ripples = this.ripples.filter(r => r.age < r.dur);
  }

  updateDecals(dt) {
    for (const d of this.decals) {
      d.age += dt;
      if (d.age > d.dur * 0.7) d.mat.opacity = 0.72 * (1 - (d.age - d.dur * 0.7) / (d.dur * 0.3));
      if (d.age >= d.dur) this.vfxContainer.remove(d.mesh);
    }
    this.decals = this.decals.filter(d => d.age < d.dur);
  }

  updateVFX(dt) {
    for (const v of this.vfx) {
      v.age += dt;
      const t = Math.min(1, v.age / v.dur);
      if (v.scaleTo !== 1.0) v.mesh.scale.setScalar(1 + (v.scaleTo - 1) * t);
      if (v.spinY) v.mesh.rotation.z += v.spinY * dt;
      v.mat.opacity = v.startOp * (1 - t);
      if (t >= 1) this.vfxContainer.remove(v.mesh);
    }
    this.vfx = this.vfx.filter(v => v.age < v.dur);
  }

  updateShards(dt) {
    for (const s of this.shards) {
      s.age += dt;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.06, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rot * dt;
      s.mesh.rotation.y += s.rot * dt;
      if (s.age >= s.dur) this.vfxContainer.remove(s.mesh);
    }
    this.shards = this.shards.filter(s => s.age < s.dur);
  }

  hasLOS(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, dist = Math.hypot(dx, dz);
    if (dist < 0.01) return true;
    return this.raycastSolidWalls(ax, az, dx / dist, dz / dist, dist) >= dist - 0.05;
  }

  distPointSeg(px, pz, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    if (l2 < 0.0001) return Math.hypot(px - ax, pz - az);
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
    return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
  }

  lerpAngle(a, b, t) {
    return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  }

  pushHUD(force) {
    if (!this.run || !this.floor) return;
    this.cb.onHUD?.({
      state: this.state,
      inputLocked: this.inputLocked,
      floorHeader: `FLOOR ${this.run.floorIndex}/${this.run.totalFloors} - ${this.floor.zone.name}`,
      contractName: this.floor.contract.name,
      cash: this.run.cash,
      hp: this.run.hp,
      maxHp: this.run.maxHp,
      armor: this.run.armor,
      maxArmor: this.run.maxArmor,
      combo: this.run.combo,
      comboRatio: this.run.comboTimer / Math.max(0.1, this.run.comboMax),
      objectiveText: this.missionCtrl.objectiveText(),
      objectiveDone: this.missionCtrl.isObjectiveComplete(),
      isGhostHeist: this.missionCtrl.isGhostHeist,
      speedTimerRem: this.missionCtrl.speedTimerRem,
      discoveredCode: this.missionCtrl.discoveredCode,
      freedHostages: this.missionCtrl.freedHostageCount,
      element: this.loadout.element,
      weapon: this.loadout.weapon,
      weaponCDRem: this.weaponCD,
      skillRem: this.skillCDRem,
      skillTotal: this.skillCDTotal,
      skillAiming: this.skillAim.active,
      skillCancelled: this.skillAim.cancelled,
      suspicion: this.floorState.suspicion,
      redAlertRem: this.redAlertRem,
      bodyAlertRem: this.bodyAlertRem,
      bodyAlertMax: this.bodyAlertMax,
      bodyAlertLabel: this.bodyAlertLabel,
      damageFlashRem: this.damageFlashRem,
      isHacking: this.floorState.isHacking,
      hackProgress: this.floorState.hackProgress,
      interactLabel: this.floorState.interactLabel,
      lockerInside: this.lockerState.mode === 'inside',
      inBush: this.floorState.inBush,
      lowGrav: this.player.lowGrav,
      lowHpAvailable: this.run.hp > 0 && this.run.hp <= this.run.maxHp * 0.45,
      bossHp: this.floorState.bossHp,
      bossMaxHp: this.floorState.bossMaxHp,
      bossName: this.floorState.bossName,
      blackoutRem: this.blackoutRem
    }, force);
  }
}
