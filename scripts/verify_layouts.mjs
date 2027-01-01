// Windows-compatible automated layout, spacing, safe-foyer & rig audit script for Shadow Step v14.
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

const THREE = await import('../web/vendor/three.module.min.js');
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
let minLockerVentDist = Infinity;
let sniperMissionContracts = 0;
let groundedRigCount = 0;

for (const contract of CONTRACTS) {
  const reg = BIOME_REGISTRIES[contract.biome];
  let hasSniperOverwatch = false;

  for (let floorIdx = 1; floorIdx <= 5; floorIdx++) {
    const floor = generateFloor(floorIdx, 12345, contract);
    const label = `C${contract.number} (${contract.biome}) F${floorIdx} [${floor.templateName}]`;

    // Safe Entry Waiting Room check on every floor
    check(Boolean(floor.safeZone && floor.entryDoor), `${label}: missing Safe Entry Foyer / sliding entry door`);
    const sz = floor.safeZone;
    check(
      floor.spawn.x >= sz.minX && floor.spawn.x <= sz.maxX && floor.spawn.z >= sz.minZ && floor.spawn.z <= sz.maxZ,
      `${label}: player spawn (${floor.spawn.x.toFixed(1)}, ${floor.spawn.z.toFixed(1)}) not inside safeZone`
    );
    check(!floor.walkableGrid.overlapsAnyWall(floor.spawn.x, floor.spawn.z, 0.44), `${label}: player spawn overlaps wall`);

    // Check minimum Locker-to-Vent separation (>= 2.0 units) so exiting a vent never hits a locker!
    for (const s of floor.hideSpots) {
      for (const v of floor.vents) {
        const dCenter = Math.hypot(s.x - v.x, s.z - v.z);
        const dExit = Math.hypot(s.exitX - v.x, s.exitZ - v.z);
        const dMin = Math.min(dCenter, dExit);
        if (dMin < minLockerVentDist) minLockerVentDist = dMin;
        check(dMin >= 2.0, `${label}: Locker and Vent overlap/too close (${dMin.toFixed(2)}u < 2.0u)`);
      }
    }

    // Check Keycard Courier mission replaced redundant Juncture
    if (floor.objective.type === 'keycardCourier') {
      const courier = floor.enemies.find(e => e.isKeycardCourier);
      const mainframe = floor.terminals.find(t => t.requiresKeycard);
      check(Boolean(courier), `${label}: keycardCourier missing Gold Keycard Courier guard`);
      check(Boolean(mainframe), `${label}: keycardCourier missing Alarm Mainframe terminal`);
    }

    // Check Enclosed Exit Lift cabinGroup, cabinBounds & hard interior cabin walls
    check(Boolean(floor.exitLift?.cabinGroup && floor.exitLift?.cabinBounds), `${label}: Exit Lift missing cabinGroup or hard cabinBounds`);
    const cabinWalls = floor.walls.filter(w => w.isLiftCabinWall);
    check(cabinWalls.length === 3, `${label}: Exit Lift expected 3 hard cabin walls, found ${cabinWalls.length}`);

    // Check Sniper Overwatch mission restoration
    if (floor.objective.type === 'sniperOverwatch') {
      hasSniperOverwatch = true;
      const snipers = floor.enemies.filter(e => e.isOverwatchSniper);
      const killSwitch = floor.terminals.find(t => t.isOverwatchKillSwitch);
      check(snipers.length >= 2, `${label}: Sniper Overwatch needs >= 2 elevated snipers, found ${snipers.length}`);
      check(Boolean(killSwitch), `${label}: Sniper Overwatch missing Kill-Switch console`);
    }

    // Check Floor 5 Boss is placed deep in North Sanctum (far from Safe Entry Foyer!)
    if (floorIdx === 5) {
      const boss = floor.enemies.find(e => e.archetype === 'bossWarden');
      check(Boolean(boss), `${label}: missing bossWarden on Floor 5`);
      if (boss) {
        const distFromSpawn = Math.hypot(boss.x - floor.spawn.x, boss.z - floor.spawn.z);
        check(distFromSpawn >= 18.0, `${label}: boss too close to spawn (${distFromSpawn.toFixed(1)}u < 18u)`);
      }
    }

    // Check ZERO guards & ZERO waypoints overlap walls OR enter Safe Entry Foyer + verify single-root grounded rigs
    for (const e of floor.enemies) {
      totalGuards += 1;
      check(!floor.walkableGrid.overlapsAnyWall(e.x, e.z, e.radius * 0.85), `${label}: guard ${e.id} (${e.archetype}) overlaps wall at (${e.x.toFixed(2)}, ${e.z.toFixed(2)})`);
      const inSafe = e.x >= sz.minX && e.x <= sz.maxX && e.z >= sz.minZ && e.z <= sz.maxZ;
      check(!inSafe, `${label}: guard ${e.id} spawned inside Safe Entry Foyer!`);
      for (const wp of e.waypoints) {
        totalWaypoints += 1;
        check(!floor.walkableGrid.overlapsAnyWall(wp.x, wp.z, e.radius * 0.85), `${label}: guard ${e.id} waypoint overlaps wall at (${wp.x.toFixed(2)}, ${wp.z.toFixed(2)})`);
        const wpSafe = wp.x >= sz.minX && wp.x <= sz.maxX && wp.z >= sz.minZ && wp.z <= sz.maxZ;
        check(!wpSafe, `${label}: guard ${e.id} waypoint inside Safe Entry Foyer!`);
      }
      check(!reg.forbiddenEnemies.includes(e.archetype), `${label}: forbidden enemy ${e.archetype}`);

      // Verify enemy rig hierarchy & ground-aligned feet (all non-hovering humanoid/quadruped rigs)
      if (e.archetype !== 'detectorDrone' && e.rig?.bodyPivot && !e.rig.isHovering) {
        e.rig.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(e.rig.bodyPivot);
        check(box.min.y >= -0.18 && box.min.y <= 0.16, `${label}: ${e.archetype} feet ungrounded (minY=${box.min.y.toFixed(3)})`);
        groundedRigCount += 1;
      }
    }

    // Check hostages (with homeX/homeZ for recapture AI), vents, terminals, fuse boxes clearance
    for (const h of floor.hostages) {
      check(!floor.walkableGrid.overlapsAnyWall(h.x, h.z, 0.42), `${label}: hostage overlaps wall`);
      check(typeof h.homeX === 'number' && typeof h.homeZ === 'number', `${label}: hostage missing homeX/homeZ`);
    }
    for (const v of floor.vents) {
      check(!floor.walkableGrid.overlapsAnyWall(v.x, v.z, 0.42), `${label}: vent overlaps wall`);
    }
    for (const t of floor.terminals) {
      check(!floor.walkableGrid.overlapsAnyWall(t.x, t.z, 0.42), `${label}: terminal overlaps wall`);
    }

    // Check ZERO static laser gates pass through any solid wall!
    for (const lg of (floor.lasers || [])) {
      const ldx = lg.bx - lg.ax, ldz = lg.bz - lg.az;
      for (const w of floor.walls) {
        if (w.active === false) continue;
        let tmin = 0, tmax = 1;
        if (Math.abs(ldx) < 1e-6) {
          if (lg.ax < w.minX || lg.ax > w.maxX) continue;
        } else {
          let t1 = (w.minX - lg.ax) / ldx, t2 = (w.maxX - lg.ax) / ldx;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) continue;
        }
        if (Math.abs(ldz) < 1e-6) {
          if (lg.az < w.minZ || lg.az > w.maxZ) continue;
        } else {
          let t1 = (w.minZ - lg.az) / ldz, t2 = (w.maxZ - lg.az) / ldz;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) continue;
        }
        check(false, `${label}: static laser gate (${lg.ax.toFixed(1)},${lg.az.toFixed(1)})->(${lg.bx.toFixed(1)},${lg.bz.toFixed(1)}) intersects wall!`);
      }
    }

    // Check ZERO forbidden biome props appear
    for (const prop of floor.propTypes) {
      check(!reg.forbiddenProps.includes(prop), `${label}: forbidden biome prop "${prop}" spawned!`);
    }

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
  check(hasSniperOverwatch, `Contract ${contract.number} (${contract.biome}) missing restored Sniper Overwatch mission!`);
  if (hasSniperOverwatch) sniperMissionContracts += 1;
}

if (failures > 0) {
  console.error(`\nLayout audit FAILED with ${failures} violation(s).`);
  process.exit(1);
}
console.log(
  `PASS: Audited 25 floors (Contracts 1–5 × Floors 1–5), ${totalGuards} guards (${groundedRigCount} grounded rigs), ${totalWaypoints} waypoints, ${sniperMissionContracts}/5 contracts with Sniper Overwatch, min Locker↔Vent distance = ${minLockerVentDist.toFixed(2)}u — 0 wall overlaps, 0 laser-wall leaks, 0 safe-zone breaches, 0 biome violations, enclosed lifts & keycard couriers verified!`
);
