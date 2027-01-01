// Shadow Step (影行者) v9 — Strict Biome Registries, 5 Sequential Contracts,
// 20 Extravagant Non-Human Element-Locked Skins (5 Tiers × 4 Elements),
// 4 Distinct Gameplay Weapons, and Persistent { element, tierByElement, weapon } Store.

export const ROOM_TEMPLATES = ['atriumHub', 'lCorridor', 'splitLabs', 'mazeWing', 'commandBridge'];

// Hard Biome Prop & Enemy Whitelists (Enforced at generation time & verified by scripts/verify_layouts.mjs!)
export const BIOME_REGISTRIES = {
  corporate: {
    allowedProps: ['officeDesk', 'serverRack', 'glassPartition', 'displayCase', 'pottedPalm', 'locker', 'laserGate', 'fuseBox', 'vent', 'terminal', 'passcodeNote', 'metalGrate', 'carpet'],
    forbiddenProps: ['bambooGrove', 'stoneShrine', 'stoneLantern', 'stream', 'trapVine', 'ancientTree', 'chalkboard', 'teacherPodium', 'schoolDesk', 'labBench', 'steamPipe', 'conveyor', 'furnace', 'cryoPod', 'alienPylon', 'warpRing', 'tractorGrid'],
    allowedEnemies: ['patrolGuard', 'laserSniper', 'shieldGuard', 'detectorDrone', 'soundSensorGuard', 'vipTarget', 'bossWarden'],
    forbiddenEnemies: ['trackingHound', 'eliteTracker', 'scoutFalcon', 'crawlerBot', 'greyScout', 'plasmaStalker', 'carapaceBrute', 'orbitalEye']
  },
  jungle: {
    allowedProps: ['bambooGrove', 'stoneShrine', 'stoneLantern', 'stream', 'ancientTree', 'mossPillar', 'bush', 'trapVine', 'leafPatch', 'fuseBox', 'vent', 'terminal', 'passcodeNote', 'displayCase'],
    forbiddenProps: ['officeDesk', 'serverRack', 'glassPartition', 'locker', 'chalkboard', 'teacherPodium', 'schoolDesk', 'labBench', 'steamPipe', 'conveyor', 'furnace', 'cryoPod', 'alienPylon', 'warpRing'],
    allowedEnemies: ['patrolGuard', 'laserSniper', 'shieldGuard', 'detectorDrone', 'eliteTracker', 'soundSensorGuard', 'vipTarget', 'bossWarden'],
    forbiddenEnemies: ['crawlerBot', 'greyScout', 'plasmaStalker', 'carapaceBrute', 'orbitalEye']
  },
  academy: {
    // Classroom & Science Floor: STRICTLY ZERO dogs/hounds, ZERO jungle props, ZERO corporate server racks!
    allowedProps: ['chalkboard', 'teacherPodium', 'schoolDesk', 'labBench', 'bookshelf', 'locker', 'vendingMachine', 'displayCase', 'fuseBox', 'vent', 'terminal', 'passcodeNote', 'carpet', 'metalGrate'],
    forbiddenProps: ['bambooGrove', 'stoneShrine', 'stoneLantern', 'stream', 'trapVine', 'ancientTree', 'officeDesk', 'serverRack', 'glassPartition', 'steamPipe', 'conveyor', 'furnace', 'cryoPod', 'alienPylon', 'warpRing', 'trackingHound'],
    allowedEnemies: ['patrolGuard', 'laserSniper', 'shieldGuard', 'soundSensorGuard', 'vipTarget', 'bossWarden'],
    forbiddenEnemies: ['eliteTracker', 'trackingHound', 'detectorDrone', 'scoutFalcon', 'crawlerBot', 'greyScout', 'plasmaStalker', 'carapaceBrute', 'orbitalEye']
  },
  industrial: {
    allowedProps: ['steamPipe', 'furnace', 'conveyor', 'cargoCrate', 'oilDrum', 'steamVent', 'locker', 'metalGrate', 'laserGate', 'fuseBox', 'vent', 'terminal', 'passcodeNote', 'displayCase'],
    forbiddenProps: ['officeDesk', 'serverRack', 'schoolDesk', 'chalkboard', 'teacherPodium', 'labBench', 'bambooGrove', 'stoneShrine', 'stream', 'trapVine', 'cryoPod', 'alienPylon', 'warpRing'],
    allowedEnemies: ['patrolGuard', 'laserSniper', 'shieldGuard', 'detectorDrone', 'soundSensorGuard', 'vipTarget', 'bossWarden'],
    forbiddenEnemies: ['trackingHound', 'eliteTracker', 'scoutFalcon', 'greyScout', 'plasmaStalker', 'carapaceBrute', 'orbitalEye']
  },
  alien: {
    allowedProps: ['cryoPod', 'alienPylon', 'warpRing', 'tractorGrid', 'lowGravZone', 'bioSpore', 'steamVent', 'gelFloor', 'alloyGrate', 'fuseBox', 'terminal', 'passcodeNote', 'displayCase'],
    forbiddenProps: ['officeDesk', 'serverRack', 'schoolDesk', 'chalkboard', 'teacherPodium', 'labBench', 'locker', 'bambooGrove', 'stoneShrine', 'stream', 'trapVine', 'conveyor', 'furnace'],
    allowedEnemies: ['patrolGuard', 'laserSniper', 'shieldGuard', 'detectorDrone', 'soundSensorGuard', 'vipTarget', 'bossWarden'],
    forbiddenEnemies: ['trackingHound', 'eliteTracker', 'scoutFalcon', 'crawlerBot']
  }
};

export const CONTRACTS = [
  {
    number: 1,
    id: 'obsidianSpire',
    name: 'NEO-TOKYO PENTHOUSE',
    subtitle: 'Glass Atrium · Corporate Security',
    badge: 'CONTRACT 1',
    biome: 'corporate',
    accent: '#38e8ff',
    accentHex: 0x38e8ff,
    secondaryHex: 0xff3b5c,
    bgHex: 0x1d2b3e,
    floorTints: { 1: 0x627794, 2: 0x5c708c, 3: 0x697fa0, 4: 0x576b87, 5: 0x536682 },
    wallTint: 0x8ea6c2,
    plinthHex: 0x26384f,
    ambientHex: 0xc2d8f0,
    sunHex: 0xf4f9ff,
    bossName: 'Obsidian Warden',
    bossTitle: 'CYBER-SHIELD COMMANDER',
    bossStyle: 'warden',
    templates: { 1: 'atriumHub', 2: 'splitLabs', 3: 'lCorridor', 4: 'mazeWing', 5: 'commandBridge' },
    zones: {
      1: { name: 'GLASS ATRIUM', accent: 0x38e8ff },
      2: { name: 'DETENTION WING', accent: 0x38f59e },
      3: { name: 'VAULT GALLERY', accent: 0xa78bfa },
      4: { name: 'SERVER MAZE', accent: 0xff9f43 },
      5: { name: 'SKYLINE HELIPAD', accent: 0xff3b5c }
    },
    missions: { 1: 'keycardCourier', 2: 'sniperOverwatch', 3: 'hostageRescue', 4: 'ghostHeist', 5: 'boss' }
  },
  {
    number: 2,
    id: 'bambooJungle',
    name: 'WHISPERING BAMBOO',
    subtitle: 'Ancient Shrines · Moonlit Stream',
    badge: 'CONTRACT 2',
    biome: 'jungle',
    accent: '#4cf59e',
    accentHex: 0x4cf59e,
    secondaryHex: 0xffb703,
    bgHex: 0x162920,
    floorTints: { 1: 0x465e4d, 2: 0x415848, 3: 0x4a6351, 4: 0x3d5243, 5: 0x394d3f },
    wallTint: 0x3e5945,
    plinthHex: 0x1d3325,
    ambientHex: 0xbde0c8,
    sunHex: 0xeeffea,
    bossName: 'Warden Kage-Maru',
    bossTitle: 'PHANTOM HUNTER LORD',
    bossStyle: 'hunter',
    templates: { 1: 'lCorridor', 2: 'atriumHub', 3: 'mazeWing', 4: 'splitLabs', 5: 'commandBridge' },
    zones: {
      1: { name: 'BAMBOO GROVE', accent: 0x4cf59e },
      2: { name: 'LANTERN STREAM', accent: 0x38e8ff },
      3: { name: 'SNIPER CANOPY', accent: 0xffd647 },
      4: { name: 'ROOT CATACOMBS', accent: 0xff7b42 },
      5: { name: 'MOONLIT ALTAR', accent: 0xff425e }
    },
    missions: { 1: 'sabotageKeypad', 2: 'hostageRescue', 3: 'sniperOverwatch', 4: 'speedExtraction', 5: 'boss' }
  },
  {
    number: 3,
    id: 'stJudesAcademy',
    name: "ST. JUDE'S ACADEMY",
    subtitle: 'Classroom & Science Lab · Night Wardens',
    badge: 'CONTRACT 3',
    biome: 'academy',
    accent: '#ffd166',
    accentHex: 0xffd166,
    secondaryHex: 0x4db8ff,
    bgHex: 0x2a2533,
    floorTints: { 1: 0x9c8268, 2: 0x947b62, 3: 0xa68a6f, 4: 0x8c745c, 5: 0x856d57 },
    wallTint: 0xc7bea9,
    plinthHex: 0x3c3229,
    ambientHex: 0xf2e6d0,
    sunHex: 0xfff8ea,
    bossName: 'Clockwork Dean Voss',
    bossTitle: 'MIDNIGHT WARDEN KEEPER',
    bossStyle: 'warden',
    templates: { 1: 'splitLabs', 2: 'lCorridor', 3: 'atriumHub', 4: 'mazeWing', 5: 'commandBridge' },
    zones: {
      1: { name: 'SCIENCE LAB', accent: 0x38e8ff },
      2: { name: 'LECTURE HALL', accent: 0xffd166 },
      3: { name: 'TROPHY ARCHIVE', accent: 0xc084fc },
      4: { name: 'OVERWATCH COURTYARD', accent: 0xff8c42 },
      5: { name: 'CLOCKTOWER HALL', accent: 0xff3b5c }
    },
    missions: { 1: 'sabotageKeypad', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'sniperOverwatch', 5: 'boss' }
  },
  {
    number: 4,
    id: 'industrialCore',
    name: 'INDUSTRIAL CORE',
    subtitle: 'Steam Pipes · Furnaces · Conveyors',
    badge: 'CONTRACT 4',
    biome: 'industrial',
    accent: '#ff7b38',
    accentHex: 0xff7b38,
    secondaryHex: 0xffd647,
    bgHex: 0x2e201b,
    floorTints: { 1: 0x856f63, 2: 0x7d675c, 3: 0x8c7569, 4: 0x756056, 5: 0x6e5a50 },
    wallTint: 0xa6897a,
    plinthHex: 0x3d2a22,
    ambientHex: 0xecc6b0,
    sunHex: 0xfff0dc,
    bossName: 'Overseer Vulcan',
    bossTitle: 'FURNACE EXO-JUGGERNAUT',
    bossStyle: 'magma',
    templates: { 1: 'mazeWing', 2: 'splitLabs', 3: 'lCorridor', 4: 'atriumHub', 5: 'commandBridge' },
    zones: {
      1: { name: 'STEAM CONDUITS', accent: 0xff7b38 },
      2: { name: 'CATWALK OVERWATCH', accent: 0x4cf59e },
      3: { name: 'SMELTER LOCKUP', accent: 0xffd647 },
      4: { name: 'BLAST CORE', accent: 0xff5242 },
      5: { name: 'FURNACE BRIDGE', accent: 0xff2e44 }
    },
    missions: { 1: 'keycardCourier', 2: 'sniperOverwatch', 3: 'hostageRescue', 4: 'speedExtraction', 5: 'boss' }
  },
  {
    number: 5,
    id: 'orbiterXMothership',
    name: 'ORBITER-X MOTHERSHIP',
    subtitle: 'Alien UFO · Cryo-Pods · Low-G Deep Space',
    badge: 'CONTRACT 5 · ENDGAME',
    biome: 'alien',
    accent: '#c04dff',
    accentHex: 0xc04dff,
    secondaryHex: 0x4dff88,
    bgHex: 0x1d163a,
    floorTints: { 1: 0x63558c, 2: 0x5c4f82, 3: 0x6b5c96, 4: 0x564a7a, 5: 0x504473 },
    wallTint: 0x8675b8,
    plinthHex: 0x261d4a,
    ambientHex: 0xd0c2f7,
    sunHex: 0xf2ebff,
    bossName: 'The Archon Commander',
    bossTitle: 'SUPREME ALIEN OVERLORD',
    bossStyle: 'archon',
    templates: { 1: 'atriumHub', 2: 'lCorridor', 3: 'splitLabs', 4: 'mazeWing', 5: 'commandBridge' },
    zones: {
      1: { name: 'PLASMA CONDUIT BAY', accent: 0xc04dff },
      2: { name: 'CRYO-STASIS DECK', accent: 0x4dff88 },
      3: { name: 'STAR CORE SANCTUM', accent: 0x38f2ff },
      4: { name: 'STALKER OBSERVATORY', accent: 0xff52c8 },
      5: { name: 'ARCHON BRIDGE', accent: 0xc04dff }
    },
    missions: { 1: 'sabotageAlien', 2: 'hostageRescue', 3: 'ghostHeist', 4: 'sniperOverwatch', 5: 'boss' }
  }
];

export function getContractByNumber(num) {
  return CONTRACTS.find(c => c.number === num) || CONTRACTS[0];
}

export function getDifficultyParams(contractNumber, floorIndex) {
  const cIdx = Math.max(0, contractNumber - 1);
  const fIdx = Math.max(0, floorIndex - 1);
  return {
    extraGuards: Math.min(5, Math.floor(fIdx * 1.1) + Math.floor(cIdx * 0.6)),
    visionRangeMul: 1.0 + cIdx * 0.08 + fIdx * 0.04,
    patrolSpeedMul: 1.0 + cIdx * 0.07 + fIdx * 0.05,
    sweepSpeedMul: 1.0 + cIdx * 0.12 + fIdx * 0.09,
    reactionMul: 1.0 + cIdx * 0.16 + fIdx * 0.08,
    alertDuration: Math.max(7.5, 11.5 - cIdx * 0.7),
    reinforcementsOnAlarm: contractNumber >= 2 ? Math.min(2, 1 + Math.floor(cIdx / 2)) : 0
  };
}

// =========================================================================
// 4 ELEMENTS (Tactical Short-to-Mid Range, 3 Charges, Tighter Cooldowns)
// =========================================================================
export const ELEMENTS = {
  fire: {
    id: 'fire',
    name: 'Fire',
    skillName: 'Pyro Fireball',
    shortLabel: 'FIREBALL',
    icon: '🔥',
    color: '#ff5a26',
    hex: 0xff5a26,
    glowHex: 0xff9238,
    cooldown: 6.8,
    range: 5.0,
    maxCharges: 3,
    arcHalfAngle: 0.28,
    summary: 'Short-to-mid-range 3D Fireball that explodes, scorches, applies Burn DoT, and cremates corpses to ash in 2s.',
    passive: 'Scorch Burn DoT · 2s Corpse Cremation',
    reqLevel: 1,
    cost: 0
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    skillName: 'Frost Volley',
    shortLabel: 'SHARDS',
    icon: '❄️',
    color: '#4de8ff',
    hex: 0x4de8ff,
    glowHex: 0x99f6ff,
    cooldown: 7.2,
    range: 4.8,
    maxCharges: 3,
    arcHalfAngle: 0.36,
    summary: 'Fires a tactical Frost Volley encasing targets in faceted ice blocks. Strike frozen enemies to shatter + AoE chill!',
    passive: 'Ice Encasement · Shatter AoE Chill',
    reqLevel: 1,
    cost: 280
  },
  thunder: {
    id: 'thunder',
    name: 'Thunder',
    skillName: 'Chain Bolt',
    shortLabel: 'BOLT',
    icon: '⚡',
    color: '#ffe033',
    hex: 0xffe033,
    glowHex: 0xfff580,
    cooldown: 7.0,
    range: 4.8,
    maxCharges: 3,
    arcHalfAngle: 0.34,
    summary: 'Fires a forked 3D lightning bolt that arcs across nearby guards, fuse boxes, metal grates, and alien pylons with stun.',
    passive: 'Forked 3D Chain Arc · Electronics Stun',
    reqLevel: 2,
    cost: 420
  },
  magnetic: {
    id: 'magnetic',
    name: 'Magnetic',
    skillName: 'Gravity Lift',
    shortLabel: 'LIFT',
    icon: '🧲',
    color: '#b86bff',
    hex: 0xb86bff,
    glowHex: 0xd9a6ff,
    cooldown: 7.8,
    range: 4.6,
    maxCharges: 3,
    arcHalfAngle: 0.38,
    summary: 'Hold to levitate a nearby target mid-air with orbiting debris; release to SLAM them down in a shield-crushing shockwave.',
    passive: 'Hold Levitate · Release Crater Slam',
    reqLevel: 2,
    cost: 520
  }
};

// =========================================================================
// 20 EXTRAVAGANT NON-HUMAN ELEMENT-LOCKED SKINS (5 Tiers × 4 Elements)
// Directly anchored to creatures_fire_ice.png & creatures_thunder_mag.png!
// =========================================================================
export const ELEMENT_SKINS = [
  // --- FIRE (5 Tiers) ---
  {
    id: 'fire_t1', elementId: 'fire', tier: 1,
    name: 'Magma Spirit Lantern', species: 'Pyro Construct', glyph: '🏮',
    subtitle: 'Floating charred-iron spirit lantern with blazing flame crown & ember claws',
    bodyForm: 'fire_lantern',
    primary: 0x2a1b1d, secondary: 0x5c261c, accent: 0xff5a26, glow: 0xffb732,
    swatchA: '#2a1b1d', swatchB: '#ff7b26', reqLevel: 1, cost: 0
  },
  {
    id: 'fire_t2', elementId: 'fire', tier: 2,
    name: 'Ember Lava Stalker', species: 'Cinder Beast', glyph: '🔥',
    subtitle: 'Crouched magma-veined stalker with smoldering dorsal spines & molten claws',
    bodyForm: 'fire_stalker',
    primary: 0x221619, secondary: 0x7a241b, accent: 0xff4d1f, glow: 0xffa630,
    swatchA: '#3d1616', swatchB: '#ff5226', reqLevel: 1, cost: 260
  },
  {
    id: 'fire_t3', elementId: 'fire', tier: 3,
    name: 'Volcanic Fox-Chimera', species: 'Quadruped Chimera', glyph: '🦊',
    subtitle: 'Quadruped obsidian-lava fox with blazing mane, magma cracks & twin flank blades',
    bodyForm: 'fire_fox_chimera',
    primary: 0x1e171b, secondary: 0x8f2918, accent: 0xff6b26, glow: 0xffc83b,
    swatchA: '#1e171b', swatchB: '#ff8526', reqLevel: 2, cost: 460
  },
  {
    id: 'fire_t4', elementId: 'fire', tier: 4,
    name: 'Magma-Crested Brute', species: 'Obsidian Juggernaut', glyph: '👹',
    subtitle: 'Hulking volcanic horned brute with glowing dorsal lava vents & scorched plates',
    bodyForm: 'fire_brute',
    primary: 0x1a1214, secondary: 0x6e1a14, accent: 0xff3b1f, glow: 0xffa02e,
    swatchA: '#2e1010', swatchB: '#ff4226', reqLevel: 3, cost: 720
  },
  {
    id: 'fire_t5', elementId: 'fire', tier: 5,
    name: 'Celestial Kitsune-Dragon Sovereign', species: 'Mythic Sovereign', glyph: '🐉',
    subtitle: 'Six blazing fox tails, floating solar halo ring, gilded draconic plates & twin sunblades',
    bodyForm: 'fire_kitsune_dragon',
    primary: 0x2b1416, secondary: 0xb83518, accent: 0xffb732, glow: 0xffe066,
    swatchA: '#7a1914', swatchB: '#ffd647', reqLevel: 4, cost: 1150
  },

  // --- ICE (5 Tiers) ---
  {
    id: 'ice_t1', elementId: 'ice', tier: 1,
    name: 'Frost-Crystal Wisp', species: 'Glacial Spirit', glyph: '🧊',
    subtitle: 'Hovering icy flame-crowned spirit with diamond core & orbiting crystal shards',
    bodyForm: 'ice_wisp',
    primary: 0x182a42, secondary: 0x3b82b8, accent: 0x7dd3fc, glow: 0xb8f4ff,
    swatchA: '#182a42', swatchB: '#7dd3fc', reqLevel: 1, cost: 0
  },
  {
    id: 'ice_t2', elementId: 'ice', tier: 2,
    name: 'Rime Prowler', species: 'Permafrost Hound', glyph: '🐺',
    subtitle: 'Low frost-armored prowler with jagged icicle crest & mist-trailing claws',
    bodyForm: 'ice_prowler',
    primary: 0x162436, secondary: 0x2e6494, accent: 0x56d8ff, glow: 0xa5f3fc,
    swatchA: '#162436', swatchB: '#38bdf8', reqLevel: 1, cost: 260
  },
  {
    id: 'ice_t3', elementId: 'ice', tier: 3,
    name: 'Glacial Mantis-Lynx', species: 'Crystal Quadruped', glyph: '❄️',
    subtitle: 'Quadruped frost-plated lynx with translucent crystal wings & curved ice mantis-blades',
    bodyForm: 'ice_mantis_lynx',
    primary: 0x1a283d, secondary: 0x4b8ec2, accent: 0x7de8ff, glow: 0xd4f8ff,
    swatchA: '#1a283d', swatchB: '#7de8ff', reqLevel: 2, cost: 460
  },
  {
    id: 'ice_t4', elementId: 'ice', tier: 4,
    name: 'Shard-Mantled Stalker', species: 'Glacial Knight', glyph: '💠',
    subtitle: 'Dark obsidian under-carapace crowned with faceted crystalline spires & frost mantle',
    bodyForm: 'ice_shard_stalker',
    primary: 0x121926, secondary: 0x275480, accent: 0x4de8ff, glow: 0x9ef4ff,
    swatchA: '#121926', swatchB: '#4de8ff', reqLevel: 3, cost: 720
  },
  {
    id: 'ice_t5', elementId: 'ice', tier: 5,
    name: 'Aurora-Seraph Construct', species: 'Celestial Seraph', glyph: '🪽',
    subtitle: 'Four iridescent aurora-crystal wings, floating star-halo & twin glacial greatswords',
    bodyForm: 'ice_aurora_seraph',
    primary: 0x162038, secondary: 0x5b6fe6, accent: 0x7df3ff, glow: 0xd8b4fe,
    swatchA: '#3b4fb8', swatchB: '#7df3ff', reqLevel: 4, cost: 1150
  },

  // --- THUNDER (5 Tiers) ---
  {
    id: 'thunder_t1', elementId: 'thunder', tier: 1,
    name: 'Sparking Coil-Beetle Wisp', species: 'Biomech Scarab', glyph: '🪲',
    subtitle: 'Hovering dark-navy stag beetle with glowing tesla pincers & buzzing translucent wings',
    bodyForm: 'thunder_beetle',
    primary: 0x181c30, secondary: 0x3b4875, accent: 0xffe033, glow: 0xfff380,
    swatchA: '#181c30', swatchB: '#ffe033', reqLevel: 1, cost: 0
  },
  {
    id: 'thunder_t2', elementId: 'thunder', tier: 2,
    name: 'Volt Chaser', species: 'Arc Beast', glyph: '⚡',
    subtitle: 'Agile blue-gold lightning stalker with crackling mane spikes & twin spark gauntlets',
    bodyForm: 'thunder_chaser',
    primary: 0x162038, secondary: 0x2f5496, accent: 0xffd633, glow: 0x60d8ff,
    swatchA: '#162038', swatchB: '#ffd633', reqLevel: 1, cost: 260
  },
  {
    id: 'thunder_t3', elementId: 'thunder', tier: 3,
    name: 'Storm-Raijin Lynx', species: 'Raijin Feline', glyph: '🌩️',
    subtitle: 'Fierce feline storm warrior with crackling tesla horns, storm scarf & electric tail',
    bodyForm: 'thunder_raijin_lynx',
    primary: 0x1d2338, secondary: 0x3d558c, accent: 0xffe033, glow: 0x5ce8ff,
    swatchA: '#1d2338', swatchB: '#5ce8ff', reqLevel: 2, cost: 460
  },
  {
    id: 'thunder_t4', elementId: 'thunder', tier: 4,
    name: 'Thunderbird Shinobi', species: 'Avian Raptor', glyph: '🦅',
    subtitle: 'Armored lightning raptor with sharp feathered golden crest, winged pauldrons & arc talons',
    bodyForm: 'thunder_bird',
    primary: 0x1b2642, secondary: 0x3f5e9e, accent: 0xffc82e, glow: 0x7df3ff,
    swatchA: '#1b2642', swatchB: '#ffc82e', reqLevel: 3, cost: 720
  },
  {
    id: 'thunder_t5', elementId: 'thunder', tier: 5,
    name: 'Raijin-Wyvern Sovereign', species: 'Mythic Wyvern', glyph: '🐲',
    subtitle: 'Horned storm dragon with floating Raijin taiko thunder drums, scaled wings & twin glaives',
    bodyForm: 'thunder_wyvern',
    primary: 0x171a33, secondary: 0x454f8c, accent: 0xffd633, glow: 0x60f0ff,
    swatchA: '#232859', swatchB: '#ffe033', reqLevel: 4, cost: 1150
  },

  // --- MAGNETIC / GRAVITY (5 Tiers) ---
  {
    id: 'magnetic_t1', elementId: 'magnetic', tier: 1,
    name: 'Ferro-Core Orb', species: 'Singularity Core', glyph: '🔮',
    subtitle: 'Segmented floating iron core with glowing violet singularity eye & orbiting magnetic shards',
    bodyForm: 'mag_orb',
    primary: 0x201e2e, secondary: 0x443d5e, accent: 0xb86bff, glow: 0xe2b3ff,
    swatchA: '#201e2e', swatchB: '#b86bff', reqLevel: 1, cost: 0
  },
  {
    id: 'magnetic_t2', elementId: 'magnetic', tier: 2,
    name: 'Lodestone Sentry', species: 'Floating Construct', glyph: '🧲',
    subtitle: 'Faceted dark-iron construct with magnetically detached floating arms & levitating blades',
    bodyForm: 'mag_sentry',
    primary: 0x1d1c29, secondary: 0x4a4661, accent: 0xa855f7, glow: 0xd8b4fe,
    swatchA: '#1d1c29', swatchB: '#a855f7', reqLevel: 1, cost: 260
  },
  {
    id: 'magnetic_t3', elementId: 'magnetic', tier: 3,
    name: 'Lodestone-Golem Stalker', species: 'Monolith Golem', glyph: '🪨',
    subtitle: 'Segmented magnetic mineral brute with levitating monolith pauldrons & rail-blades',
    bodyForm: 'mag_golem',
    primary: 0x1a1826, secondary: 0x3d3854, accent: 0xb86bff, glow: 0xd98cff,
    swatchA: '#272338', swatchB: '#c04dff', reqLevel: 2, cost: 460
  },
  {
    id: 'magnetic_t4', elementId: 'magnetic', tier: 4,
    name: 'Gravity Vortex Sentinel', species: 'Vortex Warden', glyph: '🌀',
    subtitle: 'Armored gravity titan encircled by tilted violet accretion rings & crushing fists',
    bodyForm: 'mag_vortex',
    primary: 0x161424, secondary: 0x3b3161, accent: 0xc04dff, glow: 0xe6b8ff,
    swatchA: '#1e1638', swatchB: '#d98cff', reqLevel: 3, cost: 720
  },
  {
    id: 'magnetic_t5', elementId: 'magnetic', tier: 5,
    name: 'Astral Singularity Titan', species: 'Cosmic Anomaly', glyph: '🌌',
    subtitle: 'Faceless black-hole event-horizon crown, asteroid pauldrons, void cloak & orbiting rail-blades',
    bodyForm: 'mag_singularity_titan',
    primary: 0x0d091a, secondary: 0x351e5e, accent: 0xd46bff, glow: 0x4dffea,
    swatchA: '#140829', swatchB: '#d46bff', reqLevel: 4, cost: 1150
  }
];

export function getSkinsForElement(elementId) {
  return ELEMENT_SKINS.filter(s => s.elementId === elementId).sort((a, b) => a.tier - b.tier);
}

export function getSkinByElementAndTier(elementId, tier = 1) {
  const list = getSkinsForElement(elementId);
  return list.find(s => s.tier === tier) || list[0] || ELEMENT_SKINS[0];
}

// =========================================================================
// 4 TRULY DISTINCT WEAPONS (Unique Mechanics — Zero Auto-Pull Homogenization!)
// =========================================================================
export const WEAPONS = {
  katana: {
    id: 'katana',
    name: 'Katana',
    badge: 'CLEAVE + LUNGE',
    icon: '⚔️',
    summary: 'Tight close-quarters sweeping cleave with crisp step-in and knockback launch.',
    attackRange: 1.55,
    cleaveHalfAngle: 1.15,
    lungeDist: 0.48,
    cooldown: 0.44,
    hits: 1,
    knockback: 1.1,
    launchPower: 5.8,
    launchUp: 4.2,
    breaksShield: false,
    rangedSnap: false,
    reqLevel: 1,
    cost: 0
  },
  dualDaggers: {
    id: 'dualDaggers',
    name: 'Dual Daggers',
    badge: 'DOUBLE-TAP · FAST',
    icon: '🗡️',
    summary: 'Ultra-close rapid double-tap twin slashes with fast cooldown & backstab bonus.',
    attackRange: 1.32,
    cleaveHalfAngle: 0.88,
    lungeDist: 0.36,
    cooldown: 0.28,
    hits: 2,
    knockback: 0.75,
    launchPower: 4.6,
    launchUp: 3.4,
    breaksShield: false,
    rangedSnap: false,
    backstabMul: 1.5,
    reqLevel: 1,
    cost: 280
  },
  kunai: {
    id: 'kunai',
    name: 'Kunai / Kusarigama',
    badge: 'RANGED KNOCKBACK',
    icon: '🔱',
    summary: 'Mid-range thrown chain-kunai snap (3.4u) with heavy knockback — never pulls you in.',
    attackRange: 3.4,
    cleaveHalfAngle: 0.42,
    lungeDist: 0,
    cooldown: 0.54,
    hits: 1,
    knockback: 2.4,
    launchPower: 6.6,
    launchUp: 4.0,
    breaksShield: false,
    rangedSnap: true,
    reqLevel: 2,
    cost: 420
  },
  staff: {
    id: 'staff',
    name: 'Bo-Staff',
    badge: 'SHIELD BREAKER',
    icon: '🪄',
    summary: 'Sweeping 180° vault strike that shatters frontal shields & launches guards back.',
    attackRange: 1.85,
    cleaveHalfAngle: 1.58,
    lungeDist: 0.34,
    cooldown: 0.64,
    hits: 1,
    knockback: 2.0,
    launchPower: 7.6,
    launchUp: 5.2,
    breaksShield: true,
    knockdownStun: 2.8,
    rangedSnap: false,
    reqLevel: 2,
    cost: 560
  }
};

export const PERKS = [
  { id: 'silentSpeed', title: '+22% Silent Speed', desc: 'Move faster while staying low and quiet.', icon: '💨', tint: '#4cf59e' },
  { id: 'smokeOnRelease', title: 'Smoke on Release', desc: 'Freezing drops a 2.5s stealth smoke puff (6s CD).', icon: '🌫️', tint: '#94a3b8' },
  { id: 'coinMagnet', title: 'Wider Coin Magnet', desc: 'Pull cash from 2.5× range and earn +20% cash.', icon: '🪙', tint: '#ffd647' },
  { id: 'quickCooldown', title: 'Rapid Recharge', desc: 'Active elemental skill recharges 28% faster.', icon: '⏱️', tint: '#38e8ff' },
  { id: 'extendedReach', title: 'Shadow Reach', desc: '+18% weapon & elemental skill range.', icon: '🎯', tint: '#ff6b78' },
  { id: 'ghostStep', title: 'Acoustic Dampener', desc: 'Reduces footstep ripple radius by 55% on grates & alloy.', icon: '👣', tint: '#c084fc' },
  { id: 'comboMaster', title: 'Chain Momentum', desc: '+3s combo window & bigger multiplier steps.', icon: '⚡', tint: '#ff9f43' },
  { id: 'blackoutAmp', title: 'Grid Saboteur', desc: 'Fuse box cuts last +4s and stun nearby drones.', icon: '💡', tint: '#ffe033' }
];

// Scarce, earned cash payouts (~55% lower so Lift Handler Suitcase & Loadout upgrades feel rewarding!)
export const ENEMY_STATS = {
  patrolGuard:      { name: 'Security Guard',     cash: 38,  xp: 22 },
  laserSniper:      { name: 'Laser Sniper',       cash: 50,  xp: 30 },
  shieldGuard:      { name: 'Riot Shield',        cash: 62,  xp: 38 },
  detectorDrone:    { name: 'Surveillance Drone', cash: 46,  xp: 28 },
  eliteTracker:     { name: 'Tracking Hound',     cash: 65,  xp: 42 },
  soundSensorGuard: { name: 'Acoustic Sentry',    cash: 55,  xp: 34 },
  vipTarget:        { name: 'VIP Target',         cash: 130, xp: 85 },
  bossWarden:       { name: 'Facility Boss',      cash: 280, xp: 200 }
};

export function getBiomeEnemyLabel(archetype, biome) {
  const map = {
    corporate: {
      patrolGuard: 'Corporate Merc',
      laserSniper: 'Laser Sniper',
      shieldGuard: 'SWAT Riot Shield',
      detectorDrone: 'Hover Drone',
      soundSensorGuard: 'Acoustic Guard',
      vipTarget: 'Executive Target'
    },
    jungle: {
      patrolGuard: 'Jungle Hunter',
      laserSniper: 'Canopy Archer',
      shieldGuard: 'Stone-Shield Brute',
      detectorDrone: 'Falcon Drone',
      eliteTracker: 'Armored Hound',
      soundSensorGuard: 'Leaf Listener',
      vipTarget: 'Shrine Warlord'
    },
    academy: {
      patrolGuard: 'Night Warden',
      laserSniper: 'Hallway Spotter',
      shieldGuard: 'Armored Prefect',
      soundSensorGuard: 'Lantern Keeper',
      vipTarget: 'Head Proctor'
    },
    industrial: {
      patrolGuard: 'Refinery Guard',
      laserSniper: 'Weld-Beam Sniper',
      shieldGuard: 'Exo-Armor Brute',
      detectorDrone: 'Spider Crawler Bot',
      soundSensorGuard: 'Pressure Sentry',
      vipTarget: 'Chief Foreman'
    },
    alien: {
      patrolGuard: 'Grey Scout',
      laserSniper: 'Plasma Stalker',
      shieldGuard: 'Carapace Brute',
      detectorDrone: 'Orbital Eye',
      soundSensorGuard: 'Psionic Listener',
      vipTarget: 'Xeno Envoy'
    }
  };
  return map[biome]?.[archetype] || ENEMY_STATS[archetype]?.name || 'Security Guard';
}

// =========================================================================
// PERSISTENT PROGRESSION STORE ({ element, tierByElement, weapon })
// =========================================================================
const STORAGE_KEY = 'shadow_step_v9_profile';
const LEGACY_V8_KEY = 'shadow_step_v8_profile';

export class ProgressionStore {
  constructor() {
    this.profile = this.load();
    this.enforceValid();
  }

  defaultProfile() {
    return {
      xp: 0,
      level: 1,
      cash: 150,
      highestUnlockedContract: 1,
      selectedContractNumber: 1,
      totalContractsCleared: 0,
      totalKOs: 0,
      totalHacks: 0,
      ghostFloorsCleared: 0,
      bestCombo: 1.0,
      element: 'fire',
      weapon: 'katana',
      tierByElement: { fire: 1, ice: 1, thunder: 1, magnetic: 1 },
      unlockedElements: ['fire'],
      unlockedWeapons: ['katana'],
      unlockedTiersByElement: { fire: [1], ice: [1], thunder: [1], magnetic: [1] },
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
          tierByElement: { ...def.tierByElement, ...(parsed.tierByElement || {}) },
          unlockedTiersByElement: {
            fire: [...new Set([1, ...(parsed.unlockedTiersByElement?.fire || [])])],
            ice: [...new Set([1, ...(parsed.unlockedTiersByElement?.ice || [])])],
            thunder: [...new Set([1, ...(parsed.unlockedTiersByElement?.thunder || [])])],
            magnetic: [...new Set([1, ...(parsed.unlockedTiersByElement?.magnetic || [])])]
          },
          unlockedElements: Array.isArray(parsed.unlockedElements) ? [...new Set(['fire', ...parsed.unlockedElements])] : def.unlockedElements,
          unlockedWeapons: Array.isArray(parsed.unlockedWeapons) ? [...new Set(['katana', ...parsed.unlockedWeapons])] : def.unlockedWeapons
        };
      }
      const v8Raw = localStorage.getItem(LEGACY_V8_KEY);
      if (v8Raw) {
        const v8 = JSON.parse(v8Raw);
        const def = this.defaultProfile();
        return {
          ...def,
          cash: Math.max(def.cash, Number(v8.cash) || def.cash),
          level: Math.max(1, Number(v8.level) || 1),
          xp: Math.max(0, Number(v8.xp) || 0),
          highestUnlockedContract: Math.max(1, Math.min(CONTRACTS.length, Number(v8.highestUnlockedContract) || 1)),
          totalContractsCleared: Number(v8.totalContractsCleared) || 0,
          totalKOs: Number(v8.totalKOs) || 0,
          soundEnabled: v8.soundEnabled !== false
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
    if (!ELEMENTS[p.element] || !p.unlockedElements.includes(p.element)) p.element = 'fire';
    if (!WEAPONS[p.weapon] || !p.unlockedWeapons.includes(p.weapon)) p.weapon = 'katana';
    for (const eid of Object.keys(ELEMENTS)) {
      const unlocked = p.unlockedTiersByElement[eid] || [1];
      if (!unlocked.includes(1)) unlocked.unshift(1);
      p.unlockedTiersByElement[eid] = [...new Set(unlocked)].sort((a, b) => a - b);
      const selTier = p.tierByElement[eid] || Math.max(...p.unlockedTiersByElement[eid]);
      p.tierByElement[eid] = p.unlockedTiersByElement[eid].includes(selTier)
        ? selTier
        : Math.max(...p.unlockedTiersByElement[eid]);
    }
    this.save();
  }

  isContractUnlocked(contractNumber) {
    return contractNumber <= this.profile.highestUnlockedContract;
  }

  get selectedContract() {
    return getContractByNumber(this.profile.selectedContractNumber);
  }

  get playableContract() {
    return getContractByNumber(Math.min(this.profile.selectedContractNumber, this.profile.highestUnlockedContract));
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

  // Switching elements automatically resolves that element's selected/highest unlocked non-human skin!
  getLoadout(override = {}) {
    const elemId = override.elementId || this.profile.element || 'fire';
    const element = ELEMENTS[elemId] || ELEMENTS.fire;
    const weapon = WEAPONS[override.weaponId || this.profile.weapon] || WEAPONS.katana;
    const tier = override.skinTier || this.profile.tierByElement[element.id] || 1;
    const skin = getSkinByElementAndTier(element.id, tier);
    return { element, weapon, skin };
  }

  get loadout() {
    return this.getLoadout();
  }

  isElementUnlocked(elementId) {
    return this.profile.unlockedElements.includes(elementId);
  }

  isWeaponUnlocked(weaponId) {
    return this.profile.unlockedWeapons.includes(weaponId);
  }

  isSkinUnlocked(skin) {
    if (!this.isElementUnlocked(skin.elementId)) return false;
    return (this.profile.unlockedTiersByElement[skin.elementId] || [1]).includes(skin.tier);
  }

  canUnlockElement(element) {
    if (this.isElementUnlocked(element.id)) return true;
    return this.profile.level >= (element.reqLevel || 1) && this.profile.cash >= (element.cost || 0);
  }

  canUnlockWeapon(weapon) {
    if (this.isWeaponUnlocked(weapon.id)) return true;
    return this.profile.level >= (weapon.reqLevel || 1) && this.profile.cash >= (weapon.cost || 0);
  }

  canUnlockSkin(skin) {
    if (!this.isElementUnlocked(skin.elementId)) return false;
    if (this.isSkinUnlocked(skin)) return true;
    return this.profile.level >= (skin.reqLevel || 1) && this.profile.cash >= (skin.cost || 0);
  }

  equipElement(elementId) {
    if (!this.isElementUnlocked(elementId)) return false;
    this.profile.element = elementId;
    const unlocked = this.profile.unlockedTiersByElement[elementId] || [1];
    if (!unlocked.includes(this.profile.tierByElement[elementId])) {
      this.profile.tierByElement[elementId] = Math.max(...unlocked);
    }
    this.save();
    return true;
  }

  equipWeapon(weaponId) {
    if (!this.isWeaponUnlocked(weaponId)) return false;
    this.profile.weapon = weaponId;
    this.save();
    return true;
  }

  equipSkin(skin) {
    if (!this.isSkinUnlocked(skin)) return false;
    this.profile.element = skin.elementId;
    this.profile.tierByElement[skin.elementId] = skin.tier;
    this.save();
    return true;
  }

  purchaseAndEquip(category, item) {
    if (category === 'elements') {
      if (this.isElementUnlocked(item.id)) { this.equipElement(item.id); return { ok: true, purchased: false }; }
      if (!this.canUnlockElement(item)) return { ok: false, purchased: false };
      this.profile.cash -= item.cost;
      this.profile.unlockedElements.push(item.id);
      this.profile.unlockedTiersByElement[item.id] = [1];
      this.profile.tierByElement[item.id] = 1;
      this.equipElement(item.id);
      return { ok: true, purchased: true };
    }
    if (category === 'weapons') {
      if (this.isWeaponUnlocked(item.id)) { this.equipWeapon(item.id); return { ok: true, purchased: false }; }
      if (!this.canUnlockWeapon(item)) return { ok: false, purchased: false };
      this.profile.cash -= item.cost;
      this.profile.unlockedWeapons.push(item.id);
      this.equipWeapon(item.id);
      return { ok: true, purchased: true };
    }
    if (category === 'skins') {
      if (this.isSkinUnlocked(item)) { this.equipSkin(item); return { ok: true, purchased: false }; }
      if (!this.canUnlockSkin(item)) return { ok: false, purchased: false };
      this.profile.cash -= item.cost;
      this.profile.unlockedTiersByElement[item.elementId].push(item.tier);
      this.profile.unlockedTiersByElement[item.elementId].sort((a, b) => a - b);
      this.equipSkin(item);
      return { ok: true, purchased: true };
    }
    return { ok: false, purchased: false };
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
      p.cash += 50;
    }
    this.save();
    return { levelsGained, newLevel: p.level, newlyUnlockedContract };
  }
}
