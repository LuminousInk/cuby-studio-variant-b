import { normalizeLevel } from '../builder/normalize'
import { CATALOG, catalogItem } from '../furniture/catalog'
import { NON_BLOCKING, SURFACE_ITEMS, WALL_ITEMS, inPoly, rect } from '../model/lint'
import { planArea } from '../model/planHome'
import type { FurnitureItem, HomeSpec, LevelSpec, RoomKind, RoomSpec, V2 } from '../model/spec'
import { relayoutRoomSteps } from './relayout'
import type { LayoutContext } from './relayout'
import { roomGeom, roomOfPoint, solidRuns } from './room'
import { solveFloorLocally } from './solver'
import type { FloorSolveRequest, FloorSolveResult } from './solver'

const roomDefaults: Record<RoomKind, string[]> = {
  living: ['sofa', 'coffeeTable', 'armchair', 'rug', 'floorLamp'],
  dining: ['diningSet'],
  bed: ['bed', 'nightstand', 'nightstand', 'dresser'],
  office: ['desk', 'shelving'],
  kitchen: ['kitchenRun', 'fridge', 'island'],
  bath: ['vanity', 'toilet', 'shower'],
  hall: ['bench'],
  closet: ['wardrobe'],
  garage: ['shelving'],
  laundry: ['shelving'],
  gym: ['bench', 'rug'],
  entry: ['bench'],
}
const catalog = new Map(CATALOG.map((entry) => [entry.type, entry]))
const styleKits: Record<string, { wood: string; accent: string; sofa: string }> = {
  'light-oak': { wood: 'light-oak', accent: 'olive', sofa: 'track' },
  walnut: { wood: 'walnut', accent: 'clay', sofa: 'midcentury' },
  ash: { wood: 'ash', accent: 'slate', sofa: 'platform' },
  'clay-oak': { wood: 'clay-oak', accent: 'clay', sofa: 'track' },
}

function styleItem(item: FurnitureItem, spec: HomeSpec, area: number, solidRun: number): FurnitureItem {
  const style = Object.hasOwn(styleKits, spec.finishes.interior) ? styleKits[spec.finishes.interior] : styleKits['light-oak']
  const p = { ...item.p, wallSnap: false } as NonNullable<FurnitureItem['p']>
  switch (item.type) {
    case 'sofa': Object.assign(p, { style: style.sofa, len: area < 20 ? 2.0 : 2.35, woodFinish: style.wood }); break
    case 'armchair': Object.assign(p, { fabricFinish: style.accent, woodFinish: style.wood }); break
    case 'coffeeTable': Object.assign(p, { len: area < 20 ? 0.9 : 1.15, woodFinish: style.wood }); break
    case 'diningSet': Object.assign(p, { len: area < 16 ? 1.35 : 1.75, wid: 0.84, chairs: area < 16 ? 4 : 6, woodFinish: style.wood }); break
    case 'bed': Object.assign(p, { size: area < 8.5 ? 'twin' : 'queen', woodFinish: style.wood }); break
    case 'nightstand': Object.assign(p, { w: area < 13 ? 0.4 : 0.48, woodFinish: style.wood }); break
    case 'dresser': Object.assign(p, { len: 1.2, woodFinish: style.wood }); break
    case 'desk':
    case 'wardrobe':
    case 'shelving':
    case 'bench': Object.assign(p, { len: area < 8 ? 0.9 : 1.25, woodFinish: style.wood }); break
    case 'kitchenRun': Object.assign(p, { len: Math.max(1.2, Math.min(area < 15 ? 2.65 : 3.3, solidRun - 0.16)), uppers: 'none', hood: false, fridge: false, backsplashH: 0 }); break
    case 'island': Object.assign(p, { len: area < 18 ? 1.2 : 1.7, depth: 0.78 }); break
    case 'shower': Object.assign(p, { w: 0.9, d: 0.9 }); break
    case 'vanity': Object.assign(p, { len: 0.76, mirror: false }); break
    case 'rug': Object.assign(p, { len: area < 19 ? 2.0 : 2.55, wid: area < 19 ? 1.4 : 1.8 }); break
  }
  return { ...item, p }
}

export function proposeRoomFurniture(ctx: LayoutContext, spec: HomeSpec, level: LevelSpec, room: RoomSpec, nextId: () => string, styled = false) {
  return solveFloorLocally(proposeRoomFurnitureSteps(ctx, spec, level, room, nextId, styled))
}

type Proposal = { message: string; spec?: undefined; added?: undefined; requested?: undefined }
  | { spec: HomeSpec; added: FurnitureItem[]; requested: number; message?: undefined }

function* proposeRoomFurnitureSteps(ctx: LayoutContext, spec: HomeSpec, level: LevelSpec, room: RoomSpec, nextId: () => string, styled: boolean):
Generator<FloorSolveRequest, Proposal, FloorSolveResult> {
  const poly = room.poly.map((id) => level.corners[id])
  const area = poly.length >= 3 && poly.every(Boolean) ? planArea(poly) : 0
  if (area < 0.1 || room.floorVisible === false) return { message: 'This room has no usable floor' }
  const xs = poly.map(([x]) => x), zs = poly.map(([, z]) => z)
  if ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)) > 900)
    return { message: 'Divide this large outline into rooms before furnishing it' }
  const center = poly.reduce<V2>((sum, p) => [sum[0] + p[0] / poly.length, sum[1] + p[1] / poly.length], [0, 0])
  const existing = spec.furniture ?? []
  const counts = new Map<string, number>()
  for (const item of existing) if ((item.level ?? spec.levels[0].id) === level.id && roomOfPoint(level, item.x, item.z, item.type)?.id === room.id) {
    const type = item.type === 'diningTable' ? 'diningSet' : item.type
    counts.set(type, (counts.get(type) ?? 0) + 1)
  }
  const normalizedLevel = ctx.spec.levels.find((L) => L.id === level.id) ?? level
  const solidRun = styled && room.kind === 'kitchen' ? solidRuns(roomGeom(normalizedLevel, room))[0]?.len ?? 0 : 0
  const additions = roomDefaults[room.kind].flatMap((type) => {
    const count = counts.get(type) ?? 0
    if (count) { counts.set(type, count - 1); return [] }
    const entry = catalog.get(type)
    if (!entry || (styled && ((type === 'island' && area < 15) || (type === 'nightstand' && room.kind === 'bed' && area < 8)))) return []
    const item = catalogItem(entry, center, level.id, nextId())
    return [styled ? styleItem(item, spec, area, solidRun) : item]
  })
  if (!additions.length) return { message: 'This room already has its suggested furniture' }
  const ids = new Set(additions.map((it) => it.id))
  const stairs = (level.stairs ?? []).map((s) => {
    const x = s.to[0] - s.from[0], z = s.to[1] - s.from[1]
    return {
      id: s.id, type: 'stair', x: (s.from[0] + s.to[0]) / 2, z: (s.from[1] + s.to[1]) / 2,
      rot: Math.atan2(x, z) * 180 / Math.PI, w: s.width, d: Math.hypot(x, z) + 0.55,
    }
  })
  const [candidate] = yield* relayoutRoomSteps(ctx, [...existing, ...additions], level.id, room.id, {
    additions: ids, seeds: styled ? [1] : [1, 2], maxMs: styled ? 115 : 230, allowFreestanding: styled, reserved: stairs,
  })
  const placed = candidate?.furniture.filter((it) => {
    if (!ids.has(it.id)) return false
    if (!styled || it.type !== 'rug') return true
    const bounds = ctx.bounds(it)
    return bounds && rect(it, bounds).every(([x, z]) => inPoly(x, z, poly))
  }) ?? []
  if (!placed.length) return { message: 'There isn’t enough clear floor space for a suggested layout' }
  return { spec: { ...spec, furniture: [...existing, ...placed] }, added: placed, requested: additions.length }
}

const rationale: Record<RoomKind, string> = {
  living: 'Grouped seating around the room’s focal point and kept the doorway approaches clear.',
  dining: 'Positioned the dining group for access around the chairs.',
  bed: 'Looked for a solid headboard wall with access beside the bed.',
  office: 'Left room to approach the desk and used an available wall for storage.',
  kitchen: 'Placed work surfaces along a wall, kept door approaches clear and left tall cabinets away from windows.',
  bath: 'Fit fixtures against available walls with approach space.',
  hall: 'Kept the passage open around the furniture.',
  closet: 'Used the wall for storage and left floor space in front.',
  garage: 'Used the perimeter for storage to free up the middle.',
  laundry: 'Kept storage to a wall for a clear work area.',
  gym: 'Kept the centre open for movement.',
  entry: 'Left the entrance approach open.',
}

export async function furnishRooms(spec: HomeSpec, bounds: LayoutContext['bounds'], yieldRoom = async () => {},
  solve?: (request: FloorSolveRequest) => Promise<FloorSolveResult>) {
  const normalized = { ...spec, levels: spec.levels.map(normalizeLevel) }
  const levelHeights = new Map(spec.levels.map((level) => [level.id, level.elevation]))
  const ctx: LayoutContext = { spec: normalized, bounds, floorAt: (id) => levelHeights.get(id) ?? 0 }
  const used = new Set((spec.furniture ?? []).map((it) => it.id))
  let serial = 0
  const nextId = () => {
    let id: string
    do { id = `auto-${++serial}` } while (used.has(id))
    used.add(id)
    return id
  }
  const report = []
  let next = spec
  let count = 0
  for (const level of spec.levels) for (const room of level.rooms) {
    if (room.floorVisible === false || (next.furniture ?? []).some((it) =>
      (it.level ?? spec.levels[0].id) === level.id && it.y !== 'ceiling' &&
      !NON_BLOCKING.has(it.type) && !SURFACE_ITEMS.has(it.type) && !WALL_ITEMS.has(it.type) &&
      roomOfPoint(level, it.x, it.z, it.type)?.id === room.id)) continue
    await yieldRoom()
    const steps = proposeRoomFurnitureSteps(ctx, next, level, room, nextId, true)
    const result = solve ? await finishRoom(steps, solve) : solveFloorLocally(steps)
    if (result.spec) {
      next = result.spec
      count += result.added.length
    }
    report.push({ level: level.id, room: room.id, name: room.name, areaM2: Math.round(planArea(room.poly.map((id) => level.corners[id])) * 100) / 100,
      placed: result.added?.map(({ id, type }) => ({ id, type })) ?? [],
      why: result.spec ? rationale[room.kind] : result.message,
      ...(result.spec && result.added.length < result.requested ? { note: 'Some pieces needed more clear space.' } : {}),
    })
  }
  return { home: next, added: count, rooms: report }
}

async function finishRoom(steps: Generator<FloorSolveRequest, Proposal, FloorSolveResult>,
  solve: (request: FloorSolveRequest) => Promise<FloorSolveResult>): Promise<Proposal> {
  const request = steps.next()
  if (request.done) return request.value
  const result = steps.next(await solve(request.value))
  if (result.done) return result.value
  throw new Error('Unexpected additional floor solve')
}
