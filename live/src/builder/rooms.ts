import * as THREE from 'three'
import type { FloorZone, LevelSpec, RoofSpec, RoomSpec, V2 } from '../model/spec'
import { GeoBuilder, clipHalfPlane, signedArea, v3 } from './geo'
import { roofPlanes, undersideAt } from './roofs'

export const FLOOR_KEY = { wood: 'floorWood', tile: 'floorTile', stone: 'floorStone', concrete: 'concrete', carpet: 'floorCarpet', deck: 'deck' } as const

export function floorZone(room: RoomSpec): FloorZone {
  return room.floor ?? (room.kind === 'bath' ? 'tile' : room.kind === 'garage' ? 'concrete' : 'wood')
}

export function roomPoly(level: LevelSpec, room: RoomSpec): V2[] {
  return room.poly.map((id) => level.corners[id]).filter(Boolean)
}

/** floors: slab per room, top at level elevation */
export function buildFloor(gb: GeoBuilder, level: LevelSpec, room: RoomSpec): void {
  const poly = roomPoly(level, room)
  if (poly.length < 3) return
  const key = FLOOR_KEY[floorZone(room)]
  const P = signedArea(poly) > 0 ? poly : [...poly].reverse()
  gb.polygon(key, P.map(([x, z]) => v3(x, level.elevation, z)), { origin: v3(0, 0, 0), u: v3(1, 0, 0), v: v3(0, 0, -1) })
}

/** ceiling: flat at the room height (clamped under the roof) or vaulted along the roof underside */
export function buildCeiling(gb: GeoBuilder, level: LevelSpec, room: RoomSpec, roofs: RoofSpec[]): void {
  const poly = roomPoly(level, room)
  if (poly.length < 3) return
  const flatH = level.elevation + (room.ceilingHeight ?? level.ceiling)
  const vault = room.ceiling === 'vault'
  const key = room.ceilingFinish === 'wood' ? 'stair' : 'ceiling'
  // split the room polygon by every roof plane footprint so each piece lies on one plane
  const pieces: { poly: V2[]; y: (x: number, z: number) => number }[] = []
  let covered = false
  for (const r of roofs) {
    if (r.posts && r.posts.length) continue
    for (const pl of roofPlanes(r)) {
      // half-planes: c in [c0,c1], t in [0,span] in plane-local coordinates
      const [ox, oz] = pl.origin
      let piece = poly
      // c >= c0  :  (x-ox)*cx + (z-oz)*cz - c0 >= 0
      piece = clipHalfPlane(piece, pl.c[0], pl.c[1], -(ox * pl.c[0] + oz * pl.c[1]) - pl.c0)
      piece = clipHalfPlane(piece, -pl.c[0], -pl.c[1], (ox * pl.c[0] + oz * pl.c[1]) + pl.c1)
      piece = clipHalfPlane(piece, pl.t[0], pl.t[1], -(ox * pl.t[0] + oz * pl.t[1]))
      piece = clipHalfPlane(piece, -pl.t[0], -pl.t[1], (ox * pl.t[0] + oz * pl.t[1]) + pl.span)
      if (piece.length < 3 || Math.abs(signedArea(piece)) < 0.01) continue
      covered = true
      const yU = (x: number, z: number) => {
        const t = (x - ox) * pl.t[0] + (z - oz) * pl.t[1]
        return pl.hi + (pl.lo - pl.hi) * (t / pl.span)
      }
      pieces.push({ poly: piece, y: vault ? (x, z) => yU(x, z) - 0.01 : (x, z) => Math.min(flatH, yU(x, z) - 0.01) })
    }
  }
  if (!covered) pieces.push({ poly, y: () => flatH })
  for (const pc of pieces) {
    const P = signedArea(pc.poly) > 0 ? pc.poly : [...pc.poly].reverse()
    if (vault) {
      const pts = P.map(([x, z]) => v3(x, pc.y(x, z), z))
      // plane frame: u = horizontal along first edge, v = in-plane perpendicular (we only need consistent winding: facing down)
      const n = new THREE.Vector3()
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y) }
      n.normalize()
      if (n.y > 0) n.negate() // ceiling faces down
      const u = v3(1, 0, 0)
      if (Math.abs(n.x) > 0.9) u.set(0, 0, 1)
      const vv = new THREE.Vector3().crossVectors(n, u).normalize()
      const uu = new THREE.Vector3().crossVectors(vv, n).normalize()
      gb.polygon(key, pts, { origin: pts[0].clone(), u: uu, v: vv })
    } else {
      // flat ceiling, possibly sloping where clamped by a low roof: tessellate to follow the clamp
      const pts = P.map(([x, z]) => v3(x, pc.y(x, z), z))
      const allFlat = pts.every((p) => Math.abs(p.y - flatH) < 1e-4)
      if (allFlat) gb.polygon(key, pts, { origin: v3(0, flatH, 0), u: v3(1, 0, 0), v: v3(0, 0, 1) })
      else tessellatedCeiling(gb, P, pc.y, key)
    }
  }
}

function tessellatedCeiling(gb: GeoBuilder, P: V2[], y: (x: number, z: number) => number, key: string): void {
  // triangulate in plan and subdivide to ~0.4 m so the clamp line is followed
  const contour = P.map(([x, z]) => new THREE.Vector2(x, z))
  const tris = THREE.ShapeUtils.triangulateShape(contour, [])
  const out: [THREE.Vector2, THREE.Vector2, THREE.Vector2][] = []
  const split = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, depth: number) => {
    const lab = a.distanceTo(b), lbc = b.distanceTo(c), lca = c.distanceTo(a)
    const m = Math.max(lab, lbc, lca)
    if (m < 0.45 || depth > 7) { out.push([a, b, c]); return }
    if (m === lab) { const p = a.clone().lerp(b, 0.5); split(a, p, c, depth + 1); split(p, b, c, depth + 1) }
    else if (m === lbc) { const p = b.clone().lerp(c, 0.5); split(a, b, p, depth + 1); split(a, p, c, depth + 1) }
    else { const p = c.clone().lerp(a, 0.5); split(a, b, p, depth + 1); split(p, b, c, depth + 1) }
  }
  for (const t of tris) split(contour[t[0]], contour[t[1]], contour[t[2]], 0)
  for (const [a, b, c] of out) {
    // facing down: reverse winding relative to CCW-in-(x,z)
    const A = v3(a.x, y(a.x, a.y), a.y), B = v3(b.x, y(b.x, b.y), b.y), C = v3(c.x, y(c.x, c.y), c.y)
    const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A))
    const bk = gb.bucket(key)
    const base = bk.vcount
    const tri = n.y < 0 ? [A, B, C] : [A, C, B]
    const nn = new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0])).normalize()
    for (const p of tri) { bk.pos.push(p.x, p.y, p.z); bk.nrm.push(nn.x, nn.y, nn.z); bk.uv.push(p.x, p.z) }
    bk.idx.push(base, base + 1, base + 2)
  }
}

export function roomCeilingAt(level: LevelSpec, room: RoomSpec, roofs: RoofSpec[], x: number, z: number): number {
  const flatH = level.elevation + (room.ceilingHeight ?? level.ceiling)
  let u: number | null = null
  for (const r of roofs) { if (r.posts?.length) continue; const y = undersideAt(r, x, z); if (y !== null) u = u === null ? y : Math.max(u, y) }
  if (u === null) return flatH
  return room.ceiling === 'vault' ? u : Math.min(flatH, u)
}

/** ceiling under an upper floor: flat at the room's ceiling height (never above the slab) */
export function buildFlatCeilingUnder(gb: GeoBuilder, level: LevelSpec, room: RoomSpec, above: LevelSpec): void {
  const poly = roomPoly(level, room)
  if (poly.length < 3) return
  const y = Math.min(level.elevation + (room.ceilingHeight ?? level.ceiling), above.elevation - (above.floorThickness ?? 0.25))
  const P = signedArea(poly) > 0 ? poly : [...poly].reverse()
  const key = room.ceilingFinish === 'wood' ? 'stair' : 'ceiling'
  gb.polygon(key, P.map(([x, z]) => v3(x, y, z)), { origin: v3(0, y, 0), u: v3(1, 0, 0), v: v3(0, 0, 1) })
}
