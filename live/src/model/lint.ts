// Layout lint: the placement problems a person notices on a walkthrough — art over doors, furniture inside walls
// or overlapping, things floating without support, blocked doors and windows, rooms you cannot walk into, and
// wall joins that leave gaps. Pure data in, violations out (no DOM, no three.js); the caller supplies item
// bounds (from the real generators) and floor heights (from the real builder).
import type { FurnitureItem, HomeSpec, LevelSpec, OpeningSpec, WallSpec } from './spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from './spec'

export interface ItemBounds { min: [number, number, number]; max: [number, number, number] }
export interface LintContext {
  /** local-space bounds of the generated item (holder at the origin, unrotated); null if unknown */
  bounds(it: FurnitureItem): ItemBounds | null
  /** world height the item's origin is placed at (as placeFurniture does: explicit y, ceiling, or the floor) */
  baseY(it: FurnitureItem): number
  /** floor / platform / ground height under a plan point on a level, ignoring any item */
  floorAt(levelId: string, x: number, z: number): number
}
export interface Violation { rule: string; level: string; item?: string; wall?: string; msg: string }

export type P = [number, number]
const f2 = (v: number) => v.toFixed(2)

// ---- item classes (exported for the layout solver, src/layout) --------------------------------------------
export const WALL_ITEMS = new Set(['art', 'mirror', 'towelRail', 'wallSconce'])
export const SURFACE_ITEMS = new Set([
  'tableLamp', 'vase', 'books', 'barTray', 'bowl', 'candle', 'candleholder', 'ceramic', 'cookbook', 'cookware',
  'cuttingBoard', 'diningCenterpiece', 'espressoMachine', 'fruitBowl', 'herbs', 'kettle', 'magazine', 'oliveOil',
  'pitcher', 'plate', 'saltPepper', 'standMixer', 'toaster', 'tray', 'wineBottle', 'wineGlass',
])
export const NON_BLOCKING = new Set(['rug', 'curtain', 'downlight'])
/** items whose front (local +z) must be reachable */
export const FRONT_ACCESS = new Set(['desk', 'dresser', 'wardrobe', 'vanity', 'toilet', 'kitchenRun', 'island', 'shelving', 'mediaConsole', 'fireplace', 'sofa', 'sectional', 'armchair', 'tub', 'shower', 'bench'])
/** pairs that may overlap in plan (chairs tucked under tables, stools under counters) */
export const MAY_OVERLAP: [string, string][] = [['diningChair', 'diningTable'], ['diningChair', 'desk'], ['barStool', 'island'], ['barStool', 'kitchenRun'], ['bench', 'diningTable']]
export const mayOverlap = (a: string, b: string): boolean => MAY_OVERLAP.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
/** may stand in front of a window */
export const WINDOW_OK = new Set(['curtain', 'plantPot', 'planterUrn', 'lowPlanter', 'rug', 'floorLamp', 'diningChair', 'barStool', 'outdoorChair', 'outdoorSofa', 'outdoorCoffeeTable', 'model:lounge_chair', 'armchair', 'coffeeTable', 'diningTable', 'diningSet', 'island', 'tub', 'bench'])
export const PASSAGE: OpeningSpec['kind'][] = ['door', 'slider', 'opening', 'pivot', 'garage']

// ---- geometry ------------------------------------------------------------------------------------------
export const rot = (x: number, z: number, deg: number): P => { const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return [x * c + z * s, -x * s + z * c] }
export const unrot = (x: number, z: number, deg: number): P => rot(x, z, -deg)
/** world plan footprint of an item: its local bounds box at the item's pose, shrunk by `inset` / grown by `grow` */
export function rect(it: FurnitureItem, b: ItemBounds, inset = 0, grow = 0): P[] {
  const d = grow - inset
  return ([[b.min[0] - d, b.min[2] - d], [b.max[0] + d, b.min[2] - d], [b.max[0] + d, b.max[2] + d], [b.min[0] - d, b.max[2] + d]] as P[])
    .map(([x, z]) => { const [rx, rz] = rot(x, z, it.rot ?? 0); return [it.x + rx, it.z + rz] as P })
}
/** separating-axis overlap of two convex polygons (touching does not count) */
export function overlap(a: P[], b: P[]): boolean {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length]
    const nx = z2 - z1, nz = x1 - x2
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity
    for (const [x, z] of a) { const p = x * nx + z * nz; a0 = Math.min(a0, p); a1 = Math.max(a1, p) }
    for (const [x, z] of b) { const p = x * nx + z * nz; b0 = Math.min(b0, p); b1 = Math.max(b1, p) }
    if (a1 <= b0 + 1e-9 || b1 <= a0 + 1e-9) return false
  }
  return true
}
export function inPoly(x: number, z: number, poly: P[]): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}
export const area = (poly: P[]): number => Math.abs(poly.reduce((s, [x, z], i) => { const [x2, z2] = poly[(i + 1) % poly.length]; return s + x * z2 - x2 * z }, 0)) / 2

export interface Wall { w: WallSpec; a: P; b: P; len: number; u: P; n: P; t: number; band: P[] }
/** every wall of a level with its unit direction u, normal n, thickness t and plan band (the wall's solid footprint) */
export function walls(level: LevelSpec): Wall[] {
  return level.walls.map((w) => {
    const a = level.corners[w.a] as P, b = level.corners[w.b] as P
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6
    const u: P = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n: P = [-u[1], u[0]]
    const t = w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)
    const h = t / 2
    const band: P[] = [[a[0] + n[0] * h, a[1] + n[1] * h], [b[0] + n[0] * h, b[1] + n[1] * h], [b[0] - n[0] * h, b[1] - n[1] * h], [a[0] - n[0] * h, a[1] - n[1] * h]]
    return { w, a, b, len, u, n, t, band }
  })
}
/** plan rectangle hugging one face of a wall: along [s0, s1], from the face out to `depth` on side `side` (+1 = n, -1 = -n) */
export function faceRect(W: Wall, s0: number, s1: number, side: number, depth: number, gap = 0): P[] {
  const off0 = side * (W.t / 2 + gap), off1 = side * (W.t / 2 + depth)
  const at = (s: number, o: number): P => [W.a[0] + W.u[0] * s + W.n[0] * o, W.a[1] + W.u[1] * s + W.n[1] * o]
  return [at(s0, off0), at(s1, off0), at(s1, off1), at(s0, off1)]
}

// ---- per-item rules shared with the layout solver (src/layout) --------------------------------------------
/** walls an item's footprint sticks into (a passage opening cut through the wall there does not count) */
export function inWallHits(it: FurnitureItem, b: ItemBounds, W: Wall[]): Wall[] {
  const inner = rect(it, b, 0.03)
  return W.filter((X) => {
    if (!overlap(inner, X.band)) return false
    const sAlong = [0, 1, 2, 3].map((i) => (inner[i][0] - X.a[0]) * X.u[0] + (inner[i][1] - X.a[1]) * X.u[1])
    const s0 = Math.min(...sAlong), s1 = Math.max(...sAlong)
    return !(X.w.openings ?? []).some((o) => PASSAGE.includes(o.kind) && s0 >= o.at - o.width / 2 && s1 <= o.at + o.width / 2)
  })
}

/** one side of one opening: a passage's clearance (`full` zone; wide openings need only one of `lanes` clear) or a window's sill zone */
export interface OpeningZone {
  kind: 'door' | 'window'
  X: Wall
  o: OpeningSpec
  side: number
  /** this side is inside a room */
  indoor: boolean
  room: { r: LevelSpec['rooms'][number]; poly: P[] } | undefined
  /** clearance depth in front of a passage (0.85 m, 0.6 m in small rooms) */
  depth: number
  /** door: the whole clearance; window: the 0.3 m zone in front of the glass */
  full: P[]
  /** door wider than 1.3 m: the candidate 0.9 m walk-through lanes (one must stay clear); otherwise null */
  lanes: P[][] | null
}
/** clearance zones of every opening of a level, both sides (window zones only on indoor sides) */
export function openingZones(W: Wall[], roomAt: (x: number, z: number) => { r: LevelSpec['rooms'][number]; poly: P[] } | undefined): OpeningZone[] {
  const out: OpeningZone[] = []
  for (const X of W) for (const o of X.w.openings ?? []) {
    const passage = PASSAGE.includes(o.kind)
    for (const side of [1, -1]) {
      const probe = faceRect(X, o.at - 0.05, o.at + 0.05, side, 0.4)
      const cx = probe.reduce((s, q) => s + q[0], 0) / 4, cz = probe.reduce((s, q) => s + q[1], 0) / 4
      const sideRoom = roomAt(cx, cz)
      // powder rooms and small baths cannot keep 0.85 m in front of the door; 0.6 m is the usual code minimum there
      const depth = sideRoom && area(sideRoom.poly) < 4.5 ? 0.6 : 0.85
      if (passage) {
        const full = faceRect(X, o.at - o.width / 2 - 0.05, o.at + o.width / 2 + 0.05, side, depth, 0.01)
        // a wide slider / opening only needs one walk-through lane (~0.9 m) kept clear
        const lanes = o.width > 1.3 ? Array.from({ length: Math.ceil((o.width - 0.9) / 0.1) + 1 }, (_, i) => Math.min(o.at - o.width / 2 + i * 0.1, o.at + o.width / 2 - 0.9)).map((s0) => faceRect(X, s0, s0 + 0.9, side, depth, 0.01)) : null
        out.push({ kind: 'door', X, o, side, indoor: !!sideRoom, room: sideRoom, depth, full, lanes })
      } else if (sideRoom) {
        out.push({ kind: 'window', X, o, side, indoor: true, room: sideRoom, depth: 0.3, full: faceRect(X, o.at - o.width / 2 + 0.05, o.at + o.width / 2 - 0.05, side, 0.3, 0.01), lanes: null })
      }
    }
  }
  return out
}
/** does a floor item (top `top` m above the floor) wall in this window? */
export function blocksWindow(it: FurnitureItem, b: ItemBounds, top: number, Z: OpeningZone): boolean {
  return Z.kind === 'window' && !WINDOW_OK.has(it.type) && top > Z.o.sill + 0.05 && overlap(rect(it, b, 0.02), Z.full)
}

/** Floor area swept by a hinged leaf, matching the opening builder's hinge and swing directions. */
export function doorSwing(zone: OpeningZone): P[] | null {
  const { X, o, side } = zone
  const swingSide = (X.w.outside === 'right' ? 1 : -1) * (o.swing === 'out' ? -1 : 1)
  if (o.kind !== 'door' || side !== swingSide || o.width <= 0.12) return null
  const hinge = o.hinge === 'end' ? -1 : 1
  const along = o.at - hinge * (o.width / 2 - 0.06)
  const depth = Math.min(0.05, X.t / 2) * side
  const origin: P = [X.a[0] + X.u[0] * along + X.n[0] * depth, X.a[1] + X.u[1] * along + X.n[1] * depth]
  const radius = o.width - 0.10
  return [origin, ...Array.from({ length: 9 }, (_, i): P => {
    const angle = i * Math.PI / 16
    const dx = radius * Math.cos(angle) * hinge, dz = radius * Math.sin(angle) * side
    return [origin[0] + X.u[0] * dx + X.n[0] * dz, origin[1] + X.u[1] * dx + X.n[1] * dz]
  })]
}

// ---- the lint ------------------------------------------------------------------------------------------
export function lintHome(spec: HomeSpec, ctx: LintContext): Violation[] {
  const out: Violation[] = []
  for (const level of spec.levels) lintLevel(spec, level, ctx, out)
  return out
}

function lintLevel(spec: HomeSpec, level: LevelSpec, ctx: LintContext, out: Violation[]): void {
  const L = level.id
  const W = walls(level)
  const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id] as P) }))
  const roomAt = (x: number, z: number) => rooms.find((q) => inPoly(x, z, q.poly))
  const items = (spec.furniture ?? []).filter((it) => (it.level ?? spec.levels[0].id) === L)
  interface Placed { it: FurnitureItem; b: ItemBounds; y0: number; y1: number; fp: P[]; indoor: boolean }
  const placed: Placed[] = []
  for (const it of items) {
    const b = ctx.bounds(it)
    if (!b) { out.push({ rule: 'unknown-item', level: L, item: it.id, msg: `${it.id}: unknown furniture type '${it.type}'` }); continue }
    const y = ctx.baseY(it)
    placed.push({ it, b, y0: y + b.min[1], y1: y + b.max[1], fp: rect(it, b), indoor: !!roomAt(it.x, it.z) })
  }
  const kind = (p: Placed) => (WALL_ITEMS.has(p.it.type) ? 'wall' : p.it.y === 'ceiling' ? 'ceiling' : SURFACE_ITEMS.has(p.it.type) || (p.it.type === 'plantPot' && typeof p.it.y === 'number') ? 'surface' : NON_BLOCKING.has(p.it.type) ? 'soft' : 'floor')
  const floorItems = placed.filter((p) => kind(p) === 'floor')
  const where = (p: { it: FurnitureItem }) => `${p.it.id} (${p.it.type} at ${f2(p.it.x)}, ${f2(p.it.z)})`
  const floorOf = (x: number, z: number) => ctx.floorAt(L, x, z)

  // -- wall topology: joins that leave slits or steps --------------------------------------------------
  const ids = Object.keys(level.corners)
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = level.corners[ids[i]], b = level.corners[ids[j]]
    const d = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (d <= 1e-6 || d >= 0.25) continue
    const shortReturn = level.preserveWallThickness && W.some(({ w }) =>
      (w.a === ids[i] && w.b === ids[j]) || (w.b === ids[i] && w.a === ids[j]))
    if (!shortReturn) out.push({ rule: 'wall-join', level: L, msg: `corners '${ids[i]}' and '${ids[j]}' are only ${f2(d)} m apart; merge them into one corner so the walls meet` })
  }
  for (const V of W) for (const cid of [V.w.a, V.w.b]) {
    const c = level.corners[cid] as P
    for (const X of W) {
      if (X === V || X.w.a === cid || X.w.b === cid) continue
      const s = (c[0] - X.a[0]) * X.u[0] + (c[1] - X.a[1]) * X.u[1]
      const off = Math.abs((c[0] - X.a[0]) * X.n[0] + (c[1] - X.a[1]) * X.n[1])
      if (s > 0.05 && s < X.len - 0.05 && off < X.t / 2 + 0.02) out.push({ rule: 'wall-join', level: L, wall: X.w.id, msg: `wall '${V.w.id}' ends at corner '${cid}' in the middle of wall '${X.w.id}' (${f2(s)} m from its corner '${X.w.a}'); split '${X.w.id}' at '${cid}' into two walls (move its openings to the right half with adjusted 'at')` })
    }
  }
  for (const cid of level.preserveWallThickness ? [] : ids) {
    const at = W.filter((X) => X.w.a === cid || X.w.b === cid)
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const A = at[i], B = at[j]
      const collinear = Math.abs(A.u[0] * B.n[0] + A.u[1] * B.n[1]) < 0.02
      if (collinear && Math.abs(A.t - B.t) > 0.005) out.push({ rule: 'wall-join', level: L, wall: A.w.id, msg: `walls '${A.w.id}' (${f2(A.t)} m) and '${B.w.id}' (${f2(B.t)} m) continue each other at corner '${cid}' with different thickness, leaving a step/slit; give both the same thickness` })
    }
  }

  // -- every item: inside walls, in the house, floating ------------------------------------------------
  for (const p of placed) {
    const k = kind(p)
    if (k === 'floor' || (k === 'soft' && p.it.type !== 'curtain')) {
      for (const X of inWallHits(p.it, p.b, W)) out.push({ rule: 'in-wall', level: L, item: p.it.id, wall: X.w.id, msg: `${where(p)} sticks into wall '${X.w.id}'; move it fully inside the room` })
      if (k === 'floor' && typeof p.it.y === 'number') {
        const fl = floorOf(p.it.x, p.it.z)
        if (Math.abs(p.it.y - fl) > 0.02) out.push({ rule: 'floating', level: L, item: p.it.id, msg: `${where(p)} has y=${f2(p.it.y)} but the floor there is at ${f2(fl)}; remove 'y' (floor items sit on the floor automatically)` })
      }
    }
    if (k === 'surface') {
      if (typeof p.it.y !== 'number') { out.push({ rule: 'floating', level: L, item: p.it.id, msg: `${where(p)} is a tabletop item standing on the floor; give it y = the top of the furniture it sits on` }); continue }
      const sup = floorItems.filter((q) => inPoly(p.it.x, p.it.z, rect(q.it, q.b, 0.02)))
      const top = sup.map((q) => q.y1).sort((a, b) => Math.abs(a - (p.it.y as number)) - Math.abs(b - (p.it.y as number)))[0]
      if (top === undefined) out.push({ rule: 'floating', level: L, item: p.it.id, msg: `${where(p)} at y=${f2(p.it.y)} has nothing under it; place it on a table / nightstand / dresser (inside its top) or remove it` })
      else if (Math.abs(top - p.it.y) > 0.04) out.push({ rule: 'floating', level: L, item: p.it.id, msg: `${where(p)} at y=${f2(p.it.y)} does not sit on its support (top at ${top.toFixed(3)}); set y to ${top.toFixed(3)}` })
    }
    if (k === 'wall' || p.it.type === 'curtain') lintWallItem(p, W, level, floorItems, out, where, floorOf)
  }

  // -- overlaps between floor items ------------------------------------------------------------------
  for (let i = 0; i < floorItems.length; i++) for (let j = i + 1; j < floorItems.length; j++) {
    const A = floorItems[i], B = floorItems[j]
    if (MAY_OVERLAP.some(([a, b]) => (a === A.it.type && b === B.it.type) || (a === B.it.type && b === A.it.type))) continue
    if (A.y1 <= B.y0 + 0.01 || B.y1 <= A.y0 + 0.01) continue
    if (overlap(rect(A.it, A.b, 0.02), rect(B.it, B.b, 0.02))) out.push({ rule: 'overlap', level: L, item: A.it.id, msg: `${where(A)} overlaps ${where(B)}` })
  }

  // -- doors must stay clear, windows must not be walled in by tall furniture --------------------------
  for (const Z of openingZones(W, roomAt)) {
    const { X, o, depth } = Z
    if (Z.kind === 'door') {
      const sideItems = floorItems.filter((p) => p.indoor === Z.indoor)
      const hits = (z: P[]) => sideItems.filter((p) => overlap(rect(p.it, p.b, 0.02), z))
      const clear = (Z.lanes ?? [Z.full]).some((z) => hits(z).length === 0)
      if (!clear) for (const p of hits(Z.full)) out.push({ rule: 'blocks-door', level: L, item: p.it.id, wall: X.w.id, msg: `${where(p)} stands in the ${f2(depth)} m clearance of ${o.kind} '${o.id}' on wall '${X.w.id}' (opening centre at ${f2(X.a[0] + X.u[0] * o.at)}, ${f2(X.a[1] + X.u[1] * o.at)}, ${f2(o.width)} m wide)${o.width > 1.3 ? '; keep at least one 0.9 m lane in front of it open' : '; move it away from the doorway'}` })
    } else {
      const floorY = level.elevation
      for (const p of floorItems) if (blocksWindow(p.it, p.b, p.y1 - floorY, Z)) out.push({ rule: 'blocks-window', level: L, item: p.it.id, wall: X.w.id, msg: `${where(p)} (top ${f2(p.y1 - floorY)} m above the floor) stands against window '${o.id}' (sill ${f2(o.sill)} m) on wall '${X.w.id}'; move it to a solid stretch of wall` })
    }
  }

  lintCirculation(spec, level, W, rooms, placed.filter((p) => kind(p) === 'floor' && p.indoor), out, where)
}

function lintWallItem(p: { it: FurnitureItem; b: ItemBounds; y0: number; y1: number }, W: Wall[], level: LevelSpec, floorItems: { it: FurnitureItem; b: ItemBounds; y1: number }[], out: Violation[], where: (p: { it: FurnitureItem }) => string, floorOf: (x: number, z: number) => number): void {
  const L = level.id
  const fwd = rot(0, 1, p.it.rot ?? 0)
  const back = rot(0, p.b.min[2], p.it.rot ?? 0)
  const bx = p.it.x + back[0], bz = p.it.z + back[1]
  let best: { X: Wall; s: number; gap: number } | null = null
  for (const X of W) {
    if (Math.abs(fwd[0] * X.n[0] + fwd[1] * X.n[1]) < 0.9) continue
    const s = (p.it.x - X.a[0]) * X.u[0] + (p.it.z - X.a[1]) * X.u[1]
    if (s < -0.05 || s > X.len + 0.05) continue
    const gap = Math.abs((bx - X.a[0]) * X.n[0] + (bz - X.a[1]) * X.n[1]) - X.t / 2
    if (gap > -0.04 && gap < 0.15 && (!best || gap < best.gap)) best = { X, s, gap }
  }
  if (!best) { out.push({ rule: 'wall-item', level: L, item: p.it.id, msg: `${where(p)} is not hung on a wall (its back must touch a wall face and it must face into the room)` }); return }
  const { X } = best
  const corners = rect(p.it, p.b).map(([x, z]) => (x - X.a[0]) * X.u[0] + (z - X.a[1]) * X.u[1])
  const s0 = Math.min(...corners), s1 = Math.max(...corners)
  const floor = floorOf(p.it.x + fwd[0] * 0.3, p.it.z + fwd[1] * 0.3)
  const v0 = p.y0 - floor, v1 = p.y1 - floor
  if (p.it.type === 'curtain') {
    const covers = (X.w.openings ?? []).some((o) => (o.kind === 'window' || o.kind === 'slider') && Math.min(s1, o.at + o.width / 2) - Math.max(s0, o.at - o.width / 2) > o.width * 0.5)
    if (!covers) out.push({ rule: 'wall-item', level: L, item: p.it.id, wall: X.w.id, msg: `${where(p)} hangs on wall '${X.w.id}' but not over a window or slider` })
    return
  }
  for (const o of X.w.openings ?? []) {
    const along = Math.min(s1, o.at + o.width / 2 + 0.08) - Math.max(s0, o.at - o.width / 2 - 0.08)
    const up = Math.min(v1, o.head + 0.15) - Math.max(v0, o.sill - 0.08)
    if (along > 0 && up > 0) out.push({ rule: 'covers-opening', level: L, item: p.it.id, wall: X.w.id, msg: `${where(p)} covers ${o.kind} '${o.id}' on wall '${X.w.id}' (opening spans ${f2(o.at - o.width / 2)}–${f2(o.at + o.width / 2)} m along the wall, the art ${f2(s0)}–${f2(s1)}); move it to a solid stretch of wall` })
  }
  if (p.it.type === 'art' && p.it.p?.lean && Math.abs(v0) <= 0.035) return
  const faceSide = Math.sign(fwd[0] * X.n[0] + fwd[1] * X.n[1])
  const room = level.rooms.find((r) => inPoly(p.it.x + fwd[0] * 0.3, p.it.z + fwd[1] * 0.3, r.poly.map((id) => level.corners[id] as P)))
  const ceiling = room?.ceilingHeight ?? level.ceiling
  if (v0 < 0.75 || (room?.ceiling !== 'vault' && v1 > ceiling - 0.1)) out.push({ rule: 'wall-item', level: L, item: p.it.id, msg: `${where(p)} hangs from ${f2(v0)} to ${f2(v1)} m above the floor (ceiling ${f2(ceiling)} m); hang art with its centre near 1.5 m and its bottom at least 0.9 m up` })
  for (const q of floorItems) {
    const qs = rect(q.it, q.b).map(([x, z]) => ({ s: (x - X.a[0]) * X.u[0] + (z - X.a[1]) * X.u[1], d: ((x - X.a[0]) * X.n[0] + (z - X.a[1]) * X.n[1]) * faceSide }))
    const near = qs.some((c) => c.d > 0) && Math.min(...qs.map((c) => Math.abs(c.d))) < X.t / 2 + 0.6
    const ov = Math.min(s1, Math.max(...qs.map((c) => c.s))) - Math.max(s0, Math.min(...qs.map((c) => c.s)))
    if (near && ov > 0.05 && q.y1 - floor > v0 - 0.1) out.push({ rule: 'covers-opening', level: L, item: p.it.id, msg: `${where(p)} hangs behind ${where(q)} (art bottom ${f2(v0)} m, furniture top ${f2(q.y1 - floor)} m); raise the art or move one of them` })
  }
}

/** the level's floor on a 5 cm occupancy grid, flooded from the entrances (exterior doors, arriving stairs) */
export interface WalkGrid {
  C: number; x0: number; z0: number; nx: number; nz: number
  /** room index of each cell (-1 outside every room) */
  roomOf: Int16Array
  /** 1 = wall, stair, outside, or within a body radius of furniture */
  blocked: Uint8Array
  /** 1 = reachable on foot from an entrance */
  reach: Uint8Array
  /** false when no entrance reaches open floor (nothing was flooded) */
  entered: boolean
  cell(x: number, z: number): number
  /** some cell within `r` of (x, z) is reachable */
  reachable(x: number, z: number, r?: number): boolean
}
export function walkGrid(spec: HomeSpec, level: LevelSpec, W: Wall[], rooms: { r: LevelSpec['rooms'][number]; poly: P[] }[], items: { it: FurnitureItem; b: ItemBounds }[]): WalkGrid {
  const C = 0.05, BODY = 0.2
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const q of rooms) for (const [x, z] of q.poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z) }
  x0 -= 1; z0 -= 1; x1 += 1; z1 += 1
  const nx = Math.ceil((x1 - x0) / C), nz = Math.ceil((z1 - z0) / C)
  const roomOf = new Int16Array(nx * nz).fill(-1)
  const blocked = new Uint8Array(nx * nz)
  const cx = (i: number) => x0 + (i + 0.5) * C, cz = (k: number) => z0 + (k + 0.5) * C
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const r = rooms.findIndex((q) => inPoly(cx(i), cz(k), q.poly))
    roomOf[k * nx + i] = r
    if (r < 0) blocked[k * nx + i] = 1
  }
  const mark = (minX: number, maxX: number, minZ: number, maxZ: number, f: (x: number, z: number) => number) => {
    for (let k = Math.max(0, Math.floor((minZ - z0) / C)); k <= Math.min(nz - 1, Math.ceil((maxZ - z0) / C)); k++)
      for (let i = Math.max(0, Math.floor((minX - x0) / C)); i <= Math.min(nx - 1, Math.ceil((maxX - x0) / C)); i++) {
        const v = f(cx(i), cz(k)); if (v >= 0) blocked[k * nx + i] = v
      }
  }
  // walls block, passages through them are open
  for (const X of W) {
    const xs = X.band.map((p) => p[0]), zs = X.band.map((p) => p[1])
    mark(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
      const s = (x - X.a[0]) * X.u[0] + (z - X.a[1]) * X.u[1], d = Math.abs((x - X.a[0]) * X.n[0] + (z - X.a[1]) * X.n[1])
      if (s < -X.t / 2 || s > X.len + X.t / 2 || d > X.t / 2 + 0.01) return -1
      const gap = (X.w.openings ?? []).some((o) => PASSAGE.includes(o.kind) && o.sill <= 0.05 && s > o.at - o.width / 2 + 0.03 && s < o.at + o.width / 2 - 0.03)
      return gap ? 0 : 1
    })
  }
  // stairs on this level are obstacles (their foot stays reachable)
  for (const st of level.stairs ?? []) {
    const len = Math.hypot(st.to[0] - st.from[0], st.to[1] - st.from[1]) || 1
    const u: P = [(st.to[0] - st.from[0]) / len, (st.to[1] - st.from[1]) / len]
    mark(Math.min(st.from[0], st.to[0]) - st.width, Math.max(st.from[0], st.to[0]) + st.width, Math.min(st.from[1], st.to[1]) - st.width, Math.max(st.from[1], st.to[1]) + st.width, (x, z) => {
      const s = (x - st.from[0]) * u[0] + (z - st.from[1]) * u[1], d = Math.abs((x - st.from[0]) * -u[1] + (z - st.from[1]) * u[0])
      return s > 0.25 && s < len && d < st.width / 2 ? 1 : -1
    })
  }
  // furniture blocks, inflated by a body radius
  for (const p of items) {
    const fp = rect(p.it, p.b, 0, BODY + 0.05)
    const xs = fp.map((q) => q[0]), zs = fp.map((q) => q[1])
    mark(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
      const [lx, lz] = unrot(x - p.it.x, z - p.it.z, p.it.rot ?? 0)
      const dx = Math.max(p.b.min[0] - lx, 0, lx - p.b.max[0]), dz = Math.max(p.b.min[2] - lz, 0, lz - p.b.max[2])
      return Math.hypot(dx, dz) < BODY ? 1 : -1
    })
  }
  const cell = (x: number, z: number) => { const i = Math.floor((x - x0) / C), k = Math.floor((z - z0) / C); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i }
  // seeds: just inside every exterior door, or at the head of stairs arriving from the level below
  const seeds: number[] = []
  for (const X of W) for (const o of X.w.openings ?? []) {
    if (!PASSAGE.includes(o.kind) || o.sill > 0.05) continue
    const c: P = [X.a[0] + X.u[0] * o.at, X.a[1] + X.u[1] * o.at]
    const sides = [1, -1].map((s) => [c[0] + X.n[0] * s * (X.t / 2 + 0.3), c[1] + X.n[1] * s * (X.t / 2 + 0.3)] as P)
    const inside = sides.filter(([x, z]) => rooms.some((q) => inPoly(x, z, q.poly)))
    if (inside.length === 1) seeds.push(cell(inside[0][0], inside[0][1]))
  }
  const below = spec.levels[spec.levels.indexOf(level) - 1]
  for (const st of below?.stairs ?? []) {
    const len = Math.hypot(st.to[0] - st.from[0], st.to[1] - st.from[1]) || 1
    seeds.push(cell(st.to[0] + ((st.to[0] - st.from[0]) / len) * 0.4, st.to[1] + ((st.to[1] - st.from[1]) / len) * 0.4))
  }
  const reach = new Uint8Array(nx * nz)
  const queue: number[] = []
  for (const s of seeds) {
    if (s < 0) continue
    // nudge a seed that lands on an obstacle to the nearest open cell
    let best = -1, bd = Infinity
    const si = s % nx, sk = Math.floor(s / nx)
    for (let dk = -12; dk <= 12; dk++) for (let di = -12; di <= 12; di++) {
      const i = si + di, k = sk + dk
      if (i < 0 || k < 0 || i >= nx || k >= nz || blocked[k * nx + i]) continue
      const d = di * di + dk * dk
      if (d < bd) { bd = d; best = k * nx + i }
    }
    if (best >= 0 && !reach[best]) { reach[best] = 1; queue.push(best) }
  }
  const entered = queue.length > 0
  for (let h = 0; h < queue.length; h++) {
    const c = queue[h], i = c % nx
    for (const n of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) if (n >= 0 && n < nx * nz && !blocked[n] && !reach[n]) { reach[n] = 1; queue.push(n) }
  }
  const reachable = (x: number, z: number, r = 0.1) => {
    for (let dz = -r; dz <= r + 1e-9; dz += C) for (let dx = -r; dx <= r + 1e-9; dx += C) { const c = cell(x + dx, z + dz); if (c >= 0 && reach[c]) return true }
    return false
  }
  return { C, x0, z0, nx, nz, roomOf, blocked, reach, entered, cell, reachable }
}

/** walkability: flood the level's floor from the entrances and check that doors, rooms, beds and fronts are reachable */
function lintCirculation(spec: HomeSpec, level: LevelSpec, W: Wall[], rooms: { r: LevelSpec['rooms'][number]; poly: P[] }[], items: { it: FurnitureItem; b: ItemBounds }[], out: Violation[], where: (p: { it: FurnitureItem }) => string): void {
  if (!rooms.length) return
  const L = level.id
  const G = walkGrid(spec, level, W, rooms, items)
  if (!G.entered) { out.push({ rule: 'circulation', level: L, msg: `level '${L}': no way in (no exterior door or arriving stair reaches open floor)` }); return }
  const { nx, nz, roomOf, blocked, reach, reachable } = G
  // every passage reachable from both of its indoor sides
  for (const X of W) for (const o of X.w.openings ?? []) {
    if (!PASSAGE.includes(o.kind) || o.sill > 0.05) continue
    const c: P = [X.a[0] + X.u[0] * o.at, X.a[1] + X.u[1] * o.at]
    for (const s of [1, -1]) {
      const x = c[0] + X.n[0] * s * (X.t / 2 + 0.35), z = c[1] + X.n[1] * s * (X.t / 2 + 0.35)
      const room = rooms.find((q) => inPoly(x, z, q.poly))
      if (room && !reachable(x, z, 0.15)) out.push({ rule: 'circulation', level: L, wall: X.w.id, msg: `${o.kind} '${o.id}' on wall '${X.w.id}' cannot be walked to from the ${room.r.name} side; clear a path (keep ~0.6 m free walkways)` })
    }
  }
  // each room mostly walkable
  rooms.forEach((q, ri) => {
    let free = 0, got = 0
    for (let c = 0; c < nx * nz; c++) if (roomOf[c] === ri && !blocked[c]) { free++; if (reach[c]) got++ }
    if (area(q.poly) > 1.5 && free > 20 && got / free < 0.5) out.push({ rule: 'circulation', level: L, msg: `room '${q.r.name}': only ${Math.round((got / free) * 100)}% of its open floor can be walked to; furniture cuts the room off — rearrange so a ~0.6 m path reaches the room's free floor` })
  })
  // beds need a walkable side, storage and fixtures a walkable front
  for (const p of items) {
    const b = p.b
    const sample = (pts: P[]) => pts.filter(([lx, lz]) => { const [rx, rz] = rot(lx, lz, p.it.rot ?? 0); return reachable(p.it.x + rx, p.it.z + rz) }).length / pts.length
    if (p.it.type === 'bed') {
      const zs = [0.25, 0.5, 0.75].map((t) => b.min[2] + (b.max[2] - b.min[2]) * t)
      const left = sample(zs.map((z) => [b.min[0] - 0.32, z] as P)), right = sample(zs.map((z) => [b.max[0] + 0.32, z] as P))
      if (Math.max(left, right) < 0.66) out.push({ rule: 'circulation', level: L, item: p.it.id, msg: `${where(p)} has no walkable side: keep ≥ 0.6 m of open floor along at least one long side of the bed` })
    } else if (FRONT_ACCESS.has(p.it.type)) {
      const xs = [0.2, 0.5, 0.8].map((t) => b.min[0] + (b.max[0] - b.min[0]) * t)
      const front = sample(xs.map((x) => [x, b.max[2] + 0.32] as P))
      const backSide = p.it.type === 'island' ? sample(xs.map((x) => [x, b.min[2] - 0.32] as P)) : 0
      if (Math.max(front, backSide) < 0.34) out.push({ rule: 'circulation', level: L, item: p.it.id, msg: `${where(p)}: its front (local +z side, rot ${p.it.rot ?? 0}°) cannot be reached; leave ≥ 0.6 m of open floor in front of it, connected to the room's door` })
    }
  }
}
