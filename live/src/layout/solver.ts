// Floor-object layout solver: a TypeScript port of Holodeck's DFS_Solver_Floor
// (allenai/Holodeck, ai2holodeck/generation/floor_objects.py, Apache-2.0 — https://github.com/allenai/Holodeck).
//
// As in Holodeck, objects are placed one at a time in template order. For each object the solver enumerates
// candidate poses — grid points x the four axis rotations (get_all_solutions), wall-backed poses slid along every
// wall face (place_edge) — drops the ones that collide (filter_collision) or face a wall (filter_facing_wall), keeps
// only edge poses when the global constraint says 'edge', scores the rest with the soft constraints (relative,
// direction, alignment, distance; weights from constraint_type2weight, normalized by the constraint count) and
// branches depth-first: many candidates for the first object (shuffled), the best one for each later object.
// Every complete (or partial) path is a solution; the caller ranks them.
//
// Differences from the original: poses are exact (wall-backed poses are generated per face, and poses implied by a
// relative constraint — "in front of the sofa, 0.45 m away" — are generated directly instead of hoping a grid point
// lands there); angled poses for chairs that face a target; objects that cannot be placed are skipped instead of
// ending the path; and the hard filters are the layout lint's own rules (in-wall, overlap, door clearance, window
// zone) through the helpers src/model/lint.ts exports, with full-home lint applied to finished candidates.
import type { FurnitureItem } from '../model/spec'
import { blocksWindow, inPoly, inWallHits, mayOverlap, overlap, rect, rot as rotVec, unrot, type ItemBounds, type OpeningZone, type P } from '../model/lint'
import { TYPE_WEIGHT, type Constraint, type LocalBox, type SolverObject } from './constraints'
import { faceBehind, faceDist, faceParam, facePoint, solidRuns, type Face, type RoomGeom } from './room'

export interface Placement {
  name: string
  type: string
  x: number
  z: number
  rot: number
  box: LocalBox
  height: number
  /** world footprint */
  fp: P[]
  score: number
  soft?: boolean
  /** a target only (window, door), never an obstacle */
  virtual?: boolean
  /** the wall face its back is on */
  face?: Face | null
  /** access area kept free when later furniture is placed */
  access?: P[]
}
export interface Solution { placed: Map<string, Placement>; score: number; missing: string[] }
export interface SolveOptions {
  /** grid spacing for free-standing poses (Holodeck: room size / 20) */
  grid?: number
  /** candidates explored per depth (Holodeck: 30 for the first object, then 1) */
  branch?: number[]
  maxMs?: number
  seed?: number
}

export interface FloorSolveJob {
  objects: SolverObject[]
  initial: Placement[]
  seeds: number[]
  maxMs: number
}

export function solveFloor(G: RoomGeom, { objects, initial, seeds, maxMs }: FloorSolveJob) {
  return seeds.map((seed) => {
    const solver = new FloorSolver(G, { seed, maxMs })
    const solutions = solver.solve(objects, initial)
    return { solutions, doorKeep: solver.doorKeep }
  })
}

export type FloorSolveResult = ReturnType<typeof solveFloor>
export type FloorSolveRequest = FloorSolveJob & { G: RoomGeom }

export function solveFloorLocally<T>(steps: Generator<FloorSolveRequest, T, FloorSolveResult>): T {
  const request = steps.next()
  if (request.done) return request.value
  const result = steps.next(solveFloor(request.value.G, request.value))
  if (result.done) return result.value
  throw new Error('Unexpected additional floor solve')
}

const deg = (r: number) => (r * 180) / Math.PI
export const normRot = (r: number): number => { let a = Math.round(r) % 360; if (a > 180) a -= 360; if (a <= -180) a += 360; return a }
const facing = (rotDeg: number): P => { const t = (rotDeg * Math.PI) / 180; return [Math.sin(t), Math.cos(t)] }
export const boundsOf = (b: LocalBox, h: number): ItemBounds => ({ min: [b.minX, 0, b.minZ], max: [b.maxX, h, b.maxZ] })
export function footprint(x: number, z: number, r: number, b: LocalBox, grow = 0): P[] {
  return rect({ id: '', type: '', x, z, rot: r } as FurnitureItem, boundsOf(b, 1), 0, grow)
}
const centroid = (fp: P[]): P => [fp.reduce((s, p) => s + p[0], 0) / fp.length, fp.reduce((s, p) => s + p[1], 0) / fp.length]
function segDist(px: number, pz: number, a: P, b: P): number {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz
  const t = L > 0 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L)) : 0
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz)
}
/** minimum distance between two convex polygons (0 when they overlap) */
export function polyDist(a: P[], b: P[]): number {
  if (overlap(a, b)) return 0
  let d = Infinity
  for (const [p, q] of [[a, b], [b, a]] as [P[], P[]][]) for (const v of p) for (let i = 0; i < q.length; i++) d = Math.min(d, segDist(v[0], v[1], q[i], q[(i + 1) % q.length]))
  return d
}
/** does the ray from (x, z) along d hit polygon poly within maxLen? */
function rayHits(x: number, z: number, d: P, poly: P[], maxLen = 12): boolean {
  const end: P = [x + d[0] * maxLen, z + d[1] * maxLen]
  if (inPoly(x, z, poly)) return true
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    const d1 = (end[0] - x) * (a[1] - z) - (end[1] - z) * (a[0] - x), d2 = (end[0] - x) * (b[1] - z) - (end[1] - z) * (b[0] - x)
    const d3 = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]), d4 = (b[0] - a[0]) * (end[1] - a[1]) - (b[1] - a[1]) * (end[0] - a[0])
    if (d1 * d2 < 0 && d3 * d4 < 0) return true
  }
  return false
}
/** a point in target T's local frame */
const toLocal = (T: Placement, x: number, z: number): P => unrot(x - T.x, z - T.z, T.rot)
const toWorld = (T: Placement, lx: number, lz: number): P => { const [rx, rz] = rotVec(lx, lz, T.rot); return [T.x + rx, T.z + rz] }
/** extent of box b at rotation r, measured in a frame rotated by `frame` degrees: [minX, maxX, minZ, maxZ] */
function extentIn(b: LocalBox, r: number, frame: number): [number, number, number, number] {
  const pts = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]].map(([x, z]) => { const w = rotVec(x, z, r); return unrot(w[0], w[1], frame) })
  return [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export interface Cand { x: number; z: number; rot: number; fp: P[]; face: Face | null }

export class FloorSolver {
  readonly G: RoomGeom
  private readonly opt: Required<SolveOptions>
  private rnd: () => number
  private readonly solid: ReturnType<typeof solidRuns>
  private start = 0
  private solutions: Solution[] = []
  private staticCache = new Map<string, Cand[]>()
  /** the 0.9 m lane kept open in front of each wide opening (the clearest one given the fixed items) */
  doorKeep: P[][] = []
  private fixedFp: P[][] = []

  constructor(G: RoomGeom, opt: SolveOptions = {}) {
    this.G = G
    this.solid = solidRuns(G)
    const span = Math.max(G.bbox[2] - G.bbox[0], G.bbox[3] - G.bbox[1])
    this.opt = { grid: opt.grid ?? Math.max(0.1, Math.min(0.25, span / 30)), branch: opt.branch ?? [30, 2, 1], maxMs: opt.maxMs ?? 4000, seed: opt.seed ?? 1 }
    this.rnd = mulberry32(this.opt.seed)
  }

  /** Holodeck get_solution: DFS over the objects from the initial state (fixed items, doors, windows) */
  solve(objects: SolverObject[], initial: Placement[]): Solution[] {
    this.start = Date.now()
    this.solutions = []
    this.rnd = mulberry32(this.opt.seed)
    this.staticCache.clear()
    const fixed = initial.filter((p) => !p.virtual && !p.soft)
    this.fixedFp = fixed.map((p) => p.fp)
    // Each seed keeps a different lint-approved path through the wider openings.
    const pick = [0.5, 0, 1][((this.opt.seed - 1) % 3 + 3) % 3]
    this.doorKeep = this.G.doors.map((Z) => {
      if (!Z.lanes) return Z.full
      const free = Z.lanes.filter((l) => !fixed.some((p) => overlap(p.fp, l)))
      const pool = free.length ? free : Z.lanes
      return pool[Math.round(pick * (pool.length - 1))]
    })
    const placed = new Map(initial.map((p) => [p.name, p]))
    try { this.dfs(objects, 0, placed, []) } catch (e) { if (!(e instanceof TimeUp)) throw e }
    return this.solutions.sort((a, b) => a.missing.length - b.missing.length || b.score - a.score)
  }

  private dfs(objects: SolverObject[], i: number, placed: Map<string, Placement>, missing: string[]): void {
    if (i === objects.length) {
      this.solutions.push({ placed, score: this.layoutScore(objects, placed), missing })
      return
    }
    if (Date.now() - this.start > this.opt.maxMs && this.solutions.length) throw new TimeUp()
    const O = objects[i]
    const cands = this.possiblePlacements(O, placed)
    if (!cands.length) { this.dfs(objects, i + 1, placed, [...missing, O.name]); return }
    const B = this.opt.branch[i] ?? this.opt.branch[this.opt.branch.length - 1]
    let pick: Placement[]
    if (B > 1) {
      // Holodeck shuffles the first object's placements; we keep the better half and shuffle that, so the branches
      // are both good and different
      const pool = dedupe(cands).slice(0, Math.max(B * 2, 8))
      for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(this.rnd() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]] }
      const authored = O.preferred && pool.find((p) => p.x === O.preferred?.x && p.z === O.preferred.z && p.rot === (O.preferred.rot ?? 0))
      const first = authored && authored !== cands[0] ? [cands[0], authored] : [cands[0]]
      pick = [...first, ...pool.filter((p) => !first.includes(p)).slice(0, B - first.length)]
    } else pick = [cands[0]]
    for (const p of pick) {
      const next = new Map(placed)
      next.set(O.name, p)
      this.dfs(objects, i + 1, next, missing)
    }
  }

  /** Holodeck get_possible_placements: candidates that pass the hard filters, scored by the soft constraints */
  possiblePlacements(O: SolverObject, placed: Map<string, Placement>): Placement[] {
    const glob = O.constraints.find((c) => c.type === 'global')?.constraint ?? 'edge'
    const cands = [...this.staticCandidates(O, glob), ...this.anchoredCandidates(O, placed, glob)]
    const others = [...placed.values()].filter((p) => !p.virtual)
    const out: Placement[] = []
    for (const c of cands) {
      if (!this.freeOf(O, c, others)) continue
      const p: Placement = { name: O.name, type: O.type, x: c.x, z: c.z, rot: c.rot, box: O.box, height: O.height, fp: c.fp, score: 0, soft: O.soft, face: c.face, access: this.access(O, c) }
      const sc = this.score(O, p, placed)
      if (sc === null) continue
      p.score = sc
      out.push(p)
    }
    return out.sort((a, b) => b.score - a.score)
  }

  // ---- candidate poses ------------------------------------------------------------------------------
  private staticCandidates(O: SolverObject, glob: string): Cand[] {
    const key = `${O.name}|${glob}|${Object.values(O.box)}|${O.height}|${O.front}|${O.back}|${O.soft}`
    const hit = this.staticCache.get(key)
    if (hit) return hit
    const out: Cand[] = []
    if (O.preferred) {
      const { x, z, rot = 0 } = O.preferred
      const face = faceBehind(this.G, x, z, rot, O.box.minZ)
      if (face || glob === 'middle') out.push({ x, z, rot, face, fp: footprint(x, z, rot, O.box) })
    }
    const flank = O.constraints.find((c) => c.type === 'design' && c.constraint === 'flank-room')
    const fl = flank && flank.type === 'design' ? (flank.depth ?? 0.5) + 0.02 : 0
    for (const F of this.G.faces) for (const s of this.faceStops(F, O.box, fl)) out.push(this.edgePose(F, s, O.box))
    if (glob === 'middle') {
      const g = this.opt.grid, [x0, z0, x1, z1] = this.G.bbox
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
      for (const r of [0, 90, 180, -90]) {
        const [dx, dz] = rotVec((O.box.minX + O.box.maxX) / 2, (O.box.minZ + O.box.maxZ) / 2, r)
        out.push({ x: cx - dx, z: cz - dz, rot: r, fp: footprint(cx - dx, cz - dz, r, O.box), face: null })
      }
      for (let x = x0 + g / 2; x < x1; x += g) for (let z = z0 + g / 2; z < z1; z += g) {
        if (!inPoly(x, z, this.G.poly)) continue
        for (const r of [0, 90, 180, -90]) out.push({ x, z, rot: r, fp: footprint(x, z, r, O.box), face: null })
      }
    }
    const ok = out.filter((c) => this.staticOk(O, c))
    this.staticCache.set(key, ok)
    return ok
  }
  /**
   * wall parameters to try along a face: fine steps, the ends, the face centre, the centres and ends of its solid
   * stretches, and contact stops where the item's side just clears a door clearance, a window zone or a fixed item
   * (the narrow legal band between two of them is easily missed by a grid)
   */
  private faceStops(F: Face, b: LocalBox, flank = 0): number[] {
    const hw = (b.maxX - b.minX) / 2
    const lo = F.s0 + hw + 0.01, hi = F.s1 - hw - 0.01
    if (hi < lo) return []
    const s = new Set<number>([lo, hi, (F.s0 + F.s1) / 2])
    for (const [a, c] of F.solid) { s.add((a + c) / 2); s.add(a + hw); s.add(c - hw) }
    for (let v = lo; v <= hi; v += Math.min(this.opt.grid, 0.1)) s.add(v)
    // obstacles along this wall (within reach of it), as wall-parameter intervals, plus the face ends
    const iv: [number, number][] = [[F.s0 - 1, F.s0], [F.s1, F.s1 + 1]]
    for (const poly of [...this.doorKeep, ...this.G.windows.map((Z) => Z.full), ...this.fixedFp]) {
      if (Math.min(...poly.map(([x, z]) => faceDist(F, x, z))) > 1.2) continue
      const ss = poly.map(([x, z]) => faceParam(F, x, z))
      iv.push([Math.min(...ss), Math.max(...ss)])
    }
    iv.sort((p, q) => p[0] - q[0])
    for (const [a, c] of iv) for (const f of flank ? [0, flank] : [0]) { s.add(c + hw + f + 0.025); s.add(a - hw - f - 0.025) }
    // centred in each free gap between neighbouring obstacles
    for (let k = 0; k + 1 < iv.length; k++) { const g0 = iv[k][1], g1 = iv[k + 1][0]; if (g1 > g0) s.add((g0 + g1) / 2) }
    return [...s].filter((v) => v >= lo - 1e-6 && v <= hi + 1e-6)
  }
  /** Holodeck place_edge: back on the face, facing into the room, the box's x-centre at wall parameter s */
  edgePose(F: Face, s: number, b: LocalBox): Cand {
    const r = normRot(deg(Math.atan2(F.n[0], F.n[1])))
    const t = (r * Math.PI) / 180, xd: P = [Math.cos(t), -Math.sin(t)]
    const cx = (b.minX + b.maxX) / 2
    const [px, pz] = facePoint(F, s, 0.005 - b.minZ)
    const x = px - xd[0] * cx, z = pz - xd[1] * cx
    return { x, z, rot: r, fp: footprint(x, z, r, b), face: F }
  }
  /** poses implied by constraints on already placed targets (exact gaps, flush sides, faces toward a target) */
  private anchoredCandidates(O: SolverObject, placed: Map<string, Placement>, glob: string): Cand[] {
    const out: Cand[] = []
    const add = (x: number, z: number, r: number) => {
      r = normRot(r)
      const fp = footprint(x, z, r, O.box)
      const face = faceBehind(this.G, x, z, r, O.box.minZ, 0.04)
      if (glob !== 'middle' && !face) return
      const c = { x, z, rot: r, fp, face }
      if (this.staticOk(O, c)) out.push(c)
    }
    for (const c of O.constraints) {
      if (!('target' in c)) continue
      const T = placed.get(c.target)
      if (!T) continue
      const [tx0, tx1, tz0, tz1] = [T.box.minX, T.box.maxX, T.box.minZ, T.box.maxZ]
      const tcx = (tx0 + tx1) / 2, tcz = (tz0 + tz1) / 2
      if (c.type === 'relative') {
        const gaps = c.gap ? [(c.gap[0] + c.gap[1]) / 2, c.gap[1], c.gap[0]] : [0.05, 0.3]
        for (const dr of [0, 180, 90, -90]) {
          const r = T.rot + dr
          const [ex0, ex1, ez0, ez1] = extentIn(O.box, r, T.rot)
          for (const g of gaps) {
            const pts: P[] = []
            if (c.constraint === 'in front of') pts.push([tcx, tz1 + g - ez0])
            if (c.constraint === 'behind') pts.push([tcx, tz0 - g - ez1])
            if (c.constraint === 'left of' || c.constraint === 'side of') pts.push([tx0 - g - ex1, tz0 - ez0], [tx0 - g - ex1, tcz - (ez0 + ez1) / 2])
            if (c.constraint === 'right of' || c.constraint === 'side of') pts.push([tx1 + g - ex0, tz0 - ez0], [tx1 + g - ex0, tcz - (ez0 + ez1) / 2])
            for (const [lx, lz] of pts) { const [x, z] = toWorld(T, lx, lz); add(x, z, r) }
          }
        }
      }
      if (c.type === 'direction' && c.constraint === 'face to' && O.angled) {
        // a ring of poses around the target, each turned to face its centre (lounge chairs angled in)
        const [cx, cz] = toWorld(T, tcx, tcz)
        const rad = Math.max(tx1 - tx0, tz1 - tz0) / 2
        for (let a = 0; a < 360; a += 15) for (const d of [0.6, 0.9, 1.2]) {
          const rr = rad + d + (O.box.maxZ - O.box.minZ) / 2
          const x = cx + Math.sin((a * Math.PI) / 180) * rr, z = cz + Math.cos((a * Math.PI) / 180) * rr
          add(x, z, deg(Math.atan2(cx - x, cz - z)))
        }
      }
      if (c.type === 'alignment' && c.constraint === 'same center' && glob === 'middle') {
        const [cx, cz] = centroid(T.fp)
        for (const r of [0, 90, 180, -90]) {
          const [dx, dz] = rotVec((O.box.minX + O.box.maxX) / 2, (O.box.minZ + O.box.maxZ) / 2, r)
          add(cx - dx, cz - dz, r)
        }
      }
      if (c.type === 'alignment' && c.constraint === 'center aligned' && glob === 'middle') {
        for (let d = -4; d <= 4; d += this.opt.grid) for (const dr of [0, 180, 90, -90]) { const [x, z] = toWorld(T, tcx, tcz + d); add(x, z, T.rot + dr) }
      }
    }
    return out
  }

  // ---- hard filters (the lint's rules) --------------------------------------------------------------
  /** inside the room, out of the walls, out of door clearances and window zones, not facing a wall */
  staticOk(O: SolverObject, c: Cand): boolean {
    if (!c.fp.every(([x, z]) => inPoly(x, z, this.G.poly))) return false
    // not in a walled-off pocket of the room polygon
    const [ccx, ccz] = centroid(c.fp)
    if (!this.G.usable(ccx, ccz) || !c.fp.every(([x, z]) => this.G.usable(x + (ccx - x) * 0.04, z + (ccz - z) * 0.04))) return false
    const it = { id: O.name, type: O.type, x: c.x, z: c.z, rot: c.rot } as FurnitureItem
    const b = boundsOf(O.box, O.height)
    if (inWallHits(it, b, this.G.W).length) return false
    if (!O.soft) {
      const fp = rect(it, b, 0.02)
      if (this.doorKeep.some((z) => overlap(fp, z))) return false
      if (this.G.windows.some((Z: OpeningZone) => blocksWindow(it, b, O.height, Z))) return false
      const access = this.access(O, c)
      if (access && (access.some(([x, z]) => !inPoly(x, z, this.G.poly))
        || this.G.W.some((X) => overlap(access, X.band)))) return false
    }
    return true
  }
  private access(O: SolverObject, c: Cand): P[] | undefined {
    const depth = O.back ?? O.front
    if (!depth) return undefined
    const { minX, maxX, minZ, maxZ } = O.box
    const inset = Math.min(0.05, (maxX - minX) / 4)
    return footprint(c.x, c.z, c.rot, {
      minX: minX + inset, maxX: maxX - inset,
      minZ: O.back ? minZ - depth : maxZ + 0.005,
      maxZ: O.back ? minZ - 0.005 : maxZ + depth,
    })
  }

  /** Keep furniture footprints and previously reserved approach space clear. */
  freeOf(O: SolverObject, c: Cand, others: Placement[]): boolean {
    const fp = footprint(c.x, c.z, c.rot, O.box, 0.005)
    const access = this.access(O, c)
    return others.every((p) => !!p.soft !== !!O.soft || mayOverlap(p.type, O.type)
      || (!overlap(fp, p.fp) && (!p.access || !overlap(fp, p.access)) && (!access || !overlap(access, p.fp))))
  }

  layoutScore(objects: SolverObject[], placed: Map<string, Placement>): number {
    return objects.reduce((total, object) => {
      const p = placed.get(object.name)
      return total + (p ? this.score(object, p, placed, false)! : 0)
    }, 0)
  }

  // ---- soft constraints -----------------------------------------------------------------------------
  /** Holodeck's score: 1 + the weighted constraint bonuses, normalized by the constraint count; null = a required one fails */
  private score(O: SolverObject, p: Placement, placed: Map<string, Placement>, enforceRequired = true): number | null {
    let total = 1
    for (const c of O.constraints) {
      const v = this.satisfaction(c, O, p, placed)
      if (enforceRequired && c.required && v < 0.5) return null
      total += (c.weight ?? TYPE_WEIGHT[c.type]) * v
    }
    return total / Math.max(O.constraints.length, 1)
  }

  /** 0..1: how well pose p satisfies constraint c */
  satisfaction(c: Constraint, O: SolverObject, p: Placement, placed: Map<string, Placement>): number {
    const [fx, fz] = facing(p.rot)
    const [pcx, pcz] = centroid(p.fp)
    switch (c.type) {
      case 'global': {
        if (c.constraint === 'middle') return p.face ? 0.25 : 1
        if (!p.face) return 0
        if (c.constraint === 'edge') return 1
        // corner: a side of the footprint also touches another wall face
        const side = this.G.faces.some((F) => {
          if (F === p.face || Math.abs(F.n[0] * fx + F.n[1] * fz) >= 0.1) return false
          return p.fp.some(([x, z]) => {
            const s = faceParam(F, x, z)
            return s >= F.s0 && s <= F.s1 && Math.abs(faceDist(F, x, z)) < 0.08
          })
        })
        return side ? 1 : 0.2
      }
      case 'design': return this.design(c, O, p, placed)
      default: break
    }
    const T = placed.get(c.target)
    if (!T) return 0
    const [tcx, tcz] = centroid(T.fp)
    switch (c.type) {
      case 'relative': {
        const pts = p.fp.map(([x, z]) => toLocal(T, x, z))
        const [lx, lz] = toLocal(T, pcx, pcz)
        const lx0 = Math.min(...pts.map((q) => q[0])), lx1 = Math.max(...pts.map((q) => q[0])), lz0 = Math.min(...pts.map((q) => q[1])), lz1 = Math.max(...pts.map((q) => q[1]))
        const b = T.box, tcxl = (b.minX + b.maxX) / 2
        let ok = false, gap = 0
        if (c.constraint === 'in front of') { ok = lz > b.maxZ && Math.abs(lx - tcxl) < Math.max(0.2, (b.maxX - b.minX) / 2); gap = lz0 - b.maxZ }
        if (c.constraint === 'behind') { ok = lz < b.minZ && lx > b.minX && lx < b.maxX; gap = b.minZ - lz1 }
        const sideL = lx < b.minX && lz > b.minZ - 0.1 && lz < b.maxZ + 0.1, sideR = lx > b.maxX && lz > b.minZ - 0.1 && lz < b.maxZ + 0.1
        if (c.constraint === 'left of') { ok = sideL; gap = b.minX - lx1 }
        if (c.constraint === 'right of') { ok = sideR; gap = lx0 - b.maxX }
        if (c.constraint === 'side of') { ok = sideL || sideR; gap = sideL ? b.minX - lx1 : lx0 - b.maxX }
        if (c.constraint === 'flanking') {
          const half = (b.maxX - b.minX) / 2
          ok = lz > b.maxZ && Math.abs(lx - tcxl) > half - 0.25 && Math.abs(lx - tcxl) < half + 1.6
          gap = 0
        }
        if (!ok) return 0
        if (!c.gap) return 1
        const miss = gap < c.gap[0] ? c.gap[0] - gap : gap > c.gap[1] ? gap - c.gap[1] : 0
        return Math.max(0, 1 - miss / 0.4)
      }
      case 'direction': {
        if (c.constraint === 'face same as') return Math.abs(normRot(p.rot - T.rot)) < 1 ? 1 : 0
        if (c.constraint === 'face opposite to') return Math.abs(Math.abs(normRot(p.rot - T.rot)) - 180) < 1 ? 1 : 0
        // face to: the facing ray hits the target (Holodeck), graded by how squarely it looks at the target's centre
        const dx = tcx - pcx, dz = tcz - pcz, L = Math.hypot(dx, dz) || 1
        const cos = (fx * dx + fz * dz) / L
        return rayHits(pcx, pcz, [fx, fz], T.fp) ? 0.6 + 0.4 * Math.max(0, cos) : 0.3 * Math.max(0, cos) ** 4
      }
      case 'alignment': {
        if (c.constraint === 'same center') return Math.max(0, 1 - Math.hypot(tcx - pcx, tcz - pcz) / 1.5)
        if (c.constraint === 'back aligned') {
          if (Math.abs(normRot(p.rot - T.rot)) > 1) return 0
          const d = Math.abs(toLocal(T, ...toWorld(p, 0, p.box.minZ))[1] - T.box.minZ)
          return Math.max(0, 1 - d / 0.1)
        }
        const [lx] = toLocal(T, pcx, pcz)
        return Math.max(0, 1 - Math.abs(lx - (T.box.minX + T.box.maxX) / 2) / 0.3)
      }
      case 'distance': {
        const d = polyDist(p.fp, T.fp)
        if (c.range) { const miss = d < c.range[0] ? c.range[0] - d : d > c.range[1] ? d - c.range[1] : 0; return Math.max(0, 1 - miss / 0.6) }
        if (c.constraint === 'near') return Math.max(0, 1 - d / 0.8)
        return Math.min(1, d / 3)
      }
    }
    return 0
  }

  private design(c: Constraint & { type: 'design' }, O: SolverObject, p: Placement, placed: Map<string, Placement>): number {
    const G = this.G
    const [fx, fz] = facing(p.rot)
    const [pcx, pcz] = centroid(p.fp)
    const obstacles = () => [...placed.values()].filter((q) => !q.virtual && !q.soft && q.name !== p.name)
    const along = (F: Face) => { const s = p.fp.map(([x, z]) => faceParam(F, x, z)); return [Math.min(...s), Math.max(...s)] }
    switch (c.constraint) {
      case 'solid-back': {
        if (!p.face) return 0.4
        const [a, b] = along(p.face)
        return p.face.openings.some((q) => q.s1 + 0.08 > a && q.s0 - 0.08 < b) ? 0 : 1
      }
      case 'long-wall': {
        if (!p.face) return 0
        const runs = this.solid, best = runs[0]?.len ?? 1
        const [a, b] = along(p.face)
        const run = runs.find((r) => r.F === p.face && r.s0 <= a + 0.02 && r.s1 >= b - 0.02)
        if (!run) return 0
        const mid = (a + b) / 2, rc = (run.s0 + run.s1) / 2
        const centred = 1 - Math.min(1, Math.abs(mid - rc) / Math.max(0.3, run.len / 2))
        return 0.68 * (run.len / best) + 0.32 * centred
      }
      case 'not-facing-door': {
        // interior doors only: facing a glass slider to the garden is a view, not the "coffin position"
        const doors = G.doors.filter((Z) => Z.o.kind === 'door' || Z.o.kind === 'pivot' || Z.o.kind === 'opening')
        const hit = doors.some((Z) => rayHits(pcx, pcz, [fx, fz], Z.full))
        const near = doors.some((Z) => { const [zx, zz] = centroid(Z.full); const dx = zx - pcx, dz = zz - pcz; const L = Math.hypot(dx, dz) || 1; return (dx * fx + dz * fz) / L > 0.94 })
        return hit ? 0 : near ? 0.55 : 1
      }
      case 'flank-room': {
        // Room for a nightstand flush beside each side of the bed, against the same wall.
        const fits = (w: number) => [[O.box.minX - 0.02 - w, O.box.minX - 0.02], [O.box.maxX + 0.02, O.box.maxX + 0.02 + w]].map(([x0, x1]) => {
          // shrunk by 2 cm like the lint's own footprints, so a nightstand flush with a door clearance still counts
          const fp = footprint(p.x, p.z, p.rot, { minX: x0 + 0.02, maxX: x1 - 0.02, minZ: O.box.minZ + 0.02, maxZ: O.box.minZ + 0.38 })
          if (!fp.every(([x, z]) => inPoly(x, z, G.poly) && G.usable(x, z))) return 0
          if (G.W.some((X) => overlap(X.band, fp)) || this.doorKeep.some((z) => overlap(z, fp))) return 0
          return obstacles().some((q) => overlap(q.fp, fp)) ? 0 : 1
        })
        const sides = fits(c.depth ?? 0.5)
        return (sides[0] + sides[1]) / 2
      }
      case 'face-room': {
        const [x0, z0, x1, z1] = G.bbox
        const dx = (x0 + x1) / 2 - pcx, dz = (z0 + z1) / 2 - pcz
        return Math.max(0, (dx * fx + dz * fz) / Math.max(0.3, Math.hypot(dx, dz)))
      }
      case 'room-center': {
        const [x0, z0, x1, z1] = G.bbox
        return Math.max(0, 1 - Math.hypot((x0 + x1) / 2 - pcx, (z0 + z1) / 2 - pcz) / (Math.min(x1 - x0, z1 - z0) / 2))
      }
      case 'window-side': {
        let best = 0.3
        for (const Z of [...G.windows, ...G.doors.filter(({ o }) => o.kind === 'slider')]) {
          const n = Z.X.n, side = Z.side
          const wn: P = [n[0] * side, n[1] * side]
          const dot = Math.abs(wn[0] * fx + wn[1] * fz)
          const [zx, zz] = centroid(Z.full)
          const d = Math.hypot(zx - pcx, zz - pcz)
          if (d > 3) continue
          best = Math.max(best, dot < 0.2 ? 1 : 0.2)
        }
        return best
      }
      case 'clear-front': case 'clear-around': {
        const D = c.depth ?? 0.6
        const { minX, maxX, minZ, maxZ } = O.clearanceBox ?? O.box
        const ex = [minX, maxX, minZ, maxZ]
        const pieces = obstacles().filter((q) => !mayOverlap(q.type, O.type))
        const zone: LocalBox = c.constraint === 'clear-front' ? { minX: ex[0], maxX: ex[1], minZ: ex[3], maxZ: ex[3] + D } : { minX: ex[0] - D, maxX: ex[1] + D, minZ: ex[2] - D, maxZ: ex[3] + D }
        let n = 0, free = 0
        const step = 0.1
        for (let lx = zone.minX + step / 2; lx < zone.maxX; lx += step) for (let lz = zone.minZ + step / 2; lz < zone.maxZ; lz += step) {
          if (c.constraint === 'clear-around' && lx > ex[0] && lx < ex[1] && lz > ex[2] && lz < ex[3]) continue
          n++
          const [wx, wz] = rotVec(lx, lz, p.rot)
          const x = p.x + wx, z = p.z + wz
          if (!G.usable(x, z)) continue
          if (pieces.some((q) => inPoly(x, z, q.fp))) continue
          free++
        }
        return n ? free / n : 1
      }
      case 'away-from-doors': {
        let d = Infinity
        for (const Z of G.doors) d = Math.min(d, polyDist(p.fp, Z.full))
        return Number.isFinite(d) ? Math.min(1, d / 0.6) : 1
      }
      case 'no-slivers': {
        let bad = 0
        for (const q of obstacles()) { if (mayOverlap(q.type, O.type)) continue; const d = polyDist(p.fp, q.fp); if (d > 0.08 && d < 0.5) bad++ }
        for (const F of G.faces) {
          if (F === p.face) continue
          const d = Math.min(...p.fp.map(([x, z]) => faceDist(F, x, z)))
          const s = p.fp.map(([x, z]) => faceParam(F, x, z))
          if (Math.max(...s) < F.s0 || Math.min(...s) > F.s1) continue
          if (d > 0.08 && d < 0.45) bad++
        }
        return Math.max(0, 1 - bad * 0.4)
      }
    }
    return 0
  }
}

class TimeUp extends Error {}

/** near-duplicate poses (same rotation, within 0.2 m) collapse to the best-scored one */
function dedupe(c: Placement[]): Placement[] {
  const seen = new Set<string>()
  return c.filter((p) => { const k = `${Math.round(p.x / 0.2)}|${Math.round(p.z / 0.2)}|${p.rot}`; if (seen.has(k)) return false; seen.add(k); return true })
}

/** a fixed item / window / door as a solver target (Holodeck's initial_state) */
export function placementOf(it: FurnitureItem, box: LocalBox, height: number, extra: Partial<Placement> = {}): Placement {
  const r = it.rot ?? 0
  return { name: it.id, type: it.type, x: it.x, z: it.z, rot: r, box, height, fp: footprint(it.x, it.z, r, box), score: 0, ...extra }
}
export function zonePlacement(name: string, type: string, Z: OpeningZone): Placement {
  const c = centroid(Z.full)
  const side: P = [Z.X.n[0] * Z.side, Z.X.n[1] * Z.side]
  const r = normRot(deg(Math.atan2(side[0], side[1])))
  return { name, type, x: c[0], z: c[1], rot: r, box: { minX: -Z.o.width / 2, maxX: Z.o.width / 2, minZ: -Z.depth / 2, maxZ: Z.depth / 2 }, height: 0, fp: Z.full, score: 0, virtual: true }
}
