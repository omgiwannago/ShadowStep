// Core game definitions, Elemental Skill Upgrade Tiers (Lv 1–5), & localStorage persistence

export const MAX_ELEMENT_LEVEL = 5;

export function elementUpgradeCost(currentLevel) {
  return [0, 250, 450, 700, 1050][currentLevel] || 9999;
}

export function getElementStats(elementId, level = 1) {
  const lv = Math.max(1, Math.min(MAX_ELEMENT_LEVEL, level));
  const step = lv - 1;
  if (elementId === 'fire') {
    return {
      level: lv,
      cooldown: Math.max(4.5, 7.5 - step * 0.65),
      dashRange: 5.4 + step * 0.65,
      scorchRadius: 1.65 + step * 0.22,
      burnDuration: 3.5 + step * 0.8,
      summary: `Dash ${(5.4 + step * 0.65).toFixed(1)}m · CD ${Math.max(4.5, 7.5 - step * 0.65).toFixed(1)}s`
    };
  }
  if (elementId === 'water') {
    return {
      level: lv,
      cooldown: Math.max(6.2, 10.0 - step * 0.8),
      veilDuration: 3.5 + step * 0.75,
      veilSpeedMul: 1.0 + step * 0.06,
      summary: `Cloak ${(3.5 + step * 0.75).toFixed(1)}s · CD ${Math.max(6.2, 10.0 - step * 0.8).toFixed(1)}s`
    };
  }
  if (elementId === 'ice') {
    return {
      level: lv,
      cooldown: Math.max(4.2, 6.5 - step * 0.55),
      stunDuration: 4.5 + step * 0.85,
      aoeRadius: lv >= 3 ? 2.4 + (lv - 3) * 0.75 : 0,
      summary: `Stun ${(4.5 + step * 0.85).toFixed(1)}s${lv >= 3 ? ' + Frost AoE' : ''} · CD ${Math.max(4.2, 6.5 - step * 0.55).toFixed(1)}s`
    };
  }
  // thunder
  return {
    level: lv,
    cooldown: Math.max(5.5, 8.5 - step * 0.7),
    blinkRange: 6.6 + step * 0.75,
    chainRadius: 4.6 + step * 0.8,
    stunDuration: 3.0 + step * 0.55,
    summary: `Blink ${(6.6 + step * 0.75).toFixed(1)}m · Chain ${(4.6 + step * 0.8).toFixed(1)}m · CD ${Math.max(5.5, 8.5 - step * 0.7).toFixed(1)}s`
  };
}

export const ELEMENTS = {
  fire: {
    id: 'fire',
    name: 'Fire',
    skillName: 'Fire Dash',
    shortLabel: 'DASH',
    icon: '🔥',
    color: '#ff3e00',
    hex: 0xff3e00,
    cooldown: 7.5,
    reqLevel: 1,
    cost: 0,
    lookTag: 'Ember / Pyro Blade · Horned Visor',
    passive: 'Ember trails & burn damage over time on strikes.',
    active: 'Explosive forward lunge that scorches & breaks guard stances.'
  },
  water: {
    id: 'water',
    name: 'Water',
    skillName: 'Mist Veil',
    shortLabel: 'VEIL',
    icon: '💧',
    color: '#00f0ff',
    hex: 0x00f0ff,
    cooldown: 10.0,
    reqLevel: 2,
    cost: 450,
    lookTag: 'Base Shadow · Cyber Cyan Scarf',
    passive: 'Fluid trails & 55% quieter footsteps on metal grates.',
    active: 'Vanish in a translucent mist cloak (invisible to cones & sonar).'
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    skillName: 'Frost Kunai',
    shortLabel: 'KUNAI',
    icon: '❄️',
    color: '#70e0ff',
    hex: 0x70e0ff,
    cooldown: 6.5,
    reqLevel: 3,
    cost: 850,
    lookTag: 'Frost Spectre · Glacial Armor & Cape',
    passive: 'Chills and slows nearby guards & drones.',
    active: 'Throw a freezing kunai dart that stuns targets (AoE at Lv 3+).'
  },
  thunder: {
    id: 'thunder',
    name: 'Thunder',
    skillName: 'Arc Blink',
    shortLabel: 'BLINK',
    icon: '⚡',
    color: '#ffe600',
    hex: 0xffe600,
    cooldown: 8.5,
    reqLevel: 4,
    cost: 1300,
    lookTag: 'Storm Shaman · Volt Trench Coat',
    passive: 'Strikes chain-stun nearby electronics, fuse boxes & drones.',
    active: 'Instant lightning gap-closer that chains stun to nearby foes.'
  }
};

export const WEAPONS = {
  katana: {
    id: 'katana',
    name: 'Katana',
    badge: 'BALANCED',
    icon: '⚔️',
    summary: 'Balanced strike range & crisp takedown speed.',
    strikeRange: 2.45,
    takedownDuration: 0.17,
    speedMul: 1.0,
    sweepRadius: 0,
    reqLevel: 1,
    cost: 0
  },
  dualDaggers: {
    id: 'dualDaggers',
    name: 'Dual Daggers',
    badge: 'FAST KO',
    icon: '🗡️',
    summary: 'Fastest takedown (-35% dash time) & +8% move speed.',
    strikeRange: 2.20,
    takedownDuration: 0.11,
    speedMul: 1.08,
    sweepRadius: 0,
    reqLevel: 2,
    cost: 400
  },
  kunaiBlade: {
    id: 'kunaiBlade',
    name: 'Kunai Blade',
    badge: 'LONG REACH',
    icon: '🎯',
    summary: 'Extended strike reach (+24% auto-strike radius).',
    strikeRange: 3.0,
    takedownDuration: 0.19,
    speedMul: 1.02,
    sweepRadius: 0,
    reqLevel: 3,
    cost: 750
  },
  staff: {
    id: 'staff',
    name: 'Bo Staff',
    badge: 'WIDE SWEEP',
    icon: '🥢',
    summary: 'Wide sweep radius that briefly stuns nearby guards.',
    strikeRange: 2.70,
    takedownDuration: 0.21,
    speedMul: 0.98,
    sweepRadius: 2.75,
    reqLevel: 4,
    cost: 1100
  }
};

export const SKINS = {
  midnightClay: {
    id: 'midnightClay',
    name: 'Midnight Clay',
    subtitle: 'Matte obsidian cowl & crimson sash',
    primary: 0x242630,
    secondary: 0xc2333d,
    eye: 0xffdb73,
    swatchA: '#242630',
    swatchB: '#c2333d',
    reqLevel: 1,
    cost: 0
  },
  slateGhost: {
    id: 'slateGhost',
    name: 'Slate Ghost',
    subtitle: 'Concrete-silver stealth weave & cyan eyes',
    primary: 0x6b7585,
    secondary: 0xd1dbe6,
    eye: 0x59ebff,
    swatchA: '#6b7585',
    swatchB: '#d1dbe6',
    reqLevel: 2,
    cost: 350
  },
  emberRonin: {
    id: 'emberRonin',
    name: 'Ember Ronin',
    subtitle: 'Charcoal ceramic plates & molten wrap',
    primary: 0x38292b,
    secondary: 0xf26b2e,
    eye: 0xff8c38,
    swatchA: '#38292b',
    swatchB: '#f26b2e',
    reqLevel: 3,
    cost: 650
  },
  glacierShinobi: {
    id: 'glacierShinobi',
    name: 'Glacier Shinobi',
    subtitle: 'Arctic navy tunic & frost-white hood',
    primary: 0x29405c,
    secondary: 0xd6edfa,
    eye: 0x9ef0ff,
    swatchA: '#29405c',
    swatchB: '#d6edfa',
    reqLevel: 4,
    cost: 950
  },
  voltPhantom: {
    id: 'voltPhantom',
    name: 'Volt Phantom',
    subtitle: 'Graphite matte suit & neon volt trim',
    primary: 0x212624,
    secondary: 0xdbf538,
    eye: 0xe6ff4d,
    swatchA: '#212624',
    swatchB: '#dbf538',
    reqLevel: 5,
    cost: 1450
  }
};

export const PERKS = [
  { id: 'silentSpeed', title: '+25% Silent Speed', desc: 'Move 25% faster while staying quiet.', icon: '💨', tint: '#59e0b8' },
  { id: 'smokeOnRelease', title: 'Smoke on Release', desc: 'Lifting your thumb drops a 2.5s stealth smoke puff (6s CD).', icon: '🌫️', tint: '#adc2e0' },
  { id: 'coinMagnet', title: 'Wider Coin Magnet', desc: 'Pull coins & cash from 2.5× range and earn +20% cash.', icon: '🪙', tint: '#ffcc40' },
  { id: 'quickCooldown', title: 'Overclocked Skill', desc: 'Active elemental skill recharges 25% faster.', icon: '⏱️', tint: '#73b8ff' },
  { id: 'extendedReach', title: 'Shadow Reach', desc: '+20% auto-strike takedown range.', icon: '🎯', tint: '#ff7373' },
  { id: 'ghostStep', title: 'Ghost Step', desc: 'Silent on metal grates & faster bush/shadow hiding.', icon: '👣', tint: '#9e8fff' },
  { id: 'comboMaster', title: 'Chain Momentum', desc: '+3s combo decay window & bigger combo steps.', icon: '⚡', tint: '#ff9e3d' },
  { id: 'blackoutAmp', title: 'Grid Saboteur', desc: 'Fuse box blackouts last +4s and stun nearby drones.', icon: '💡', tint: '#f5e052' }
];

export const ENEMY_STATS = {
  patrolGuard: { name: 'Patrol Guard', cash: 90, xp: 22 },
  laserSniper: { name: 'Laser Sniper', cash: 120, xp: 30 },
  shieldGuard: { name: 'Shield Guard', cash: 145, xp: 36 },
  detectorDrone: { name: 'Detector Drone', cash: 110, xp: 28 },
  bossWarden: { name: 'Obsidian Warden', cash: 500, xp: 140 }
};

export const ZONES = {
  1: { name: 'ATRIUM', accent: 0x4db8f5, ambient: 0x2a3447 },
  2: { name: 'SERVER VAULT', accent: 0x38e0b8, ambient: 0x1f333d },
  3: { name: 'GLASS LAB', accent: 0x8fc7ff, ambient: 0x29384d },
  4: { name: 'EXEC WING', accent: 0xf0ad57, ambient: 0x332e38 },
  5: { name: 'PENTHOUSE', accent: 0xf5526b, ambient: 0x382433 }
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
      cash: 250,
      totalContractsCleared: 0,
      totalKOs: 0,
      totalHacks: 0,
      ghostFloorsCleared: 0,
      bestCombo: 1.0,
      unlockedSkins: ['midnightClay'],
      unlockedWeapons: ['katana'],
      unlockedElements: ['fire'],
      elementLevels: { fire: 1, water: 1, ice: 1, thunder: 1 },
      equippedSkin: 'midnightClay',
      equippedWeapon: 'katana',
      equippedElement: 'fire',
      soundEnabled: true
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.defaultProfile();
      const parsed = JSON.parse(raw);
      return {
        ...this.defaultProfile(),
        ...parsed,
        elementLevels: { fire: 1, water: 1, ice: 1, thunder: 1, ...(parsed.elementLevels || {}) }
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
    if (!p.unlockedSkins.includes('midnightClay')) p.unlockedSkins.push('midnightClay');
    if (!p.unlockedWeapons.includes('katana')) p.unlockedWeapons.push('katana');
    if (!p.unlockedElements.includes('fire')) p.unlockedElements.push('fire');
    if (!p.unlockedSkins.includes(p.equippedSkin)) p.equippedSkin = 'midnightClay';
    if (!p.unlockedWeapons.includes(p.equippedWeapon)) p.equippedWeapon = 'katana';
    if (!p.unlockedElements.includes(p.equippedElement)) p.equippedElement = 'fire';
    p.elementLevels = { fire: 1, water: 1, ice: 1, thunder: 1, ...(p.elementLevels || {}) };
    this.save();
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

  get loadout() {
    const elemId = this.profile.equippedElement;
    return {
      skin: SKINS[this.profile.equippedSkin],
      weapon: WEAPONS[this.profile.equippedWeapon],
      element: ELEMENTS[elemId],
      elementLevel: this.getElementLevel(elemId),
      elementStats: getElementStats(elemId, this.getElementLevel(elemId))
    };
  }

  isUnlocked(category, id) {
    const map = { skins: 'unlockedSkins', weapons: 'unlockedWeapons', elements: 'unlockedElements' };
    return this.profile[map[category]].includes(id);
  }

  canUnlock(category, item) {
    return !this.isUnlocked(category, item.id) &&
      this.profile.level >= item.reqLevel &&
      this.profile.cash >= item.cost;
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

  unlockOrEquip(category, item) {
    const unlockKey = { skins: 'unlockedSkins', weapons: 'unlockedWeapons', elements: 'unlockedElements' }[category];
    const equipKey = { skins: 'equippedSkin', weapons: 'equippedWeapon', elements: 'equippedElement' }[category];

    if (this.profile[unlockKey].includes(item.id)) {
      this.profile[equipKey] = item.id;
      this.save();
      return { ok: true, purchased: false };
    }
    if (!this.canUnlock(category, item)) return { ok: false, purchased: false };
    this.profile.cash -= item.cost;
    this.profile[unlockKey].push(item.id);
    this.profile[equipKey] = item.id;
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
    if (victory) p.totalContractsCleared += 1;

    p.xp += Math.max(0, xpEarned);
    let levelsGained = 0;
    while (p.xp >= this.xpRequired(p.level)) {
      p.xp -= this.xpRequired(p.level);
      p.level += 1;
      levelsGained += 1;
      p.cash += 100;
    }
    this.save();
    return { levelsGained, newLevel: p.level };
  }
}
