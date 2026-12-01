import { SURFACE_ITEMS } from '../model/lint'
import type { FurnitureItem, LevelSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'

// Wall-attached placement, after blueprint3d's WallItem / FloorItem snapping: art and mirrors hang flat on the
// nearest wall face, facing into the room; furniture that belongs against a wall slides back onto the wall behind
// it. Applied when furniture is placed, so authored layouts, editor drops and generated layouts all behave.

/** hung on a wall: position and orientation come from the wall */
export const WALL_HUNG = new Set(['art', 'mirror', 'towelRail', 'wallSconce'])
/** stands with its back (local -z) against a wall */
export const BACK_TO_WALL = new Set(['bed', 'dresser', 'wardrobe', 'desk', 'shelving', 'mediaConsole', 'fireplace', 'vanity', 'toilet', 'shower', 'kitchenRun', 'nightstand', 'curtain', 'consoleTable', 'sideboard', 'shoeStorage'])

interface Face { ax: number; az: number; ux: number; uz: number; len: number; nx: number; nz: number; off: number }

/** both faces of every wall of a level (normal pointing away from the wall centre line) */
function faces(level: LevelSpec): Face[] {
  const out: Face[] = []
  for (const w of level.walls) {
    const a = level.corners[w.a], b = level.corners[w.b]
    if (!a || !b) continue
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 0.05) continue
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
    const t = (w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)) / 2
    for (const s of [1, -1]) out.push({ ax: a[0], az: a[1], ux, uz, len, nx: -uz * s, nz: ux * s, off: t })
  }
  return out
}

const rotOf = (dx: number, dz: number) => (Math.atan2(dx, dz) * 180) / Math.PI // rot that makes local +z face (dx, dz)

/**
 * Snapped (x, z, rot) for an item, or null when it should stay where it is.
 * `back` is the item's local back extent (bounds.min.z, ≤ 0), `halfWidth` half its local x extent.
 */
export function snapToWall(level: LevelSpec, it: FurnitureItem, back: number, halfWidth: number, orient = false,
  range?: number): { x: number; z: number; rot: number } | null {
  if (it.imported) return null
  const hung = WALL_HUNG.has(it.type)
  if (!hung && (it.p?.wallSnap === false || range === undefined && !BACK_TO_WALL.has(it.type) && it.p?.wallSnap !== true)) return null
  const rot = it.rot ?? 0
  const t = (rot * Math.PI) / 180
  // local -z in world (the item's back direction)
  const bx = -Math.sin(t), bz = -Math.cos(t)
  let best: { d: number; f: Face } | null = null
  for (const f of faces(level)) {
    const s = (it.x - f.ax) * f.ux + (it.z - f.az) * f.uz
    if (s < halfWidth * 0.5 - 0.05 || s > f.len - halfWidth * 0.5 + 0.05) continue
    // signed distance of the item centre from this face, measured along the face normal (positive = in front)
    const d = (it.x - f.ax) * f.nx + (it.z - f.az) * f.nz - f.off
    if (d < -0.05) continue
    if (hung) {
      if (d < (range ?? 0.7) && (!best || d < best.d)) best = { d, f }
    } else {
      // only the wall the item's back faces, and only when it is close (a sofa in mid-room stays put)
      if (!orient && f.nx * bx + f.nz * bz > -0.92) continue
      const gap = d + back // distance from the item's back plane to the face
      if (gap >= -(range ?? 0.29999) && gap <= (range ?? 0.59999) && (!best || Math.abs(gap) < Math.abs(best.d))) best = { d: gap, f }
    }
  }
  if (!best) return null
  const { f } = best
  if (hung) {
    // onto the face, 5 mm proud, facing along the face normal
    const s = (it.x - f.ax) * f.ux + (it.z - f.az) * f.uz
    const px = f.ax + f.ux * s + f.nx * (f.off + 0.005), pz = f.az + f.uz * s + f.nz * (f.off + 0.005)
    return { x: px, z: pz, rot: rotOf(f.nx, f.nz) }
  }
  const move = best.d - 0.005
  return { x: it.x + f.nx * -move, z: it.z + f.nz * -move, rot: orient ? rotOf(f.nx, f.nz) : rot }
}

export interface LocalBox { minX: number; maxX: number; minZ: number; maxZ: number }
const onTop = (it: FurnitureItem) => SURFACE_ITEMS.has(it.type) || (it.type === 'plantPot' && typeof it.y === 'number')

/** is world point (x, z) inside item q's footprint (local box at q's pose)? */
export function localPoint(q: FurnitureItem, x: number, z: number): [number, number] {
  const t = ((q.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  const dx = x - q.x, dz = z - q.z
  return [dx * c - dz * s, dx * s + dz * c]
}

export function worldPoint(q: FurnitureItem, x: number, z: number): [number, number] {
  const t = ((q.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  return [q.x + x * c + z * s, q.z - x * s + z * c]
}

function covers(q: FurnitureItem, b: LocalBox, x: number, z: number): boolean {
  const [lx, lz] = localPoint(q, x, z)
  return lx >= b.minX - 0.02 && lx <= b.maxX + 0.02 && lz >= b.minZ - 0.02 && lz <= b.maxZ + 0.02
}

/**
 * Snap a whole layout: wall-attached items onto their walls, then tabletop items (lamps, vases, books, potted plants
 * with a y) ride along with whatever they stand on, so a lamp never floats where its nightstand used to be.
 */
export function snapAll(items: FurnitureItem[], levelOf: (it: FurnitureItem) => LevelSpec, boxOf: (it: FurnitureItem) => LocalBox | null): FurnitureItem[] {
  const out = items.map((it) => ({ ...it }))
  const moved = new Map<number, { dx: number; dz: number }>()
  items.forEach((it, i) => {
    const b = boxOf(it)
    if (!b) return
    const s = snapToWall(levelOf(it), it, b.minZ, (b.maxX - b.minX) / 2)
    if (!s) return
    out[i] = { ...it, ...s }
    moved.set(i, { dx: s.x - it.x, dz: s.z - it.z })
  })
  items.forEach((it, i) => {
    if (it.imported || !onTop(it)) return
    const j = items.findIndex((q, k) => {
      if (k === i || !moved.has(k) || onTop(q) || (q.level ?? '') !== (it.level ?? '')) return false
      const b = boxOf(q)
      return !!b && covers(q, b, it.x, it.z)
    })
    if (j < 0) return
    const d = moved.get(j)!
    out[i] = { ...out[i], x: it.x + d.dx, z: it.z + d.dz }
  })
  return out
}
