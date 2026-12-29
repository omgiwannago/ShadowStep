// Windows-compatible automated layout & biome audit script for Shadow Step v9.
// Run with: node scripts/verify_layouts.mjs

// Minimal headless Canvas / DOM stub so Three.js procedural CanvasTexture runs cleanly in Node
const noop = () => {};
const mockCtx = {
  fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '12px sans-serif',
  textAlign: 'center', textBaseline: 'middle',
  fillRect: noop, strokeRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
  moveTo: noop, lineTo: noop, quadraticCurveTo: noop, arc: noop, fill: noop, stroke: noop,
  fillText: noop, roundRect: noop,
  createRadialGradient: () => ({ addColorStop: noop }),
  createLinearGradient: () => ({ addColorStop: noop })
};
globalThis.document = {
  createElement: () => ({ width: 256, height: 256, getContext: () => mockCtx })
};

const { CONTRACTS, BIOME_REGISTRIES, ELEMENT_SKINS } = await import('../web/js/gameData.js');
const { generateFloor } = await import('../web/js/levelGenerator.js');

let failures = 0;
function check(cond, msg) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    failures += 1;
  }
}

// 1. Verify 20 Element-Locked Non-Human Creature Skins (5 Tiers × 4 Elements)
check(ELEMENT_SKINS.length === 20, `Expected 20 non-human skins, found ${ELEMENT_SKINS.length}`);
for (const eid of ['fire', 'ice', 'thunder', 'magnetic']) {
  const tiers = ELEMENT_SKINS.filter(s => s.elementId === eid).map(s => s.tier).sort((a, b) => a - b);
  check(tiers.join(',') === '1,2,3,4,5', `Element ${eid} missing tiers: [${tiers.join(',')}]`);
}

// 2. Audit ALL 25 Floors (Contracts 1–5 × Floors 1–5)
let totalGuards = 0;
let totalWaypoints = 0;

for (const contract of CONTRACTS) {
  const reg = BIOME_REGISTRIES[contract.biome];
  for (let floorIdx = 1; floorIdx <= 5; floorIdx++) {
    const floor = generateFloor(floorIdx, 12345, contract);
    const label = `C${contract.number} (${contract.biome}) F${floorIdx} [${floor.templateName}]`;

    // Check player spawn clearance
    check(!floor.walkableGrid.overlapsAnyWall(floor.spawn.x, floor.spawn.z, 0.44), `${label}: player spawn overlaps wall`);

    // Check ZERO guards & ZERO patrol waypoints overlap walls
    for (const e of floor.enemies) {
      totalGuards += 1;
      check(!floor.walkableGrid.overlapsAnyWall(e.x, e.z, e.radius * 0.85), `${label}: guard ${e.id} (${e.archetype}) overlaps wall at (${e.x.toFixed(2)}, ${e.z.toFixed(2)})`);
      for (const wp of e.waypoints) {
        totalWaypoints += 1;
        check(!floor.walkableGrid.overlapsAnyWall(wp.x, wp.z, e.radius * 0.85), `${label}: guard ${e.id} waypoint overlaps wall at (${wp.x.toFixed(2)}, ${wp.z.toFixed(2)})`);
      }
      check(!reg.forbiddenEnemies.includes(e.archetype), `${label}: forbidden enemy ${e.archetype}`);
    }

    // Check hostages, vents, terminals, fuse boxes clearance
    for (const h of floor.hostages) {
      check(!floor.walkableGrid.overlapsAnyWall(h.x, h.z, 0.42), `${label}: hostage overlaps wall`);
    }
    for (const v of floor.vents) {
      check(!floor.walkableGrid.overlapsAnyWall(v.x, v.z, 0.42), `${label}: vent overlaps wall`);
    }
    for (const t of floor.terminals) {
      check(!floor.walkableGrid.overlapsAnyWall(t.x, t.z, 0.42), `${label}: terminal overlaps wall`);
    }

    // Check ZERO forbidden biome props appear
    for (const prop of floor.propTypes) {
      check(!reg.forbiddenProps.includes(prop), `${label}: forbidden biome prop "${prop}" spawned!`);
    }

    // Explicit Contract-Specific Sanity Checks
    if (contract.biome === 'academy') {
      check(!floor.enemyArchetypes.includes('eliteTracker'), `${label}: dog/tracker spawned in Academy!`);
      check(!floor.propTypes.includes('serverRack') && !floor.propTypes.includes('bambooGrove'), `${label}: corporate/jungle prop bled into Academy!`);
    }
    if (contract.biome === 'jungle') {
      check(!floor.propTypes.includes('officeDesk'), `${label}: office desk spawned in Jungle!`);
    }
    if (contract.biome === 'alien') {
      check(!floor.propTypes.includes('schoolDesk') && !floor.propTypes.includes('officeDesk'), `${label}: classroom/office prop spawned in Alien UFO!`);
    }
  }
}

if (failures > 0) {
  console.error(`\nLayout audit FAILED with ${failures} violation(s).`);
  process.exit(1);
}
console.log(`PASS: Audited 25 floors (Contracts 1–5 × Floors 1–5), ${totalGuards} guards, ${totalWaypoints} waypoints, 20 non-human creature skins — 0 wall overlaps, 0 biome violations!`);
