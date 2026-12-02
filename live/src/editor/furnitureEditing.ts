import * as THREE from 'three'
import { pointInPoly } from '../builder/geo'
import { normalizeLevel } from '../builder/normalize'
import type { Engine } from '../engine/Engine'
import { CATALOG, baseHeight, catalogItem } from '../furniture/catalog'
import type { CatalogEntry } from '../furniture/catalog'
import { WALL_HUNG, snapAll, snapToWall, worldPoint } from '../furniture/snap'
import { proposeRoomFurniture } from '../layout/furnish'
import { blocksWindow, doorSwing, FRONT_ACCESS, inWallHits, mayOverlap, NON_BLOCKING, openingZones, overlap, rect, SURFACE_ITEMS, walls } from '../model/lint'
import type { ItemBounds } from '../model/lint'
import type { FurnitureItem, HomeSpec, LevelSpec, RoomSpec, V2 } from '../model/spec'
import type { furnitureBounds } from './furnitureBounds'
import { snap, uid } from './ops'

export type MeasureFurniture = ReturnType<typeof furnitureBounds>
export type FurniturePreview = { item: FurnitureItem; box: ItemBounds; hint: string; valid: boolean; warning: boolean }
export type FurnitureTarget = { point: V2; floor?: number }
export type PlanTarget = (x: number, y: number) => FurnitureTarget | null

export const catalogName = (type: string) => CATALOG.find((c) => c.type === type)?.label ?? type

const localBox = (b: ItemBounds) => ({ minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] })
const isFloor = (item: FurnitureItem) => item.y !== 'ceiling' && !WALL_HUNG.has(item.type) && !SURFACE_ITEMS.has(item.type) &&
  !NON_BLOCKING.has(item.type) && !(item.type === 'plantPot' && typeof item.y === 'number')

export function placementContext(spec: HomeSpec, level: LevelSpec, bounds: MeasureFurniture, engine: Engine, strict = false) {
  const L = normalizeLevel(level)
  const roomPolys = L.rooms.map((r) => ({ r, poly: r.poly.map((id) => L.corners[id]) }))
  const roomAt = (x: number, z: number) => roomPolys.find(({ poly }) => pointInPoly(x, z, poly))
  const floorAt = (x: number, z: number) => baseHeight(spec, engine.home ?? { rooms: [] }, engine.ground, x, z, L.id)
  const wallList = walls(L)
  const openings = openingZones(wallList, roomAt)
  const swings = strict ? openings.flatMap((zone) => {
    const shape = doorSwing(zone)
    return shape ? [{ zone, shape }] : []
  }) : []
  const existing = (spec.furniture ?? []).filter((it) => (it.level ?? spec.levels[0].id) === L.id)
  const items = snapAll(existing, () => L, (it) => localBox(bounds(it))).map((item) => {
    const actual = strict ? engine.furniturePose?.(item, spec) : undefined
    const placed = actual?.item ?? item
    const box = actual?.box ?? bounds(item)
    return { item: placed, box, baseY: actual?.baseY, fp: rect(placed, box, 0.02), indoor: !!roomAt(placed.x, placed.z) }
  })
  const floorItems = items.filter(({ item }) => isFloor(item))
  const base = (it: FurnitureItem) => it.y === 'ceiling' ? L.elevation + L.ceiling : it.y ?? floorAt(it.x, it.z)
  const platforms = (spec.platforms ?? []).filter((p) => (p.level ?? spec.levels[0].id) === L.id)

  const inspect = (item: FurnitureItem, snapped = false): FurniturePreview => {
    const box = bounds(item)
    const fp = rect(item, box, 0.02)
    const indoor = !!roomAt(item.x, item.z)
    const others = floorItems.filter((q) => q.item.id !== item.id)
    const result = (hint: string, warning = false, valid = true): FurniturePreview => ({ item, box, hint, warning, valid })
    if (!item.imported && WALL_HUNG.has(item.type) && !snapToWall(L, item, box.min[2], (box.max[0] - box.min[0]) / 2)) return result('Move closer to a wall', true, false)
    if (SURFACE_ITEMS.has(item.type) && typeof item.y !== 'number') return result('Place on a tabletop', true, false)
    if (!isFloor(item) && item.type !== 'rug') return result(snapped ? 'Snapped to wall' : 'Ready to place')
    if (inWallHits(item, box, wallList).length) return result('Overlaps a wall', true, !strict)
    if (!isFloor(item)) return result('Ready to place')
    const bottom = base(item) + box.min[1], top = base(item) + box.max[1]
    const hit = others.find((q) => !mayOverlap(item.type, q.item.type) && overlap(fp, q.fp) &&
      top > (q.baseY ?? base(q.item)) + q.box.min[1] + 0.01 && (q.baseY ?? base(q.item)) + q.box.max[1] > bottom + 0.01)
    if (hit) return result(`Overlaps ${catalogName(hit.item.type).toLowerCase()}`, true, !strict)
    if (swings.some(({ zone, shape }) => bottom < L.elevation + zone.o.head &&
        top > L.elevation + zone.o.sill + 0.01 && overlap(fp, shape))) return result('Keep the door swing clear', true, false)
    for (const zone of openings) {
      if (zone.kind === 'window' && blocksWindow(item, box, top - L.elevation, zone)) return result('Blocks a window', true, !strict)
      if (zone.kind === 'door' && indoor === zone.indoor && overlap(fp, zone.full) &&
        !(zone.lanes ?? [zone.full]).some((lane) => !overlap(fp, lane) && !others.some((q) => q.indoor === indoor && overlap(q.fp, lane)))) {
        return result('Keep the doorway clear', true, !strict)
      }
    }
    // The lint's access samples give immediate local feedback without running its whole-home flood fill.
    if (indoor && (item.type === 'bed' || FRONT_ACCESS.has(item.type))) {
      const free = (x: number, z: number) => {
        const point = worldPoint(item, x, z)
        return !!roomAt(...point) && !wallList.some((wall) => pointInPoly(...point, wall.band)) &&
          !others.some((q) => pointInPoly(...point, q.fp))
      }
      const count = (a: number, b: number, f: (v: number) => boolean) => [0.2, 0.5, 0.8].filter((t) => f(a + (b - a) * t)).length
      if (item.type === 'bed') {
        const side = (x: number) => count(box.min[2], box.max[2], (z) => free(x, z))
        if (Math.max(side(box.min[0] - 0.32), side(box.max[0] + 0.32)) < 2) return result('Leave 0.6 m beside the bed', true)
      } else {
        const front = (z: number) => count(box.min[0], box.max[0], (x) => free(x, z))
        if (front(box.max[2] + 0.32) < 2 && (item.type !== 'island' || front(box.min[2] - 0.32) < 2)) {
          return result('Leave 0.6 m in front', true)
        }
      }
    }
    return result(snapped ? 'Snapped to wall' : 'Clear placement')
  }

  const place = (entry: CatalogEntry, target: FurnitureTarget): FurniturePreview => {
    let item = catalogItem(entry, [snap(target.point[0]), snap(target.point[1])], L.id, 'catalog-preview')
    const box = bounds(item)
    const attached = snapToWall(L, item, box.min[2], (box.max[0] - box.min[0]) / 2, true)
    if (attached) item = { ...item, ...attached }
    if (WALL_HUNG.has(item.type)) item.y = floorAt(item.x, item.z) + (item.type === 'art' ? 1.48 : 1.12)
    if (SURFACE_ITEMS.has(item.type)) {
      const supports = floorItems.filter((q) => pointInPoly(item.x, item.z, q.fp) && /table|desk|stand|dresser|console/i.test(q.item.type))
      const surface = Math.max(-Infinity, ...supports.map((q) => base(q.item) + q.box.max[1]))
      if (Number.isFinite(surface)) item.y = surface
    }
    return inspect(item, !!attached)
  }

  const aim = (source: FurnitureItem, target: FurnitureTarget, free: boolean, orient = true): FurniturePreview => {
    const [x, z] = free ? target.point : target.point.map((n) => snap(n, 0.25))
    const { wallSnap: _wallSnap, ...params } = source.p ?? {}
    let item = { ...source, x, z, level: L.id, p: params }
    const box = bounds(item)
    const hung = WALL_HUNG.has(item.type)
    const attached = ((orient && !free && isFloor(item)) || hung)
      ? snapToWall(L, item, box.min[2], (box.max[0] - box.min[0]) / 2, true, 0.4) : null
    if (attached) item = { ...item, ...attached }
    if (hung) item.y = floorAt(item.x, item.z) + (item.type === 'art' ? 1.48 : 1.12)
    if (SURFACE_ITEMS.has(item.type)) {
      const supports = floorItems.filter((q) => q.item.id !== item.id &&
        pointInPoly(item.x, item.z, q.fp) && /table|desk|stand|dresser|console|island|kitchen/i.test(q.item.type))
      const surface = Math.max(-Infinity, ...supports.map((q) => (q.baseY ?? base(q.item)) + q.box.max[1]))
      item.y = Number.isFinite(surface) ? surface : undefined
    }
    if (!hung) item.p = { ...item.p, wallSnap: false }
    const result = inspect(item, !!attached)
    if (result.valid && !roomAt(item.x, item.z) && !platforms.some((p) => pointInPoly(item.x, item.z, p.poly))) {
      return { ...result, hint: 'Move onto a floor or deck', valid: false }
    }
    return result
  }
  return { items, base, place, aim, inspect }
}

export const rotatedFurniture = (item: FurnitureItem, degrees: number): FurnitureItem => ({
  ...item, rot: (((item.rot ?? 0) + degrees) % 360 + 360) % 360, p: { ...item.p, wallSnap: false },
})

export function furnishRoom(spec: HomeSpec, L: LevelSpec, room: RoomSpec, bounds: MeasureFurniture, engine: Engine) {
  return proposeRoomFurniture({
    spec: { ...spec, levels: spec.levels.map(normalizeLevel) }, bounds,
    floorAt: (id, x, z) => baseHeight(spec, engine.home ?? { rooms: [] }, engine.ground, x, z, id),
  }, spec, L, room, () => uid('f'))
}

export function stageRay(engine: Engine, x: number, y: number) {
  const box = engine.canvas.getBoundingClientRect()
  engine.camera.updateMatrixWorld()
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(2 * (x - box.left) / box.width - 1, 1 - 2 * (y - box.top) / box.height), engine.camera)
  return ray.ray
}

export function floorHit(ray: THREE.Ray, spec: HomeSpec, L: LevelSpec): FurnitureTarget | null {
  const surfaces = [
    ...L.rooms.map((room) => ({ poly: room.poly.map((id) => L.corners[id]), y: L.elevation })),
    ...(spec.platforms ?? []).filter((p) => !p.level || p.level === L.id).map((p) => ({ poly: p.poly, y: p.top })),
  ]
  let hit: FurnitureTarget | null = null
  let distance = Infinity
  for (const { poly, y } of surfaces) {
    const t = (y - ray.origin.y) / ray.direction.y
    if (t < 0 || t >= distance) continue
    const p = ray.at(t, new THREE.Vector3())
    if (!pointInPoly(p.x, p.z, poly)) continue
    hit = { point: [p.x, p.z], floor: y }
    distance = t
  }
  return hit
}

export function pickFurniture(ray: THREE.Ray, ctx: ReturnType<typeof placementContext>) {
  const local = new THREE.Ray()
  const point = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const bounds = new THREE.Box3()
  let best: FurnitureItem | undefined
  let nearest = Infinity
  for (const { item, box, baseY } of ctx.items) {
    const base = baseY ?? ctx.base(item)
    const rot = -(item.rot ?? 0) * Math.PI / 180
    offset.set(item.x, base, item.z)
    local.origin.copy(ray.origin).sub(offset).applyAxisAngle(up, rot)
    local.direction.copy(ray.direction).applyAxisAngle(up, rot)
    bounds.min.fromArray(box.min)
    bounds.max.fromArray(box.max)
    if (!local.intersectBox(bounds, point)) continue
    const distance = point.distanceTo(local.origin)
    if (distance < nearest) {
      best = item
      nearest = distance
    }
  }
  return best ? { item: best, distance: nearest, point: ray.at(nearest, point) } : null
}

export function focusModel(engine: Engine, L: LevelSpec, room?: RoomSpec) {
  const points = room ? room.poly.map((id) => L.corners[id]) : Object.values(L.corners)
  if (!points.length) return
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1])
  const width = Math.max(...xs) - Math.min(...xs), depth = Math.max(...zs) - Math.min(...zs)
  const x = Math.min(...xs) + width / 2, z = Math.min(...zs) + depth / 2, y = L.elevation
  const aspect = engine.canvas.clientWidth / Math.max(1, engine.canvas.clientHeight)
  const focal = Math.max(width / Math.max(0.3, aspect), depth, 5) * 1.65
  engine.setPlanLevel(L.id)
  engine.nav.jumpTo({
    id: 'editor-cutaway', name: 'Editor cutaway', mode: 'plan', target: [x, y, z],
    pos: [x, y + focal, z + focal * 0.48], fov: 42,
  }, { immediate: true, fit: false })
}
