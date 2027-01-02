import { HOUSES } from "@/data/houses";

/* ------------------------------------------------------------------ */
/*  Navigation grid (A* over a build-time sampled walkable map)        */
/*                                                                     */
/*  The island is static, so the grid is sampled once from the Rapier  */
/*  trimesh: a downward ray finds the ground, an upward ray rejects     */
/*  low overheads, and horizontal rays between neighbour cells reject  */
/*  walls / furniture. House footprints are blocked explicitly so NPCs */
/*  explore outside and never path across rooftops.                    */
/* ------------------------------------------------------------------ */

export const NAV_CELL = 1.5;
const GROUND_RAY_START = 80;
const GROUND_RAY_LEN = 160;
const MIN_GROUND_Y = -14;
const MAX_GROUND_Y = 38;
const MAX_STEP = 1.15;
const HEAD_CLEARANCE = 1.5;

export interface NavPoint {
  x: number;
  y: number;
  z: number;
}

type RapierWorld = {
  castRay: (
    ray: unknown,
    maxToi: number,
    solid: boolean,
    filterFlags?: unknown,
    filterGroups?: unknown,
    filterExcludeCollider?: unknown,
    filterExcludeRigidBody?: unknown,
    filterPredicate?: (collider: { handle: number }) => boolean,
  ) => { timeOfImpact: number } | null;
};
type RapierApi = { Ray: new (origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }) => unknown };

function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

class MinHeap {
  private items: { idx: number; f: number }[] = [];
  push(idx: number, f: number) {
    const items = this.items;
    items.push({ idx, f });
    let i = items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (items[p].f <= items[i].f) break;
      [items[p], items[i]] = [items[i], items[p]];
      i = p;
    }
  }
  pop(): number | null {
    const items = this.items;
    if (items.length === 0) return null;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < items.length && items[l].f < items[smallest].f) smallest = l;
        if (r < items.length && items[r].f < items[smallest].f) smallest = r;
        if (smallest === i) break;
        [items[smallest], items[i]] = [items[i], items[smallest]];
        i = smallest;
      }
    }
    return top.idx;
  }
  get size() {
    return this.items.length;
  }
}

export class NavGrid {
  readonly minX = -100;
  readonly maxX = 152;
  readonly minZ = -140;
  readonly maxZ = 80;
  readonly cell = NAV_CELL;
  readonly cols: number;
  readonly rows: number;
  /** 0 = not sampled, 1 = blocked, 2 = walkable */
  readonly state: Uint8Array;
  readonly height: Float32Array;
  readonly walkableList: number[] = [];
  /** Walkable cells reachable from the main island (spawn area) — used for NPC spawn/targets. */
  mainList: number[] = [];
  readonly reject: { house: number; noGround: number; yRange: number; overhead: number } = {
    house: 0,
    noGround: 0,
    yRange: 0,
    overhead: 0,
  };
  private edgeCache = new Map<number, boolean>();
  private cursor = 0;
  private world: RapierWorld | null = null;
  private rapier: RapierApi | null = null;
  private excludeHandle: number | null = null;
  private houseBlockers: {
    x: number;
    z: number;
    cos: number;
    sin: number;
    halfW: number;
    halfD: number;
  }[];
  ready = false;

  constructor() {
    this.cols = Math.ceil((this.maxX - this.minX) / this.cell);
    this.rows = Math.ceil((this.maxZ - this.minZ) / this.cell);
    this.state = new Uint8Array(this.cols * this.rows);
    this.height = new Float32Array(this.cols * this.rows);
    this.houseBlockers = HOUSES.map((house) => ({
      x: house.position[0],
      z: house.position[2],
      cos: Math.cos(house.yaw),
      sin: Math.sin(house.yaw),
      halfW: house.width / 2 + 0.75,
      halfD: house.depth / 2 + 0.75,
    }));
  }

  get total() {
    return this.cols * this.rows;
  }

  get progress() {
    return this.cursor / this.total;
  }

  indexAt(x: number, z: number): number {
    const cx = Math.floor((x - this.minX) / this.cell);
    const cz = Math.floor((z - this.minZ) / this.cell);
    if (cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows) return -1;
    return cz * this.cols + cx;
  }

  centerOf(idx: number): { x: number; z: number } {
    const cx = idx % this.cols;
    const cz = Math.floor(idx / this.cols);
    return {
      x: this.minX + (cx + 0.5) * this.cell,
      z: this.minZ + (cz + 0.5) * this.cell,
    };
  }

  isWalkable(idx: number): boolean {
    return idx >= 0 && idx < this.state.length && this.state[idx] === 2;
  }

  /** Exact walkable cell index containing an XZ point, or -1. */
  walkableCellAt(x: number, z: number): number {
    const idx = this.indexAt(x, z);
    return this.isWalkable(idx) ? idx : -1;
  }

  /** Exact ground height under an XZ point, searching down from just above `refY`. */
  groundAt(x: number, z: number, refY: number): number | null {
    const startY = refY + 1.6;
    const hit = this.cast({ x, y: startY, z }, { x: 0, y: -1, z: 0 }, 3.4);
    if (hit === null) return null;
    return startY - hit;
  }

  /** True when moving between two adjacent cells respects walls, gaps and step height. */
  stepOpen(a: number, b: number): boolean {
    if (a === b) return this.isWalkable(a);
    if (!this.isWalkable(a) || !this.isWalkable(b)) return false;
    const ca = this.cellOf(a);
    const cb = this.cellOf(b);
    const dx = cb.cx - ca.cx;
    const dz = cb.cz - ca.cz;
    if (Math.abs(dx) > 1 || Math.abs(dz) > 1) return false;
    if (Math.abs(this.height[a] - this.height[b]) > MAX_STEP) return false;
    if (dx !== 0 && dz !== 0) {
      // Diagonal moves need both orthogonal neighbours open so NPCs never
      // squeeze through the corner of a wall or over a void.
      const a1 = ca.cz * this.cols + (ca.cx + dx);
      const a2 = (ca.cz + dz) * this.cols + ca.cx;
      if (
        !this.isWalkable(a1) ||
        !this.isWalkable(a2) ||
        !this.edgeOpen(a, a1) ||
        !this.edgeOpen(a1, b) ||
        !this.edgeOpen(a, a2) ||
        !this.edgeOpen(a2, b)
      ) {
        return false;
      }
    }
    return this.edgeOpen(a, b);
  }

  /** True when the XZ point lies inside (or very near) a house footprint. */
  private insideHouse(x: number, z: number): boolean {
    for (const h of this.houseBlockers) {
      const dx = x - h.x;
      const dz = z - h.z;
      const lx = dx * h.cos - dz * h.sin;
      const lz = dx * h.sin + dz * h.cos;
      if (Math.abs(lx) <= h.halfW && Math.abs(lz) <= h.halfD) return true;
    }
    return false;
  }

  /** Start (or continue) sampling the grid against a Rapier world. */
  attach(world: unknown, rapier: unknown, excludeHandle: number | null) {
    this.world = world as RapierWorld;
    this.rapier = rapier as RapierApi;
    this.excludeHandle = excludeHandle;
  }

  private cast(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxDist: number,
  ): number | null {
    const world = this.world;
    const rapier = this.rapier;
    if (!world || !rapier) return null;
    const exclude = this.excludeHandle;
    const ray = new rapier.Ray(origin, dir);
    // Exclude the player's capsule by shape type: handles can go stale when the
    // selected character (and therefore the capsule collider) changes.
    const hit = world.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (collider: { handle: number; shape?: { type: number } }) => {
        try {
          return collider.shape?.type !== 2 && collider.handle !== exclude;
        } catch {
          return true;
        }
      },
    );
    return hit ? hit.timeOfImpact : null;
  }

  private sampleCell(idx: number): void {
    const { x, z } = this.centerOf(idx);
    if (this.insideHouse(x, z)) {
      this.reject.house += 1;
      this.state[idx] = 1;
      return;
    }
    const down = this.cast({ x, y: GROUND_RAY_START, z }, { x: 0, y: -1, z: 0 }, GROUND_RAY_LEN);
    if (down === null) {
      this.reject.noGround += 1;
      this.state[idx] = 1;
      return;
    }
    const y = GROUND_RAY_START - down;
    if (y < MIN_GROUND_Y || y > MAX_GROUND_Y) {
      this.reject.yRange += 1;
      this.state[idx] = 1;
      return;
    }
    // Reject cells under low overheads (arches, overhangs, roofs).
    const up = this.cast({ x, y: y + 0.45, z }, { x: 0, y: 1, z: 0 }, HEAD_CLEARANCE);
    if (up !== null && up < HEAD_CLEARANCE - 0.02) {
      this.reject.overhead += 1;
      this.state[idx] = 1;
      return;
    }
    this.height[idx] = y;
    this.state[idx] = 2;
    this.walkableList.push(idx);
  }

  /** Sample up to `budget` cells. Returns true while work remains. */
  buildChunk(budget: number): boolean {
    if (!this.world || !this.rapier) return true;
    const end = Math.min(this.total, this.cursor + budget);
    for (let i = this.cursor; i < end; i += 1) this.sampleCell(i);
    this.cursor = end;
    if (this.cursor >= this.total) {
      this.computeMainComponent();
      this.ready = true;
      return false;
    }
    return true;
  }

  /**
   * Split the walkable cells into connected regions using the same `stepOpen`
   * adjacency as A* (height step, walls, gaps, diagonals). Only regions with
   * at least MIN_COMPONENT_CELLS cells are used for NPC spawns and targets,
   * so NPCs never start on a tiny isolated rooftop, pillar or ledge.
   */
  private computeMainComponent(): void {
    const MIN_COMPONENT_CELLS = 50;
    const seen = new Uint8Array(this.state.length);
    const offsets = this.neighborOffsets();
    const valid: number[] = [];
    for (const start of this.walkableList) {
      if (seen[start]) continue;
      const comp: number[] = [start];
      seen[start] = 1;
      for (let head = 0; head < comp.length; head += 1) {
        const current = comp[head];
        const { cx, cz } = this.cellOf(current);
        for (const [dx, dz] of offsets) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
          const nIdx = nz * this.cols + nx;
          if (seen[nIdx] || !this.isWalkable(nIdx)) continue;
          if (!this.stepOpen(current, nIdx)) continue;
          seen[nIdx] = 1;
          comp.push(nIdx);
        }
      }
      if (comp.length >= MIN_COMPONENT_CELLS) valid.push(...comp);
    }
    this.mainList = valid.length > 0 ? valid : [...this.walkableList];
  }

  private neighborOffsets(): [number, number, number][] {
    // [dx, dz, cost]
    return [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ];
  }

  private cellOf(idx: number): { cx: number; cz: number } {
    return { cx: idx % this.cols, cz: Math.floor(idx / this.cols) };
  }

  edgeOpen(a: number, b: number): boolean {
    if (a === b) return true;
    const ca = this.cellOf(a);
    const cb = this.cellOf(b);
    const dcx = cb.cx - ca.cx;
    const dcz = cb.cz - ca.cz;
    if (Math.abs(dcx) > 1 || Math.abs(dcz) > 1 || !this.isWalkable(a) || !this.isWalkable(b)) {
      return false;
    }
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = lo * 1e6 + hi;
    const cached = this.edgeCache.get(key);
    if (cached !== undefined) return cached;

    let open = false;
    if (this.isWalkable(a) && this.isWalkable(b)) {
      const ha = this.height[a];
      const hb = this.height[b];
      if (Math.abs(ha - hb) <= MAX_STEP) {
        const ca = this.centerOf(a);
        const cb = this.centerOf(b);
        const dx = cb.x - ca.x;
        const dz = cb.z - ca.z;
        const dist = Math.hypot(dx, dz);
        const nx = dx / dist;
        const nz = dz / dist;
        const baseY = Math.max(ha, hb);
        // Cast at knee + chest height from both sides to catch thin walls.
        const hitLowA = this.cast({ x: ca.x, y: ha + 0.55, z: ca.z }, { x: nx, y: 0, z: nz }, dist * 0.96);
        const hitLowB = this.cast({ x: cb.x, y: hb + 0.55, z: cb.z }, { x: -nx, y: 0, z: -nz }, dist * 0.96);
        const hitHighA = this.cast({ x: ca.x, y: baseY + 1.35, z: ca.z }, { x: nx, y: 0, z: nz }, dist * 0.96);
        const hitHighB = this.cast({ x: cb.x, y: baseY + 1.35, z: cb.z }, { x: -nx, y: 0, z: -nz }, dist * 0.96);
        open = hitLowA === null && hitLowB === null && hitHighA === null && hitHighB === null;
      }
    }
    this.edgeCache.set(key, open);
    return open;
  }

  nearestWalkableIndex(x: number, z: number, maxRing = 4): number {
    const start = this.indexAt(x, z);
    if (this.isWalkable(start)) return start;
    const { cx, cz } = this.cellOf(Math.max(0, start));
    for (let ring = 1; ring <= maxRing; ring += 1) {
      let best = -1;
      let bestDist = Infinity;
      for (let dz = -ring; dz <= ring; dz += 1) {
        for (let dx = -ring; dx <= ring; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
          const idx = nz * this.cols + nx;
          if (!this.isWalkable(idx)) continue;
          const c = this.centerOf(idx);
          const d = Math.hypot(c.x - x, c.z - z);
          if (d < bestDist) {
            bestDist = d;
            best = idx;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  private pointOf(idx: number): NavPoint {
    const c = this.centerOf(idx);
    return { x: c.x, y: this.height[idx], z: c.z };
  }

  /**
   * Pick `count` spawn points spread evenly over the whole walkable map
   * (farthest-point sampling over the reachable cells).
   */
  spreadPoints(count: number): NavPoint[] {
    const list = this.mainList.length > 0 ? this.mainList : this.walkableList;
    if (list.length === 0 || count <= 0) return [];
    let state = (hashString("npc-spread") || 1) >>> 0;
    const nextRand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const chosen: number[] = [list[Math.floor(nextRand() * list.length)]];
    const result: NavPoint[] = [this.pointOf(chosen[0])];
    while (result.length < count && chosen.length < list.length) {
      let best = -1;
      let bestDist = -1;
      for (let sample = 0; sample < 500; sample += 1) {
        const cand = list[Math.floor(nextRand() * list.length)];
        const cc = this.centerOf(cand);
        let minD = Infinity;
        for (const c of chosen) {
          const oc = this.centerOf(c);
          const d = Math.hypot(cc.x - oc.x, cc.z - oc.z);
          if (d < minD) minD = d;
        }
        if (minD > bestDist) {
          bestDist = minD;
          best = cand;
        }
      }
      if (best < 0) break;
      chosen.push(best);
      result.push(this.pointOf(best));
    }
    return result;
  }

  randomWalkablePoint(rng: () => number, awayFrom?: { x: number; z: number; minDist: number }): NavPoint | null {
    const list = this.mainList.length > 0 ? this.mainList : this.walkableList;
    if (list.length === 0) return null;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const idx = list[Math.floor(rng() * list.length)];
      const c = this.centerOf(idx);
      if (awayFrom) {
        const d = Math.hypot(c.x - awayFrom.x, c.z - awayFrom.z);
        if (d < awayFrom.minDist) continue;
      }
      return { x: c.x, y: this.height[idx], z: c.z };
    }
    const idx = list[Math.floor(rng() * list.length)];
    const c = this.centerOf(idx);
    return { x: c.x, y: this.height[idx], z: c.z };
  }

  private lineWalkable(ax: number, az: number, bx: number, bz: number): boolean {
    if (this.walkableCellAt(ax, az) < 0 || this.walkableCellAt(bx, bz) < 0) return false;
    const dist = Math.hypot(bx - ax, bz - az);
    // Sample well below half a cell so a straight shortcut can never jump over a
    // blocked cell, wall or gap between samples.
    const steps = Math.max(1, Math.ceil(dist / (this.cell * 0.25)));
    let prevIdx = this.walkableCellAt(ax, az);
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const idx = this.walkableCellAt(x, z);
      if (idx < 0) return false;
      if (idx !== prevIdx && !this.stepOpen(prevIdx, idx)) return false;
      prevIdx = idx;
    }
    return true;
  }

  findPath(sx: number, sz: number, gx: number, gz: number): NavPoint[] | null {
    if (!this.ready) return null;
    const startIdx = this.nearestWalkableIndex(sx, sz, 3);
    const goalIdx = this.nearestWalkableIndex(gx, gz, 3);
    if (startIdx < 0 || goalIdx < 0) return null;
    if (startIdx === goalIdx) {
      const c = this.centerOf(goalIdx);
      return [{ x: c.x, y: this.height[goalIdx], z: c.z }];
    }

    const gScore = new Map<number, number>();
    const cameFrom = new Map<number, number>();
    const open = new MinHeap();
    const closed = new Set<number>();
    const offsets = this.neighborOffsets();

    const heuristic = (idx: number) => {
      const a = this.cellOf(idx);
      const b = this.cellOf(goalIdx);
      const dx = Math.abs(a.cx - b.cx);
      const dz = Math.abs(a.cz - b.cz);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };

    gScore.set(startIdx, 0);
    open.push(startIdx, heuristic(startIdx));
    let expansions = 0;

    while (open.size > 0 && expansions < 6000) {
      const current = open.pop()!;
      if (closed.has(current)) continue;
      closed.add(current);
      expansions += 1;
      if (current === goalIdx) {
        const raw: number[] = [current];
        let node = current;
        while (cameFrom.has(node)) {
          node = cameFrom.get(node)!;
          raw.push(node);
        }
        raw.reverse();
        const points: NavPoint[] = raw.map((idx) => {
          const c = this.centerOf(idx);
          return { x: c.x, y: this.height[idx], z: c.z };
        });
        return this.smoothPath(points);
      }

      const { cx, cz } = this.cellOf(current);
      const currentG = gScore.get(current) ?? Infinity;
      for (const [dx, dz, cost] of offsets) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= this.cols || nz >= this.rows) continue;
        const nIdx = nz * this.cols + nx;
        if (closed.has(nIdx) || !this.isWalkable(nIdx)) continue;
        if (!this.stepOpen(current, nIdx)) continue;
        const tentative = currentG + cost;
        if (tentative < (gScore.get(nIdx) ?? Infinity)) {
          cameFrom.set(nIdx, current);
          gScore.set(nIdx, tentative);
          open.push(nIdx, tentative + heuristic(nIdx));
        }
      }
    }
    return null;
  }

  /** Remove redundant collinear / line-of-sight waypoints. */
  private smoothPath(points: NavPoint[]): NavPoint[] {
    if (points.length <= 2) return points;
    const out: NavPoint[] = [points[0]];
    let i = 0;
    while (i < points.length - 1) {
      let j = points.length - 1;
      while (j > i + 1 && !this.lineWalkable(points[i].x, points[i].z, points[j].x, points[j].z)) {
        j -= 1;
      }
      out.push(points[j]);
      i = j;
    }
    return out;
  }
}

/** Shared singleton grid built inside the Canvas. */
export const navGrid = new NavGrid();
