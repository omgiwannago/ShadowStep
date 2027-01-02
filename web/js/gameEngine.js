import * as THREE from '../vendor/three.module.min.js';
import { ENEMY_STATS, PERKS, getBiomeEnemyLabel } from './gameData.js';
import { soundEngine } from './soundEngine.js';
import { makeNinjaRig, makeEnemyRig, setAlertBadgeState } from './clayCharacters.js';
import { CameraController } from './cameraController.js';
import { generateFloor, CONE_SEGMENTS } from './levelGenerator.js';
import { MissionController } from './missionController.js';
import { EffectComposer, makeSoftSightConeMaterial } from './postFX.js';
import { VFXPool } from './vfxPool.js';
import { makeBeveledBoxGeo, makeEmissiveHaloSprite, makeCrystalShardGeo } from './sculptedMeshes.js';
import {
  glowingMaterial,
  iceCrystalMaterial,
  liftHeaderMaterial,
  cashBillStackMaterial,
  clayMaterial,
  fuseWarningSignMaterial
} from './textures.js';

const PLAYER_RADIUS = 0.54;

export class GameEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
      || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)
      || window.innerWidth <= 900;
    this.debugPerf = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1';
    this.perfStats = { maxFrameMs: 0, spikesOver28ms: 0, frames: 0 };
    this.watchdogRecoveries = 0;
    this.frameCounter = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // On mobile, grounded contact shadows under every character/prop avoid jagged BasicShadowMap stripes & save fragment GPU cost!
    // On desktop, bake PCFSoftShadowMap ONCE per floor load (0ms/frame runtime shadow pass!).
    this.renderer.shadowMap.enabled = !this.isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e192b);
    this.scene.fog = new THREE.Fog(0x0e192b, 26, 68);

    this.cameraCtrl = new CameraController(window.innerWidth / Math.max(1, window.innerHeight));
    this.cameraCtrl.onOffsetChange = (isOffset) => this.cb.onRecenterVisible?.(isOffset);
    this.composer = new EffectComposer(this.renderer, this.scene, this.cameraCtrl.camera);
    // Render directly to the hardware framebuffer on all devices (eliminates 6 full-screen FBO blur passes per frame on phones & laptops!)
    this.composer.enabled = false;
    this.missionCtrl = new MissionController(this);

    // Clean 3-light architectural rig (Ambient + Hemisphere + 1 Directional — ZERO PointLights for maximum GPU framerate!)
    this.ambientLight = new THREE.AmbientLight(0x5c7ca8, 1.12);
    this.scene.add(this.ambientLight);
    this.hemiLight = new THREE.HemisphereLight(0x88b4ed, 0x131d30, 1.05);
    this.scene.add(this.hemiLight);
    this.baseLight = { amb: 1.12, hemi: 1.05, sun: 2.05, ambHex: 0x5c7ca8, sunHex: 0xcfe4ff };
    this._tmpAmbBase = new THREE.Color(0x5c7ca8);
    this._tmpSunBase = new THREE.Color(0xcfe4ff);
    this._tmpAlertCol = new THREE.Color(0xff4258);

    this.sunLight = new THREE.DirectionalLight(0xcfe4ff, 2.05);
    this.sunLight.position.set(12, 24, 14);
    this.sunLight.castShadow = !this.isMobile;
    if (!this.isMobile) {
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 75;
      const sc = 24;
      this.sunLight.shadow.camera.left = -sc;
      this.sunLight.shadow.camera.right = sc;
      this.sunLight.shadow.camera.top = sc;
      this.sunLight.shadow.camera.bottom = -sc;
      this.sunLight.shadow.bias = -0.0004;
      this.sunLight.shadow.normalBias = 0.055;
    }
    this.scene.add(this.sunLight);

    this.fillLight = null;
    this.alarmLight = null;

    this.floorContainer = new THREE.Group();
    this.vfxContainer = new THREE.Group();
    this.poolContainer = new THREE.Group();
    this.scene.add(this.floorContainer, this.vfxContainer, this.poolContainer);

    // Zero-allocation pre-warmed VFX, Bullet, Ripple & Decal pool (eliminates combat & vent frame freezes!)
    this.vfxPool = new VFXPool(this.poolContainer);

    // Clean decoupled state machine & explicit inputLocked flag!
    this.state = 'IDLE'; // 'IDLE' | 'BRIEFING' | 'BOSS_REVEAL' | 'PLAYING' | 'DYING' | 'EXITING' | 'EXIT_SHOP' | 'EXIT_ASCEND' | 'PAUSED' | 'MINIGAME' | 'PERK' | 'DOWNED' | 'FINISHED'
    this.inputLocked = false;
    this.run = null;
    this.loadout = null;
    this.contract = null;
    this.floor = null;
    this.ninja = null;
    this.player = { x: 0, z: 0, yaw: 0, walkPhase: 0, crouch: false, lowGrav: false, swingAnim: 0 };
    this.input = { dx: 0, dy: 0, held: false, crouchKey: false, wasHeld: false };

    // Rebalanced Elemental Skill State (limited charges + tighter range + hold-to-aim ground range arc!)
    this.skillAim = { active: false, cancelled: false, dirX: 0, dirZ: -1, yaw: 0, liftedEnemy: null, visualGroup: null };
    this.skillCDRem = 0;
    this.skillCDTotal = 7.2;
    this.skillCharges = 3;
    this.skillMaxCharges = 3;
    this.skillRechargeRem = 0;

    // Cinematic transition states
    this.bossRevealAnim = null;
    this.bossRevealDone = false;
    this.dyingAnim = null;
    this.exitAnim = null;
    this.postVentBlockRem = 0;
    this.ventRequireRelease = false;
    this.nearbyInteractPrompt = '';
    this.playerMoveSeconds = 0;
    this.bodyAlertActive = false;
    this.alarmSpikeRem = 0;
    this.rippleStepCD = 0;
    this._alertTintActive = false;
    this._lastWorldLabelsEmpty = false;
    this._aimVisualCache = null;
    this._worldLabelTimer = 0;
    this._worldLabelsOut = [];

    this.vfx = [];
    this.projectiles = []; // 3D Fireballs, Frost Shards, Thrown Kunai!
    this.shards = [];
    this.cashOrbs = [];
    this.bossHazards = []; // Telegraphed spore lobs, rising toxic gas clouds & bombs!
    this.pendingFollowups = []; // Delayed followups (Dual Daggers / Magnetic slam)
    this.footprints = [];
    this.footprintTimer = 0;
    this.lastTime = 0;
    this.floorTime = 0;
    this._canvasRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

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
    if (nextState !== 'IDLE' && this.run && this.floor) {
      this.pushHUD(true);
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
    if (this.composer.enabled) this.composer.setSize(w, h);
    this._canvasRect = { left: 0, top: 0, width: w, height: h };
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
      // Boss Reveal triggers cleanly when crossing from the Anteroom into the North Boss Sanctum!
      this.restorePlayingCleanly();
    }
  }

  startBossReveal(boss) {
    this.bossRevealDone = true;
    this.setPlayState('BOSS_REVEAL');
    this.bossRevealAnim = {
      timer: 0,
      total: 2.2,
      boss,
      spotlightFired: false,
      startX: this.player.x,
      startZ: this.player.z
    };
  }

  skipBossReveal() {
    if (this.state === 'BOSS_REVEAL') {
      this.bossRevealAnim = null;
      this.cameraCtrl.recenter();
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

  getReplayCost(bankedCash = 0) {
    const fi = this.run?.floorIndex || 1;
    const cn = this.run?.contractNumber || 1;
    const replays = this.run?.replayCount || 0;
    const totalFunds = Math.max(0, (bankedCash || 0) + (this.run?.cash || 0));
    const base = 100 + (cn - 1) * 65 + (fi - 1) * 45 + replays * 60;
    const wealthScale = Math.min(2400, Math.floor(totalFunds * 0.025));
    return Math.max(100, Math.round((base + wealthScale) / 10) * 10);
  }

  applyBandage() {
    if (!this.run) return;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + 55);
    soundEngine.play('bandageHeal', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x4cf5a6, 1.3, 0.38);
    this.cb.onBanner?.('🩹 BANDAGE (+55 HP)');
    this.pushHUD(true);
  }

  applyProtectiveGear() {
    if (!this.run) return;
    this.run.armor = this.run.maxArmor;
    soundEngine.play('gearEquip', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0x38e8ff, 1.3, 0.38);
    this.cb.onBanner?.('🛡️ KEVLAR VEST (+50 ARMOR)');
    this.pushHUD(true);
  }

  applyFieldStim() {
    if (!this.run) return;
    this.run.hp = Math.min(this.run.maxHp, this.run.hp + 25);
    this.skillCharges = this.skillMaxCharges;
    this.skillRechargeRem = 0;
    soundEngine.play('gearEquip', 1.0);
    this.spawnBurst(this.player.x, 0.9, this.player.z, 0xffd647, 1.3, 0.38);
    this.cb.onBanner?.('⚡ FIELD STIM (+25 HP · FULL CHARGES)');
    this.pushHUD(true);
  }

  projectToScreen(wx, wy, wz) {
    if (!this._projVec) this._projVec = new THREE.Vector3();
    this._projVec.set(wx, wy, wz).project(this.cameraCtrl.camera);
    const rect = this._canvasRect || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    return {
      x: rect.left + (this._projVec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-this._projVec.y * 0.5 + 0.5) * rect.height
    };
  }

  spawnCombatPopup(wx, wy, wz, text, color = '#ffe066') {
    if (!this.cb.onPopup) return;
    const pt = this.projectToScreen(wx, wy, wz);
    this.cb.onPopup({ x: pt.x, y: pt.y, text, color });
  }

  // Click/Tap a 3D Fuse Box directly to open the interactive animated wire-cutting mini-game!
  tryTapFuseBox(clientX, clientY) {
    if (this.state !== 'PLAYING' || !this.floor || this.lockerState.mode !== 'none' || this.ventAnim.mode !== 'none') return false;
    const rect = this._canvasRect || this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    if (!this._raycaster) { this._raycaster = new THREE.Raycaster(); this._ndc = new THREE.Vector2(); }
    this._ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this._raycaster.setFromCamera(this._ndc, this.cameraCtrl.camera);

    let tappedFuse = null, tappedDist = Infinity;
    for (const f of this.floor.fuseBoxes) {
      if (f.cooldown > 0 || f.disabledByMainframe) continue;
      const dPlayer = Math.hypot(this.player.x - f.x, this.player.z - f.z);
      const targetObj = f.hitMesh || f.mesh;
      const hits = this._raycaster.intersectObject(targetObj, true);
      if (hits.length > 0 && dPlayer < tappedDist) {
        tappedDist = dPlayer;
        tappedFuse = f;
        continue;
      }
      // Generous 88px screen-space radius around fuse box & floating label for mobile thumbs!
      const scBox = this.projectToScreen(f.x, 1.0, f.z);
      const scLbl = this.projectToScreen(f.x, 1.85, f.z);
      const pxDist = Math.min(Math.hypot(scBox.x - clientX, scBox.y - clientY), Math.hypot(scLbl.x - clientX, scLbl.y - clientY));
      if (pxDist <= 88 && dPlayer < tappedDist) {
        tappedDist = dPlayer;
        tappedFuse = f;
      }
    }
    if (!tappedFuse) return false;
    if (tappedDist > 6.5) {
      soundEngine.play('uiTap', 0.55);
      this.cb.onBanner?.('✂️ MOVE CLOSER TO FUSE BOX TO CUT WIRES!', 1500);
      return true;
    }
    this.missionCtrl.openFuseBoxMiniGame(tappedFuse);
    return true;
  }

  interactNearbyFuseBox() {
    if (this.state !== 'PLAYING' || !this.nearbyFuseBox || this.nearbyFuseBox.cooldown > 0) return false;
    this.missionCtrl.openFuseBoxMiniGame(this.nearbyFuseBox);
    return true;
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
    this.vfxPool.resetAll();
    this.vfx = [];
    this.projectiles = [];
    this.shards = [];
    this.cashOrbs = [];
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
    this.visionWalls = this.floor.walls.filter(w => w.blocksVision || w.isSolidWall);
    if (this.floor.entryDoor?.wallCol) this.visionWalls.push(this.floor.entryDoor.wallCol);
    this.missionCtrl.configureForFloor(this.floor);

    this.ninja = makeNinjaRig(this.loadout);
    const cleanSpawn = this.floor.walkableGrid.nearestWalkable(this.floor.spawn.x, this.floor.spawn.z, PLAYER_RADIUS);
    this.player = { x: cleanSpawn.x, z: cleanSpawn.z, yaw: 0, walkPhase: 0, crouch: true, lowGrav: false, swingAnim: 0, attackAnim: null };
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.floorContainer.add(this.ninja.root);

    // Brighter, readable stylized stealth lighting matching the reference framing!
    const c = this.floor.contract;
    const mobBoost = this.isMobile ? 0.16 : 0;
    const baseAmb = (c.biome === 'academy' ? 1.56 : (c.biome === 'jungle' ? 1.48 : 1.44)) + mobBoost;
    const baseHemi = 1.24 + mobBoost;
    const baseSun = (c.biome === 'alien' ? 2.10 : 2.30) + mobBoost;
    this.baseLight = { amb: baseAmb, hemi: baseHemi, sun: baseSun, ambHex: c.ambientHex, sunHex: c.sunHex };
    this._tmpAmbBase.setHex(c.ambientHex);
    this._tmpSunBase.setHex(c.sunHex);

    this.scene.background.setHex(c.bgHex);
    this.scene.fog.color.setHex(c.bgHex);
    this.ambientLight.color.setHex(c.ambientHex);
    this.ambientLight.intensity = baseAmb;
    this.hemiLight.color.setHex(c.sunHex);
    this.hemiLight.groundColor.setHex(c.floorTints[1] || 0x4f6584);
    this.hemiLight.intensity = baseHemi;
    this.sunLight.color.setHex(c.sunHex);
    this.sunLight.intensity = baseSun;

    // On desktop, bake architectural shadows ONCE per floor load (0ms/frame during gameplay!)
    if (!this.isMobile && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      clearTimeout(this._shadowBakeTimer);
      this._shadowBakeTimer = setTimeout(() => { this.renderer.shadowMap.needsUpdate = true; }, 650);
    }

    this.cameraCtrl.configureForFloor(this.player, this.floor.width * 0.5, this.floor.depth * 0.5, !isReplay);

    this.floorTime = 0;
    this.hitStopRem = 0;
    this.weaponCD = 0;
    this.lungeState = { active: false, timer: 0, dur: 0.14, vx: 0, vz: 0 };
    this.skillCDTotal = this.loadout.element.cooldown * (this.hasPerk('quickCooldown') ? 0.72 : 1.0);
    this.skillCDRem = 0;
    this.skillMaxCharges = this.loadout.element.maxCharges || 3;
    this.skillCharges = this.skillMaxCharges;
    this.skillRechargeRem = 0;
    this.ventCD = 0;
    this.postVentBlockRem = 0;
    this.ventRequireRelease = false;
    this.lockerExitCD = 0;
    this.smokeCD = 0;
    this.smokePos = null;
    this.smokeRem = 0;
    this.blackoutRem = 0;
    this.redAlertRem = 0;
    this.lastAlertBroadcastTime = -99;
    this.bodyAlertRem = 0;
    this.bodyAlertMax = 12.0;
    this.bodyAlertLabel = 'BODY FOUND';
    this.bodyAlertActive = false;
    this.alarmSpikeRem = 0;
    this.rippleStepCD = 0;
    this._alertTintActive = false;
    this.alarmPulseTimer = 0;
    this.laserHitCD = 0;
    this.damageFlashRem = 0;
    this.footstepTimer = 0;
    this.exitUnlocked = false;
    this.transitioning = false;
    this.exitAnim = null;
    this.dyingAnim = null;
    this.bossRevealAnim = null;
    this.bossRevealDone = isReplay;
    this.reinforcementsSpawned = false;
    this.playerMoveSeconds = 0;
    this.input.wasHeld = false;
    this.nearbyInteractPrompt = '';
    this.nearbyFuseBox = null;
    this.cb.onLiftFade?.(0);

    this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 };
    this.ventAnim = { mode: 'none', fromVent: null, toVent: null, timer: 0, startX: 0, startZ: 0 };

    this.floorState = {
      kos: 0,
      hacks: 0,
      bossDefeated: false,
      alerts: 0,
      bodyFoundAlerts: 0,
      lasersDisabled: false,
      suspicion: 0,
      isHiding: true,
      inHideLocker: false,
      inBush: false,
      inSafeZone: true,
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

    this.floor.enemies.forEach((e, idx) => { e._slotIdx = idx; this.updateClippedVisionVisual(e, e.visionRange, true); });
    this.vfxPool.prewarm(this.renderer, this.scene, this.cameraCtrl.camera, this.player.x, this.player.z, this.floor.enemies);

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

  isInSafeZone(x, z) {
    const sz = this.floor?.safeZone;
    if (!sz) return false;
    return x >= sz.minX && x <= sz.maxX && z >= sz.minZ && z <= sz.maxZ;
  }

  get isStealthed() {
    if (this.isInSafeZone(this.player.x, this.player.z)) return true;
    if (this.floorState.inBush && this.player.crouch) return true;
    if (this.smokePos && this.smokeRem > 0.01 && Math.hypot(this.player.x - this.smokePos.x, this.player.z - this.smokePos.z) <= 1.95) return true;
    return false;
  }

  // =========================================================================
  // DISTINCT 4-WEAPON COMBAT (Zero Generic Auto-Pull-and-KO Homogenization!)
  // =========================================================================

  getEffectiveWeaponRange() {
    const w = this.loadout.weapon;
    const tierBonus = ((this.loadout.skin?.tier || 1) - 1) * 0.05;
    const reachMul = this.hasPerk('extendedReach') ? 1.18 : 1.0;
    return (w.attackRange + tierBonus) * reachMul;
  }

  triggerWeaponAttack(manualDir = null) {
    if (this.state !== 'PLAYING' || !this.floor || this.weaponCD > 0.01 || this.lockerState.mode !== 'none') return false;
    if (this.missionCtrl.isGhostHeist) {
      soundEngine.play('shieldBlock', 0.45);
      this.cb.onBanner?.('👻 GHOST HEIST · NO KILLS ALLOWED', 1400);
      return false;
    }

    const w = this.loadout.weapon;
    const range = this.getEffectiveWeaponRange();
    this.weaponCD = w.cooldown;
    const swingDur = w.id === 'staff' ? 0.34 : (w.id === 'dualDaggers' ? 0.22 : (w.id === 'kunai' ? 0.20 : 0.28));
    this.player.swingAnim = swingDur;
    this.player.attackAnim = { type: w.id, t: 0, dur: swingDur, hand: 1 };

    // Aim toward nearest valid enemy in weapon arc if no manual direction provided
    let dirX = -Math.sin(this.player.yaw);
    let dirZ = -Math.cos(this.player.yaw);
    if (manualDir) {
      dirX = manualDir.x; dirZ = manualDir.z;
      this.player.yaw = Math.atan2(-dirX, -dirZ);
      this.ninja.root.rotation.y = this.player.yaw;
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

    // 1. KUNAI / KUSARIGAMA: Mid-range thrown chain-kunai with knockback (NO auto-pulling player!)
    if (w.rangedSnap) {
      soundEngine.play('strike', 0.9);
      this.spawnProjectile({
        kind: 'kunai',
        x: this.player.x + dirX * 0.50,
        y: 0.92,
        z: this.player.z + dirZ * 0.50,
        vx: dirX * 16.5,
        vz: dirZ * 16.5,
        maxDist: range,
        traveled: 0,
        knockback: w.knockback,
        color: this.loadout.element.glowHex
      });
      return true;
    }

    // 2. BO-STAFF: Wide 180° sweeping vault that SHATTERS shields & launches enemies back!
    if (w.breaksShield) {
      soundEngine.play('magSlam', 0.85);
      this.cameraCtrl.triggerShake(0.22);
      this.lungeState = { active: true, timer: 0, dur: 0.12, vx: dirX * (w.lungeDist / 0.12), vz: dirZ * (w.lungeDist / 0.12) };
      this.spawnSlashArc(this.player.x + dirX * 0.5, this.player.z + dirZ * 0.5, this.player.yaw, 0xffd647, 1.85);
      this.spawnRipple(this.player.x, this.player.z, range * 0.92, 0xffd647, 0.55);
      this.applyMeleeArc(dirX, dirZ, range, w.cleaveHalfAngle, { breaksShield: true, knockback: w.knockback, launchPower: w.launchPower, launchUp: w.launchUp, stun: w.knockdownStun, style: 'staff' });
      return true;
    }

    // 3. DUAL DAGGERS: Ultra-close rapid double-tap twin strikes!
    if (w.hits === 2) {
      soundEngine.play('strike', 0.95);
      this.lungeState = { active: true, timer: 0, dur: 0.09, vx: dirX * (w.lungeDist / 0.09), vz: dirZ * (w.lungeDist / 0.09) };
      this.spawnSlashArc(this.player.x + dirX * 0.52, this.player.z + dirZ * 0.52, this.player.yaw - 0.30, this.loadout.element.glowHex, 1.15);
      this.applyMeleeArc(dirX, dirZ, range, w.cleaveHalfAngle, { knockback: w.knockback, launchPower: w.launchPower, launchUp: w.launchUp, style: 'daggers' });
      this.pendingFollowups.push({
        delay: 0.11,
        fn: () => {
          this.player.attackAnim = { type: 'dualDaggers', t: 0, dur: 0.20, hand: -1 };
          soundEngine.play('strike', 0.82);
          this.spawnSlashArc(this.player.x + dirX * 0.58, this.player.z + dirZ * 0.58, this.player.yaw + 0.32, this.loadout.element.hex, 1.22);
          this.applyMeleeArc(dirX, dirZ, range + 0.12, w.cleaveHalfAngle, { knockback: w.knockback, launchPower: w.launchPower, launchUp: w.launchUp, style: 'daggers' });
        }
      });
      return true;
    }

    // 4. KATANA: Crisp close-quarters sweeping cleave + subtle step-in!
    soundEngine.play('strike', 1.0);
    this.cameraCtrl.triggerShake(0.16);
    this.lungeState = { active: true, timer: 0, dur: 0.11, vx: dirX * (w.lungeDist / 0.11), vz: dirZ * (w.lungeDist / 0.11) };
    this.spawnSlashArc(this.player.x + dirX * 0.60, this.player.z + dirZ * 0.60, this.player.yaw, this.loadout.element.glowHex, 1.45);
    this.applyMeleeArc(dirX, dirZ, range, w.cleaveHalfAngle, { knockback: w.knockback, launchPower: w.launchPower, launchUp: w.launchUp, style: 'katana' });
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
    let landedHit = false;
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.player.x, dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > range + 0.16 || d < 0.01) continue;
      const dot = (dx / d) * dirX + (dz / d) * dirZ;
      if (dot < cosLimit && d > 0.78) continue;
      if (!this.hasLOS(this.player.x, this.player.z, e.x, e.z)) continue;

      // Shield Check: Bo-Staff breaks frontal shields! Others must flank or stun first!
      if (this.isBlockedByFrontShield(e)) {
        if (opts.breaksShield) {
          e.hasFrontShield = false;
          if (e.rig.shieldMesh && !e.rig.isArchonDome) e.rig.shieldMesh.visible = false;
          e.stunRemaining = Math.max(e.stunRemaining, opts.stun || 2.8);
          setAlertBadgeState(e.rig.alertBadge, 'stunned');
          this.spawnBurst(e.x, 1.0, e.z, 0xffd647, 1.5, 0.36);
          this.spawnCombatPopup(e.x, 1.75, e.z, 'SHIELD BREAK!', '#ffd647');
          this.cb.onBanner?.('🪄 SHIELD SHATTERED & GUARD KNOCKED DOWN!', 1500);
        } else {
          soundEngine.play('shieldBlock', 0.9);
          this.spawnBurst(e.x, 0.95, e.z, 0x38e8ff, 0.9, 0.25);
          this.spawnCombatPopup(e.x, 1.65, e.z, 'BLOCKED', '#38e8ff');
          this.cb.onBanner?.('🛡️ FRONT SHIELD BLOCKED! FLANK OR USE STAFF!', 1300);
          continue;
        }
      }

      landedHit = true;
      const impX = dx / d, impZ = dz / d;
      if (opts.knockback > 0 && e.alive && e.health > 1) {
        const pushed = this.floor.walkableGrid.slideCircle(e.x, e.z, impX * opts.knockback, impZ * opts.knockback, e.radius, false);
        e.x = pushed.x; e.z = pushed.z;
        e.rig.root.position.set(e.x, e.y || 0, e.z);
      }

      // Shatter frozen enemies cleanly!
      if (e.frozenRem > 0.05) {
        this.shatterFrozenEnemy(e);
      } else {
        this.damageEnemy(e, opts.style || 'melee', { impX, impZ, launchPower: opts.launchPower, launchUp: opts.launchUp });
      }
    }
    if (landedHit) {
      // Crisp 42ms hit-stop impact punch!
      this.hitStopRem = 0.042;
    }
  }

  // Tight, Tier-Honest Auto-Strike: player must actually close into weapon range (no long-range vacuum snap!)
  checkContextualMeleeEngage() {
    if (this.missionCtrl.isGhostHeist || this.weaponCD > 0.01 || this.lockerState.mode !== 'none' || this.ventAnim.mode !== 'none' || this.skillAim.active) return;
    if (this.isInSafeZone(this.player.x, this.player.z)) return;
    const w = this.loadout.weapon;
    const range = this.getEffectiveWeaponRange();
    const engageRange = w.rangedSnap ? Math.min(3.2, range * 0.90) : range * 0.94;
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
      const frontBlocked = (e.hasFrontShield || e.archonShieldActive) && inFront && e.stunRemaining <= 0.05 && e.frozenRem <= 0.05 && !w.breaksShield;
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
  // REBALANCED ELEMENTAL SKILLS (3 Charges · Tight Tactical Range · Hold-to-Aim Ground Arc)
  // No cross-map auto-sniping: sneak into 4.6–5.0u range, tap for quick tactical cast or HOLD for 0.3× slow-mo ground arc!
  // =========================================================================

  getEffectiveSkillRange() {
    const elem = this.loadout.element;
    return Math.min(5.6, elem.range * (this.hasPerk('extendedReach') ? 1.12 : 1.0));
  }

  canUseElementSkill() {
    if (this.state !== 'PLAYING' || !this.floor || this.lockerState.mode !== 'none' || this.ventAnim.mode !== 'none') return false;
    if (this.missionCtrl.isGhostHeist) {
      soundEngine.play('shieldBlock', 0.5);
      this.cb.onBanner?.('👻 GHOST HEIST · SKILLS DISABLED', 1500);
      return false;
    }
    if (this.skillCharges <= 0) {
      soundEngine.play('chargeEmpty', 0.7);
      this.cb.onBanner?.(`⏳ RECHARGING (${this.skillRechargeRem.toFixed(1)}s) · MELEE KOs RECHARGE FASTER!`, 1400);
      return false;
    }
    if (this.skillCDRem > 0.05) return false;
    return true;
  }

  consumeSkillCharge() {
    const elem = this.loadout.element;
    this.skillCDTotal = elem.cooldown * (this.hasPerk('quickCooldown') ? 0.74 : 1.0);
    this.skillCharges = Math.max(0, this.skillCharges - 1);
    this.skillCDRem = 1.35; // brief cast-recovery cooldown between consecutive charges
    if (this.skillRechargeRem <= 0.05 && this.skillCharges < this.skillMaxCharges) {
      this.skillRechargeRem = this.skillCDTotal;
    }
  }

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

  // Disabled cross-map zero-button auto-sniping so stealth positioning stays core!
  checkAutoElementSkill() {}

  triggerAutoElementSkill() {
    if (!this.canUseElementSkill()) return false;
    const range = this.getEffectiveSkillRange();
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

    // Magnetic quick-tap: levitates target briefly with orbiting debris, then slams it down!
    if (this.loadout.element.id === 'magnetic') {
      this.consumeSkillCharge();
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
    const debris = this.vfxPool.liftDebris;
    debris.position.set(0, 0.85, 0);
    debris.visible = true;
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
      this.spawnBurst(safe.x, 0.65, safe.z, 0xb86bff, 2.4, 0.44);
      this.spawnRipple(safe.x, safe.z, 4.0, 0xd49eff, 0.90);
      this.spawnScorchDecal(safe.x, safe.z, 1.75, 0x581c87);

      tgt.hasFrontShield = false;
      this.damageEnemy(tgt, 'magnetic');
      for (const other of this.floor.enemies) {
        if (other !== tgt && other.alive && Math.hypot(other.x - safe.x, other.z - safe.z) <= 3.6) {
          other.stunRemaining = Math.max(other.stunRemaining, 3.8);
          setAlertBadgeState(other.rig.alertBadge, 'stunned');
          this.spawnBurst(other.x, 0.95, other.z, 0xc04dff, 1.0, 0.30);
        }
      }
      this.cb.onBanner?.('🧲 GRAVITY SLAM! CRATER SHOCKWAVE!', 1600);
    } else {
      soundEngine.play('magSlam', 0.65);
      this.spawnRipple(this.player.x + dirX * 2.6, this.player.z + dirZ * 2.6, 3.0, 0xb86bff, 0.72);
    }
  }

  // Hold-to-Aim: 0.3× slow-mo + glowing ground-range indicator + Magnetic hold-to-suspend!
  beginSkillAim() {
    if (!this.canUseElementSkill()) return false;
    const range = this.getEffectiveSkillRange();
    const nearest = this.findNearestElementTarget(range);
    let dirX = -Math.sin(this.player.yaw);
    let dirZ = -Math.cos(this.player.yaw);
    if (nearest) {
      const dx = nearest.x - this.player.x, dz = nearest.z - this.player.z, d = Math.hypot(dx, dz) || 1;
      dirX = dx / d; dirZ = dz / d;
    }
    this.skillAim.active = true;
    this.skillAim.cancelled = false;
    this.skillAim.dirX = dirX;
    this.skillAim.dirZ = dirZ;
    this.skillAim.yaw = Math.atan2(-dirX, -dirZ);
    this.buildSkillAimVisual();
    this.updateMagneticLiftPreview();
    return true;
  }

  updateSkillAimVector(screenDx, screenDy, pixelDist) {
    if (!this.skillAim.active) return;
    if (pixelDist < 16) {
      this.skillAim.cancelled = true;
      if (this.skillAim.visualGroup) this.skillAim.visualGroup.visible = false;
      this.releaseLiftedEnemy();
      return;
    }
    this.skillAim.cancelled = false;
    const wDir = this.cameraCtrl.worldMoveDir(screenDx, screenDy);
    if (wDir.mag > 0.05) {
      this.skillAim.dirX = wDir.x / wDir.mag;
      this.skillAim.dirZ = wDir.z / wDir.mag;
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
    this.releaseLiftedEnemy();
    if (this.skillAim.visualGroup) this.skillAim.visualGroup.visible = false;
    this.skillAim.active = false;
    this.skillAim.cancelled = false;
  }

  releaseSkillAim() {
    if (!this.skillAim.active) return;
    const { cancelled, dirX, dirZ, yaw, liftedEnemy } = this.skillAim;
    if (this.skillAim.visualGroup) this.skillAim.visualGroup.visible = false;
    this.skillAim.active = false;
    this.skillAim.cancelled = false;
    this.skillAim.liftedEnemy = null;
    if (cancelled) {
      if (liftedEnemy) this.clearEnemyLiftVisual(liftedEnemy);
      this.cb.onBanner?.('✕ SKILL CANCELLED', 900);
      return;
    }
    this.executeAimedElementSkill(dirX, dirZ, yaw, liftedEnemy);
  }

  buildSkillAimVisual() {
    const elem = this.loadout.element;
    const range = this.getEffectiveSkillRange();
    if (!this._aimVisualCache) {
      const g = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({ color: elem.glowHex, transparent: true, opacity: 0.48, depthWrite: false, side: THREE.DoubleSide });
      const lineMat = new THREE.MeshBasicMaterial({ color: elem.glowHex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
      const tipMat = new THREE.MeshBasicMaterial({ color: elem.glowHex, transparent: true, opacity: 0.90, depthWrite: false, side: THREE.DoubleSide });
      const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 32), ringMat);
      outerRing.rotation.x = -Math.PI / 2;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.0), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.02, -0.5);
      const tip = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 18), tipMat);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0, 0.03, -0.90);
      g.add(outerRing, line, tip);
      this.poolContainer.add(g);
      this._aimVisualCache = { g, outerRing, line, tip, ringMat, lineMat, tipMat };
    }
    const c = this._aimVisualCache;
    c.ringMat.color.setHex(elem.glowHex);
    c.lineMat.color.setHex(elem.glowHex);
    c.tipMat.color.setHex(elem.glowHex);
    c.outerRing.scale.set(range, range, 1);
    c.line.scale.set(1, range, 1);
    c.line.position.set(0, 0.02, -range * 0.5);
    c.tip.position.set(0, 0.03, -range * 0.90);
    c.g.position.set(this.player.x, 0.09, this.player.z);
    c.g.rotation.y = this.skillAim.yaw;
    c.g.visible = true;
    this.skillAim.visualGroup = c.g;
  }

  clearEnemyLiftVisual(e) {
    if (!e) return;
    e.lifted = false;
    e.rig.root.position.y = e.y || 0;
    if (e.liftDebris) {
      e.liftDebris.visible = false;
      this.vfxPool.parent.add(e.liftDebris);
      e.liftDebris = null;
    }
  }

  // Magnetic Element: Hold-to-Suspend levitates enemy upward WITH orbiting dark stone debris!
  updateMagneticLiftPreview() {
    if (this.loadout.element.id !== 'magnetic' || !this.floor) return;
    const range = this.getEffectiveSkillRange();
    const target = this.findEnemyInAimCone(this.skillAim.dirX, this.skillAim.dirZ, range, 0.54);
    if (this.skillAim.liftedEnemy && this.skillAim.liftedEnemy !== target) {
      this.clearEnemyLiftVisual(this.skillAim.liftedEnemy);
    }
    this.skillAim.liftedEnemy = target;
    if (target && !target.lifted) {
      this.applyEnemyLiftVisual(target);
    }
  }

  releaseLiftedEnemy() {
    if (this.skillAim.liftedEnemy) {
      this.clearEnemyLiftVisual(this.skillAim.liftedEnemy);
      this.skillAim.liftedEnemy = null;
    }
  }

  findEnemyInAimCone(dirX, dirZ, range, halfAngle) {
    let best = null, bestD = range + 0.4;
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
    const range = this.getEffectiveSkillRange();
    this.consumeSkillCharge();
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
    const slot = this.vfxPool.acquireProjectile(p.kind);
    const g = slot.mesh;
    g.position.set(p.x, p.y, p.z);
    g.rotation.set(0, 0, 0);
    if (p.kind === 'frostShard' || p.kind === 'kunai') {
      g.rotation.y = Math.atan2(-p.vx, -p.vz);
    }
    this.projectiles.push({ ...p, poolSlot: slot, mesh: g, age: 0 });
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
        if (Math.random() < 0.35) this.spawnBurst(p.x, p.y, p.z, 0xff7b26, 0.38, 0.22);
      }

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

      let hitEnemy = null;
      for (const e of this.floor.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(p.x - e.x, p.z - e.z) <= e.radius + 0.45) { hitEnemy = e; break; }
      }
      const hitWall = this.floor.walkableGrid.overlapsAnyWall(p.x, p.z, 0.22);
      if (hitEnemy || hitWall || p.traveled >= p.maxDist) {
        p.done = true;
        this.vfxPool.releaseProjectile(p.poolSlot);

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
    this.spawnBurst(x, 0.9, z, 0xff5a26, 2.4, 0.45);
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
    this.vfxPool.spawnDecal(x, z, radius, colorHex, 9.0);
  }

  spawnForkedLightning(ax, ay, az, bx, by, bz, colorHex = 0xffe033) {
    this.vfxPool.spawnForkedLightning(ax, ay, az, bx, by, bz, colorHex);
  }

  freezeEnemyInIceBlock(e, dur = 6.5) {
    e.frozenRem = dur;
    e.stunRemaining = Math.max(e.stunRemaining, dur);
    setAlertBadgeState(e.rig.alertBadge, 'stunned');
    if (e.iceBlockSlot) this.vfxPool.releaseIceBlock(e.iceBlockSlot);
    e.iceBlockSlot = this.vfxPool.acquireIceBlock(e.rig.root);
    this.spawnBurst(e.x, 1.0, e.z, 0x7dd3fc, 1.35, 0.35);
  }

  shatterFrozenEnemy(e) {
    soundEngine.play('iceShatter', 1.0);
    this.cameraCtrl.triggerShake(0.32);
    if (e.iceBlockSlot) { this.vfxPool.releaseIceBlock(e.iceBlockSlot); e.iceBlockSlot = null; }
    e.frozenRem = 0;
    this.vfxPool.spawnIceShatter(e.x, e.z, 8);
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
  // MAIN SIMULATION LOOP (Clean Pause Freeze + Boss Reveal + Lift Boarding + Frame-Spike Perf Monitor)
  // =========================================================================

  loop(now) {
    requestAnimationFrame(this.loop);
    const frameStart = performance.now();
    if (!this.lastTime) this.lastTime = now;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.floor || this.state === 'IDLE') return;
    if (this.floor) {
      if (this.state === 'BRIEFING') {
        this.cameraCtrl.update(rawDt, this.player, false);
        this.animatePlayerIdleAndFeatures(rawDt, false, 0);
      } else if (this.state === 'BOSS_REVEAL') {
        this.floorTime += rawDt;
        this.stepBossReveal(rawDt);
      } else if (this.state === 'DYING') {
        this.floorTime += rawDt;
        this.stepDying(rawDt);
      } else if (this.state === 'EXITING') {
        this.floorTime += rawDt;
        this.stepExitBoarding(rawDt);
      } else if (this.state === 'EXIT_ASCEND') {
        this.floorTime += rawDt;
        this.stepExitAscend(rawDt);
      } else if (this.state === 'PLAYING') {
        const camOpts = {
          freezeLookAhead: this.lockerState.mode !== 'none' || this.ventAnim.mode !== 'none',
          ventSmooth: this.ventAnim.mode !== 'none'
        };
        if (this.hitStopRem > 0) {
          this.hitStopRem = Math.max(0, this.hitStopRem - rawDt);
          this.cameraCtrl.update(rawDt, this.player, false, camOpts);
        } else {
          const dt = this.skillAim.active ? rawDt * 0.30 : rawDt;
          this.floorTime += dt;
          this.stepGameplay(dt);
          this.cameraCtrl.update(rawDt, this.player, this.input.held, camOpts);
        }
      }
      // When PAUSED / MINIGAME / EXIT_SHOP / PERK / DOWNED: AI, timers & animations are completely frozen!
    }
    this.composer.render();

    // Update GPU-composited DOM world-space labels EVERY rendered frame (60fps lock = zero shaking/jitter!)
    if (this.cb.onWorldLabels) {
      if (this.state === 'PLAYING') {
        this._lastWorldLabelsEmpty = false;
        this.cb.onWorldLabels(this.computeProjectedWorldLabels());
      } else if (!this._lastWorldLabelsEmpty) {
        this._lastWorldLabelsEmpty = true;
        this.cb.onWorldLabels([]);
      }
    }

    const frameMs = performance.now() - frameStart;
    this.perfStats.frames += 1;
    if (frameMs > this.perfStats.maxFrameMs) this.perfStats.maxFrameMs = frameMs;
    if (frameMs > 28) {
      this.perfStats.spikesOver28ms += 1;
      if (this.debugPerf) console.warn(`[ShadowStep Perf] Frame spike: ${frameMs.toFixed(1)}ms (state=${this.state})`);
    }
  }

  // 0.65s Hit-Stop + Knockdown Slump Fade Sequence before showing AGENT DOWNED modal!
  stepDying(dt) {
    const anim = this.dyingAnim;
    if (!anim) {
      this.setPlayState('DOWNED');
      return;
    }
    anim.timer += dt;
    this.vfxPool.update(dt, this.floor, this.player, 'none', () => {});
    this.cameraCtrl.update(dt, this.player, false);

    if (anim.timer > 0.14 && this.ninja?.bodyPivot) {
      const p = Math.min(1, (anim.timer - 0.14) / 0.48);
      const ease = 1 - Math.pow(1 - p, 3);
      this.ninja.bodyPivot.rotation.x = (Math.PI / 2.2) * ease;
      this.ninja.bodyPivot.rotation.z = 0.28 * ease;
      this.ninja.bodyPivot.position.y = Math.max(0.16, 0.52 * (1 - ease * 0.68));
    }
    this.damageFlashRem = Math.max(0.28, 0.85 * Math.min(1, anim.timer / 0.55));
    this.hudTimer = (this.hudTimer || 0) + dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.pushHUD(false);
    }

    if (anim.timer >= anim.dur) {
      const source = anim.source;
      this.dyingAnim = null;
      this.setPlayState('DOWNED');
      this.cb.onPlayerDowned?.({
        source,
        floorIndex: this.run.floorIndex,
        contractNumber: this.run.contractNumber,
        runCash: this.run.cash
      });
      this.pushHUD(true);
    }
  }

  stepBossReveal(dt) {
    const anim = this.bossRevealAnim;
    if (!anim || !anim.boss) { this.restorePlayingCleanly(); return; }
    anim.timer += dt;
    const t = anim.timer;
    const boss = anim.boss;

    // Slide Safe Foyer doors open dramatically while panning across the arena to the boss!
    this.updateEntryDoor(dt, true);
    this.animatePlayerIdleAndFeatures(dt, false, 0);
    if (boss.rig.isArchonDome && boss.rig.shieldMesh) boss.rig.shieldMesh.rotation.y += dt * 2.2;
    this.vfxPool.update(dt, this.floor, this.player, 'none', () => {});

    let fx = anim.startX, fz = anim.startZ, dist = this.cameraCtrl.defaultDistance;
    if (t < 0.95) {
      const u = t / 0.95;
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      fx = anim.startX + (boss.x - anim.startX) * ease;
      fz = anim.startZ + (boss.z - anim.startZ) * ease;
      dist = this.cameraCtrl.defaultDistance + (13.4 - this.cameraCtrl.defaultDistance) * ease;
    } else if (t < 1.95) {
      fx = boss.x;
      fz = boss.z;
      dist = 13.4;
      if (!anim.spotlightFired) {
        anim.spotlightFired = true;
        soundEngine.play('bossReveal', 0.95);
        this.cameraCtrl.triggerShake(0.22);
        this.spawnBurst(boss.x, 1.35, boss.z, this.floor.contract.accentHex || 0xff4d6d, 2.2, 0.55);
        this.spawnRipple(boss.x, boss.z, 5.2, this.floor.contract.accentHex || 0xff4d6d, 0.92);
        setAlertBadgeState(boss.rig.alertBadge, 'alert');
        this.cb.onBanner?.(`👑 ${this.floorState.bossName.toUpperCase()} IN NORTH SANCTUM!`, 2100);
      }
      boss.yaw = this.lerpAngle(boss.yaw, 0, Math.min(1, dt * 6));
      boss.rig.root.rotation.y = boss.yaw;
    } else {
      const u = Math.min(1, (t - 1.95) / 0.95);
      const ease = 1 - Math.pow(1 - u, 3);
      fx = boss.x + (anim.startX - boss.x) * ease;
      fz = boss.z + (anim.startZ - boss.z) * ease;
      dist = 13.4 + (this.cameraCtrl.defaultDistance - 13.4) * ease;
    }

    this.cameraCtrl.currentFocus.set(fx, 0, fz);
    this.cameraCtrl.currentDistance = dist;
    this.cameraCtrl.targetDistance = this.cameraCtrl.defaultDistance;
    this.cameraCtrl.applyTransform();

    if (t >= anim.total) {
      this.bossRevealAnim = null;
      this.cameraCtrl.currentFocus.set(this.player.x, 0, this.player.z);
      this.cameraCtrl.applyTransform();
      this.restorePlayingCleanly();
    }
  }

  clampToCabinBounds(x, z, bounds) {
    if (!bounds) return { x, z };
    return {
      x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
      z: Math.max(bounds.minZ, Math.min(bounds.maxZ, z))
    };
  }

  stepExitBoarding(dt) {
    const anim = this.exitAnim;
    const lift = this.floor?.exitLift;
    if (!anim || !lift) { this.completeFloorTransition(); return; }

    anim.timer += dt;
    const t = anim.timer;
    const bounds = lift.cabinBounds;
    this.vfxPool.update(dt, this.floor, this.player, 'none', () => {});

    if (t < 0.78) {
      // Stage 1: Doors wide open — ninja AND rescued hostages physically walk inside the enclosed lift cabin!
      const u = Math.min(1, t / 0.78);
      const ease = 1 - Math.pow(1 - u, 2);
      lift.leftDoor.position.x += (-1.28 - lift.leftDoor.position.x) * Math.min(1, dt * 10);
      lift.rightDoor.position.x += (1.28 - lift.rightDoor.position.x) * Math.min(1, dt * 10);
      const pPos = this.clampToCabinBounds(
        anim.startX + (anim.cabinX - anim.startX) * ease,
        anim.startZ + (anim.cabinZ - anim.startZ) * ease,
        u > 0.45 ? bounds : null
      );
      this.player.x = pPos.x;
      this.player.z = pPos.z;
      this.player.yaw = this.lerpAngle(this.player.yaw, Math.atan2(-(anim.cabinX - anim.startX), -(anim.cabinZ - anim.startZ)), Math.min(1, dt * 12));
      this.player.crouch = false;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      this.ninja.root.rotation.y = this.player.yaw;
      this.animatePlayerIdleAndFeatures(dt, true, 0.8);

      // Rescued hostages physically board the lift cabin alongside the player (clamped to hard cabinBounds!)
      for (const bh of (anim.boardedHostages || [])) {
        const hu = Math.min(1, t / 0.74);
        const hEase = 1 - Math.pow(1 - hu, 2);
        const clamped = this.clampToCabinBounds(
          bh.startX + (bh.destX - bh.startX) * hEase,
          bh.startZ + (bh.destZ - bh.startZ) * hEase,
          hu > 0.55 ? bounds : null
        );
        bh.h.x = clamped.x;
        bh.h.z = clamped.z;
        bh.h.walkPhase += dt * 12;
        const sw = Math.sin(bh.h.walkPhase) * 0.45;
        bh.h.rig.leftLeg.rotation.x = sw;
        bh.h.rig.rightLeg.rotation.x = -sw;
        bh.h.rig.bodyPivot.position.y = Math.abs(Math.sin(bh.h.walkPhase)) * 0.05;
        bh.h.rig.torsoPivot.rotation.x = 0.10;
        bh.h.rig.root.position.set(bh.h.x, 0, bh.h.z);
        bh.h.rig.root.rotation.y = Math.atan2(-(bh.destX - bh.startX), -(bh.destZ - bh.startZ));
      }
    } else if (t < 1.28) {
      // Stage 2: Ninja & boarded hostages turn to face the closing lift doors while doors slide shut!
      if (!anim.doorSoundPlayed) {
        anim.doorSoundPlayed = true;
        soundEngine.play('elevatorDoor', 0.85);
      }
      const pClamped = this.clampToCabinBounds(anim.cabinX, anim.cabinZ, bounds);
      this.player.x = pClamped.x; this.player.z = pClamped.z;
      this.player.yaw = this.lerpAngle(this.player.yaw, Math.PI, Math.min(1, dt * 12));
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      this.ninja.root.rotation.y = this.player.yaw;
      this.animatePlayerIdleAndFeatures(dt, false, 0);
      for (const bh of (anim.boardedHostages || [])) {
        const hClamped = this.clampToCabinBounds(bh.destX, bh.destZ, bounds);
        bh.h.x = hClamped.x; bh.h.z = hClamped.z;
        bh.h.rig.leftLeg.rotation.x *= 0.8; bh.h.rig.rightLeg.rotation.x *= 0.8;
        bh.h.rig.bodyPivot.position.y = 0;
        bh.h.rig.torsoPivot.rotation.x = 0;
        bh.h.rig.root.position.set(bh.h.x, 0, bh.h.z);
        bh.h.rig.root.rotation.y = Math.PI;
        bh.h.state = 'extracted';
        if (bh.h.label) bh.h.label.visible = false;
      }
      lift.leftDoor.position.x += (-0.59 - lift.leftDoor.position.x) * Math.min(1, dt * 9);
      lift.rightDoor.position.x += (0.59 - lift.rightDoor.position.x) * Math.min(1, dt * 9);
    } else {
      // Stage 3: Doors closed — open Sunglasses Handler Suitcase Shop between floors (Floors 1-4), or ascend directly on final floor!
      lift.leftDoor.position.x = -0.59;
      lift.rightDoor.position.x = 0.59;
      if (this.run.floorIndex < this.run.totalFloors && !anim.shopShown && this.cb.onHandlerShopOpen) {
        anim.shopShown = true;
        this.setPlayState('EXIT_SHOP');
        this.cb.onHandlerShopOpen({
          floorCleared: this.run.floorIndex,
          hp: this.run.hp,
          maxHp: this.run.maxHp,
          armor: this.run.armor,
          maxArmor: this.run.maxArmor,
          hostagesBoarded: (anim.boardedHostages || []).length
        });
        return;
      }
      this.startLiftAscent();
    }

    this.cameraCtrl.frameLiftCutscene(dt, this.floor.exit.x, this.floor.exit.z, 0, false);
  }

  finishHandlerShopAndAscend() {
    if (this.state !== 'EXIT_SHOP') return;
    this.startLiftAscent();
  }

  startLiftAscent() {
    if (!this.exitAnim) { this.completeFloorTransition(); return; }
    this.exitAnim.ascendTimer = 0;
    this.exitAnim.ascendDur = 1.15;
    // Reset camera straight-on in front of the enclosed lift cabin before ascending!
    this.cameraCtrl.frameLiftCutscene(0.016, this.floor.exit.x, this.floor.exit.z, 0, true);
    soundEngine.play('elevatorAscend', 0.95);
    this.spawnBurst(this.floor.exit.x, 1.4, this.floor.exit.z, 0x4cf5a6, 1.6, 0.45);
    this.setPlayState('EXIT_ASCEND');
  }

  stepExitAscend(dt) {
    const anim = this.exitAnim;
    const lift = this.floor?.exitLift;
    if (!anim || !lift) { this.completeFloorTransition(); return; }
    anim.ascendTimer = (anim.ascendTimer || 0) + dt;
    const u = Math.min(1, anim.ascendTimer / (anim.ascendDur || 1.15));
    const ease = u * u * (3 - 2 * u);
    // Modest rise inside the enclosed shaft + smooth camera pull-in + fade-to-dark (no raw dark box sliding past top HUD!)
    const liftY = ease * 2.35;
    const pullInDist = 13.4 - 2.1 * ease;

    if (lift.cabinGroup) lift.cabinGroup.position.y = liftY;
    this.ninja.root.position.set(this.player.x, liftY, this.player.z);
    for (const bh of (anim.boardedHostages || [])) {
      bh.h.rig.root.position.set(bh.h.x, liftY, bh.h.z);
    }
    this.cameraCtrl.frameLiftCutscene(dt, this.floor.exit.x, this.floor.exit.z, liftY, false, pullInDist);

    const fadeAlpha = u > 0.48 ? Math.min(1, (u - 0.48) / 0.50) : 0;
    this.cb.onLiftFade?.(fadeAlpha);

    if (u >= 1) {
      this.exitAnim = null;
      this.cameraCtrl.targetFocusY = 0;
      this.completeFloorTransition();
    }
  }

  clearActiveAlerts() {
    this.redAlertRem = 0;
    this.bodyAlertRem = 0;
    this.bodyAlertActive = false;
    this.alarmSpikeRem = 0;
    this._alertTintActive = false;
    if (this.alarmLight) this.alarmLight.intensity = 0;
    if (this.ambientLight && this.baseLight?.ambHex !== undefined) {
      this.ambientLight.color.setHex(this.baseLight.ambHex);
    }
    if (this.sunLight && this.baseLight?.sunHex !== undefined) {
      this.sunLight.color.setHex(this.baseLight.sunHex);
    }
  }

  completeFloorTransition() {
    this.clearActiveAlerts();
    this.cb.onLiftFade?.(0);
    this.run.floorsCleared += 1;
    // Strict Ghost Bonus: ONLY when zero KOs, zero alerts, and zero bodies discovered!
    if (this.floorState.kos === 0 && this.floorState.alerts === 0 && (this.floorState.bodyFoundAlerts || 0) === 0) {
      this.run.ghostFloors += 1;
      this.run.cash += 90;
      this.cb.onBanner?.('👻 GHOST BONUS +$90!', 1600);
    }
    if (this.run.floorIndex >= this.run.totalFloors) {
      this.setPlayState('FINISHED');
      this.cb.onRunFinished?.(true, null, this.run, false);
    } else {
      this.setPlayState('PERK');
      const pool = [...PERKS].filter(p => !this.run.perks.includes(p.id)).sort(() => Math.random() - 0.5).slice(0, 3);
      this.cb.onPerkOffer?.(this.run.floorIndex, pool);
    }
    this.pushHUD(true);
  }

  stepGameplay(dt) {
    if (this.weaponCD > 0) this.weaponCD = Math.max(0, this.weaponCD - dt);
    if (this.skillCDRem > 0) this.skillCDRem = Math.max(0, this.skillCDRem - dt);
    if (this.ventCD > 0) this.ventCD = Math.max(0, this.ventCD - dt);
    if (this.postVentBlockRem > 0) this.postVentBlockRem = Math.max(0, this.postVentBlockRem - dt);
    if (this.lockerExitCD > 0) this.lockerExitCD = Math.max(0, this.lockerExitCD - dt);
    if (this.smokeCD > 0) this.smokeCD = Math.max(0, this.smokeCD - dt);
    if (this.smokeRem > 0) this.smokeRem = Math.max(0, this.smokeRem - dt);
    if (this.blackoutRem > 0) this.blackoutRem = Math.max(0, this.blackoutRem - dt);
    if (this.laserHitCD > 0) this.laserHitCD = Math.max(0, this.laserHitCD - dt);
    if (this.damageFlashRem > 0) this.damageFlashRem = Math.max(0, this.damageFlashRem - dt);
    if (this.alarmSpikeRem > 0) this.alarmSpikeRem = Math.max(0, this.alarmSpikeRem - dt);
    if (this.rippleStepCD > 0) this.rippleStepCD = Math.max(0, this.rippleStepCD - dt);

    // Rebalanced Skill Charge Regeneration (3 charges, recharging 1 by 1 over skillCDTotal)
    if (this.skillCharges < this.skillMaxCharges) {
      if (this.skillRechargeRem <= 0) this.skillRechargeRem = this.skillCDTotal;
      this.skillRechargeRem = Math.max(0, this.skillRechargeRem - dt);
      if (this.skillRechargeRem <= 0.01) {
        this.skillCharges = Math.min(this.skillMaxCharges, this.skillCharges + 1);
        this.skillRechargeRem = this.skillCharges < this.skillMaxCharges ? this.skillCDTotal : 0;
      }
    } else {
      this.skillRechargeRem = 0;
    }

    // Terminal step-back grace cooldowns
    for (const t of this.floor.terminals) {
      if (t.stepBackCooldown > 0) t.stepBackCooldown = Math.max(0, t.stepBackCooldown - dt);
    }

    // Delayed followups (Dual Dagger double-tap / Magnetic quick slam)
    for (const f of this.pendingFollowups) {
      f.delay -= dt;
      if (f.delay <= 0) { f.done = true; f.fn(); }
    }
    this.pendingFollowups = this.pendingFollowups.filter(f => !f.done);

    this.frameCounter += 1;
    if (this.redAlertRem > 0) {
      this.redAlertRem = Math.max(0, this.redAlertRem - dt);
      if (this.redAlertRem <= 0.01) {
        this.cb.onBanner?.('✅ ALERT CLEARED', 1400);
      }
    }
    if (this.bodyAlertRem > 0) {
      this.bodyAlertRem = Math.max(0, this.bodyAlertRem - dt);
      if (this.bodyAlertRem <= 0.01 && this.bodyAlertActive) {
        this.bodyAlertActive = false;
        this.spawnBodyAlertReinforcements();
      }
    }

    // Matching subtle red emergency lighting tint during BOTH Red Alert AND Body Found (~1 Hz, faster in final 3s!)
    const activeAlertRem = Math.max(this.redAlertRem, this.bodyAlertRem);
    if (activeAlertRem > 0.05) {
      this._alertTintActive = true;
      const urgent = activeAlertRem <= 3.0;
      const freq = urgent ? (Math.PI * 4.2) : (Math.PI * 2.0);
      const wave = 0.5 + 0.5 * Math.sin(this.floorTime * freq);
      const spikeBoost = this.alarmSpikeRem > 0.05 ? 0.16 : 0;
      const ambMix = Math.min(0.55, 0.14 + wave * (urgent ? 0.28 : 0.20) + spikeBoost);
      const sunMix = Math.min(0.42, 0.08 + wave * (urgent ? 0.22 : 0.15) + spikeBoost * 0.7);
      this.ambientLight.color.copy(this._tmpAmbBase).lerp(this._tmpAlertCol, ambMix);
      this.sunLight.color.copy(this._tmpSunBase).lerp(this._tmpAlertCol, sunMix);
      if (this.alarmLight) this.alarmLight.intensity = 1.0 + wave * 4.5;
    } else if (this._alertTintActive) {
      this._alertTintActive = false;
      this.ambientLight.color.copy(this._tmpAmbBase);
      this.sunLight.color.copy(this._tmpSunBase);
      if (this.alarmLight) this.alarmLight.intensity = 0;
    }
    if (this.run.comboTimer > 0) {
      this.run.comboTimer = Math.max(0, this.run.comboTimer - dt);
      if (this.run.comboTimer <= 0.01) this.run.combo = 1.0;
    }

    this.floorState.isHacking = false;
    this.floorState.hackProgress = 0;

    this.updateEntryDoor(dt, false);
    this.updatePlayerMovement(dt);
    if (this.input.held && Math.hypot(this.input.dx, this.input.dy) > 0.12) {
      this.playerMoveSeconds += dt;
    }

    // Trigger short Boss Reveal Pan when player crosses from Anteroom into the Boss Sanctum!
    if (this.floor.objective?.type === 'boss' && !this.bossRevealDone && this.player.z < 2.2) {
      const boss = this.floor.enemies.find(e => e.archetype === 'bossWarden' && e.alive);
      if (boss) {
        this.startBossReveal(boss);
        return;
      }
    }

    this.updateBiomeHazards(dt);
    this.updateLockersAndVents(dt);
    this.updateTerminalsAndFuseBoxes(dt);
    this.missionCtrl.update(dt, this.input.held);
    this.checkContextualMeleeEngage();
    this.checkAutoElementSkill();

    // Readable Fuse-Cut Dimming (NEVER plunges room into near-black; keeps silhouettes & corridors legible!)
    const isBlackout = this.blackoutRem > 0.05;
    const lerpRate = Math.min(1, dt * 6.5);
    const targetAmb = isBlackout ? 0.92 : this.baseLight.amb;
    const targetHemi = isBlackout ? 0.80 : this.baseLight.hemi;
    const targetSun = isBlackout ? 1.15 : this.baseLight.sun;
    this.ambientLight.intensity += (targetAmb - this.ambientLight.intensity) * lerpRate;
    this.hemiLight.intensity += (targetHemi - this.hemiLight.intensity) * lerpRate;
    this.sunLight.intensity += (targetSun - this.sunLight.intensity) * lerpRate;
    if (this.floor.pointLights && this.floor.pointLights.length) {
      const targetPt = isBlackout ? 0.0 : 3.6;
      for (const pt of this.floor.pointLights) {
        pt.intensity += (targetPt - pt.intensity) * lerpRate;
      }
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateBossHazards(dt);
    const magnetR = this.hasPerk('coinMagnet') ? 4.8 : 2.1;
    this.vfxPool.update(
      dt, this.floor, this.player, this.lockerState.mode,
      (dmg, src) => this.applyPlayerDamage(dmg, src),
      magnetR,
      (val) => { this.run.cash += val; soundEngine.play('coin', 0.65); }
    );
    this.updateVFX(dt);
    this.updateShards(dt);
    this.checkExitLift(dt);

    if (this.fillLight) this.fillLight.position.set(this.player.x, 3.6, this.player.z);
    // Throttle HUD DOM pushes to 10 Hz (0.10s) to eliminate mobile layout/paint pressure
    this.hudTimer = (this.hudTimer || 0) + dt;
    if (this.hudTimer >= 0.10) {
      this.hudTimer = 0;
      this.pushHUD(false);
    }
  }

  updateEntryDoor(dt, forceOpen = false) {
    const ed = this.floor?.entryDoor;
    if (!ed) return;
    const dist = Math.hypot(this.player.x - ed.x, this.player.z - ed.z);
    const wantOpen = forceOpen || dist <= 3.15;
    const prev = ed.openRatio || 0;
    const target = wantOpen ? 1 : 0;
    ed.openRatio = prev + (target - prev) * Math.min(1, dt * 8.5);
    if (prev < 0.25 && ed.openRatio >= 0.25) soundEngine.play('elevatorDoor', 0.48);
    if (ed.wallCol) ed.wallCol.active = (ed.openRatio < 0.35);
    const slide = ed.doorGap * 0.46 * ed.openRatio;
    ed.leftLeaf.position.x = -ed.doorGap * 0.25 - slide;
    ed.rightLeaf.position.x = ed.doorGap * 0.25 + slide;
    if (ed.label) ed.label.visible = false;
  }

  updatePlayerMovement(dt) {
    this.floorState.inSafeZone = this.isInSafeZone(this.player.x, this.player.z);

    // Clear post-vent input-release guard once player releases joystick OR walks >1.45u away from exit vent
    if (this.ventRequireRelease) {
      const movedAway = this.lastVentExitPos
        ? Math.hypot(this.player.x - this.lastVentExitPos.x, this.player.z - this.lastVentExitPos.z) > 1.45
        : false;
      if (!this.input.held || movedAway) this.ventRequireRelease = false;
    }

    // Smooth Vent Climb-In / Climb-Out Animation (blocks normal walking cleanly without frame freeze!)
    if (this.ventAnim.mode !== 'none') {
      return;
    }

    // Smooth Locker Door Animation & Hide Inside State
    if (this.lockerState.mode === 'entering') {
      const s = this.lockerState.spot;
      this.lockerState.timer += dt;
      const u = Math.min(1, this.lockerState.timer / 0.20);
      if (s.doorPivot) s.doorPivot.rotation.y = -Math.sin(u * Math.PI) * 1.15;
      this.ninja.root.scale.setScalar(Math.max(0.08, 1 - u * 0.88));
      this.player.x = this.lockerState.startX + (s.x - this.lockerState.startX) * u;
      this.player.z = this.lockerState.startZ + (s.z - this.lockerState.startZ) * u;
      this.ninja.root.position.set(this.player.x, 0, this.player.z);
      if (u >= 1) {
        this.lockerState.mode = 'inside';
        this.ninja.root.visible = false;
        this.ninja.root.scale.setScalar(1);
        if (s.doorPivot) s.doorPivot.rotation.y = 0;
        this.spawnBurst(s.exitX, 0.9, s.exitZ, 0x4cf5a6, 0.85, 0.25);
      }
      this.floorState.inHideLocker = true;
      return;
    }

    if (this.lockerState.mode === 'inside') {
      if (this.input.held && Math.hypot(this.input.dx, this.input.dy) > 0.38) {
        const s = this.lockerState.spot;
        this.lockerState = { mode: 'none', spot: null, timer: 0, startX: 0, startZ: 0 };
        this.lockerExitCD = 1.15;
        this.player.x = s.exitX; this.player.z = s.exitZ;
        this.ninja.root.visible = true;
        this.ninja.root.scale.setScalar(1);
        this.ninja.root.position.set(this.player.x, 0, this.player.z);
        this.spawnBurst(this.player.x, 0.9, this.player.z, 0x94a3b8, 0.95, 0.28);
        soundEngine.play('ventWhoosh', 0.65);
      }
      this.floorState.inHideLocker = true;
      return;
    }
    this.floorState.inHideLocker = false;

    // Lunge displacement (Katana / Staff / Daggers — strictly wall-clamped + post-lunge pushOut resolution!)
    if (this.lungeState.active) {
      this.lungeState.timer += dt;
      const next = this.floor.walkableGrid.slideCircle(this.player.x, this.player.z, this.lungeState.vx * dt, this.lungeState.vz * dt, PLAYER_RADIUS, this.exitUnlocked);
      const resolved = this.floor.walkableGrid.pushOutCircle(next.x, next.z, PLAYER_RADIUS, this.exitUnlocked);
      this.player.x = resolved.x; this.player.z = resolved.z;
      if (this.lungeState.timer >= this.lungeState.dur) this.lungeState.active = false;
    }

    const dir = this.cameraCtrl.worldMoveDir(this.input.dx, this.input.dy);
    const moving = this.input.held && dir.mag > 0.08 && !this.skillAim.active;

    // Smoke on Release perk
    if (!moving && this.input.wasHeld && this.hasPerk('smokeOnRelease') && this.smokeCD <= 0.01) {
      this.smokeCD = 6.0; this.smokeRem = 2.5;
      this.smokePos = { x: this.player.x, z: this.player.z };
      this.spawnBurst(this.player.x, 0.85, this.player.z, 0x94a3b8, 1.9, 0.65);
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

      // Acoustic footsteps + throttled ripple ONLY on genuinely noisy grates/leaves (stops continuous concrete cyan ring spam!)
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

        if (!this.floorState.inSafeZone) {
          if (noiseR >= 3.8 && this.rippleStepCD <= 0) {
            this.rippleStepCD = 0.65;
            this.spawnRipple(this.player.x, this.player.z, noiseR * 0.62, surf === 'grate' ? 0xffb703 : 0x4cf5a6, 0.46);
          }
          if (noiseR >= 2.2) {
            this.alertHearingGuards(this.player.x, this.player.z, noiseR);
          }
        }
      }
    }

    // Final safety circle-vs-AABB resolution after movement/lunge so bamboo/walls can never clip the player!
    const finalSafe = this.floor.walkableGrid.pushOutCircle(this.player.x, this.player.z, PLAYER_RADIUS, this.exitUnlocked);
    this.player.x = finalSafe.x;
    this.player.z = finalSafe.z;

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

    // Distinct 3-phase animated weapon swings (wind-up -> rapid strike arc -> follow-through) per weapon class!
    const aa = this.player.attackAnim;
    if (aa) {
      aa.t += dt;
      const p = Math.min(1, aa.t / aa.dur);
      let armX = 0, armY = 0, armZ = 0, torsoY = 0;
      if (aa.type === 'staff') {
        // Wide 180° vaulting spin sweep!
        if (p < 0.24) {
          const u = p / 0.24;
          armX = -0.9 * u; armY = -1.2 * u; torsoY = -0.55 * u;
        } else if (p < 0.68) {
          const u = (p - 0.24) / 0.44;
          armX = -0.9 + u * 2.1; armY = -1.2 + u * 2.9; torsoY = -0.55 + u * 1.35;
        } else {
          const u = (p - 0.68) / 0.32;
          armX = 1.2 * (1 - u); armY = 1.7 * (1 - u); torsoY = 0.80 * (1 - u);
        }
        rig.rightArm.rotation.x = armX;
        rig.rightArm.rotation.y = armY;
        rig.leftArm.rotation.x = -armX * 0.55;
        rig.torsoPivot.rotation.y = torsoY;
      } else if (aa.type === 'dualDaggers') {
        // Crisp rapid alternating L/R cross-slash!
        const s = aa.hand || 1;
        if (p < 0.22) {
          const u = p / 0.22;
          armX = -1.1 * u; armY = -0.9 * s * u; torsoY = -0.35 * s * u;
        } else if (p < 0.65) {
          const u = (p - 0.22) / 0.43;
          armX = -1.1 + u * 2.3; armY = (-0.9 + u * 2.1) * s; torsoY = (-0.35 + u * 0.85) * s;
        } else {
          const u = (p - 0.65) / 0.35;
          armX = 1.2 * (1 - u); armY = 1.2 * s * (1 - u); torsoY = 0.50 * s * (1 - u);
        }
        if (s > 0) { rig.rightArm.rotation.x = armX; rig.rightArm.rotation.y = armY; }
        else { rig.leftArm.rotation.x = armX; rig.leftArm.rotation.y = armY; }
        rig.torsoPivot.rotation.y = torsoY;
      } else if (aa.type === 'kunai') {
        // Fast throwing snap!
        if (p < 0.25) {
          const u = p / 0.25;
          armX = -1.45 * u; torsoY = -0.38 * u;
        } else if (p < 0.62) {
          const u = (p - 0.25) / 0.37;
          armX = -1.45 + u * 2.55; torsoY = -0.38 + u * 0.72;
        } else {
          const u = (p - 0.62) / 0.38;
          armX = 1.1 * (1 - u); torsoY = 0.34 * (1 - u);
        }
        rig.rightArm.rotation.x = armX;
        rig.torsoPivot.rotation.y = torsoY;
      } else {
        // Katana: dramatic overhead/diagonal wind-up -> rapid diagonal cleave -> follow-through!
        if (p < 0.25) {
          const u = p / 0.25;
          armX = -1.55 * u; armY = -0.95 * u; armZ = 0.45 * u; torsoY = -0.45 * u;
        } else if (p < 0.66) {
          const u = (p - 0.25) / 0.41;
          armX = -1.55 + u * 2.85; armY = -0.95 + u * 2.15; armZ = 0.45 - u * 0.95; torsoY = -0.45 + u * 1.05;
        } else {
          const u = (p - 0.66) / 0.34;
          armX = 1.30 * (1 - u); armY = 1.20 * (1 - u); armZ = -0.50 * (1 - u); torsoY = 0.60 * (1 - u);
        }
        rig.rightArm.rotation.x = armX;
        rig.rightArm.rotation.y = armY;
        rig.rightArm.rotation.z = armZ;
        rig.torsoPivot.rotation.y = torsoY;
      }
      if (p >= 1) this.player.attackAnim = null;
    } else {
      rig.rightArm.rotation.y *= 0.78;
      rig.rightArm.rotation.z *= 0.78;
      rig.leftArm.rotation.y *= 0.78;
      rig.torsoPivot.rotation.y *= 0.78;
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
    if (this.ventAnim.mode !== 'none' || this.lockerState.mode !== 'none') return;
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
    // Lasers (permanently disabled when Mainframe bypassed, or when Exit Lift unlocks exit-blocking gates!)
    for (const l of this.floor.lasers) {
      const disabled = Boolean(l.disabled || this.floorState.lasersDisabled || (this.exitUnlocked && l.blocksExit));
      const on = !disabled && ((this.floorTime + l.offset) % l.period) < l.period * 0.58 && this.blackoutRem <= 0.05;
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

  // Deactivate all floor lasers & grey out redundant breaker boxes after Mainframe/Overwatch bypass!
  disableFloorLasersAndBreakers() {
    if (!this.floor) return;
    this.floorState.lasersDisabled = true;
    for (const l of this.floor.lasers) {
      l.disabled = true;
      l.active = false;
      if (l.beam) l.beam.visible = false;
    }
    for (const f of this.floor.fuseBoxes) {
      f.disabledByMainframe = true;
      f.used = true;
      f.cooldown = 0;
      if (f.sign) f.sign.material = fuseWarningSignMaterial(true);
      if (f.leds) {
        if (f.leds[0]) f.leds[0].material.color.setHex(0x475569);
        if (f.leds[1]) f.leds[1].material.color.setHex(0x475569);
      }
      if (f.label) f.label.visible = false;
    }
    this.nearbyFuseBox = null;
  }

  // =========================================================================
  // DECOUPLED LOCKER (🚪 HIDE) vs VENT (💨 VENT) + SMOOTH CLIMB ANIMATION
  // Strictly prioritizes closest target in facing cone + 350ms post-exit cooldown & input-release guard!
  // =========================================================================

  updateLockersAndVents(dt) {
    this.nearbyInteractPrompt = '';

    // 1. Advance active smooth Vent Climb-In / Climb-Out animation (zero frame stall!)
    if (this.ventAnim.mode === 'in') {
      this.ventAnim.timer += dt;
      const u = Math.min(1, this.ventAnim.timer / 0.22);
      const from = this.ventAnim.fromVent;
      this.player.x = this.ventAnim.startX + (from.x - this.ventAnim.startX) * u;
      this.player.z = this.ventAnim.startZ + (from.z - this.ventAnim.startZ) * u;
      this.ninja.root.position.set(this.player.x, -u * 0.42, this.player.z);
      this.ninja.root.scale.setScalar(Math.max(0.08, 1 - u * 0.88));
      if (u >= 1) {
        const dest = this.ventAnim.toVent;
        this.player.x = dest.x;
        this.player.z = dest.z;
        this.ninja.root.position.set(dest.x, -0.42, dest.z);
        this.ventAnim.mode = 'out';
        this.ventAnim.timer = 0;
        soundEngine.play(from.isWarp ? 'warpWhoosh' : 'ventWhoosh', 0.92);
        const colHex = from.pairHex || (from.isWarp ? 0x4dff88 : 0x38e8ff);
        this.spawnBurst(dest.x, 0.75, dest.z, colHex, 1.1, 0.30);
        const code = from.pairCode || 'A';
        this.cb.onBanner?.(from.isWarp ? `🌀 WARP ${code} EXIT` : `💨 VENT ${code} EXIT`, 1100);
      }
      return;
    }

    if (this.ventAnim.mode === 'out') {
      this.ventAnim.timer += dt;
      const u = Math.min(1, this.ventAnim.timer / 0.22);
      const ease = 1 - Math.pow(1 - u, 3);
      const dest = this.ventAnim.toVent;
      this.ninja.root.position.set(dest.x, -0.42 * (1 - ease), dest.z);
      this.ninja.root.scale.setScalar(0.12 + ease * 0.88);
      if (u >= 1) {
        this.ninja.root.position.set(dest.x, 0, dest.z);
        this.ninja.root.scale.setScalar(1);
        this.ventAnim = { mode: 'none', fromVent: null, toVent: null, timer: 0, startX: 0, startZ: 0 };
        this.ventCD = 1.65;
        this.postVentBlockRem = 0.35; // Strict >= 250ms cooldown prevents accidental locker entry or re-entry!
        this.ventRequireRelease = true;
        this.lastVentExitPos = { x: dest.x, z: dest.z };
      }
      return;
    }

    // Pulse directional chevron & paired exit rim when approaching a vent so player knows where they will emerge!
    let nearVent = null;
    let nearVentDist = 2.65;
    for (const v of this.floor.vents) {
      const d = Math.hypot(v.x - this.player.x, v.z - this.player.z);
      if (d < nearVentDist) { nearVentDist = d; nearVent = v; }
    }
    const partnerId = nearVent ? nearVent.partnerId : null;
    const ventPulse = 0.5 + 0.5 * Math.sin(this.floorTime * 9.0);
    for (const v of this.floor.vents) {
      const isActivePair = nearVent && (v === nearVent || v.id === partnerId);
      if (v.rimMat) v.rimMat.emissiveIntensity = isActivePair ? (0.82 + ventPulse * 0.65) : 0.56;
      if (v.cueMat) v.cueMat.opacity = isActivePair ? (0.58 + ventPulse * 0.40) : 0.28;
      if (v.dirCue) {
        const s = isActivePair ? (1.05 + ventPulse * 0.16) : 1.0;
        v.dirCue.scale.set(s, 1, s);
      }
    }

    if (this.lockerState.mode !== 'none') return;

    // 2. Score closest interactable inside player's facing cone so HIDE and VENT never collide
    const fx = -Math.sin(this.player.yaw);
    const fz = -Math.cos(this.player.yaw);
    let bestTarget = null;
    let bestScore = Infinity;

    for (const s of this.floor.hideSpots) {
      const dx = s.exitX - this.player.x, dz = s.exitZ - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d <= 1.65) {
        const dot = d > 0.05 ? (dx / d) * fx + (dz / d) * fz : 1;
        const score = d - (dot > 0.15 ? 0.35 : 0);
        if (score < bestScore) { bestScore = score; bestTarget = { kind: 'locker', ref: s, dist: d }; }
      }
    }

    for (const v of this.floor.vents) {
      const dx = v.x - this.player.x, dz = v.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d <= 1.55) {
        const dot = d > 0.05 ? (dx / d) * fx + (dz / d) * fz : 1;
        const score = d - (dot > 0.15 ? 0.35 : 0);
        if (score < bestScore) { bestScore = score; bestTarget = { kind: 'vent', ref: v, dist: d }; }
      }
    }

    if (!bestTarget) return;

    // Concise, non-truncating bottom prompt
    if (bestTarget.kind === 'locker') {
      this.nearbyInteractPrompt = '🚪 RELEASE TO HIDE';
    } else {
      const code = bestTarget.ref.pairCode || 'A';
      this.nearbyInteractPrompt = bestTarget.ref.isWarp ? `🌀 ENTER WARP ${code}` : `💨 ENTER VENT ${code}`;
    }

    // Strict post-vent cooldown & input-release check blocks accidental locker entry / vent bounce-back!
    if (this.postVentBlockRem > 0.01 || this.ventRequireRelease) return;

    if (bestTarget.kind === 'locker' && bestTarget.dist <= 0.96 && this.lockerExitCD <= 0 && !this.input.held) {
      const s = bestTarget.ref;
      this.lockerState = { mode: 'entering', spot: s, timer: 0, startX: this.player.x, startZ: this.player.z };
      soundEngine.play('ventWhoosh', 0.55);
      return;
    }

    if (bestTarget.kind === 'vent' && bestTarget.dist <= 0.88 && this.ventCD <= 0) {
      const v = bestTarget.ref;
      const dest = this.floor.vents.find(o => o.id === v.partnerId);
      if (dest) {
        this.ventAnim = { mode: 'in', fromVent: v, toVent: dest, timer: 0, startX: this.player.x, startZ: this.player.z };
        this.spawnBurst(this.player.x, 0.72, this.player.z, v.pairHex || (v.isWarp ? 0xc04dff : 0x38e8ff), 1.0, 0.28);
        soundEngine.play(v.isWarp ? 'warpWhoosh' : 'ventWhoosh', 0.85);
      }
    }
  }

  triggerFuseBlackout(f) {
    if (!f || f.cooldown > 0 || f.disabledByMainframe) return;
    f.cooldown = 16.0;
    f.used = true;
    if (f.sign) f.sign.material = fuseWarningSignMaterial(true);
    if (f.leds) f.leds.forEach(l => l.material.color.setHex(0xff3b5c));
    if (f.label) f.label.visible = false;
    const dur = 9.0 + (this.hasPerk('blackoutAmp') ? 4.0 : 0);
    this.blackoutRem = Math.max(this.blackoutRem, dur);
    soundEngine.play('fuseBox', 1.0);
    this.spawnBurst(f.x, 1.05, f.z, 0xffe033, 1.8, 0.44);
    this.spawnRipple(f.x, f.z, 6.8, 0xffe033, 0.92);
    // Immediately shrink all active enemy vision cones so the power cut feedback is instant!
    for (const e of this.floor.enemies) {
      if (e.alive) this.updateClippedVisionVisual(e, e.visionRange * 0.52, true);
    }
    this.cb.onBanner?.(`⚡ POWER CUT · VISION SHRUNK & LASERS OFF (${Math.round(dur)}s)`, 2200);
    this.pushHUD(true);
  }

  updateTerminalsAndFuseBoxes(dt) {
    let closestFuse = null;
    let closestFuseDist = 3.40;
    for (const f of this.floor.fuseBoxes) {
      if (f.disabledByMainframe) continue;
      if (f.cooldown > 0) {
        f.cooldown = Math.max(0, f.cooldown - dt);
        if (f.cooldown <= 0 && f.used) {
          f.used = false;
          if (f.sign) f.sign.material = fuseWarningSignMaterial(false);
          if (f.leds) {
            if (f.leds[0]) f.leds[0].material.color.setHex(0x4cf5a6);
            if (f.leds[1]) f.leds[1].material.color.setHex(0xffb703);
          }
        }
      }
      if (f.cooldown <= 0 && this.lockerState.mode === 'none' && this.ventAnim.mode === 'none') {
        const d = Math.hypot(this.player.x - f.x, this.player.z - f.z);
        if (d <= closestFuseDist) {
          closestFuseDist = d;
          closestFuse = f;
        }
      }
    }
    this.nearbyFuseBox = closestFuse;

    for (const t of this.floor.terminals) {
      if (t.hacked || t.stepBackCooldown > 0) continue;
      if (Math.hypot(this.player.x - t.x, this.player.z - t.z) <= 1.85 && this.lockerState.mode === 'none' && this.ventAnim.mode === 'none') {
        if (t.requiresKeycard && !this.missionCtrl.hasCourierKeycard) {
          this.nearbyInteractPrompt = '🔑 KO GOLD COURIER FOR KEYCARD';
          continue;
        }
        // Open the interactive puzzle directly (no redundant RELAY 52% wait bar!)
        t.progress = 1;
        this.missionCtrl.openMiniGame(t);
        return;
      } else if (t.progress > 0) {
        t.progress = 0;
      }
    }
  }

  // =========================================================================
  // ENEMY AI + DIRECTIONAL KNOCKBACK / LAUNCH-TUMBLE KO PHYSICS + 3-ATTACK BOSS AI!
  // =========================================================================

  updateEnemyDeathAnim(e, dt) {
    const da = e.deathAnim;
    if (!da || da.done) return;
    da.t += dt;

    if (da.style === 'magnetic') {
      const p = Math.min(1, da.t / da.dur);
      const ease = 1 - Math.pow(1 - p, 3);
      e.rig.bodyPivot.scale.set(1 + 0.32 * ease, Math.max(0.24, 1 - 0.76 * ease), 1 + 0.32 * ease);
      e.rig.bodyPivot.position.y = 0.14 * ease;
      if (p >= 0.65 && !da.dustSpawned) {
        da.dustSpawned = true;
        this.spawnBurst(e.x, 0.2, e.z, 0xc04dff, 0.95, 0.30);
      }
      if (p >= 1) da.done = true;
      return;
    }

    // Ballistic knockback + launch-tumble physics (wall-safe slide + rebound + floor bounce + friction!)
    const grid = this.floor.walkableGrid;
    const prevX = e.x, prevZ = e.z;
    const stepX = da.vx * dt, stepZ = da.vz * dt;
    const moved = grid.slideCircle(e.x, e.z, stepX, stepZ, 0.62, false);

    // Wall rebound if horizontal slide was blocked by solid wall/cover!
    if (Math.abs(stepX) > 1e-4 && Math.abs((moved.x - prevX) - stepX) > Math.abs(stepX) * 0.45) {
      da.vx = -da.vx * 0.38;
      if (!da.wallHit) {
        da.wallHit = true;
        this.spawnBurst(moved.x, Math.max(0.35, da.y + 0.4), moved.z, 0xe2e8f0, 0.75, 0.24);
      }
    }
    if (Math.abs(stepZ) > 1e-4 && Math.abs((moved.z - prevZ) - stepZ) > Math.abs(stepZ) * 0.45) {
      da.vz = -da.vz * 0.38;
      if (!da.wallHit) {
        da.wallHit = true;
        this.spawnBurst(moved.x, Math.max(0.35, da.y + 0.4), moved.z, 0xe2e8f0, 0.75, 0.24);
      }
    }

    e.x = moved.x;
    e.z = moved.z;

    // Gravity & Floor Bounce
    da.vy -= 18.5 * dt;
    da.y += da.vy * dt;
    if (da.y <= 0) {
      da.y = 0;
      if (Math.abs(da.vy) > 1.75) {
        da.vy = -da.vy * 0.34;
        da.vx *= 0.66;
        da.vz *= 0.66;
        da.bounces += 1;
        if (!da.dustSpawned || da.bounces === 1) {
          da.dustSpawned = true;
          this.spawnBurst(e.x, 0.18, e.z, da.style === 'fire' ? 0xff6b26 : 0xb8c7da, 0.85, 0.28);
        }
      } else {
        da.vy = 0;
      }
    }

    // Ground friction when sliding across the floor
    const drag = da.y <= 0.02 ? Math.exp(-7.2 * dt) : Math.exp(-1.1 * dt);
    da.vx *= drag;
    da.vz *= drag;

    // Eased tumble into 3 natural curled/slumped resting poses (NO stiff T-pose sticks!)
    const p = Math.min(1, da.t / da.dur);
    const tumbleEase = 1 - Math.pow(1 - Math.min(1, p / 0.72), 3);
    const targetRotX = da.pose === 2 ? Math.PI / 2.25 : Math.PI / 2.02;
    const targetRotZ = da.pose === 2 ? 0.64 : (da.pose === 1 ? -0.52 : 0.26);
    const spinExtra = (1 - tumbleEase) * da.airSpin;

    e.yaw = this.lerpAngle(da.startYaw, da.fallYaw, Math.min(1, p / 0.55));
    e.rig.root.position.set(e.x, da.y, e.z);
    e.rig.root.rotation.y = e.yaw;
    e.rig.bodyPivot.position.y = 0.20 * tumbleEase;
    e.rig.bodyPivot.rotation.x = targetRotX * tumbleEase + spinExtra * 0.30;
    e.rig.bodyPivot.rotation.z = targetRotZ * tumbleEase + Math.sin(p * Math.PI) * 0.18;
    if (e.rig.torsoPivot) {
      e.rig.torsoPivot.rotation.x = (da.pose === 2 ? 0.34 : -0.18) * tumbleEase;
      e.rig.torsoPivot.rotation.y = (da.pose === 1 ? 0.38 : -0.24) * tumbleEase;
    }

    // Fold & relax arms/legs naturally into slumped poses instead of splayed T-pose!
    const airFactor = Math.max(0, 1 - p * 1.45);
    const settle = 1 - airFactor;
    if (e.rig.leftArm) {
      e.rig.leftArm.rotation.z = (-0.52 - 0.28 * airFactor) * (da.pose === 1 ? 0.6 : 1.0);
      e.rig.leftArm.rotation.x = -0.85 * airFactor + (da.pose === 2 ? 0.95 : 0.45) * settle;
    }
    if (e.rig.rightArm) {
      e.rig.rightArm.rotation.z = (0.48 + 0.26 * airFactor) * (da.pose === 2 ? 0.5 : 1.0);
      e.rig.rightArm.rotation.x = -0.75 * airFactor + (da.pose === 1 ? 1.10 : -0.32) * settle;
    }
    if (e.rig.leftLeg) {
      e.rig.leftLeg.rotation.x = 0.42 * airFactor + (da.pose === 2 ? 0.68 : 0.32) * settle;
      e.rig.leftLeg.rotation.z = 0.16 * settle;
    }
    if (e.rig.rightLeg) {
      e.rig.rightLeg.rotation.x = -0.36 * airFactor + (da.pose === 1 ? 0.52 : -0.22) * settle;
      e.rig.rightLeg.rotation.z = -0.18 * settle;
    }

    const speed2d = Math.hypot(da.vx, da.vz);
    if (da.t >= da.dur && da.y <= 0.01 && speed2d < 0.25) {
      const safe = grid.pushOutCircle(e.x, e.z, 0.72, false);
      e.x = safe.x; e.z = safe.z;
      e.rig.root.position.set(e.x, 0, e.z);
      e.rig.bodyPivot.position.y = 0.20;
      e.rig.bodyPivot.rotation.x = targetRotX;
      e.rig.bodyPivot.rotation.z = targetRotZ;
      da.done = true;
    }
  }

  // Real 3-Attack Dodgeable Boss Kit (Venom Barrage Lob, Bamboo Dash/Cleave, Escape Smoke Reposition)
  updateBossStateMachine(e, dt) {
    const pdx = this.player.x - e.x, pdz = this.player.z - e.z;
    const pDist = Math.hypot(pdx, pdz);
    const inSafe = this.isInSafeZone(this.player.x, this.player.z);
    const canSeePlayer = !inSafe && this.lockerState.mode === 'none' && !this.isStealthed && pDist <= 12.5 && this.hasLOS(e.x, e.z, this.player.x, this.player.z);

    if (canSeePlayer) {
      e.bossEngaged = true;
      e.highAlertTimer = Math.max(e.highAlertTimer, 9.0);
    }

    // 1. STAGGER PHASE (0.30s hit recoil -> Escape Smoke reposition!)
    if (e.bossPhase === 'stagger') {
      this.vfxPool.hideBossLane();
      e.bossPhaseTimer -= dt;
      e.rig.torsoPivot.rotation.x = -0.45 * Math.max(0, e.bossPhaseTimer / 0.30);
      if (e.bossPhaseTimer <= 0) {
        let dest = e.waypoints[0] || { x: e.x, z: e.z };
        let bestDist = -1;
        for (let i = 0; i < e.waypoints.length; i++) {
          const wp = e.waypoints[i];
          const d = Math.hypot(wp.x - this.player.x, wp.z - this.player.z);
          if (d > bestDist) { bestDist = d; dest = wp; e.wpIndex = i; }
        }
        e.bossEscapeStart = { x: e.x, z: e.z };
        e.bossEscapeDest = this.floor.walkableGrid.nearestWalkable(dest.x, dest.z, e.radius);
        e.bossPhase = 'escape';
        e.bossPhaseTimer = 0.56;
        e.bossEscapeTotal = 0.56;
        soundEngine.play(this.floor.biome === 'alien' ? 'warpWhoosh' : 'ventWhoosh', 0.95);
        // Escape smoke puff at departure point (zero invisible damage!)
        this.spawnBurst(e.x, 1.0, e.z, 0xb8c7da, 1.8, 0.42);
        this.spawnRipple(e.x, e.z, 2.8, this.floor.contract.accentHex || 0x4cf59e, 0.65);
      }
      return true;
    }

    // 2. ESCAPE SMOKE / REPOSITION PHASE (vanishes in smoke & reappears at far arena node)
    if (e.bossPhase === 'escape' && e.bossEscapeDest) {
      e.bossPhaseTimer -= dt;
      const u = Math.min(1, 1 - e.bossPhaseTimer / (e.bossEscapeTotal || 0.56));
      const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      e.x = e.bossEscapeStart.x + (e.bossEscapeDest.x - e.bossEscapeStart.x) * ease;
      e.z = e.bossEscapeStart.z + (e.bossEscapeDest.z - e.bossEscapeStart.z) * ease;
      e.yaw = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
      e.rig.root.position.set(e.x, Math.sin(u * Math.PI) * 0.42, e.z);
      e.rig.root.rotation.y = e.yaw;
      e.rig.root.visible = (u < 0.22 || u > 0.78);

      if (e.bossPhaseTimer <= 0) {
        e.x = e.bossEscapeDest.x;
        e.z = e.bossEscapeDest.z;
        e.rig.root.position.set(e.x, 0, e.z);
        e.rig.root.visible = true;
        this.spawnBurst(e.x, 1.0, e.z, 0xb8c7da, 1.6, 0.38);
        // Immediately follow up with a telegraphed Venom Barrage or Dash!
        e.bossAttackStep = (e.bossAttackStep || 0) + 1;
        if (e.bossAttackStep % 2 === 0 && !inSafe && pDist <= 11.5) {
          this.beginBossDashWindup(e);
        } else {
          e.bossPhase = 'retaliate';
          e.bossPhaseTimer = 0.48;
          e.bossTelegraphed = false;
        }
      }
      return true;
    }

    // 3A. BAMBOO DASH / CLEAVE — TELEGRAPHED LANE WIND-UP (0.75s red/emerald floor lane!)
    if (e.bossPhase === 'dashWindup' && e.bossDashDest) {
      e.bossPhaseTimer -= dt;
      e.yaw = Math.atan2(-(e.bossDashDest.x - e.x), -(e.bossDashDest.z - e.z));
      e.rig.root.rotation.y = e.yaw;
      e.rig.torsoPivot.rotation.x = 0.28;
      if (this.vfxPool.bossLane?.fillMat) {
        this.vfxPool.bossLane.fillMat.opacity = 0.22 + 0.16 * Math.sin(this.floorTime * 24);
      }
      if (e.bossPhaseTimer <= 0) {
        e.bossDashStart = { x: e.x, z: e.z };
        e.bossDashHit = false;
        e.bossPhase = 'dashExecute';
        e.bossPhaseTimer = 0.34;
        e.bossDashTotal = 0.34;
        this.vfxPool.hideBossLane();
        soundEngine.play('fireLash', 0.95);
        this.spawnSlashArc(e.x, e.z, e.yaw, this.floor.contract.accentHex || 0x4cf59e, 1.9);
      }
      return true;
    }

    // 3B. BAMBOO DASH / CLEAVE — HIGH-SPEED WALL-CLAMPED LUNGE -> VULNERABLE RECOVERY!
    if (e.bossPhase === 'dashExecute' && e.bossDashDest) {
      e.bossPhaseTimer -= dt;
      const u = Math.min(1, 1 - e.bossPhaseTimer / (e.bossDashTotal || 0.34));
      const tx = e.bossDashStart.x + (e.bossDashDest.x - e.bossDashStart.x) * u;
      const tz = e.bossDashStart.z + (e.bossDashDest.z - e.bossDashStart.z) * u;
      const clamped = this.floor.walkableGrid.slideCircle(e.x, e.z, tx - e.x, tz - e.z, e.radius, false);
      if (!this.isInSafeZone(clamped.x, clamped.z)) {
        e.x = clamped.x;
        e.z = clamped.z;
      }
      e.rig.root.position.set(e.x, 0, e.z);
      e.rig.root.rotation.y = e.yaw;
      e.rig.torsoPivot.rotation.x = 0.36;

      if (!e.bossDashHit && !inSafe && this.lockerState.mode === 'none' && Math.hypot(this.player.x - e.x, this.player.z - e.z) <= 1.38) {
        e.bossDashHit = true;
        this.applyPlayerDamage(20, `${e.label} Cleave`);
        this.spawnBurst(this.player.x, 0.95, this.player.z, 0xff4d6d, 1.3, 0.30);
      }

      if (e.bossPhaseTimer <= 0) {
        e.rig.torsoPivot.rotation.x = 0;
        this.spawnSlashArc(e.x, e.z, e.yaw, this.floor.contract.accentHex || 0xff4d6d, 1.8);
        e.bossPhase = 'vulnerable';
        e.bossPhaseTimer = 1.45; // Clear counterattack window after Bamboo Dash!
        e.bossAttackCD = 2.8;
      }
      return true;
    }

    // 4. TELEGRAPHED VENOM BARRAGE / BOMB VOLLEY (lobs visible parabolic spore globes with 1.0s ground warning!)
    if (e.bossPhase === 'retaliate') {
      e.bossPhaseTimer -= dt;
      e.yaw = this.lerpAngle(e.yaw, Math.atan2(-pdx, -pdz), Math.min(1, dt * 10));
      e.rig.root.rotation.y = e.yaw;
      setAlertBadgeState(e.rig.alertBadge, 'alert');
      if (!e.bossTelegraphed) {
        e.bossTelegraphed = true;
        this.spawnBurst(e.x, 1.35, e.z, this.floor.biome === 'jungle' ? 0x4cf59e : 0xff4d6d, 1.1, 0.30);
      }
      if (e.bossPhaseTimer <= 0) {
        if (!inSafe && this.lockerState.mode === 'none' && pDist <= 14.5) {
          this.launchBossLobBarrage(e, e.health <= 2 ? 3 : 2);
        }
        e.bossPhase = 'vulnerable';
        e.bossPhaseTimer = 1.55;
        e.bossAttackCD = 3.1;
      }
      return true;
    }

    // 5. VULNERABLE / RECOVERY PHASE (clear counterattack opening!)
    if (e.bossPhase === 'vulnerable') {
      e.bossPhaseTimer -= dt;
      e.yaw = this.lerpAngle(e.yaw, Math.atan2(-pdx, -pdz), Math.min(1, dt * 4.0));
      e.rig.root.rotation.y = e.yaw;
      if (e.bossPhaseTimer <= 0) {
        e.bossPhase = 'patrol';
      }
      return false;
    }

    // 6. ENGAGED PATROL PHASE: alternates cleanly between Telegraphed Venom Barrage & Bamboo Dash/Cleave
    if (e.bossEngaged && !inSafe && this.lockerState.mode === 'none' && !this.isStealthed) {
      e.yaw = this.lerpAngle(e.yaw, Math.atan2(-pdx, -pdz), Math.min(1, dt * 6.0));
      setAlertBadgeState(e.rig.alertBadge, 'alert');
      e.bossAttackCD = (e.bossAttackCD ?? 2.0) - dt;
      if (e.bossAttackCD <= 0 && pDist <= 12.5 && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
        e.bossAttackStep = (e.bossAttackStep || 0) + 1;
        if (e.bossAttackStep % 2 === 0 && pDist >= 3.2 && pDist <= 10.5) {
          this.beginBossDashWindup(e);
        } else {
          e.bossPhase = 'retaliate';
          e.bossPhaseTimer = 0.45;
          e.bossTelegraphed = false;
        }
        return true;
      }
    }
    return false;
  }

  beginBossDashWindup(e) {
    const dx = this.player.x - e.x, dz = this.player.z - e.z;
    const d = Math.hypot(dx, dz) || 1;
    const ux = dx / d, uz = dz / d;
    const maxLen = Math.min(7.8, d + 1.6);
    const hitDist = Math.max(2.0, this.raycastSolidWalls(e.x, e.z, ux, uz, maxLen) - 0.75);
    const rawX = e.x + ux * hitDist;
    const rawZ = Math.min(this.floor.safeZone.minZ - 1.4, e.z + uz * hitDist);
    const dest = this.floor.walkableGrid.nearestWalkable(rawX, rawZ, e.radius);
    e.bossDashDest = dest;
    e.bossPhase = 'dashWindup';
    e.bossPhaseTimer = 0.75;
    this.vfxPool.showBossLane(e.x, e.z, dest.x, dest.z, 0xff3b5c);
    soundEngine.play('alarm', 0.48);
    this.cb.onBanner?.(this.floor.biome === 'jungle' ? '⚔️ BAMBOO CLEAVE · DODGE LANE!' : '⚔️ BOSS LUNGE · DODGE LANE!', 1100);
  }

  updateEnemies(dt) {
    let maxSusp = 0;
    let pathBudget = 1; // At most 1 A* guard re-path per frame — zero Red Alert CPU spikes!

    for (const e of this.floor.enemies) {
      if (!e.alive) {
        if (e.deathAnim && !e.deathAnim.done) {
          this.updateEnemyDeathAnim(e, dt);
        } else if (e.ashRem > 0) {
          e.ashRem = Math.max(0, e.ashRem - dt);
          const s = Math.max(0.01, e.ashRem / 2.0);
          e.rig.root.scale.set(1, s, 1);
          if (Math.random() < 0.18) this.spawnBurst(e.x, 0.25, e.z, 0xff6b26, 0.35, 0.28);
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
        if (e.frozenRem <= 0.01 && e.iceBlockSlot) { this.vfxPool.releaseIceBlock(e.iceBlockSlot); e.iceBlockSlot = null; }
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

      // Multi-Phase Boss AI takes control during Stagger / Escape / Retaliate!
      let bossOverride = false;
      if (e.archetype === 'bossWarden') {
        bossOverride = this.updateBossStateMachine(e, dt);
      }

      if (e.hitStaggerRem > 0 && !bossOverride) {
        e.hitStaggerRem = Math.max(0, e.hitStaggerRem - dt);
        e.rig.torsoPivot.rotation.x = -0.35 * (e.hitStaggerRem / 0.25);
      }

      let movedNow = false;
      const inAttackWindup = bossOverride
        || e.bossPhase === 'retaliate'
        || e.bossPhase === 'stagger'
        || e.suspicion >= 0.95;

      // Classify explicit guard AI state for the >1.5s standing-still watchdog
      if (inAttackWindup) e.aiState = 'ATTACK_WINDUP';
      else if (e.escortingHostage && e.escortingHostage.state === 'recaptured') e.aiState = 'ESCORT';
      else if (this.redAlertRem > 0.05 || e.highAlertTimer > 0.05) e.aiState = e.investigateTarget ? 'SEARCH' : 'ALERT';
      else if (e.waypoints.length > 1 || e.patrolPath.length > 0) e.aiState = 'PATROL';
      else e.aiState = 'IDLE';

      if (!bossOverride) {
        // Escorting a recaptured hostage back to their cell takes priority over regular patrol!
        if (e.escortingHostage && e.escortingHostage.state === 'recaptured') {
          const h = e.escortingHostage;
          const dx = h.homeX - e.x, dz = h.homeZ - e.z, dist = Math.hypot(dx, dz);
          if (dist > 0.35) {
            const escortSpd = e.speed * 1.12;
            const next = this.floor.walkableGrid.slideCircle(e.x, e.z, (dx / dist) * escortSpd * dt, (dz / dist) * escortSpd * dt, e.radius, false);
            if (!this.isInSafeZone(next.x, next.z)) { e.x = next.x; e.z = next.z; }
            e.yaw = this.lerpAngle(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 9));
            movedNow = true;
          }
        } else if (e.investigateSweepRem > 0) {
          // Brisk active look-around sweep upon arriving at a corpse or noise source, then search nearby!
          e.investigateSweepRem = Math.max(0, e.investigateSweepRem - dt);
          e.yaw += Math.sin(this.floorTime * 8.5 + (e._slotIdx || 0)) * dt * 3.4;
          if (e.investigateSweepRem <= 0.01 && (this.redAlertRem > 0.05 || e.highAlertTimer > 0.05)) {
            const ang = Math.random() * Math.PI * 2;
            const cand = this.floor.walkableGrid.nearestWalkable(e.x + Math.cos(ang) * 4.5, e.z + Math.sin(ang) * 4.5, e.radius + 0.1);
            if (!this.isInSafeZone(cand.x, cand.z)) e.investigateTarget = cand;
          }
        } else if (e.pauseTimer > 0 && this.redAlertRem <= 0.05 && e.highAlertTimer <= 0.05) {
          // Brief intentional staggered watchpoint pause beat with active head/cone scan!
          e.pauseTimer = Math.max(0, e.pauseTimer - dt);
          e.yaw += Math.sin(this.floorTime * 5.2 + (e._slotIdx || 0)) * dt * 1.9;
        } else {
          // Steering Target (Investigate -> Patrol A* Path -> Patrol Waypoint)
          const effSpeed = e.speed * (this.redAlertRem > 0.05 ? 1.38 : (e.highAlertTimer > 0.05 ? 1.24 : 1.0));
          let goal = e.investigateTarget || (e.patrolPath.length ? e.patrolPath[0] : (e.waypoints.length > 1 ? e.waypoints[e.wpIndex] : null));

          // Never let guards walk into the player's Safe Entry Foyer!
          if (goal && this.isInSafeZone(goal.x, goal.z)) {
            e.investigateTarget = null;
            goal = e.waypoints.length > 1 ? e.waypoints[e.wpIndex] : null;
          }

          if (goal) {
            const dx = goal.x - e.x, dz = goal.z - e.z, dist = Math.hypot(dx, dz);
            if (dist <= 0.52) {
              if (e.investigateTarget && goal === e.investigateTarget) {
                e.investigateTarget = null;
                e.investigateSweepRem = 0.65;
              } else if (e.patrolPath.length && goal === e.patrolPath[0]) {
                e.patrolPath.shift();
              } else if (e.waypoints.length > 1) {
                e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
                if (e.pauseBeatDur > 0 && this.redAlertRem <= 0.05 && e.highAlertTimer <= 0.05) {
                  e.pauseTimer = e.pauseBeatDur;
                }
              }
            } else {
              const next = this.floor.walkableGrid.slideCircle(e.x, e.z, (dx / dist) * effSpeed * dt, (dz / dist) * effSpeed * dt, e.radius, false);
              if (!this.isInSafeZone(next.x, next.z)) {
                e.x = next.x; e.z = next.z;
              }
              e.yaw = this.lerpAngle(e.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8));
              movedNow = true;
            }

            // Short-horizon stuck-detector (1.2s, budgeted to max 1 A* path per frame!)
            e.stuckTimer += dt;
            if (e.stuckTimer >= 1.2 && pathBudget > 0) {
              const disp = Math.hypot(e.x - e.stuckCheckX, e.z - e.stuckCheckZ);
              if (disp < 0.16) {
                pathBudget -= 1;
                if (this.debugPerf) console.warn(`[ShadowStep GuardStuck] Guard ${e.id} (${e.archetype}) displaced ${disp.toFixed(3)}u — re-pathing.`);
                const targetWp = e.investigateTarget || e.waypoints[e.wpIndex];
                const path = targetWp ? this.floor.walkableGrid.findPath(e.x, e.z, targetWp.x, targetWp.z) : null;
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
        }
      }

      // Per-Guard AI Watchdog (>1.5s zero movement AND zero rotation outside active shooting / intentional pause beat!)
      const isStationarySniper = e.isOverwatchSniper || e.archetype === 'laserSniper';
      if (!isStationarySniper && !inAttackWindup && e.pauseTimer <= 0 && e.investigateSweepRem <= 0) {
        if (e.watchdogX === undefined) {
          e.watchdogX = e.x; e.watchdogZ = e.z; e.watchdogYaw = e.yaw; e.watchdogTimer = 0;
        }
        const wDisp = Math.hypot(e.x - e.watchdogX, e.z - e.watchdogZ);
        const yDiff = Math.abs(Math.atan2(Math.sin(e.yaw - (e.watchdogYaw || 0)), Math.cos(e.yaw - (e.watchdogYaw || 0))));
        if (wDisp >= 0.15 || yDiff >= 0.22) {
          e.watchdogX = e.x;
          e.watchdogZ = e.z;
          e.watchdogYaw = e.yaw;
          e.watchdogTimer = 0;
        } else {
          e.watchdogTimer = (e.watchdogTimer || 0) + dt;
          if (e.watchdogTimer > 1.5) {
            this.watchdogRecoveries += 1;
            const prevState = e.aiState || 'IDLE';
            console.warn(`[ShadowStep AIWatchdog] Guard ${e.id} (${e.archetype}) stalled in ${prevState} for ${e.watchdogTimer.toFixed(1)}s — advancing to walkable neighbor.`);
            e.investigateTarget = null;
            e.patrolPath = [];
            const grid = this.floor.walkableGrid;
            const safeNow = grid.nearestWalkable(e.x, e.z, e.radius + 0.06);
            if (!this.isInSafeZone(safeNow.x, safeNow.z)) { e.x = safeNow.x; e.z = safeNow.z; }

            if (e.waypoints.length <= 1) {
              const offsetDirs = [[4.2, 0], [-4.2, 0], [0, -4.2], [0, 4.2], [3.2, -3.2], [-3.2, -3.2]];
              for (const [ox, oz] of offsetDirs) {
                const cand = grid.nearestWalkable(e.x + ox, e.z + oz, e.radius + 0.06);
                if (!this.isInSafeZone(cand.x, cand.z) && Math.hypot(cand.x - e.x, cand.z - e.z) >= 2.2) {
                  e.waypoints = [{ x: e.x, z: e.z }, { x: cand.x, z: cand.z }];
                  e.wpIndex = 1;
                  break;
                }
              }
            } else {
              e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
            }
            const nextWp = e.waypoints[e.wpIndex];
            if (nextWp) {
              const validWp = grid.nearestWalkable(nextWp.x, nextWp.z, e.radius + 0.06);
              e.waypoints[e.wpIndex] = validWp;
              const rePath = grid.findPath(e.x, e.z, validWp.x, validWp.z);
              if (rePath && rePath.length > 1) e.patrolPath = rePath;
            }
            e.aiState = 'PATROL';
            e.watchdogX = e.x;
            e.watchdogZ = e.z;
            e.watchdogYaw = e.yaw;
            e.watchdogTimer = 0;
            e.stuckTimer = 0;
          }
        }
      } else {
        e.watchdogTimer = 0;
        e.watchdogX = e.x;
        e.watchdogZ = e.z;
        e.watchdogYaw = e.yaw;
      }

      const alertActiveNow = this.redAlertRem > 0.05 || this.bodyAlertRem > 0.05;
      const playerExposedSprint = this.input.held && !this.input.crouchKey && !this.isStealthed
        && this.lockerState.mode === 'none' && this.ventAnim.mode === 'none'
        && !this.isInSafeZone(this.player.x, this.player.z);

      // Drone / Scout Falcon / Orbital Eye Sonar + Active Alert Swoop Detection!
      if (e.archetype === 'detectorDrone') {
        e.sonarTimer -= dt;
        const detectRange = alertActiveNow ? Math.max(e.visionRange * 1.25, 6.8) : e.visionRange;
        // During BODY FOUND or RED ALERT, winged/aerial drones actively spot sprinting players & trailing hostages without waiting for the 2.8s sonar tick!
        if (alertActiveNow && ((this.frameCounter + (e._slotIdx || 0)) & 1) === 0) {
          const pDist = Math.hypot(this.player.x - e.x, this.player.z - e.z);
          let spottedTarget = null;
          if (playerExposedSprint && pDist <= detectRange && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
            spottedTarget = { x: this.player.x, z: this.player.z };
          } else {
            for (const hs of this.floor.hostages) {
              if (hs.state === 'following' && Math.hypot(hs.x - e.x, hs.z - e.z) <= detectRange && this.hasLOS(e.x, e.z, hs.x, hs.z)) {
                spottedTarget = { x: hs.x, z: hs.z };
                break;
              }
            }
          }
          if (spottedTarget) {
            e.investigateTarget = this.floor.walkableGrid.nearestWalkable(spottedTarget.x, spottedTarget.z, e.radius);
            e.highAlertTimer = Math.max(e.highAlertTimer, 7.5);
            e.suspicion = Math.min(1, e.suspicion + dt * 2.4);
            setAlertBadgeState(e.rig.alertBadge, 'alert');
            if (e.suspicion >= 0.72) {
              this.triggerRedAlert(e.label, spottedTarget.x, spottedTarget.z);
            }
          }
        }
        if (e.sonarTimer <= 0) {
          e.sonarTimer = alertActiveNow ? 1.85 : 2.8;
          this.spawnRipple(e.x, e.z, e.visionRange, this.floor.biome === 'alien' ? 0xc04dff : 0x38e8ff, 0.72);
          const pingPlayer = !this.isStealthed && this.lockerState.mode === 'none' && !this.isInSafeZone(this.player.x, this.player.z)
            && Math.hypot(this.player.x - e.x, this.player.z - e.z) <= detectRange && this.hasLOS(e.x, e.z, this.player.x, this.player.z);
          const pingHostage = this.floor.hostages.find(hs => hs.state === 'following'
            && Math.hypot(hs.x - e.x, hs.z - e.z) <= detectRange && this.hasLOS(e.x, e.z, hs.x, hs.z));
          if (pingPlayer || pingHostage) {
            const tx = pingPlayer ? this.player.x : pingHostage.x;
            const tz = pingPlayer ? this.player.z : pingHostage.z;
            this.triggerRedAlert(e.label, tx, tz);
          }
        }
      }

      // Vision Cone + Staggered LOS & Corpse Discovery (0 lag spikes even with 14+ guards on mobile!)
      const effRange = e.visionRange * (this.blackoutRem > 0.05 ? 0.56 : 1.0);
      this.updateClippedVisionVisual(e, effRange);

      const needLiveLOS = e.isOverwatchSniper || e.bossEngaged || e.suspicion > 0.05 || alertActiveNow || ((this.frameCounter + (e._slotIdx || 0)) & 1) === 0;
      if (needLiveLOS) {
        e._cachedSeesPlayer = e.archetype !== 'detectorDrone' && this.checkPlayerInVision(e, effRange);
        e._cachedSeesHostage = e.archetype !== 'detectorDrone' && this.floor.hostages.some(h => h.state === 'following' && this.checkPointInVision(e, h.x, h.z, effRange));
        // During active BODY FOUND / RED ALERT, ground guards within 9.5u react sharply to sprinting players or exposed trailing hostages in LOS!
        if (alertActiveNow && e.archetype !== 'detectorDrone' && !e._cachedSeesPlayer && !e._cachedSeesHostage) {
          if (playerExposedSprint) {
            const pd = Math.hypot(this.player.x - e.x, this.player.z - e.z);
            if (pd <= 8.5 && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
              e.investigateTarget = this.floor.walkableGrid.nearestWalkable(this.player.x, this.player.z, e.radius);
              e.highAlertTimer = Math.max(e.highAlertTimer, 6.0);
              e.pauseTimer = 0;
              if (pd <= 5.2) e._cachedSeesPlayer = true;
            }
          }
          if (!e._cachedSeesHostage) {
            for (const hs of this.floor.hostages) {
              if (hs.state !== 'following') continue;
              const hd = Math.hypot(hs.x - e.x, hs.z - e.z);
              if (hd <= 8.0 && this.hasLOS(e.x, e.z, hs.x, hs.z)) {
                e.investigateTarget = this.floor.walkableGrid.nearestWalkable(hs.x, hs.z, e.radius);
                e.highAlertTimer = Math.max(e.highAlertTimer, 6.0);
                e.pauseTimer = 0;
                if (hd <= 5.5) e._cachedSeesHostage = true;
                break;
              }
            }
          }
        }
      }
      const seesPlayer = Boolean(e._cachedSeesPlayer);
      const seesHostage = Boolean(e._cachedSeesHostage);

      if (seesPlayer || seesHostage) {
        const rateMul = (e.isOverwatchSniper ? 1.85 : 1.45) * (alertActiveNow ? 1.35 : 1.0);
        e.suspicion = Math.min(1, e.suspicion + dt * rateMul * this.floor.diff.reactionMul);
        setAlertBadgeState(e.rig.alertBadge, e.suspicion > 0.65 ? 'alert' : 'suspicious');
        if (e.suspicion >= 1) {
          this.triggerRedAlert(e.label, this.player.x, this.player.z);
          e.shootCD -= dt;
          if (e.shootCD <= 0) {
            e.shootCD = e.archetype === 'bossWarden' ? 0.95 : (e.isOverwatchSniper ? 0.85 : 1.15);
            if (e.archetype === 'bossWarden') this.fireBossSpreadVolley(e, 3);
            else this.fireGuardBullet(e);
          }
        }
      } else {
        e.suspicion = Math.max(0, e.suspicion - dt * 0.45);
        if (e.suspicion <= 0.05 && !e.bossEngaged) setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0.05 ? 'suspicious' : 'none');
      }

      // Corpse Discovery staggered every 4 frames (Skipped for Fire-cremated ash & Ice-shattered enemies!)
      if (((this.frameCounter + (e._slotIdx || 0)) & 3) === 0) {
        for (const dead of this.floor.enemies) {
          if (dead.alive || dead.cremated || dead.shattered || dead.discovered) continue;
          if (this.checkPointInVision(e, dead.x, dead.z, effRange)) {
            dead.discovered = true;
            this.floorState.bodyFoundAlerts = (this.floorState.bodyFoundAlerts || 0) + 1;
            this.bodyAlertRem = this.bodyAlertMax;
            this.bodyAlertLabel = 'BODY FOUND';
            this.bodyAlertActive = true;
            this.alarmSpikeRem = 0.55; // Flash red alarm vignette brightly when a new corpse resets timer!
            const grid = this.floor.walkableGrid;
            const corpseGoal = grid.nearestWalkable(dead.x, dead.z, e.radius + 0.14);
            e.highAlertTimer = this.bodyAlertMax;
            e.pauseTimer = 0;
            e.investigateTarget = !this.isInSafeZone(corpseGoal.x, corpseGoal.z) ? corpseGoal : null;
            e.yaw = Math.atan2(-(dead.x - e.x), -(dead.z - e.z));
            // Alert nearby living guards (and aerial drones!) within 11.5u to actively investigate & sweep around the body!
            for (const ally of this.floor.enemies) {
              if (ally === e || !ally.alive || ally.stunRemaining > 0 || ally.isOverwatchSniper || ally.archetype === 'laserSniper') continue;
              if (Math.hypot(ally.x - dead.x, ally.z - dead.z) <= 11.5) {
                ally.highAlertTimer = Math.max(ally.highAlertTimer, this.bodyAlertMax);
                ally.pauseTimer = 0;
                const ang = Math.atan2(ally.z - dead.z, ally.x - dead.x);
                const sweepPt = grid.nearestWalkable(dead.x + Math.cos(ang) * 2.2, dead.z + Math.sin(ang) * 2.2, ally.radius + 0.14);
                if (!this.isInSafeZone(sweepPt.x, sweepPt.z)) ally.investigateTarget = sweepPt;
                setAlertBadgeState(ally.rig.alertBadge, 'suspicious');
              }
            }
            soundEngine.play('alarm', 0.85);
            this.cb.onBanner?.('☠️ BODY FOUND · REINFORCEMENTS IN 12s!', 1900);
          }
        }
      }

      if (e.highAlertTimer > 0) e.highAlertTimer = Math.max(0, e.highAlertTimer - dt);
      maxSusp = Math.max(maxSusp, e.suspicion);
      this.updateConeColor(e);

      // Smooth enemy limb walk animation + Scout Falcon flapping wings!
      if (movedNow) {
        e.walkPhase += dt * 9.5;
        const sw = Math.sin(e.walkPhase) * 0.52;
        e.rig.leftLeg.rotation.x = sw; e.rig.rightLeg.rotation.x = -sw;
        e.rig.leftArm.rotation.x = -sw * 0.5; e.rig.rightArm.rotation.x = sw * 0.5;
      } else {
        e.rig.leftLeg.rotation.x *= 0.8; e.rig.rightLeg.rotation.x *= 0.8;
      }
      if (e.rig.animatedWings && e.rig.animatedWings.length) {
        for (let wi = 0; wi < e.rig.animatedWings.length; wi++) {
          const w = e.rig.animatedWings[wi];
          w.mesh.rotation.z = w.side * (0.14 + Math.sin(this.floorTime * w.speed + (e._slotIdx || 0)) * 0.34);
        }
      }
      if (e.rig.glbInstance?.mixer) {
        e.rig.glbInstance.playClip(movedNow ? ['walk', 'run', 'gallop', 'fly'] : ['idle', 'survey', 'standing']);
        e.rig.glbInstance.mixer.update(dt);
      }
      if (e.rig.isArchonDome && e.rig.shieldMesh && e.rig.shieldMesh.visible) e.rig.shieldMesh.rotation.y += dt * 1.4;
      if (!bossOverride) {
        e.rig.root.position.set(e.x, e.y || 0, e.z);
        e.rig.root.rotation.y = e.yaw;
      }
    }

    this.floorState.suspicion = maxSusp;
  }

  // Meaningful BODY FOUND Timer Expiry: Spawns 1-2 Biome-Whitelisted Reinforcement Guards + Alarm Pulse + Banner!
  spawnBodyAlertReinforcements() {
    if (!this.floor || this.state !== 'PLAYING') return;
    const aliveCount = this.floor.enemies.filter(e => e.alive).length;
    const spawnCount = aliveCount >= 10 ? 1 : 2;
    const grid = this.floor.walkableGrid;
    const spawnSpots = [
      { x: -8.8, z: -11.8 },
      { x: 8.8, z: -11.8 }
    ];
    const coneColor = this.floor.biome === 'alien' ? 0x38f2ff : 0xffe566;

    for (let i = 0; i < spawnCount; i++) {
      const raw = spawnSpots[i % spawnSpots.length];
      const pt = grid.nearestWalkable(raw.x, raw.z, 0.52);
      const wp2 = grid.nearestWalkable(-raw.x * 0.5, -2.5, 0.52);
      const rig = makeEnemyRig('patrolGuard', this.floor.biome, this.floor.contract.bossStyle);
      rig.root.position.set(pt.x, 0, pt.z);
      this.floor.root.add(rig.root);

      const visionGeo = new THREE.BufferGeometry();
      const verts = new Float32Array((CONE_SEGMENTS + 2) * 3);
      const indices = [];
      for (let s = 1; s <= CONE_SEGMENTS; s++) indices.push(0, s, s + 1);
      visionGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      visionGeo.setIndex(indices);
      const baseRange = 6.8 * this.floor.diff.visionRangeMul;
      const visionMat = makeSoftSightConeMaterial(coneColor, baseRange, 0.50, 0.24);
      const visionMesh = new THREE.Mesh(visionGeo, visionMat);
      rig.root.add(visionMesh);

      const reinf = {
        id: `reinf_${this.floor.enemies.length}`,
        _slotIdx: this.floor.enemies.length,
        archetype: 'patrolGuard',
        label: `${getBiomeEnemyLabel('patrolGuard', this.floor.biome)} (Reinforcement)`,
        isOverwatchSniper: false,
        isKeycardCourier: false,
        isReinforcement: true,
        escortingHostage: null,
        x: pt.x, z: pt.z, y: 0, radius: 0.48,
        yaw: 0, baseYaw: 0,
        waypoints: [pt, wp2], wpIndex: 1, patrolPath: [],
        pauseTimer: 0, pauseBeatDur: 0,
        speed: 2.85 * this.floor.diff.patrolSpeedMul,
        sweepSpeed: 1.2 * this.floor.diff.sweepSpeedMul,
        sweepArc: 0.72,
        visionRange: baseRange, halfAngle: 0.50, hearingRange: 5.0,
        hasFrontShield: false, archonShieldActive: false,
        alive: true, health: 1, maxHealth: 1,
        suspicion: 0, stunRemaining: 0, frozenRem: 0, iceBlockMesh: null,
        burnRem: 0, burnTick: 0, ashRem: 0,
        highAlertTimer: 8.5,
        investigateTarget: this.isInSafeZone(this.player.x, this.player.z) ? wp2 : grid.nearestWalkable(this.player.x, this.player.z, 0.5),
        investigateSweepRem: 0,
        lifted: false, liftDebris: null, walkPhase: 0, sonarTimer: 2, shootCD: 0.5,
        hitStaggerRem: 0, deathAnim: null, bossPhase: null, bossPhaseTimer: 0,
        bossEscapeDest: null, bossEngaged: false,
        stuckTimer: 0, stuckCheckX: pt.x, stuckCheckZ: pt.z, watchdogYaw: 0,
        rig, visionGeo, visionMat, visionMesh, laserBeam: null
      };
      this.floor.enemies.push(reinf);
      this.updateClippedVisionVisual(reinf, baseRange, true);
      this.spawnBurst(pt.x, 1.0, pt.z, 0xff4d6d, 1.6, 0.42);
      this.spawnRipple(pt.x, pt.z, 3.6, 0xff4d6d, 0.72);
    }

    this.floorState.alerts += 1;
    this.redAlertRem = Math.max(this.redAlertRem, 6.5);
    this.damageFlashRem = Math.max(this.damageFlashRem, 0.42);
    soundEngine.play('alarm', 1.0);
    this.cameraCtrl.triggerShake(0.22);
    this.cb.onBanner?.(`🚨 LOCKDOWN · +${spawnCount} REINFORCEMENTS DEPLOYED!`, 2400);
    this.pushHUD(true);
  }

  alertHearingGuards(x, z, radius) {
    if (this.isInSafeZone(x, z)) return;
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
    if (first) {
      this.floorState.alerts += 1;
      soundEngine.play('alarm', 0.95);
      this.cb.onBanner?.(`🚨 RED ALERT · ${sourceName.toUpperCase()}`, 2200);
    }
    // Throttle floor-wide target broadcasts to once per 1.0s (eliminates 60Hz BFS + pathing storm while spotted!)
    if (!first && this.floorTime - (this.lastAlertBroadcastTime || -99) < 1.0) return;
    this.lastAlertBroadcastTime = this.floorTime;

    const safeTarget = this.isInSafeZone(tx, tz) ? null : this.floor.walkableGrid.nearestWalkable(tx, tz, 0.5);
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      if (safeTarget && !e.isOverwatchSniper) e.investigateTarget = safeTarget;
      e.highAlertTimer = this.redAlertRem;
    }
  }

  // Zero-Allocation Pooled Guard & Boss Projectiles!
  fireGuardBullet(e) {
    soundEngine.play('gunshot', 0.85);
    const dx = this.player.x - e.x, dz = this.player.z - e.z, d = Math.hypot(dx, dz) || 1;
    const spd = e.isOverwatchSniper ? 18.5 : 14.5;
    const dmg = e.isOverwatchSniper ? 24 : 18;
    const col = e.isOverwatchSniper ? 0xff2244 : 0xff3b5c;
    this.vfxPool.spawnBullet(e.x, 1.05, e.z, (dx / d) * spd, (dz / d) * spd, col, e.label, dmg, e.isOverwatchSniper ? 1.25 : 0.95);
  }

  fireBossSpreadVolley(e, count = 3) {
    soundEngine.play('gunshot', 1.0);
    const dx = this.player.x - e.x, dz = this.player.z - e.z, d = Math.hypot(dx, dz) || 1;
    const baseAng = Math.atan2(dz, dx);
    const col = this.floor.biome === 'alien' ? 0xc04dff : (this.floor.biome === 'jungle' ? 0x4cf59e : (this.floor.biome === 'industrial' ? 0xff6b26 : 0xff3b5c));
    const half = (count - 1) * 0.5;
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - half) * 0.22;
      this.vfxPool.spawnBullet(e.x, 1.15, e.z, Math.cos(ang) * 12.2, Math.sin(ang) * 12.2, col, e.label, 18, 1.25);
    }
    this.spawnBurst(e.x, 1.15, e.z, col, 1.1, 0.28);
  }

  // Telegraphed Parabolic Venom Barrage / Bomb Lob (NEVER invisible or instant damage!)
  launchBossLobBarrage(e, count = 2) {
    const biome = this.floor.biome;
    const isJungle = biome === 'jungle';
    const col = isJungle ? 0x4cf59e : (biome === 'alien' ? 0xc04dff : (biome === 'industrial' ? 0xff6b26 : 0xff3b5c));
    const offsets = count >= 3 ? [[0, 0], [-2.5, 1.4], [2.5, -1.4]] : [[0, 0], [2.4, 1.2]];
    soundEngine.play(isJungle ? 'ventWhoosh' : 'alarm', 0.65);

    for (let i = 0; i < Math.min(count, offsets.length); i++) {
      const [ox, oz] = offsets[i];
      const rawX = this.player.x + ox;
      const rawZ = Math.min(this.floor.safeZone.minZ - 1.4, this.player.z + oz);
      const safe = this.floor.walkableGrid.nearestWalkable(rawX, rawZ, 0.6);
      const radius = isJungle ? 2.05 : 2.25;
      const slot = this.vfxPool.acquireBossHazard(isJungle ? 'venomLob' : 'bombLob', safe.x, safe.z, col, radius);
      this.bossHazards.push({
        kind: isJungle ? 'venomLob' : 'bombLob',
        phase: 'telegraph',
        sx: e.x, sz: e.z,
        x: safe.x, z: safe.z,
        r: radius,
        telegraphDur: 1.05,
        telegraphRem: 1.05,
        gasRem: 4.4,
        tick: 0.35,
        color: col,
        poolSlot: slot,
        source: e.label
      });
    }
    this.cb.onBanner?.(isJungle ? '☣️ VENOM SPORES INCOMING · DODGE!' : '💣 BOMBS INCOMING · DODGE!', 1300);
  }

  // Legacy wrapper redirected cleanly into telegraphed lob so NO untelegraphed puddle can ever spawn!
  spawnBossHazard(e, tx, tz) {
    this.launchBossLobBarrage(e, 2);
  }

  updateBossHazards(dt) {
    for (const h of this.bossHazards) {
      const slot = h.poolSlot;
      if (h.phase === 'telegraph') {
        h.telegraphRem -= dt;
        const u = Math.max(0, Math.min(1, 1 - h.telegraphRem / (h.telegraphDur || 1.05)));
        // Parabolic 3D globe arc from Boss -> target ground spot (local coords relative to slot.group at (h.x, 0.02, h.z))
        const lx = (h.sx - h.x) * (1 - u);
        const lz = (h.sz - h.z) * (1 - u);
        const ly = 1.35 * (1 - u) + Math.sin(u * Math.PI) * 3.1 + 0.18;
        if (slot?.orb) {
          slot.orb.visible = true;
          slot.orb.position.set(lx, ly, lz);
          slot.orb.rotation.y += dt * 7;
          slot.orb.scale.setScalar(0.85 + u * 0.35);
        }
        // Expanding inner telegraph fill decal (exact 1.0s warning before impact!)
        if (slot?.warnFill) {
          const s = (0.18 + 0.82 * u) * h.r;
          slot.warnFill.scale.set(s, s, 1);
          slot.warnFillMat.opacity = 0.16 + 0.24 * u;
        }
        if (h.telegraphRem <= 0) {
          if (slot?.orb) slot.orb.visible = false;
          if (slot?.warnGroup) slot.warnGroup.visible = false;
          this.spawnBurst(h.x, 0.55, h.z, h.color, 1.8, 0.38);

          if (h.kind === 'venomLob') {
            // Burst into visible rising 3D toxic gas cloud puddle!
            h.phase = 'gas';
            h.tick = 0.28;
            if (slot?.gasGroup) slot.gasGroup.visible = true;
            soundEngine.play('ashHiss', 0.72);
          } else {
            // Detonate bomb cleanly after full 1.05s visual arc + ground warning
            h.done = true;
            this.vfxPool.releaseBossHazard(slot);
            soundEngine.play('fireLash', 0.95);
            this.cameraCtrl.triggerShake(0.28);
            this.spawnRipple(h.x, h.z, h.r + 0.5, h.color, 0.78);
            this.spawnScorchDecal(h.x, h.z, 1.35, 0x1a1414);
            if (this.lockerState.mode === 'none' && !this.isInSafeZone(this.player.x, this.player.z) && Math.hypot(this.player.x - h.x, this.player.z - h.z) <= h.r) {
              this.applyPlayerDamage(22, h.source);
            }
          }
        }
      } else if (h.phase === 'gas') {
        h.gasRem -= dt;
        h.tick -= dt;
        const fade = Math.min(1, h.gasRem / 0.8);
        if (slot?.gasGroup) {
          slot.gasGroup.rotation.y += dt * 0.9;
          slot.puddleMat.opacity = 0.22 * fade;
          slot.puffMat.opacity = 0.34 * fade;
          for (let i = 0; i < slot.puffs.length; i++) {
            const pf = slot.puffs[i];
            const cycle = ((this.floorTime * 1.15 + pf.phase) % 1.0);
            const rOff = (0.35 + cycle * 0.55) * (h.r * 0.52);
            pf.mesh.position.set(
              Math.cos(pf.angle + cycle * 0.8) * rOff,
              0.24 + cycle * 1.25,
              Math.sin(pf.angle + cycle * 0.8) * rOff
            );
            pf.mesh.scale.setScalar((0.65 + Math.sin(cycle * Math.PI) * 0.55) * fade);
          }
        }
        if (h.tick <= 0) {
          h.tick = 0.85;
          if (this.lockerState.mode === 'none' && !this.isInSafeZone(this.player.x, this.player.z) && Math.hypot(this.player.x - h.x, this.player.z - h.z) <= h.r) {
            this.applyPlayerDamage(11, `${h.source} Venom`);
          }
        }
        if (h.gasRem <= 0) {
          h.done = true;
          this.vfxPool.releaseBossHazard(slot);
        }
      }
    }
    this.bossHazards = this.bossHazards.filter(h => !h.done);
  }

  applyPlayerDamage(amount, source) {
    if (!this.run || this.state !== 'PLAYING') return;
    if (this.isInSafeZone(this.player.x, this.player.z)) return;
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
    this.spawnCombatPopup(this.player.x, 1.85, this.player.z, `-${Math.round(amount)}`, '#ff4d6d');

    // Brief 0.65s hit-stop + knockdown slump fade before displaying AGENT DOWNED modal!
    if (this.run.hp <= 0) {
      this.vfxPool.hideBossLane();
      this.dyingAnim = { timer: 0, dur: 0.65, source };
      this.setPlayState('DYING');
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
      const remRelays = Math.max(0, 2 - (this.missionCtrl?.relaysDisabled || 0));
      this.cb.onBanner?.(`⚡ DISABLE ${remRelays} MORE RELAY${remRelays === 1 ? '' : 'S'} TO BREAK SHIELD!`, 1600);
      return;
    }
    e.health -= 1;
    e.hitStaggerRem = 0.25;
    if (e.archetype === 'bossWarden') this.floorState.bossHp = Math.max(0, e.health);

    if (e.health <= 0) {
      this.eliminateEnemy(e, style);
    } else {
      soundEngine.play('strike', 0.9);
      this.spawnBurst(e.x, 1.0, e.z, 0xffd647, 1.3, 0.35);
      this.spawnCombatPopup(e.x, 1.95, e.z, 'HIT!', '#ffd647');
      e.yaw = Math.atan2(-(this.player.x - e.x), -(this.player.z - e.z));
      e.suspicion = 1.0;
      e.highAlertTimer = 10.0;
      e.investigateTarget = { x: this.player.x, z: this.player.z };
      setAlertBadgeState(e.rig.alertBadge, 'alert');

      // Multi-Phase Boss Loop: Hit Stagger -> Escape Smoke Reposition -> Telegraphed Retaliation!
      if (e.archetype === 'bossWarden') {
        e.bossEngaged = true;
        e.bossPhase = 'stagger';
        e.bossPhaseTimer = 0.30;
        this.triggerRedAlert(this.floorState.bossName, this.player.x, this.player.z);
        this.cb.onBanner?.(`💨 ${this.floorState.bossName.toUpperCase()} VANISHING IN SMOKE! (${e.health}/${e.maxHealth} HP)`, 1600);
      }
    }
  }

  eliminateEnemy(e, style = 'melee') {
    e.alive = false;
    if (e.visionMesh) e.visionMesh.visible = false;
    if (e.laserBeam) e.laserBeam.visible = false;
    setAlertBadgeState(e.rig.alertBadge, 'none');

    // If this guard was escorting a recaptured hostage back to their cell, free them immediately!
    if (e.escortingHostage) {
      const h = e.escortingHostage;
      h.captor = null;
      if (h.state === 'recaptured') {
        h.state = 'following';
        this.cb.onBanner?.('🏃 HOSTAGE RE-FREED! ESCORT TO LIFT!', 1800);
      }
      e.escortingHostage = null;
    }

    const stat = ENEMY_STATS[e.archetype] || ENEMY_STATS.patrolGuard;
    this.run.kos += 1;
    this.floorState.kos += 1;
    this.run.combo = Math.min(this.run.comboMax, this.run.combo + 0.5);
    this.run.comboTimer = this.hasPerk('comboMaster') ? 7.5 : 4.5;
    this.run.maxCombo = Math.max(this.run.maxCombo, this.run.combo);
    const cashVal = Math.round(stat.cash * this.run.combo * (this.hasPerk('coinMagnet') ? 1.2 : 1.0));
    this.run.xp += stat.xp;
    this.spawnCashOrbs(e.x, e.z, cashVal, e.archetype === 'bossWarden' ? 6 : 2);
    this.spawnCombatPopup(e.x, 1.95, e.z, `KO! +$${cashVal}`, style === 'fire' ? '#ff7b3b' : (style === 'shatter' ? '#7dd3fc' : '#4cf5a6'));

    // Reward stealth melee KOs by shaving 2.2s off Elemental Charge recharge!
    if ((style === 'melee' || style === 'katana' || style === 'daggers' || style === 'staff' || style === 'kunai') && this.skillCharges < this.skillMaxCharges) {
      this.skillRechargeRem = Math.max(0.05, this.skillRechargeRem - 2.2);
    }

    if (e.isKeycardCourier) {
      this.missionCtrl.onCourierEliminated(e);
    } else if (e.archetype === 'vipTarget') {
      this.missionCtrl.vipsEliminated += 1;
      this.cb.onBanner?.('🎯 VIP ELIMINATED! BOARD LIFT!', 2100);
    } else if (e.archetype === 'bossWarden') {
      this.floorState.bossDefeated = true;
      this.cb.onBanner?.(`🏆 ${this.floorState.bossName.toUpperCase()} DEFEATED!`, 2400);
    } else if (e.isOverwatchSniper) {
      this.cb.onBanner?.('🎯 OVERWATCH SNIPER NEUTRALIZED!', 1600);
    }

    // Directional Knockback + Ballistic Launch-Tumble KO Physics (NEVER snaps instantly flat!)
    if (style === 'shatter') {
      e.shattered = true;
      e.rig.root.visible = false;
    } else {
      if (style === 'fire') {
        e.ashRem = 2.0; // Cremates AFTER the launch-tumble settles!
        soundEngine.play('ashHiss', 0.85);
      }
      const wpn = this.loadout.weapon;
      let kx = e.x - this.player.x;
      let kz = e.z - this.player.z;
      const kd = Math.hypot(kx, kz);
      if (kd < 0.05) { kx = -Math.sin(this.player.yaw); kz = -Math.cos(this.player.yaw); }
      else { kx /= kd; kz /= kd; }

      const isHeavy = style === 'staff' || style === 'fire' || style === 'thunder';
      const launchPower = isHeavy ? Math.max(7.2, wpn.launchPower || 7.2) : (wpn.launchPower || 6.0);
      const launchUp = isHeavy ? Math.max(5.4, wpn.launchUp || 5.4) : (wpn.launchUp || 4.4);
      const fallYaw = Math.atan2(-kx, -kz);

      e.deathAnim = {
        t: 0,
        dur: style === 'magnetic' ? 0.44 : 0.72,
        style,
        pose: Math.floor(Math.random() * 3),
        vx: kx * launchPower,
        vy: launchUp,
        vz: kz * launchPower,
        y: 0.14,
        bounces: 0,
        wallHit: false,
        airSpin: (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 1.4),
        startYaw: e.yaw,
        fallYaw,
        dustSpawned: false,
        done: false
      };
    }
  }

  checkExitLift(dt) {
    const done = this.missionCtrl.isObjectiveComplete();
    const lift = this.floor.exitLift;
    if (done && !this.exitUnlocked) {
      this.exitUnlocked = true;
      lift.sign.material = liftHeaderMaterial(true);
      // Drop any active lasers blocking the unlocked EXIT LIFT!
      for (const l of this.floor.lasers) {
        if (l.blocksExit) {
          l.disabled = true;
          l.active = false;
          if (l.beam) l.beam.visible = false;
        }
      }
      soundEngine.play('elevatorDoor', 0.9);
      this.cb.onBanner?.('▲ EXIT LIFT OPEN · BOARD TO EXTRACT!', 2000);
    }
    if (this.exitUnlocked) {
      lift.leftDoor.position.x += (-1.22 - lift.leftDoor.position.x) * Math.min(1, dt * 6);
      lift.rightDoor.position.x += (1.22 - lift.rightDoor.position.x) * Math.min(1, dt * 6);
      if (!this.transitioning && this.lockerState.mode === 'none' && this.ventAnim.mode === 'none' && Math.hypot(this.player.x - this.floor.exit.x, this.player.z - this.floor.exit.z) <= 1.72) {
        this.transitioning = true;
        // Immediately cancel and hide BODY FOUND / RED ALERT overlays & timers on lift boarding!
        this.clearActiveAlerts();
        this.setPlayState('EXITING');
        this.pushHUD(true);
        // Gently align camera straight-on in front of the lift cabin on boarding!
        this.cameraCtrl.recenter();
        const bounds = lift.cabinBounds;
        const following = this.floor.hostages.filter(h => h.state === 'following');
        const boardedHostages = following.map((h, idx) => {
          const xOff = following.length === 1 ? 0.58 : (idx === 0 ? -0.62 : 0.62);
          const dest = this.clampToCabinBounds(this.floor.exit.x + xOff, this.floor.exit.z - 1.15, bounds);
          return { h, startX: h.x, startZ: h.z, destX: dest.x, destZ: dest.z };
        });
        const playerDest = this.clampToCabinBounds(
          this.floor.exit.x + (following.length === 1 ? -0.35 : 0),
          this.floor.exit.z - 0.72,
          bounds
        );
        this.exitAnim = {
          timer: 0,
          startX: this.player.x,
          startZ: this.player.z,
          cabinX: playerDest.x,
          cabinZ: playerDest.z,
          boardedHostages,
          doorSoundPlayed: false,
          shopShown: false
        };
      }
    }
  }

  // =========================================================================
  // VISION RAYCASTING, POOLED VFX & HUD TELEMETRY
  // =========================================================================

  raycastSolidWalls(ox, oz, dx, dz, maxDist) {
    let best = maxDist;
    const walls = this.visionWalls || this.floor.walls;
    const pad = 0.06;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.active === false || (!w.blocksVision && !w.isSolidWall)) continue;
      const minX = w.minX - pad, maxX = w.maxX + pad;
      const minZ = w.minZ - pad, maxZ = w.maxZ + pad;
      let tmin = 0, tmax = best;
      if (Math.abs(dx) < 1e-6) { if (ox < minX || ox > maxX) continue; }
      else {
        let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      if (Math.abs(dz) < 1e-6) { if (oz < minZ || oz > maxZ) continue; }
      else {
        let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) continue;
      }
      if (tmax > 0 && tmin < best) {
        best = tmin <= 1e-4 ? 0 : tmin;
        if (best <= 0) return 0;
      }
    }
    return best;
  }

  updateClippedVisionVisual(e, effRange, force = false) {
    // Sniper laser beams MUST update every frame with ZERO stagger so sweeping beams NEVER poke through walls!
    if (e.laserBeam) {
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
      const hit = this.raycastSolidWalls(e.x, e.z, fx, fz, effRange);
      const visLen = Math.max(0.15, hit - 0.06);
      e.laserBeam.scale.set(1, visLen, 1);
      e.laserBeam.position.set(0, 1.0, -visLen / 2);
      e._coneX = e.x; e._coneZ = e.z; e._coneYaw = e.yaw; e._coneRange = effRange;
      return;
    }

    // Skip expensive cone raycasts & GPU vertex buffer uploads when enemy pose hasn't meaningfully changed!
    if (!force && e._coneX !== undefined) {
      const moved = Math.abs(e.x - e._coneX) + Math.abs(e.z - e._coneZ);
      const turned = Math.abs(e.yaw - e._coneYaw);
      const ranged = Math.abs(effRange - e._coneRange);
      if (moved < 0.035 && turned < 0.018 && ranged < 0.06) return;
      // On mobile, stagger moving guard vision-cone rebuilds across 3 frames (~20Hz smooth cones, 67% less CPU/GPU traffic on Red Alert!)
      if (this.isMobile && ranged < 0.06 && ((this.frameCounter + (e._slotIdx || 0)) % 3) !== 0) return;
    }
    e._coneX = e.x;
    e._coneZ = e.z;
    e._coneYaw = e.yaw;
    e._coneRange = effRange;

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
    const hit = this.raycastSolidWalls(e.x, e.z, dx / d, dz / d, range);
    return d <= hit - 0.04;
  }

  checkPlayerInVision(e, range) {
    if (this.isStealthed || this.lockerState.mode !== 'none' || this.ventAnim.mode !== 'none') return false;
    return this.checkPointInVision(e, this.player.x, this.player.z, range);
  }

  updateConeColor(e) {
    if (!e.visionMat?.uniforms?.uColor) return;
    const colHex = (e.suspicion > 0.65 || this.redAlertRem > 0.05)
      ? 0xff3b5c
      : ((e.suspicion > 0.15 || e.highAlertTimer > 0.05 || this.bodyAlertRem > 0.05) ? 0xff9f43 : (this.floor.biome === 'alien' ? 0x38f2ff : 0xffe566));
    if (e._coneColorHex !== colHex) {
      e._coneColorHex = colHex;
      e.visionMat.uniforms.uColor.value.setHex(colHex);
    }
  }

  spawnCashOrbs(cx, cz, total, count) {
    this.vfxPool.spawnCashOrbs(cx, cz, total, count, this.floor?.walkableGrid);
  }

  // Zero-Allocation Pooled Bursts, Slash Arcs & Animated Shader Ripples!
  spawnBurst(x, y, z, color, radius = 1.0, dur = 0.36) {
    const count = this.isMobile ? (radius > 1.8 ? 4 : 3) : (radius > 1.8 ? 8 : 5);
    this.vfxPool.spawnBurst(x, y, z, color, radius, dur, count);
  }

  spawnSlashArc(x, z, yaw, color, scale = 1.4) {
    this.vfxPool.spawnSlashArc(x, z, yaw, color, scale);
  }

  spawnRipple(x, z, maxR, color, opacity = 0.72) {
    this.vfxPool.spawnRipple(x, z, maxR, color, opacity, 0.65);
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
    return this.raycastSolidWalls(ax, az, dx / dist, dz / dist, dist) >= dist - 0.04;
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

  // Zero-alloc 60fps screen-space projection for crisp GPU-composited DOM world labels
  computeProjectedWorldLabels() {
    const f = this.floor;
    if (!f || !this.cameraCtrl?.camera) return [];
    if (!this._projVec) this._projVec = new THREE.Vector3();
    const cam = this.cameraCtrl.camera;
    const w = this._canvasRect?.width || window.innerWidth || 390;
    const h = this._canvasRect?.height || window.innerHeight || 844;
    const topGuard = (this.floorState?.bossMaxHp > 0 && this.floorState?.bossHp > 0) ? 136 : 108;
    const botGuard = h - 134;
    const out = this._worldLabelsOut;
    out.length = 0;

    const push = (wx, wy, wz, text, tone, maxDist = 13.5, alwaysShow = false) => {
      if (out.length >= 10) return;
      const dist = Math.hypot(wx - this.player.x, wz - this.player.z);
      if (!alwaysShow && dist > maxDist) return;
      this._projVec.set(wx, wy, wz).project(cam);
      if (this._projVec.z < -1 || this._projVec.z > 1) return;
      const rawX = (this._projVec.x * 0.5 + 0.5) * w;
      const rawY = (-this._projVec.y * 0.5 + 0.5) * h;
      if (rawX < -20 || rawX > w + 20 || rawY < topGuard - 20 || rawY > botGuard + 18) return;
      const isDot = tone === 'escort-dot';
      const padX = isDot ? 22 : 62;
      const sx = Math.max(padX, Math.min(w - padX, rawX));
      let sy = Math.max(topGuard, Math.min(botGuard, rawY));
      // Exclude bottom-left HOLD AIM skill button zone and bottom-right CUT FUSE / RECENTER zone!
      if (sx < 126 && sy > h - 156) sy = h - 156;
      if (sx > w - 144 && sy > h - 148) sy = h - 148;
      // Collapse/skip overlapping labels (tiny escort dots use tight 22px spacing so multiple captives never stack text!)
      const minDx = isDot ? 22 : 86;
      const minDy = isDot ? 20 : 24;
      for (let i = 0; i < out.length; i++) {
        if (Math.abs(out[i].x - sx) < minDx && Math.abs(out[i].y - sy) < minDy) return;
      }
      out.push({ x: Math.round(sx), y: Math.round(sy), text, tone });
    };

    // Priority order: Objectives / Exit -> Couriers / Hostages -> Terminals -> Notes -> Active Breakers -> Color-Coded Vents
    if (this.floorState.inSafeZone && f.entryDoor) {
      push(f.entryDoor.x, 2.7, f.entryDoor.z, '🛡️ SAFE FOYER', 'safe', 12, true);
    }

    if (f.exitLift) {
      // Single merged EXIT LIFT · OPEN badge (zero duplicate EXTRACT OPEN text!)
      push(f.exit.x, 3.05, f.exit.z, this.exitUnlocked ? '▲ EXIT LIFT · OPEN' : '🔒 EXIT LIFT', this.exitUnlocked ? 'done' : 'cyan', 14.5, this.exitUnlocked);
    }

    for (const a of f.artifacts) {
      if (a.stolen) continue;
      push(a.x, 2.4, a.z, f.biome === 'alien' ? '⭐ STAR CORE' : '💎 INTEL', 'gold', 14.5);
    }

    for (const hs of f.hostages) {
      if (hs.state === 'extracted') continue;
      if (hs.state === 'following') {
        // Tiny compact checkmark dot per escorted captive (zero overlapping stacked "ESCORTING" pills!)
        push(hs.x, 2.02, hs.z, '✓', 'escort-dot', 14.5);
      } else {
        const tag = hs.domTag || (f.biome === 'alien' ? '🛸 FREE CREW' : '🆘 RESCUE');
        push(hs.x, 2.1, hs.z, tag, 'warn', 13.5);
      }
    }

    for (const e of f.enemies) {
      if (e.alive && e.isKeycardCourier) {
        push(e.x, 2.25, e.z, '🔑 COURIER', 'gold', 13.5);
      }
    }

    for (const t of f.terminals) {
      if (t.hacked) continue;
      const tag = t.domTag || (t.isRelay ? '⚡ POWER RELAY' : (t.isOverwatchKillSwitch ? '📡 JAMMER' : (t.requiresKeycard ? '📡 MAINFRAME' : (t.miniGame === 'keypad' ? '🔐 KEYPAD' : (t.miniGame === 'conduit' ? '🛸 CONDUIT' : '📡 TERMINAL')))));
      push(t.x, 2.2, t.z, tag, t.requiresKeycard ? 'gold' : (t.isRelay ? 'violet' : (t.isOverwatchKillSwitch ? 'warn' : 'cyan')), 14.0);
    }

    for (const n of f.passcodeNotes) {
      if (n.discovered) continue;
      // Tighter offset over the physical note stand; hidden once inspected!
      push(n.x, 1.42, n.z, `🔑 PIN ${n.code4}`, 'gold', 10.5);
    }

    for (const fb of f.fuseBoxes) {
      if (fb.cooldown > 0 || fb.disabledByMainframe) continue;
      push(fb.x, 1.95, fb.z, '✂️ BREAKER BOX', 'gold', 10.5);
    }

    for (const v of f.vents) {
      const code = v.pairCode || 'A';
      push(v.x, 1.48, v.z, v.isWarp ? `WARP ${code}` : `VENT ${code}`, v.pairTone || 'vent-a', 11.5);
    }

    return out;
  }

  pushHUD(force) {
    if (!this.run || !this.floor) return;
    let guardsRemaining = 0;
    let reinforcementsAlive = 0;
    const enemies = this.floor.enemies;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].alive) {
        guardsRemaining += 1;
        if (enemies[i].isReinforcement) reinforcementsAlive += 1;
      }
    }
    this.cb.onHUD?.({
      state: this.state,
      inputLocked: this.inputLocked,
      floorHeader: `FLOOR ${this.run.floorIndex}/${this.run.totalFloors} - ${this.floor.zone.name}`,
      floorShort: `F${this.run.floorIndex}/${this.run.totalFloors}`,
      zoneName: this.floor.zone.name,
      contractName: this.floor.contract.name,
      cash: this.run.cash,
      guardsRemaining,
      reinforcementsAlive,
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
      hacksDone: this.missionCtrl.hacksDone,
      artifactsCollected: this.missionCtrl.artifactsCollected,
      relaysDisabled: this.missionCtrl.relaysDisabled,
      overwatchDisabled: this.missionCtrl.overwatchDisabled,
      snipersRemaining: this.missionCtrl.snipersRemaining,
      hasCourierKeycard: this.missionCtrl.hasCourierKeycard,
      element: this.loadout.element,
      weapon: this.loadout.weapon,
      weaponCDRem: this.weaponCD,
      skillRem: this.skillCDRem,
      skillTotal: this.skillCDTotal,
      skillCharges: this.skillCharges,
      skillMaxCharges: this.skillMaxCharges,
      skillRechargeRem: this.skillRechargeRem,
      skillAiming: this.skillAim.active,
      skillCancelled: this.skillAim.cancelled,
      suspicion: this.floorState.suspicion,
      redAlertRem: this.redAlertRem,
      bodyAlertRem: this.bodyAlertRem,
      bodyAlertMax: this.bodyAlertMax,
      bodyAlertLabel: this.bodyAlertLabel,
      alarmSpikeRem: this.alarmSpikeRem,
      damageFlashRem: this.damageFlashRem,
      isHacking: this.floorState.isHacking,
      hackProgress: this.floorState.hackProgress,
      interactLabel: this.floorState.interactLabel,
      lockerInside: this.lockerState.mode === 'inside',
      inBush: this.floorState.inBush,
      inSafeZone: this.floorState.inSafeZone,
      nearbyInteractPrompt: this.nearbyInteractPrompt,
      nearbyFuseBox: Boolean(this.nearbyFuseBox),
      lowGrav: this.player.lowGrav,
      bossHp: this.floorState.bossHp,
      bossMaxHp: this.floorState.bossMaxHp,
      bossName: this.floorState.bossName,
      blackoutRem: this.blackoutRem,
      playerMoveSeconds: this.playerMoveSeconds
    }, force);
  }
}
