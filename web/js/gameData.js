// Shadow Step (影行者) v8 — 5 Sequential Contracts, Dynamic Difficulty Ramp,
// Strict Single-Slot Loadout (1 Skin / 1 Weapon / 1 Elemental Skill), & localStorage ProgressionStore.

export const CONTRACTS = [
  {
    number: 1,
    id: 'obsidianSpire',
    name: 'OBSIDIAN SPIRE',
    subtitle: 'Neo-Tokyo Penthouse · Urban Corporate',
    badge: 'CONTRACT 1',
    biome: 'corporate',
    accent: '#38e8ff',
    accentHex: 0x38e8ff,
    secondaryHex: 0xff3b5c,
    bgHex: 0x070b14,
    floorTints: { 1: 0x2a3444, 2: 0x253040, 3: 0x283546, 4: 0x222c3c, 5: 0x1e2736 },
    wallTint: 0x3a4658,
    plinthHex: 0x0f1624,
    ambientHex: 0x5c7399,
    sunHex: 0xc2d8ff,
    bossName: 'Obsidian Warden',
    bossTitle: 'CYBER-SHIELD COMMANDER',
    bossStyle: 'warden',
    zones: {
      1: { name: 'SKYLINE ATRIUM', accent: 0x38e8ff },
      2: { name: 'DETENTION SUITE', accent: 0x38f59e },
      3: { name: 'VAULT GALLERY', accent: 0xa78bfa },
      4: { name: 'EXEC SECURITY WING', accent: 0xff9f43 },
      5: { name: 'PENTHOUSE HELIPAD', accent: 0xff3b5c }
    },
    missions: { 1: 'sabotageWire', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'assassination', 5: 'boss' }
  },
  {
    number: 2,
    id: 'bambooJungle',
    name: 'WHISPERING BAMBOO',
    subtitle: 'Ancient Ruins · Moonlit Wilderness',
    badge: 'CONTRACT 2',
    biome: 'jungle',
    accent: '#4cf59e',
    accentHex: 0x4cf59e,
    secondaryHex: 0xffb703,
    bgHex: 0x06100c,
    floorTints: { 1: 0x26382d, 2: 0x223328, 3: 0x283c30, 4: 0x202e26, 5: 0x1b2921 },
    wallTint: 0x3c4d42,
    plinthHex: 0x0d1b14,
    ambientHex: 0x597d68,
    sunHex: 0xc8f0dc,
    bossName: 'Warden Kage-Maru',
    bossTitle: 'PHANTOM HUNTER LORD',
    bossStyle: 'hunter',
    zones: {
      1: { name: 'BAMBOO GROVE', accent: 0x4cf59e },
      2: { name: 'MOSSY SANCTUARY', accent: 0x38e8ff },
      3: { name: 'ANCIENT SHRINE', accent: 0xffd647 },
      4: { name: 'VINE CATACOMBS', accent: 0xff7b42 },
      5: { name: 'MOONLIT ALTAR', accent: 0xff425e }
    },
    missions: { 1: 'sabotageKeypad', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'speedExtraction', 5: 'boss' }
  },
  {
    number: 3,
    id: 'stJudesAcademy',
    name: "ST. JUDE'S ACADEMY",
    subtitle: 'After-Hours Campus · Midnight Halls',
    badge: 'CONTRACT 3',
    biome: 'academy',
    accent: '#ffd166',
    accentHex: 0xffd166,
    secondaryHex: 0x4db8ff,
    bgHex: 0x090b14,
    floorTints: { 1: 0x333747, 2: 0x2e3344, 3: 0x353a4c, 4: 0x2a2f40, 5: 0x242938 },
    wallTint: 0x4a4f62,
    plinthHex: 0x141724,
    ambientHex: 0x6f7a9c,
    sunHex: 0xffe9c7,
    bossName: 'Dean Voss',
    bossTitle: 'HEAD OF CAMPUS SECURITY',
    bossStyle: 'warden',
    zones: {
      1: { name: 'LOCKER CORRIDOR', accent: 0xffd166 },
      2: { name: 'SCIENCE LABS', accent: 0x38e8ff },
      3: { name: 'TROPHY ARCHIVE', accent: 0xc084fc },
      4: { name: 'ADMINISTRATION', accent: 0xff8c42 },
      5: { name: 'CLOCKTOWER ROOF', accent: 0xff3b5c }
    },
    missions: { 1: 'sabotageKeypad', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'assassination', 5: 'boss' }
  },
  {
    number: 4,
    id: 'industrialCore',
    name: 'INDUSTRIAL CORE',
    subtitle: 'Labyrinthine Steel Maze · Refinery',
    badge: 'CONTRACT 4',
    biome: 'industrial',
    accent: '#ff7b38',
    accentHex: 0xff7b38,
    secondaryHex: 0xffd647,
    bgHex: 0x100a08,
    floorTints: { 1: 0x362d2a, 2: 0x302724, 3: 0x382e29, 4: 0x2c2422, 5: 0x261e1c },
    wallTint: 0x52443e,
    plinthHex: 0x1c1310,
    ambientHex: 0x8a6d5c,
    sunHex: 0xffd4b0,
    bossName: 'Overseer Vulcan',
    bossTitle: 'EXO-ARMORED JUGGERNAUT',
    bossStyle: 'magma',
    zones: {
      1: { name: 'STEAM CONDUITS', accent: 0xff7b38 },
      2: { name: 'SMELTER LOCKUP', accent: 0x4cf59e },
      3: { name: 'CONVEYOR LINE', accent: 0xffd647 },
      4: { name: 'REFINERY CORE', accent: 0xff5242 },
      5: { name: 'FURNACE BRIDGE', accent: 0xff2e44 }
    },
    missions: { 1: 'sabotageWire', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'speedExtraction', 5: 'boss' }
  },
  {
    number: 5,
    id: 'orbiterXMothership',
    name: 'ORBITER-X MOTHERSHIP',
    subtitle: 'Alien UFO Vessel · Low-G Deep Space',
    badge: 'CONTRACT 5 · ENDGAME',
    biome: 'alien',
    accent: '#c04dff',
    accentHex: 0xc04dff,
    secondaryHex: 0x4dff88,
    bgHex: 0x04030c,
    floorTints: { 1: 0x18142b, 2: 0x151128, 3: 0x1b1530, 4: 0x141024, 5: 0x100c20 },
    wallTint: 0x261f42,
    plinthHex: 0x090717,
    ambientHex: 0x624d99,
    sunHex: 0xc9b8ff,
    bossName: 'The Archon Commander',
    bossTitle: 'SUPREME ALIEN OVERLORD',
    bossStyle: 'archon',
    zones: {
      1: { name: 'PLASMA CONDUIT BAY', accent: 0xc04dff },
      2: { name: 'CRYO-STASIS DECK', accent: 0x4dff88 },
      3: { name: 'STAR CORE SANCTUM', accent: 0x38f2ff },
      4: { name: 'LOW-G OBSERVATORY', accent: 0xff52c8 },
      5: { name: 'ARCHON COMMAND BRIDGE', accent: 0xc04dff }
    },
    missions: { 1: 'sabotageAlien', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'speedExtraction', 5: 'boss' }
  }
];

export function getContractByNumber(num) {
  return CONTRACTS.find(c => c.number === num) || CONTRACTS[0];
}

// Dynamic Floor-to-Floor & Contract-to-Contract Difficulty Ramp!
export function getDifficultyParams(contractNumber, floorIndex) {
  const cIdx = Math.max(0, contractNumber - 1); // 0..4
  const fIdx = Math.max(0, floorIndex - 1);     // 0..4
  return {
    extraGuards: Math.min(4, Math.floor(fIdx * 1.1) + Math.floor(cIdx * 0.6)),
    visionRangeMul: 1.0 + cIdx * 0.09 + fIdx * 0.04,
    patrolSpeedMul: 1.0 + cIdx * 0.08 + fIdx * 0.06,
    sweepSpeedMul: 1.0 + cIdx * 0.14 + fIdx * 0.10,
    reactionMul: 1.0 + cIdx * 0.18 + fIdx * 0.08,       // guards fill suspicion faster!
    alertDuration: Math.max(7.5, 11.5 - cIdx * 0.7),     // tighter alert window
    reinforcementsOnAlarm: contractNumber >= 2 ? Math.min(2, 1 + Math.floor(cIdx / 2)) : 0,
    unlocksTracker: contractNumber >= 2 || floorIndex >= 3,
    unlocksSoundSensor: contractNumber >= 2 || floorIndex >= 2
  };
}

// 4 SOPHISTICATED ELEMENTS (Hold-to-Aim 0.3x Slow-Mo Manual Skill + Unique Mechanics!)
export const ELEMENTS = {
  fire: {
    id: 'fire',
    name: 'Fire',
    persona: 'Ember Ninja',
    skillName: 'Flame Lash',
    shortLabel: 'LASH',
    icon: '🔥',
    color: '#ff5226',
    hex: 0xff5226,
    glowHex: 0xff7b38,
    cooldown: 5.5,
    range: 5.8,
    arcHalfAngle: 0.52,
    summary: 'Sweeps an aimed fiery arc. Ash Body Disposal: Fire KOs crumble to ash in 2s so guards never find corpses.',
    passive: 'Body Disposal (2s Ash Crumble)',
    reqLevel: 1,
    cost: 0
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    persona: 'Frost Spectre',
    skillName: 'Frost Prison',
    shortLabel: 'PRISON',
    icon: '❄️',
    color: '#4de8ff',
    hex: 0x4de8ff,
    glowHex: 0x7df3ff,
    cooldown: 6.0,
    range: 6.6,
    arcHalfAngle: 0.34,
    summary: 'Encases target in a faceted ice block (6s). Strike frozen enemies to SHATTER them! Freezes Contract 5 cryo steam into cover.',
    passive: 'Glass Shatter + Cryo Cover',
    reqLevel: 1,
    cost: 300
  },
  magnetic: {
    id: 'magnetic',
    name: 'Magnetic',
    persona: 'Gravity Warden',
    skillName: 'Telekinetic Lift',
    shortLabel: 'LIFT',
    icon: '🧲',
    color: '#b86bff',
    hex: 0xb86bff,
    glowHex: 0xd49eff,
    cooldown: 6.5,
    range: 6.8,
    arcHalfAngle: 0.40,
    summary: 'Hold to suspend a guard mid-air in a gravity vortex; release to SLAM them down in a stunning shockwave (crushes shields & Brutes!).',
    passive: 'Hold Lift → Release Shockwave Slam',
    reqLevel: 2,
    cost: 480
  },
  thunder: {
    id: 'thunder',
    name: 'Thunder',
    persona: 'Volt Shaman',
    skillName: 'Chain Arc',
    shortLabel: 'ARC',
    icon: '⚡',
    color: '#ffe033',
    hex: 0xffe033,
    glowHex: 0xfff066,
    cooldown: 5.8,
    range: 6.4,
    arcHalfAngle: 0.38,
    summary: 'Jumps high-voltage lightning across linked machinery, fuse boxes, wet/metal grates, and alien energy pylons to electrocute groups.',
    passive: 'Machinery & Pylon Chain Stun',
    reqLevel: 3,
    cost: 680
  }
};

// 4 SCULPTED WEAPONS (1 Equipped at a Time)
export const WEAPONS = {
  katana: {
    id: 'katana',
    name: 'Curved Katana',
    badge: 'BALANCED',
    icon: '⚔️',
    summary: 'Beveled curved steel blade with crisp takedown cadence.',
    rangeBonus: 0,
    cadenceMul: 1.0,
    sweepStun: 0,
    reqLevel: 1,
    cost: 0
  },
  dualDaggers: {
    id: 'dualDaggers',
    name: 'Twin Daggers',
    badge: '+22% SPEED',
    icon: '🗡️',
    summary: 'Recurve paired shinobi daggers for ultra-snappy takedowns.',
    rangeBonus: -0.1,
    cadenceMul: 0.78,
    sweepStun: 0,
    reqLevel: 1,
    cost: 280
  },
  serratedKunai: {
    id: 'serratedKunai',
    name: 'Serrated Kunai',
    badge: '+20% REACH',
    icon: '🔱',
    summary: 'Weighted serrated kunai blade extending blind-spot strike reach.',
    rangeBonus: 0.55,
    cadenceMul: 0.94,
    sweepStun: 0,
    reqLevel: 2,
    cost: 440
  },
  energyStaff: {
    id: 'energyStaff',
    name: 'Energy Staff',
    badge: 'SWEEP STUN',
    icon: '🪄',
    summary: 'Helical glowing bo-staff that staggers nearby guards on strike.',
    rangeBonus: 0.35,
    cadenceMul: 1.04,
    sweepStun: 1.6,
    reqLevel: 3,
    cost: 620
  }
};

// 5 DISTINCT ARTICULATED SKINS (1 Equipped at a Time — Frost Spectre Contrast Fixed!)
export const SKINS = {
  baseShadow: {
    id: 'baseShadow',
    styleKey: 'baseShadow',
    name: 'Base Shadow',
    subtitle: 'Sleek dark matte bodysuit, sculpted hood & glowing cyan scarf',
    primary: 0x161c28,
    armor: 0x263144,
    scarf: 0x22d3ee,
    glow: 0x38f2ff,
    swatchA: '#161c28',
    swatchB: '#38f2ff',
    reqLevel: 1,
    cost: 0
  },
  emberPyro: {
    id: 'emberPyro',
    styleKey: 'emberPyro',
    name: 'Ember Pyro Blade',
    subtitle: 'Horned oni mask, scorched crimson wraps & glowing ember core',
    primary: 0x1c1215,
    armor: 0x6e1f24,
    scarf: 0xff5226,
    glow: 0xff7b38,
    swatchA: '#2b1216',
    swatchB: '#ff5226',
    reqLevel: 1,
    cost: 320
  },
  frostSpectre: {
    id: 'frostSpectre',
    styleKey: 'frostSpectre',
    name: 'Frost Spectre',
    subtitle: 'Dark obsidian bodysuit, faceted ice-crystal pauldrons & hooded cyan visor',
    primary: 0x121620,   // DARK OBSIDIAN inner bodysuit for crisp silhouette contrast against grey floors!
    armor: 0x1e293b,
    crystal: 0x7dd3fc,
    scarf: 0x0ea5e9,
    glow: 0x38f2ff,
    swatchA: '#121620',
    swatchB: '#7dd3fc',
    reqLevel: 2,
    cost: 420
  },
  stormShaman: {
    id: 'stormShaman',
    styleKey: 'stormShaman',
    name: 'Storm Shaman',
    subtitle: 'Spiked storm collar, segmented electric braid & volt-lined cloak',
    primary: 0x19142b,
    armor: 0x2d234d,
    scarf: 0xffe033,
    glow: 0xffe84d,
    swatchA: '#19142b',
    swatchB: '#ffe033',
    reqLevel: 2,
    cost: 540
  },
  voidArchon: {
    id: 'voidArchon',
    styleKey: 'voidArchon',
    name: 'Void Stalker',
    subtitle: 'Obsidian exo-helm, holographic violet mantle & plasma vents',
    primary: 0x0e0b1a,
    armor: 0x261a47,
    scarf: 0xc04dff,
    glow: 0x4dff88,
    swatchA: '#0e0b1a',
    swatchB: '#c04dff',
    reqLevel: 4,
    cost: 850
  }
};

export const PERKS = [
  { id: 'silentSpeed', title: '+22% Silent Speed', desc: 'Move faster while staying low and quiet.', icon: '💨', tint: '#4cf59e' },
  { id: 'smokeOnRelease', title: 'Smoke on Release', desc: 'Freezing drops a 2.5s stealth smoke puff (6s CD).', icon: '🌫️', tint: '#94a3b8' },
  { id: 'coinMagnet', title: 'Wider Coin Magnet', desc: 'Pull cash from 2.5× range and earn +20% cash.', icon: '🪙', tint: '#ffd647' },
  { id: 'quickCooldown', title: 'Rapid Recharge', desc: 'Active elemental skill recharges 28% faster.', icon: '⏱️', tint: '#38e8ff' },
  { id: 'extendedReach', title: 'Shadow Reach', desc: '+22% blind-spot takedown & skill reach.', icon: '🎯', tint: '#ff6b78' },
  { id: 'ghostStep', title: 'Acoustic Dampener', desc: 'Reduces footstep sound ripple radius by 55% on grates & alloy.', icon: '👣', tint: '#c084fc' },
  { id: 'comboMaster', title: 'Chain Momentum', desc: '+3s combo window & bigger multiplier steps.', icon: '⚡', tint: '#ff9f43' },
  { id: 'blackoutAmp', title: 'Grid Saboteur', desc: 'Fuse box blackouts last +4s and stun nearby drones.', icon: '💡', tint: '#ffe033' }
];

export const ENEMY_STATS = {
  patrolGuard:      { name: 'Mercenary Guard', cash: 95,  xp: 24 },
  laserSniper:      { name: 'Laser Sniper',    cash: 125, xp: 32 },
  shieldGuard:      { name: 'Riot Shield',     cash: 155, xp: 40 },
  detectorDrone:    { name: 'Surveillance Drone', cash: 115, xp: 30 },
  eliteTracker:     { name: 'Elite Tracker',   cash: 165, xp: 44 },
  soundSensorGuard: { name: 'Acoustic Sentry', cash: 140, xp: 36 },
  vipTarget:        { name: 'VIP Target',      cash: 320, xp: 90 },
  bossWarden:       { name: 'Facility Boss',   cash: 750, xp: 220 }
};

export function getBiomeEnemyLabel(archetype, biome) {
  const map = {
    jungle: {
      patrolGuard: 'Jungle Hunter',
      laserSniper: 'Canopy Marksman',
      shieldGuard: 'Stone-Shield Brute',
      detectorDrone: 'Scout Falcon',
      eliteTracker: 'Tracking Hound',
      soundSensorGuard: 'Leaf Listener',
      vipTarget: 'Tribal Warlord'
    },
    academy: {
      patrolGuard: 'Night Warden',
      laserSniper: 'Hallway Spotter',
      shieldGuard: 'Riot Prefect',
      detectorDrone: 'Security Cart',
      eliteTracker: 'Patrol Canine',
      soundSensorGuard: 'Hall Monitor',
      vipTarget: 'Head Proctor'
    },
    industrial: {
      patrolGuard: 'Refinery Guard',
      laserSniper: 'Weld-Beam Sniper',
      shieldGuard: 'Exo-Shield Unit',
      detectorDrone: 'Crawler Bot',
      eliteTracker: 'Thermal Tracker',
      soundSensorGuard: 'Pressure Sentry',
      vipTarget: 'Chief Foreman'
    },
    alien: {
      patrolGuard: 'Grey Scout',
      laserSniper: 'Plasma Stalker',
      shieldGuard: 'Carapace Brute',
      detectorDrone: 'Orbital Eye',
      eliteTracker: 'Bio-Tracker',
      soundSensorGuard: 'Psionic Listener',
      vipTarget: 'Xeno Envoy'
    }
  };
  return map[biome]?.[archetype] || ENEMY_STATS[archetype]?.name || 'Security Guard';
}

const STORAGE_KEY = 'shadow_step_v8_profile';
const LEGACY_KEY = 'shadow_step_profile_v1';

export class ProgressionStore {
  constructor() {
    this.profile = this.load();
    this.enforceValid();
  }

  defaultProfile() {
    return {
      xp: 0,
      level: 1,
      cash: 350,
      highestUnlockedContract: 1, // STRICT SEQUENTIAL UNLOCK: Only Contract 1 unlocked at start!
      selectedContractNumber: 1,
      totalContractsCleared: 0,
      totalKOs: 0,
      totalHacks: 0,
      ghostFloorsCleared: 0,
      bestCombo: 1.0,
      unlockedElements: ['fire'],
      unlockedWeapons: ['katana'],
      unlockedSkins: ['baseShadow'],
      equippedElement: 'fire',
      equippedWeapon: 'katana',
      equippedSkin: 'baseShadow',
      soundEnabled: true
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = this.defaultProfile();
        return {
          ...def,
          ...parsed,
          unlockedElements: Array.isArray(parsed.unlockedElements) ? [...new Set(['fire', ...parsed.unlockedElements])] : def.unlockedElements,
          unlockedWeapons: Array.isArray(parsed.unlockedWeapons) ? [...new Set(['katana', ...parsed.unlockedWeapons])] : def.unlockedWeapons,
          unlockedSkins: Array.isArray(parsed.unlockedSkins) ? [...new Set(['baseShadow', ...parsed.unlockedSkins])] : def.unlockedSkins
        };
      }
      // Migrate cash & XP cleanly from legacy v7 save if present, while keeping strict Contract 1 sequential start
      const legRaw = localStorage.getItem(LEGACY_KEY);
      if (legRaw) {
        const leg = JSON.parse(legRaw);
        const def = this.defaultProfile();
        return {
          ...def,
          cash: Math.max(def.cash, Number(leg.cash) || def.cash),
          level: Math.max(1, Number(leg.level) || 1),
          xp: Math.max(0, Number(leg.xp) || 0),
          totalKOs: Number(leg.totalKOs) || 0,
          soundEnabled: leg.soundEnabled !== false
        };
      }
      return this.defaultProfile();
    } catch {
      return this.defaultProfile();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    } catch {}
  }

  enforceValid() {
    const p = this.profile;
    p.highestUnlockedContract = Math.max(1, Math.min(CONTRACTS.length, Number(p.highestUnlockedContract) || 1));
    p.selectedContractNumber = Math.max(1, Math.min(CONTRACTS.length, Number(p.selectedContractNumber) || 1));
    if (!ELEMENTS[p.equippedElement] || !p.unlockedElements.includes(p.equippedElement)) p.equippedElement = 'fire';
    if (!WEAPONS[p.equippedWeapon] || !p.unlockedWeapons.includes(p.equippedWeapon)) p.equippedWeapon = 'katana';
    if (!SKINS[p.equippedSkin] || !p.unlockedSkins.includes(p.equippedSkin)) p.equippedSkin = 'baseShadow';
    this.save();
  }

  isContractUnlocked(contractNumber) {
    return contractNumber <= this.profile.highestUnlockedContract;
  }

  get selectedContract() {
    return getContractByNumber(this.profile.selectedContractNumber);
  }

  get playableContract() {
    const num = Math.min(this.profile.selectedContractNumber, this.profile.highestUnlockedContract);
    return getContractByNumber(num);
  }

  cycleContract(delta = 1) {
    const n = CONTRACTS.length;
    this.profile.selectedContractNumber = ((this.profile.selectedContractNumber - 1 + delta) % n + n) % n + 1;
    this.save();
    return this.selectedContract;
  }

  selectContract(contractNumber) {
    this.profile.selectedContractNumber = Math.max(1, Math.min(CONTRACTS.length, contractNumber));
    this.save();
    return this.selectedContract;
  }

  xpRequired(lvl = this.profile.level) {
    return 150 + (Math.max(1, lvl) - 1) * 115;
  }

  get levelProgress() {
    return Math.min(1, Math.max(0, this.profile.xp / Math.max(1, this.xpRequired())));
  }

  getLoadout(override = {}) {
    const element = ELEMENTS[override.elementId || this.profile.equippedElement] || ELEMENTS.fire;
    const weapon = WEAPONS[override.weaponId || this.profile.equippedWeapon] || WEAPONS.katana;
    const skin = SKINS[override.skinId || this.profile.equippedSkin] || SKINS.baseShadow;
    return { element, weapon, skin };
  }

  get loadout() {
    return this.getLoadout();
  }

  isUnlocked(category, id) {
    const map = { elements: 'unlockedElements', weapons: 'unlockedWeapons', skins: 'unlockedSkins' };
    return (this.profile[map[category]] || []).includes(id);
  }

  canUnlock(category, item) {
    if (this.isUnlocked(category, item.id)) return true;
    return this.profile.level >= (item.reqLevel || 1) && this.profile.cash >= (item.cost || 0);
  }

  equip(category, item) {
    if (!this.isUnlocked(category, item.id)) return false;
    if (category === 'elements') this.profile.equippedElement = item.id;
    else if (category === 'weapons') this.profile.equippedWeapon = item.id;
    else if (category === 'skins') this.profile.equippedSkin = item.id;
    this.save();
    return true;
  }

  purchaseAndEquip(category, item) {
    if (this.isUnlocked(category, item.id)) {
      this.equip(category, item);
      return { ok: true, purchased: false };
    }
    if (!this.canUnlock(category, item)) return { ok: false, purchased: false };
    this.profile.cash -= item.cost;
    const map = { elements: 'unlockedElements', weapons: 'unlockedWeapons', skins: 'unlockedSkins' };
    this.profile[map[category]].push(item.id);
    this.equip(category, item);
    return { ok: true, purchased: true };
  }

  recordRun({ contractNumber, victory, cashEarned, xpEarned, kos, hacks, ghostFloors, maxCombo }) {
    const p = this.profile;
    p.cash += Math.max(0, cashEarned);
    p.totalKOs += Math.max(0, kos);
    p.totalHacks += Math.max(0, hacks);
    p.ghostFloorsCleared += Math.max(0, ghostFloors);
    if (maxCombo > p.bestCombo) p.bestCombo = maxCombo;

    let newlyUnlockedContract = null;
    if (victory) {
      p.totalContractsCleared += 1;
      // Strict sequential contract unlock: beating Contract N Boss unlocks Contract N+1!
      if (contractNumber >= p.highestUnlockedContract && contractNumber < CONTRACTS.length) {
        p.highestUnlockedContract = contractNumber + 1;
        p.selectedContractNumber = p.highestUnlockedContract;
        newlyUnlockedContract = getContractByNumber(p.highestUnlockedContract);
      }
    }

    p.xp += Math.max(0, xpEarned);
    let levelsGained = 0;
    while (p.xp >= this.xpRequired(p.level)) {
      p.xp -= this.xpRequired(p.level);
      p.level += 1;
      levelsGained += 1;
      p.cash += 120;
    }
    this.save();
    return { levelsGained, newLevel: p.level, newlyUnlockedContract };
  }
}
