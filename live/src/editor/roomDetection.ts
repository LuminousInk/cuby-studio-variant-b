import type { HomeSpec, LevelSpec, V2 } from '../model/spec'
import { signedArea } from '../builder/geo'
import { insidePlan } from '../model/planHome'
import { clone, level, uid } from './ops'

const EPS = 1e-5
const cross = (a: V2, b: V2) => a[0] * b[1] - a[1] * b[0]
const diff = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]]
const key = ([x, z]: V2) => `${Math.round(x / EPS)},${Math.round(z / EPS)}`
const toward = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** Build a planar graph of full-height wall centrelines. Cuts are local to detection. */
export function wallFaces(level: LevelSpec) {
  const corners: Record<string, V2> = {}
  const byPoint = new Map<string, string>()
  const vertex = (p: V2, id: string) => {
    const loc = key(p)
    const existing = byPoint.get(loc)
    if (existing) return existing
    byPoint.set(loc, id)
    corners[id] = p
    return id
  }
  const spans = level.walls.flatMap((wall) => {
    const a = level.corners[wall.a], b = level.corners[wall.b]
    if (wall.low || !a || !b || key(a) === key(b)) return []
    const cuts = [{ t: 0, id: vertex(a, wall.a) }, { t: 1, id: vertex(b, wall.b) }]
    return [{ id: wall.id, a, b, d: diff(b, a), cuts }]
  })
  function insertEndpoint(span: typeof spans[number], p: V2, id: string) {
    const v = diff(p, span.a)
    const len = Math.hypot(...span.d)
    const t = (v[0] * span.d[0] + v[1] * span.d[1]) / (len * len)
    if (t > EPS && t < 1 - EPS && Math.abs(cross(v, span.d)) < len * EPS) span.cuts.push({ t, id })
  }
  for (const [i, a] of spans.entries()) for (let j = i + 1; j < spans.length; j++) {
    const b = spans[j]
    for (const end of b.cuts.slice(0, 2)) insertEndpoint(a, corners[end.id], end.id)
    for (const end of a.cuts.slice(0, 2)) insertEndpoint(b, corners[end.id], end.id)
    const det = cross(a.d, b.d), v = diff(b.a, a.a)
    if (Math.abs(det) < EPS * EPS) continue
    const t = cross(v, b.d) / det, u = cross(v, a.d) / det
    if (t <= EPS || u <= EPS || t >= 1 - EPS || u >= 1 - EPS) continue
    let id = 'room-cross-' + JSON.stringify([a.id, b.id].sort())
    while (Object.hasOwn(corners, id) || level.walls.some((w) => w.a === id || w.b === id)) id += '-'
    const junction = vertex(toward(a.a, a.b, t), id)
    a.cuts.push({ t, id: junction })
    b.cuts.push({ t: u, id: junction })
  }

  const neighbours = new Map<string, Set<string>>()
  const connect = (a: string, b: string) => {
    const list = neighbours.get(a) ?? new Set<string>()
    list.add(b)
    neighbours.set(a, list)
  }
  for (const { cuts } of spans) {
    cuts.sort((a, b) => a.t - b.t)
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1].id, b = cuts[i].id
      if (a !== b) { connect(a, b); connect(b, a) }
    }
  }
  const rings = new Map([...neighbours.entries()].map(([id, list]) => {
    const heading = (n: string) => Math.atan2(corners[n][1] - corners[id][1], corners[n][0] - corners[id][0])
    return [id, [...list].sort((a, b) => heading(a) - heading(b))]
  }))

  // Walk the face on the same side of each directed edge. Opposite edges in
  // one walk are bridges (dead ends or connectors) and cannot bound a floor.
  const visited = new Set<string>(), faces: string[][] = []
  const edgeKey = (a: string, b: string) => JSON.stringify([a, b])
  for (const [start, list] of rings) for (const next of list) {
    let a = start, b = next
    const walk: [string, string][] = [], edges = new Set<string>()
    while (!visited.has(edgeKey(a, b))) {
      const edge = edgeKey(a, b)
      visited.add(edge)
      edges.add(edge)
      walk.push([a, b])
      const around = rings.get(b)!
      ;[a, b] = [b, around[(around.indexOf(a) + around.length - 1) % around.length]]
    }
    const boundary = walk.filter(([a, b]) => !edges.has(edgeKey(b, a)))
    const face = boundary.map(([a]) => a)
    if (face.length < 3 || new Set(face).size !== face.length ||
      boundary.some(([, b], i) => b !== face[(i + 1) % face.length])) continue
    if (signedArea(face.map((id) => corners[id])) >= 0.25) faces.push(face)
  }
  return { corners, faces }
}

function interiorSamples(poly: V2[]) {
  const sign = Math.sign(signedArea(poly))
  return poly.flatMap((a, i): V2[] => {
    const b = poly[(i + 1) % poly.length], [dx, dz] = diff(b, a)
    const len = Math.hypot(dx, dz)
    if (len < EPS) return []
    const inset = Math.min(0.015, len / 8) * sign / len
    const mid = toward(a, b, 0.5)
    const p: V2 = [mid[0] - dz * inset, mid[1] + dx * inset]
    return insidePlan(p, poly) ? [p] : []
  })
}

/** Preserve authored rooms and reuse detected room settings across wall edits. */
export function syncDetectedRooms(level: LevelSpec, nextId: () => string) {
  if (!level.autoRooms) return
  const previous = level.rooms.filter((room) => room.autoFromWalls)
  const authored = level.rooms.filter((room) => !room.autoFromWalls)
  const authoredPolys = authored.map((room) => room.poly.map((id) => level.corners[id]).filter(Boolean))
  const authoredSamples = authoredPolys.map(interiorSamples)
  const { corners, faces } = wallFaces(level)
  const candidates = faces.map((face) => {
    const poly = face.map((id) => corners[id])
    return { face, poly, samples: interiorSamples(poly) }
  })
  const available = new Set(previous)
  const names = new Set(level.rooms.map((room) => room.name))
  let n = 1
  const detected = candidates.flatMap(({ face, poly, samples }) => {
    if (authoredPolys.some((p, i) => samples.some((s) => insidePlan(s, p)) || authoredSamples[i].some((s) => insidePlan(s, poly)))) return []
    // HomeSpec room polygons cannot represent holes. Keep the inner floor when
    // freestanding nested loops would otherwise generate overlapping rooms.
    if (candidates.some((candidate) => candidate.poly !== poly && candidate.poly.every((p) => insidePlan(p, poly)) &&
      !candidate.face.some((id) => face.includes(id)))) return []
    const score = (ids: string[]) => face.filter((id) => ids.includes(id)).length / Math.max(face.length, ids.length)
    const match = [...available].map((old) => ({ old, similarity: score(old.poly) }))
      .filter(({ similarity }) => similarity >= 0.4).sort((a, b) => b.similarity - a.similarity)[0]?.old
    if (match) {
      available.delete(match)
      return [{ ...match, poly: face }]
    }
    while (names.has(`Room ${n}`)) n++
    const name = `Room ${n++}`
    names.add(name)
    return [{ id: nextId(), name, kind: 'living' as const, poly: face, autoFromWalls: true }]
  })

  level.rooms = [...authored, ...detected]
  const used = new Set([...level.walls.flatMap((wall) => [wall.a, wall.b]), ...level.rooms.flatMap((room) => room.poly)])
  for (const room of previous) for (const id of room.poly) if (!used.has(id)) delete level.corners[id]
  for (const room of detected) for (const id of room.poly) level.corners[id] = corners[id]

  const polys = [...authoredPolys, ...detected.map((room) => room.poly.map((id) => corners[id]))]
  for (const wall of level.walls) {
    if (!wall.autoOutside) continue
    const a = level.corners[wall.a], b = level.corners[wall.b]
    if (!a || !b) continue
    const [dx, dz] = diff(b, a), len = Math.hypot(dx, dz)
    const mid = toward(a, b, 0.5)
    const inset = Math.min(0.015, len / 8) / (len || 1)
    const left = polys.some((poly) => insidePlan([mid[0] + dz * inset, mid[1] - dx * inset], poly))
    const right = polys.some((poly) => insidePlan([mid[0] - dz * inset, mid[1] + dx * inset], poly))
    if (left === right) delete wall.outside
    else wall.outside = left ? 'right' : 'left'
  }
}

export function refreshWallRooms(spec: HomeSpec, levelId: string) {
  const current = level(spec, levelId)
  if (!current.autoRooms) return spec
  const draft = clone(current)
  syncDetectedRooms(draft, () => uid('room'))
  return { ...spec, levels: spec.levels.map((l) => l === current ? draft : l) }
}
