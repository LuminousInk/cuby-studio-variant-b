// Room geometry for the layout solver: the inner wall faces that bound one room (with their windows and doors and
// the solid stretches between them) and the door / window clearance zones that lie in the room. Everything comes
// from the layout lint's own geometry (walls, opening zones), so the solver and the lint agree on what a wall,
// a door clearance or a window zone is.
import type { LevelSpec, OpeningSpec, RoomSpec } from '../model/spec'
import { area, inPoly, openingZones, PASSAGE, walls, type OpeningZone, type P, type Wall } from '../model/lint'

export interface FaceOpening { o: OpeningSpec; s0: number; s1: number; passage: boolean }
/** one wall face bounding the room: the wall X seen from the room, along X's own parameter s (metres from X.a) */
export interface Face {
  X: Wall
  /** unit normal pointing into the room */
  n: P
  /** distance from the wall centre line to this face */
  off: number
  s0: number
  s1: number
  openings: FaceOpening[]
  /** stretches of the face without windows or doors (margins included) */
  solid: [number, number][]
}
export interface RoomGeom {
  level: LevelSpec
  room: RoomSpec
  poly: P[]
  area: number
  bbox: [number, number, number, number]
  /** walls near the room (for the in-wall rule) */
  W: Wall[]
  faces: Face[]
  /** passage clearances lying in this room (from the lint's openingZones) */
  doors: OpeningZone[]
  /** window zones on this room's side */
  windows: OpeningZone[]
  /** floor reachable from the room's doors without crossing a wall (excludes sealed pockets inside the polygon) */
  usable(x: number, z: number): boolean
}

const WIN_MARGIN = 0.1, DOOR_MARGIN = 0.12

/** point on face F at wall parameter s, pushed `d` metres into the room from the face */
export const facePoint = (F: Face, s: number, d = 0): P => [F.X.a[0] + F.X.u[0] * s + F.n[0] * (F.off + d), F.X.a[1] + F.X.u[1] * s + F.n[1] * (F.off + d)]
/** wall parameter of a world point projected on face F */
export const faceParam = (F: Face, x: number, z: number): number => (x - F.X.a[0]) * F.X.u[0] + (z - F.X.a[1]) * F.X.u[1]
/** signed distance of a world point in front of face F (positive = into the room) */
export const faceDist = (F: Face, x: number, z: number): number => (x - F.X.a[0]) * F.n[0] + (z - F.X.a[1]) * F.n[1] - F.off

export function roomGeom(level: LevelSpec, room: RoomSpec): RoomGeom {
  const poly = room.poly.map((id) => level.corners[id] as P)
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1])
  const bbox: [number, number, number, number] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  const all = walls(level)
  const W = all.filter(({ band }) => {
    const x = band.map((p) => p[0]), z = band.map((p) => p[1])
    return Math.max(...x) > bbox[0] - 1 && Math.min(...x) < bbox[2] + 1
      && Math.max(...z) > bbox[1] - 1 && Math.min(...z) < bbox[3] + 1
  })
  const inBand = (x: number, z: number, skip: Wall) => W.some((Y) => Y !== skip && inPoly(x, z, Y.band))
  const faces: Face[] = []
  for (const X of W) for (const side of [1, -1]) {
    const n: P = [X.n[0] * side, X.n[1] * side]
    const off = X.t / 2
    const runs: [number, number][] = []
    let start: number | null = null, last = 0
    const STEP = 0.02
    for (let s = -off; s <= X.len + off + 1e-9; s += STEP) {
      const x = X.a[0] + X.u[0] * s + n[0] * (off + 0.03), z = X.a[1] + X.u[1] * s + n[1] * (off + 0.03)
      const ok = inPoly(x, z, poly) && !inBand(x, z, X)
      if (ok) { if (start === null) start = s; last = s } else if (start !== null) { runs.push([start, last]); start = null }
    }
    if (start !== null) runs.push([start, last])
    for (const [a, b] of runs) {
      const s0 = a - STEP / 2, s1 = b + STEP / 2
      if (s1 - s0 < 0.3) continue
      const openings: FaceOpening[] = (X.w.openings ?? []).map((o) => ({ o, s0: o.at - o.width / 2, s1: o.at + o.width / 2, passage: PASSAGE.includes(o.kind) }))
        .filter((q) => q.s1 > s0 && q.s0 < s1)
      faces.push(mergeFace({ X, n, off, s0, s1, openings: [], solid: [] }, s0, s1, openings))
    }
  }
  // a wall split at a T-junction (normalizeLevel splits walls where partitions meet them) still reads as one wall:
  // merge collinear, contiguous faces into one face line parametrized along the first wall
  for (let i = 0; i < faces.length; i++) for (let j = faces.length - 1; j > i; j--) {
    const A = faces[i], B = faces[j]
    if (A.n[0] * B.n[0] + A.n[1] * B.n[1] < 0.999 || Math.abs(A.off - B.off) > 0.005) continue
    const ref = (x: number, z: number) => (x - A.X.a[0]) * A.X.u[0] + (z - A.X.a[1]) * A.X.u[1]
    const line = (x: number, z: number) => (x - A.X.a[0]) * A.X.n[0] + (z - A.X.a[1]) * A.X.n[1]
    if (Math.abs(line(B.X.a[0], B.X.a[1])) > 0.01 || Math.abs(line(B.X.b[0], B.X.b[1])) > 0.01) continue
    const at = (s: number): [number, number] => [B.X.a[0] + B.X.u[0] * s, B.X.a[1] + B.X.u[1] * s]
    const map = (s: number) => ref(...at(s))
    const b0 = Math.min(map(B.s0), map(B.s1)), b1 = Math.max(map(B.s0), map(B.s1))
    if (b0 > A.s1 + 0.06 || b1 < A.s0 - 0.06) continue
    const openings = [...A.openings, ...B.openings.map((q) => { const m0 = map(q.s0), m1 = map(q.s1); return { ...q, s0: Math.min(m0, m1), s1: Math.max(m0, m1) } })]
    faces[i] = mergeFace(A, Math.min(A.s0, b0), Math.max(A.s1, b1), openings)
    faces.splice(j, 1)
  }
  const roomAt = (x: number, z: number) => (inPoly(x, z, poly) ? { r: room, poly } : undefined)
  const zones = openingZones(all, roomAt)
  const doors = zones.filter((Z) => Z.kind === 'door' && Z.room)
  // flood the room's floor from its doors: walls block, so a walled-off pocket of the polygon stays unusable
  const C = 0.05, x0 = bbox[0] - C, z0 = bbox[1] - C
  const nx = Math.ceil((bbox[2] - bbox[0]) / C) + 2, nz = Math.ceil((bbox[3] - bbox[1]) / C) + 2
  const open = new Uint8Array(nx * nz), reach = new Uint8Array(nx * nz)
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * C, z = z0 + (k + 0.5) * C
    if (inPoly(x, z, poly) && !W.some((X) => inPoly(x, z, X.band))) open[k * nx + i] = 1
  }
  const cell = (x: number, z: number) => { const i = Math.floor((x - x0) / C), k = Math.floor((z - z0) / C); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i }
  const queue: number[] = []
  for (const Z of doors) {
    const cx = Z.full.reduce((t, q) => t + q[0], 0) / 4, cz = Z.full.reduce((t, q) => t + q[1], 0) / 4
    const c = cell(cx, cz)
    if (c >= 0 && open[c] && !reach[c]) { reach[c] = 1; queue.push(c) }
  }
  if (!queue.length) reach.set(open)
  for (let h = 0; h < queue.length; h++) {
    const c = queue[h], i = c % nx
    for (const n of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) if (n >= 0 && n < nx * nz && open[n] && !reach[n]) { reach[n] = 1; queue.push(n) }
  }
  // a point on a wall face counts as usable when the floor just in front of it is
  const usable = (x: number, z: number) => { for (const [dx, dz] of [[0, 0], [C, 0], [-C, 0], [0, C], [0, -C]]) { const c = cell(x + dx, z + dz); if (c >= 0 && reach[c]) return true } return false }
  return {
    level, room, poly, area: area(poly), bbox, W, doors, usable,
    faces: faces.filter((F) => { const m = (F.s0 + F.s1) / 2; const p = facePoint(F, m, 0.06); return usable(p[0], p[1]) }),
    windows: zones.filter((Z) => Z.kind === 'window' && Z.room),
  }
}

/** which room an item belongs to: the room containing it; where room polygons overlap, the one whose kind suits it */
export function roomOfPoint(level: LevelSpec, x: number, z: number, type: string): RoomSpec | undefined {
  const hits = level.rooms.filter((r) => inPoly(x, z, r.poly.map((id) => level.corners[id] as P)))
  if (hits.length < 2) return hits[0]
  const SUITS: Record<string, string[]> = { bed: ['bed'], nightstand: ['bed'], dresser: ['bed'], wardrobe: ['bed', 'closet'], sofa: ['living'], coffeeTable: ['living'], vanity: ['bath'], toilet: ['bath'], shower: ['bath'], tub: ['bath'], kitchenRun: ['kitchen', 'living'], island: ['kitchen', 'living'], diningTable: ['dining', 'living'], desk: ['office', 'bed', 'hall'] }
  const want = SUITS[type] ?? []
  return hits.find((r) => want.includes(r.kind)) ?? [...hits].sort((a, b) => area(a.poly.map((id) => level.corners[id] as P)) - area(b.poly.map((id) => level.corners[id] as P)))[0]
}

/** face F over [s0, s1] with these openings; its solid stretches recomputed */
function mergeFace(F: Face, s0: number, s1: number, openings: FaceOpening[]): Face {
  let solid: [number, number][] = [[s0, s1]]
  for (const q of openings) {
    const m = q.passage ? DOOR_MARGIN : WIN_MARGIN
    solid = solid.flatMap(([p0, p1]) => {
      const c0 = q.s0 - m, c1 = q.s1 + m
      if (c1 <= p0 || c0 >= p1) return [[p0, p1] as [number, number]]
      const out: [number, number][] = []
      if (c0 > p0) out.push([p0, c0])
      if (c1 < p1) out.push([c1, p1])
      return out
    })
  }
  return { ...F, s0, s1, openings, solid: solid.filter(([p0, p1]) => p1 - p0 > 0.25) }
}

/** the face an edge-placed footprint backs onto: its back edge within `tol` of the face and inside its stretch */
export function faceBehind(G: RoomGeom, x: number, z: number, rotDeg: number, backZ: number, tol = 0.03): Face | null {
  const t = (rotDeg * Math.PI) / 180
  const fx = Math.sin(t), fz = Math.cos(t)
  const bx = x + fx * backZ, bz = z + fz * backZ
  for (const F of G.faces) {
    if (F.n[0] * fx + F.n[1] * fz < 0.99) continue
    const s = faceParam(F, bx, bz)
    if (s < F.s0 - 0.02 || s > F.s1 + 0.02) continue
    if (Math.abs(faceDist(F, bx, bz)) <= tol) return F
  }
  return null
}

/** lengths of the solid stretches, longest first */
export const solidRuns = (G: RoomGeom): { F: Face; s0: number; s1: number; len: number }[] =>
  G.faces.flatMap((F) => F.solid.map(([s0, s1]) => ({ F, s0, s1, len: s1 - s0 }))).sort((a, b) => b.len - a.len)
