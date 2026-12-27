import * as THREE from '../vendor/three.module.min.js';
import { ENEMY_STATS, PERKS } from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { makeNinjaRig, setAlertBadgeState, setNinjaExpression } from './clayCharacters.js';
import { CameraController } from './cameraController.js';
import { generateFloor, CONE_SEGMENTS } from './levelGenerator.js';
import {
  glowingMaterial,
  computerScreenMaterial,
  fuseWarningSignMaterial,
  liftHeaderMaterial,
  makeFloatingLabel,
  cashBillStackMaterial,
  clayMaterial,
  metalMaterial
} from './textures.js';

const PLAYER_RADIUS = 0.54;

export class GameEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b2838);
    this.scene.fog = new THREE.Fog(0x1b2838, 38, 82);

    this.cameraCtrl = new CameraController(window.innerWidth / Math.max(1, window.innerHeight));
    this.cameraCtrl.onOffsetChange = (isOffset) => this.cb.onRecenterVisible?.(isOffset);

    this.floorContainer = new THREE.Group();
    this.vfxContainer = new THREE.Group();
    this.scene.add(this.floorContainer, this.vfxContainer);

    // Bright Tactile Claymation Diorama Lighting
    this.ambientLight = new THREE.AmbientLight(0xdce6f2, 1.15);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xf6faff, 0x4b5c6e, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
    this.sunLight.position.set(12, 26, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 64;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.PointLight(0xfff0d4, 1.1, 14, 1.5);
    this.fillLight.position.set(0, 4.5, 1.2);
    this.scene.add(this.fillLight);

    // Whole-floor Red Emergency Alarm Light (pulses crimson during 10s Red Alert!)
    this.alarmLight = new THREE.PointLight(0xff1e2e, 0, 56, 0.7);
    this.alarmLight.position.set(0, 12, 0);
    this.scene.add(this.alarmLight);

    this.phase = 'idle';
    this.floor = null;
    this.ninja = null;
    this.loadout = null;
    this.baseLoadout = null;
    this.player = { x: 0, z: 0, yaw: 0, walkPhase: 0 };
    this.input = { dx: 0, dy: 0, held: false, wasHeld: false };

    this.vfx = [];
    this.shards = [];
    this.cashOrbs = [];
    this.bullets = [];
    this.run = null;
    this.floorStartSnapshot = null;

    this.lastTime = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cameraCtrl.resize(w, h);
  }

  setJoystick(dx, dy, held) {
    this.input.dx = dx;
    this.input.dy = dy;
    this.input.held = held;
  }

  hasPerk(id) {
    return this.run && this.run.perks.includes(id);
  }

  getReplayCost() {
    const floorIdx = this.run?.floorIndex || 1;
    const replays = this.run?.replayCount || 0;
    return 100 + (floorIdx - 1) * 35 + replays * 25;
  }

  startNewContract(loadout, contract = null) {
    this.baseLoadout = loadout;
    this.loadout = loadout;
    this.contract = contract;
    this.run = {
      seed: Math.floor(Math.random() * 99999) + 1,
      floorIndex: 1,
      totalFloors: 5,
      hp: 100,
      maxHp: 100,
      armor: 0,
      maxArmor: 50,
      cash: 0,
      xp: 0,
      combo: 1.0,
      comboTimer: 0,
      comboMax: 6.0,
      maxCombo: 1.0,
      perks: [],
      kos: 0,
      hacks: 0,
      coinsCollected: 0,
      ghostFloors: 0,
      floorsCleared: 0,
      replayCount: 0
    };
    this.loadFloor(1, false);
    this.phase = 'playing';
    this.pushHUD(true);
  }

  selectPerkAndAdvance(perkId) {
    if (!this.run) return;
    this.run.perks.push(perkId);
    if (perkId === 'comboMaster') this.run.comboMax = 9.0;
    this.loadout = this.baseLoadout;
    this.run.armor = 0;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + 25);
    this.run.floorIndex += 1;
    this.loadFloor(this.run.floorIndex, false);
    this.phase = 'playing';
    const perkObj = PERKS.find(p => p.id === perkId);
    if (perkObj) this.cb.onBanner?.(`PERK: ${perkObj.title.toUpperCase()}`);
    this.pushHUD(true);
  }

  // Tactical Low-HP Field Supply Actions
  applyBandage() {
    if (!this.run) return;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + 55);
    if (this.run.hp > this.run.maxHp * 0.45) this.lowHpPromptShown = false;
    soundEngine.play('bandageHeal', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x4cf5a6, 1.35, 0.45);
    this.cb.onBanner?.('🩹 BANDAGE APPLIED! (+55 HP)');
    this.pushHUD(true);
  }

  applyProtectiveGear() {
    if (!this.run) return;
    this.run.armor = this.run.maxArmor;
    soundEngine.play('gearEquip', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x4de0ff, 1.45, 0.45);
    this.cb.onBanner?.('🛡️ KEVLAR GEAR EQUIPPED! (+50 ARMOR)');
    this.pushHUD(true);
  }

  equipTempPowerForFloor(newLoadout) {
    if (!this.run || !this.floor) return;
    this.loadout = newLoadout;
    const wasVisible = this.ninja ? this.ninja.root.visible : true;
    if (this.ninja) this.floorContainer.remove(this.ninja.root);
    this.ninja = makeNinjaRig(this.loadout);
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.ninja.root.rotation.y = this.player.yaw;
    this.ninja.root.visible = wasVisible;
    this.floorContainer.add(this.ninja.root);

    this.autoStrikeCD = 0;
    soundEngine.play('gearEquip', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, newLoadout.element.hex, 1.45, 0.45);
    this.cb.onBanner?.(`⚡ ${newLoadout.power.name.toUpperCase()} EQUIPPED!`);
    this.pushHUD(true);
  }

  resumeFromModal() {
    if (!this.run || !this.floor) return;
    this.input.dx = 0;
    this.input.dy = 0;
    this.input.held = false;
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
      this.run.coinsCollected = snap.coinsCollected;
      this.run.ghostFloors = snap.ghostFloors;
      this.run.maxCombo = snap.maxCombo;
    } else {
      this.run.cash = Math.max(0, this.run.cash - cashDeductedFromRun);
    }
    this.run.hp = this.run.maxHp;
    this.run.armor = 0;
    this.run.combo = 1.0;
    this.run.comboTimer = 0;
    this.run.replayCount += 1;
    this.loadFloor(this.run.floorIndex, true);
    this.phase = 'playing';
    soundEngine.play('gearEquip', 0.9);
    this.cb.onBanner?.(`🔄 FLOOR ${this.run.floorIndex} REPLAY · PROGRESS KEPT!`);
    this.pushHUD(true);
  }

  forfeitContract(source) {
    if (!this.run) return;
    this.phase = 'finished';
    this.run.cash = 0;
    this.run.xp = 0;
    this.run.floorsCleared = 0;
    this.cb.onRunFinished?.(false, `Eliminated by ${source} — contract forfeited ($0 earned)`, this.run, true);
  }

  loadFloor(index, isReplay = false) {
    this.floorContainer.clear();
    this.vfxContainer.clear();
    this.vfx = [];
    this.shards = [];
    this.cashOrbs = [];
    this.bullets = [];
    this.playerProjectiles = [];
    this.pullAnims = [];

    if (!isReplay && this.run) {
      this.floorStartSnapshot = {
        cash: this.run.cash,
        xp: this.run.xp,
        kos: this.run.kos,
        hacks: this.run.hacks,
        coinsCollected: this.run.coinsCollected,
        ghostFloors: this.run.ghostFloors,
        maxCombo: this.run.maxCombo
      };
    }

    this.floor = generateFloor(index, this.run.seed + index * 31, this.contract);
    this.floorContainer.add(this.floor.root);

    this.ninja = makeNinjaRig(this.loadout);
    const cleanSpawn = this.pushOutOfWalls(this.floor.spawn.x, this.floor.spawn.z, PLAYER_RADIUS);
    this.player = { x: cleanSpawn.x, z: cleanSpawn.z, yaw: 0, walkPhase: 0 };
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.ninja.root.visible = true; // Always visible — even on the Mobile Sniper Balcony!
    this.floorContainer.add(this.ninja.root);

    const c = this.floor.contract;
    this.scene.background.setHex(c?.bgHex ?? 0x1b2838);
    this.scene.fog.color.setHex(c?.bgHex ?? 0x1b2838);
    this.ambientLight.color.setHex(c?.ambientHex ?? 0xdce6f2);
    this.ambientLight.intensity = 1.15;
    this.hemiLight.color.setHex(0xf6faff);
    this.hemiLight.intensity = 1.05;
    this.sunLight.color.setHex(c?.sunHex ?? 0xfff4e0);
    this.sunLight.intensity = 1.85;
    this.alarmLight.intensity = 0;

    this.cameraCtrl.camera.fov = 44;
    this.cameraCtrl.camera.updateProjectionMatrix();
    this.cameraCtrl.configureForFloor(this.player, this.floor.width * 0.5, this.floor.depth * 0.5);

    // Mobile Sniper Overwatch state + 3D ground crosshair & laser sightline!
    this.sniper = {
      active: this.floor.mode === 'sniper',
      aimX: 0,
      aimZ: -2.0,
      zoom: 1,
      fireCD: 0,
      recoil: 0,
      completing: false,
      lastShotPos: null,
      retaliateRem: 0,
      retaliateCD: 0,
      reticleGroup: null,
      laserLine: null,
      perchWarnMesh: null
    };
    if (this.sniper.active) {
      const rg = new THREE.Group();
      const rOuter = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 28), glowingMaterial(0x62ecff, 0.92));
      rOuter.rotation.x = -Math.PI / 2;
      const rInner = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.22, 16), glowingMaterial(0xff3b47, 0.96));
      rInner.rotation.x = -Math.PI / 2;
      rg.add(rOuter, rInner);
      rg.position.set(this.sniper.aimX, 0.09, this.sniper.aimZ);
      this.vfxContainer.add(rg);
      this.sniper.reticleGroup = rg;

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(this.player.x, 1.15, this.player.z),
        new THREE.Vector3(this.sniper.aimX, 0.65, this.sniper.aimZ)
      ]);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x62ecff, transparent: true, opacity: 0.48 });
      const laserLine = new THREE.Line(lineGeo, lineMat);
      this.vfxContainer.add(laserLine);
      this.sniper.laserLine = laserLine;
    }

    this.floorTime = 0;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashDuration = 0.17;
    this.dashStart = { x: 0, z: 0 };
    this.dashEnd = { x: 0, z: 0 };
    this.dashTarget = null;
    this.autoStrikeCD = 0;
    this.ventCD = 0;
    this.lockerExitCD = 0;
    this.smokeCD = 0;
    this.smokePos = null;
    this.smokeRem = 0;
    this.invisRem = 0;
    this.blackoutRem = 0;
    this.redAlertRem = 0;
    this.bodyAlertRem = 0;
    this.bodyAlertMax = 15.0;
    this.bodyAlertLabel = 'BODY ALERT';
    this.alarmPulseTimer = 0;
    this.laserHitCD = 0;
    this.gasTickCD = 0;
    this.damageFlashRem = 0;
    this.lowHpPromptShown = (this.run.hp <= this.run.maxHp * 0.40);
    this.lastDamageSource = 'Guard';
    this.footstepTimer = 0;
    this.trailTimer = 0;
    this.hackTickTimer = 0;
    this.exitUnlocked = false;
    this.transitioning = false;
    this.input.wasHeld = false;

    this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 };
    this.ventAnim = { mode: 'none', fromVent: null, toVent: null, timer: 0 };

    this.floorState = {
      kos: 0,
      hacks: 0,
      rescues: 0,
      sabotages: 0,
      bossDefeated: false,
      alerts: 0,
      suspicion: 0,
      isHiding: true,
      inHideLocker: false,
      isHacking: false,
      hackProgress: 0,
      interactLabel: '💻 HACKING',
      bossHp: 0,
      bossMaxHp: 0,
      bossName: c?.bossName || 'Facility Boss',
      highAlertActive: false
    };
    const boss = this.floor.enemies.find(e => e.archetype === 'bossWarden');
    if (boss) {
      this.floorState.bossHp = boss.health;
      this.floorState.bossMaxHp = boss.maxHealth;
      this.floorState.bossName = boss.bossName || c?.bossName || 'Facility Boss';
      boss.attackCycle = 0;
    }

    for (const e of this.floor.enemies) {
      e.fireCD = 0.25;
      e.combatAlert = false;
      this.updateClippedVisionVisual(e, e.visionRange);
    }

    this.cb.onMissionBrief?.({
      title: `FLOOR ${index}/5 · ${this.floor.zone.name}`,
      brief: this.floor.missionBrief,
      checklist: this.floor.checklist || [],
      objective: this.floor.objective
    });
  }

  get isObjectiveComplete() {
    if (!this.floor) return false;
    const obj = this.floor.objective;
    const fs = this.floorState;
    if (obj.type === 'elimination' || obj.type === 'sniper') return fs.kos >= obj.targetKOs;
    if (obj.type === 'dataHeist') return fs.hacks >= obj.targetHacks;
    if (obj.type === 'rescue') return fs.rescues >= obj.targetRescues;
    if (obj.type === 'sabotage') return fs.sabotages >= obj.targetSabotages;
    if (obj.type === 'hybrid') return fs.kos >= obj.targetKOs && fs.hacks >= obj.targetHacks;
    if (obj.type === 'boss') return fs.bossDefeated;
    return false;
  }

  get objectiveText() {
    if (!this.floor) return '';
    const obj = this.floor.objective;
    const fs = this.floorState;
    if (obj.type === 'sniper') return `GOAL: SNIPE ${Math.min(fs.kos, obj.targetKOs)}/${obj.targetKOs}`;
    if (this.isObjectiveComplete) return 'GOAL: TAKE EXIT LIFT';
    if (obj.type === 'elimination') return `GOAL: KO ${Math.min(fs.kos, obj.targetKOs)}/${obj.targetKOs}`;
    if (obj.type === 'dataHeist') return `GOAL: HACK ${Math.min(fs.hacks, obj.targetHacks)}/${obj.targetHacks}`;
    if (obj.type === 'rescue') return `GOAL: RESCUE ${Math.min(fs.rescues, obj.targetRescues)}/${obj.targetRescues}`;
    if (obj.type === 'sabotage') return `GOAL: SABOTAGE ${Math.min(fs.sabotages, obj.targetSabotages)}/${obj.targetSabotages}`;
    if (obj.type === 'hybrid') return `GOAL: KO ${Math.min(fs.kos, obj.targetKOs)}/${obj.targetKOs} · HACK ${Math.min(fs.hacks, obj.targetHacks)}/${obj.targetHacks}`;
    return `GOAL: DEFEAT ${(this.floorState.bossName || 'BOSS').toUpperCase()}`;
  }

  get isStealthed() {
    if (this.invisRem > 0.01) return true;
    if (this.smokePos && this.smokeRem > 0.01) {
      if (Math.hypot(this.player.x - this.smokePos.x, this.player.z - this.smokePos.z) <= 1.85) return true;
    }
    return false;
  }

  // MARK: - Mobile Sniper Overwatch Controls + Guard Retaliation (Floor 3!)

  panSniperAim(dx, dy) {
    if (!this.sniper?.active || !this.floor) return;
    const sens = this.sniper.zoom > 1.5 ? 0.024 : 0.048;
    const halfW = this.floor.width * 0.5 - 0.8;
    this.sniper.aimX = Math.max(-halfW, Math.min(halfW, this.sniper.aimX + dx * sens));
    // Clamp aim to the courtyard below (z = -12.6 .. +6.4)
    this.sniper.aimZ = Math.max(-12.6, Math.min(6.4, this.sniper.aimZ + dy * sens));
  }

  toggleSniperZoom() {
    if (!this.sniper?.active) return;
    this.sniper.zoom = this.sniper.zoom > 1.5 ? 1 : 2.5;
    soundEngine.play('uiTap', 0.9);
  }

  triggerSniperRetaliation(alertX, alertZ, bannerText = '🚨 BODY FOUND! GUARDS RETALIATING — RELOCATE!') {
    if (!this.sniper?.active) return;
    const targetPos = this.sniper.lastShotPos || { x: this.player.x, z: this.player.z };
    this.sniper.lastShotPos = { x: targetPos.x, z: targetPos.z };
    this.sniper.retaliateRem = Math.max(this.sniper.retaliateRem, 11.0);
    this.sniper.retaliateCD = Math.min(this.sniper.retaliateCD || 0.7, 0.65);

    // Visual red danger zone on the Sniper Balcony showing where guards are returning fire!
    if (this.sniper.perchWarnMesh) {
      this.vfxContainer.remove(this.sniper.perchWarnMesh);
    }
    const warn = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.32, 24),
      glowingMaterial(0xff3044, 0.92)
    );
    warn.rotation.x = -Math.PI / 2;
    warn.position.set(targetPos.x, 0.17, targetPos.z);
    this.vfxContainer.add(warn);
    this.sniper.perchWarnMesh = warn;

    this.cb.onBanner?.(bannerText, 2400);
    this.alertGuardsToLocation(alertX, alertZ, 11.5, true, 'RETALIATION ALERT');
  }

  fireSniperShot() {
    if (this.phase !== 'playing' || !this.sniper?.active || this.sniper.fireCD > 0.01 || this.transitioning) return;
    if (this.lockerState.mode === 'inside' || this.lockerState.mode === 'entering') {
      this.cb.onBanner?.('🗄️ EXIT LOCKER TO FIRE!', 1100);
      return;
    }
    this.sniper.fireCD = 0.55;
    this.sniper.recoil = 0.45;
    this.sniper.lastShotPos = { x: this.player.x, z: this.player.z };
    soundEngine.play('sniperShot', 1.0);

    const tx = this.sniper.aimX;
    const tz = this.sniper.aimZ;
    // Turn sniper ninja toward target & fire bright elemental tracer from ninja's rifle!
    this.player.yaw = Math.atan2(-(tx - this.player.x), -(tz - this.player.z));
    this.ninja.root.rotation.y = this.player.yaw;
    this.spawnStreak(this.player.x, 1.18, this.player.z, tx, 0.72, tz, this.loadout.element.hex);
    this.spawnBurst(this.player.x, 1.18, this.player.z, this.loadout.element.hex, 0.55, 0.16);
    this.spawnBurst(tx, 0.7, tz, this.loadout.element.hex, 0.9, 0.25);

    // 1. Check Explosive Fuel Barrels first!
    for (const b of this.floor.barrels) {
      if (!b.exploded && Math.hypot(b.x - tx, b.z - tz) <= 1.2) {
        this.detonateBarrel(b);
        return;
      }
    }
    // 2. Check Fuse Box (shoot to trigger blackout & stun!)
    for (const f of this.floor.fuseBoxes) {
      if (!f.triggered && Math.hypot(f.x - tx, f.z - tz) <= 1.3) {
        this.activateFuseBox(f);
        return;
      }
    }
    // 3. Check Enemy Headshot!
    let hitEnemy = null, bestD = 1.32;
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - tx, e.z - tz);
      if (d < bestD) { bestD = d; hitEnemy = e; }
    }
    if (hitEnemy) {
      this.damageEnemy(hitEnemy);
      this.cb.onBanner?.('🎯 SNIPER ELIMINATION! RELOCATE IF SPOTTED!', 1500);
    } else {
      // Missed shot alerts guards & triggers counter-fire at your firing perch!
      this.spawnRipple(tx, tz, 4.5, 0xff9f43);
      this.triggerSniperRetaliation(tx, tz, '💥 SHOT HEARD! GUARDS RETURNING FIRE — MOVE!');
    }
  }

  detonateBarrel(b) {
    if (b.exploded) return;
    b.exploded = true;
    this.floor.root.remove(b.node);
    soundEngine.play('bombExplode', 1.0);
    soundEngine.play('glassBreak', 0.85);
    this.cameraCtrl.triggerShake(0.45);
    this.spawnBurst(b.x, 1.0, b.z, 0xff5a1f, 3.4, 0.58);
    this.spawnRipple(b.x, b.z, b.blastRadius, 0xff8c00);

    let kills = 0;
    for (const e of this.floor.enemies) {
      if (e.alive && Math.hypot(e.x - b.x, e.z - b.z) <= b.blastRadius) {
        this.damageEnemy(e);
        kills += 1;
      }
    }
    this.cb.onBanner?.(kills >= 2 ? `💥 BARREL MULTI-KILL (x${kills})!` : '💥 FUEL BARREL DETONATED!');
    if (this.sniper?.active) {
      this.triggerSniperRetaliation(b.x, b.z, '💥 BLAST ALERT! GUARDS RETALIATING — MOVE COVER!');
    } else {
      this.alertGuardsToLocation(b.x, b.z, 12.0, false, '💥 BLAST ALERT');
    }
  }

  triggerThunderChain(ox, oz, radius, stunDur = 3.0) {
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - ox, e.z - oz) <= radius) {
        e.stunRemaining = Math.max(e.stunRemaining, stunDur);
        setAlertBadgeState(e.rig.alertBadge, 'stunned');
        this.spawnStreak(ox, 0.9, oz, e.x, 0.9, e.z, 0xffe600);
      }
    }
    for (const f of this.floor.fuseBoxes) {
      if (!f.triggered && Math.hypot(f.x - ox, f.z - oz) <= radius + 1.2) {
        this.activateFuseBox(f);
      }
    }
  }

  setNinjaOpacity(alpha) {
    if (!this.ninja) return;
    this.ninja.root.traverse(obj => {
      if (obj.isMesh && obj.material && obj !== this.ninja.aura) {
        obj.material.transparent = alpha < 0.99;
        obj.material.opacity = alpha;
      }
    });
  }

  // MARK: - Main 60fps Loop

  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = this.lastTime ? Math.min(0.05, (now - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = now;

    if (this.phase === 'playing' && this.floor && !this.transitioning) {
      this.step(dt);
    }
    if (this.floor) {
      this.renderer.render(this.scene, this.cameraCtrl.camera);
    }
  }

  step(dt) {
    this.floorTime += dt;
    if (this.autoStrikeCD > 0) this.autoStrikeCD = Math.max(0, this.autoStrikeCD - dt);
    if (this.ventCD > 0) this.ventCD = Math.max(0, this.ventCD - dt);
    if (this.lockerExitCD > 0) this.lockerExitCD = Math.max(0, this.lockerExitCD - dt);
    if (this.laserHitCD > 0) this.laserHitCD = Math.max(0, this.laserHitCD - dt);
    if (this.gasTickCD > 0) this.gasTickCD = Math.max(0, this.gasTickCD - dt);
    if (this.damageFlashRem > 0) this.damageFlashRem = Math.max(0, this.damageFlashRem - dt);
    if (this.smokeCD > 0) this.smokeCD = Math.max(0, this.smokeCD - dt);

    if (this.invisRem > 0) {
      this.invisRem = Math.max(0, this.invisRem - dt);
      if (this.invisRem <= 0.01) this.setNinjaOpacity(1.0);
    }
    if (this.smokeRem > 0) {
      this.smokeRem = Math.max(0, this.smokeRem - dt);
      if (this.smokeRem <= 0.01) this.smokePos = null;
    }
    if (this.blackoutRem > 0) {
      this.blackoutRem = Math.max(0, this.blackoutRem - dt);
      if (this.blackoutRem <= 0.01) {
        this.ambientLight.intensity = 1.15;
        this.hemiLight.intensity = 1.05;
        this.sunLight.intensity = 1.85;
      }
    }
    if (this.run.comboTimer > 0) {
      this.run.comboTimer = Math.max(0, this.run.comboTimer - dt);
      if (this.run.comboTimer <= 0.01) this.run.combo = 1.0;
    }

    this.updateRedAlert(dt);

    // 🎯 FLOOR 3 MOBILE SNIPER OVERWATCH MODE (Walkable Balcony + Cover + Lockers + Guard Retaliation!)
    if (this.sniper?.active) {
      const moving = this.updatePlayer(dt);
      this.updateHidingSpots(dt);

      if (this.sniper.fireCD > 0) this.sniper.fireCD = Math.max(0, this.sniper.fireCD - dt);
      if (this.sniper.recoil > 0) this.sniper.recoil = Math.max(0, this.sniper.recoil - dt * 2.8);

      // Update 3D crosshair & laser sightline
      if (this.sniper.reticleGroup) {
        this.sniper.reticleGroup.position.set(this.sniper.aimX, 0.09, this.sniper.aimZ);
        this.sniper.reticleGroup.rotation.y += dt * 1.8;
      }
      if (this.sniper.laserLine) {
        const showLaser = this.lockerState.mode !== 'inside' && this.lockerState.mode !== 'entering';
        this.sniper.laserLine.visible = showLaser;
        if (showLaser) {
          const pos = this.sniper.laserLine.geometry.attributes.position;
          pos.setXYZ(0, this.player.x, 1.15, this.player.z);
          pos.setXYZ(1, this.sniper.aimX, 0.65, this.sniper.aimZ);
          pos.needsUpdate = true;
        }
      }

      // Guard Retaliation Counter-Fire toward player's last firing spot!
      if (this.sniper.retaliateRem > 0) {
        this.sniper.retaliateRem = Math.max(0, this.sniper.retaliateRem - dt);
        this.sniper.retaliateCD -= dt;
        if (this.sniper.perchWarnMesh) {
          const pulse = 1 + Math.sin(this.floorTime * 10) * 0.12;
          this.sniper.perchWarnMesh.scale.setScalar(pulse);
        }
        if (this.sniper.retaliateCD <= 0 && this.sniper.lastShotPos) {
          this.sniper.retaliateCD = 1.05;
          const shooters = this.floor.enemies.filter(e => e.alive && e.stunRemaining <= 0.01);
          if (shooters.length > 0) {
            const shooter = shooters[Math.floor(Math.random() * shooters.length)];
            // Aim at player's LAST KNOWN firing spot (with slight live tracking if player stayed in the open right there!)
            const distFromLast = Math.hypot(this.player.x - this.sniper.lastShotPos.x, this.player.z - this.sniper.lastShotPos.z);
            const aimTarget = (distFromLast < 2.2 && this.lockerState.mode !== 'inside')
              ? { x: this.player.x, z: this.player.z }
              : this.sniper.lastShotPos;
            this.fireRetaliationShot(shooter, aimTarget.x, aimTarget.z);
          }
        }
        if (this.sniper.retaliateRem <= 0.01 && this.sniper.perchWarnMesh) {
          this.vfxContainer.remove(this.sniper.perchWarnMesh);
          this.sniper.perchWarnMesh = null;
        }
      }

      // Camera: Unzoomed shows BOTH walkable Sniper Balcony (your ninja + cover/lockers) AND Courtyard;
      // Zoomed (2.5x) locks smoothly into precision Sniper Scope!
      const cam = this.cameraCtrl.camera;
      const zoomed = this.sniper.zoom > 1.5;
      const targetFov = zoomed ? 22 : 48;
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 10);
      cam.updateProjectionMatrix();
      if (zoomed) {
        cam.position.set(this.sniper.aimX * 0.45, 22.0, this.sniper.aimZ * 0.35 + 16.5);
        cam.lookAt(this.sniper.aimX, 0.7 + this.sniper.recoil * 1.4, this.sniper.aimZ);
      } else {
        const camX = this.player.x * 0.42 + this.sniper.aimX * 0.25;
        cam.position.set(camX, 22.5, 23.2);
        cam.lookAt(this.sniper.aimX * 0.55 + this.player.x * 0.25, 0.5, this.sniper.aimZ * 0.45 + 3.2);
      }
      this.fillLight.position.set(this.player.x, 6.0, this.player.z - 2.0);

      this.updateCorpses(dt);
      this.updateEnemies(dt);
      this.updateBullets(dt);
      this.updateExit(dt);
      this.updateCashOrbs(dt);
      this.updateVFX(dt);
      this.updateShards(dt);
      this.pushHUD(false);
      return;
    }

    const moving = this.updatePlayer(dt);
    this.cameraCtrl.update(dt, this.player, moving);
    this.fillLight.position.set(this.player.x, 4.5, this.player.z + 1.2);

    const canInteract = !this.isDashing && this.lockerState.mode === 'none' && this.ventAnim.mode === 'none';
    if (canInteract && this.autoStrikeCD <= 0) this.checkAutoStrike();
    this.updateHidingSpots(dt);
    if (canInteract) {
      this.updateCoins(dt);
      this.updateBreakables();
      this.updateFuseBoxes(dt);
      this.updateTerminals(dt);
      this.updateHostages(dt);
      this.updateSabotageTargets(dt);
      this.updateCashOrbs(dt);
      this.updateExit(dt);
    } else {
      this.updateSabotageTargets(dt, true); // Armed C4 still ticks down even while hiding in a locker!
      this.updateExit(dt);
    }
    this.updatePlayerProjectiles(dt);
    this.updatePullAnims(dt);
    this.updateBossBombs(dt);
    this.updateGasClouds(dt);
    this.updateHazards(dt);
    this.updateCorpses(dt);
    this.updateLasers(dt);
    this.updateVents(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updateVFX(dt);
    this.updateShards(dt);
    this.pushHUD(false);
  }

  spawnPoof(x, z, color = 0xdff6ff) {
    // Crisp multi-puff ninja smoke poof for locker & vent enter/exit!
    this.spawnBurst(x, 0.72, z, color, 1.05, 0.34);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
      this.spawnBurst(x + Math.cos(a) * 0.34, 0.45 + Math.random() * 0.45, z + Math.sin(a) * 0.34, color, 0.58, 0.30);
    }
  }

  enterLocker(spot) {
    this.lockerState = {
      mode: 'entering',
      spot,
      timer: 0,
      startX: this.player.x,
      startZ: this.player.z
    };
    spot.occupied = true;
    this.floorState.isHiding = true;
    this.floorState.inHideLocker = true;
    soundEngine.play('poof', 0.85);
    this.spawnPoof(this.player.x, this.player.z, 0xc8f4ff);
  }

  exitLocker() {
    const spot = this.lockerState.spot;
    if (!spot) {
      this.lockerState.mode = 'none';
      return;
    }
    spot.occupied = false;
    this.lockerState = {
      mode: 'exiting',
      spot,
      timer: 0,
      startX: spot.insideX,
      startZ: spot.insideZ
    };
    this.ninja.root.visible = true;
    this.ninja.root.position.set(spot.insideX, 0, spot.insideZ);
    this.ninja.root.scale.setScalar(0.22);
    this.floorState.inHideLocker = false;
    soundEngine.play('lockerOpen', 0.92);
    soundEngine.play('poof', 0.82);
    this.spawnPoof(spot.exitX, spot.exitZ, 0xc8f4ff);
  }

  updatePlayer(dt) {
    if (this.ninja.orbitGroup) {
      this.ninja.orbitGroup.rotation.y += dt * 2.6;
    }

    // Vent enter/exit poof animation handles player transform while active
    if (this.ventAnim.mode !== 'none') {
      return false;
    }

    // Locker enter / completely-inside / exit poof animation
    if (this.lockerState.mode !== 'none') {
      const ls = this.lockerState;
      const spot = ls.spot;
      if (ls.mode === 'entering') {
        ls.timer += dt;
        const t = Math.min(1, ls.timer / 0.22);
        const e = 1 - Math.pow(1 - t, 2);
        this.player.x = ls.startX + (spot.insideX - ls.startX) * e;
        this.player.z = ls.startZ + (spot.insideZ - ls.startZ) * e;
        this.ninja.root.position.set(this.player.x, 0, this.player.z);
        const sc = Math.max(0.08, 1 - e * 0.92);
        this.ninja.root.scale.setScalar(sc);
        if (t >= 1) {
          ls.mode = 'inside';
          ls.timer = 0;
          this.ninja.root.visible = false; // Completely inside locker — ZERO poking out!
          this.ninja.root.scale.set(1, 1, 1);
          soundEngine.play('lockerClose', 0.95);
        }
        return false;
      }
      if (ls.mode === 'inside') {
        this.floorState.isHiding = true;
        this.floorState.inHideLocker = true;
        this.player.x = spot.insideX;
        this.player.z = spot.insideZ;
        const dir = this.cameraCtrl.worldMoveDir(this.input.dx, this.input.dy);
        if (this.input.held && dir.mag > 0.14) {
          this.exitLocker();
        }
        return false;
      }
      if (ls.mode === 'exiting') {
        ls.timer += dt;
        const t = Math.min(1, ls.timer / 0.20);
        const e = 1 - Math.pow(1 - t, 3);
        const target = this.pushOutOfWalls(spot.exitX, spot.exitZ, PLAYER_RADIUS);
        this.player.x = ls.startX + (target.x - ls.startX) * e;
        this.player.z = ls.startZ + (target.z - ls.startZ) * e;
        this.ninja.root.position.set(this.player.x, 0, this.player.z);
        const sc = 0.22 + 0.78 * e + Math.sin(t * Math.PI) * 0.10;
        this.ninja.root.scale.setScalar(sc);
        if (t >= 1) {
          this.ninja.root.scale.set(1, 1, 1);
          this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 };
          this.lockerExitCD = 0.65;
        }
        return true;
      }
    }

    if (this.isDashing) {
      this.dashTimer += dt;
      const t = Math.min(1, this.dashTimer / Math.max(0.01, this.dashDuration));
      const e = 1 - Math.pow(1 - t, 3);
      const rawX = this.dashStart.x + (this.dashEnd.x - this.dashStart.x) * e;
      const rawZ = this.dashStart.z + (this.dashEnd.z - this.dashStart.z) * e;
      const safe = this.pushOutOfWalls(rawX, rawZ, PLAYER_RADIUS);
      this.player.x = safe.x;
      this.player.z = safe.z;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      this.ninja.bodyPivot.scale.set(0.86, 1.18, 1.15);
      if (t >= 1) {
        this.isDashing = false;
        this.ninja.bodyPivot.scale.set(1, 1, 1);
        if (this.dashTarget) {
          const tgt = this.dashTarget;
          this.dashTarget = null;
          this.finishAutoStrike(tgt);
        }
      }
      return true;
    }

    if (this.input.wasHeld && !this.input.held) {
      soundEngine.play('hideDuck', 0.75);
      if (this.hasPerk('smokeOnRelease') && this.smokeCD <= 0) {
        this.smokeCD = 6.0;
        this.smokePos = { x: this.player.x, z: this.player.z };
        this.smokeRem = 2.5;
        this.spawnBurst(this.player.x, 0.7, this.player.z, 0xc2ccd6, 1.6, 2.5);
        this.cb.onBanner?.('SMOKE COVER');
      }
    }
    this.input.wasHeld = this.input.held;

    const dir = this.cameraCtrl.worldMoveDir(this.input.dx, this.input.dy);
    const moving = this.input.held && dir.mag > 0.07;

    if (moving) {
      this.floorState.isHiding = false;
      const speed = 5.55 * (this.loadout.power?.speedMul || 1.0) * (this.hasPerk('silentSpeed') ? 1.25 : 1.0);
      const next = this.resolveWallsSubstepped(this.player.x, this.player.z, dir.x * speed * dt, dir.z * speed * dt, PLAYER_RADIUS);
      this.player.x = next.x;
      this.player.z = next.z;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);

      const targetYaw = Math.atan2(-dir.x, -dir.z);
      this.player.yaw = this.lerpAngle(this.player.yaw, targetYaw, Math.min(1, dt * 15));
      this.ninja.root.rotation.y = this.player.yaw;

      this.player.walkPhase += dt * 14 * dir.mag;
      const sw = Math.sin(this.player.walkPhase) * 0.55;
      this.ninja.leftLeg.rotation.x = sw;
      this.ninja.rightLeg.rotation.x = -sw;
      this.ninja.leftArm.rotation.x = -sw * 0.65;
      this.ninja.rightArm.rotation.x = sw * 0.45;
      this.ninja.bodyPivot.position.y = Math.abs(Math.sin(this.player.walkPhase)) * 0.09;
      this.ninja.bodyPivot.scale.set(1, 1, 1);

      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.27;
        this.handleFootstep();
      }
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.12;
        this.spawnBurst(this.player.x, 0.28, this.player.z, this.loadout.element.hex, 0.20, 0.34);
      }
    } else {
      this.floorState.isHiding = true;
      const clean = this.pushOutOfWalls(this.player.x, this.player.z, PLAYER_RADIUS);
      this.player.x = clean.x;
      this.player.z = clean.z;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);

      const targetY = this.floorState.inHideLocker ? 0.56 : 0.74;
      const r = Math.min(1, dt * (this.hasPerk('ghostStep') ? 14 : 10));
      const s = this.ninja.bodyPivot.scale;
      s.x += (1.10 - s.x) * r;
      s.y += (targetY - s.y) * r;
      s.z += (1.10 - s.z) * r;
      this.ninja.bodyPivot.position.y = 0;
      this.ninja.leftLeg.rotation.x = 0;
      this.ninja.rightLeg.rotation.x = 0;
    }

    // Reactive Ninja Eye Expressions matching protagonist sheet (Focus / Stealth / Alert)
    if (this.isDashing || this.floorState.suspicion > 0.22 || this.redAlertRem > 0.01) {
      setNinjaExpression(this.ninja, 'alert');
    } else if (this.floorState.inHideLocker || this.isStealthed || this.floorState.isHiding) {
      setNinjaExpression(this.ninja, 'stealth');
    } else {
      setNinjaExpression(this.ninja, 'focus');
    }

    const pulse = 1 + Math.sin(this.floorTime * 4) * 0.05;
    this.ninja.aura.scale.set(pulse, pulse, 1);
    return moving;
  }

  // MARK: - Stealth Security Lockers, Collectible Coins, Breakable Glass Props & Persistent Corpses

  updateHidingSpots(dt) {
    let nearLocker = null;
    for (const spot of this.floor.hidingSpots) {
      // Smoothly swing hinged steel locker door shut (0) when occupied, or open (-1.12) when empty!
      const targetAngle = spot.occupied ? 0.0 : -1.12;
      spot.doorAngle += (targetAngle - spot.doorAngle) * Math.min(1, dt * 14);
      if (spot.doorPivot) spot.doorPivot.rotation.y = spot.doorAngle;

      if (spot.statusLed) {
        spot.statusLed.material.color.setHex(spot.occupied ? 0x4cf5a6 : 0x00f0ff);
      }

      const d = Math.hypot(this.player.x - spot.x, this.player.z - spot.z);
      const inRange = d <= spot.radius;
      if (inRange) nearLocker = spot;
      spot.ring.material.opacity = spot.occupied ? 0.85 : (inRange ? 0.72 : 0.34);
      spot.label.visible = !spot.occupied && !inRange;
    }

    if (
      this.lockerState.mode === 'none' &&
      this.ventAnim.mode === 'none' &&
      !this.isDashing &&
      this.lockerExitCD <= 0 &&
      nearLocker &&
      this.floorState.isHiding
    ) {
      this.enterLocker(nearLocker);
    }

    this.floorState.inHideLocker = (this.lockerState.mode === 'entering' || this.lockerState.mode === 'inside');
  }

  updateCoins(dt) {
    const magnetR = this.hasPerk('coinMagnet') ? 5.8 : 2.1;
    const bonus = this.hasPerk('coinMagnet') ? 1.2 : 1.0;
    for (const c of this.floor.coins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.0;
      c.mesh.position.y = 0.46 + Math.sin(this.floorTime * 4.0 + c.phase) * 0.08;
      const dx = this.player.x - c.x, dz = this.player.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < magnetR) {
        c.x += (dx / Math.max(0.01, d)) * 11.5 * dt;
        c.z += (dz / Math.max(0.01, d)) * 11.5 * dt;
        c.mesh.position.x = c.x;
        c.mesh.position.z = c.z;
      }
      if (d < 0.78) {
        c.collected = true;
        this.floor.root.remove(c.mesh);
        const earned = Math.round(c.value * this.run.combo * bonus);
        this.run.cash += earned;
        this.run.coinsCollected += 1;
        soundEngine.play('coinPickup', 0.85);
        this.spawnBurst(c.x, 0.55, c.z, 0xffd647, 0.55, 0.25);
      }
    }
  }

  updateBreakables() {
    for (const b of this.floor.breakables) {
      if (b.broken) continue;
      if (Math.hypot(this.player.x - b.x, this.player.z - b.z) <= b.radius) {
        this.shatterBreakable(b);
      }
    }
  }

  shatterBreakable(b) {
    if (b.broken) return;
    b.broken = true;
    this.floor.root.remove(b.node);
    soundEngine.play('glassBreak', 1.0);
    this.cameraCtrl.triggerShake(0.24);

    // Spawn 12 bouncing glossy glass/water shards!
    const shardMat = new THREE.MeshStandardMaterial({
      color: b.shardColor,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.84
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 2.0 + Math.random() * 2.8;
      const mesh = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.10 + Math.random() * 0.08),
        shardMat
      );
      mesh.position.set(b.x, 0.62, b.z);
      mesh.castShadow = true;
      this.vfxContainer.add(mesh);
      this.shards.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 3.1 + Math.random() * 2.1,
        vz: Math.sin(a) * spd,
        rotX: (Math.random() - 0.5) * 14,
        rotZ: (Math.random() - 0.5) * 14,
        age: 0
      });
    }

    // Large glowing acoustic alert wave
    this.spawnRipple(b.x, b.z, b.noiseRadius * 0.65, 0xff5a36);
    this.cb.onBanner?.(`💥 ${b.labelName || 'GLASS'} SHATTERED! GUARDS ALERTED`);

    // Summon & speed up nearby guards to investigate the crash site!
    this.alertGuardsToLocation(b.x, b.z, b.noiseRadius, false);
  }

  updateShards(dt) {
    for (const s of this.shards) {
      s.age += dt;
      if (s.mesh.position.y > 0.08 || s.vy > 0) {
        s.vy -= 14.0 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += s.rotX * dt;
        s.mesh.rotation.z += s.rotZ * dt;
        if (s.mesh.position.y <= 0.08) {
          s.mesh.position.y = 0.08;
          s.vy = Math.abs(s.vy) * 0.28;
          s.vx *= 0.45;
          s.vz *= 0.45;
          if (s.vy < 0.4) s.vy = 0;
        }
      }
    }
    // Keep broken shards lying on the floor for 12s so the scene tells the story!
    for (const s of this.shards) {
      if (s.age > 12) this.vfxContainer.remove(s.mesh);
    }
    this.shards = this.shards.filter(s => s.age <= 12);
  }

  updateCorpses(dt) {
    for (const c of this.floor.corpses) {
      if (c.fallProgress < 1) {
        c.fallProgress = Math.min(1, c.fallProgress + dt * 4.8);
        const eased = 1 - Math.pow(1 - c.fallProgress, 2);
        // Smoothly glide corpse to its verified wall-free resting pose while falling!
        c.mesh.position.x = c.startX + (c.x - c.startX) * eased;
        c.mesh.position.z = c.startZ + (c.z - c.startZ) * eased;
        if (c.isDrone) {
          c.mesh.position.y = (1 - eased) * 1.1;
          c.mesh.rotation.z = eased * 0.45;
        } else {
          c.mesh.rotation.x = -eased * (Math.PI / 2);
          c.mesh.position.y = (c.baseY || 0) + eased * 0.24;
        }
      }
    }
  }

  alertGuardsToLocation(tx, tz, radius, isBodyDiscovery, customLabel = null) {
    let alertedAny = false;
    const dur = isBodyDiscovery ? 15.0 : 8.5;
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0.01 || e.archetype === 'laserSniper') continue;
      const dist = Math.hypot(e.x - tx, e.z - tz);
      if (dist <= radius) {
        alertedAny = true;
        e.highAlertTimer = Math.max(e.highAlertTimer, dur);
        setAlertBadgeState(e.rig.alertBadge, isBodyDiscovery ? 'searching' : 'alert');
        e.searchQueue = this.buildSearchWaypoints(tx, tz, isBodyDiscovery ? 4 : 2);
        e.investigateTarget = null;
        e.investigateTimer = 0;
      }
    }
    if (alertedAny) {
      this.bodyAlertRem = Math.max(this.bodyAlertRem, dur);
      this.bodyAlertMax = Math.max(this.bodyAlertMax || dur, dur);
      this.bodyAlertLabel = customLabel || (isBodyDiscovery ? 'BODY FOUND ALERT' : 'NOISE ALERT');
    }
  }

  buildSearchWaypoints(cx, cz, extraCount) {
    const pts = [];
    const safeCenter = this.pushOutOfWalls(cx, cz, 0.55);
    pts.push(safeCenter);
    const halfW = this.floor.width * 0.5 - 1.2;
    const halfD = this.floor.depth * 0.5 - 1.4;
    const offsets = [
      [3.8, 0], [-3.8, 0], [0, 3.8], [0, -3.8],
      [3.2, 3.2], [-3.2, 3.2], [3.2, -3.2], [-3.2, -3.2]
    ].sort(() => Math.random() - 0.5);

    for (const [ox, oz] of offsets) {
      if (pts.length >= extraCount + 1) break;
      const px = Math.max(-halfW, Math.min(halfW, cx + ox));
      const pz = Math.max(-halfD, Math.min(halfD, cz + oz));
      if (!this.isWallBlocked(px, pz, 0.52)) {
        pts.push({ x: px, z: pz });
      }
    }
    return pts;
  }

  handleFootstep() {
    const px = this.player.x, pz = this.player.z;
    if (this.floor.silentCarpets.some(z => px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ)) {
      soundEngine.play('footstepCarpet', 0.72);
      return;
    }
    if (this.floor.metalGrates.some(z => px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ)) {
      const water = this.loadout.element.id === 'water';
      const ghost = this.hasPerk('ghostStep');
      soundEngine.play('footstepGrate', ghost ? 0.38 : (water ? 0.68 : 1.0));
      if (!ghost) {
        const radius = water ? 2.8 : 6.2;
        this.spawnRipple(px, pz, radius * 0.55, 0xfac747);
        for (const e of this.floor.enemies) {
          if (!e.alive || e.stunRemaining > 0 || e.archetype === 'detectorDrone') continue;
          if (Math.hypot(e.x - px, e.z - pz) <= radius) {
            e.investigateTarget = { x: px, z: pz };
            e.investigateTimer = 2.6;
            setAlertBadgeState(e.rig.alertBadge, 'suspicious');
            soundEngine.play('suspicionPing', 0.75);
          }
        }
      }
    } else {
      soundEngine.play('footstepTile', 0.85);
    }
  }

  // MARK: - Auto-Triggered Elemental Powers (No button press needed — triggers automatically near guards!)

  checkAutoStrike() {
    const power = this.loadout.power;
    const elem = this.loadout.element;
    const es = this.loadout.elementStats || { rangeBonus: 0, aoeBonus: 0, cadenceMul: 1 };
    const range = ((power?.range || 3.0) + (es.rangeBonus || 0)) * (this.hasPerk('extendedReach') ? 1.22 : 1.0);
    const cadence = (power?.cadence || 0.45) * (es.cadenceMul || 1.0) * (this.hasPerk('quickCooldown') ? 0.75 : 1.0);
    const aoeR = (power?.aoeRadius || 0) + (power?.aoeRadius ? (es.aoeBonus || 0) : 0);
    const kind = power?.kind || 'dash';
    const piercesShield = (kind === 'arc' || kind === 'strike' || kind === 'nova');

    // Find closest eligible enemy in auto-power range!
    let target = null, bestD = Infinity;
    for (const e of this.floor.enemies) {
      if (!e.alive || e.bossInvulnRem > 0.01) continue;
      if (this.pullAnims.some(p => p.enemy.id === e.id)) continue;
      const dx = e.x - this.player.x, dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz);
      const effR = (e.archetype === 'laserSniper' && e.y > 0.5) ? range + 1.0 : range;
      if (d > effR || d >= bestD) continue;

      const needsMovePath = (kind === 'dash');
      if (needsMovePath && e.archetype !== 'laserSniper' && !this.hasClearMovePath(this.player.x, this.player.z, e.x, e.z)) continue;
      if (!needsMovePath && !this.hasLOS(this.player.x, this.player.z, e.x, e.z)) continue;

      bestD = d;
      target = e;
    }
    if (!target) return;

    const dx = target.x - this.player.x, dz = target.z - this.player.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const eFwdX = -Math.sin(target.yaw), eFwdZ = -Math.cos(target.yaw);
    const toPX = (this.player.x - target.x) / d, toPZ = (this.player.z - target.z) / d;
    const frontDot = eFwdX * toPX + eFwdZ * toPZ;
    const shielded = (target.archetype === 'shieldGuard' || target.archetype === 'bossWarden') && target.stunRemaining <= 0.01;

    if (shielded && !piercesShield && frontDot > 0.25 && !this.isStealthed) {
      if (d < 2.6) {
        this.autoStrikeCD = 0.55;
        soundEngine.play('shieldBlock');
        this.spawnBurst((this.player.x + target.x) * 0.5, 0.8, (this.player.z + target.z) * 0.5, 0xffc738, 0.8, 0.28);
        const pushed = this.resolveWallsSubstepped(this.player.x, this.player.z, toPX * 0.72, toPZ * 0.72, PLAYER_RADIUS);
        this.player.x = pushed.x; this.player.z = pushed.z;
        this.ninja.root.position.set(this.player.x, 0, this.player.z);
        this.cb.onBanner?.('SHIELDED! FLANK OR DISRUPT');
      }
      return;
    }

    // For melee dash, require blind spot / stunned / stealthed / combat; ranged/special powers auto-fire freely!
    const inBlindSpot = frontDot < Math.cos(target.halfAngle * 0.85) || target.stunRemaining > 0.01 || this.isStealthed || this.floorState.inHideLocker || this.redAlertRem > 0.01;
    if (kind === 'dash' && !inBlindSpot) return;

    const nx = dx / d, nz = dz / d;
    this.player.yaw = Math.atan2(-nx, -nz);
    this.ninja.root.rotation.y = this.player.yaw;
    this.autoStrikeCD = cadence;

    // 1) HOMING FIREBALL / FROST KUNAI PROJECTILE
    if (kind === 'fireball' || kind === 'projectile') {
      const isFire = (kind === 'fireball');
      soundEngine.play(isFire ? 'fireball' : 'frostKunai', 0.95);
      const mesh = isFire
        ? new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), glowingMaterial(elem.hex, 0.96))
        : new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 5), glowingMaterial(elem.hex, 0.96));
      mesh.position.set(this.player.x + nx * 0.5, 0.95, this.player.z + nz * 0.5);
      if (!isFire) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz));
      this.vfxContainer.add(mesh);
      this.playerProjectiles.push({
        mesh, x: mesh.position.x, z: mesh.position.z,
        target, kind, speed: isFire ? 13.5 : 18.0, aoeR, color: elem.hex, age: 0, alive: true
      });
      return;
    }

    // 2) MAGNETIC / VORTEX / CRYO PULL (Yanks enemy straight to you and kills them!)
    if (kind === 'pull') {
      soundEngine.play('magneticPull', 1.0);
      const beamMat = glowingMaterial(elem.hex, 0.90);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.0, 8), beamMat);
      this.vfxContainer.add(beam);
      target.stunRemaining = Math.max(target.stunRemaining, 1.2);
      setAlertBadgeState(target.rig.alertBadge, 'stunned');
      this.spawnRipple(target.x, target.z, 1.4, elem.hex);
      this.pullAnims.push({
        enemy: target, beam,
        startX: target.x, startZ: target.z,
        timer: 0, dur: 0.28, aoeR, color: elem.hex
      });
      return;
    }

    // 3) INFERNO NOVA (360° Volcanic Magma Blast Ring!)
    if (kind === 'nova') {
      soundEngine.play('fireball', 1.0);
      this.cameraCtrl.triggerShake(0.30);
      this.spawnRipple(this.player.x, this.player.z, aoeR, elem.hex);
      this.spawnBurst(this.player.x, 0.7, this.player.z, elem.hex, aoeR * 0.85, 0.36);
      for (const o of this.floor.enemies) {
        if (o.alive && o.bossInvulnRem <= 0.01 && Math.hypot(o.x - this.player.x, o.z - this.player.z) <= aoeR) {
          o.burnRemaining = es.burnDuration || 3.5;
          this.damageEnemy(o);
        }
      }
      return;
    }

    // 4) TIDAL SURGE ARC (Shield-piercing water wave sweep!)
    if (kind === 'arc') {
      soundEngine.play('mistVeil', 0.95);
      soundEngine.play('bladeSlash', 0.95);
      this.spawnSlashArc(target.x, target.z, this.player.yaw, elem.hex);
      this.spawnRipple(target.x, target.z, aoeR, elem.hex);
      for (const o of this.floor.enemies) {
        if (o.alive && o.bossInvulnRem <= 0.01 && Math.hypot(o.x - target.x, o.z - target.z) <= aoeR) {
          this.spawnBurst(o.x, 0.85, o.z, elem.hex, 1.0, 0.35);
          this.damageEnemy(o);
        }
      }
      return;
    }

    // 5) SKY LIGHTNING STRIKE / GLACIAL ICE SPIKE (Instant shield-piercing elemental smite!)
    if (kind === 'strike') {
      if (elem.id === 'thunder') {
        soundEngine.play('lightningStrike', 1.0);
        this.cameraCtrl.triggerShake(0.28);
        this.spawnStreak(target.x, 11.5, target.z, target.x, 0.2, target.z, 0xffe600);
        this.spawnBurst(target.x, 0.9, target.z, 0xffe600, 1.6, 0.36);
        this.spawnRipple(target.x, target.z, aoeR, 0xffe600);
        this.triggerThunderChain(target.x, target.z, es.chainRadius || 3.8, es.stunDuration || 2.8);
      } else {
        soundEngine.play('iceSpike', 1.0);
        this.cameraCtrl.triggerShake(0.22);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.3, 5), glowingMaterial(0x8fe6ff, 0.92));
        spike.position.set(target.x, 1.1, target.z);
        this.vfxContainer.add(spike);
        this.vfx.push({ mesh: spike, mat: spike.material, age: 0, dur: 0.42, startOp: 0.92, scaleTo: 1.15 });
        this.spawnRipple(target.x, target.z, aoeR, 0x70e0ff);
        for (const o of this.floor.enemies) {
          if (o.alive && o.id !== target.id && Math.hypot(o.x - target.x, o.z - target.z) <= aoeR) {
            o.stunRemaining = Math.max(o.stunRemaining, 2.4);
            o.chillRemaining = 4.0;
            setAlertBadgeState(o.rig.alertBadge, 'stunned');
          }
        }
      }
      this.damageEnemy(target);
      return;
    }

    // 6) ARC BLINK (Instant teleport behind guard + electric shockwave!)
    if (kind === 'blink') {
      soundEngine.play('arcBlink', 1.0);
      this.cameraCtrl.triggerShake(0.24);
      const bx = target.x + Math.sin(target.yaw) * 1.15;
      const bz = target.z + Math.cos(target.yaw) * 1.15;
      const dest = !this.isWallBlocked(bx, bz, PLAYER_RADIUS)
        ? { x: bx, z: bz }
        : this.safeDashDestination(this.player.x, this.player.z, target.x - nx * 0.7, target.z - nz * 0.7, PLAYER_RADIUS);
      const clean = this.pushOutOfWalls(dest.x, dest.z, PLAYER_RADIUS);
      this.spawnStreak(this.player.x, 0.9, this.player.z, clean.x, 0.9, clean.z, elem.hex);
      this.player.x = clean.x; this.player.z = clean.z;
      this.ninja.root.position.set(clean.x, 0, clean.z);
      this.spawnBurst(clean.x, 0.85, clean.z, elem.hex, 1.4, 0.35);
      this.triggerThunderChain(target.x, target.z, es.chainRadius || 3.8, es.stunDuration || 2.8);
      this.damageEnemy(target);
      return;
    }

    // 7) PYRO BLADE DASH / HYDRO FANG (Default snappy dash takedown!)
    const safeEnd = this.safeDashDestination(this.player.x, this.player.z, target.x - nx * 0.65, target.z - nz * 0.65, PLAYER_RADIUS);
    this.dashStart = { x: this.player.x, z: this.player.z };
    this.dashEnd = safeEnd;
    this.dashDuration = 0.15;
    this.dashTimer = 0;
    this.isDashing = true;
    this.dashTarget = target;
    soundEngine.play('bladeSlash', 1.0);
    this.spawnSlashArc(target.x, target.z, this.player.yaw, elem.hex);
  }

  finishAutoStrike(e) {
    if (!e.alive) return;
    const elemId = this.loadout.element.id;
    const es = this.loadout.elementStats || {};
    if (elemId === 'fire') {
      e.burnRemaining = es.burnDuration || 3.5;
      this.spawnBurst(e.x, 0.8, e.z, 0xff3e00, 1.25, 0.40);
    } else if (elemId === 'thunder') {
      this.triggerThunderChain(e.x, e.z, es.chainRadius || 3.8, es.stunDuration || 2.8);
    } else if (elemId === 'ice') {
      e.chillRemaining = 4.0;
    } else if (elemId === 'water') {
      // Hydro Fang grants brief 1.6s stealth mist veil after takedown!
      this.invisRem = Math.max(this.invisRem, 1.6);
      this.setNinjaOpacity(0.34);
      this.spawnBurst(e.x, 0.8, e.z, 0x00f0ff, 1.15, 0.38);
    }
    this.damageEnemy(e);
  }

  updatePlayerProjectiles(dt) {
    for (const p of this.playerProjectiles) {
      if (!p.alive) continue;
      p.age += dt;
      if (!p.target || !p.target.alive || p.age > 1.8) {
        p.alive = false;
        this.vfxContainer.remove(p.mesh);
        continue;
      }
      const dx = p.target.x - p.x, dz = p.target.z - p.z;
      const d = Math.hypot(dx, dz);
      const step = p.speed * dt;
      if (d <= step + 0.45) {
        p.alive = false;
        this.vfxContainer.remove(p.mesh);
        this.spawnBurst(p.target.x, 0.9, p.target.z, p.color, p.kind === 'fireball' ? 1.8 : 1.1, 0.38);
        if (p.aoeR > 0.1) {
          this.spawnRipple(p.target.x, p.target.z, p.aoeR, p.color);
          for (const o of this.floor.enemies) {
            if (o.alive && o.id !== p.target.id && o.bossInvulnRem <= 0.01 && Math.hypot(o.x - p.target.x, o.z - p.target.z) <= p.aoeR) {
              if (p.kind === 'fireball') {
                o.burnRemaining = 3.5;
                this.damageEnemy(o);
              } else {
                o.stunRemaining = Math.max(o.stunRemaining, 2.5);
                o.chillRemaining = 4.0;
                setAlertBadgeState(o.rig.alertBadge, 'stunned');
              }
            }
          }
        }
        this.damageEnemy(p.target);
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        p.mesh.position.set(p.x, 0.95, p.z);
        if (p.kind === 'fireball') {
          p.mesh.rotation.x += dt * 10;
          p.mesh.rotation.y += dt * 12;
        }
        if (this.isWallBlocked(p.x, p.z, 0.12)) {
          p.alive = false;
          this.vfxContainer.remove(p.mesh);
          this.spawnBurst(p.x, 0.9, p.z, p.color, 0.65, 0.22);
        }
      }
    }
    this.playerProjectiles = this.playerProjectiles.filter(p => p.alive);
  }

  updatePullAnims(dt) {
    for (const pa of this.pullAnims) {
      pa.timer += dt;
      const e = pa.enemy;
      if (!e || !e.alive) {
        this.vfxContainer.remove(pa.beam);
        pa.done = true;
        continue;
      }
      const t = Math.min(1, pa.timer / pa.dur);
      const ease = t * t;
      // Pull target straight toward player (stopping 0.85m in front of ninja!)
      const dx = this.player.x - pa.startX, dz = this.player.z - pa.startZ;
      const dist = Math.max(0.1, Math.hypot(dx, dz));
      const destX = this.player.x - (dx / dist) * 0.85;
      const destZ = this.player.z - (dz / dist) * 0.85;
      const nx = pa.startX + (destX - pa.startX) * ease;
      const nz = pa.startZ + (destZ - pa.startZ) * ease;
      const clean = this.pushOutOfWalls(nx, nz, 0.45);
      e.x = clean.x;
      e.z = clean.z;
      e.rig.root.position.set(e.x, e.y || 0, e.z);
      e.rig.root.rotation.y += dt * 14;

      // Update glowing magnetic tether beam between ninja and pulled enemy
      const bx = e.x - this.player.x, bz = e.z - this.player.z;
      const len = Math.max(0.1, Math.hypot(bx, bz));
      pa.beam.scale.set(1, len, 1);
      pa.beam.position.set((this.player.x + e.x) / 2, 0.9, (this.player.z + e.z) / 2);
      pa.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(bx, 0, bz).normalize());

      if (t >= 1) {
        this.vfxContainer.remove(pa.beam);
        pa.done = true;
        soundEngine.play('bladeSlash', 1.0);
        this.spawnSlashArc(e.x, e.z, this.player.yaw, pa.color);
        this.spawnBurst(e.x, 0.9, e.z, pa.color, 1.3, 0.35);
        if (this.loadout.element.id === 'thunder') {
          this.triggerThunderChain(e.x, e.z, 3.6, 2.5);
        }
        this.damageEnemy(e);
      }
    }
    this.pullAnims = this.pullAnims.filter(pa => !pa.done);
  }

  // Guarantees a fallen corpse NEVER clips or merges into walls, desks, glass partitions, or lockers!
  findSafeCorpsePose(x, z, preferredYaw, isDrone, baseY) {
    // Elevated sniper on a wooden watch platform: center neatly on top of the 2.4x2.4 deck
    if (baseY > 0.5) {
      const fx = -Math.sin(preferredYaw), fz = -Math.cos(preferredYaw);
      const px = x - fx * 0.65;
      const pz = z - fz * 0.65;
      return { x: px, z: pz, yaw: preferredYaw, centerX: x, centerZ: z };
    }

    if (isDrone) {
      const clean = this.pushOutOfWalls(x, z, 0.70);
      return { x: clean.x, z: clean.z, yaw: preferredYaw, centerX: clean.x, centerZ: clean.z };
    }

    const halfW = this.floor.width * 0.5 - 0.65;
    const halfD = this.floor.depth * 0.5 - 0.65;

    const minClearanceAt = (px, pz) => {
      let minD = Math.min(halfW - Math.abs(px), halfD - Math.abs(pz));
      for (const w of this.floor.walls) {
        if (w.active === false) continue;
        const cx = Math.max(w.minX, Math.min(px, w.maxX));
        const cz = Math.max(w.minZ, Math.min(pz, w.maxZ));
        const d = Math.hypot(px - cx, pz - cz);
        if (px >= w.minX && px <= w.maxX && pz >= w.minZ && pz <= w.maxZ) {
          minD = Math.min(minD, -0.5);
        } else {
          minD = Math.min(minD, d);
        }
      }
      return minD;
    };

    const scorePose = (feetX, feetZ, yaw) => {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      let worst = Infinity;
      // Check 5 body segments from feet (0.0m) through torso (0.76m) to head (1.55m)
      for (const s of [0.0, 0.38, 0.76, 1.15, 1.55]) {
        const sx = feetX + fx * s;
        const sz = feetZ + fz * s;
        worst = Math.min(worst, minClearanceAt(sx, sz));
      }
      return worst;
    };

    const base = this.pushOutOfWalls(x, z, 0.68);
    let best = { x: base.x, z: base.z, yaw: preferredYaw, score: -Infinity };

    // Test 12 fall orientations around the death point (centered on torso so corpse stays close to kill spot!)
    for (let i = 0; i < 12; i++) {
      const yaw = preferredYaw + (i * Math.PI * 2) / 12;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      // Try centered pivot (feet shifted back 0.72m) and unshifted pivot, plus nudges
      const anchors = [
        [base.x - fx * 0.72, base.z - fz * 0.72],
        [base.x, base.z],
        [base.x - fx * 0.40, base.z - fz * 0.40]
      ];
      for (const [ax, az] of anchors) {
        const sc = scorePose(ax, az, yaw);
        if (sc > best.score) {
          best = { x: ax, z: az, yaw, score: sc };
        }
        if (sc >= 0.46) {
          return {
            x: ax,
            z: az,
            yaw,
            centerX: ax + fx * 0.75,
            centerZ: az + fz * 0.75
          };
        }
      }
    }

    // Fallback in ultra-tight corridor: push torso center out with large radius 0.92m and re-pick best angle
    const wide = this.pushOutOfWalls(base.x, base.z, 0.92);
    for (let i = 0; i < 12; i++) {
      const yaw = preferredYaw + (i * Math.PI * 2) / 12;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const ax = wide.x - fx * 0.72;
      const az = wide.z - fz * 0.72;
      const sc = scorePose(ax, az, yaw);
      if (sc > best.score) {
        best = { x: ax, z: az, yaw, score: sc };
      }
    }
    const bfx = -Math.sin(best.yaw), bfz = -Math.cos(best.yaw);
    return {
      x: best.x,
      z: best.z,
      yaw: best.yaw,
      centerX: best.x + bfx * 0.75,
      centerZ: best.z + bfz * 0.75
    };
  }

  getBossCloudKind(bossStyle) {
    if (bossStyle === 'magma') return 'lava';
    if (bossStyle === 'cryo') return 'frost';
    if (bossStyle === 'phantom') return 'plasma';
    return 'toxic'; // Obsidian Warden drops signature green Toxic Gas trails & bombs!
  }

  triggerBossEscape(e) {
    // Boss NEVER stands still taking repeated hits! Escapes to farthest arena corner leaving a Toxic/Elemental trail & bomb!
    soundEngine.play('bossEscape', 1.0);
    e.bossInvulnRem = 1.25;
    e.stunRemaining = 0;

    const oldX = e.x, oldZ = e.z;
    const cloudKind = this.getBossCloudKind(e.bossStyle);
    const hazColor = cloudKind === 'toxic' ? 0x52ff6e : (cloudKind === 'frost' ? 0x38bdf8 : (cloudKind === 'plasma' ? 0xe879f9 : 0xff5a1f));

    // Drop a live ticking bomb right where the Boss got hit!
    this.launchBossBomb(e, oldX, oldZ, 'cluster', 0.45);
    this.spawnPoof(oldX, oldZ, hazColor);

    const escapeSpots = [
      [-8.2, 8.0], [8.2, 8.0], [-8.2, -8.2], [8.2, -8.2],
      [0, -8.8], [0, 8.2], [-8.4, 0], [8.4, 0]
    ];
    let best = escapeSpots[0], bestDist = -1;
    for (const [sx, sz] of escapeSpots) {
      if (this.isWallBlocked(sx, sz, 0.72)) continue;
      const d = Math.hypot(sx - this.player.x, sz - this.player.z);
      if (d > bestDist) { bestDist = d; best = [sx, sz]; }
    }
    const safe = this.pushOutOfWalls(best[0], best[1], 0.72);
    this.spawnStreak(oldX, 1.1, oldZ, safe.x, 1.1, safe.z, hazColor);

    // Leave a 4-puff lingering Toxic Gas / Magma / Frost / Plasma TRAIL along the Boss's escape path!
    for (let i = 0; i < 4; i++) {
      const f = (i + 0.4) / 4.2;
      const tx = oldX + (safe.x - oldX) * f;
      const tz = oldZ + (safe.z - oldZ) * f;
      if (!this.isWallBlocked(tx, tz, 0.55)) {
        this.spawnLingeringCloud(tx, tz, 1.85, cloudKind, 6.2);
      }
    }
    soundEngine.play('toxicHiss', 0.85);

    e.x = safe.x;
    e.z = safe.z;
    e.rig.root.position.set(e.x, 0, e.z);
    e.yaw = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
    e.rig.root.rotation.y = e.yaw;
    e.searchQueue = this.buildRandomFloorWaypoints(3);
    this.spawnPoof(e.x, e.z, hazColor);
  }

  launchBossBomb(boss, tx, tz, bombKind = 'toxic', flightDur = 0.82) {
    if (!this.floor) return;
    const palette = {
      toxic:   { body: 0x263829, glow: 0x52ff6e, radius: 2.35, cloud: 'toxic' },
      cluster: { body: 0x23262e, glow: 0xff3b47, radius: 2.45, cloud: null },
      lava:    { body: 0x3b1812, glow: 0xff5a1f, radius: 2.35, cloud: 'lava' },
      frost:   { body: 0x1d3b54, glow: 0x62ecff, radius: 2.35, cloud: 'frost' },
      plasma:  { body: 0x2a1842, glow: 0xe879f9, radius: 2.40, cloud: 'plasma' }
    }[bombKind] || { body: 0x23262e, glow: 0xff3b47, radius: 2.35, cloud: null };

    // Animated 3D Bomb / Gas Canister mesh
    const bombGroup = new THREE.Group();
    if (bombKind === 'toxic') {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.52, 12), clayMaterial(palette.body, 0.45));
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.16, 12), glowingMaterial(palette.glow, 0.96));
      bombGroup.add(can, band);
    } else if (bombKind === 'frost') {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowingMaterial(palette.glow, 0.92));
      bombGroup.add(crystal);
    } else {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 12), clayMaterial(palette.body, 0.35));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 6, 14), glowingMaterial(palette.glow, 0.96));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glowingMaterial(palette.glow, 1.0));
      led.position.y = 0.28;
      bombGroup.add(sphere, ring, led);
    }
    bombGroup.position.set(boss.x, 1.45, boss.z);

    // Ground landing telegraph ring
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(palette.radius - 0.12, palette.radius, 28),
      glowingMaterial(palette.glow, 0.90)
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(tx, 0.06, tz);
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(palette.radius, 28),
      glowingMaterial(palette.glow, 0.25)
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(tx, 0.05, tz);
    inner.scale.setScalar(0.08);

    this.vfxContainer.add(bombGroup, outer, inner);
    soundEngine.play('bombLaunch', 0.85);

    this.floor.bossBombs.push({
      mesh: bombGroup,
      outer,
      inner,
      startX: boss.x,
      startZ: boss.z,
      tx, tz,
      bombKind,
      color: palette.glow,
      radius: palette.radius,
      cloudKind: palette.cloud,
      age: 0,
      flightDur,
      fuseDur: 0.42, // Brief ticking bounce on floor before exploding!
      trailTimer: 0,
      exploded: false
    });
  }

  updateBossBombs(dt) {
    if (!this.floor?.bossBombs?.length) return;
    for (const b of this.floor.bossBombs) {
      if (b.exploded) continue;
      b.age += dt;
      const totalDur = b.flightDur + b.fuseDur;
      const progress = Math.min(1, b.age / totalDur);
      b.inner.scale.setScalar(Math.max(0.08, progress));
      b.inner.material.opacity = 0.20 + progress * 0.48;

      if (b.age <= b.flightDur) {
        // Parabolic flight arc through the air!
        const f = b.age / b.flightDur;
        const px = b.startX + (b.tx - b.startX) * f;
        const pz = b.startZ + (b.tz - b.startZ) * f;
        const py = 1.45 * (1 - f) + 0.28 * f + Math.sin(f * Math.PI) * 3.6;
        b.mesh.position.set(px, py, pz);
        b.mesh.rotation.x += dt * 9;
        b.mesh.rotation.z += dt * 7;
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          b.trailTimer = 0.07;
          this.spawnBurst(px, py, pz, b.color, 0.34, 0.18);
        }
      } else {
        // Landed! Rapid pulsing armed countdown before BOOM!
        const ft = (b.age - b.flightDur) / Math.max(0.05, b.fuseDur);
        const pulse = 1 + Math.sin(ft * Math.PI * 6) * 0.25;
        b.mesh.position.set(b.tx, 0.28 + Math.abs(Math.sin(ft * Math.PI * 2)) * 0.22, b.tz);
        b.mesh.scale.setScalar(pulse);
      }

      if (b.age >= totalDur) {
        b.exploded = true;
        this.vfxContainer.remove(b.mesh);
        this.vfxContainer.remove(b.outer);
        this.vfxContainer.remove(b.inner);
        this.detonateBossBomb(b);
      }
    }
    this.floor.bossBombs = this.floor.bossBombs.filter(b => !b.exploded);
  }

  detonateBossBomb(b) {
    this.cameraCtrl.triggerShake(0.38);
    if (b.bombKind === 'toxic') {
      soundEngine.play('toxicHiss', 1.0);
      soundEngine.play('bombExplode', 0.72);
    } else if (b.bombKind === 'frost') {
      soundEngine.play('iceSpike', 1.0);
      // Erupt dramatic 3D jagged ice crystal spikes!
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const dist = 0.4 + Math.random() * (b.radius * 0.65);
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.20, 1.55, 5), glowingMaterial(0x88f3ff, 0.92));
        sp.position.set(b.tx + Math.cos(a) * dist, 0.75, b.tz + Math.sin(a) * dist);
        sp.rotation.set((Math.random() - 0.5) * 0.35, a, (Math.random() - 0.5) * 0.35);
        this.vfxContainer.add(sp);
        this.vfx.push({ mesh: sp, mat: sp.material, age: 0, dur: 0.75, startOp: 0.92, scaleTo: 1.15 });
      }
    } else if (b.bombKind === 'plasma') {
      soundEngine.play('lightningStrike', 1.0);
      // Sky lightning bolt slamming into the blast point!
      this.spawnStreak(b.tx, 11.0, b.tz, b.tx, 0.2, b.tz, 0xf0abfc);
      this.spawnStreak(b.tx + 0.5, 11.0, b.tz - 0.4, b.tx, 0.2, b.tz, 0xffe600);
    } else {
      soundEngine.play('bombExplode', 1.0);
    }

    // Multi-layer explosion fireball + shockwave ring + flying shrapnel shards!
    this.spawnBurst(b.tx, 0.95, b.tz, b.color, b.radius * 1.15, 0.46);
    this.spawnBurst(b.tx, 1.35, b.tz, 0xfff0b3, b.radius * 0.55, 0.26);
    this.spawnRipple(b.tx, b.tz, b.radius * 1.1, b.color);

    const shardMat = glowingMaterial(b.color, 0.92);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), shardMat);
      m.position.set(b.tx, 0.45, b.tz);
      this.vfxContainer.add(m);
      this.shards.push({
        mesh: m,
        vx: Math.cos(a) * (3.5 + Math.random() * 3.0),
        vy: 3.4 + Math.random() * 2.5,
        vz: Math.sin(a) * (3.5 + Math.random() * 3.0),
        rot: (Math.random() - 0.5) * 14,
        age: 0,
        dur: 0.65
      });
    }

    // Spawn lingering Toxic Gas / Molten Lava / Frost Mist / Electric Plasma cloud!
    if (b.cloudKind) {
      this.spawnLingeringCloud(b.tx, b.tz, b.radius * 0.95, b.cloudKind, 6.8);
    }

    // Blast damage check
    const safe = this.isDashing || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none';
    if (!safe && Math.hypot(this.player.x - b.tx, this.player.z - b.tz) <= b.radius) {
      this.applyPlayerDamage(26, `${this.floorState.bossName || 'Boss'} Bomb`);
    }
  }

  spawnLingeringCloud(x, z, radius = 2.0, kind = 'toxic', dur = 6.5) {
    if (!this.floor) return;
    const cfg = {
      toxic:  { color: 0x4dff6b, puddle: 0x22c55e, label: 'Toxic Gas', dmg: 10 },
      lava:   { color: 0xff6b2b, puddle: 0xff3b00, label: 'Molten Lava', dmg: 12 },
      frost:  { color: 0x70e0ff, puddle: 0x38bdf8, label: 'Blizzard Mist', dmg: 9 },
      plasma: { color: 0xe879f9, puddle: 0xa855f7, label: 'Plasma Field', dmg: 11 }
    }[kind] || { color: 0x4dff6b, puddle: 0x22c55e, label: 'Toxic Gas', dmg: 10 };

    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const puddleMat = glowingMaterial(cfg.puddle, 0.34);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.y = 0.045;
    group.add(puddle);

    // 5 billowing animated translucent puffs that drift & swirl!
    const puffs = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const dist = (i === 0) ? 0.1 : radius * 0.46;
      const pMat = glowingMaterial(cfg.color, 0.30);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(radius * (i === 0 ? 0.38 : 0.28), 10, 10), pMat);
      puff.position.set(Math.cos(a) * dist, 0.36 + (i % 2) * 0.26, Math.sin(a) * dist);
      group.add(puff);
      puffs.push({ mesh: puff, mat: pMat, baseAngle: a, baseDist: dist, baseY: puff.position.y });
    }

    this.vfxContainer.add(group);
    this.floor.gasClouds.push({
      x, z, radius, kind, cfg,
      group, puddleMat, puffs,
      age: 0, dur, expired: false
    });
  }

  updateGasClouds(dt) {
    if (!this.floor?.gasClouds?.length) return;
    let inCloud = null;
    for (const c of this.floor.gasClouds) {
      if (c.expired) continue;
      c.age += dt;
      const fade = c.age > c.dur - 1.2 ? Math.max(0, (c.dur - c.age) / 1.2) : Math.min(1, c.age / 0.35);
      c.puddleMat.opacity = 0.34 * fade;

      // Swirling, bubbling cloud animation
      c.group.rotation.y += dt * (c.kind === 'plasma' ? 1.8 : 0.85);
      for (let i = 0; i < c.puffs.length; i++) {
        const p = c.puffs[i];
        const bob = Math.sin(this.floorTime * 3.8 + i * 1.4) * 0.16;
        p.mesh.position.y = p.baseY + bob;
        const sc = 0.88 + Math.sin(this.floorTime * 4.2 + i) * 0.18;
        p.mesh.scale.setScalar(sc);
        p.mat.opacity = 0.30 * fade;
      }

      if (c.age >= c.dur) {
        c.expired = true;
        this.vfxContainer.remove(c.group);
        continue;
      }

      const safe = this.isDashing || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none';
      if (!safe && fade > 0.25 && Math.hypot(this.player.x - c.x, this.player.z - c.z) <= c.radius * 0.92) {
        inCloud = c;
      }
    }
    this.floor.gasClouds = this.floor.gasClouds.filter(c => !c.expired);

    if (inCloud && this.gasTickCD <= 0) {
      this.gasTickCD = 0.62;
      this.applyPlayerDamage(inCloud.cfg.dmg, `${this.floorState.bossName} ${inCloud.cfg.label}`);
    }
  }

  spawnBossHazard(x, z, radius = 2.2, color = 0xff3e00) {
    if (!this.floor) return;
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.12, radius, 28),
      glowingMaterial(color, 0.90)
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(x, 0.06, z);

    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 28),
      glowingMaterial(color, 0.28)
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(x, 0.05, z);
    inner.scale.setScalar(0.05);

    this.vfxContainer.add(outer, inner);
    this.floor.hazards.push({
      x, z, radius, color, outer, inner,
      age: 0, dur: 1.35, detonated: false
    });
  }

  updateHazards(dt) {
    if (!this.floor?.hazards) return;
    for (const h of this.floor.hazards) {
      if (h.detonated) continue;
      h.age += dt;
      const t = Math.min(1, h.age / h.dur);
      h.inner.scale.setScalar(Math.max(0.05, t));
      h.inner.material.opacity = 0.22 + t * 0.42;
      if (t >= 1) {
        h.detonated = true;
        this.vfxContainer.remove(h.outer);
        this.vfxContainer.remove(h.inner);
        soundEngine.play('bombExplode', 0.85);
        this.spawnBurst(h.x, 0.8, h.z, h.color, h.radius * 0.9, 0.36);
        this.spawnRipple(h.x, h.z, h.radius, h.color);
        const safe = this.isDashing || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none';
        if (!safe && Math.hypot(this.player.x - h.x, this.player.z - h.z) <= h.radius) {
          this.applyPlayerDamage(26, `${this.floorState.bossName || 'Boss'} Hazard`);
        }
      }
    }
    this.floor.hazards = this.floor.hazards.filter(h => !h.detonated);
  }

  damageEnemy(e) {
    if (!e.alive || e.bossInvulnRem > 0.01) return;
    e.health -= 1;
    soundEngine.play('takedownImpact', 1.0);
    this.cameraCtrl.triggerShake(e.archetype === 'bossWarden' ? 0.36 : 0.20);

    if (e.health > 0) {
      this.floorState.bossHp = e.health;
      this.spawnCashOrbs(e.x, e.z, 110, 3);
      this.triggerBossEscape(e);
      const bName = (e.bossName || 'BOSS').toUpperCase();
      this.cb.onBanner?.(`⚡ ${bName} ESCAPED! (${e.health}/${e.maxHealth} HP)`, 2200);
      return;
    }

    // ELIMINATED: Leave persistent corpse in a verified wall-free resting pose (NEVER merges into objects!)
    e.alive = false;
    if (e.visionCone) e.visionCone.visible = false;
    if (e.laserBeam) e.laserBeam.visible = false;
    setAlertBadgeState(e.rig.alertBadge, 'none');

    const isDrone = e.archetype === 'detectorDrone';
    const baseY = e.y || 0;
    const pose = this.findSafeCorpsePose(e.x, e.z, e.yaw, isDrone, baseY);

    e.rig.root.rotation.order = 'YXZ';
    e.rig.root.rotation.y = pose.yaw;

    e.rig.root.traverse(obj => {
      if (obj.isMesh && obj.material && obj.material.color) {
        obj.material = obj.material.clone();
        obj.material.color.multiplyScalar(0.72);
      }
    });
    this.floor.corpses.push({
      id: e.id,
      startX: e.x,
      startZ: e.z,
      x: pose.x,
      z: pose.z,
      detectX: pose.centerX,
      detectZ: pose.centerZ,
      baseY,
      isDrone,
      discovered: false,
      mesh: e.rig.root,
      fallProgress: 0
    });

    this.spawnBurst(e.x, 0.8 + baseY, e.z, 0xffd647, 0.85, 0.24);

    const step = this.hasPerk('comboMaster') ? 0.5 : 0.25;
    this.run.combo = Math.min(4.0, this.run.combo + step);
    this.run.comboTimer = this.run.comboMax;
    if (this.run.combo > this.run.maxCombo) this.run.maxCombo = this.run.combo;

    const stats = ENEMY_STATS[e.archetype] || ENEMY_STATS.patrolGuard;
    this.run.kos += 1;
    this.run.xp += stats.xp;
    this.floorState.kos += 1;
    if (e.archetype === 'bossWarden') {
      this.floorState.bossDefeated = true;
      this.floorState.bossHp = 0;
      const bName = (e.bossName || 'FACILITY BOSS').toUpperCase();
      this.cb.onBanner?.(`🏆 ${bName} DEFEATED!`);
    }
    if (this.sniper?.active) {
      // Sniper kills award cash directly since player is perched above!
      this.run.cash += Math.round(stats.cash * this.run.combo);
    } else {
      this.spawnCashOrbs(e.x, e.z, Math.round(stats.cash * this.run.combo), e.archetype === 'bossWarden' ? 7 : 3);
    }
  }

  // MARK: - Raycasted Wall-Occluded Vision Cones & Sniper Lasers

  raycastSolidWalls(ox, oz, dirX, dirZ, maxDist) {
    let closest = maxDist;
    const eps = 1e-6;
    for (const w of this.floor.walls) {
      if (!w.blocksVision || w.active === false) continue;
      let tmin = 0;
      let tmax = closest;

      if (Math.abs(dirX) < eps) {
        if (ox < w.minX || ox > w.maxX) continue;
      } else {
        let tx1 = (w.minX - ox) / dirX;
        let tx2 = (w.maxX - ox) / dirX;
        if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
        tmin = Math.max(tmin, tx1);
        tmax = Math.min(tmax, tx2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dirZ) < eps) {
        if (oz < w.minZ || oz > w.maxZ) continue;
      } else {
        let tz1 = (w.minZ - oz) / dirZ;
        let tz2 = (w.maxZ - oz) / dirZ;
        if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
        tmin = Math.max(tmin, tz1);
        tmax = Math.min(tmax, tz2);
        if (tmin > tmax) continue;
      }

      if (tmin > 0.02 && tmin < closest) closest = tmin;
    }
    return closest;
  }

  updateClippedVisionVisual(e, effRange) {
    if (e.archetype === 'laserSniper' && e.laserBeam) {
      const fx = -Math.sin(e.yaw);
      const fz = -Math.cos(e.yaw);
      const hitDist = this.raycastSolidWalls(e.x, e.z, fx, fz, effRange);
      e.laserBeam.scale.set(1, Math.max(0.05, hitDist), 1);
      e.laserBeam.position.set(0, 0.92, -hitDist * 0.5);
      return;
    }

    if (!e.visionGeo) return;
    const pos = e.visionGeo.attributes.position;
    const arr = pos.array;
    const cosY = Math.cos(e.yaw);
    const sinY = Math.sin(e.yaw);

    for (let i = 0; i <= CONE_SEGMENTS; i++) {
      const localAngle = -e.halfAngle + (2 * e.halfAngle) * (i / CONE_SEGMENTS);
      const lx = Math.sin(localAngle);
      const lz = -Math.cos(localAngle);
      const wx = lx * cosY + lz * sinY;
      const wz = -lx * sinY + lz * cosY;

      const hitDist = this.raycastSolidWalls(e.x, e.z, wx, wz, effRange);
      const idx = (i + 1) * 3;
      arr[idx] = lx * hitDist;
      arr[idx + 1] = 0.07;
      arr[idx + 2] = lz * hitDist;
    }
    pos.needsUpdate = true;
  }

  moveEnemyToward(e, tx, tz, speed, dt) {
    const dx = tx - e.x, dz = tz - e.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return true;
    const step = speed * dt;
    const vx = (dx / dist) * step;
    const vz = (dz / dist) * step;
    const next = this.resolveWallsSubstepped(e.x, e.z, vx, vz, 0.45);
    const moved = Math.hypot(next.x - e.x, next.z - e.z);
    e.x = next.x;
    e.z = next.z;
    e.yaw = this.lerpAngle(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 7.5));
    if (e.archetype !== 'detectorDrone') {
      e.walkPhase += dt * (e.highAlertTimer > 0 ? 12.5 : 8.5);
      const sw = Math.sin(e.walkPhase) * 0.45;
      e.rig.leftLeg.rotation.x = sw;
      e.rig.rightLeg.rotation.x = -sw;
    }
    // If blocked on a search point, skip to next waypoint so guard never stalls against a wall
    return moved < step * 0.18 && e.searchQueue.length > 0;
  }

  updateEnemies(dt) {
    let maxSusp = 0;
    let anyHighAlert = false;
    let maxGuardAlert = 0;
    const blackout = this.blackoutRem > 0.01;
    const sniperMode = Boolean(this.sniper?.active);

    for (const e of this.floor.enemies) {
      if (!e.alive) continue;

      if (e.bossInvulnRem > 0) e.bossInvulnRem = Math.max(0, e.bossInvulnRem - dt);
      if (e.archetype === 'bossWarden' && e.rig.shieldMesh) {
        e.rig.shieldMesh.visible = (e.stunRemaining <= 0.01);
      }

      if (e.rig.rotors) {
        for (const r of e.rig.rotors) r.rotation.y += dt * 22;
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

      const dToPlayer = Math.hypot(this.player.x - e.x, this.player.z - e.z);
      if (!sniperMode && this.loadout.element.id === 'ice' && dToPlayer < 4.4) {
        e.chillRemaining = Math.max(e.chillRemaining, 0.35);
      }
      if (e.chillRemaining > 0) e.chillRemaining = Math.max(0, e.chillRemaining - dt);

      if (e.burnRemaining > 0) {
        e.burnRemaining = Math.max(0, e.burnRemaining - dt);
        e.burnAccum += dt;
        if (e.burnAccum >= 1.8) {
          e.burnAccum = 0;
          this.spawnBurst(e.x, 0.8, e.z, 0xff6b38, 0.65, 0.25);
          if (e.archetype === 'bossWarden' && e.health > 1 && e.bossInvulnRem <= 0.01) this.damageEnemy(e);
        }
      }

      if (e.highAlertTimer > 0) {
        e.highAlertTimer = Math.max(0, e.highAlertTimer - dt);
        anyHighAlert = true;
        maxGuardAlert = Math.max(maxGuardAlert, e.highAlertTimer);
        if (e.highAlertTimer <= 0.01) {
          e.searchQueue = [];
          setAlertBadgeState(e.rig.alertBadge, 'none');
        }
      }

      // Boss unique animated bomb & toxic/elemental attack volleys (faster when enraged at <= 2 HP!)
      if (e.archetype === 'bossWarden' && !sniperMode) {
        e.bossSkillCD = (e.bossSkillCD ?? 3.8) - dt;
        if (e.bossSkillCD <= 0 && dToPlayer < 17.5) {
          const enraged = e.health <= 2;
          e.bossSkillCD = enraged ? 4.4 : 5.8;
          e.attackCycle = (e.attackCycle || 0) + 1;

          // Boss arms raise dramatically for bomb throw!
          if (e.rig.leftArm) e.rig.leftArm.rotation.x = -1.6;
          if (e.rig.rightArm) e.rig.rightArm.rotation.x = -1.6;
          setTimeout(() => {
            if (e.rig?.leftArm) e.rig.leftArm.rotation.x = 0;
            if (e.rig?.rightArm) e.rig.rightArm.rotation.x = 0;
          }, 360);

          const primaryKind = this.getBossCloudKind(e.bossStyle);
          const bombKind = (e.attackCycle % 2 === 1) ? primaryKind : 'cluster';
          const count = enraged ? 3 : 2;
          const aim1 = this.pushOutOfWalls(this.player.x, this.player.z, 0.7);
          this.launchBossBomb(e, aim1.x, aim1.z, bombKind, 0.78);
          for (let k = 1; k < count; k++) {
            const ang = (k / (count - 1)) * Math.PI * 1.3 + Math.random() * 1.2;
            const dist = 2.6 + Math.random() * 1.6;
            const aimK = this.pushOutOfWalls(this.player.x + Math.cos(ang) * dist, this.player.z + Math.sin(ang) * dist, 0.7);
            this.launchBossBomb(e, aimK.x, aimK.z, k === 2 ? 'cluster' : bombKind, 0.85 + k * 0.14);
          }

          const callouts = {
            toxic:   `☠️ ${this.floorState.bossName.toUpperCase()} LAUNCHED TOXIC GAS BOMBS!`,
            lava:    `🌋 ${this.floorState.bossName.toUpperCase()} LOBBED MOLTEN LAVA BOMBS!`,
            frost:   `❄️ ${this.floorState.bossName.toUpperCase()} DEPLOYED CRYO SPIKE MINES!`,
            plasma:  `⚡ ${this.floorState.bossName.toUpperCase()} DROPPED PLASMA STRIKE BOMBS!`,
            cluster: `💣 ${this.floorState.bossName.toUpperCase()} THREW CLUSTER BOMBS! DODGE!`
          };
          this.cb.onBanner?.(callouts[bombKind] || callouts.cluster, 2100);
        }
      }

      const chillMul = e.chillRemaining > 0.01 ? 0.6 : 1.0;
      const bossEnrageMul = (e.archetype === 'bossWarden' && e.health <= 2) ? 1.28 : 1.0;
      const alertSpeedMul = (e.highAlertTimer > 0 || this.redAlertRem > 0.01) ? 1.52 : 1.0;
      const effSpeed = e.speed * chillMul * alertSpeedMul * bossEnrageMul;

      const effRange = e.visionRange * (blackout ? 0.45 : 1.0) * ((e.highAlertTimer > 0 || this.redAlertRem > 0.01) ? 1.18 : 1.0);
      const seesNow = sniperMode ? false : this.checkPlayerInVision(e, effRange);
      const alertSpotted = (!sniperMode && this.redAlertRem > 0.01 && !this.isStealthed && !this.floorState.inHideLocker && this.ventAnim.mode === 'none' && dToPlayer <= effRange * 1.08 && this.hasLOS(e.x, e.z, this.player.x, this.player.z));
      const inCombatSight = (e.suspicion >= 1.0 && seesNow) || alertSpotted;

      if (e.fireCD > 0) e.fireCD = Math.max(0, e.fireCD - dt * chillMul);

      // Priority 0: Actively aiming & SHOOTING at spotted player!
      if (inCombatSight) {
        const ty = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
        e.yaw = this.lerpAngle(e.yaw, ty, Math.min(1, dt * 13));
        e.combatAlert = true;
        e.suspicion = 1.0;
        setAlertBadgeState(e.rig.alertBadge, 'alert');
        if (this.redAlertRem <= 0.01) {
          this.triggerRedAlert(e.archetype === 'bossWarden' ? this.floorState.bossName : (ENEMY_STATS[e.archetype]?.name || 'Guard'), this.player.x, this.player.z);
        } else {
          this.redAlertRem = Math.max(this.redAlertRem, 10.0);
        }
        if (e.archetype !== 'laserSniper' && dToPlayer > 5.2) {
          this.moveEnemyToward(e, this.player.x, this.player.z, effSpeed * 0.72, dt);
        }
        if (e.fireCD <= 0) {
          this.fireEnemyBullet(e);
        }
      } else if (e.searchQueue.length > 0 && e.archetype !== 'laserSniper') {
        const tgt = e.searchQueue[0];
        const arrivedOrBlocked = this.moveEnemyToward(e, tgt.x, tgt.z, Math.max(2.7, effSpeed), dt);
        if (arrivedOrBlocked) {
          e.searchQueue.shift();
          if (e.searchQueue.length === 0 && this.redAlertRem > 0.5) {
            e.searchQueue = this.buildRandomFloorWaypoints(3);
          }
        }
      } else if (this.redAlertRem > 0.5 && e.archetype !== 'laserSniper') {
        e.searchQueue = this.buildRandomFloorWaypoints(3);
      } else if (e.investigateTarget && e.investigateTimer > 0) {
        e.investigateTimer -= dt;
        const ty = Math.atan2(-(e.investigateTarget.x - e.x), -(e.investigateTarget.z - e.z));
        e.yaw = this.lerpAngle(e.yaw, ty, Math.min(1, dt * 5));
        if (e.investigateTimer <= 0) {
          e.investigateTarget = null;
          setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0 ? 'searching' : 'none');
        }
      } else if (e.archetype === 'laserSniper') {
        e.sweepPhase += dt * e.sweepSpeed * chillMul * ((e.highAlertTimer > 0 || this.redAlertRem > 0.01) ? 1.45 : 1.0);
        e.yaw = e.sweepBaseYaw + Math.sin(e.sweepPhase) * e.sweepAngle;
      } else if (e.waypoints.length >= 2) {
        const [wx, wz] = e.waypoints[e.wpIndex];
        const reached = this.moveEnemyToward(e, wx, wz, effSpeed, dt);
        if (reached) e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
      }

      if (e.archetype === 'detectorDrone') {
        e.rig.bodyPivot.position.y = 1.65 + Math.sin(this.floorTime * 2.8) * 0.12;
      }
      e.rig.root.position.set(e.x, e.y || 0, e.z);
      e.rig.root.rotation.y = e.yaw;

      // Sonar ring
      if (e.archetype === 'detectorDrone' || e.archetype === 'bossWarden') {
        e.sonarCooldown -= dt * chillMul;
        if (e.sonarCooldown <= 0) {
          e.sonarCooldown = e.archetype === 'bossWarden' ? 4.4 : 3.4;
          const rad = (e.archetype === 'bossWarden' ? 6.2 : 5.0) * (blackout ? 0.55 : 1.0);
          this.spawnRipple(e.x, e.z, rad, 0xffe066);
          soundEngine.play('sonarPing', 0.48);
          const concealed = sniperMode || this.isStealthed || this.floorState.inHideLocker || this.ventAnim.mode !== 'none';
          if (!concealed && dToPlayer <= rad && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
            e.suspicion = Math.min(1, e.suspicion + 0.68);
            setAlertBadgeState(e.rig.alertBadge, 'alert');
            soundEngine.play('suspicionPing', 0.85);
            if (e.suspicion >= 1.0) {
              this.triggerRedAlert(e.archetype === 'bossWarden' ? this.floorState.bossName : (ENEMY_STATS[e.archetype]?.name || 'Drone'), this.player.x, this.player.z);
            }
          }
        }
      }

      this.updateClippedVisionVisual(e, effRange);

      // CORPSE DISCOVERY CHECK: Did this guard spot a fallen comrade?!
      for (const corpse of this.floor.corpses) {
        if (corpse.discovered) continue;
        const cx = corpse.detectX ?? corpse.x;
        const cz = corpse.detectZ ?? corpse.z;
        if (this.checkPointInVision(e, cx, cz, effRange)) {
          corpse.discovered = true;
          this.floorState.alerts += 1;
          soundEngine.play('bodyFound', 1.0);
          this.cameraCtrl.triggerShake(0.22);
          if (sniperMode) {
            this.triggerSniperRetaliation(cx, cz, '🚨 BODY FOUND! GUARDS RETALIATING — MOVE TO NEW COVER!');
          } else {
            this.cb.onBanner?.('☠️ BODY FOUND! GUARDS ON HIGH ALERT!');
            this.alertGuardsToLocation(cx, cz, 12.5, true, 'BODY FOUND ALERT');
          }
          break;
        }
      }

      // PLAYER DETECTION CHECK (fills suspicion -> triggers 10s Red Alert & Shooting, NOT instant death!)
      if (seesNow && !inCombatSight) {
        const rate = e.archetype === 'laserSniper' ? 2.6 : (this.floorState.isHiding ? 1.55 : 2.3);
        const prev = e.suspicion;
        e.suspicion = Math.min(1, e.suspicion + rate * dt);
        if (prev < 0.2 && e.suspicion >= 0.2) {
          soundEngine.play('suspicionPing', 0.85);
          setAlertBadgeState(e.rig.alertBadge, e.suspicion > 0.55 ? 'alert' : 'suspicious');
        }
        if (e.suspicion > 0.55) setAlertBadgeState(e.rig.alertBadge, 'alert');
        this.updateConeColor(e);
        if (e.suspicion >= 1.0) {
          this.triggerRedAlert(e.archetype === 'bossWarden' ? this.floorState.bossName : (ENEMY_STATS[e.archetype]?.name || 'Guard'), this.player.x, this.player.z);
          e.fireCD = Math.min(e.fireCD, 0.14);
        }
      } else if (!inCombatSight && e.suspicion > 0) {
        e.suspicion = Math.max(0, e.suspicion - 1.1 * dt);
        this.updateConeColor(e);
        if (e.suspicion <= 0.01 && !e.investigateTarget) {
          setAlertBadgeState(e.rig.alertBadge, (e.highAlertTimer > 0 || this.redAlertRem > 0.01) ? 'searching' : 'none');
        }
      } else {
        this.updateConeColor(e);
      }
      maxSusp = Math.max(maxSusp, e.suspicion);
    }
    this.floorState.suspicion = maxSusp;
    this.floorState.highAlertActive = anyHighAlert || this.redAlertRem > 0.01;
    this.bodyAlertRem = this.redAlertRem > 0.01 ? 0 : maxGuardAlert;
    if (this.bodyAlertRem <= 0.01) this.bodyAlertLabel = '';
  }

  // MARK: - 10-Second Floor-Wide Red Alarm, Enemy Shooting & Health/Armor System

  buildRandomFloorWaypoints(count = 4, firstX = null, firstZ = null) {
    const pts = [];
    if (firstX !== null && firstZ !== null) {
      pts.push(this.pushOutOfWalls(firstX, firstZ, 0.55));
    }
    const halfW = this.floor.width * 0.5 - 1.25;
    const halfD = this.floor.depth * 0.5 - 1.45;
    let tries = 0;
    while (pts.length < count && tries < 40) {
      tries += 1;
      const rx = (Math.random() * 2 - 1) * halfW;
      const rz = (Math.random() * 2 - 1) * halfD;
      if (!this.isWallBlocked(rx, rz, 0.58)) {
        pts.push({ x: rx, z: rz });
      }
    }
    return pts;
  }

  triggerRedAlert(sourceName, spottedX, spottedZ) {
    const wasActive = this.redAlertRem > 0.01;
    this.redAlertRem = 10.0;
    if (!wasActive) {
      this.floorState.alerts += 1;
      this.alarmPulseTimer = 1.4;
      soundEngine.play('alertAlarm', 1.0);
      this.cameraCtrl.triggerShake(0.28);
      this.cb.onBanner?.(`🚨 RED ALERT! ${sourceName.toUpperCase()} SPOTTED YOU!`, 2400);
    }

    // Put ALL alive guards on the floor into faster random-roam Red Alert!
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0.01) continue;
      e.highAlertTimer = Math.max(e.highAlertTimer, 10.0);
      if (e.archetype !== 'laserSniper') {
        e.searchQueue = this.buildRandomFloorWaypoints(4, spottedX, spottedZ);
        e.investigateTarget = null;
        e.investigateTimer = 0;
      }
      if (e.suspicion < 0.8) setAlertBadgeState(e.rig.alertBadge, 'searching');
    }
  }

  updateRedAlert(dt) {
    if (this.redAlertRem <= 0.01) return;
    this.redAlertRem = Math.max(0, this.redAlertRem - dt);

    // Whole-floor blinking crimson emergency lighting!
    const blink = 0.5 + 0.5 * Math.sin(this.floorTime * 11.5);
    const blackout = this.blackoutRem > 0.01;

    this.ambientLight.color.setRGB(
      0.86 + blink * 0.14,
      0.42 - blink * 0.24,
      0.46 - blink * 0.28
    );
    this.hemiLight.color.setRGB(
      0.96,
      0.45 - blink * 0.25,
      0.48 - blink * 0.28
    );
    this.alarmLight.intensity = (blackout ? 1.8 : 1.4) + blink * 3.6;
    this.scene.background.setRGB(
      0.16 + blink * 0.16,
      0.08,
      0.12
    );
    this.scene.fog.color.copy(this.scene.background);

    this.alarmPulseTimer -= dt;
    if (this.alarmPulseTimer <= 0 && this.redAlertRem > 0.4) {
      this.alarmPulseTimer = 1.65;
      soundEngine.play('alarmPulse', 0.62);
    }

    // After ~10s, Red Alert expires and everything returns cleanly to normal!
    if (this.redAlertRem <= 0.01) {
      this.redAlertRem = 0;
      const c = this.floor.contract;
      this.scene.background.setHex(c?.bgHex ?? 0x1b2838);
      this.scene.fog.color.setHex(c?.bgHex ?? 0x1b2838);
      this.ambientLight.color.setHex(c?.ambientHex ?? 0xdce6f2);
      this.hemiLight.color.setHex(0xf6faff);
      this.alarmLight.intensity = 0;
      if (!blackout) {
        this.ambientLight.intensity = 1.15;
        this.hemiLight.intensity = 1.05;
        this.sunLight.intensity = 1.85;
      }
      for (const e of this.floor.enemies) {
        if (!e.alive) continue;
        e.highAlertTimer = 0;
        e.suspicion = 0;
        e.combatAlert = false;
        e.searchQueue = [];
        e.investigateTarget = null;
        if (e.stunRemaining <= 0.01) setAlertBadgeState(e.rig.alertBadge, 'none');
      }
      this.cb.onBanner?.('✅ ALERT CLEARED · GUARDS BACK TO NORMAL');
    }
  }

  fireEnemyBullet(e) {
    const cfgMap = {
      patrolGuard: { cd: 0.78, dmg: 18, spd: 14.5, color: 0xff6b38 },
      shieldGuard: { cd: 0.88, dmg: 22, spd: 14.0, color: 0xff922b },
      laserSniper: { cd: 1.05, dmg: 30, spd: 20.0, color: 0xff2e4c },
      detectorDrone: { cd: 0.72, dmg: 14, spd: 15.0, color: 0xffe066 },
      bossWarden: { cd: 0.82, dmg: 22, spd: 15.8, color: this.floor.contract?.accentHex ?? 0xff3b5c }
    };
    const cfg = cfgMap[e.archetype] || cfgMap.patrolGuard;
    e.fireCD = e.archetype === 'bossWarden' && e.health <= 2 ? cfg.cd * 0.78 : cfg.cd;

    const dx = this.player.x - e.x;
    const dz = this.player.z - e.z;
    const baseAngle = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.07;
    const fanOffsets = e.archetype === 'bossWarden' ? [-0.22, 0, 0.22] : [0];
    const startY = (e.y || 0) + (e.archetype === 'detectorDrone' ? 1.55 : 1.05);
    const sourceName = e.archetype === 'bossWarden' ? this.floorState.bossName : (ENEMY_STATS[e.archetype]?.name || 'Guard');

    for (const off of fanOffsets) {
      const angle = baseAngle + off;
      const vx = Math.sin(angle) * cfg.spd;
      const vz = Math.cos(angle) * cfg.spd;
      const startX = e.x + Math.sin(angle) * 0.65;
      const startZ = e.z + Math.cos(angle) * 0.65;

      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 0.58, 8),
        glowingMaterial(cfg.color, 0.98)
      );
      mesh.position.set(startX, startY, startZ);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(vx, 0, vz).normalize());
      this.vfxContainer.add(mesh);

      this.bullets.push({
        mesh,
        x: startX,
        y: startY,
        z: startZ,
        vx,
        vz,
        damage: cfg.dmg,
        color: cfg.color,
        source: sourceName,
        age: 0,
        alive: true
      });
    }

    // Muzzle flash burst
    this.spawnBurst(e.x + Math.sin(baseAngle) * 0.65, startY, e.z + Math.cos(baseAngle) * 0.65, cfg.color, 0.52, 0.15);
    soundEngine.play(e.archetype === 'laserSniper' ? 'laserShot' : 'gunshot', 0.92);
  }

  fireRetaliationShot(e, tx, tz) {
    // Guard counter-fire directed up at the player's last firing spot on the Sniper Balcony!
    const dx = tx - e.x;
    const dz = tz - e.z;
    const angle = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.06;
    e.yaw = Math.atan2(-dx, -dz);
    e.rig.root.rotation.y = e.yaw;
    const spd = 17.5;
    const vx = Math.sin(angle) * spd;
    const vz = Math.cos(angle) * spd;
    const startX = e.x + Math.sin(angle) * 0.65;
    const startZ = e.z + Math.cos(angle) * 0.65;
    const startY = (e.y || 0) + (e.archetype === 'detectorDrone' ? 1.55 : 1.05);
    const color = 0xff2e4c;

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.72, 8),
      glowingMaterial(color, 0.98)
    );
    mesh.position.set(startX, startY, startZ);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(vx, 0, vz).normalize());
    this.vfxContainer.add(mesh);

    this.spawnBurst(startX, startY, startZ, color, 0.55, 0.16);
    soundEngine.play('laserShot', 0.85);
    this.bullets.push({
      mesh,
      x: startX,
      y: startY,
      z: startZ,
      vx,
      vz,
      damage: 24,
      color,
      source: 'Retaliating Guard',
      ignoreParapet: true,
      age: 0,
      alive: true
    });
  }

  isBulletBlocked(x, z, r, ignoreParapet = false) {
    for (const w of this.floor.walls) {
      if (w.active === false) continue;
      if (ignoreParapet && w.isParapet) continue;
      if (x >= w.minX - r && x <= w.maxX + r && z >= w.minZ - r && z <= w.maxZ + r) return true;
    }
    return false;
  }

  updateBullets(dt) {
    const halfW = this.floor.width * 0.5;
    const halfD = this.floor.depth * 0.5;
    for (const b of this.bullets) {
      if (!b.alive) continue;
      b.age += dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);

      // Out of bounds or expired
      if (b.age > 2.6 || Math.abs(b.x) > halfW || Math.abs(b.z) > halfD) {
        b.alive = false;
        this.vfxContainer.remove(b.mesh);
        continue;
      }

      // Blocked by solid walls, sniper cover pillars, desks, server racks, or glass partitions!
      if (this.isBulletBlocked(b.x, b.z, 0.14, Boolean(b.ignoreParapet))) {
        b.alive = false;
        this.vfxContainer.remove(b.mesh);
        this.spawnBurst(b.x, b.y, b.z, b.color, 0.42, 0.18);
        continue;
      }

      // Player hit check (completely safe while inside a closed locker, in vent transit, or dashing!)
      const vulnerable = !this.isDashing && this.lockerState.mode !== 'inside' && this.ventAnim.mode === 'none';
      if (vulnerable && Math.hypot(b.x - this.player.x, b.z - this.player.z) < 0.58) {
        b.alive = false;
        this.vfxContainer.remove(b.mesh);
        this.applyPlayerDamage(b.damage, b.source);
        if (this.phase !== 'playing') return;
      }
    }
    this.bullets = this.bullets.filter(b => b.alive);
  }

  applyPlayerDamage(amount, source) {
    if (this.transitioning || this.phase !== 'playing' || !this.run) return;
    this.lastDamageSource = source;

    let remaining = amount;
    if (this.run.armor > 0) {
      // Kevlar Protective Gear absorbs hits first with 25% damage mitigation!
      const effectiveCost = Math.ceil(remaining * 0.78);
      const absorbed = Math.min(this.run.armor, effectiveCost);
      this.run.armor -= absorbed;
      remaining = Math.max(0, remaining - Math.ceil(absorbed / 0.78));
    }

    if (remaining > 0) {
      this.run.hp = Math.max(0, this.run.hp - remaining);
    }

    this.damageFlashRem = 0.28;
    soundEngine.play('playerHit', 1.0);
    this.cameraCtrl.triggerShake(0.28);
    this.spawnBurst(this.player.x, 0.9, this.player.z, remaining > 0 ? 0xff3b47 : 0x4de0ff, 0.85, 0.26);
    this.pushHUD(true);

    // Health reached 0 -> Pause & offer paid Floor Replay vs Contract Forfeit!
    if (this.run.hp <= 0) {
      this.phase = 'downed';
      // Clear mid-air bullets cleanly
      for (const b of this.bullets) this.vfxContainer.remove(b.mesh);
      this.bullets = [];
      soundEngine.play('busted', 0.95);
      this.cb.onPlayerDowned?.({
        source,
        floorIndex: this.run.floorIndex,
        replayCost: this.getReplayCost(),
        runCash: this.run.cash
      });
      return;
    }

    // Low HP (<= 40%) -> Automatically offer Tactical Field Supply Modal (Bandage / Protective Gear / Floor Skill)!
    if (this.run.hp <= this.run.maxHp * 0.40 && !this.lowHpPromptShown) {
      this.lowHpPromptShown = true;
      this.phase = 'lowHpShop';
      this.input.dx = 0;
      this.input.dy = 0;
      this.input.held = false;
      this.cb.onLowHpOffer?.({
        hp: this.run.hp,
        maxHp: this.run.maxHp,
        armor: this.run.armor,
        maxArmor: this.run.maxArmor,
        currentElementId: this.loadout.element.id
      });
    }
  }

  checkPointInVision(e, px, pz, range) {
    const dx = px - e.x, dz = pz - e.z;
    const d = Math.hypot(dx, dz);
    if (d > range || d < 0.01) return false;
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    const dot = (dx / d) * fx + (dz / d) * fz;
    if (dot < Math.cos(e.halfAngle)) return false;
    const wallHit = this.raycastSolidWalls(e.x, e.z, dx / d, dz / d, range);
    return d <= wallHit + 0.05;
  }

  checkPlayerInVision(e, range) {
    if (this.sniper?.active) return false;
    if (this.isStealthed || this.isDashing) return false;
    // Completely concealed inside closed Security Locker or during Air Vent transit!
    if (this.lockerState.mode === 'entering' || this.lockerState.mode === 'inside') return false;
    if (this.ventAnim.mode !== 'none') return false;
    return this.checkPointInVision(e, this.player.x, this.player.z, range);
  }

  updateConeColor(e) {
    if (!e.visionMat) return;
    if (e.archetype === 'laserSniper') {
      e.visionMat.color.setHex(e.suspicion > 0.35 || this.redAlertRem > 0.01 ? 0xffebeb : 0xff2e3d);
      return;
    }
    if (e.suspicion > 0.65 || this.redAlertRem > 0.01) e.visionMat.color.setHex(0xff3b45);
    else if (e.suspicion > 0.15 || e.highAlertTimer > 0.01) e.visionMat.color.setHex(0xff9b2e);
    else e.visionMat.color.setHex(e.archetype === 'bossWarden' ? 0xff6b47 : 0xffe566);
  }

  updateLasers() {
    const blackout = this.blackoutRem > 0.01;
    for (const g of this.floor.laserGrids) {
      if (blackout) { g.active = false; g.beamGroup.visible = false; continue; }
      const pos = ((this.floorTime + g.phase) % g.cycle) / g.cycle;
      g.active = pos < g.activeFraction;
      g.beamGroup.visible = g.active;
      if (g.active && !this.isDashing && this.invisRem <= 0.01 && this.ventAnim.mode === 'none' && this.lockerState.mode === 'none' && this.laserHitCD <= 0) {
        if (this.distPointSeg(this.player.x, this.player.z, g.ax, g.az, g.bx, g.bz) < 0.44) {
          this.laserHitCD = 0.95;
          this.triggerRedAlert('Laser Security Grid', this.player.x, this.player.z);
          this.applyPlayerDamage(32, 'Laser Security Grid');
          return;
        }
      }
    }
  }

  updateFuseBoxes(dt) {
    for (const f of this.floor.fuseBoxes) {
      f.label.position.y = 2.55 + Math.sin(this.floorTime * 3.0) * 0.10;
      if (f.triggered) {
        if (f.canRecharge) {
          f.rechargeTimer -= dt;
          if (f.rechargeTimer <= 0) {
            f.triggered = false;
            const onMat = fuseWarningSignMaterial(false);
            f.signs.forEach(s => s.material = onMat);
            f.ring.visible = true;
            f.label.visible = true;
          }
        }
        continue;
      }
      if (Math.hypot(this.player.x - f.x, this.player.z - f.z) <= 1.65) {
        this.activateFuseBox(f);
      }
    }
  }

  activateFuseBox(f) {
    if (f.triggered) return;
    f.triggered = true;
    f.rechargeTimer = 14.0;
    const offMat = fuseWarningSignMaterial(true);
    f.signs.forEach(s => s.material = offMat);
    f.ring.visible = false;
    f.label.visible = false;

    const dur = 6.0 + (this.hasPerk('blackoutAmp') ? 4.0 : 0);
    this.blackoutRem = Math.max(this.blackoutRem, dur);
    this.ambientLight.intensity = 0.34;
    this.hemiLight.intensity = 0.25;
    this.sunLight.intensity = 0.48;

    if (this.hasPerk('blackoutAmp')) {
      for (const e of this.floor.enemies) {
        if (e.alive && e.archetype === 'detectorDrone') {
          e.stunRemaining = Math.max(e.stunRemaining, 4.5);
          setAlertBadgeState(e.rig.alertBadge, 'stunned');
        }
      }
    }
    this.spawnBurst(f.x, 1.0, f.z, 0xffe040, 1.5, 0.45);
    soundEngine.play('fuseCut');
    this.cb.onBanner?.(`⚡ BLACKOUT! LIGHTS OUT (${Math.round(dur)}s)`);
  }

  updateVents(dt) {
    for (const v of this.floor.airVents) {
      const s = 1 + Math.sin(this.floorTime * 3.5) * 0.07;
      v.glow.scale.set(s, s, 1);
    }

    // Active Air Vent shrink-in / poof-out animation!
    if (this.ventAnim.mode !== 'none') {
      const va = this.ventAnim;
      va.timer += dt;
      if (va.mode === 'entering') {
        const t = Math.min(1, va.timer / 0.24);
        const e = 1 - Math.pow(1 - t, 2);
        this.player.x += (va.fromVent.x - this.player.x) * Math.min(1, dt * 16);
        this.player.z += (va.fromVent.z - this.player.z) * Math.min(1, dt * 16);
        this.ninja.root.position.set(this.player.x, -0.32 * e, this.player.z);
        this.ninja.root.rotation.y += dt * 10;
        this.ninja.root.scale.setScalar(Math.max(0.08, 1 - e * 0.92));
        if (t >= 1) {
          const safe = this.pushOutOfWalls(va.toVent.x, va.toVent.z, PLAYER_RADIUS);
          this.player.x = safe.x;
          this.player.z = safe.z;
          this.ninja.root.position.set(safe.x, -0.30, safe.z);
          this.ninja.root.scale.setScalar(0.12);
          va.mode = 'exiting';
          va.timer = 0;
          soundEngine.play('poof', 0.88);
          this.spawnPoof(safe.x, safe.z, 0x62ecff);
        }
        return;
      }
      if (va.mode === 'exiting') {
        const t = Math.min(1, va.timer / 0.22);
        const e = 1 - Math.pow(1 - t, 3);
        const overshoot = Math.sin(t * Math.PI) * 0.14;
        this.ninja.root.position.set(this.player.x, -0.30 * (1 - e), this.player.z);
        this.ninja.root.scale.setScalar(0.12 + 0.88 * e + overshoot);
        if (t >= 1) {
          this.ninja.root.position.set(this.player.x, 0, this.player.z);
          this.ninja.root.scale.set(1, 1, 1);
          this.ventAnim = { mode: 'none', fromVent: null, toVent: null, timer: 0 };
          this.ventCD = 2.0;
        }
        return;
      }
    }

    if (this.ventCD > 0 || this.isDashing || this.lockerState.mode !== 'none') return;
    for (const v of this.floor.airVents) {
      if (Math.hypot(this.player.x - v.x, this.player.z - v.z) <= 0.92) {
        const dest = this.floor.airVents.find(o => o.id === v.linkedId);
        if (!dest) continue;
        this.ventAnim = { mode: 'entering', fromVent: v, toVent: dest, timer: 0 };
        soundEngine.play('ventWarp', 0.95);
        soundEngine.play('poof', 0.82);
        this.spawnPoof(v.x, v.z, 0x62ecff);
        this.cb.onBanner?.('💨 VENT WARP');
        return;
      }
    }
  }

  updateTerminals(dt) {
    let hacking = false, best = 0;
    for (const t of this.floor.terminals) {
      if (t.label) t.label.position.y = 2.55 + Math.sin(this.floorTime * 3.2) * 0.12;
      if (t.hacked) {
        if (t.isDisruptor) {
          t.rechargeTimer -= dt;
          if (t.rechargeTimer <= 0) {
            t.hacked = false;
            t.progress = 0;
            const readyMat = computerScreenMaterial(false);
            t.screens.forEach(s => s.material = readyMat);
            t.ring.material = glowingMaterial(0xd946ef, 0.85);
            t.ring.scale.set(1, 1, 1);
            if (t.label) {
              const readyLbl = makeFloatingLabel('⚡ DISRUPT BOSS', 'rgba(34,12,48,0.94)', '#f0abfc', '#d946ef');
              readyLbl.position.copy(t.label.position);
              t.label.parent.add(readyLbl);
              t.label.parent.remove(t.label);
              t.label = readyLbl;
            }
          }
        }
        continue;
      }
      // Generous 1.95m ring around the solid computer kiosk collider so player stands right beside it!
      if (Math.hypot(this.player.x - t.x, this.player.z - t.z) <= 1.95) {
        hacking = true;
        const hackDur = t.isDisruptor ? 1.55 : 2.0;
        t.progress = Math.min(1, t.progress + dt / hackDur);
        best = Math.max(best, t.progress);
        const sc = 1 - t.progress * 0.25;
        t.ring.scale.set(sc, sc, 1);
        this.hackTickTimer -= dt;
        if (this.hackTickTimer <= 0) {
          this.hackTickTimer = 0.34;
          soundEngine.play('hackTick', 0.75);
        }
        if (t.progress >= 1) {
          t.hacked = true;
          const okMat = computerScreenMaterial(true);
          t.screens.forEach(s => s.material = okMat);
          t.ring.material = glowingMaterial(t.isDisruptor ? 0xd946ef : 0x38f58f, 0.75);
          if (t.isDisruptor) {
            t.rechargeTimer = 14.0;
            if (t.label) {
              const coolLbl = makeFloatingLabel('⚡ RECHARGING', 'rgba(32,20,44,0.9)', '#c084fc', '#a855f7');
              coolLbl.position.copy(t.label.position);
              t.label.parent.add(coolLbl);
              t.label.parent.remove(t.label);
              t.label = coolLbl;
            }
            const boss = this.floor.enemies.find(en => en.alive && en.archetype === 'bossWarden');
            if (boss) {
              boss.stunRemaining = Math.max(boss.stunRemaining, 4.8);
              boss.bossInvulnRem = 0;
              if (boss.rig.shieldMesh) boss.rig.shieldMesh.visible = false;
              setAlertBadgeState(boss.rig.alertBadge, 'stunned');
              this.spawnStreak(t.x, 1.5, t.z, boss.x, 1.4, boss.z, 0xe879f9);
              this.spawnBurst(boss.x, 1.2, boss.z, 0xe879f9, 2.2, 0.45);
              this.spawnRipple(boss.x, boss.z, 3.2, 0xe879f9);
            }
            soundEngine.play('lightningStrike', 1.0);
            this.cameraCtrl.triggerShake(0.28);
            this.cb.onBanner?.(`⚡ ${this.floorState.bossName} SHIELD BROKEN! STRIKE NOW (4.8s)!`, 2400);
          } else {
            if (t.label) {
              const done = makeFloatingLabel('✓ HACKED', 'rgba(8,36,24,0.92)', '#4cf5a6', '#38f58f');
              done.position.copy(t.label.position);
              t.label.parent.add(done);
              t.label.parent.remove(t.label);
              t.label = done;
            }
            soundEngine.play('hackComplete');
            this.run.hacks += 1;
            this.floorState.hacks += 1;
            this.run.xp += 45;
            this.spawnCashOrbs(t.x, t.z, 160, 4);
            this.cb.onBanner?.('💻 COMPUTER HACKED!');
          }
        }
      } else if (t.progress > 0) {
        t.progress = Math.max(0, t.progress - dt * 0.35);
      }
    }
    this.floorState.isHacking = hacking;
    this.floorState.hackProgress = best;
    if (hacking) this.floorState.interactLabel = '💻 HACKING';
  }

  updateHostages(dt) {
    if (!this.floor?.hostages?.length) return;
    let rescuing = false, best = 0;
    for (const h of this.floor.hostages) {
      if (h.rescued) {
        if (h.extractAnim < 1) {
          h.extractAnim = Math.min(1, h.extractAnim + dt * 2.4);
          h.rig.root.position.y = h.extractAnim * 2.2;
          h.rig.root.scale.setScalar(Math.max(0.02, 1 - h.extractAnim));
          if (h.extractAnim >= 1) this.floor.root.remove(h.rig.root);
        }
        continue;
      }
      if (h.label) h.label.position.y = 2.05 + Math.sin(this.floorTime * 3.5) * 0.12;
      if (h.rig.head) h.rig.head.rotation.y = Math.sin(this.floorTime * 2.1 + h.x) * 0.35;

      if (Math.hypot(this.player.x - h.x, this.player.z - h.z) <= 1.95) {
        rescuing = true;
        h.progress = Math.min(1, h.progress + dt / 1.45);
        best = Math.max(best, h.progress);
        const sc = 1 - h.progress * 0.30;
        if (h.ring) h.ring.scale.set(sc, sc, 1);
        this.hackTickTimer -= dt;
        if (this.hackTickTimer <= 0) {
          this.hackTickTimer = 0.32;
          soundEngine.play('hackTick', 0.72);
        }
        if (h.progress >= 1) {
          h.rescued = true;
          h.extractAnim = 0;
          if (h.ring) h.ring.visible = false;
          if (h.label) h.label.visible = false;
          soundEngine.play('hostageFree', 1.0);
          this.spawnPoof(h.x, h.z, 0x38f59e);
          this.spawnBurst(h.x, 1.0, h.z, 0x4cf5a6, 1.8, 0.45);
          this.floorState.rescues += 1;
          this.run.cash += 200;
          this.run.xp += 60;
          this.cb.onBanner?.('🆘 HOSTAGE RESCUED & EXTRACTED! +$200', 1800);
        }
      } else if (h.progress > 0) {
        h.progress = Math.max(0, h.progress - dt * 0.40);
      }
    }
    if (rescuing) {
      this.floorState.isHacking = true;
      this.floorState.hackProgress = best;
      this.floorState.interactLabel = '🆘 FREEING HOSTAGE';
    }
  }

  updateSabotageTargets(dt, fuseOnly = false) {
    if (!this.floor?.sabotageTargets?.length) return;
    let planting = false, best = 0;

    for (const s of this.floor.sabotageTargets) {
      if (s.label) s.label.position.y = 2.62 + Math.sin(this.floorTime * 3.4) * 0.12;
      if (s.state !== 'destroyed' && s.rings) {
        const spin = s.state === 'armed' ? 7.5 : 2.0;
        s.rings[0].rotation.z += dt * spin;
        s.rings[1].rotation.z -= dt * spin;
      }

      if (s.state === 'destroyed') continue;

      if (s.state === 'armed') {
        s.fuseRem -= dt;
        s.beepTimer -= dt;
        if (s.c4Mesh) {
          const blink = Math.sin(this.floorTime * (s.fuseRem < 1.0 ? 28 : 14)) > 0;
          s.c4Mesh.scale.setScalar(blink ? 1.25 : 0.92);
        }
        if (s.beepTimer <= 0 && s.fuseRem > 0.05) {
          s.beepTimer = s.fuseRem < 1.0 ? 0.22 : 0.46;
          soundEngine.play('c4Beep', 0.9);
        }
        if (s.fuseRem <= 0) {
          s.state = 'destroyed';
          if (s.c4Mesh) s.group.remove(s.c4Mesh);
          s.coreMesh.material = clayMaterial(0x1f242d, 0.9);
          s.ring.visible = false;
          if (s.label) {
            const done = makeFloatingLabel('✓ DESTROYED', 'rgba(8,36,24,0.92)', '#4cf5a6', '#38f58f');
            done.position.copy(s.label.position);
            s.group.add(done);
            s.group.remove(s.label);
            s.label = done;
          }

          // MASSIVE C4 SABOTAGE DETONATION!
          soundEngine.play('bombExplode', 1.0);
          soundEngine.play('glassBreak', 0.8);
          this.cameraCtrl.triggerShake(0.48);
          this.spawnBurst(s.x, 1.1, s.z, 0xff5a1f, 3.8, 0.60);
          this.spawnBurst(s.x, 1.5, s.z, 0xfff0b3, 1.8, 0.34);
          this.spawnRipple(s.x, s.z, 4.8, 0xff8c00);

          // Blast eliminates nearby guards!
          for (const e of this.floor.enemies) {
            if (e.alive && Math.hypot(e.x - s.x, e.z - s.z) <= 4.4) {
              this.damageEnemy(e);
            }
          }
          // Blast hurts player if they didn't run clear!
          const safe = this.isDashing || this.lockerState.mode === 'inside' || this.ventAnim.mode !== 'none';
          if (!safe && Math.hypot(this.player.x - s.x, this.player.z - s.z) <= 3.6) {
            this.applyPlayerDamage(28, 'C4 Blast');
          }

          this.floorState.sabotages += 1;
          this.run.cash += 220;
          this.run.xp += 65;
          this.cb.onBanner?.('💥 REACTOR CORE DESTROYED! +$220 · RELOCATE!', 2100);
          this.alertGuardsToLocation(s.x, s.z, 13.0, true, '💥 SABOTAGE ALERT');
        }
        continue;
      }

      // Intact core: stand inside ring for 1.55s to plant C4!
      if (!fuseOnly && Math.hypot(this.player.x - s.x, this.player.z - s.z) <= 2.05) {
        planting = true;
        s.progress = Math.min(1, s.progress + dt / 1.55);
        best = Math.max(best, s.progress);
        const sc = 1 - s.progress * 0.28;
        s.ring.scale.set(sc, sc, 1);
        this.hackTickTimer -= dt;
        if (this.hackTickTimer <= 0) {
          this.hackTickTimer = 0.30;
          soundEngine.play('c4Beep', 0.65);
        }
        if (s.progress >= 1) {
          s.state = 'armed';
          s.fuseRem = 2.6;
          s.beepTimer = 0.1;
          s.ring.material = glowingMaterial(0xff2e44, 0.92);
          s.ring.scale.set(1.15, 1.15, 1);

          // Attach visible blinking C4 charge onto core!
          const c4 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.16), glowingMaterial(0xff2e44, 0.98));
          c4.position.set(0, 1.05, 0.45);
          s.group.add(c4);
          s.c4Mesh = c4;

          if (s.label) {
            const armedLbl = makeFloatingLabel('⏱️ C4 ARMED — RUN!', 'rgba(68,12,18,0.95)', '#ff7885', '#ff2e44');
            armedLbl.position.copy(s.label.position);
            s.group.add(armedLbl);
            s.group.remove(s.label);
            s.label = armedLbl;
          }
          soundEngine.play('c4Beep', 1.0);
          this.cb.onBanner?.('💣 C4 PLANTED! 2.6s — GET CLEAR!', 1800);
        }
      } else if (s.progress > 0) {
        s.progress = Math.max(0, s.progress - dt * 0.35);
      }
    }

    if (planting) {
      this.floorState.isHacking = true;
      this.floorState.hackProgress = best;
      this.floorState.interactLabel = '💣 PLANTING C4';
    }
  }

  updateCashOrbs(dt) {
    const rad = this.hasPerk('coinMagnet') ? 6.2 : 2.6;
    const bonus = this.hasPerk('coinMagnet') ? 1.2 : 1.0;
    for (const o of this.cashOrbs) {
      if (o.collected) continue;
      o.age += dt;
      o.mesh.rotation.y += dt * 2.2;
      const dx = this.player.x - o.x, dz = this.player.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < rad) {
        o.x += (dx / Math.max(0.01, d)) * 11.5 * dt;
        o.z += (dz / Math.max(0.01, d)) * 11.5 * dt;
        o.mesh.position.set(o.x, 0.25 + Math.sin(o.age * 5) * 0.06, o.z);
      }
      if (d < 0.80) {
        o.collected = true;
        this.vfxContainer.remove(o.mesh);
        this.run.cash += Math.round(o.value * bonus);
        soundEngine.play('coinPickup', 0.7);
      }
    }
    this.cashOrbs = this.cashOrbs.filter(o => !o.collected);
  }

  updateExit(dt) {
    const lift = this.floor.lift;
    if (!lift) {
      // Sniper Overwatch floor completes cleanly once all targets are eliminated!
      if (this.sniper?.active && this.isObjectiveComplete && !this.sniper.completing && !this.transitioning) {
        this.sniper.completing = true;
        this.cb.onBanner?.('🎯 ALL TARGETS ELIMINATED! EXTRACTING...', 1500);
        setTimeout(() => this.completeFloor(), 700);
      }
      return;
    }
    lift.label.position.y = 3.45 + Math.sin(this.floorTime * 3.0) * 0.12;

    if (!this.exitUnlocked && this.isObjectiveComplete) {
      this.exitUnlocked = true;
      // Disable locked door collider so player walks right INTO the open elevator cabin!
      if (lift.doorCollider) lift.doorCollider.active = false;
      lift.headerSign.material = liftHeaderMaterial(true);
      lift.callLight.material = glowingMaterial(0x38f59e);
      lift.floorMat.material = glowingMaterial(0x38f59e, 0.52);

      const openLbl = makeFloatingLabel('▲ EXIT LIFT OPEN', 'rgba(8,36,24,0.94)', '#4cf5a6', '#38f59e');
      openLbl.scale.set(2.45, 0.62, 1);
      openLbl.position.copy(lift.label.position);
      lift.group.add(openLbl);
      lift.group.remove(lift.label);
      lift.label = openLbl;

      soundEngine.play('floorClear', 0.85);
      this.cb.onBanner?.('▲ EXIT LIFT OPEN! BOARD THE ELEVATOR');
    }

    if (this.exitUnlocked && lift.doorOpenProgress < 1) {
      lift.doorOpenProgress = Math.min(1, lift.doorOpenProgress + dt * 1.8);
      const slide = lift.doorOpenProgress * 1.25;
      lift.leftDoor.position.x = -0.72 - slide;
      lift.rightDoor.position.x = 0.72 + slide;
    }

    if (!this.exitUnlocked) return;
    if (Math.hypot(this.player.x - this.floor.exit.x, this.player.z - this.floor.exit.z) <= 1.55) {
      this.completeFloor();
    }
  }

  completeFloor() {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.play('floorClear');

    this.run.floorsCleared += 1;
    this.run.cash += 120 + this.run.floorIndex * 35;
    this.run.xp += 55 + this.run.floorIndex * 18;
    if (this.floorState.alerts === 0 && this.floor.objective.type !== 'boss') {
      this.run.ghostFloors += 1;
      this.run.cash += 220;
      this.run.xp += 55;
      this.cb.onBanner?.('GHOST BONUS! +$220');
    }

    if (this.run.floorIndex >= this.run.totalFloors) {
      this.phase = 'finished';
      this.cb.onRunFinished?.(true, null, this.run);
    } else {
      const pool = PERKS.filter(p => !this.run.perks.includes(p.id)).sort(() => Math.random() - 0.5).slice(0, 3);
      this.phase = 'perk';
      this.cb.onPerkOffer?.(this.run.floorIndex, pool);
    }
  }

  triggerCaught(source) {
    if (this.transitioning) return;
    this.transitioning = true;
    this.floorState.alerts += 1;
    soundEngine.play('alertAlarm', 1.0);
    this.cameraCtrl.triggerShake(0.45);
    this.cb.onBanner?.(`🚨 ALARM! SPOTTED BY ${source.toUpperCase()}!`);
    setTimeout(() => soundEngine.play('busted', 0.9), 420);
    setTimeout(() => {
      this.phase = 'finished';
      this.cb.onRunFinished?.(false, `Spotted by ${source}`, this.run);
    }, 760);
  }

  // MARK: - 3D VFX & Cash Bill Stacks

  spawnCashOrbs(cx, cz, total, count) {
    const each = Math.max(20, Math.round(total / Math.max(1, count)));
    const mat = cashBillStackMaterial();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const dist = 0.75 + Math.random() * 0.75;
      const safe = this.pushOutOfWalls(cx + Math.cos(a) * dist, cz + Math.sin(a) * dist, 0.36);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.26), mat);
      mesh.position.set(safe.x, 0.22, safe.z);
      mesh.rotation.y = Math.random() * Math.PI;
      mesh.castShadow = true;
      this.vfxContainer.add(mesh);
      this.cashOrbs.push({ mesh, x: safe.x, z: safe.z, value: each, age: 0, collected: false });
    }
  }

  spawnBurst(x, y, z, color, radius, dur) {
    const mat = glowingMaterial(color, 0.55);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.45, 10, 10), mat);
    mesh.position.set(x, y, z);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur, startOp: 0.55, scaleTo: 2.2 });
  }

  spawnSlashArc(x, z, yaw, color) {
    const mat = glowingMaterial(color, 0.9);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 20), mat);
    mesh.position.set(x, 0.9, z);
    mesh.rotation.set(Math.PI / 2.3, yaw, 0.2);
    mesh.scale.setScalar(0.5);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.2, startOp: 0.9, scaleTo: 1.65, spinY: 6 });
  }

  spawnRipple(x, z, maxR, color) {
    const mat = glowingMaterial(color, 0.82);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.032, 8, 28), mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.65, startOp: 0.82, scaleTo: Math.max(1.2, maxR * 2) });
  }

  spawnStreak(ax, ay, az, bx, by, bz, color) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const mat = glowingMaterial(color, 0.92);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), mat);
    mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    this.vfxContainer.add(mesh);
    this.vfx.push({ mesh, mat, age: 0, dur: 0.24, startOp: 0.92, scaleTo: 1.0 });
  }

  updateVFX(dt) {
    for (const v of this.vfx) {
      v.age += dt;
      const t = Math.min(1, v.age / v.dur);
      const s = 1 + (v.scaleTo - 1) * t;
      v.mesh.scale.setScalar(s);
      if (v.spinY) v.mesh.rotation.z += v.spinY * dt;
      v.mat.opacity = v.startOp * (1 - t);
      if (t >= 1) this.vfxContainer.remove(v.mesh);
    }
    this.vfx = this.vfx.filter(v => v.age < v.dur);
  }

  // MARK: - Sub-Stepped Rock-Solid Collision Solver (Zero Merging Into Any Solid Object!)

  isWallBlocked(x, z, r) {
    for (const w of this.floor.walls) {
      if (w.active === false) continue;
      if (x >= w.minX - r && x <= w.maxX + r && z >= w.minZ - r && z <= w.maxZ + r) return true;
    }
    return false;
  }

  pushOutOfWalls(x, z, r) {
    let rx = x, rz = z;
    // Clamp inside outer diorama boundary
    const halfW = this.floor.width * 0.5 - r - 0.1;
    const halfD = this.floor.depth * 0.5 - r - 0.1;
    rx = Math.max(-halfW, Math.min(halfW, rx));
    // Allow stepping north into open exit lift cabin when unlocked
    const minZ = this.exitUnlocked ? -halfD - 1.8 : -halfD;
    rz = Math.max(minZ, Math.min(halfD, rz));

    for (let iter = 0; iter < 4; iter++) {
      for (const w of this.floor.walls) {
        if (w.active === false) continue;
        const cx = Math.max(w.minX, Math.min(rx, w.maxX));
        const cz = Math.max(w.minZ, Math.min(rz, w.maxZ));
        const dx = rx - cx;
        const dz = rz - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = r - dist + 0.005;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            const dl = Math.abs(rx - w.minX);
            const dr = Math.abs(w.maxX - rx);
            const dt = Math.abs(rz - w.minZ);
            const db = Math.abs(w.maxZ - rz);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) rx = w.minX - r - 0.01;
            else if (m === dr) rx = w.maxX + r + 0.01;
            else if (m === dt) rz = w.minZ - r - 0.01;
            else rz = w.maxZ + r + 0.01;
          }
        }
      }
    }
    return { x: rx, z: rz };
  }

  resolveWallsSubstepped(x, z, dx, dz, r) {
    const totalDist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(totalDist / 0.10));
    const sx = dx / steps;
    const sz = dz / steps;
    let rx = x, rz = z;
    for (let i = 0; i < steps; i++) {
      if (!this.isWallBlocked(rx + sx, rz, r)) rx += sx;
      if (!this.isWallBlocked(rx, rz + sz, r)) rz += sz;
      const clean = this.pushOutOfWalls(rx, rz, r);
      rx = clean.x;
      rz = clean.z;
    }
    return { x: rx, z: rz };
  }

  safeDashDestination(ax, az, bx, bz, r) {
    const steps = 18;
    let lastX = ax, lastZ = az;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const cx = ax + (bx - ax) * t;
      const cz = az + (bz - az) * t;
      if (this.isWallBlocked(cx, cz, r)) break;
      lastX = cx; lastZ = cz;
    }
    return this.pushOutOfWalls(lastX, lastZ, r);
  }

  hasClearMovePath(ax, az, bx, bz) {
    const steps = 12;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      for (const w of this.floor.walls) {
        if (w.active === false) continue;
        if (px >= w.minX - 0.15 && px <= w.maxX + 0.15 && pz >= w.minZ - 0.15 && pz <= w.maxZ + 0.15) {
          return false;
        }
      }
    }
    return true;
  }

  hasLOS(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) return true;
    const hit = this.raycastSolidWalls(ax, az, dx / dist, dz / dist, dist);
    return hit >= dist - 0.05;
  }

  distPointSeg(px, pz, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az;
    const l2 = vx * vx + vz * vz;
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
      contractName: this.floor.contract?.name || 'Obsidian Spire',
      cash: this.run.cash,
      hp: this.run.hp,
      maxHp: this.run.maxHp,
      armor: this.run.armor,
      maxArmor: this.run.maxArmor,
      combo: this.run.combo,
      comboRatio: this.run.comboTimer / Math.max(0.1, this.run.comboMax),
      objectiveText: this.objectiveText,
      objectiveDone: this.isObjectiveComplete,
      kos: this.floorState.kos,
      hacks: this.floorState.hacks,
      rescues: this.floorState.rescues,
      sabotages: this.floorState.sabotages,
      element: this.loadout.element,
      power: this.loadout.power,
      elementLevel: this.loadout.elementLevel || 1,
      suspicion: this.floorState.suspicion,
      redAlertRem: this.redAlertRem,
      bodyAlertRem: this.bodyAlertRem,
      bodyAlertMax: this.bodyAlertMax,
      bodyAlertLabel: this.bodyAlertLabel,
      damageFlashRem: this.damageFlashRem,
      isHacking: this.floorState.isHacking,
      hackProgress: this.floorState.hackProgress,
      interactLabel: this.floorState.interactLabel || '💻 HACKING',
      inHideLocker: this.floorState.inHideLocker,
      lockerInside: this.lockerState.mode === 'inside',
      highAlertActive: this.floorState.highAlertActive,
      lowHpAvailable: this.run.hp > 0 && this.run.hp <= this.run.maxHp * 0.45,
      bossHp: this.floorState.bossHp,
      bossMaxHp: this.floorState.bossMaxHp,
      bossName: this.floorState.bossName,
      isSniperMode: Boolean(this.sniper?.active),
      isSniperZoomed: Boolean(this.sniper?.active && this.sniper.zoom > 1.5),
      sniperZoom: this.sniper?.zoom || 1,
      sniperFireCD: this.sniper?.fireCD || 0,
      sniperRetaliateRem: this.sniper?.retaliateRem || 0,
      blackoutRem: this.blackoutRem,
      invisRem: this.invisRem
    }, force);
  }
}

// Live 3D Ninja Turntable Preview for Menu & Loadout
export class NinjaPreviewRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    this.camera.position.set(0, 1.50, 4.35);
    this.camera.lookAt(0, 0.88, 0);

    this.scene.add(new THREE.AmbientLight(0xd8e6f8, 1.35));
    const key = new THREE.DirectionalLight(0xfff5e6, 2.1);
    key.position.set(2.5, 4.2, 3.5);
    this.scene.add(key);

    this.rimLight = new THREE.PointLight(0xff6b38, 3.2, 10);
    this.rimLight.position.set(-1.8, 2.0, -1.8);
    this.scene.add(this.rimLight);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.14, 28), metalMaterial(0x3a4859, 0.35));
    pedestal.position.y = -0.07;
    this.scene.add(pedestal);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);
    this.currentRig = null;

    this.active = true;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  setLoadout(loadout) {
    this.turntable.clear();
    const rig = makeNinjaRig(loadout);
    rig.root.rotation.y = Math.PI;
    this.turntable.add(rig.root);
    this.currentRig = rig;
    this.rimLight.color.setHex(loadout.element.hex);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      this.renderer.setSize(rect.width, rect.height, false);
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    if (!this.active) return;
    this.resize();
    this.turntable.rotation.y += 0.011;
    if (this.currentRig?.orbitGroup) this.currentRig.orbitGroup.rotation.y += 0.035;
    this.renderer.render(this.scene, this.camera);
  }
}
