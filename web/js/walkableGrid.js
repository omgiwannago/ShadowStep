// Single Source-of-Truth Walkable Grid, Circle-vs-AABB Slide Resolution,
// Waypoint Validator, and Lightweight A* Re-Pathing for Shadow Step v9.
// Pure ES module with zero DOM dependencies so it runs both in-browser and in Node layout audits!

export class WalkableGrid {
  constructor(width, depth, cellSize = 0.75) {
    this.width = width;
    this.depth = depth;
    this.halfW = width * 0.5;
    this.halfD = depth * 0.5;
    this.cellSize = cellSize;
    this.cols = Math.max(4, Math.ceil(width / cellSize));
    this.rows = Math.max(4, Math.ceil(depth / cellSize));
    this.blocked = new Uint8Array(this.cols * this.rows); // 0 = walkable, 1 = blocked
    this.walls = [];
  }

  cellIndex(c, r) {
    return r * this.cols + c;
  }

  worldToCell(x, z) {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x + this.halfW) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z + this.halfD) / this.cellSize)));
    return { c, r };
  }

  cellToWorld(c, r) {
    return {
      x: -this.halfW + (c + 0.5) * this.cellSize,
      z: -this.halfD + (r + 0.5) * this.cellSize
    };
  }

  rebuildFromWalls(walls, clearancePad = 0.44) {
    this.walls = walls || [];
    this.blocked.fill(0);

    // Block outer perimeter margin so characters never clip boundary walls
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const pt = this.cellToWorld(c, r);
        if (
          Math.abs(pt.x) > this.halfW - clearancePad - 0.12 ||
          Math.abs(pt.z) > this.halfD - clearancePad - 0.12
        ) {
          this.blocked[this.cellIndex(c, r)] = 1;
          continue;
        }
        if (this.overlapsAnyWall(pt.x, pt.z, clearancePad)) {
          this.blocked[this.cellIndex(c, r)] = 1;
        }
      }
    }
  }

  overlapsAnyWall(x, z, radius = 0.46) {
    if (
      Math.abs(x) > this.halfW - radius - 0.08 ||
      Math.abs(z) > this.halfD - radius - 0.08
    ) {
      return true;
    }
    for (const w of this.walls) {
      if (w.active === false) continue;
      const cx = Math.max(w.minX, Math.min(x, w.maxX));
      const cz = Math.max(w.minZ, Math.min(z, w.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  isWalkable(x, z, radius = 0.46) {
    const { c, r } = this.worldToCell(x, z);
    if (this.blocked[this.cellIndex(c, r)]) return false;
    return !this.overlapsAnyWall(x, z, radius);
  }

  // Spiral BFS outward from (x, z) to guarantee a clean walkable spawn/waypoint coordinate!
  nearestWalkable(x, z, radius = 0.48, avoidPts = [], minAvoidDist = 0) {
    const clampedX = Math.max(-this.halfW + radius + 0.25, Math.min(this.halfW - radius - 0.25, x));
    const clampedZ = Math.max(-this.halfD + radius + 0.25, Math.min(this.halfD - radius - 0.25, z));

    const okAvoid = (px, pz) => {
      if (!avoidPts.length || minAvoidDist <= 0) return true;
      for (const a of avoidPts) {
        if (Math.hypot(px - a.x, pz - a.z) < minAvoidDist) return false;
      }
      return true;
    };

    if (!this.overlapsAnyWall(clampedX, clampedZ, radius) && okAvoid(clampedX, clampedZ)) {
      return { x: clampedX, z: clampedZ };
    }

    const start = this.worldToCell(clampedX, clampedZ);
    let best = null;
    let bestDist = Infinity;
    const maxRing = Math.max(this.cols, this.rows);

    for (let ring = 1; ring <= maxRing; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.abs(dr) !== ring && Math.abs(dc) !== ring) continue;
          const c = start.c + dc;
          const r = start.r + dr;
          if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) continue;
          if (this.blocked[this.cellIndex(c, r)]) continue;
          const pt = this.cellToWorld(c, r);
          if (this.overlapsAnyWall(pt.x, pt.z, radius)) continue;
          if (!okAvoid(pt.x, pt.z)) continue;
          const d = Math.hypot(pt.x - clampedX, pt.z - clampedZ);
          if (d < bestDist) {
            bestDist = d;
            best = pt;
          }
        }
      }
      if (best) return best;
    }

    // Fallback ignoring avoidPts if densely packed
    if (avoidPts.length) return this.nearestWalkable(clampedX, clampedZ, radius, [], 0);
    return { x: 0, z: 0 };
  }

  // Validate and repair patrol waypoints so none sit inside obstacles or across dead walls
  validateWaypoints(rawPoints, radius = 0.50) {
    if (!Array.isArray(rawPoints) || !rawPoints.length) {
      return [this.nearestWalkable(0, 0, radius)];
    }
    const clean = [];
    for (const pt of rawPoints) {
      const valid = this.nearestWalkable(pt.x, pt.z, radius);
      const prev = clean[clean.length - 1];
      if (!prev || Math.hypot(valid.x - prev.x, valid.z - prev.z) >= 0.45) {
        clean.push(valid);
      }
    }
    return clean.length ? clean : [this.nearestWalkable(rawPoints[0].x, rawPoints[0].z, radius)];
  }

  // Circle-vs-AABB iterative push + substepped slide resolution so guards & player NEVER snag/clip walls!
  pushOutCircle(x, z, radius = 0.50, allowNorthExit = false) {
    let rx = Math.max(-this.halfW + radius + 0.14, Math.min(this.halfW - radius - 0.14, x));
    const minZBound = allowNorthExit ? -this.halfD - 1.8 : -this.halfD + radius + 0.14;
    let rz = Math.max(minZBound, Math.min(this.halfD - radius - 0.14, z));

    for (let iter = 0; iter < 6; iter++) {
      let moved = false;
      for (const w of this.walls) {
        if (w.active === false) continue;
        const skin = w.isSolidWall ? 0.055 : 0.02;
        const effR = radius + skin;
        const cx = Math.max(w.minX, Math.min(rx, w.maxX));
        const cz = Math.max(w.minZ, Math.min(rz, w.maxZ));
        const dx = rx - cx;
        const dz = rz - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < effR * effR) {
          moved = true;
          if (dSq > 1e-6) {
            const dist = Math.sqrt(dSq);
            const push = effR - dist + 0.008;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            const dl = Math.abs(rx - w.minX);
            const dr = Math.abs(w.maxX - rx);
            const dt = Math.abs(rz - w.minZ);
            const db = Math.abs(w.maxZ - rz);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) rx = w.minX - effR - 0.014;
            else if (m === dr) rx = w.maxX + effR + 0.014;
            else if (m === dt) rz = w.minZ - effR - 0.014;
            else rz = w.maxZ + effR + 0.014;
          }
        }
      }
      if (!moved) break;
    }
    rx = Math.max(-this.halfW + radius + 0.14, Math.min(this.halfW - radius - 0.14, rx));
    rz = Math.max(minZBound, Math.min(this.halfD - radius - 0.14, rz));
    return { x: rx, z: rz };
  }

  slideCircle(x, z, dx, dz, radius = 0.48, allowNorthExit = false) {
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / 0.12));
    const sx = dx / steps;
    const sz = dz / steps;
    let rx = x;
    let rz = z;
    for (let i = 0; i < steps; i++) {
      // Slide X then Z independently so characters glide smoothly along walls instead of freezing!
      const tryX = this.pushOutCircle(rx + sx, rz, radius, allowNorthExit);
      rx = tryX.x;
      rz = tryX.z;
      const tryZ = this.pushOutCircle(rx, rz + sz, radius, allowNorthExit);
      rx = tryZ.x;
      rz = tryZ.z;
    }
    return { x: rx, z: rz };
  }

  // Lightweight grid A* pathfinder for guard re-pathing (reuses pre-allocated TypedArrays — zero GC!)
  findPath(ax, az, bx, bz, maxVisited = 180) {
    const sPt = this.nearestWalkable(ax, az, 0.46);
    const gPt = this.nearestWalkable(bx, bz, 0.46);
    const start = this.worldToCell(sPt.x, sPt.z);
    const goal = this.worldToCell(gPt.x, gPt.z);
    const sIdx = this.cellIndex(start.c, start.r);
    const gIdx = this.cellIndex(goal.c, goal.r);
    if (sIdx === gIdx) return [gPt];

    const total = this.cols * this.rows;
    if (!this._cameFrom || this._cameFrom.length !== total) {
      this._cameFrom = new Int32Array(total);
      this._gScore = new Float32Array(total);
      this._closed = new Uint8Array(total);
    }
    const cameFrom = this._cameFrom;
    const gScore = this._gScore;
    const closed = this._closed;
    cameFrom.fill(-1);
    gScore.fill(Infinity);
    closed.fill(0);
    gScore[sIdx] = 0;
    const open = [{ c: start.c, r: start.r, idx: sIdx, g: 0, f: Math.hypot(goal.c - start.c, goal.r - start.r) }];

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
    ];

    let visited = 0;
    while (open.length > 0 && visited < maxVisited) {
      let bestI = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestI].f) bestI = i;
      }
      const cur = open.splice(bestI, 1)[0];
      if (cur.idx === gIdx) {
        const path = [];
        let trace = gIdx;
        while (trace !== -1 && trace !== sIdx) {
          const tc = trace % this.cols;
          const tr = Math.floor(trace / this.cols);
          path.push(this.cellToWorld(tc, tr));
          trace = cameFrom[trace];
        }
        path.reverse();
        // Subsample every 2nd node for smooth steering
        const smooth = path.filter((_, i) => i % 2 === 1 || i === path.length - 1);
        return smooth.length ? smooth : [gPt];
      }
      if (closed[cur.idx]) continue;
      closed[cur.idx] = 1;
      visited += 1;

      for (const [dc, dr, cost] of dirs) {
        const nc = cur.c + dc;
        const nr = cur.r + dr;
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
        const nIdx = this.cellIndex(nc, nr);
        if (closed[nIdx] || this.blocked[nIdx]) continue;
        // Prevent diagonal corner cutting through solid tiles
        if (dc !== 0 && dr !== 0) {
          if (this.blocked[this.cellIndex(cur.c + dc, cur.r)] || this.blocked[this.cellIndex(cur.c, cur.r + dr)]) continue;
        }
        const ng = cur.g + cost;
        if (ng < gScore[nIdx]) {
          gScore[nIdx] = ng;
          cameFrom[nIdx] = cur.idx;
          const h = Math.hypot(goal.c - nc, goal.r - nr);
          open.push({ c: nc, r: nr, idx: nIdx, g: ng, f: ng + h });
        }
      }
    }
    return [gPt];
  }
}
