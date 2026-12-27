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

    this.phase = 'idle';
    this.floor = null;
    this.ninja = null;
    this.loadout = null;
    this.player = { x: 0, z: 0, yaw: 0, walkPhase: 0 };
    this.input = { dx: 0, dy: 0, held: false, wasHeld: false };

    this.vfx = [];
    this.shards = [];
    this.cashOrbs = [];
    this.run = null;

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

  startNewContract(loadout) {
    this.loadout = loadout;
    this.run = {
      seed: Math.floor(Math.random() * 99999) + 1,
      floorIndex: 1,
      totalFloors: 5,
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
      floorsCleared: 0
    };
    this.loadFloor(1);
    this.phase = 'playing';
    this.pushHUD(true);
  }

  selectPerkAndAdvance(perkId) {
    if (!this.run) return;
    this.run.perks.push(perkId);
    if (perkId === 'comboMaster') this.run.comboMax = 9.0;
    this.run.floorIndex += 1;
    this.loadFloor(this.run.floorIndex);
    this.phase = 'playing';
    const perkObj = PERKS.find(p => p.id === perkId);
    if (perkObj) this.cb.onBanner?.(`PERK: ${perkObj.title.toUpperCase()}`);
    this.pushHUD(true);
  }

  loadFloor(index) {
    this.floorContainer.clear();
    this.vfxContainer.clear();
    this.vfx = [];
    this.shards = [];
    this.cashOrbs = [];

    this.floor = generateFloor(index, this.run.seed + index * 31);
    this.floorContainer.add(this.floor.root);

    this.ninja = makeNinjaRig(this.loadout);
    const cleanSpawn = this.pushOutOfWalls(this.floor.spawn.x, this.floor.spawn.z, PLAYER_RADIUS);
    this.player = { x: cleanSpawn.x, z: cleanSpawn.z, yaw: 0, walkPhase: 0 };
    this.ninja.root.position.set(this.player.x, 0, this.player.z);
    this.floorContainer.add(this.ninja.root);

    this.ambientLight.intensity = 1.15;
    this.hemiLight.intensity = 1.05;
    this.sunLight.intensity = 1.85;

    this.cameraCtrl.configureForFloor(this.player, this.floor.width * 0.5, this.floor.depth * 0.5);

    this.floorTime = 0;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashDuration = 0.17;
    this.dashStart = { x: 0, z: 0 };
    this.dashEnd = { x: 0, z: 0 };
    this.dashTarget = null;
    this.autoStrikeCD = 0;
    this.ventCD = 0;
    this.smokeCD = 0;
    this.smokePos = null;
    this.smokeRem = 0;
    this.invisRem = 0;
    this.blackoutRem = 0;
    this.footstepTimer = 0;
    this.trailTimer = 0;
    this.hackTickTimer = 0;
    this.exitUnlocked = false;
    this.transitioning = false;
    this.input.wasHeld = false;

    const baseCD = this.loadout.elementStats?.cooldown || this.loadout.element.cooldown;
    this.skillCDTotal = baseCD * (this.hasPerk('quickCooldown') ? 0.75 : 1.0);
    this.skillCDRem = 0;

    this.floorState = {
      kos: 0,
      hacks: 0,
      bossDefeated: false,
      alerts: 0,
      suspicion: 0,
      isHiding: true,
      inHideLocker: false,
      isHacking: false,
      hackProgress: 0,
      bossHp: 0,
      bossMaxHp: 0,
      highAlertActive: false
    };
    const boss = this.floor.enemies.find(e => e.archetype === 'bossWarden');
    if (boss) {
      this.floorState.bossHp = boss.health;
      this.floorState.bossMaxHp = boss.maxHealth;
    }

    for (const e of this.floor.enemies) {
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
    if (obj.type === 'elimination') return fs.kos >= obj.targetKOs;
    if (obj.type === 'dataHeist') return fs.hacks >= obj.targetHacks;
    if (obj.type === 'hybrid') return fs.kos >= obj.targetKOs && fs.hacks >= obj.targetHacks;
    if (obj.type === 'boss') return fs.bossDefeated;
    return false;
  }

  get objectiveText() {
    if (!this.floor) return '';
    if (this.isObjectiveComplete) return 'GOAL: TAKE EXIT LIFT';
    const obj = this.floor.objective;
    const fs = this.floorState;
    if (obj.type === 'elimination') return `GOAL: KO ${Math.min(fs.kos, obj.targetKOs)}/${obj.targetKOs}`;
    if (obj.type === 'dataHeist') return `GOAL: HACK ${Math.min(fs.hacks, obj.targetHacks)}/${obj.targetHacks}`;
    if (obj.type === 'hybrid') return `GOAL: KO ${Math.min(fs.kos, obj.targetKOs)}/${obj.targetKOs} · HACK ${Math.min(fs.hacks, obj.targetHacks)}/${obj.targetHacks}`;
    return 'GOAL: DEFEAT WARDEN';
  }

  get isStealthed() {
    if (this.invisRem > 0.01) return true;
    if (this.smokePos && this.smokeRem > 0.01) {
      if (Math.hypot(this.player.x - this.smokePos.x, this.player.z - this.smokePos.z) <= 1.85) return true;
    }
    return false;
  }

  // MARK: - Active Elemental Skill (Upgraded Lv 1–5 Scaling!)

  triggerActiveSkill() {
    if (this.phase !== 'playing' || this.transitioning || this.skillCDRem > 0.01 || !this.floor) return;
    const elem = this.loadout.element;
    const es = this.loadout.elementStats;
    this.skillCDTotal = (es?.cooldown || elem.cooldown) * (this.hasPerk('quickCooldown') ? 0.75 : 1.0);
    this.skillCDRem = this.skillCDTotal;

    if (elem.id === 'fire') this.doFireDash(es);
    else if (elem.id === 'water') this.doMistVeil(es);
    else if (elem.id === 'ice') this.doFrostKunai(es);
    else if (elem.id === 'thunder') this.doArcBlink(es);
  }

  doFireDash(es) {
    soundEngine.play('fireDash');
    this.cameraCtrl.triggerShake(0.25);
    const fx = -Math.sin(this.player.yaw);
    const fz = -Math.cos(this.player.yaw);
    const range = es?.dashRange || 5.4;
    const scorchR = es?.scorchRadius || 1.65;
    const dest = this.safeDashDestination(this.player.x, this.player.z, this.player.x + fx * range, this.player.z + fz * range, PLAYER_RADIUS);

    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      this.spawnBurst(
        this.player.x + (dest.x - this.player.x) * t,
        0.7,
        this.player.z + (dest.z - this.player.z) * t,
        0xff6b38, 0.46, 0.38
      );
    }
    // Fire Dash also smashes vases in its path!
    for (const b of this.floor.breakables) {
      if (!b.broken && this.distPointSeg(b.x, b.z, this.player.x, this.player.z, dest.x, dest.z) < 0.95) {
        this.shatterBreakable(b);
      }
    }
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      if (this.distPointSeg(e.x, e.z, this.player.x, this.player.z, dest.x, dest.z) < scorchR) {
        if (e.archetype === 'bossWarden') {
          e.stunRemaining = Math.max(e.stunRemaining, 2.0);
          e.burnRemaining = es?.burnDuration || 4.0;
        }
        this.damageEnemy(e);
      }
    }
    this.dashStart = { x: this.player.x, z: this.player.z };
    this.dashEnd = dest;
    this.dashDuration = 0.16;
    this.dashTimer = 0;
    this.isDashing = true;
    this.dashTarget = null;
    this.cb.onBanner?.(`🔥 FIRE DASH LV.${es?.level || 1}!`);
  }

  doMistVeil(es) {
    soundEngine.play('mistVeil');
    const dur = es?.veilDuration || 3.5;
    this.invisRem = dur;
    this.setNinjaOpacity(0.30);
    this.spawnBurst(this.player.x, 0.7, this.player.z, 0x3dc7f5, 1.35, 0.45);
    this.cb.onBanner?.(`💧 MIST VEIL · ${dur.toFixed(1)}s`);
  }

  doFrostKunai(es) {
    soundEngine.play('frostKunai');
    const fx = -Math.sin(this.player.yaw);
    const fz = -Math.cos(this.player.yaw);
    const stunDur = es?.stunDuration || 4.5;
    const aoeR = es?.aoeRadius || 0;

    let best = null, bestScore = Infinity;
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.player.x, dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > 13.0 || !this.hasLOS(this.player.x, this.player.z, e.x, e.z)) continue;
      const align = (dx / d) * fx + (dz / d) * fz;
      if (align > -0.15) {
        const s = d - align * 3.5;
        if (s < bestScore) { bestScore = s; best = e; }
      }
    }
    let ex = this.player.x + fx * 9.5, ez = this.player.z + fz * 9.5;
    if (best) {
      ex = best.x; ez = best.z;
      best.stunRemaining = Math.max(best.stunRemaining, stunDur);
      best.chillRemaining = stunDur + 2.0;
      setAlertBadgeState(best.rig.alertBadge, 'stunned');
      this.spawnBurst(ex, 0.9, ez, 0x8fe6ff, 1.2, 0.55);

      // Lv 3+ Frost Nova AoE!
      if (aoeR > 0.1) {
        this.spawnRipple(ex, ez, aoeR, 0x8fe6ff);
        for (const o of this.floor.enemies) {
          if (o.alive && o.id !== best.id && Math.hypot(o.x - ex, o.z - ez) <= aoeR) {
            o.stunRemaining = Math.max(o.stunRemaining, stunDur * 0.75);
            o.chillRemaining = stunDur + 1.5;
            setAlertBadgeState(o.rig.alertBadge, 'stunned');
          }
        }
        this.cb.onBanner?.('❄️ FROST NOVA STUN!');
      } else {
        this.cb.onBanner?.('❄️ FROST STUN!');
      }
    }
    this.spawnStreak(this.player.x, 0.9, this.player.z, ex, 0.9, ez, 0x8fe6ff);
  }

  doArcBlink(es) {
    soundEngine.play('arcBlink');
    this.cameraCtrl.triggerShake(0.24);
    const fx = -Math.sin(this.player.yaw);
    const fz = -Math.cos(this.player.yaw);
    const blinkR = es?.blinkRange || 6.6;
    const chainR = es?.chainRadius || 4.8;
    const stunDur = es?.stunDuration || 3.0;

    let destX = this.player.x, destZ = this.player.z, snapped = false;
    let bestDist = blinkR + 0.8;
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.player.x, e.z - this.player.z);
      if (d < bestDist && d > 1.2) {
        const bx = e.x + Math.sin(e.yaw) * 1.25;
        const bz = e.z + Math.cos(e.yaw) * 1.25;
        if (!this.isWallBlocked(bx, bz, PLAYER_RADIUS)) {
          bestDist = d; destX = bx; destZ = bz; snapped = true;
        }
      }
    }
    if (!snapped) {
      const safe = this.safeDashDestination(this.player.x, this.player.z, this.player.x + fx * blinkR, this.player.z + fz * blinkR, PLAYER_RADIUS);
      destX = safe.x; destZ = safe.z;
    }
    const clean = this.pushOutOfWalls(destX, destZ, PLAYER_RADIUS);
    this.spawnStreak(this.player.x, 0.85, this.player.z, clean.x, 0.85, clean.z, 0xfad63d);
    this.player.x = clean.x; this.player.z = clean.z;
    this.ninja.root.position.set(clean.x, 0, clean.z);
    this.spawnBurst(clean.x, 0.8, clean.z, 0xfad63d, 1.6, 0.4);
    this.triggerThunderChain(clean.x, clean.z, chainR, stunDur);
    this.cb.onBanner?.(`⚡ ARC BLINK LV.${es?.level || 1}!`);
  }

  triggerThunderChain(ox, oz, radius, stunDur = 3.0) {
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - ox, e.z - oz) <= radius) {
        e.stunRemaining = Math.max(e.stunRemaining, stunDur);
        setAlertBadgeState(e.rig.alertBadge, 'stunned');
        this.spawnStreak(ox, 0.9, oz, e.x, 0.9, e.z, 0xfad63d);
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
    if (this.smokeCD > 0) this.smokeCD = Math.max(0, this.smokeCD - dt);
    if (this.skillCDRem > 0) this.skillCDRem = Math.max(0, this.skillCDRem - dt);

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

    const moving = this.updatePlayer(dt);
    this.cameraCtrl.update(dt, this.player, moving);
    this.fillLight.position.set(this.player.x, 4.5, this.player.z + 1.2);

    if (!this.isDashing && this.autoStrikeCD <= 0) this.checkAutoStrike();
    this.updateHidingSpots();
    this.updateCoins(dt);
    this.updateBreakables();
    this.updateCorpses(dt);
    this.updateLasers();
    this.updateFuseBoxes(dt);
    this.updateVents();
    this.updateTerminals(dt);
    this.updateCashOrbs(dt);
    this.updateExit(dt);
    this.updateEnemies(dt);
    this.updateVFX(dt);
    this.updateShards(dt);
    this.pushHUD(false);
  }

  updatePlayer(dt) {
    if (this.ninja.orbitGroup) {
      this.ninja.orbitGroup.rotation.y += dt * 2.6;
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
      const veilSpeed = (this.invisRem > 0.01 && this.loadout.element.id === 'water')
        ? (this.loadout.elementStats?.veilSpeedMul || 1.0)
        : 1.0;
      const speed = 5.5 * this.loadout.weapon.speedMul * veilSpeed * (this.hasPerk('silentSpeed') ? 1.25 : 1.0);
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
    if (this.isDashing || this.floorState.suspicion > 0.22) {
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

  updateHidingSpots() {
    let inside = false;
    for (const spot of this.floor.hidingSpots) {
      const d = Math.hypot(this.player.x - spot.x, this.player.z - spot.z);
      const active = d <= spot.radius;
      if (active) inside = true;
      spot.ring.material.opacity = (active && this.floorState.isHiding) ? 0.92 : 0.38;
      spot.label.visible = !active;
    }
    this.floorState.inHideLocker = inside && this.floorState.isHiding;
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

  alertGuardsToLocation(tx, tz, radius, isBodyDiscovery) {
    for (const e of this.floor.enemies) {
      if (!e.alive || e.stunRemaining > 0.01 || e.archetype === 'laserSniper') continue;
      const dist = Math.hypot(e.x - tx, e.z - tz);
      if (dist <= radius) {
        if (isBodyDiscovery) {
          e.highAlertTimer = Math.max(e.highAlertTimer, 15.0);
          setAlertBadgeState(e.rig.alertBadge, 'searching');
        } else {
          e.highAlertTimer = Math.max(e.highAlertTimer, 8.5);
          setAlertBadgeState(e.rig.alertBadge, 'alert');
        }
        // Build off-patrol search waypoints around the event (including nearby cover corners & side rooms!)
        e.searchQueue = this.buildSearchWaypoints(tx, tz, isBodyDiscovery ? 4 : 2);
        e.investigateTarget = null;
        e.investigateTimer = 0;
      }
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

  checkAutoStrike() {
    const range = this.loadout.weapon.strikeRange * (this.hasPerk('extendedReach') ? 1.2 : 1.0);
    for (const e of this.floor.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.player.x, dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz);
      // Slight bonus reach for snipers standing on wooden watch platforms
      const effectiveRange = (e.archetype === 'laserSniper' && e.y > 0.5) ? range + 0.85 : range;
      if (d > effectiveRange) continue;
      if (e.archetype !== 'laserSniper' && !this.hasClearMovePath(this.player.x, this.player.z, e.x, e.z)) continue;

      const eFwdX = -Math.sin(e.yaw), eFwdZ = -Math.cos(e.yaw);
      const toPX = (this.player.x - e.x) / Math.max(0.01, d);
      const toPZ = (this.player.z - e.z) / Math.max(0.01, d);
      const frontDot = eFwdX * toPX + eFwdZ * toPZ;
      const shielded = (e.archetype === 'shieldGuard' || e.archetype === 'bossWarden') && e.stunRemaining <= 0.01;

      if (shielded && frontDot > 0.25 && !this.isStealthed) {
        this.autoStrikeCD = 0.55;
        soundEngine.play('shieldBlock');
        this.spawnBurst((this.player.x + e.x) * 0.5, 0.8, (this.player.z + e.z) * 0.5, 0xffc738, 0.8, 0.28);
        const pushed = this.resolveWallsSubstepped(this.player.x, this.player.z, toPX * 0.75, toPZ * 0.75, PLAYER_RADIUS);
        this.player.x = pushed.x; this.player.z = pushed.z;
        this.ninja.root.position.set(this.player.x, 0, this.player.z);
        this.cb.onBanner?.('SHIELDED! FLANK FROM BEHIND');
        return;
      }

      const inBlindSpot = frontDot < Math.cos(e.halfAngle * 0.85) || e.stunRemaining > 0.01 || this.isStealthed || this.floorState.inHideLocker;
      if (!inBlindSpot) continue;

      const nx = dx / Math.max(0.01, d), nz = dz / Math.max(0.01, d);
      this.player.yaw = Math.atan2(-nx, -nz);
      this.ninja.root.rotation.y = this.player.yaw;

      const safeEnd = this.safeDashDestination(this.player.x, this.player.z, e.x - nx * 0.65, e.z - nz * 0.65, PLAYER_RADIUS);
      this.dashStart = { x: this.player.x, z: this.player.z };
      this.dashEnd = safeEnd;
      this.dashDuration = this.loadout.weapon.takedownDuration;
      this.dashTimer = 0;
      this.isDashing = true;
      this.dashTarget = e;
      this.autoStrikeCD = 0.30;

      soundEngine.play('bladeSlash', 1.0);
      this.spawnSlashArc(e.x, e.z, this.player.yaw, this.loadout.element.hex);
      return;
    }
  }

  finishAutoStrike(e) {
    if (!e.alive) return;
    if (this.loadout.weapon.sweepRadius > 0.1) {
      const sr = this.loadout.weapon.sweepRadius;
      for (const o of this.floor.enemies) {
        if (o.alive && o.id !== e.id && Math.hypot(o.x - e.x, o.z - e.z) <= sr) {
          o.stunRemaining = Math.max(o.stunRemaining, 2.2);
          setAlertBadgeState(o.rig.alertBadge, 'stunned');
        }
      }
      this.spawnRipple(e.x, e.z, sr, this.loadout.element.hex);
    }

    const elemId = this.loadout.element.id;
    if (elemId === 'fire') {
      e.burnRemaining = this.loadout.elementStats?.burnDuration || 3.5;
      this.spawnBurst(e.x, 0.8, e.z, 0xff6b38, 1.1, 0.4);
    } else if (elemId === 'thunder') {
      this.triggerThunderChain(e.x, e.z, this.loadout.elementStats?.chainRadius || 4.6, this.loadout.elementStats?.stunDuration || 3.0);
    } else if (elemId === 'ice') {
      e.chillRemaining = 4.0;
    } else if (elemId === 'water') {
      this.spawnBurst(e.x, 0.8, e.z, 0x3dc7f5, 0.9, 0.35);
    }
    this.damageEnemy(e);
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

  damageEnemy(e) {
    if (!e.alive) return;
    e.health -= 1;
    soundEngine.play('takedownImpact', 1.0);
    this.cameraCtrl.triggerShake(e.archetype === 'bossWarden' ? 0.36 : 0.20);

    if (e.health > 0) {
      e.stunRemaining = Math.max(e.stunRemaining, 1.3);
      this.floorState.bossHp = e.health;
      this.spawnCashOrbs(e.x, e.z, 100, 3);
      this.cb.onBanner?.(`WARDEN HIT! (${e.health}/${e.maxHealth} HP)`);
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

    // Use 'YXZ' Euler order so pitch-fall (rotation.x = -PI/2) aligns cleanly with pose.yaw!
    e.rig.root.rotation.order = 'YXZ';
    e.rig.root.rotation.y = pose.yaw;

    // Dim corpse subtly and register it for other guards to discover!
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
      this.cb.onBanner?.('OBSIDIAN WARDEN DEFEATED!');
    }
    this.spawnCashOrbs(e.x, e.z, Math.round(stats.cash * this.run.combo), e.archetype === 'bossWarden' ? 7 : 3);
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
    const blackout = this.blackoutRem > 0.01;

    for (const e of this.floor.enemies) {
      if (!e.alive) continue;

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
      if (this.loadout.element.id === 'ice' && dToPlayer < 4.4) {
        e.chillRemaining = Math.max(e.chillRemaining, 0.35);
      }
      if (e.chillRemaining > 0) e.chillRemaining = Math.max(0, e.chillRemaining - dt);

      if (e.burnRemaining > 0) {
        e.burnRemaining = Math.max(0, e.burnRemaining - dt);
        e.burnAccum += dt;
        if (e.burnAccum >= 1.8) {
          e.burnAccum = 0;
          this.spawnBurst(e.x, 0.8, e.z, 0xff6b38, 0.65, 0.25);
          if (e.archetype === 'bossWarden' && e.health > 1) this.damageEnemy(e);
        }
      }

      if (e.highAlertTimer > 0) {
        e.highAlertTimer = Math.max(0, e.highAlertTimer - dt);
        anyHighAlert = true;
        if (e.highAlertTimer <= 0.01) {
          e.searchQueue = [];
          setAlertBadgeState(e.rig.alertBadge, 'none');
        }
      }

      const chillMul = e.chillRemaining > 0.01 ? 0.6 : 1.0;
      const alertSpeedMul = e.highAlertTimer > 0 ? 1.48 : 1.0;
      const effSpeed = e.speed * chillMul * alertSpeedMul;

      // Priority 1: High-Alert Off-Patrol Search (after spotting a corpse or hearing a shattered vase!)
      if (e.searchQueue.length > 0 && e.archetype !== 'laserSniper') {
        const tgt = e.searchQueue[0];
        const arrivedOrBlocked = this.moveEnemyToward(e, tgt.x, tgt.z, Math.max(2.6, effSpeed), dt);
        if (arrivedOrBlocked) {
          e.searchQueue.shift();
        }
      } else if (e.investigateTarget && e.investigateTimer > 0) {
        e.investigateTimer -= dt;
        const ty = Math.atan2(-(e.investigateTarget.x - e.x), -(e.investigateTarget.z - e.z));
        e.yaw = this.lerpAngle(e.yaw, ty, Math.min(1, dt * 5));
        if (e.investigateTimer <= 0) {
          e.investigateTarget = null;
          setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0 ? 'searching' : 'none');
        }
      } else if (e.archetype === 'laserSniper') {
        e.sweepPhase += dt * e.sweepSpeed * chillMul * (e.highAlertTimer > 0 ? 1.35 : 1.0);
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
          const lockerHidden = this.floorState.inHideLocker && dToPlayer > 2.2;
          if (!this.isStealthed && !lockerHidden && dToPlayer <= rad && this.hasLOS(e.x, e.z, this.player.x, this.player.z)) {
            e.suspicion = Math.min(1, e.suspicion + 0.62);
            setAlertBadgeState(e.rig.alertBadge, 'alert');
            soundEngine.play('suspicionPing');
          }
        }
      }

      const effRange = e.visionRange * (blackout ? 0.45 : 1.0) * (e.highAlertTimer > 0 ? 1.15 : 1.0);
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
          this.cb.onBanner?.('☠️ BODY FOUND! GUARDS ON HIGH ALERT!');
          this.alertGuardsToLocation(cx, cz, 11.5, true);
          break;
        }
      }

      // PLAYER DETECTION CHECK
      const sees = this.checkPlayerInVision(e, effRange);
      if (sees) {
        const rate = e.archetype === 'laserSniper' ? 2.4 : (this.floorState.isHiding ? 1.45 : 2.1);
        const prev = e.suspicion;
        e.suspicion = Math.min(1, e.suspicion + rate * dt);
        if (prev < 0.2 && e.suspicion >= 0.2) {
          soundEngine.play('suspicionPing', 0.85);
          setAlertBadgeState(e.rig.alertBadge, e.suspicion > 0.55 ? 'alert' : 'suspicious');
        }
        if (e.suspicion > 0.55) setAlertBadgeState(e.rig.alertBadge, 'alert');
        this.updateConeColor(e);
        if (e.suspicion >= 1.0) {
          this.triggerCaught(ENEMY_STATS[e.archetype]?.name || 'Guard');
          return;
        }
      } else if (e.suspicion > 0) {
        e.suspicion = Math.max(0, e.suspicion - 1.1 * dt);
        this.updateConeColor(e);
        if (e.suspicion <= 0.01 && !e.investigateTarget) {
          setAlertBadgeState(e.rig.alertBadge, e.highAlertTimer > 0 ? 'searching' : 'none');
        }
      } else {
        this.updateConeColor(e);
      }
      maxSusp = Math.max(maxSusp, e.suspicion);
    }
    this.floorState.suspicion = maxSusp;
    this.floorState.highAlertActive = anyHighAlert;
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
    if (this.isStealthed || this.isDashing) return false;
    const d = Math.hypot(this.player.x - e.x, this.player.z - e.z);
    // Crouched inside a Security Locker conceals you unless a guard inspects right in front of the door!
    if (this.floorState.inHideLocker && d > 2.0) return false;
    return this.checkPointInVision(e, this.player.x, this.player.z, range);
  }

  updateConeColor(e) {
    if (!e.visionMat) return;
    if (e.archetype === 'laserSniper') {
      e.visionMat.color.setHex(e.suspicion > 0.35 ? 0xffebeb : 0xff2e3d);
      return;
    }
    if (e.suspicion > 0.65) e.visionMat.color.setHex(0xff3b45);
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
      if (g.active && !this.isDashing && this.invisRem <= 0.01) {
        if (this.distPointSeg(this.player.x, this.player.z, g.ax, g.az, g.bx, g.bz) < 0.44) {
          this.triggerCaught('Laser Security Grid');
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

  updateVents() {
    for (const v of this.floor.airVents) {
      const s = 1 + Math.sin(this.floorTime * 3.5) * 0.07;
      v.glow.scale.set(s, s, 1);
    }
    if (this.ventCD > 0 || this.isDashing) return;
    for (const v of this.floor.airVents) {
      if (Math.hypot(this.player.x - v.x, this.player.z - v.z) <= 0.92) {
        const dest = this.floor.airVents.find(o => o.id === v.linkedId);
        if (!dest) continue;
        this.ventCD = 2.4;
        soundEngine.play('ventWarp');
        this.spawnBurst(this.player.x, 0.6, this.player.z, 0x47e0ff, 0.9, 0.35);
        const safe = this.pushOutOfWalls(dest.x, dest.z, PLAYER_RADIUS);
        this.player.x = safe.x; this.player.z = safe.z;
        this.ninja.root.position.set(safe.x, 0, safe.z);
        this.spawnBurst(safe.x, 0.6, safe.z, 0x47e0ff, 1.1, 0.4);
        this.cb.onBanner?.('VENT WARP');
        return;
      }
    }
  }

  updateTerminals(dt) {
    let hacking = false, best = 0;
    for (const t of this.floor.terminals) {
      if (t.label) t.label.position.y = 2.55 + Math.sin(this.floorTime * 3.2) * 0.12;
      if (t.hacked) continue;
      // Generous 1.95m ring around the solid computer kiosk collider so player stands right beside it!
      if (Math.hypot(this.player.x - t.x, this.player.z - t.z) <= 1.95) {
        hacking = true;
        t.progress = Math.min(1, t.progress + dt / 2.0);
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
          t.ring.material = glowingMaterial(0x38f58f, 0.75);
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
      } else if (t.progress > 0) {
        t.progress = Math.max(0, t.progress - dt * 0.35);
      }
    }
    this.floorState.isHacking = hacking;
    this.floorState.hackProgress = best;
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
      cash: this.run.cash,
      combo: this.run.combo,
      comboRatio: this.run.comboTimer / Math.max(0.1, this.run.comboMax),
      objectiveText: this.objectiveText,
      objectiveDone: this.isObjectiveComplete,
      kos: this.floorState.kos,
      hacks: this.floorState.hacks,
      skillRem: this.skillCDRem,
      skillTotal: this.skillCDTotal,
      element: this.loadout.element,
      elementLevel: this.loadout.elementLevel || 1,
      suspicion: this.floorState.suspicion,
      isHacking: this.floorState.isHacking,
      hackProgress: this.floorState.hackProgress,
      inHideLocker: this.floorState.inHideLocker,
      highAlertActive: this.floorState.highAlertActive,
      bossHp: this.floorState.bossHp,
      bossMaxHp: this.floorState.bossMaxHp,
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
