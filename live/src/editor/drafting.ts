import type { HomeSpec, LevelSpec, PlanDimension, RoofSpec, V2 } from '../model/spec'
import { clone, level, uid } from './ops'

export function addLevel(spec: HomeSpec, duplicateId?: string) {
  const next = clone(spec)
  const id = uid('level')
  const above = next.levels.reduce((top, l) => l.elevation > top.elevation ? l : top)
  const source = duplicateId ? level(next, duplicateId) : undefined
  const floorThickness = source?.floorThickness ?? 0.23
  const elevation = above.elevation + above.ceiling + floorThickness
  const name = source ? `${source.name} copy` : `Floor ${next.levels.length + 1}`
  const added: LevelSpec = { id, name, elevation, ceiling: source?.ceiling ?? 2.65, floorThickness,
    autoRooms: source?.autoRooms ?? !source, corners: {}, walls: [], rooms: [] }
  if (source) {
    const ids = new Map(Object.keys(source.corners).map((c) => [c, uid('c')]))
    const shift = elevation - source.elevation
    const shifted = (v: number | undefined) => v === undefined ? undefined : v + shift
    added.corners = Object.fromEntries(Object.entries(source.corners).map(([c, p]) => [ids.get(c)!, [...p]]))
    added.walls = source.walls.map((w) => ({ ...w, id: uid('w'), a: ids.get(w.a)!, b: ids.get(w.b)!,
      top: shifted(w.top), topEnd: shifted(w.topEnd), claddingFrom: shifted(w.claddingFrom),
      openings: w.openings?.map((o) => ({ ...o, id: uid('o') })) }))
    added.rooms = source.rooms.map((r) => ({ ...r, id: uid('room'), poly: r.poly.map((c) => ids.get(c)!) }))
    added.dimensions = clone(source.dimensions)
    added.preserveWallThickness = source.preserveWallThickness
    const copied = (next.furniture ?? []).filter((f) => (f.level ?? next.levels[0].id) === source.id)
    if (copied.length) next.furniture = [...(next.furniture ?? []), ...copied.map((f) => ({
      ...clone(f), id: uid('f'), level: id, y: typeof f.y === 'number' ? f.y + shift : f.y,
    }))]
  }
  next.levels.push(added)
  return { spec: { ...next, facts: { ...next.facts, stories: next.levels.length } }, id }
}

export function orderedLevels(spec: HomeSpec) {
  return [...spec.levels].sort((a, b) => a.elevation - b.elevation)
}

/** Swap the floors and their geometry while preserving each storey's clear height. */
export function moveLevel(spec: HomeSpec, id: string, direction: -1 | 1): HomeSpec | null {
  const before = orderedLevels(spec)
  const index = before.findIndex((l) => l.id === id)
  const target = index + direction
  if (index < 0 || !before[target]) return null
  const order = [...before]
  ;[order[index], order[target]] = [order[target], order[index]]
  // Existing stairs are authored to connect to the next floor in height order.
  if (before.some((l, i) => l.stairs?.length && before[i + 1]?.id !== order[order.indexOf(l) + 1]?.id)) return null

  const clearance = new Map(before.map((l, i) => [l.id, i === 0 ? 0 : Math.max(0,
    l.elevation - before[i - 1].elevation - before[i - 1].ceiling - (l.floorThickness ?? 0.23))]))
  let elevation = before[0].elevation
  const shifts = new Map<string, number>()
  const levels = order.map((l, i) => {
    if (i) elevation += order[i - 1].ceiling + (l.floorThickness ?? 0.23) + (clearance.get(l.id) ?? 0)
    const delta = elevation - l.elevation
    shifts.set(l.id, delta)
    const shifted = (v: number | undefined) => v === undefined ? undefined : v + delta
    return { ...l, elevation, walls: l.walls.map((w) => ({ ...w, top: shifted(w.top), topEnd: shifted(w.topEnd), claddingFrom: shifted(w.claddingFrom) })) }
  })
  const originalGround = spec.levels[0].id
  const furniture = spec.furniture?.map((f) => {
    const level = f.level ?? originalGround
    return { ...f, level, y: typeof f.y === 'number' ? f.y + (shifts.get(level) ?? 0) : f.y }
  })
  const platforms = spec.platforms?.map((p) => {
    if (!p.level || !shifts.has(p.level)) return p
    return { ...p, top: p.top + shifts.get(p.level)! }
  })
  const hotspots = spec.hotspots?.map((spot) => {
    const shift = shifts.get(spot.level) ?? 0
    return shift ? { ...spot, position: [spot.position[0], spot.position[1] + shift, spot.position[2]] as typeof spot.position } : spot
  })
  return { ...spec, levels, furniture, platforms, hotspots }
}

export function setDimension(spec: HomeSpec, levelId: string, dimension: PlanDimension | null, index?: number): HomeSpec {
  const L = level(spec, levelId)
  const dimensions = [...(L.dimensions ?? [])]
  if (index === undefined && dimension) dimensions.push(dimension)
  else if (index !== undefined && dimensions[index]) {
    if (dimension) dimensions[index] = dimension
    else dimensions.splice(index, 1)
  } else return spec
  return { ...spec, levels: spec.levels.map((l) => l === L ? { ...L, dimensions } : l) }
}

export function roofFootprint(a: V2, b: V2) {
  const w = Math.abs(a[0] - b[0]), d = Math.abs(a[1] - b[1])
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w, d }
}

export function drawRoof(spec: HomeSpec, levelId: string, a: V2, b: V2, roofId?: string): HomeSpec | null {
  const footprint = roofFootprint(a, b)
  if (footprint.w < 0.5 || footprint.d < 0.5 || footprint.w > 100 || footprint.d > 100) return null
  if (roofId) {
    if (!spec.roofs.some((r) => r.id === roofId)) return null
    return { ...spec, roofs: spec.roofs.map((r) => r.id === roofId ? { ...r, ...footprint, rot: undefined } : r) }
  }
  const L = level(spec, levelId)
  const eave = L.elevation + L.ceiling
  const roof: RoofSpec = { id: uid('roof'), ...footprint, kind: 'flat', eave, ridge: eave, dir: 's',
    overhang: { n: 0.3, s: 0.3, e: 0.3, w: 0.3 } }
  return { ...spec, roofs: [...spec.roofs, roof] }
}

export function deleteRoof(spec: HomeSpec, id: string): HomeSpec {
  const roofDetails = { ...spec.roofDetails }
  delete roofDetails[id]
  return { ...spec, roofs: spec.roofs.filter((r) => r.id !== id), ...(spec.roofDetails ? { roofDetails } : {}) }
}
