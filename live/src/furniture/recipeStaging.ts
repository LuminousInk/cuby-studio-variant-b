import { pointInPoly } from '../builder/geo'
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import { inWallHits, NON_BLOCKING, openingZones, overlap, rect, SURFACE_ITEMS, WALL_ITEMS, walls } from '../model/lint'
import type { ItemBounds } from '../model/lint'
import { footprintOf } from '../editor/footprints'
import { packedAsset, packedBounds, packedDimensions } from './assetCatalog'
import { RECIPES, type RecipePackage, type RecipeRoom } from './recipePackages'
import { localPoint, snapToWall, worldPoint } from './snap'

const number = (value: unknown, fallback: number) => typeof value === 'number' ? value : fallback
const distance = (a: FurnitureItem, b: FurnitureItem) => Math.hypot(a.x - b.x, a.z - b.z)
const rad = (item: FurnitureItem) => (item.rot ?? 0) * Math.PI / 180

function roomAt(item: FurnitureItem, level: LevelSpec) {
  return level.rooms.find((r) => pointInPoly(item.x, item.z, r.poly.map((id) => level.corners[id])))
}

function recipeRoom(item: FurnitureItem, level: LevelSpec, recipe: (typeof RECIPES)[keyof typeof RECIPES]): RecipeRoom | undefined {
  const room = roomAt(item, level)
  const kind = (room?.kind === 'bed' ? (/primary|master/i.test(room.name) ? 'primary' : 'bedroom') :
    room?.kind === 'hall' ? 'entry' : room?.kind ?? 'terrace')
  return (recipe.rooms as Record<string, RecipeRoom>)[kind]
}

function measurement(lines: readonly string[], pattern: RegExp, fallback: number) {
  const line = lines.find((line) => pattern.test(line))
  const range = line?.match(/(\d+)\s*[-–]\s*(\d+)\s*cm/)
  return range ? (Number(range[1]) + Number(range[2])) / 200 : fallback
}

const FLATWEAVE_FIELDS = {
  'california-modern': '#c7a773',
  'mountain-modern': '#bda07c',
  'desert-modern': '#c8a078',
  'modern-farmhouse': '#bb9575',
  'palisades-coastal': '#c9bfae',
} satisfies Record<RecipePackage['id'], string>

function choose(item: FurnitureItem, kit: RecipePackage, home: HomeSpec): [string, string] {
  const type = item.type === 'model:lounge_chair' ? 'armchair' : item.type
  let key = kit.pieces[item.p?.outdoor && type === 'diningSet' ? 'outdoorDining' : type]
  if (type === 'sofa' && kit.id === 'desert-modern' && home.id === 'desert-1118') key = 'se_sofa_curved_boucle'
  if (key === 'se_sectional_chaise' && (home.id !== 'modern-farmhouse' || number(item.p?.len, 2.4) < 2.5)) key = 'se_sofa_compact'
  if (type === 'sectional' || key === 'se_sectional_chaise') return ['sectional', 'se_sectional_chaise']
  if (type === 'coffeeTable' && number(item.p?.len, 1) < 0.65) key = ''
  if (type === 'bed' && item.p?.size === 'twin') key = 'bb_painted_twin'
  if (type === 'curtain' && item.p?.kind === 'shade') key = ''
  if (type === 'rug' && (item.p?.kind === 'mat' || item.p?.pattern === 'jute')) key = ''
  if (type === 'armchair' && item.type === 'armchair' && item.p?.procedural && kit.id === 'palisades-coastal') key = ''
  if (type === 'plantPot' && typeof item.y === 'number') key = ''
  return [type, key]
}

function scaledItem(item: FurnitureItem, type: string, key: string, room: RecipeRoom | undefined): FurnitureItem {
  const p = { ...item.p }
  if (!key) return item
  const model = packedAsset(type, key)
  if (!model) {
    delete p.procedural
    return { ...item, type, p: { ...p, model: key } }
  }
  const [w, d, h] = packedDimensions(model)
  const recipe = room?.pieces.find((piece) => piece.type === type)?.size_cm
  const [rw, rd, rh] = recipe?.map((cm) => cm / 100) ?? [w, d, h]
  let maxW = number(p.len, number(p.w, rw)), maxD = number(p.wid, number(p.d, number(p.depth, rd)))
  let height = h
  if (type === 'sofa' || type === 'sectional') {
    maxW = number(p.len, 2.4)
    maxD = type === 'sectional' ? Math.min(d, number(p.depth, 1.18)) : number(p.depth, 0.98)
  }
  if (type === 'bed') {
    maxW = ({ twin: 1.16, full: 1.54, queen: 1.76, king: 2.09 })[String(p.size) as 'twin'] ?? 1.76
    maxD = p.size === 'full' ? 2.03 : 2.19
    height = number(p.headH, Math.min(h, rh))
  }
  if (type === 'armchair') {
    maxW = number(p.len, 0.80)
    maxD = number(p.depth, 0.84)
  }
  if (type === 'floorLamp' || type === 'plantPot') {
    maxW = Math.min(maxW, number(p.d, 0.48))
    maxD = Math.min(maxD, number(p.d, 0.48))
    if (type === 'plantPot') {
      const size = number(p.h, h)
      height = Math.min(h, size, size * maxW / w)
    }
  }
  if (type === 'dresser') {
    maxW = number(p.len, number(p.w, 1.50))
    maxD = number(p.d, 0.46)
    height = Math.min(h, number(p.h, 0.80))
  }
  if (type === 'barStool') {
    maxW = Math.min(0.44, w)
    maxD = Math.min(0.42, d)
    height = Math.min(h, 0.99)
  }
  if (type === 'nightstand') {
    maxW = number(p.w, 0.50)
    maxD = number(p.d, 0.40)
    height = number(p.h, 0.52)
  }
  if (type === 'curtain') {
    maxW = number(p.w, 2.4) + 0.1
    maxD = 0.13
    height = number(p.h, 2.6)
  }
  if (type === 'art') {
    maxW = number(p.w, 1.20)
    maxD = d
    height = Math.min(h, number(p.h, 0.76))
  }
  if (type === 'rug') {
    maxW = number(p.len, 2.8)
    maxD = number(p.wid, 2)
    height = Math.min(h, 0.0091)
  }
  // The authored clearance envelope caps the model. Keep round tables round and preserve
  // the model's aspect ratio wherever the plan permits it.
  const scale = Math.min(1, maxW / w, maxD / d)
  const fillsEnvelope = type === 'rug' || type === 'outdoorRug' || type === 'curtain' || type === 'bed' || type === 'sectional' || type === 'nightstand'
  const width = fillsEnvelope || type === 'sofa' && maxW < 2.35 ? maxW : w * scale
  const depth = fillsEnvelope ? maxD : type === 'sofa' ? Math.min(maxD, Math.max(0.86, d * scale)) : d * scale
  delete p.procedural
  return {
    ...item, type,
    p: {
      ...p, model: key, modelWidth: width, modelDepth: depth, modelHeight: height,
      ...(type === 'rug' && { len: width, wid: depth }),
    },
  }
}

/** Fit recipe pieces to the authored furniture zones. The same item IDs are used by
 * the editor, floor plan, walk navigation and saved overrides. */
export function stageRecipe(home: HomeSpec, kit: RecipePackage, inventory = home.furniture ?? []): FurnitureItem[] {
  const recipe = RECIPES[kit.id]
  const levelOf = (item: FurnitureItem) => home.levels.find(({ id }) => id === item.level) ?? home.levels[0]
  const staged = inventory.map((item) => {
    if (item.imported) return item
    const level = levelOf(item)
    const room = recipeRoom(item, level, recipe)
    const [type, key] = choose(item, kit, home)
    const next = scaledItem(item, type, key, room)
    if (type === 'sectional' && next !== item) {
      const push = Math.max(0, (number(next.p?.modelDepth, 0.98) - 0.98) / 2)
      ;[next.x, next.z] = worldPoint(item, 0, push)
    }
    if (['armchair', 'sofa'].includes(type) && roomAt(item, level)?.kind === 'office') return item
    const p = { ...next.p }
    if (type === 'rug' && p.pattern === 'jute') {
      p.field = FLATWEAVE_FIELDS[kit.id]
      p.woven = true
    }
    if (type === 'coffeeTable') {
      p.staging = kit.styling
      if (roomAt(item, level)?.kind === 'office' && typeof p.modelDepth === 'number' && p.modelDepth > 0.65) {
        p.modelWidth = number(p.modelWidth, 1.05) * 0.65 / p.modelDepth
        p.modelDepth = 0.65
      }
    }
    if (type === 'diningSet' && !p.model) {
      p.tableModel = kit.pieces.diningTable
      p.chairModel = kit.pieces.diningChair
    }
    if (type === 'pendant') {
      p.style = kit.pendant
      p.finish = kit.pendant === 'bell' ? 'plaster' : kit.pendant === 'dome' ? 'black' : 'brass'
      p.colorTemperature = kit.temperature
      p.clearance = measurement(room?.rules ?? [], /pendant|bottom/i, 0.82)
    }
    if (type === 'tableLamp' || type === 'floorLamp') p.colorTemperature = kit.temperature
    const artTv = kit.id === 'palisades-coastal' || kit.id === 'california-modern' || kit.id === 'desert-modern'
    if (artTv && roomAt(item, level)?.kind === 'living' && (type === 'tv' || type === 'mediaConsole' && p.tv)) {
      p.tvFrame ??= true
      p.tvArt ??= kit.id === 'desert-modern' ? 'clay-relief' : 'california-gesture'
    }
    if (type === 'art' && home.id === 'woodland-modern' && item.id === 'living-art') {
      delete p.centerY
      return { ...next, y: undefined, p: { ...p, lean: 9 } }
    }
    if (type === 'art' && typeof p.centerY === 'number') {
      p.centerY = Math.max(p.centerY, measurement(room?.art ?? [], /centre|center/i, 1.48))
    }
    if (type === 'curtain' && !key) p.color = kit.palette.linen ?? kit.palette.fabric
    if (type === 'vanity') {
      p.fixture = kit.id === 'mountain-modern' || kit.id === 'modern-farmhouse' ? 'black' : 'brass'
      p.mirrorShape = kit.id === 'mountain-modern' || kit.id === 'desert-modern' ? 'arch' : 'round'
    }
    return Object.keys(p).length ? { ...next, p } : next
  })
  const neighbours = (item: FurnitureItem, types: string[]) => {
    const level = levelOf(item)
    const room = roomAt(item, level)
    return staged.filter((other) => other !== item && types.includes(other.type) &&
      level === levelOf(other) && room === roomAt(other, level)).sort((a, b) => distance(a, item) - distance(b, item))
  }
  for (const item of staged) {
    if (item.type === 'tableLamp' && typeof item.y === 'number') {
      const support = neighbours(item, ['nightstand'])[0]
      if (!support || distance(item, support) > 0.35 || !item.p?.model) continue
      const w = number(support.p?.modelWidth, 0.50), d = number(support.p?.modelDepth, 0.40)
      const size = number(item.p?.modelWidth, 0.38)
      const scale = Math.min(1, w * 0.80 / size, d * 0.58 / size)
      item.p = { ...item.p, modelWidth: size * scale, modelDepth: size * scale, modelHeight: number(item.p?.modelHeight, 0.45) * scale }
    }
    if (item.type !== 'coffeeTable' || !item.p?.model) continue
    const chairs = neighbours(item, ['armchair'])
    if (chairs.filter((chair) => distance(item, chair) < 1.20).length >= 2) {
      // A secondary coffee table serves a pair of chairs from the gap between
      // them. Let the chair spacing cap the piece before setting the sofa gap.
      const width = number(item.p.modelWidth, 1)
      const scale = Math.min(1, Math.hypot(chairs[0].x - chairs[1].x, chairs[0].z - chairs[1].z) * 0.36 / width)
      item.p = { ...item.p, modelWidth: width * scale, modelDepth: number(item.p.modelDepth, 0.6) * scale }
      if (!neighbours(item, ['sofa', 'sectional']).some((seat) => distance(item, seat) < 1.9)) continue
    }
    if (roomAt(item, levelOf(item))?.kind !== 'living') continue
    const sofa = neighbours(item, ['sofa', 'sectional'])[0]
    if (!sofa || distance(item, sofa) > 2.05) continue
    const [x, z] = localPoint(sofa, item.x, item.z)
    if (z < 0.35) continue
    const theta = rad(item) - rad(sofa)
    const tableDepth = Math.abs(Math.sin(theta)) * number(item.p.modelWidth, 1.1) +
      Math.abs(Math.cos(theta)) * number(item.p.modelDepth, 0.6)
    const gap = measurement(recipe.rooms.living.rules, /coffee table/i, 0.41)
    const desired = (number(sofa.p?.modelDepth, 0.98) + tableDepth) / 2 + gap
    // Keep lateral alignment and authored circulation. The larger chaise and plan-specific
    // passage offsets may require the original safety margin.
    if (sofa.type !== 'sectional' && number(sofa.p?.len, 2.4) >= 2.25 && !(home.interiorStyles && item.p.model === 'tb_coffee_travertine') && Math.abs(x) < 0.52 && Math.abs(z - desired) <= 0.34) {
      ;[item.x, item.z] = worldPoint(sofa, x, desired)
    }
    const rug = neighbours(sofa, ['rug'])[0]
    if (!rug?.p?.model || distance(rug, sofa) > 2) continue
    const [rx, rz] = localPoint(rug, sofa.x, sofa.z)
    const [tx, tz] = localPoint(rug, item.x, item.z)
    const width = number(rug.p.modelWidth, 2.8), depth = number(rug.p.modelDepth, 2)
    const feet = localPoint(rug, ...worldPoint(sofa, 0, number(sofa.p?.modelDepth, 0.98) * 0.34))
    const rugWidth = Math.min(width, Math.max(width * 0.97, Math.abs(rx) * 2 + number(sofa.p?.modelWidth, 2.4) + 0.25, Math.abs(tx) * 2 + tableDepth + 0.25))
    const rugDepth = Math.min(depth, Math.max(depth * 0.97, Math.abs(feet[1]) * 2 + 0.32, Math.abs(rz) * 1.4 + 0.32, Math.abs(tz) * 2 + 0.32))
    rug.p = { ...rug.p, modelWidth: rugWidth, modelDepth: rugDepth, len: rugWidth, wid: rugDepth }
  }
  for (const level of home.levels) addBedroomCurtains(level, staged, levelOf, kit)
  for (const level of home.levels) fitAccessories(level, staged.filter((item) => levelOf(item) === level))
  return staged
}

function footprint(item: FurnitureItem): ItemBounds {
  const packed = packedBounds(item.type, item.p ?? {})
  if (packed) return packed
  const [w, d] = footprintOf(item.type, item.p)
  return { min: [-w / 2, 0, -d / 2], max: [w / 2, 0.50, d / 2] }
}

function fitAccessories(level: LevelSpec, items: FurnitureItem[]) {
  const wallList = walls(level)
  const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id]) }))
  const openings = openingZones(wallList, (x, z) => rooms.find(({ poly }) => pointInPoly(x, z, poly)))
  const solids = items.filter((item) => !WALL_ITEMS.has(item.type) && !NON_BLOCKING.has(item.type) &&
    !SURFACE_ITEMS.has(item.type) && item.y !== 'ceiling' && !(item.type === 'plantPot' && typeof item.y === 'number'))
  for (const item of items) {
    const p = item.p
    if (!p?.model) continue
    if (item.type === 'art' && typeof p.modelWidth === 'number') {
      const snap = snapToWall(level, item, 0, p.modelWidth / 2)
      if (!snap) continue
      const backing = wallList.find(({ a, u, n, t, len }) => {
        const x = snap.x - a[0], z = snap.z - a[1]
        const along = x * u[0] + z * u[1]
        return along > 0 && along < len && Math.abs(Math.abs(x * n[0] + z * n[1]) - t / 2) < 0.025
      })
      if (!backing) continue
      const { a, u, len, w } = backing
      const along = (snap.x - a[0]) * u[0] + (snap.z - a[1]) * u[1]
      const gap = Math.min(along, len - along, ...(w.openings ?? []).map((opening) =>
        Math.abs(along - opening.at) - opening.width / 2 - 0.095))
      if (gap > 0.12 && p.modelWidth > gap * 2) item.p = { ...p, modelWidth: gap * 2 }
    }
    if (!['plantPot', 'floorLamp'].includes(item.type) || typeof item.y === 'number' || !roomAt(item, level)) continue
    const room = roomAt(item, level)
    const clear = (candidate: FurnitureItem) => {
      const bounds = footprint(candidate)
      const poly = rect(candidate, bounds, 0, 0.015)
      return roomAt(candidate, level) === room && !inWallHits(candidate, bounds, wallList).length &&
        !openings.some((zone) => zone.kind === 'door' && !zone.lanes && overlap(poly, zone.full)) &&
        !solids.some((other) => other !== item && distance(candidate, other) < 2.2 && overlap(poly, rect(other, footprint(other), 0, 0.01)))
    }
    if (clear(item)) continue
    for (const offset of [0.09, 0.17, 0.25, 0.34, 0.43]) {
      const candidates = [0, 90, 180, 270, 45, 135, 225, 315].map((angle) => {
        const theta = angle * Math.PI / 180
        return { ...item, x: item.x + offset * Math.sin(theta), z: item.z + offset * Math.cos(theta) }
      })
      const candidate = candidates.find(clear)
      if (candidate) { Object.assign(item, candidate); break }
    }
  }
}


function addBedroomCurtains(level: LevelSpec, items: FurnitureItem[], levelOf: (item: FurnitureItem) => LevelSpec, kit: RecipePackage) {
  if (items.some((item) => item.type === 'curtain' && levelOf(item) === level &&
      roomAt({ ...item, x: item.x + Math.sin(rad(item)) * 0.20, z: item.z + Math.cos(rad(item)) * 0.20 }, level)?.kind === 'bed')) return
  const primary = level.rooms.find((room) => room.kind === 'bed' && /primary|master/i.test(room.name))
  if (!primary) return
  const poly = primary.poly.map((id) => level.corners[id])
  const options = walls(level).flatMap(({ w, a, u, n, t, len }) => (w.openings ?? []).flatMap((opening) => {
    if (opening.kind !== 'window' || opening.width < 1.25 || opening.width > 3.15 ||
      opening.at - opening.width / 2 < 0.2 || opening.at + opening.width / 2 > len - 0.2) return []
    const x = a[0] + u[0] * opening.at, z = a[1] + u[1] * opening.at
    const side = [1, -1].find((s) => pointInPoly(x + n[0] * s * (t / 2 + 0.18), z + n[1] * s * (t / 2 + 0.18), poly))
    if (!side) return []
    const height = Math.min(primary.ceilingHeight ?? level.ceiling, opening.head + 0.16) - 0.02
    if (height < opening.head) return []
    return [{
      id: `design-curtain-${opening.id}`, type: 'curtain', level: level.id, x: x + n[0] * side * (t / 2 + 0.016),
      z: z + n[1] * side * (t / 2 + 0.016), rot: Math.atan2(n[0] * side, n[1] * side) * 180 / Math.PI,
      width: opening.width, p: { w: opening.width + 0.24, h: height, open: 0.78 },
    }]
  })).sort((a, b) => b.width - a.width)
  const selected = options[0]
  if (selected) {
    const { width, ...item } = selected
    void width
    items.push(scaledItem(item, 'curtain', kit.pieces.curtain, undefined))
  }
}
