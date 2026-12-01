import type { HomeSpec, LevelSpec, OpeningSpec, V2, WallSpec } from '../model/spec'
import type { WallFrame } from '../builder/walls'
import { centroid, pointInPoly, signedArea } from '../builder/geo'
import { addWall, level, moveCorners, nearestCorner, nearestWall, OPENING_DEFAULTS, snap, splitWall, uid, wallLength } from './ops'
import { refreshWallRooms } from './roomDetection'

const INCH = 0.0254
export const distance = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const lerp = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export const offset = (p: V2, dir: V2, d: number): V2 => [p[0] + dir[0] * d, p[1] + dir[1] * d]
export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1]
export const delta = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]]

export function feetInches(metres: number): string {
  const inches = Math.round(Math.abs(metres) / INCH)
  return `${metres < 0 && inches > 0 ? '−' : ''}${Math.floor(inches / 12)}′-${inches % 12}″`
}

export function roomGeometry(L: LevelSpec) {
  return L.rooms.flatMap((room) => {
    const poly = room.poly.map((id) => L.corners[id])
    if (poly.length < 3 || poly.some((p) => !p)) return []
    const area = Math.abs(signedArea(poly))
    if (area < 0.01) return []
    const center = centroid(poly)
    if (!pointInPoly(...center, poly)) {
      // A centroid can fall outside a concave room. Pick the nearest interior sample.
      const xs = poly.map(([x]) => x), zs = poly.map(([, z]) => z)
      const x0 = Math.min(...xs), z0 = Math.min(...zs)
      const dx = Math.max(...xs) - x0, dz = Math.max(...zs) - z0
      let best = Infinity
      let inside = poly[0]
      for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
        const p: V2 = [x0 + dx * (i + 0.5) / 10, z0 + dz * (j + 0.5) / 10]
        const d = distance(center, p)
        if (d < best && pointInPoly(...p, poly)) { inside = p; best = d }
      }
      return [{ room, poly, area, center: inside }]
    }
    return [{ room, poly, area, center }]
  })
}

export function project(a: V2, b: V2, p: V2) {
  const ab = delta(b, a)
  const len = distance(a, b)
  const t = len ? Math.max(0, Math.min(1, dot(delta(p, a), ab) / (len * len))) : 0
  const point = lerp(a, b, t)
  return { point, t, at: len * t, dist: distance(p, point), len }
}

export type SnapMode = 'grid' | 'lines' | 'angles' | 'off'
export type AlignmentGuide = { from: V2; to: V2; axis: 0 | 1 }
export type WallAnchor = { point: V2; corner?: string; wallId?: string; guides?: AlignmentGuide[] }

export function alignPoint(L: LevelSpec, p: V2, radius: number, exclude: ReadonlySet<string> = new Set(), start?: V2): WallAnchor {
  const point: V2 = [...p]
  const guides: AlignmentGuide[] = []
  const points = [...new Set(L.walls.flatMap((wall) => [wall.a, wall.b]))]
    .flatMap((id) => !exclude.has(id) && L.corners[id] ? [L.corners[id]] : [])
  if (start) points.unshift(start)
  for (const axis of [0, 1] as const) {
    let dist = radius
    let anchor: V2 | undefined
    for (const candidate of points) {
      const offset = Math.abs(candidate[axis] - p[axis])
      if (offset >= dist) continue
      anchor = candidate
      dist = offset
    }
    if (anchor) {
      point[axis] = anchor[axis]
      guides.push({ from: anchor, to: point, axis })
    }
  }
  return { point, guides }
}

function canSplit(w: WallSpec, at: number, length: number) {
  return at >= 0.2 && at <= length - 0.2 && !(w.openings ?? []).some((o) => Math.abs(o.at - at) < o.width / 2 + 0.12)
}

/** Endpoint and wall snaps take precedence over the free 15-degree direction. */
export function wallAnchor(L: LevelSpec, p: V2, radius: number, start?: V2, guide?: V2, mode: SnapMode = 'grid'): WallAnchor {
  if (mode === 'off') return { point: p }
  const corner = nearestCorner(L, p, radius)
  if (corner) return { point: L.corners[corner], corner }
  const hit = nearestWall(L, p)
  const run = hit ? wallLength(L, hit.wall) : 0
  if (hit && hit.dist < radius && canSplit(hit.wall, hit.at, run)) {
    const a = L.corners[hit.wall.a], b = L.corners[hit.wall.b]
    const point = lerp(a, b, hit.t)
    if (mode === 'lines') {
      const aligned = alignPoint(L, point, radius, undefined, start)
      for (const line of aligned.guides ?? []) {
        const span = b[line.axis] - a[line.axis]
        if (Math.abs(span) < 1e-6) continue
        const t = (line.from[line.axis] - a[line.axis]) / span
        const target = lerp(a, b, t)
        if (distance(p, target) < radius && canSplit(hit.wall, t * run, run)) {
          return { point: target, wallId: hit.wall.id, guides: [{ ...line, to: target }] }
        }
      }
    }
    return { point, wallId: hit.wall.id }
  }
  if (guide) return { point: guide }
  if (mode === 'lines') return alignPoint(L, p, radius, undefined, start)
  if (!start) return { point: mode === 'grid' ? [snap(p[0]), snap(p[1])] : p }
  const d = delta(p, start)
  const step = Math.PI / 12
  const angle = Math.round(Math.atan2(d[1], d[0]) / step) * step
  const length = distance(p, start)
  return { point: offset(start, [Math.cos(angle), Math.sin(angle)], mode === 'grid' ? snap(length) : length) }
}

export function exactWallAnchor(L: LevelSpec, start: V2, aim: V2, length: number): WallAnchor | null {
  const run = distance(start, aim)
  if (run < 1e-6 || length < 0.2 || length > 100) return null
  const point = lerp(start, aim, length / run)
  // Keep a junction only if it coincides with the requested length.
  const hosted = wallAnchor(L, point, 1e-6, undefined, undefined, 'angles')
  return hosted.corner || hosted.wallId ? hosted : { point }
}

export function planDimension(a: V2, b: V2, offset: number) {
  const length = distance(a, b)
  if (length < 1e-5) return null
  const dir: V2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  const sign = offset < 0 ? -1 : 1
  return { a, b, dir, n: [dir[1] * sign, -dir[0] * sign] as V2, halfThickness: 0 }
}

/** Resolve drawn T-junctions as shared corners in the authored wall graph. */
export function drawWall(spec: HomeSpec, levelId: string, a: WallAnchor, b: WallAnchor, precise = false) {
  if (distance(a.point, b.point) < 0.2 || (a.wallId && a.wallId === b.wallId)) return null
  let next = spec
  const resolve = (anchor: WallAnchor) => {
    if (anchor.corner) return anchor.corner
    const L = level(next, levelId)
    const wall = L.walls.find((w) => w.id === anchor.wallId)
    if (wall) {
      const { t } = project(L.corners[wall.a], L.corners[wall.b], anchor.point)
      const split = splitWall(next, levelId, wall.id, t)
      next = split.spec
      if (split.corner) return split.corner
    }
    if (!precise) return anchor.point
    const exact = nearestCorner(L, anchor.point, 1e-6)
    if (exact) return exact
    const id = uid('c')
    next = { ...next, levels: next.levels.map((l) => l === L ? { ...l, corners: { ...l.corners, [id]: anchor.point } } : l) }
    return id
  }
  const start = resolve(a), end = resolve(b)
  const L = level(next, levelId)
  if (typeof start === 'string' && typeof end === 'string' &&
    L.walls.some((w) => (w.a === start && w.b === end) || (w.a === end && w.b === start))) return null
  next = addWall(next, levelId, start, end, L.autoRooms ? { autoOutside: true } : {})
  const result = level(next, levelId)
  if (result.walls.length === L.walls.length) return null
  const created = result.walls.at(-1)!
  return { spec: refreshWallRooms(next, levelId), end: { point: result.corners[created.b], corner: created.b } }
}

/** Carry the implicit T-junctions of older specs along with the walls they sit on. */
export function reshapeWalls(spec: HomeSpec, L: LevelSpec, junctions: Map<string, Map<string, number>>, moved: Record<string, V2>) {
  const pending = new Set(L.walls.filter((wall) => moved[wall.a] || moved[wall.b]))
  for (const wall of pending) {
    const a = moved[wall.a] ?? L.corners[wall.a], b = moved[wall.b] ?? L.corners[wall.b]
    for (const [id, t] of junctions.get(wall.id) ?? []) {
      if (moved[id]) continue
      moved[id] = lerp(a, b, t)
      for (const other of L.walls) if (other.a === id || other.b === id) pending.add(other)
    }
  }
  for (const wall of pending) {
    const length = distance(moved[wall.a] ?? L.corners[wall.a], moved[wall.b] ?? L.corners[wall.b])
    const before = wallLength(L, wall)
    if (length >= before - 1e-6) continue
    const lastJamb = Math.max(0, ...(wall.openings ?? []).map((o) => o.at + o.width / 2))
    if (length < Math.min(before, Math.max(0.15, lastJamb + 0.02))) return spec
  }
  return Object.entries(moved).some(([id, p]) => distance(p, L.corners[id]) > 1e-6) ? moveCorners(spec, L.id, moved) : spec
}

export function authoredWallId(wallId: string, ids: Set<string>): string {
  let id = wallId
  while (!ids.has(id) && /~[ab]$/.test(id)) id = id.slice(0, -2)
  return id
}

export function wallJunctions(L: LevelSpec, frames: WallFrame[], ids: Set<string>) {
  const joins = new Map<string, Map<string, number>>()
  for (const f of frames) {
    const id = authoredWallId(f.wall.id, ids)
    if (id === f.wall.id) continue
    const w = L.walls.find((wall) => wall.id === id)
    if (!w) continue
    const points = joins.get(id) ?? new Map<string, number>()
    for (const corner of [f.wall.a, f.wall.b]) {
      if (corner !== w.a && corner !== w.b) points.set(corner, project(L.corners[w.a], L.corners[w.b], L.corners[corner]).t)
    }
    joins.set(id, points)
  }
  return joins
}

export function visibleOpenings(frame: WallFrame) {
  return (frame.wall.openings ?? []).flatMap((opening) => {
    const start = Math.max(0, opening.at - opening.width / 2)
    const end = Math.min(frame.len, opening.at + opening.width / 2)
    return end - start > 0.005 ? [{ opening, start, end }] : []
  }).sort((a, b) => a.start - b.start)
}

/** Free intervals account for corners, existing jambs and authored or normalized T-junctions. */
export function openingPlacement(L: LevelSpec, wall: WallSpec, at: number, opening: OpeningSpec['kind'] | OpeningSpec, joints: Map<string, number> | undefined) {
  const length = wallLength(L, wall)
  const id = typeof opening === 'string' ? undefined : opening.id
  const width = typeof opening === 'string' ? Math.min(OPENING_DEFAULTS[opening].width, Math.max(0.4, length - 0.3)) : opening.width
  const blocked = (wall.openings ?? []).flatMap((o) => {
    const start = Math.max(0, o.at - o.width / 2), end = Math.min(length, o.at + o.width / 2)
    return o.id !== id && start < end ? [[start, end]] : []
  })
  for (const t of joints?.values() ?? []) blocked.push([t * length, t * length])
  blocked.sort(([a], [b]) => a - b)
  blocked.push([length, length])
  let left = 0
  let best: number | undefined
  for (const [start, end] of blocked) {
    const min = left + 0.12 + width / 2, max = start - 0.12 - width / 2
    if (min <= max + 1e-8) {
      const center = Math.max(min, Math.min(max, at))
      if (best === undefined || Math.abs(center - at) < Math.abs(best - at)) best = center
    }
    left = Math.max(left, end)
  }
  return best === undefined ? null : { at: best, width }
}

/** Merge touching, collinear wall segments into a single façade dimension. */
export function facadeDimensions(frames: WallFrame[], rooms: ReturnType<typeof roomGeometry> = []) {
  const runs: { a: V2; b: V2; dir: V2; n: V2; halfThickness: number }[] = []
  for (const f of frames) {
    if (!f.nOut) continue
    // A wall can carry exterior cladding above a lower adjacent room.
    const outside = offset(lerp(f.a, f.b, 0.5), f.nOut, f.t / 2 + 0.10)
    if (rooms.some(({ poly }) => pointInPoly(...outside, poly))) continue
    const run = { a: f.a, b: f.b, dir: f.dir, n: f.nOut, halfThickness: f.t / 2 }
    for (let i = runs.length - 1; i >= 0; i--) {
      const r = runs[i]
      if (dot(r.n, run.n) < 0.9999 || Math.abs(dot(delta(r.a, run.a), run.n)) > 0.01) continue
      const p = dot(delta(r.a, run.a), run.dir), q = dot(delta(r.b, run.a), run.dir)
      const len = distance(run.a, run.b)
      if (Math.min(p, q) > len + 0.01 || Math.max(p, q) < -0.01) continue
      run.b = offset(run.a, run.dir, Math.max(len, p, q))
      run.a = offset(run.a, run.dir, Math.min(0, p, q))
      run.halfThickness = Math.max(run.halfThickness, r.halfThickness)
      runs.splice(i, 1)
    }
    runs.push(run)
  }
  return runs
}
