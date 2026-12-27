// Core game definitions: 4 Distinct Contracts, 4 Elements, 20 Elemental Skins (5 per element),
// 12 Auto-Triggered Elemental Powers (3 per element, replacing manual skill button), & localStorage persistence.

export const MAX_ELEMENT_LEVEL = 5;

export function elementUpgradeCost(currentLevel) {
  return [0, 250, 450, 700, 1050][currentLevel] || 9999;
}

export const CONTRACTS = [
  {
    id: 'obsidianSpire',
    name: 'OBSIDIAN SPIRE',
    subtitle: 'Corporate HQ · Sleek Concrete & Glass',
    badge: 'CONTRACT I',
    accent: '#4db8f5',
    accentHex: 0x4db8f5,
    bgHex: 0x1b2838,
    floorTints: { 1: 0x9aa6b2, 2: 0x8e9ba8, 3: 0x96a8b8, 4: 0xa2a5ad, 5: 0x94a0ae },
    wallTint: 0xbecbc8,
    plinthHex: 0x283546,
    ambientHex: 0xdce6f2,
    sunHex: 0xfff4e0,
    guardStyle: 'corporate',
    bossStyle: 'warden',
    bossName: 'Obsidian Warden',
    bossTitle: 'SHIELDED WARLORD',
    zones: {
      1: { name: 'ATRIUM', accent: 0x4db8f5 },
      2: { name: 'SERVER VAULT', accent: 0x38e0b8 },
      3: { name: 'SNIPER DECK', accent: 0x8fc7ff },
      4: { name: 'EXEC WING', accent: 0xf0ad57 },
      5: { name: 'PENTHOUSE', accent: 0xf5526b }
    }
  },
  {
    id: 'crimsonFoundry',
    name: 'CRIMSON FOUNDRY',
    subtitle: 'Industrial Smelter · Molten Copper & Steel',
    badge: 'CONTRACT II',
    accent: '#ff6b38',
    accentHex: 0xff6b38,
    bgHex: 0x261514,
    floorTints: { 1: 0x82736d, 2: 0x766862, 3: 0x857066, 4: 0x7a655e, 5: 0x6e5b55 },
    wallTint: 0xc9a38d,
    plinthHex: 0x3b221c,
    ambientHex: 0xf5dfd2,
    sunHex: 0xffdfbe,
    guardStyle: 'foundry',
    bossStyle: 'magma',
    bossName: 'Magma Juggernaut',
    bossTitle: 'MOLTEN DEMOLISHER',
    zones: {
      1: { name: 'SMELTER HALL', accent: 0xff7b38 },
      2: { name: 'FURNACE CORE', accent: 0xffaa38 },
      3: { name: 'CATWALK OVERLOOK', accent: 0xff5a36 },
      4: { name: 'FOUNDRY LAB', accent: 0xff9442 },
      5: { name: 'MAGMA DECK', accent: 0xff3e00 }
    }
  },
  {
    id: 'glacierLab',
    name: 'GLACIER BIO-LAB',
    subtitle: 'Cryo Vault · Arctic Alabaster & Frost Glass',
    badge: 'CONTRACT III',
    accent: '#70e0ff',
    accentHex: 0x70e0ff,
    bgHex: 0x132638,
    floorTints: { 1: 0xb6cad9, 2: 0xa9c0d1, 3: 0xb2ccde, 4: 0xa4bdd1, 5: 0x9cb9cf },
    wallTint: 0xdcebf5,
    plinthHex: 0x1e3b52,
    ambientHex: 0xe3f4ff,
    sunHex: 0xf2fbff,
    guardStyle: 'cryo',
    bossStyle: 'cryo',
    bossName: 'Cryo Matriarch',
    bossTitle: 'GLACIAL TACTICIAN',
    zones: {
      1: { name: 'CRYO LOBBY', accent: 0x70e0ff },
      2: { name: 'COLD STORAGE', accent: 0x4de0ff },
      3: { name: 'ICE BRIDGE OVERLOOK', accent: 0x99f0ff },
      4: { name: 'BIO CHAMBER', accent: 0x5cc8ff },
      5: { name: 'APEX DOME', accent: 0x38bdf8 }
    }
  },
  {
    id: 'neonCitadel',
    name: 'NEON CITADEL',
    subtitle: 'Syndicate Tower · Midnight Indigo & Violet Neon',
    badge: 'CONTRACT IV',
    accent: '#e879f9',
    accentHex: 0xe879f9,
    bgHex: 0x17122b,
    floorTints: { 1: 0x7e7a9e, 2: 0x736f94, 3: 0x827aa3, 4: 0x756d96, 5: 0x6c658f },
    wallTint: 0xa6a3c7,
    plinthHex: 0x241c42,
    ambientHex: 0xe6deff,
    sunHex: 0xffeef8,
    guardStyle: 'cyber',
    bossStyle: 'phantom',
    bossName: 'Volt Phantom',
    bossTitle: 'CYBER ASSASSIN',
    zones: {
      1: { name: 'NEON ATRIUM', accent: 0xe879f9 },
      2: { name: 'MAINFRAME BAY', accent: 0x38f2ff },
      3: { name: 'SKYLINE OVERLOOK', accent: 0xf472b6 },
      4: { name: 'SYNDICATE SUITE', accent: 0xc084fc },
      5: { name: 'CROWN SPIRE', accent: 0xffeb3b }
    }
  }
];

export const ZONES = CONTRACTS[0].zones;

export const ELEMENTS = {
  fire: {
    id: 'fire',
    name: 'Fire',
    icon: '🔥',
    color: '#ff3e00',
    hex: 0xff3e00,
    cost: 0,
    defaultSkin: 'fire_ember',
    defaultPower: 'fire_dash',
    passive: 'Ember trails & burn damage over time on hits.'
  },
  water: {
    id: 'water',
    name: 'Water',
    icon: '💧',
    color: '#00f0ff',
    hex: 0x00f0ff,
    cost: 300,
    defaultSkin: 'water_shadow',
    defaultPower: 'water_fang',
    passive: 'Fluid trails & 55% quieter footsteps on metal grates.'
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    icon: '❄️',
    color: '#70e0ff',
    hex: 0x70e0ff,
    cost: 500,
    defaultSkin: 'ice_spectre',
    defaultPower: 'ice_kunai',
    passive: 'Chills and slows nearby guards & drones.'
  },
  thunder: {
    id: 'thunder',
    name: 'Thunder',
    icon: '⚡',
    color: '#ffe600',
    hex: 0xffe600,
    cost: 750,
    defaultSkin: 'thunder_shaman',
    defaultPower: 'thunder_strike',
    passive: 'Strikes chain-stun nearby electronics, fuse boxes & drones.'
  }
};

// 20 DRASTICALLY DIFFERENT SKINS — 5 per Element, bought purely with Cash!
export const ELEMENT_SKINS = {
  // ---- FIRE (5) ----
  fire_ember: {
    id: 'fire_ember', elementId: 'fire', styleKey: 'ember',
    name: 'Ember Shinobi', subtitle: 'Horned obsidian hood & blazing magma scarf',
    primary: 0x1c1718, armor: 0x2e2020, scarf: 0xd93016, glow: 0xff3e00,
    swatchA: '#1c1718', swatchB: '#ff3e00', cost: 0
  },
  fire_oni: {
    id: 'fire_oni', elementId: 'fire', styleKey: 'oni',
    name: 'Oni Warlord', subtitle: 'Crimson samurai Kabuto helm, gold tusks & heavy plates',
    primary: 0x451214, armor: 0x1f1415, scarf: 0xffa629, glow: 0xff5a1f,
    swatchA: '#6e1418', swatchB: '#ffb703', cost: 350
  },
  fire_ronin: {
    id: 'fire_ronin', elementId: 'fire', styleKey: 'ronin',
    name: 'Magma Ronin', subtitle: 'Wide conical Kasa hat with glowing ember rim & cape',
    primary: 0x261d1a, armor: 0x4d2a1c, scarf: 0xff521b, glow: 0xff6b2b,
    swatchA: '#4d2a1c', swatchB: '#ff6b2b', cost: 600
  },
  fire_phoenix: {
    id: 'fire_phoenix', elementId: 'fire', styleKey: 'phoenix',
    name: 'Solar Phoenix', subtitle: 'Ivory-gold ceremonial armor, feathered wings & radiant halo',
    primary: 0xede3d2, armor: 0xd99b26, scarf: 0xff5400, glow: 0xffcc33,
    swatchA: '#ede3d2', swatchB: '#ff8c00', cost: 900
  },
  fire_demon: {
    id: 'fire_demon', elementId: 'fire', styleKey: 'demon',
    name: 'Ashen Demon', subtitle: 'Volcanic obsidian armor with floating 4-spike flame crown',
    primary: 0x120f12, armor: 0x24171a, scarf: 0xff2a00, glow: 0xff2e00,
    swatchA: '#120f12', swatchB: '#ff2e00', cost: 1250
  },

  // ---- WATER (5) ----
  water_shadow: {
    id: 'water_shadow', elementId: 'water', styleKey: 'shadow',
    name: 'Tide Shadow', subtitle: 'Midnight navy cowl & glowing cyber-cyan twin ribbons',
    primary: 0x0f172a, armor: 0x1e293b, scarf: 0x00d8e8, glow: 0x00f0ff,
    swatchA: '#0f172a', swatchB: '#00f0ff', cost: 0
  },
  water_diver: {
    id: 'water_diver', elementId: 'water', styleKey: 'diver',
    name: 'Abyssal Diver', subtitle: 'Armored deep-sea brass visor dome & twin hydro tanks',
    primary: 0x1a3647, armor: 0xc2934b, scarf: 0x22d3ee, glow: 0x38f2ff,
    swatchA: '#1a3647', swatchB: '#c2934b', cost: 350
  },
  water_coral: {
    id: 'water_coral', elementId: 'water', styleKey: 'coral',
    name: 'Coral Ronin', subtitle: 'Pearl-white coat, turquoise wave hat & orbiting water halo',
    primary: 0xdcf4f7, armor: 0x1d8a99, scarf: 0x06b6d4, glow: 0x22f0ff,
    swatchA: '#dcf4f7', swatchB: '#1d8a99', cost: 600
  },
  water_kraken: {
    id: 'water_kraken', elementId: 'water', styleKey: 'kraken',
    name: 'Kraken Phantom', subtitle: 'Abyssal teal mantle with 4 glowing tentacle tails',
    primary: 0x0a2e36, armor: 0x134e5e, scarf: 0x2dd4bf, glow: 0x00ffd5,
    swatchA: '#0a2e36', swatchB: '#00ffd5', cost: 900
  },
  water_shogun: {
    id: 'water_shogun', elementId: 'water', styleKey: 'shogun',
    name: 'Tsunami Shogun', subtitle: 'Royal cobalt samurai armor & giant golden crescent crest',
    primary: 0x15356e, armor: 0x1e4ea1, scarf: 0x38bdf8, glow: 0x67e8f9,
    swatchA: '#15356e', swatchB: '#67e8f9', cost: 1250
  },

  // ---- ICE (5) ----
  ice_spectre: {
    id: 'ice_spectre', elementId: 'ice', styleKey: 'spectre',
    name: 'Frost Spectre', subtitle: 'Glacial white armor, spiked crystal shoulders & frost cloak',
    primary: 0xd8ecf7, armor: 0x9ed4ee, scarf: 0xb8e6fa, glow: 0x70e0ff,
    swatchA: '#d8ecf7', swatchB: '#70e0ff', cost: 0
  },
  ice_yeti: {
    id: 'ice_yeti', elementId: 'ice', styleKey: 'yeti',
    name: 'Yeti Striker', subtitle: 'Heavy fur-trimmed snow parka hood, goggles & frost fists',
    primary: 0xeef6fc, armor: 0x4b7496, scarf: 0xffffff, glow: 0x38e8ff,
    swatchA: '#eef6fc', swatchB: '#4b7496', cost: 350
  },
  ice_valkyrie: {
    id: 'ice_valkyrie', elementId: 'ice', styleKey: 'valkyrie',
    name: 'Crystal Valkyrie', subtitle: 'Diamond-ice tiara crown & twin translucent crystal wings',
    primary: 0xc2d8eb, armor: 0x6bb8e8, scarf: 0xe0f7ff, glow: 0x99f2ff,
    swatchA: '#6bb8e8', swatchB: '#e0f7ff', cost: 600
  },
  ice_knight: {
    id: 'ice_knight', elementId: 'ice', styleKey: 'knight',
    name: 'Glacier Knight', subtitle: 'Full medieval arctic helm with glowing T-visor & icicle spikes',
    primary: 0x2c4766, armor: 0x8cc8eb, scarf: 0xbae6fd, glow: 0x66e8ff,
    swatchA: '#2c4766', swatchB: '#8cc8eb', cost: 900
  },
  ice_aurora: {
    id: 'ice_aurora', elementId: 'ice', styleKey: 'aurora',
    name: 'Aurora Monk', subtitle: 'Iridescent teal-white robes & floating prism diamond halo',
    primary: 0x1b4254, armor: 0x5eead4, scarf: 0xa7f3d0, glow: 0x7efce8,
    swatchA: '#1b4254', swatchB: '#5eead4', cost: 1250
  },

  // ---- THUNDER (5) ----
  thunder_shaman: {
    id: 'thunder_shaman', elementId: 'thunder', styleKey: 'shaman',
    name: 'Storm Shaman', subtitle: 'Violet-black storm coat, volt lapels & horned mask',
    primary: 0x1d1630, armor: 0x2d2248, scarf: 0xffe600, glow: 0xffe600,
    swatchA: '#1d1630', swatchB: '#ffe600', cost: 0
  },
  thunder_raijin: {
    id: 'thunder_raijin', elementId: 'thunder', styleKey: 'raijin',
    name: 'Cyber Raijin', subtitle: 'Ring of 6 floating golden thunder drums & spiked neon crest',
    primary: 0x161626, armor: 0x2e2e4f, scarf: 0xffd000, glow: 0xfff033,
    swatchA: '#161626', swatchB: '#ffd000', cost: 350
  },
  thunder_mecha: {
    id: 'thunder_mecha', elementId: 'thunder', styleKey: 'mecha',
    name: 'Volt Mecha', subtitle: 'Robotic V-fin helmet, yellow exo-chest & twin arc thrusters',
    primary: 0xe6c822, armor: 0x272d38, scarf: 0xfff366, glow: 0x00f5ff,
    swatchA: '#e6c822', swatchB: '#272d38', cost: 600
  },
  thunder_kitsune: {
    id: 'thunder_kitsune', elementId: 'thunder', styleKey: 'kitsune',
    name: 'Neon Kitsune', subtitle: 'White-violet cyber jacket, electric fox ears & 3 radiant tails',
    primary: 0xf0eefc, armor: 0x4c1d95, scarf: 0xfacc15, glow: 0xffe600,
    swatchA: '#f0eefc', swatchB: '#7c3aed', cost: 900
  },
  thunder_ghost: {
    id: 'thunder_ghost', elementId: 'thunder', styleKey: 'ghost',
    name: 'Plasma Ghost', subtitle: 'Sleek trench coat, neon-rimmed cyber hat & lightning visor',
    primary: 0x14171f, armor: 0x252c3b, scarf: 0xffee33, glow: 0xfff200,
    swatchA: '#14171f', swatchB: '#ffee33', cost: 1250
  }
};

// 12 AUTO-TRIGGERED ELEMENTAL POWERS (3 per Element — release automatically when approaching guards!)
export const ELEMENT_POWERS = {
  // ---- FIRE POWERS ----
  fire_dash: {
    id: 'fire_dash', elementId: 'fire', kind: 'dash',
    name: 'Pyro Blade Dash', badge: 'AUTO DASH', icon: '🔥',
    summary: 'Auto-lunges in a blazing dash-slash with ember scorch burst.',
    range: 3.05, cadence: 0.34, aoeRadius: 1.5, speedMul: 1.02, cost: 0
  },
  fire_fireball: {
    id: 'fire_fireball', elementId: 'fire', kind: 'fireball',
    name: 'Fireball Barrage', badge: 'HOMING BLAST', icon: '☄️',
    summary: 'Auto-fires homing explosive fireballs from range that splash nearby guards.',
    range: 5.3, cadence: 0.62, aoeRadius: 2.2, speedMul: 1.0, cost: 450
  },
  fire_nova: {
    id: 'fire_nova', elementId: 'fire', kind: 'nova',
    name: 'Inferno Nova', badge: 'MAGMA AOE', icon: '🌋',
    summary: 'Auto-erupts a molten blast ring eliminating all guards in close-mid range.',
    range: 3.7, cadence: 0.68, aoeRadius: 3.7, speedMul: 0.98, cost: 850
  },

  // ---- WATER POWERS ----
  water_fang: {
    id: 'water_fang', elementId: 'water', kind: 'dash',
    name: 'Hydro Fang', badge: 'MIST STRIKE', icon: '💧',
    summary: 'Silent fluid takedown dash that drops a brief 1.6s stealth mist veil.',
    range: 2.95, cadence: 0.32, aoeRadius: 0, speedMul: 1.06, cost: 0
  },
  water_vortex: {
    id: 'water_vortex', elementId: 'water', kind: 'pull',
    name: 'Vortex Pull', badge: 'MAGNETIC PULL', icon: '🌀',
    summary: 'Auto-casts a whirlpool tether that yanks guards straight to you & KOs them!',
    range: 5.4, cadence: 0.66, aoeRadius: 1.4, speedMul: 1.02, cost: 450
  },
  water_whip: {
    id: 'water_whip', elementId: 'water', kind: 'arc',
    name: 'Tidal Surge', badge: 'SHIELD PIERCE', icon: '🌊',
    summary: 'Auto-unleashes a sweeping hydro wave that pierces front shields & hits multiple foes.',
    range: 4.3, cadence: 0.58, aoeRadius: 2.8, speedMul: 1.03, cost: 850
  },

  // ---- ICE POWERS ----
  ice_kunai: {
    id: 'ice_kunai', elementId: 'ice', kind: 'projectile',
    name: 'Frost Kunai Volley', badge: 'RANGED SHARD', icon: '❄️',
    summary: 'Auto-hurls piercing ice shards from range that freeze & shatter guards.',
    range: 5.5, cadence: 0.56, aoeRadius: 1.6, speedMul: 1.02, cost: 0
  },
  ice_pull: {
    id: 'ice_pull', elementId: 'ice', kind: 'pull',
    name: 'Cryo Tether', badge: 'FROST PULL', icon: '🧊',
    summary: 'Auto-hooks guards with a magnetic frost beam, pulling them in to shatter!',
    range: 5.3, cadence: 0.66, aoeRadius: 1.8, speedMul: 1.0, cost: 450
  },
  ice_impale: {
    id: 'ice_impale', elementId: 'ice', kind: 'strike',
    name: 'Glacial Impale', badge: 'CRYSTAL SPIKE', icon: '💎',
    summary: 'Auto-erupts giant ice spikes beneath guards (pierces shields + freezes nearby).',
    range: 4.9, cadence: 0.62, aoeRadius: 2.3, speedMul: 1.0, cost: 850
  },

  // ---- THUNDER POWERS ----
  thunder_strike: {
    id: 'thunder_strike', elementId: 'thunder', kind: 'strike',
    name: 'Lightning Strike', badge: 'SKY BOLT', icon: '⚡',
    summary: 'Auto-calls vertical lightning bolts onto guards & chain-stuns drones/fuse boxes!',
    range: 5.2, cadence: 0.58, aoeRadius: 3.4, speedMul: 1.02, cost: 0
  },
  thunder_magnet: {
    id: 'thunder_magnet', elementId: 'thunder', kind: 'pull',
    name: 'Mag-Pulse Grasp', badge: 'MAGNETIC PULL', icon: '🧲',
    summary: 'Electromagnetic tether automatically pulls guards straight to you & zaps them!',
    range: 5.6, cadence: 0.64, aoeRadius: 2.6, speedMul: 1.02, cost: 450
  },
  thunder_blink: {
    id: 'thunder_blink', elementId: 'thunder', kind: 'blink',
    name: 'Arc Blink', badge: 'WARP STRIKE', icon: '🌩️',
    summary: 'Instantly teleports behind guards in range with a stunning electric shockwave.',
    range: 4.9, cadence: 0.45, aoeRadius: 3.8, speedMul: 1.05, cost: 850
  }
};

export function getSkinsForElement(elementId) {
  return Object.values(ELEMENT_SKINS).filter(s => s.elementId === elementId);
}

export function getPowersForElement(elementId) {
  return Object.values(ELEMENT_POWERS).filter(p => p.elementId === elementId);
}

export function getElementStats(elementId, level = 1) {
  const lv = Math.max(1, Math.min(MAX_ELEMENT_LEVEL, level));
  const step = lv - 1;
  return {
    level: lv,
    rangeBonus: step * 0.32,
    aoeBonus: step * 0.28,
    cadenceMul: Math.max(0.68, 1.0 - step * 0.08),
    chainRadius: 3.4 + step * 0.65,
    stunDuration: 2.6 + step * 0.55,
    burnDuration: 3.2 + step * 0.7,
    summary: `+${Math.round(step * 12)}% Power Range · ${Math.round((1 - Math.max(0.68, 1 - step * 0.08)) * 100)}% Faster Trigger`
  };
}

export const PERKS = [
  { id: 'silentSpeed', title: '+25% Silent Speed', desc: 'Move 25% faster while staying quiet.', icon: '💨', tint: '#59e0b8' },
  { id: 'smokeOnRelease', title: 'Smoke on Release', desc: 'Lifting your thumb drops a 2.5s stealth smoke puff (6s CD).', icon: '🌫️', tint: '#adc2e0' },
  { id: 'coinMagnet', title: 'Wider Coin Magnet', desc: 'Pull coins & cash from 2.5× range and earn +20% cash.', icon: '🪙', tint: '#ffcc40' },
  { id: 'quickCooldown', title: 'Rapid Surge', desc: 'Auto-powers trigger 25% faster between enemies.', icon: '⏱️', tint: '#73b8ff' },
  { id: 'extendedReach', title: 'Shadow Reach', desc: '+22% auto-power trigger distance.', icon: '🎯', tint: '#ff7373' },
  { id: 'ghostStep', title: 'Ghost Step', desc: 'Silent on metal grates & faster stealth crouch.', icon: '👣', tint: '#9e8fff' },
  { id: 'comboMaster', title: 'Chain Momentum', desc: '+3s combo decay window & bigger combo steps.', icon: '⚡', tint: '#ff9e3d' },
  { id: 'blackoutAmp', title: 'Grid Saboteur', desc: 'Fuse box blackouts last +4s and stun nearby drones.', icon: '💡', tint: '#f5e052' }
];

export const ENEMY_STATS = {
  patrolGuard: { name: 'Patrol Guard', cash: 90, xp: 22 },
  laserSniper: { name: 'Laser Sniper', cash: 120, xp: 30 },
  shieldGuard: { name: 'Shield Guard', cash: 145, xp: 36 },
  detectorDrone: { name: 'Detector Drone', cash: 110, xp: 28 },
  bossWarden: { name: 'Facility Boss', cash: 650, xp: 180 }
};

const STORAGE_KEY = 'shadow_step_profile_v1';

export class ProgressionStore {
  constructor() {
    this.profile = this.load();
    this.enforceValid();
  }

  defaultProfile() {
    return {
      xp: 0,
      level: 1,
      cash: 450,
      totalContractsCleared: 0,
      totalKOs: 0,
      totalHacks: 0,
      ghostFloorsCleared: 0,
      bestCombo: 1.0,
      contractIndex: 0,
      unlockedElements: ['fire'],
      unlockedSkins: ['fire_ember', 'water_shadow', 'ice_spectre', 'thunder_shaman'],
      unlockedPowers: ['fire_dash', 'water_fang', 'ice_kunai', 'thunder_strike'],
      elementLevels: { fire: 1, water: 1, ice: 1, thunder: 1 },
      equippedElement: 'fire',
      equippedSkinByElement: {
        fire: 'fire_ember',
        water: 'water_shadow',
        ice: 'ice_spectre',
        thunder: 'thunder_shaman'
      },
      equippedPowerByElement: {
        fire: 'fire_dash',
        water: 'water_fang',
        ice: 'ice_kunai',
        thunder: 'thunder_strike'
      },
      soundEnabled: true
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.defaultProfile();
      const parsed = JSON.parse(raw);
      const def = this.defaultProfile();
      return {
        ...def,
        ...parsed,
        elementLevels: { ...def.elementLevels, ...(parsed.elementLevels || {}) },
        equippedSkinByElement: { ...def.equippedSkinByElement, ...(parsed.equippedSkinByElement || {}) },
        equippedPowerByElement: { ...def.equippedPowerByElement, ...(parsed.equippedPowerByElement || {}) },
        unlockedSkins: Array.isArray(parsed.unlockedSkins) ? [...new Set([...def.unlockedSkins, ...parsed.unlockedSkins])] : def.unlockedSkins,
        unlockedPowers: Array.isArray(parsed.unlockedPowers) ? [...new Set([...def.unlockedPowers, ...parsed.unlockedPowers])] : def.unlockedPowers
      };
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
    if (!Array.isArray(p.unlockedElements) || !p.unlockedElements.includes('fire')) {
      p.unlockedElements = ['fire'];
    }
    if (!ELEMENTS[p.equippedElement] || !p.unlockedElements.includes(p.equippedElement)) {
      p.equippedElement = 'fire';
    }
    for (const [eid, elem] of Object.entries(ELEMENTS)) {
      if (!p.unlockedSkins.includes(elem.defaultSkin)) p.unlockedSkins.push(elem.defaultSkin);
      if (!p.unlockedPowers.includes(elem.defaultPower)) p.unlockedPowers.push(elem.defaultPower);
      const eqSkin = p.equippedSkinByElement[eid];
      if (!ELEMENT_SKINS[eqSkin] || ELEMENT_SKINS[eqSkin].elementId !== eid || !p.unlockedSkins.includes(eqSkin)) {
        p.equippedSkinByElement[eid] = elem.defaultSkin;
      }
      const eqPow = p.equippedPowerByElement[eid];
      if (!ELEMENT_POWERS[eqPow] || ELEMENT_POWERS[eqPow].elementId !== eid || !p.unlockedPowers.includes(eqPow)) {
        p.equippedPowerByElement[eid] = elem.defaultPower;
      }
    }
    p.contractIndex = ((p.contractIndex || 0) % CONTRACTS.length + CONTRACTS.length) % CONTRACTS.length;
    this.save();
  }

  get currentContract() {
    return CONTRACTS[this.profile.contractIndex % CONTRACTS.length] || CONTRACTS[0];
  }

  cycleContract(delta = 1) {
    this.profile.contractIndex = (this.profile.contractIndex + delta + CONTRACTS.length) % CONTRACTS.length;
    this.save();
    return this.currentContract;
  }

  xpRequired(lvl = this.profile.level) {
    return 150 + (Math.max(1, lvl) - 1) * 115;
  }

  get levelProgress() {
    return Math.min(1, Math.max(0, this.profile.xp / Math.max(1, this.xpRequired())));
  }

  getElementLevel(id) {
    return Math.max(1, Math.min(MAX_ELEMENT_LEVEL, this.profile.elementLevels?.[id] || 1));
  }

  getLoadoutFor(elementId = this.profile.equippedElement, overrideSkinId = null, overridePowerId = null) {
    const elem = ELEMENTS[elementId] || ELEMENTS.fire;
    const skinId = overrideSkinId || this.profile.equippedSkinByElement[elem.id] || elem.defaultSkin;
    const powerId = overridePowerId || this.profile.equippedPowerByElement[elem.id] || elem.defaultPower;
    const lv = this.getElementLevel(elem.id);
    return {
      element: elem,
      skin: ELEMENT_SKINS[skinId] || ELEMENT_SKINS[elem.defaultSkin],
      power: ELEMENT_POWERS[powerId] || ELEMENT_POWERS[elem.defaultPower],
      elementLevel: lv,
      elementStats: getElementStats(elem.id, lv)
    };
  }

  get loadout() {
    return this.getLoadoutFor(this.profile.equippedElement);
  }

  isUnlocked(category, id) {
    const map = { skins: 'unlockedSkins', powers: 'unlockedPowers', elements: 'unlockedElements' };
    return this.profile[map[category]].includes(id);
  }

  canAfford(cost) {
    return this.profile.cash >= cost;
  }

  canUpgradeElement(id) {
    if (!this.isUnlocked('elements', id)) return false;
    const cur = this.getElementLevel(id);
    if (cur >= MAX_ELEMENT_LEVEL) return false;
    return this.profile.cash >= elementUpgradeCost(cur);
  }

  upgradeElement(id) {
    if (!this.canUpgradeElement(id)) return false;
    const cur = this.getElementLevel(id);
    const cost = elementUpgradeCost(cur);
    this.profile.cash -= cost;
    this.profile.elementLevels[id] = cur + 1;
    this.profile.equippedElement = id;
    this.save();
    return true;
  }

  equip(category, item) {
    if (!this.isUnlocked(category, item.id)) return false;
    if (category === 'elements') {
      this.profile.equippedElement = item.id;
    } else if (category === 'skins') {
      this.profile.equippedElement = item.elementId;
      this.profile.equippedSkinByElement[item.elementId] = item.id;
    } else if (category === 'powers') {
      this.profile.equippedElement = item.elementId;
      this.profile.equippedPowerByElement[item.elementId] = item.id;
    }
    this.save();
    return true;
  }

  purchaseAndEquip(category, item) {
    if (this.isUnlocked(category, item.id)) {
      this.equip(category, item);
      return { ok: true, purchased: false };
    }
    if (this.profile.cash < item.cost) return { ok: false, purchased: false };
    this.profile.cash -= item.cost;
    const unlockKey = { skins: 'unlockedSkins', powers: 'unlockedPowers', elements: 'unlockedElements' }[category];
    this.profile[unlockKey].push(item.id);
    // If buying a skin or power for an element, also unlock that element if needed? No — only show owned element's skins/powers or unlock element if bought directly!
    if (category === 'elements') {
      this.profile.equippedElement = item.id;
    } else if (category === 'skins') {
      if (!this.profile.unlockedElements.includes(item.elementId)) this.profile.unlockedElements.push(item.elementId);
      this.profile.equippedElement = item.elementId;
      this.profile.equippedSkinByElement[item.elementId] = item.id;
    } else if (category === 'powers') {
      if (!this.profile.unlockedElements.includes(item.elementId)) this.profile.unlockedElements.push(item.elementId);
      this.profile.equippedElement = item.elementId;
      this.profile.equippedPowerByElement[item.elementId] = item.id;
    }
    this.save();
    return { ok: true, purchased: true };
  }

  recordRun({ victory, cashEarned, xpEarned, kos, hacks, ghostFloors, maxCombo }) {
    const p = this.profile;
    p.cash += Math.max(0, cashEarned);
    p.totalKOs += Math.max(0, kos);
    p.totalHacks += Math.max(0, hacks);
    p.ghostFloorsCleared += Math.max(0, ghostFloors);
    if (maxCombo > p.bestCombo) p.bestCombo = maxCombo;
    if (victory) {
      p.totalContractsCleared += 1;
      // Automatically rotate to the next distinct contract facility on contract clear!
      p.contractIndex = (p.contractIndex + 1) % CONTRACTS.length;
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
    return { levelsGained, newLevel: p.level };
  }
}
