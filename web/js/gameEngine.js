import * as THREE from '../vendor/three.module.min.js';
import { ENEMY_STATS, PERKS, getBiomeEnemyLabel } from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { makeNinjaRig, setAlertBadgeState, setNinjaExpression } from './clayCharacters.js';
import { CameraController } from './cameraController.js';
import { generateFloor, CONE_SEGMENTS } from './levelGenerator.js';
import { MissionController } from './missionController.js';
import { makeBeveledBoxGeo, makeEmissiveHaloSprite } from './sculptedMeshes.js';
import {
  glowingMaterial,
  iceCrystalMaterial,
  computerScreenMaterial,
  fuseWarningSignMaterial,
  liftHeaderMaterial,
  makeFloatingLabel,
  cashBillStackMaterial,
  clayMaterial
} from './textures.js';

const PLAYER_RADIUS = 0.52;

export class GameEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 24, 58);

    this.cameraCtrl = new CameraController(window.innerWidth / Math.max(1, window.innerHeight));
    this.cameraCtrl.onOffsetChange = (isOffset) => this.cb.onRecenterVisible?.(isOffset);
    this.missionCtrl = new MissionController(this);

    // TRUE NOCTURNAL STEALTH LIGHTING (Cool navy shadows, directional moon/overhead key, rim player pool!)
    this.ambientLight = new THREE.AmbientLight(0x637fa8, 0.85);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x8bb6ed, 0x162033, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xd2e4ff, 1.55);
    this.sunLight.position.set(12, 24, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const sc = 22;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0012;
    this.scene.add(this.sunLight);

    // Subtle player rim/spot pool light so dark silhouettes pop cleanly against dark floors!
    this.fillLight = new THREE.PointLight(0x38e8ff, 3.0, 13.0, 1.5);
    this.fillLight.position.set(0, 3.8, 0);
    this.scene.add(this.fillLight);

    // Red emergency alarm light
    this.alarmLight = new THREE.PointLight(0xff1e33, 0, 52, 1.2);
    this.alarmLight.position.set(0, 14, 0);
    this.scene.add(this.alarmLight);

    this.floorContainer = new THREE.Group();
    this.vfxContainer = new THREE.Group();
    this.scene.add(this.floorContainer, this.vfxContainer);

    this.phase = 'idle'; // 'idle' | 'briefing' | 'playing' | 'miniGame' | 'paused' | 'perk' | 'lowHpShop' | 'downed' | 'finished'
    this.run = null;
    this.loadout = null;
    this.contract = null;
    this.floor = null;
    this.ninja = null;
    this.player = { x: 0, z: 0, yaw: 0, walkPhase: 0, crouch: false, lowGrav: false };
    this.input = { dx: 0, dy: 0, held: false, crouchKey: false, wasHeld: false };

    // Hold-to-Aim 0.3x Slow-Motion Manual Skill State!
    this.skillAim = {
      active: false,
      cancelled: false,
      dirX: 0,
      dirZ: -1,
      yaw: 0,
      liftedEnemy: null,
      visualGroup: null
    };
    this.skillCDRem = 0;
    this.skillCDTotal = 5.5;

    this.vfx = [];
    this.shards = [];
    this.cashOrbs = [];
    this.bullets = [];
    this.footprints = []; // Scent trail for Elite Trackers!
    this.footprintTimer = 0;
    this.lastTime = 0;
    this.floorTime = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cameraCtrl.resize(w, h);
  }

  setJoystick(dx, dy, held) {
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

  // MARK: - Contract Lifecycle & 3-Second Tactical Briefing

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
    if (this.phase === 'briefing') {
      this.cameraCtrl.skipBriefingSweep();
      this.phase = 'playing';
      this.pushHUD(true);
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
    this.cb.onBanner?.('🩹 BANDAGE APPLIED (+55 HP)');
    this.pushHUD(true);
  }

  applyProtectiveGear() {
    if (!this.run) return;
    this.run.armor = this.run.maxArmor;
    soundEngine.play('gearEquip', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x38e8ff, 1.4, 0.42);
    this.cb.onBanner?.('🛡️ PROTECTIVE GEAR EQUIPPED (+50 ARMOR)');
    this.pushHUD(true);
  }

  resumeFromModal() {
    if (!this.run || !this.floor) return;
    this.input.dx = 0; this.input.dy = 0; this.input.held = false;
    this.phase = 'playing';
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
    this.cb.onBanner?.(`🔄 FLOOR ${this.run.floorIndex} REPLAY · PROGRESS KEPT!`);
  }

  forfeitContract(source) {
    if (!this.run) return;
    this.phase = 'finished';
    this.run.cash = 0; this.run.xp = 0; this.run.floorsCleared = 0;
    this.cb.onRunFinished?.(false, `Eliminated by ${source} — contract forfeited ($0)`, this.run, true);
  }

  loadFloor(index, isReplay = false) {
    this.floorContainer.clear();
    this.vfxContainer.clear();
    this.vfx = [];
    this.shards = [];
    this.cashOrbs = [];
    this.bullets = [];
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
    const cleanSpawn = this.pushOutOfWalls(this.floor.spawn.x, this.floor.spawn.z, PLAYER_RADIUS);
    this.player = { x: cleanSpawn.x, z: cleanSpawn.z, yaw: 0, walkPhase: 0, crouch: true, lowGrav: false };
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.floorContainer.add(this.ninja.root);

    // Nocturnal Biome Atmosphere & Lighting
    const c = this.floor.contract;
    this.scene.background.setHex(c.bgHex);
    this.scene.fog.color.setHex(c.bgHex);
    this.ambientLight.color.setHex(c.ambientHex);
    this.ambientLight.intensity = c.biome === 'alien' ? 0.92 : 0.85;
    this.hemiLight.intensity = 0.72;
    this.sunLight.color.setHex(c.sunHex);
    this.sunLight.intensity = c.biome === 'alien' ? 1.42 : 1.55;
    this.fillLight.color.setHex(this.loadout.element.hex);
    this.alarmLight.intensity = 0;

    this.cameraCtrl.configureForFloor(this.player, this.floor.width * 0.5, this.floor.depth * 0.5, !isReplay);

    this.floorTime = 0;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashDuration = 0.16;
    this.dashStart = { x: 0, z: 0 };
    this.dashEnd = { x: 0, z: 0 };
    this.dashTarget = null;
    this.autoStrikeCD = 0;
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
    this.gasTickCD = 0;
    this.damageFlashRem = 0;
    this.lowHpPromptShown = (this.run.hp <= this.run.maxHp * 0.40);
    this.footstepTimer = 0;
    this.hackTickTimer = 0;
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
      interactLabel: '💻 HACKING',
      bossHp: 0,
      bossMaxHp: 0,
      bossName: c.bossName,
      highAlertActive: false
    };

    const boss = this.floor.enemies.find(e => e.archetype === 'bossWarden');
    if (boss) {
      this.floorState.bossHp = boss.health;
      this.floorState.bossMaxHp = boss.maxHealth;
      this.floorState.bossName = c.bossName;
      boss.attackCycle = 0;
    }

    for (const e of this.floor.enemies) this.updateClippedVisionVisual(e, e.visionRange);

    // Trigger 3-second Animated Floor Briefing Interval (unless quick replay)!
    this.phase = isReplay ? 'playing' : 'briefing';
    this.cb.onMissionBrief?.({
      floorIndex: index,
      totalFloors: this.run.totalFloors,
      contractName: c.name,
      biome: c.biome,
      zoneName: this.floor.zone.name,
      title: `FLOOR ${index}/5 · ${this.floor.zone.name}`,
      brief: this.floor.missionBrief,
      checklist: this.floor.checklist,
      objective: this.floor.objective,
      isReplay
    });
    this.pushHUD(true);
  }

  get isStealthed() {
    if (this.floorState.inBush && this.player.crouch) return true;
    if (this.smokePos && this.smokeRem > 0.01) {
      if (Math.hypot(this.player.x - this.smokePos.x, this.player.z - this.smokePos.z) <= 1.95) return true;
    }
    return false;
  }

  // MARK: - Hold-to-Aim 0.3x Slow-Motion Manual Elemental Skills!

  beginSkillAim() {
    if (this.phase !== 'playing' || !this.floor || this.skillCDRem > 0.01 || this.lockerState.mode !== 'none') return false;
    if (this.missionCtrl.isGhostHeist) {
      soundEngine.play('shieldBlock', 0.5);
      this.cb.onBanner?.('👻 GHOST HEIST: SKILLS & ATTACKS DISABLED!', 1600);
      return false;
    }
    this.skillAim.active = true;
    this.skillAim.cancelled = false;
    // Default aim along ninja's facing direction
    this.skillAim.yaw = this.player.yaw;
    this.skillAim.dirX = -Math.sin(this.player.yaw);
    this.skillAim.dirZ = -Math.cos(this.player.yaw);
    this.buildSkillAimVisual();
    this.updateMagneticLiftPreview();
    soundEngine.play('uiTap', 0.7);
    return true;
  }

  updateSkillAimVector(nx, ny, distFromCenter) {
    if (!this.skillAim.active) return;
    // Dragging back near center (< 16px) marks CANCEL cleanly!
    if (distFromCenter < 14) {
      this.skillAim.cancelled = true;
      if (this.skillAim.visualGroup) this.skillAim.visualGroup.visible = false;
      this.releaseLiftedEnemy(false);
      return;
    }
    this.skillAim.cancelled = false;
    const worldDir = this.cameraCtrl.worldMoveDir(nx, ny);
    if (worldDir.mag > 0.05) {
      this.skillAim.dirX = worldDir.x / worldDir.mag;
      this.skillAim.dirZ = worldDir.z / worldDir.mag;
      this.skillAim.yaw = Math.atan2(-this.skillAim.dirX, -this.skillAim.dirZ);
    }
    if (this.skillAim.visualGroup) {
      this.skillAim.visualGroup.visible = true;
      this.skillAim.visualGroup.position.set(this.player.x, 0.09, this.player.z);
      this.skillAim.visualGroup.rotation.y = this.skillAim.yaw;
    }
    this.updateMagneticLiftPreview();
  }

  cancelSkillAim() {
    this.releaseLiftedEnemy(false);
    if (this.skillAim.visualGroup) {
      this.vfxContainer.remove(this.skillAim.visualGroup);
      this.skillAim.visualGroup = null;
    }
    this.skillAim.active = false;
    this.skillAim.cancelled = false;
  }

  releaseSkillAim() {
    if (!this.skillAim.active) return;
    const cancelled = this.skillAim.cancelled;
    const dx = this.skillAim.dirX, dz = this.skillAim.dirZ, yaw = this.skillAim.yaw;
    const lifted = this.skillAim.liftedEnemy;
    this.skillAim.liftedEnemy = null;
    if (this.skillAim.visualGroup) {
      this.vfxContainer.remove(this.skillAim.visualGroup);
      this.skillAim.visualGroup = null;
    }
    this.skillAim.active = false;
    this.skillAim.cancelled = false;
    if (cancelled) {
      if (lifted) { lifted.lifted = false; lifted.rig.root.position.y = lifted.y || 0; }
      return;
    }
    this.executeAimedElementSkill(dx, dz, yaw, lifted);
  }

  buildSkillAimVisual() {
    if (this.skillAim.visualGroup) this.vfxContainer.remove(this.skillAim.visualGroup);
    const elem = this.loadout.element;
    const range = elem.range * (this.hasPerk('extendedReach') ? 1.22 : 1.0);
    const g = new THREE.Group();
    g.position.set(this.player.x, 0.09, this.player.z);
    g.rotation.y = this.skillAim.yaw;

    // Glowing directional trajectory cone + target reticle!
    const arcGeo = new THREE.RingGeometry(0.45, range, 20, 1, -elem.arcHalfAngle - Math.PI / 2, elem.arcHalfAngle * 2);
    const arcMesh = new THREE.Mesh(arcGeo, glowingMaterial(elem.hex, 0.30));
    arcMesh.rotation.x = -Math.PI / 2;
    arcMesh.rotation.z = Math.PI;

    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, range), glowingMaterial(elem.glowHex, 0.85));
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, -range / 2);

    const tip = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 20), glowingMaterial(elem.glowHex, 0.92));
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(0, 0.03, -range * 0.88);

    g.add(arcMesh, line, tip);
    this.vfxContainer.add(g);
    this.skillAim.visualGroup = g;
  }

  // Magnetic Element: While holding skill button, suspend aimed guard mid-air in a spinning gravity vortex!
  updateMagneticLiftPreview() {
    if (this.loadout.element.id !== 'magnetic' || !this.floor) return;
    const range = this.loadout.element.range * (this.hasPerk('extendedReach') ? 1.22 : 1.0);
    const target = this.findEnemyInAimCone(this.skillAim.dirX, this.skillAim.dirZ, range, 0.52);
    if (this.skillAim.liftedEnemy && this.skillAim.liftedEnemy !== target) {
      this.skillAim.liftedEnemy.lifted = false;
      this.skillAim.liftedEnemy.rig.root.position.y = this.skillAim.liftedEnemy.y || 0;
    }
    this.skillAim.liftedEnemy = target;
    if (target && !target.lifted) {
      target.lifted = true;
      soundEngine.play('magLift', 0.95);
    }
  }

  releaseLiftedEnemy(slam = false) {
    const e = this.skillAim.liftedEnemy;
    if (!e) return;
    e.lifted = false;
    e.rig.root.position.y = e.y || 0;
    this.skillAim.liftedEnemy = null;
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
    const range = elem.range * (this.hasPerk('extendedReach') ? 1.22 : 1.0);
    this.skillCDTotal = elem.cooldown * (this.hasPerk('quickCooldown') ? 0.72 : 1.0);
    this.skillCDRem = this.skillCDTotal;
    this.player.yaw = yaw;
    this.ninja.root.rotation.y = yaw;

    // 1. FIRE: INCINERATE / FLAME LASH (Sweeping fiery arc + 2s Ash Body Disposal!)
    if (elem.id === 'fire') {
      soundEngine.play('fireLash', 1.0);
      this.cameraCtrl.triggerShake(0.24);
      this.spawnSlashArc(this.player.x + dirX * 1.4, this.player.z + dirZ * 1.4, yaw, 0xff5226, 2.2);
      for (let i = 1; i <= 4; i++) {
        this.spawnBurst(this.player.x + dirX * (i * 1.25), 0.9, this.player.z + dirZ * (i * 1.25), 0xff6b26, 1.35, 0.36);
      }
      let hits = 0;
      for (const e of this.floor.enemies) {
        if (!e.alive) continue;
        const dx = e.x - this.player.x, dz = e.z - this.player.z;
        const d = Math.hypot(dx, dz);
        if (d <= range && ((dx / Math.max(0.01, d)) * dirX + (dz / Math.max(0.01, d)) * dirZ) >= Math.cos(elem.arcHalfAngle)) {
          if (this.isBlockedByFrontShield(e)) {
            soundEngine.play('shieldBlock', 0.85);
            continue;
          }
          this.damageEnemy(e, 'fire');
          hits += 1;
        }
      }
      this.cb.onBanner?.(hits > 0 ? '🔥 FLAME LASH! ASH BODY DISPOSAL!' : '🔥 FLAME LASH!', 1500);
      return;
    }

    // 2. ICE: FROST PRISON (Encases enemy in faceted crystal block; strike to SHATTER! Freezes Cryo Steam into cover!)
    if (elem.id === 'ice') {
      soundEngine.play('icePrison', 1.0);
      const endX = this.player.x + dirX * range, endZ = this.player.z + dirZ * range;
      this.spawnStreak(this.player.x, 1.0, this.player.z, endX, 0.9, endZ, 0x4de8ff);

      // Freeze Contract 5 cryo-pod steam leaks into temporary solid cover!
      for (const sv of this.floor.steamVents) {
        const dx = sv.x - this.player.x, dz = sv.z - this.player.z;
        const d = Math.hypot(dx, dz);
        if (d <= range && ((dx / Math.max(0.01, d)) * dirX + (dz / Math.max(0.01, d)) * dirZ) >= 0.72) {
          sv.frozenRem = 9.0;
          sv.iceBlock.visible = true;
          sv.steamCloud.visible = false;
          sv.wallCol.active = true;
          this.spawnBurst(sv.x, 1.0, sv.z, 0x7df3ff, 1.6, 0.4);
          this.cb.onBanner?.('❄️ CRYO STEAM FROZEN INTO SOLID COVER (9s)!', 1800);
        }
      }

      const tgt = this.findEnemyInAimCone(dirX, dirZ, range, 0.48);
      if (tgt) {
        if (this.isBlockedByFrontShield(tgt)) {
          soundEngine.play('shieldBlock', 0.85);
          this.cb.onBanner?.('🛡️ BLOCKED BY FRONT SHIELD! FLANK FIRST!', 1400);
          return;
        }
        this.freezeEnemyInIceBlock(tgt, 6.5);
        this.cb.onBanner?.('❄️ FROST PRISON! STRIKE TO SHATTER!', 1700);
      } else {
        this.cb.onBanner?.('❄️ FROST PRISON CAST', 1100);
      }
      return;
    }

    // 3. MAGNETIC: TELEKINETIC LIFT & GROUND SLAM SHOCKWAVE (Crushes Shields & Carapace Brutes!)
    if (elem.id === 'magnetic') {
      const tgt = preLiftedEnemy || this.findEnemyInAimCone(dirX, dirZ, range, 0.55);
      if (tgt && tgt.alive) {
        tgt.lifted = false;
        const slamX = this.player.x + dirX * Math.min(range * 0.78, Math.hypot(tgt.x - this.player.x, tgt.z - this.player.z) + 1.2);
        const slamZ = this.player.z + dirZ * Math.min(range * 0.78, Math.hypot(tgt.x - this.player.x, tgt.z - this.player.z) + 1.2);
        const safe = this.pushOutOfWalls(slamX, slamZ, 0.55);
        tgt.x = safe.x; tgt.z = safe.z;
        tgt.rig.root.position.set(safe.x, 0, safe.z);

        soundEngine.play('magSlam', 1.0);
        this.cameraCtrl.triggerShake(0.42);
        this.spawnBurst(safe.x, 0.6, safe.z, 0xb86bff, 3.0, 0.46);
        this.spawnRipple(safe.x, safe.z, 4.2, 0xd49eff);

        // Crushes target (bypasses front shields & Carapace Brutes!) + shockwaves nearby guards!
        this.damageEnemy(tgt, 'magnetic');
        for (const other of this.floor.enemies) {
          if (other !== tgt && other.alive && Math.hypot(other.x - safe.x, other.z - safe.z) <= 3.8) {
            other.stunRemaining = Math.max(other.stunRemaining, 4.2);
            setAlertBadgeState(other.rig.alertBadge, 'stunned');
            this.spawnBurst(other.x, 0.9, other.z, 0xb86bff, 1.0, 0.3);
          }
        }
        this.cb.onBanner?.('🧲 TELEKINETIC SLAM! SHOCKWAVE IMPACT!', 1800);
      } else {
        soundEngine.play('magSlam', 0.65);
        this.spawnRipple(this.player.x + dirX * 2.5, this.player.z + dirZ * 2.5, 3.0, 0xb86bff);
      }
      return;
    }

    // 4. THUNDER: CHAIN ARC (Jumps across enemies, fuse boxes, metal/alloy grates, & alien energy pylons!)
    if (elem.id === 'thunder') {
      soundEngine.play('thunderChain', 1.0);
      this.cameraCtrl.triggerShake(0.28);
      const startX = this.player.x, startZ = this.player.z;
      const hitSet = new Set();
      const nodes = [];

      // Seed chain with aimed target or nearest pylon/fuse box in cone
      const firstEnemy = this.findEnemyInAimCone(dirX, dirZ, range, 0.50);
      if (firstEnemy) {
        nodes.push({ x: firstEnemy.x, z: firstEnemy.z, enemy: firstEnemy });
        hitSet.add(firstEnemy.id);
      } else {
        nodes.push({ x: startX + dirX * Math.min(range, 4.2), z: startZ + dirZ * Math.min(range, 4.2) });
      }
      this.spawnStreak(startX, 1.0, startZ, nodes[0].x, 1.0, nodes[0].z, 0xffe033);

      // Conduct across hovering alien energy pylons & fuse boxes!
      for (const p of this.floor.energyPylons) {
        if (Math.hypot(p.x - nodes[0].x, p.z - nodes[0].z) <= 5.5) {
          this.spawnStreak(nodes[0].x, 1.2, nodes[0].z, p.x, 1.35, p.z, 0x4dff88);
          this.spawnBurst(p.x, 1.35, p.z, 0xffe033, 2.2, 0.4);
          nodes.push({ x: p.x, z: p.z });
        }
      }
      for (const f of this.floor.fuseBoxes) {
        if (!f.triggered && Math.hypot(f.x - nodes[0].x, f.z - nodes[0].z) <= 5.0) {
          this.spawnStreak(nodes[0].x, 1.0, nodes[0].z, f.x, 1.0, f.z, 0xffe033);
          this.activateFuseBox(f);
        }
      }

      // Chain-jump lightning to all enemies within 4.8m of any energized node (or standing on metal grates!)
      let stunned = 0;
      for (const origin of nodes) {
        for (const e of this.floor.enemies) {
          if (!e.alive) continue;
          const onMetal = this.floor.metalGrates.some(g => e.x >= g.minX && e.x <= g.maxX && e.z >= g.minZ && e.z <= g.maxZ);
          const jumpRad = onMetal ? 6.5 : 4.8;
          if (Math.hypot(e.x - origin.x, e.z - origin.z) <= jumpRad) {
            this.spawnStreak(origin.x, 1.0, origin.z, e.x, 1.0, e.z, 0xffe033);
            this.spawnBurst(e.x, 1.0, e.z, 0xffe033, 1.3, 0.35);
            if (e === firstEnemy && e.archetype !== 'bossWarden' && !this.isBlockedByFrontShield(e)) {
              this.damageEnemy(e, 'thunder');
            } else {
              e.stunRemaining = Math.max(e.stunRemaining, 4.5);
              setAlertBadgeState(e.rig.alertBadge, 'stunned');
            }
            stunned += 1;
          }
        }
      }
      this.cb.onBanner?.(stunned >= 2 ? `⚡ CHAIN ARC! ${stunned} TARGETS ELECTROCUTED!` : '⚡ CHAIN ARC DISCHARGED!', 1700);
    }
  }

  freezeEnemyInIceBlock(e, duration = 6.5) {
    e.frozenRemaining = Math.max(e.frozenRemaining, duration);
    e.stunRemaining = Math.max(e.stunRemaining, duration);
    setAlertBadgeState(e.rig.alertBadge, 'frozen');
    if (e.frozenBlock) e.rig.root.remove(e.frozenBlock);
    const block = new THREE.Mesh(makeBeveledBoxGeo(1.12, 1.85, 1.12, 0.14), iceCrystalMaterial(0x7df3ff));
    block.position.y = 0.94;
    e.rig.root.add(block);
    e.frozenBlock = block;
    this.spawnBurst(e.x, 0.95, e.z, 0x7df3ff, 1.5, 0.35);
  }

  shatterFrozenEnemy(e) {
    if (e.frozenBlock) { e.rig.root.remove(e.frozenBlock); e.frozenBlock = null; }
    e.frozenRemaining = 0;
    soundEngine.play('iceShatter', 1.0);
    this.cameraCtrl.triggerShake(0.32);
    const shardMat = iceCrystalMaterial(0xbae6fd);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), shardMat);
      m.position.set(e.x, 0.9 + Math.random() * 0.5, e.z);
      this.vfxContainer.add(m);
      this.shards.push({
        mesh: m,
        vx: Math.cos(a) * (3.5 + Math.random() * 3.5),
        vy: 3.2 + Math.random() * 3.0,
        vz: Math.sin(a) * (3.5 + Math.random() * 3.5),
        rot: (Math.random() - 0.5) * 18,
        age: 0,
        dur: 0.72
      });
    }
    this.damageEnemy(e, 'iceShatter');
    this.cb.onBanner?.('❄️ SHATTERED TO ICE SHARDS! NO CORPSE LEFT!', 1600);
  }

  isBlockedByFrontShield(e) {
    if (e.archetype !== 'shieldGuard' && e.archetype !== 'bossWarden') return false;
    if (e.stunRemaining > 0.01 || e.frozenRemaining > 0.01) return false;
    // Archon Commander dome blocks ALL angles until both Deck Power Relays are disabled!
    if (e.archetype === 'bossWarden' && e.rig.isArchonDome && this.missionCtrl.relaysDisabled < (this.floor.objective.targetRelays || 2)) {
      return true;
    }
    const dx = this.player.x - e.x, dz = this.player.z - e.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    return ((dx / d) * fx + (dz / d) * fz) > 0.20;
  }

  // MARK: - Main 60fps Loop (With 0.3x Slow-Motion Bullet Time While Aiming!)

  loop(now) {
    requestAnimationFrame(this.loop);
    const rawDt = this.lastTime ? Math.min(0.05, (now - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = now;

    if (this.floor) {
      if (this.phase === 'briefing') {
        this.cameraCtrl.update(rawDt, this.player, false);
        if (this.cameraCtrl.briefingTimer <= 0.01) {
          this.phase = 'playing';
          this.cb.onBriefingComplete?.();
          this.pushHUD(true);
        }
      } else if (this.phase === 'playing' && !this.transitioning) {
        const timeScale = this.skillAim.active ? 0.30 : 1.0;
        this.step(rawDt * timeScale, rawDt);
      }
      this.renderer.render(this.scene, this.cameraCtrl.camera);
    }
  }

  step(dt, rawDt) {
    this.floorTime += dt;
    if (this.autoStrikeCD > 0) this.autoStrikeCD = Math.max(0, this.autoStrikeCD - dt);
    if (this.skillCDRem > 0) this.skillCDRem = Math.max(0, this.skillCDRem - dt);
    if (this.ventCD > 0) this.ventCD = Math.max(0, this.ventCD - dt);
    if (this.lockerExitCD > 0) this.lockerExitCD = Math.max(0, this.lockerExitCD - dt);
    if (this.laserHitCD > 0) this.laserHitCD = Math.max(0, this.laserHitCD - dt);
    if (this.gasTickCD > 0) this.gasTickCD = Math.max(0, this.gasTickCD - dt);
    if (this.damageFlashRem > 0) this.damageFlashRem = Math.max(0, this.damageFlashRem - rawDt);
    if (this.smokeCD > 0) this.smokeCD = Math.max(0, this.smokeCD - dt);

    if (this.smokeRem > 0) {
      this.smokeRem = Math.max(0, this.smokeRem - dt);
      if (this.smokeRem <= 0.01) this.smokePos = null;
    }
    if (this.blackoutRem > 0) {
      this.blackoutRem = Math.max(0, this.blackoutRem - dt);
      if (this.blackoutRem <= 0.01) {
        this.ambientLight.intensity = this.floor.biome === 'alien' ? 0.56 : 0.48;
        this.sunLight.intensity = this.floor.biome === 'alien' ? 1.05 : 1.18;
      }
    }
    if (this.run.comboTimer > 0) {
      this.run.comboTimer = Math.max(0, this.run.comboTimer - dt);
      if (this.run.comboTimer <= 0.01) this.run.combo = 1.0;
    }

    this.updateRedAlert(dt);
    const moving = this.updatePlayer(dt);
    this.cameraCtrl.update(rawDt, this.player, moving);
    this.fillLight.position.set(this.player.x, 3.6, this.player.z);

    const canInteract = !this.isDashing && this.lockerState.mode === 'none' && this.ventAnim.mode === 'none';
    if (canInteract && this.autoStrikeCD <= 0 && !this.missionCtrl.isGhostHeist) {
      this.checkAutoStrike();
    }
    this.updateHidingSpots(dt);
    this.updateBiomeHazards(dt, moving);
    if (canInteract) {
      this.updateCoins(dt);
      this.updateFuseBoxes(dt);
      this.updateTerminals(dt);
      this.updateCashOrbs(dt);
    }
    this.missionCtrl.update(dt, moving);
    this.updateExit(dt);
    this.updateAshAnims(dt);
    this.updateBossBombs(dt);
    this.updateGasClouds(dt);
    this.updateCorpses(dt);
    this.updateLasers();
    this.updateVents(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateVFX(dt);
    this.updateShards(dt);
    this.pushHUD(false);
  }

  // MARK: - Articulated Ninja Movement, Breathing, Crouched Sneaking & Acoustic Footstep Ripples

  updatePlayer(dt) {
    if (this.ventAnim.mode !== 'none' || this.lockerState.mode === 'entering' || this.lockerState.mode === 'exiting') return false;
    if (this.lockerState.mode === 'inside') {
      if (this.input.held && Math.hypot(this.input.dx, this.input.dy) > 0.28) this.beginLockerExit();
      return false;
    }

    if (this.isDashing) {
      this.dashTimer += dt;
      const t = Math.min(1, this.dashTimer / this.dashDuration);
      const ease = 1 - Math.pow(1 - t, 3);
      const nx = this.dashStart.x + (this.dashEnd.x - this.dashStart.x) * ease;
      const nz = this.dashStart.z + (this.dashEnd.z - this.dashStart.z) * ease;
      const clean = this.pushOutOfWalls(nx, nz, PLAYER_RADIUS);
      this.player.x = clean.x; this.player.z = clean.z;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      this.ninja.torsoPivot.rotation.x = 0.48;
      this.ninja.rightArm.rotation.x = -1.6 + t * 2.8;
      if (t >= 1) {
        this.isDashing = false;
        this.ninja.rightArm.rotation.x = 0;
        if (this.dashTarget && this.dashTarget.alive) {
          if (this.dashTarget.frozenRemaining > 0.01) {
            this.shatterFrozenEnemy(this.dashTarget);
          } else {
            this.damageEnemy(this.dashTarget, this.loadout.element.id === 'fire' ? 'fire' : 'melee');
          }
          // Energy Staff wider sweep stagger!
          if (this.loadout.weapon.sweepStun > 0) {
            for (const o of this.floor.enemies) {
              if (o !== this.dashTarget && o.alive && Math.hypot(o.x - this.player.x, o.z - this.player.z) <= 2.9) {
                o.stunRemaining = Math.max(o.stunRemaining, this.loadout.weapon.sweepStun);
                setAlertBadgeState(o.rig.alertBadge, 'stunned');
              }
            }
          }
        }
        this.dashTarget = null;
      }
      return true;
    }

    const dir = this.cameraCtrl.worldMoveDir(this.input.dx, this.input.dy);
    const moving = this.input.held && dir.mag > 0.08;

    // Check Low-Gravity Zone (Contract 5!) & Bush concealment
    this.player.lowGrav = this.floor.lowGravZones.some(z => this.player.x >= z.minX && this.player.x <= z.maxX && this.player.z >= z.minZ && this.player.z <= z.maxZ);
    this.floorState.inBush = this.floor.bushes.some(b => Math.hypot(this.player.x - b.x, this.player.z - b.z) <= b.radius);

    if (this.input.wasHeld && !moving) {
      if (this.hasPerk('smokeOnRelease') && this.smokeCD <= 0) {
        this.smokeCD = 6.0; this.smokeRem = 2.5;
        this.smokePos = { x: this.player.x, z: this.player.z };
        this.spawnBurst(this.player.x, 0.7, this.player.z, 0x94a3b8, 1.9, 2.3);
        soundEngine.play('poof', 0.85);
      }
    }
    this.input.wasHeld = moving;

    const crouching = !moving || this.input.crouchKey;
    this.player.crouch = crouching;

    if (moving) {
      let spd = 6.2 * (this.hasPerk('silentSpeed') ? 1.22 : 1.0);
      if (this.input.crouchKey) spd *= 0.62;
      if (this.player.lowGrav) spd *= 1.12;
      const next = this.resolveWallsSubstepped(this.player.x, this.player.z, dir.x * spd * dt, dir.z * spd * dt, PLAYER_RADIUS);
      this.player.x = next.x; this.player.z = next.z;
      this.player.yaw = this.lerpAngle(this.player.yaw, Math.atan2(-dir.x, -dir.z), Math.min(1, dt * 15));

      this.player.walkPhase += dt * (this.input.crouchKey ? 9.5 : 14.5) * dir.mag;
      const sw = Math.sin(this.player.walkPhase) * 0.62;
      this.ninja.leftLeg.rotation.x = sw;
      this.ninja.rightLeg.rotation.x = -sw;
      this.ninja.leftKnee.rotation.x = Math.max(0, -sw * 0.8);
      this.ninja.rightKnee.rotation.x = Math.max(0, sw * 0.8);
      this.ninja.leftArm.rotation.x = -sw * 0.55;
      this.ninja.rightArm.rotation.x = sw * 0.55;
      this.ninja.torsoPivot.rotation.x = this.input.crouchKey ? 0.34 : 0.22; // Dynamic lean-in running!
      this.ninja.bodyPivot.position.y = this.player.lowGrav ? (0.18 + Math.sin(this.floorTime * 4) * 0.08) : (this.input.crouchKey ? -0.18 : Math.abs(Math.sin(this.player.walkPhase)) * 0.06);
      setNinjaExpression(this.ninja, 'normal');

      // Leave faint footstep scent trail for Elite Trackers!
      this.footprintTimer -= dt;
      if (this.footprintTimer <= 0) {
        this.footprintTimer = 0.45;
        this.footprints.unshift({ x: this.player.x, z: this.player.z, age: 0 });
        if (this.footprints.length > 18) this.footprints.pop();
      }

      // Acoustic Footsteps + Visual Sound-Radius Ripple matched to terrain!
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        const onGrate = this.floor.metalGrates.find(g => this.player.x >= g.minX && this.player.x <= g.maxX && this.player.z >= g.minZ && this.player.z <= g.maxZ);
        const onCarpet = this.floor.silentCarpets.some(c => this.player.x >= c.minX && this.player.x <= c.maxX && this.player.z >= c.minZ && this.player.z <= c.maxZ);
        this.footstepTimer = this.input.crouchKey ? 0.36 : 0.25;

        let noiseRad = 1.6;
        if (this.player.lowGrav || onCarpet || this.input.crouchKey) {
          soundEngine.play(this.floor.biome === 'alien' ? 'stepGel' : 'stepCarpet', 0.45);
          noiseRad = 0.85;
        } else if (onGrate) {
          soundEngine.play(onGrate.isAlloy ? 'stepAlloy' : 'stepMetal', 0.92);
          noiseRad = this.hasPerk('ghostStep') ? 2.2 : 5.4;
        } else if (this.floorState.inBush) {
          soundEngine.play('stepLeaves', 0.72);
          noiseRad = 3.2;
        } else {
          soundEngine.play('stepConcrete', 0.60);
          noiseRad = 2.0;
        }
        // Expanding ground sound-radius ripple visualizer!
        const ripCol = noiseRad > 3.5 ? 0xff7b38 : (noiseRad > 1.8 ? 0x38e8ff : 0x4cf5a6);
        this.spawnRipple(this.player.x, this.player.z, noiseRad * 0.55, ripCol);
        if (noiseRad >= 2.8) this.notifyAcousticGuards(this.player.x, this.player.z, noiseRad);
      }
    } else {
      // Smooth idle breathing + crouched sneaking posture!
      const targetY = -0.22;
      this.ninja.bodyPivot.position.y += (targetY - this.ninja.bodyPivot.position.y) * Math.min(1, dt * 11);
      this.ninja.torsoPivot.position.y = 0.52 + Math.sin(this.floorTime * 2.8) * 0.018;
      this.ninja.torsoPivot.rotation.x += (0.30 - this.ninja.torsoPivot.rotation.x) * Math.min(1, dt * 10);
      this.ninja.leftLeg.rotation.x *= 0.82;
      this.ninja.rightLeg.rotation.x *= 0.82;
      this.ninja.leftArm.rotation.x *= 0.82;
      this.ninja.rightArm.rotation.x *= 0.82;
      setNinjaExpression(this.ninja, 'stealth');
    }

    // Flowing segmented scarf / cape animation
    const wind = moving ? 0.28 : 0.10;
    this.ninja.scarfSegments.forEach((seg, idx) => {
      seg.rotation.x = Math.sin(this.floorTime * (moving ? 9.5 : 3.2) - idx * 0.75) * wind + (moving ? 0.22 : 0);
    });

    this.floorState.isHiding = !moving;
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.ninja.root.rotation.y = this.player.yaw;
    return moving;
  }

  notifyAcousticGuards(nx, nz, noiseRadius) {
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0.01) continue;
      const hearRad = e.archetype === 'soundSensorGuard' ? Math.max(noiseRadius, 5.2) : noiseRadius;
      if (Math.hypot(e.x - nx, e.z - nz) <= hearRad) {
        e.investigateTarget = { x: nx, z: nz };
        e.investigateTimer = 3.2;
        if (e.archetype === 'soundSensorGuard') {
          e.searchQueue = [this.pushOutOfWalls(nx, nz, 0.55)];
          e.highAlertTimer = Math.max(e.highAlertTimer, 5.5);
          soundEngine.play(this.floor.biome === 'alien' ? 'alienPing' : 'suspicionPing', 0.85);
        }
        setAlertBadgeState(e.rig.alertBadge, 'suspicious');
      }
    }
  }

  // MARK: - Biome-Specific Hazards (Conveyors, Steam Vents, Tractor Grids, Bio-Spores, Trap Vines!)

  updateBiomeHazards(dt, moving) {
    // 1. Industrial Moving Conveyor Belts
    for (const c of this.floor.conveyors) {
      if (this.player.x >= c.minX && this.player.x <= c.maxX && this.player.z >= c.minZ && this.player.z <= c.maxZ) {
        const next = this.resolveWallsSubstepped(this.player.x, this.player.z, c.vx * dt, c.vz * dt, PLAYER_RADIUS);
        this.player.x = next.x; this.player.z = next.z;
      }
    }
    // 2. Industrial Steam Vents / Contract 5 Cryo-Pod Steam Leaks
    for (const sv of this.floor.steamVents) {
      if (sv.frozenRem > 0) {
        sv.frozenRem = Math.max(0, sv.frozenRem - dt);
        if (sv.frozenRem <= 0.01) {
          sv.iceBlock.visible = false;
          sv.wallCol.active = false;
        }
        continue;
      }
      const pos = ((this.floorTime + sv.phase) % sv.cycle) / sv.cycle;
      sv.active = pos < 0.55;
      sv.steamCloud.visible = sv.active;
      if (sv.active) {
        sv.steamCloud.scale.y = 0.85 + Math.sin(this.floorTime * 12) * 0.15;
        if (!sv.isCryo && this.gasTickCD <= 0 && Math.hypot(this.player.x - sv.x, this.player.z - sv.z) < 0.95) {
          this.gasTickCD = 0.75;
          this.applyPlayerDamage(16, 'Hot Steam Vent');
        }
      }
    }
    // 3. Contract 5 Sweep-Beam Tractor Grids (pull player toward center!)
    for (const tg of this.floor.tractorGrids) {
      tg.ring.rotation.z += dt * 1.4;
      const dx = tg.x - this.player.x, dz = tg.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2 && d <= tg.radius && this.lockerState.mode === 'none') {
        const pull = 3.2 * dt;
        const next = this.resolveWallsSubstepped(this.player.x, this.player.z, (dx / d) * pull, (dz / d) * pull, PLAYER_RADIUS);
        this.player.x = next.x; this.player.z = next.z;
      }
    }
    // 4. Contract 5 Bio-Motion Spores (pulse alert if moving fast near them!)
    for (const sp of this.floor.bioSpores) {
      sp.orb.position.y = 0.78 + Math.sin(this.floorTime * 3.0 + sp.x) * 0.14;
      if (sp.cooldown > 0) sp.cooldown -= dt;
      if (moving && !this.input.crouchKey && sp.cooldown <= 0 && Math.hypot(this.player.x - sp.x, this.player.z - sp.z) < 1.85) {
        sp.cooldown = 4.5;
        soundEngine.play('alienPing', 0.95);
        this.spawnRipple(sp.x, sp.z, 5.5, 0x4dff88);
        this.notifyAcousticGuards(sp.x, sp.z, 7.5);
        this.cb.onBanner?.('🧬 BIO-SPORE DISTURBED! ALIENS ALERTED!', 1600);
      }
    }
    // 5. Contract 2 Spiked Trap Vines
    for (const tv of this.floor.trapVines) {
      if (tv.cooldown > 0) tv.cooldown -= dt;
      if (tv.cooldown <= 0 && Math.hypot(this.player.x - tv.x, this.player.z - tv.z) < tv.radius) {
        tv.cooldown = 2.0;
        this.applyPlayerDamage(18, 'Spiked Trap Vine');
      }
    }
  }

  // MARK: - Auto-Takedown From Blind Spot (Disabled on Ghost Heist!)

  checkAutoStrike() {
    const reach = (2.65 + (this.loadout.weapon.rangeBonus || 0)) * (this.hasPerk('extendedReach') ? 1.22 : 1.0) * (this.player.lowGrav ? 1.20 : 1.0);
    let target = null, bestD = reach + 0.4;
    for (const e of this.floor.enemies) {
      if (!e.alive || e.bossInvulnRem > 0.01) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d > reach || d >= bestD) continue;
      if (!this.hasClearMovePath(this.player.x, this.player.z, e.x, e.z)) continue;
      if (this.isBlockedByFrontShield(e)) continue;
      bestD = d; target = e;
    }
    if (!target) return;

    this.autoStrikeCD = 0.36 * (this.loadout.weapon.cadenceMul || 1.0);
    this.isDashing = true;
    this.dashTimer = 0;
    this.dashDuration = 0.14;
    this.dashStart = { x: this.player.x, z: this.player.z };
    const dx = target.x - this.player.x, dz = target.z - this.player.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const tx = target.x - (dx / d) * 0.52, tz = target.z - (dz / d) * 0.52;
    this.dashEnd = this.safeDashDestination(this.player.x, this.player.z, tx, tz, PLAYER_RADIUS);
    this.dashTarget = target;
    this.player.yaw = Math.atan2(-dx, -dz);
    this.ninja.root.rotation.y = this.player.yaw;
    soundEngine.play('bladeSwipe', 0.92);
    this.spawnSlashArc(target.x, target.z, this.player.yaw, this.loadout.element.hex, 1.35);
  }

  // MARK: - Enemy Damage, Varied KO Slump Poses, 2s Fire Ash Disposal & Archon Boss Escape!

  damageEnemy(e, sourceKind = 'melee') {
    if (!e.alive || e.bossInvulnRem > 0.01) return;
    e.health -= 1;
    soundEngine.play('takedownImpact', 1.0);
    this.cameraCtrl.triggerShake(e.archetype === 'bossWarden' ? 0.36 : 0.20);

    if (e.health > 0) {
      this.floorState.bossHp = e.health;
      this.spawnCashOrbs(e.x, e.z, 110, 3);
      this.triggerBossEscape(e);
      return;
    }

    e.alive = false;
    e.lifted = false;
    if (e.frozenBlock) { e.rig.root.remove(e.frozenBlock); e.frozenBlock = null; }
    if (e.visionCone) e.visionCone.visible = false;
    if (e.laserBeam) e.laserBeam.visible = false;
    if (e.rig.acousticRing) e.rig.acousticRing.visible = false;
    setAlertBadgeState(e.rig.alertBadge, 'none');

    // ICE SHATTER: Dissolves cleanly — zero corpse left!
    if (sourceKind === 'iceShatter') {
      this.floor.root.remove(e.rig.root);
    } else if (sourceKind === 'fire') {
      // FIRE ASH BODY DISPOSAL: Glows ember-orange and crumbles to ash within 2s so guards NEVER spot corpses!
      soundEngine.play('ashHiss', 0.92);
      this.floor.ashAnims.push({ mesh: e.rig.root, x: e.x, z: e.z, age: 0, dur: 2.0 });
    } else {
      // VARIED NATURAL KO SLUMP / RAGDOLL POSES (not stiff flat wooden planks!)
      const poseVariant = Math.floor(Math.random() * 4);
      const slumpDir = poseVariant % 2 === 0 ? 1 : -1;
      e.rig.root.rotation.order = 'YXZ';
      if (e.rig.leftLeg) e.rig.leftLeg.rotation.x = 0.65 * slumpDir;
      if (e.rig.rightLeg) e.rig.rightLeg.rotation.x = -0.35 * slumpDir;
      if (e.rig.leftArm) e.rig.leftArm.rotation.z = 0.85;
      if (e.rig.rightArm) e.rig.rightArm.rotation.z = -1.1;
      if (e.rig.head) e.rig.head.rotation.z = 0.45 * slumpDir;
      e.rig.root.traverse(obj => {
        if (obj.isMesh && obj.material?.color) {
          obj.material = obj.material.clone();
          obj.material.color.multiplyScalar(0.68);
        }
      });
      this.floor.corpses.push({
        id: e.id, x: e.x, z: e.z,
        mesh: e.rig.root,
        fallProgress: 0,
        slumpTilt: poseVariant === 0 ? 1.48 : (poseVariant === 1 ? -1.42 : 1.32),
        slumpRoll: (poseVariant - 1.5) * 0.28,
        discovered: false
      });
    }

    this.spawnBurst(e.x, 0.85, e.z, 0xffd647, 0.9, 0.25);
    const step = this.hasPerk('comboMaster') ? 0.5 : 0.25;
    this.run.combo = Math.min(4.0, this.run.combo + step);
    this.run.comboTimer = this.run.comboMax;
    if (this.run.combo > this.run.maxCombo) this.run.maxCombo = this.run.combo;

    const stats = ENEMY_STATS[e.archetype] || ENEMY_STATS.patrolGuard;
    this.run.kos += 1;
    this.run.xp += stats.xp;
    this.floorState.kos += 1;

    if (e.archetype === 'vipTarget') {
      this.missionCtrl.vipsEliminated += 1;
      this.cb.onBanner?.('🎯 VIP TARGET ELIMINATED! REACH EXIT LIFT!', 2200);
    }
    if (e.archetype === 'bossWarden') {
      this.floorState.bossDefeated = true;
      this.floorState.bossHp = 0;
      this.cb.onBanner?.(`🏆 ${this.floorState.bossName.toUpperCase()} DEFEATED!`, 2600);
    }
    this.spawnCashOrbs(e.x, e.z, Math.round(stats.cash * this.run.combo), e.archetype === 'bossWarden' ? 7 : 3);
  }

  updateAshAnims(dt) {
    if (!this.floor?.ashAnims?.length) return;
    for (const a of this.floor.ashAnims) {
      a.age += dt;
      const t = Math.min(1, a.age / a.dur);
      a.mesh.scale.set(1 - t * 0.45, Math.max(0.04, 1 - t), 1 - t * 0.45);
      a.mesh.position.y = -t * 0.12;
      if (Math.random() < 0.35) this.spawnBurst(a.x + (Math.random() - 0.5) * 0.5, 0.3 + t * 0.8, a.z + (Math.random() - 0.5) * 0.5, 0xff6b26, 0.35, 0.28);
      if (t >= 1) this.floor.root.remove(a.mesh);
    }
    this.floor.ashAnims = this.floor.ashAnims.filter(a => a.age < a.dur);
  }

  updateCorpses(dt) {
    for (const c of this.floor.corpses) {
      if (c.fallProgress < 1) {
        c.fallProgress = Math.min(1, c.fallProgress + dt * 5.2);
        const e = 1 - Math.pow(1 - c.fallProgress, 2);
        c.mesh.rotation.x = c.slumpTilt * e;
        c.mesh.rotation.z = c.slumpRoll * e;
        c.mesh.position.y = 0.16 * e;
      }
    }
  }

  // MARK: - Boss Escape, Bombs & Toxic/Elemental Trails (Plus Archon Commander Cryo-Pod Teleports!)

  triggerBossEscape(e) {
    soundEngine.play(this.floor.biome === 'alien' ? 'warpWhoosh' : 'bossEscape', 1.0);
    e.bossInvulnRem = 1.25;
    e.stunRemaining = 0;

    const oldX = e.x, oldZ = e.z;
    const cloudKind = this.floor.biome === 'alien' ? 'plasma' : (e.bossStyle === 'magma' ? 'lava' : 'toxic');
    const hazColor = cloudKind === 'toxic' ? 0x4dff6b : (cloudKind === 'plasma' ? 0xc04dff : 0xff5a1f);
    this.launchBossBomb(e, oldX, oldZ, 'cluster', 0.48);

    const spots = [[-8.0, 8.0], [8.0, 8.0], [-8.0, -8.0], [8.0, -8.0], [0, -8.6], [0, 8.0]];
    let best = spots[0], bestD = -1;
    for (const [sx, sz] of spots) {
      if (this.isWallBlocked(sx, sz, 0.72)) continue;
      const d = Math.hypot(sx - this.player.x, sz - this.player.z);
      if (d > bestD) { bestD = d; best = [sx, sz]; }
    }
    const safe = this.pushOutOfWalls(best[0], best[1], 0.72);
    this.spawnStreak(oldX, 1.1, oldZ, safe.x, 1.1, safe.z, hazColor);
    for (let i = 0; i < 4; i++) {
      const f = (i + 0.4) / 4.2;
      const tx = oldX + (safe.x - oldX) * f, tz = oldZ + (safe.z - oldZ) * f;
      if (!this.isWallBlocked(tx, tz, 0.55)) this.spawnLingeringCloud(tx, tz, 1.8, cloudKind, 6.0);
    }
    e.x = safe.x; e.z = safe.z;
    e.rig.root.position.set(e.x, 0, e.z);
    e.yaw = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
    this.spawnBurst(e.x, 1.0, e.z, hazColor, 1.6, 0.4);
    this.cb.onBanner?.(`⚡ ${this.floorState.bossName.toUpperCase()} TELEPORTED! (${e.health}/${e.maxHealth} HP)`, 2000);
  }

  launchBossBomb(boss, tx, tz, bombKind = 'toxic', flightDur = 0.80) {
    const pal = {
      toxic:   { glow: 0x4dff6b, radius: 2.3, cloud: 'toxic' },
      cluster: { glow: 0xff3b5c, radius: 2.4, cloud: null },
      lava:    { glow: 0xff5a1f, radius: 2.3, cloud: 'lava' },
      plasma:  { glow: 0xc04dff, radius: 2.4, cloud: 'plasma' }
    }[bombKind] || { glow: 0xff3b5c, radius: 2.3, cloud: null };

    const bomb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), glowingMaterial(pal.glow, 0.96));
    bomb.position.set(boss.x, 1.45, boss.z);
    const outer = new THREE.Mesh(new THREE.RingGeometry(pal.radius - 0.12, pal.radius, 28), glowingMaterial(pal.glow, 0.90));
    outer.rotation.x = -Math.PI / 2; outer.position.set(tx, 0.06, tz);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(pal.radius, 28), glowingMaterial(pal.glow, 0.25));
    inner.rotation.x = -Math.PI / 2; inner.position.set(tx, 0.05, tz); inner.scale.setScalar(0.08);
    this.vfxContainer.add(bomb, outer, inner);
    soundEngine.play('bombLaunch', 0.85);
    this.floor.bossBombs.push({ mesh: bomb, outer, inner, startX: boss.x, startZ: boss.z, tx, tz, color: pal.glow, radius: pal.radius, cloudKind: pal.cloud, age: 0, flightDur, fuseDur: 0.42, exploded: false });
  }

  updateBossBombs(dt) {
    if (!this.floor?.bossBombs?.length) return;
    for (const b of this.floor.bossBombs) {
      if (b.exploded) continue;
      b.age += dt;
      const tot = b.flightDur + b.fuseDur;
      const p = Math.min(1, b.age / tot);
      b.inner.scale.setScalar(Math.max(0.08, p));
      if (b.age <= b.flightDur) {
        const f = b.age / b.flightDur;
        b.mesh.position.set(b.startX + (b.tx - b.startX) * f, 1.45 * (1 - f) + 0.28 * f + Math.sin(f * Math.PI) * 3.5, b.startZ + (b.tz - b.startZ) * f);
        b.mesh.rotation.y += dt * 10;
      } else {
        b.mesh.position.set(b.tx, 0.30, b.tz);
        b.mesh.scale.setScalar(1 + Math.sin(b.age * 32) * 0.22);
      }
      if (b.age >= tot) {
        b.exploded = true;
        this.vfxContainer.remove(b.mesh, b.outer, b.inner);
        soundEngine.play('bombExplode', 0.95);
        this.cameraCtrl.triggerShake(0.35);
        this.spawnBurst(b.tx, 0.95, b.tz, b.color, b.radius * 1.1, 0.45);
        this.spawnRipple(b.tx, b.tz, b.radius, b.color);
        if (b.cloudKind) this.spawnLingeringCloud(b.tx, b.tz, b.radius * 0.92, b.cloudKind, 6.2);
        const safe = this.isDashing || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none';
        if (!safe && Math.hypot(this.player.x - b.tx, this.player.z - b.tz) <= b.radius) {
          this.applyPlayerDamage(24, `${this.floorState.bossName} Bomb`);
        }
      }
    }
    this.floor.bossBombs = this.floor.bossBombs.filter(b => !b.exploded);
  }

  spawnLingeringCloud(x, z, radius, kind, dur = 6.2) {
    const col = kind === 'toxic' ? 0x4dff6b : (kind === 'plasma' ? 0xc04dff : 0xff5a1f);
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const puddleMat = glowingMaterial(col, 0.28);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(radius, 22), puddleMat);
    puddle.rotation.x = -Math.PI / 2; puddle.position.y = 0.04; g.add(puddle);
    const puffs = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pMat = glowingMaterial(col, 0.26);
      const pm = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.30, 8, 8), pMat);
      pm.position.set(Math.cos(a) * radius * 0.42, 0.42 + (i % 2) * 0.22, Math.sin(a) * radius * 0.42);
      g.add(pm); puffs.push({ mesh: pm, mat: pMat, baseY: pm.position.y });
    }
    this.vfxContainer.add(g);
    this.floor.gasClouds.push({ x, z, radius, kind, group: g, puddleMat, puffs, age: 0, dur, expired: false });
  }

  updateGasClouds(dt) {
    if (!this.floor?.gasClouds?.length) return;
    let hit = false;
    for (const c of this.floor.gasClouds) {
      if (c.expired) continue;
      c.age += dt;
      const fade = c.age > c.dur - 1.0 ? Math.max(0, (c.dur - c.age)) : Math.min(1, c.age / 0.3);
      c.puddleMat.opacity = 0.28 * fade;
      c.group.rotation.y += dt * 0.9;
      c.puffs.forEach((p, i) => { p.mesh.position.y = p.baseY + Math.sin(this.floorTime * 3.5 + i) * 0.14; p.mat.opacity = 0.26 * fade; });
      if (c.age >= c.dur) { c.expired = true; this.vfxContainer.remove(c.group); continue; }
      const safe = this.isDashing || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none';
      if (!safe && fade > 0.25 && Math.hypot(this.player.x - c.x, this.player.z - c.z) <= c.radius * 0.9) hit = true;
    }
    this.floor.gasClouds = this.floor.gasClouds.filter(c => !c.expired);
    if (hit && this.gasTickCD <= 0) {
      this.gasTickCD = 0.65;
      this.applyPlayerDamage(10, `${this.floorState.bossName} Cloud`);
    }
  }

  // MARK: - Enemy AI (Vision Cones, Hostage Escort Detection, Elite Tracker, Archon Shield Dome!)

  updateEnemies(dt) {
    let maxSusp = 0, anyHighAlert = false, maxGuardAlert = 0;
    const blackout = this.blackoutRem > 0.01;
    const diff = this.floor.diff;

    for (const e of this.floor.enemies) {
      if (!e.alive) continue;

      // Suspended in mid-air by Magnetic Telekinetic Lift!
      if (e.lifted) {
        e.rig.root.position.y = 2.1 + Math.sin(this.floorTime * 10) * 0.18;
        e.rig.root.rotation.y += dt * 5.0;
        if (e.visionCone) e.visionCone.visible = false;
        continue;
      }

      if (e.bossInvulnRem > 0) e.bossInvulnRem = Math.max(0, e.bossInvulnRem - dt);
      if (e.archetype === 'bossWarden' && e.rig.shieldMesh) {
        const domeUp = e.rig.isArchonDome
          ? (this.missionCtrl.relaysDisabled < (this.floor.objective.targetRelays || 2) && e.stunRemaining <= 0.01)
          : (e.stunRemaining <= 0.01);
        e.rig.shieldMesh.visible = domeUp;
        if (domeUp && e.rig.isArchonDome) e.rig.shieldMesh.rotation.y += dt * 1.6;
      }

      if (e.rig.rotors) {
        for (const r of e.rig.rotors) r.rotation.y += dt * (this.floor.biome === 'alien' ? 4 : 22);
      }

      if (e.frozenRemaining > 0) {
        e.frozenRemaining = Math.max(0, e.frozenRemaining - dt);
        if (e.frozenRemaining <= 0.01 && e.frozenBlock) { e.rig.root.remove(e.frozenBlock); e.frozenBlock = null; }
      }

      if (e.stunRemaining > 0) {
        e.stunRemaining = Math.max(0, e.stunRemaining - dt);
        if (e.visionCone) e.visionCone.visible = false;
        if (e.laserBeam) e.laserBeam.visible = false;
        if (e.stunRemaining <= 0.01) {
          if (e.visionCone) e.visionCone.visible = true;
          if (e.laserBeam) e.laserBeam.visible = true;
          setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0 ? 'searching' : 'none');
        }
        continue;
      }

      if (e.highAlertTimer > 0) {
        e.highAlertTimer = Math.max(0, e.highAlertTimer - dt);
        anyHighAlert = true;
        maxGuardAlert = Math.max(maxGuardAlert, e.highAlertTimer);
        if (e.highAlertTimer <= 0.01) { e.searchQueue = []; setAlertBadgeState(e.rig.alertBadge, 'none'); }
      }

      // Boss Animated Bomb Volleys
      const dToPlayer = Math.hypot(this.player.x - e.x, this.player.z - e.z);
      if (e.archetype === 'bossWarden') {
        e.bossSkillCD = (e.bossSkillCD ?? 3.8) - dt;
        if (e.bossSkillCD <= 0 && dToPlayer < 17.5) {
          e.bossSkillCD = e.health <= 2 ? 4.4 : 5.8;
          e.attackCycle = (e.attackCycle || 0) + 1;
          const kind = this.floor.biome === 'alien' ? 'plasma' : (e.attackCycle % 2 === 1 ? 'toxic' : 'cluster');
          const aim1 = this.pushOutOfWalls(this.player.x, this.player.z, 0.7);
          this.launchBossBomb(e, aim1.x, aim1.z, kind, 0.78);
          const ang = Math.random() * Math.PI * 2;
          const aim2 = this.pushOutOfWalls(this.player.x + Math.cos(ang) * 3.0, this.player.z + Math.sin(ang) * 3.0, 0.7);
          this.launchBossBomb(e, aim2.x, aim2.z, 'cluster', 0.92);
          this.cb.onBanner?.(`💣 ${this.floorState.bossName.toUpperCase()} LAUNCHED ${kind.toUpperCase()} BOMBS!`, 1900);
        }
      }

      // Elite Tracker: Locks onto ninja's recent footprint trail!
      if (e.archetype === 'eliteTracker' && e.searchQueue.length === 0 && this.footprints.length > 0) {
        for (const fp of this.footprints) {
          if (Math.hypot(e.x - fp.x, e.z - fp.z) < 4.2) {
            e.searchQueue = [{ x: fp.x, z: fp.z }];
            setAlertBadgeState(e.rig.alertBadge, 'suspicious');
            break;
          }
        }
      }

      const alertMul = (e.highAlertTimer > 0 || this.redAlertRem > 0.01) ? 1.48 : 1.0;
      const effSpeed = e.speed * alertMul;
      const effRange = e.visionRange * (blackout ? 0.44 : 1.0) * ((e.highAlertTimer > 0 || this.redAlertRem > 0.01) ? 1.15 : 1.0);
      const seesPlayer = this.checkPlayerInVision(e, effRange);

      // HOSTAGE ESCORT DETECTION: Guards can spot following hostages too!
      let spottedHostage = null;
      for (const h of this.floor.hostages) {
        if (h.state === 'following' && this.checkPointInVision(e, h.x, h.z, effRange)) {
          spottedHostage = h;
          break;
        }
      }
      const seesTarget = seesPlayer || Boolean(spottedHostage);
      const alertSpotted = (this.redAlertRem > 0.01 && !this.isStealthed && this.lockerState.mode !== 'inside' && dToPlayer <= effRange * 1.05 && this.hasLOS(e.x, e.z, this.player.x, this.player.z));
      const inCombatSight = (e.suspicion >= 1.0 && seesTarget) || alertSpotted;

      if (e.fireCD > 0) e.fireCD = Math.max(0, e.fireCD - dt);

      if (inCombatSight) {
        const tx = spottedHostage ? spottedHostage.x : this.player.x;
        const tz = spottedHostage ? spottedHostage.z : this.player.z;
        e.yaw = this.lerpAngle(e.yaw, Math.atan2(-(tx - e.x), -(tz - e.z)), Math.min(1, dt * 13));
        e.suspicion = 1.0;
        setAlertBadgeState(e.rig.alertBadge, 'alert');
        if (this.redAlertRem <= 0.01) {
          this.triggerRedAlert(spottedHostage ? 'Hostage Spotted!' : getBiomeEnemyLabel(e.archetype, this.floor.biome), tx, tz);
        } else {
          this.redAlertRem = Math.max(this.redAlertRem, diff.alertDuration);
        }
        if (e.archetype !== 'laserSniper' && dToPlayer > 5.0) this.moveEnemyToward(e, tx, tz, effSpeed * 0.78, dt);
        if (e.fireCD <= 0) this.fireEnemyBullet(e);
      } else if (e.searchQueue.length > 0 && e.archetype !== 'laserSniper') {
        const tgt = e.searchQueue[0];
        if (this.moveEnemyToward(e, tgt.x, tgt.z, Math.max(2.6, effSpeed), dt)) e.searchQueue.shift();
      } else if (this.redAlertRem > 0.5 && e.archetype !== 'laserSniper') {
        e.searchQueue = this.buildRandomFloorWaypoints(3);
      } else if (e.investigateTarget && e.investigateTimer > 0) {
        e.investigateTimer -= dt;
        e.yaw = this.lerpAngle(e.yaw, Math.atan2(-(e.investigateTarget.x - e.x), -(e.investigateTarget.z - e.z)), Math.min(1, dt * 5));
        if (e.investigateTimer <= 0) { e.investigateTarget = null; setAlertBadgeState(e.rig.alertBadge, 'none'); }
      } else if (e.archetype === 'laserSniper') {
        e.sweepPhase += dt * e.sweepSpeed * alertMul;
        e.yaw = e.sweepBaseYaw + Math.sin(e.sweepPhase) * e.sweepAngle;
      } else if (e.waypoints.length >= 2) {
        const [wx, wz] = e.waypoints[e.wpIndex];
        if (this.moveEnemyToward(e, wx, wz, effSpeed, dt)) e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
      }

      if (e.archetype === 'detectorDrone' && !e.rig.isGroundDrone) {
        e.rig.bodyPivot.position.y = 1.68 + Math.sin(this.floorTime * 2.8) * 0.12;
      }
      e.rig.root.position.set(e.x, e.y || 0, e.z);
      e.rig.root.rotation.y = e.yaw;

      // Sonar ring (Drones / Orbital Eye / Bosses)
      if (e.archetype === 'detectorDrone' || e.archetype === 'bossWarden') {
        e.sonarCooldown -= dt;
        if (e.sonarCooldown <= 0) {
          e.sonarCooldown = e.archetype === 'bossWarden' ? 4.2 : 3.4;
          const rad = (e.archetype === 'bossWarden' ? 6.0 : 5.0) * (blackout ? 0.52 : 1.0);
          this.spawnRipple(e.x, e.z, rad, this.floor.biome === 'alien' ? 0xc04dff : 0xffe066);
          soundEngine.play(this.floor.biome === 'alien' ? 'alienPing' : 'sonarPing', 0.45);
          if (!this.isStealthed && this.lockerState.mode !== 'inside' && dToPlayer <= rad && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
            e.suspicion = Math.min(1, e.suspicion + 0.70);
            if (e.suspicion >= 1.0) this.triggerRedAlert(getBiomeEnemyLabel(e.archetype, this.floor.biome), this.player.x, this.player.z);
          }
        }
      }

      this.updateClippedVisionVisual(e, effRange);

      // Corpse Discovery Check (Fire-ashed & Ice-shattered enemies leave ZERO corpses!)
      for (const corpse of this.floor.corpses) {
        if (corpse.discovered) continue;
        if (this.checkPointInVision(e, corpse.x, corpse.z, effRange)) {
          corpse.discovered = true;
          this.floorState.alerts += 1;
          soundEngine.play('bodyFound', 1.0);
          this.cameraCtrl.triggerShake(0.22);
          this.cb.onBanner?.('☠️ BODY FOUND! GUARDS ON HIGH ALERT!');
          this.alertGuardsToLocation(corpse.x, corpse.z, 12.5, true, 'BODY FOUND ALERT');
          break;
        }
      }

      // Suspicion Ramp (scales with Contract-to-Contract Difficulty!)
      if (seesTarget && !inCombatSight) {
        const rate = (e.archetype === 'laserSniper' ? 2.6 : (this.floorState.isHiding ? 1.55 : 2.25)) * diff.reactionMul;
        const prev = e.suspicion;
        e.suspicion = Math.min(1, e.suspicion + rate * dt);
        if (prev < 0.2 && e.suspicion >= 0.2) {
          soundEngine.play(this.floor.biome === 'alien' ? 'alienPing' : 'suspicionPing', 0.82);
          setAlertBadgeState(e.rig.alertBadge, 'suspicious');
        }
        if (e.suspicion > 0.55) setAlertBadgeState(e.rig.alertBadge, 'alert');
        if (e.suspicion >= 1.0) {
          this.triggerRedAlert(spottedHostage ? 'Hostage Spotted' : getBiomeEnemyLabel(e.archetype, this.floor.biome), this.player.x, this.player.z);
          e.fireCD = 0.16;
        }
      } else if (!inCombatSight && e.suspicion > 0) {
        e.suspicion = Math.max(0, e.suspicion - 1.1 * dt);
        if (e.suspicion <= 0.01 && !e.investigateTarget) setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0 ? 'searching' : 'none');
      }
      this.updateConeColor(e);
      maxSusp = Math.max(maxSusp, e.suspicion);
    }
    this.floorState.suspicion = maxSusp;
    this.floorState.highAlertActive = anyHighAlert || this.redAlertRem > 0.01;
    this.bodyAlertRem = this.redAlertRem > 0.01 ? 0 : maxGuardAlert;
    if (this.bodyAlertRem <= 0.01) this.bodyAlertLabel = '';
  }

  moveEnemyToward(e, tx, tz, speed, dt) {
    const dx = tx - e.x, dz = tz - e.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return true;
    const step = speed * dt;
    const next = this.resolveWallsSubstepped(e.x, e.z, (dx / dist) * step, (dz / dist) * step, 0.44);
    const moved = Math.hypot(next.x - e.x, next.z - e.z);
    e.x = next.x; e.z = next.z;
    e.yaw = this.lerpAngle(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 7.5));
    if (e.rig.leftLeg && e.rig.rightLeg) {
      e.walkPhase += dt * (e.highAlertTimer > 0 ? 12 : 8.5);
      const sw = Math.sin(e.walkPhase) * 0.48;
      e.rig.leftLeg.rotation.x = sw;
      e.rig.rightLeg.rotation.x = -sw;
    }
    return moved < step * 0.18 && e.searchQueue.length > 0;
  }

  // MARK: - Red Alert, Reinforcements (Contracts 2-5), Shooting & Health

  triggerRedAlert(sourceName, spottedX, spottedZ) {
    const wasActive = this.redAlertRem > 0.01;
    const dur = this.floor.diff.alertDuration || 10.0;
    this.redAlertRem = dur;
    if (!wasActive) {
      this.floorState.alerts += 1;
      this.alarmPulseTimer = 1.4;
      soundEngine.play('alertAlarm', 1.0);
      this.cameraCtrl.triggerShake(0.28);
      this.cb.onBanner?.(`🚨 RED ALERT! ${sourceName.toUpperCase()}!`, 2400);

      // Contracts 2-5: Alarm summons reinforcements once per floor!
      const reinfCount = this.floor.diff.reinforcementsOnAlarm || 0;
      if (reinfCount > 0 && !this.reinforcementsSpawned && this.floor.enemies.length < 10) {
        this.reinforcementsSpawned = true;
        this.cb.onBanner?.(`🚨 ALARM REINFORCEMENTS DEPLOYED (+${reinfCount})!`, 2400);
        // Alerted patrol reinforcements arrive near exit corridor
        for (let i = 0; i < reinfCount; i++) {
          const rx = (i % 2 === 0 ? -4.5 : 4.5), rz = -this.floor.depth * 0.35;
          const rig = makeEnemyRig('patrolGuard', this.floor.biome, this.floor.contract.bossStyle);
          rig.root.position.set(rx, 0, rz);
          this.floor.root.add(rig.root);
          const coneGeo = new THREE.BufferGeometry();
          const coneMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.40, side: THREE.DoubleSide, depthWrite: false });
          const posArr = new Float32Array((CONE_SEGMENTS + 2) * 3);
          const idx = []; for (let k = 1; k <= CONE_SEGMENTS; k++) idx.push(0, k + 1, k);
          coneGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
          coneGeo.setIndex(idx);
          const coneMesh = new THREE.Mesh(coneGeo, coneMat);
          rig.root.add(coneMesh);
          this.floor.enemies.push({
            id: `reinf_${Date.now()}_${i}`, archetype: 'patrolGuard', biome: this.floor.biome,
            rig, visionCone: coneMesh, visionGeo: coneGeo, visionMat: coneMat, laserBeam: null,
            waypoints: [[rx, rz], [0, 0]], wpIndex: 1, x: rx, y: 0, z: rz, yaw: 0,
            speed: 2.35 * this.floor.diff.patrolSpeedMul, visionRange: 6.8, halfAngle: 0.46,
            health: 1, maxHealth: 1, alive: true, suspicion: 0, stunRemaining: 0, frozenRemaining: 0,
            frozenBlock: null, lifted: false, highAlertTimer: dur, bossInvulnRem: 0,
            searchQueue: this.buildRandomFloorWaypoints(3, spottedX, spottedZ),
            investigateTarget: null, investigateTimer: 0, walkPhase: 0, fireCD: 0.5
          });
        }
      }
    }
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0.01) continue;
      e.highAlertTimer = Math.max(e.highAlertTimer, dur);
      if (e.archetype !== 'laserSniper') e.searchQueue = this.buildRandomFloorWaypoints(4, spottedX, spottedZ);
      if (e.suspicion < 0.8) setAlertBadgeState(e.rig.alertBadge, 'searching');
    }
  }

  alertGuardsToLocation(tx, tz, radius, isBodyDiscovery, customLabel = null) {
    let any = false;
    const dur = isBodyDiscovery ? 13.0 : 8.5;
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0.01 || e.archetype === 'laserSniper') continue;
      if (Math.hypot(e.x - tx, e.z - tz) <= radius) {
        any = true;
        e.highAlertTimer = Math.max(e.highAlertTimer, dur);
        e.searchQueue = this.buildRandomFloorWaypoints(3, tx, tz);
        setAlertBadgeState(e.rig.alertBadge, 'searching');
      }
    }
    if (any) {
      this.bodyAlertRem = Math.max(this.bodyAlertRem, dur);
      this.bodyAlertMax = Math.max(this.bodyAlertMax || dur, dur);
      this.bodyAlertLabel = customLabel || (isBodyDiscovery ? 'BODY FOUND ALERT' : 'NOISE ALERT');
    }
  }

  buildRandomFloorWaypoints(count = 3, firstX = null, firstZ = null) {
    const pts = [];
    if (firstX !== null && firstZ !== null) pts.push(this.pushOutOfWalls(firstX, firstZ, 0.55));
    const hw = this.floor.width * 0.5 - 1.3, hd = this.floor.depth * 0.5 - 1.5;
    let tries = 0;
    while (pts.length < count && tries < 36) {
      tries++;
      const rx = (Math.random() * 2 - 1) * hw, rz = (Math.random() * 2 - 1) * hd;
      if (!this.isWallBlocked(rx, rz, 0.58)) pts.push({ x: rx, z: rz });
    }
    return pts;
  }

  updateRedAlert(dt) {
    if (this.redAlertRem <= 0.01) return;
    this.redAlertRem = Math.max(0, this.redAlertRem - dt);
    const blink = 0.5 + 0.5 * Math.sin(this.floorTime * 11.5);
    this.alarmLight.intensity = 1.6 + blink * 4.2;
    this.alarmPulseTimer -= dt;
    if (this.alarmPulseTimer <= 0 && this.redAlertRem > 0.4) {
      this.alarmPulseTimer = 1.65;
      soundEngine.play('alarmPulse', 0.62);
    }
    if (this.redAlertRem <= 0.01) {
      this.redAlertRem = 0;
      this.alarmLight.intensity = 0;
      for (const e of this.floor.enemies) {
        if (!e.alive) continue;
        e.highAlertTimer = 0; e.suspicion = 0; e.searchQueue = [];
        if (e.stunRemaining <= 0.01) setAlertBadgeState(e.rig.alertBadge, 'none');
      }
      this.cb.onBanner?.('✅ ALERT CLEARED · BACK TO STEALTH');
    }
  }

  fireEnemyBullet(e) {
    const isBoss = e.archetype === 'bossWarden';
    e.fireCD = isBoss ? 0.85 : 0.82;
    const dx = this.player.x - e.x, dz = this.player.z - e.z;
    const baseAngle = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.08;
    const fan = isBoss ? [-0.22, 0, 0.22] : [0];
    const col = this.floor.biome === 'alien' ? 0x4dff88 : 0xff5242;
    const spd = isBoss ? 15.5 : 14.5;
    for (const off of fan) {
      const a = baseAngle + off;
      const vx = Math.sin(a) * spd, vz = Math.cos(a) * spd;
      const sx = e.x + Math.sin(a) * 0.65, sz = e.z + Math.cos(a) * 0.65;
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.58, 8), glowingMaterial(col, 0.98));
      mesh.position.set(sx, 1.05, sz);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(vx, 0, vz).normalize());
      this.vfxContainer.add(mesh);
      this.bullets.push({ mesh, x: sx, y: 1.05, z: sz, vx, vz, damage: isBoss ? 22 : 18, color: col, source: getBiomeEnemyLabel(e.archetype, this.floor.biome), age: 0, alive: true });
    }
    soundEngine.play(this.floor.biome === 'alien' ? 'laserShot' : 'gunshot', 0.88);
  }

  updateBullets(dt) {
    const hw = this.floor.width * 0.5, hd = this.floor.depth * 0.5;
    for (const b of this.bullets) {
      if (!b.alive) continue;
      b.age += dt; b.x += b.vx * dt; b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);
      if (b.age > 2.2 || Math.abs(b.x) > hw || Math.abs(b.z) > hd || this.isWallBlocked(b.x, b.z, 0.14)) {
        b.alive = false; this.vfxContainer.remove(b.mesh);
        this.spawnBurst(b.x, b.y, b.z, b.color, 0.4, 0.16);
        continue;
      }
      const vuln = !this.isDashing && this.lockerState.mode !== 'inside' && this.ventAnim.mode === 'none';
      if (vuln && Math.hypot(b.x - this.player.x, b.z - this.player.z) < 0.58) {
        b.alive = false; this.vfxContainer.remove(b.mesh);
        this.applyPlayerDamage(b.damage, b.source);
        if (this.phase !== 'playing') return;
      }
    }
    this.bullets = this.bullets.filter(b => b.alive);
  }

  applyPlayerDamage(amount, source) {
    if (this.transitioning || this.phase !== 'playing' || !this.run) return;
    let rem = amount;
    if (this.run.armor > 0) {
      const eff = Math.ceil(rem * 0.78);
      const abs = Math.min(this.run.armor, eff);
      this.run.armor -= abs;
      rem = Math.max(0, rem - Math.ceil(abs / 0.78));
    }
    if (rem > 0) this.run.hp = Math.max(0, this.run.hp - rem);
    this.damageFlashRem = 0.28;
    soundEngine.play('playerHit', 1.0);
    this.cameraCtrl.triggerShake(0.28);
    this.pushHUD(true);

    if (this.run.hp <= 0) {
      this.phase = 'downed';
      this.bullets.forEach(b => this.vfxContainer.remove(b.mesh));
      this.bullets = [];
      soundEngine.play('busted', 0.95);
      this.cb.onPlayerDowned?.({ source, floorIndex: this.run.floorIndex, replayCost: this.getReplayCost(), runCash: this.run.cash });
      return;
    }
    if (this.run.hp <= this.run.maxHp * 0.40 && !this.lowHpPromptShown) {
      this.lowHpPromptShown = true;
      this.phase = 'lowHpShop';
      this.setJoystick(0, 0, false);
      this.cb.onLowHpOffer?.();
    }
  }

  // MARK: - Hiding Lockers, Vents, Fuse Boxes, Terminals, Coins, Lasers & Exit Lift

  updateHidingSpots(dt) {
    const ls = this.lockerState;
    for (const h of this.floor.hidingSpots) {
      const targetAngle = (ls.spot === h && (ls.mode === 'inside' || ls.mode === 'entering')) ? 0 : -1.12;
      h.doorAngle += (targetAngle - h.doorAngle) * Math.min(1, dt * 13);
      h.doorPivot.rotation.y = h.doorAngle;
    }
    if (ls.mode === 'entering') {
      ls.timer += dt;
      const t = Math.min(1, ls.timer / 0.22);
      this.player.x = ls.startX + (ls.spot.insideX - ls.startX) * t;
      this.player.z = ls.startZ + (ls.spot.insideZ - ls.startZ) * t;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      this.ninja.root.scale.setScalar(Math.max(0.1, 1 - t * 0.9));
      if (t >= 1) { ls.mode = 'inside'; this.ninja.root.visible = false; this.floorState.inHideLocker = true; soundEngine.play('lockerClose', 0.9); }
      return;
    }
    if (ls.mode === 'exiting') {
      ls.timer += dt;
      const t = Math.min(1, ls.timer / 0.20);
      this.player.x = ls.spot.insideX + (ls.spot.exitX - ls.spot.insideX) * t;
      this.player.z = ls.spot.insideZ + (ls.spot.exitZ - ls.spot.insideZ) * t;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      this.ninja.root.scale.setScalar(0.15 + 0.85 * t);
      if (t >= 1) { this.ninja.root.scale.set(1, 1, 1); this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 }; this.floorState.inHideLocker = false; this.lockerExitCD = 0.85; }
      return;
    }
    if (ls.mode === 'none' && this.lockerExitCD <= 0 && !this.isDashing) {
      for (const h of this.floor.hidingSpots) {
        if (Math.hypot(this.player.x - h.x, this.player.z - h.z) <= h.radius && !this.input.held) {
          this.lockerState = { mode: 'entering', spot: h, timer: 0, startX: this.player.x, startZ: this.player.z };
          this.spawnBurst(h.x, 0.7, h.z, 0x4cf5a6, 0.9, 0.28);
          return;
        }
      }
    }
  }

  beginLockerExit() {
    if (this.lockerState.mode !== 'inside') return;
    this.lockerState.mode = 'exiting'; this.lockerState.timer = 0;
    this.ninja.root.visible = true;
    soundEngine.play('lockerOpen', 0.9);
  }

  updateCoins(dt) {
    const magRad = this.hasPerk('coinMagnet') ? 4.4 : 1.5;
    for (const c of this.floor.coins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.0;
      const d = Math.hypot(this.player.x - c.x, this.player.z - c.z);
      if (d < magRad) {
        c.x += ((this.player.x - c.x) / Math.max(0.01, d)) * 10 * dt;
        c.z += ((this.player.z - c.z) / Math.max(0.01, d)) * 10 * dt;
        c.mesh.position.set(c.x, 0.45, c.z);
      }
      if (d < 0.85) {
        c.collected = true; this.floor.root.remove(c.mesh);
        this.run.cash += Math.round(c.value * (this.hasPerk('coinMagnet') ? 1.2 : 1.0));
        soundEngine.play('coinPickup', 0.7);
      }
    }
  }

  updateFuseBoxes(dt) {
    for (const f of this.floor.fuseBoxes) {
      if (f.triggered) {
        if (f.canRecharge) {
          f.rechargeTimer -= dt;
          if (f.rechargeTimer <= 0) {
            f.triggered = false;
            const on = fuseWarningSignMaterial(false);
            f.signs.forEach(s => s.material = on);
            f.ring.visible = true; f.label.visible = true;
          }
        }
        continue;
      }
      if (Math.hypot(this.player.x - f.x, this.player.z - f.z) <= 1.65) this.activateFuseBox(f);
    }
  }

  activateFuseBox(f) {
    if (f.triggered) return;
    f.triggered = true; f.rechargeTimer = 14.0;
    const off = fuseWarningSignMaterial(true);
    f.signs.forEach(s => s.material = off);
    f.ring.visible = false; f.label.visible = false;
    const dur = 6.5 + (this.hasPerk('blackoutAmp') ? 4.0 : 0);
    this.blackoutRem = Math.max(this.blackoutRem, dur);
    this.ambientLight.intensity = 0.14;
    this.sunLight.intensity = 0.25;
    if (this.hasPerk('blackoutAmp')) {
      for (const e of this.floor.enemies) {
        if (e.alive && e.archetype === 'detectorDrone') { e.stunRemaining = 4.5; setAlertBadgeState(e.rig.alertBadge, 'stunned'); }
      }
    }
    this.spawnBurst(f.x, 1.0, f.z, 0xffe033, 1.5, 0.45);
    soundEngine.play('fuseCut', 0.95);
    this.cb.onBanner?.(`⚡ BLACKOUT! LIGHTS OUT (${Math.round(dur)}s)`);
  }

  updateVents(dt) {
    for (const v of this.floor.airVents) v.glow.scale.setScalar(1 + Math.sin(this.floorTime * 3.5) * 0.08);
    if (this.ventAnim.mode !== 'none') {
      const va = this.ventAnim; va.timer += dt;
      if (va.mode === 'entering') {
        const t = Math.min(1, va.timer / 0.22);
        this.ninja.root.scale.setScalar(Math.max(0.1, 1 - t * 0.9));
        if (t >= 1) {
          const safe = this.pushOutOfWalls(va.toVent.x, va.toVent.z, PLAYER_RADIUS);
          this.player.x = safe.x; this.player.z = safe.z;
          this.ninja.root.position.set(safe.x, 0, safe.z);
          va.mode = 'exiting'; va.timer = 0;
          this.spawnBurst(safe.x, 0.7, safe.z, va.toVent.isWarp ? 0xc04dff : 0x38e8ff, 1.2, 0.35);
        }
        return;
      }
      const t = Math.min(1, va.timer / 0.20);
      this.ninja.root.scale.setScalar(0.1 + 0.9 * t);
      if (t >= 1) { this.ninja.root.scale.set(1, 1, 1); this.ventAnim = { mode: 'none', fromVent: null, toVent: null, timer: 0 }; this.ventCD = 2.0; }
      return;
    }
    if (this.ventCD > 0 || this.isDashing || this.lockerState.mode !== 'none') return;
    for (const v of this.floor.airVents) {
      if (Math.hypot(this.player.x - v.x, this.player.z - v.z) <= 0.95) {
        const dest = this.floor.airVents.find(o => o.id === v.linkedId);
        if (!dest) continue;
        this.ventAnim = { mode: 'entering', fromVent: v, toVent: dest, timer: 0 };
        soundEngine.play(v.isWarp ? 'warpWhoosh' : 'ventWarp', 0.95);
        this.cb.onBanner?.(v.isWarp ? '🌀 PLASMA WORMHOLE WARP' : '💨 AIR VENT WARP');
        return;
      }
    }
  }

  updateTerminals(dt) {
    let hacking = false, best = 0;
    for (const t of this.floor.terminals) {
      if (t.label) t.label.position.y = 2.55 + Math.sin(this.floorTime * 3.2) * 0.12;
      if (t.hacked) {
        if (t.isDisruptor && this.floor.biome !== 'alien') {
          t.rechargeTimer -= dt;
          if (t.rechargeTimer <= 0) { t.hacked = false; t.progress = 0; }
        }
        continue;
      }
      if (Math.hypot(this.player.x - t.x, this.player.z - t.z) <= 2.0) {
        // Interactive Sabotage Mini-Games open immediately on approach!
        if (t.miniGame) {
          this.missionCtrl.openMiniGame(t);
          return;
        }
        hacking = true;
        t.progress = Math.min(1, t.progress + dt / 1.5);
        best = Math.max(best, t.progress);
        if (t.progress >= 1) {
          t.hacked = true;
          const ok = computerScreenMaterial(true);
          t.screens.forEach(s => s.material = ok);
          if (t.isDisruptor) {
            t.rechargeTimer = 14.0;
            this.missionCtrl.relaysDisabled += 1;
            const boss = this.floor.enemies.find(en => en.alive && en.archetype === 'bossWarden');
            if (boss) {
              const allRelaysOff = !boss.rig.isArchonDome || this.missionCtrl.relaysDisabled >= (this.floor.objective.targetRelays || 2);
              if (allRelaysOff) {
                boss.stunRemaining = 5.0; boss.bossInvulnRem = 0;
                setAlertBadgeState(boss.rig.alertBadge, 'stunned');
                this.spawnStreak(t.x, 1.5, t.z, boss.x, 1.4, boss.z, 0xc04dff);
                this.cb.onBanner?.(`⚡ ${this.floorState.bossName.toUpperCase()} SHIELD SHATTERED! STRIKE NOW!`, 2400);
              } else {
                this.cb.onBanner?.(`⚡ DECK RELAY ${this.missionCtrl.relaysDisabled}/2 DISABLED! DISABLE THE OTHER!`, 2200);
              }
            }
            soundEngine.play('thunderChain', 1.0);
          }
        }
      } else if (t.progress > 0) {
        t.progress = Math.max(0, t.progress - dt * 0.35);
      }
    }
    this.floorState.isHacking = hacking;
    this.floorState.hackProgress = best;
    if (hacking) this.floorState.interactLabel = '⚡ DISABLING RELAY';
  }

  updateLasers() {
    const blackout = this.blackoutRem > 0.01;
    for (const g of this.floor.laserGrids) {
      if (blackout) { g.active = false; g.beamGroup.visible = false; continue; }
      const pos = ((this.floorTime + g.phase) % g.cycle) / g.cycle;
      g.active = pos < g.activeFraction;
      g.beamGroup.visible = g.active;
      if (g.active && !this.isDashing && this.ventAnim.mode === 'none' && this.lockerState.mode === 'none' && this.laserHitCD <= 0) {
        if (this.distPointSeg(this.player.x, this.player.z, g.ax, g.az, g.bx, g.bz) < 0.44) {
          this.laserHitCD = 0.95;
          this.triggerRedAlert('Laser Tripwire', this.player.x, this.player.z);
          this.applyPlayerDamage(28, 'Laser Tripwire');
          return;
        }
      }
    }
  }

  updateCashOrbs(dt) {
    const rad = this.hasPerk('coinMagnet') ? 6.0 : 2.6;
    for (const o of this.cashOrbs) {
      if (o.collected) continue;
      o.mesh.rotation.y += dt * 2.2;
      const d = Math.hypot(this.player.x - o.x, this.player.z - o.z);
      if (d < rad) {
        o.x += ((this.player.x - o.x) / Math.max(0.01, d)) * 11 * dt;
        o.z += ((this.player.z - o.z) / Math.max(0.01, d)) * 11 * dt;
        o.mesh.position.set(o.x, 0.25, o.z);
      }
      if (d < 0.8) {
        o.collected = true; this.vfxContainer.remove(o.mesh);
        this.run.cash += Math.round(o.value * (this.hasPerk('coinMagnet') ? 1.2 : 1.0));
        soundEngine.play('coinPickup', 0.7);
      }
    }
    this.cashOrbs = this.cashOrbs.filter(o => !o.collected);
  }

  updateExit(dt) {
    const lift = this.floor.lift;
    if (!lift) return;
    lift.label.position.y = 3.45 + Math.sin(this.floorTime * 3.0) * 0.10;
    if (!this.exitUnlocked && this.missionCtrl.isObjectiveComplete()) {
      this.exitUnlocked = true;
      if (lift.doorCollider) lift.doorCollider.active = false;
      lift.headerSign.material = liftHeaderMaterial(true);
      lift.callLight.material = glowingMaterial(0x4cf5a6);
      lift.floorMat.material = glowingMaterial(0x4cf5a6, 0.50);
      const openLbl = makeFloatingLabel('▲ EXIT LIFT OPEN', 'rgba(8,36,24,0.95)', '#4cf5a6', '#38f59e');
      openLbl.scale.set(2.4, 0.60, 1); openLbl.position.copy(lift.label.position);
      lift.group.add(openLbl); lift.group.remove(lift.label); lift.label = openLbl;
      soundEngine.play('floorClear', 0.85);
      this.cb.onBanner?.('▲ EXIT LIFT OPEN! BOARD TO EXTRACT!');
    }
    if (this.exitUnlocked && lift.doorOpenProgress < 1) {
      lift.doorOpenProgress = Math.min(1, lift.doorOpenProgress + dt * 1.8);
      lift.leftDoor.position.x = -0.72 - lift.doorOpenProgress * 1.25;
      lift.rightDoor.position.x = 0.72 + lift.doorOpenProgress * 1.25;
    }
    if (this.exitUnlocked && Math.hypot(this.player.x - this.floor.exit.x, this.player.z - this.floor.exit.z) <= 1.65) {
      this.completeFloor();
    }
  }

  completeFloor() {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.play('floorClear', 1.0);
    this.run.floorsCleared += 1;
    this.run.cash += 130 + this.run.floorIndex * 40 + this.run.contractNumber * 30;
    this.run.xp += 60 + this.run.floorIndex * 20;
    if (this.floorState.alerts === 0 && this.floor.objective.type !== 'boss') {
      this.run.ghostFloors += 1; this.run.cash += 220; this.run.xp += 55;
      this.cb.onBanner?.('👻 GHOST BONUS! +$220');
    }
    if (this.run.floorIndex >= this.run.totalFloors) {
      this.phase = 'finished';
      this.cb.onRunFinished?.(true, null, this.run, false);
    } else {
      const pool = PERKS.filter(p => !this.run.perks.includes(p.id)).sort(() => Math.random() - 0.5).slice(0, 3);
      this.phase = 'perk';
      this.cb.onPerkOffer?.(this.run.floorIndex, pool);
    }
  }

  // MARK: - Raycasted Wall-Occluded Vision Cones, Collision Solver & 3D VFX

  raycastSolidWalls(ox, oz, dirX, dirZ, maxDist) {
    let closest = maxDist;
    const eps = 1e-6;
    for (const w of this.floor.walls) {
      if (!w.blocksVision || w.active === false) continue;
      let tmin = 0, tmax = closest;
      if (Math.abs(dirX) < eps) { if (ox < w.minX || ox > w.maxX) continue; }
      else {
        let tx1 = (w.minX - ox) / dirX, tx2 = (w.maxX - ox) / dirX;
        if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
        tmin = Math.max(tmin, tx1); tmax = Math.min(tmax, tx2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dirZ) < eps) { if (oz < w.minZ || oz > w.maxZ) continue; }
      else {
        let tz1 = (w.minZ - oz) / dirZ, tz2 = (w.maxZ - oz) / dirZ;
        if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
        tmin = Math.max(tmin, tz1); tmax = Math.min(tmax, tz2);
        if (tmin > tmax) continue;
      }
      if (tmin >= 0 && tmin < closest) closest = tmin;
    }
    return closest;
  }

  updateClippedVisionVisual(e, effRange) {
    if (e.archetype === 'laserSniper' && e.laserBeam) {
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
      const hit = this.raycastSolidWalls(e.x, e.z, fx, fz, effRange);
      e.laserBeam.scale.set(1, Math.max(0.2, hit), 1);
      e.laserBeam.position.set(0, 1.0, -hit / 2);
      return;
    }
    if (!e.visionGeo) return;
    const pos = e.visionGeo.attributes.position, arr = pos.array;
    arr[0] = 0; arr[1] = 0.07; arr[2] = 0;
    const cosY = Math.cos(e.yaw), sinY = Math.sin(e.yaw);
    for (let i = 0; i <= CONE_SEGMENTS; i++) {
      const localA = -e.halfAngle + (2 * e.halfAngle) * (i / CONE_SEGMENTS);
      const lx = Math.sin(localA), lz = -Math.cos(localA);
      const wx = lx * cosY + lz * sinY, wz = -lx * sinY + lz * cosY;
      const hit = this.raycastSolidWalls(e.x, e.z, wx, wz, effRange);
      const idx = (i + 1) * 3;
      arr[idx] = lx * hit; arr[idx + 1] = 0.07; arr[idx + 2] = lz * hit;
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
    if (this.isStealthed || this.isDashing || this.lockerState.mode === 'entering' || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none') return false;
    return this.checkPointInVision(e, this.player.x, this.player.z, range);
  }

  updateConeColor(e) {
    if (!e.visionMat) return;
    if (e.suspicion > 0.65 || this.redAlertRem > 0.01) e.visionMat.color.setHex(0xff3b5c);
    else if (e.suspicion > 0.15 || e.highAlertTimer > 0.01) e.visionMat.color.setHex(0xff9f43);
    else e.visionMat.color.setHex(this.floor.biome === 'alien' ? 0x38f2ff : 0xffe566);
  }

  spawnCashOrbs(cx, cz, total, count) {
    const each = Math.max(20, Math.round(total / Math.max(1, count)));
    const mat = cashBillStackMaterial();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const safe = this.pushOutOfWalls(cx + Math.cos(a) * 1.0, cz + Math.sin(a) * 1.0, 0.35);
      const mesh = new THREE.Mesh(makeBeveledBoxGeo(0.46, 0.15, 0.25, 0.03), mat);
      mesh.position.set(safe.x, 0.24, safe.z);
      this.vfxContainer.add(mesh);
      this.cashOrbs.push({ mesh, x: safe.x, z: safe.z, value: each, collected: false });
    }
  }

  spawnBurst(x, y, z, color, radius, dur) {
    const mat = glowingMaterial(color, 0.58);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.44, 10, 10), mat);
    mesh.position.set(x, y, z);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur, startOp: 0.58, scaleTo: 2.2 });
  }

  spawnSlashArc(x, z, yaw, color, scale = 1.4) {
    const mat = glowingMaterial(color, 0.92);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.075, 8, 20), mat);
    mesh.position.set(x, 0.92, z);
    mesh.rotation.set(Math.PI / 2.3, yaw, 0.2);
    mesh.scale.setScalar(scale * 0.5);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.22, startOp: 0.92, scaleTo: scale * 1.35, spinY: 6 });
  }

  spawnRipple(x, z, maxR, color) {
    const mat = glowingMaterial(color, 0.80);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.030, 8, 28), mat);
    mesh.rotation.x = Math.PI / 2; mesh.position.set(x, 0.08, z);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.60, startOp: 0.80, scaleTo: Math.max(1.2, maxR * 2) });
  }

  spawnStreak(ax, ay, az, bx, by, bz, color) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const mat = glowingMaterial(color, 0.94);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), mat);
    mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.26, startOp: 0.94, scaleTo: 1.0 });
  }

  updateVFX(dt) {
    for (const v of this.vfx) {
      v.age += dt;
      const t = Math.min(1, v.age / v.dur);
      v.mesh.scale.setScalar(1 + (v.scaleTo - 1) * t);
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

  isWallBlocked(x, z, r) {
    for (const w of this.floor.walls) {
      if (w.active === false) continue;
      if (x >= w.minX - r && x <= w.maxX + r && z >= w.minZ - r && z <= w.maxZ + r) return true;
    }
    return false;
  }

  pushOutOfWalls(x, z, r) {
    let rx = x, rz = z;
    const hw = this.floor.width * 0.5 - r - 0.1, hd = this.floor.depth * 0.5 - r - 0.1;
    rx = Math.max(-hw, Math.min(hw, rx));
    rz = Math.max(this.exitUnlocked ? -hd - 1.8 : -hd, Math.min(hd, rz));
    for (let iter = 0; iter < 4; iter++) {
      for (const w of this.floor.walls) {
        if (w.active === false) continue;
        const cx = Math.max(w.minX, Math.min(rx, w.maxX));
        const cz = Math.max(w.minZ, Math.min(rz, w.maxZ));
        const dx = rx - cx, dz = rz - cz, dSq = dx * dx + dz * dz;
        if (dSq < r * r) {
          if (dSq > 1e-6) {
            const dist = Math.sqrt(dSq), push = r - dist + 0.005;
            rx += (dx / dist) * push; rz += (dz / dist) * push;
          } else {
            const dl = Math.abs(rx - w.minX), dr = Math.abs(w.maxX - rx), dt2 = Math.abs(rz - w.minZ), db = Math.abs(w.maxZ - rz);
            const m = Math.min(dl, dr, dt2, db);
            if (m === dl) rx = w.minX - r - 0.01;
            else if (m === dr) rx = w.maxX + r + 0.01;
            else if (m === dt2) rz = w.minZ - r - 0.01;
            else rz = w.maxZ + r + 0.01;
          }
        }
      }
    }
    return { x: rx, z: rz };
  }

  resolveWallsSubstepped(x, z, dx, dz, r) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.10));
    const sx = dx / steps, sz = dz / steps;
    let rx = x, rz = z;
    for (let i = 0; i < steps; i++) {
      if (!this.isWallBlocked(rx + sx, rz, r)) rx += sx;
      if (!this.isWallBlocked(rx, rz + sz, r)) rz += sz;
      const c = this.pushOutOfWalls(rx, rz, r);
      rx = c.x; rz = c.z;
    }
    return { x: rx, z: rz };
  }

  safeDashDestination(ax, az, bx, bz, r) {
    let lx = ax, lz = az;
    for (let i = 1; i <= 16; i++) {
      const t = i / 16, cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      if (this.isWallBlocked(cx, cz, r)) break;
      lx = cx; lz = cz;
    }
    return this.pushOutOfWalls(lx, lz, r);
  }

  hasClearMovePath(ax, az, bx, bz) {
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      if (this.isWallBlocked(ax + (bx - ax) * t, az + (bz - az) * t, 0.16)) return false;
    }
    return true;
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
      inHideLocker: this.floorState.inHideLocker,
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
