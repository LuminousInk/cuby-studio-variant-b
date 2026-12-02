import * as THREE from 'three'
import type { ContactSurface, FloorFurniture } from './contactShadows'
import type { FurnitureItem, HomeSpec, V2 } from '../model/spec'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import { capTextileAlbedo, copyPhysicalFinish, INTERIOR_PALETTES, METAL_FINISHES, pbr, TEXTILE_ALBEDO_MAX } from '../engine/materials'
import type { MaterialLibrary } from '../engine/materials'
import type { BuiltHome } from '../builder/buildHome'
import type { GroundFn } from '../landscape/terrain'
import type { FurnMats, Generator, Params } from './kit'
import { box, generateFurniture, mergeByMaterial, num } from './kit'
import type { Quality } from '../engine/quality'
import { loadModel, loadModelLod } from '../engine/models'
import { batchByCluster } from '../engine/batch'
import { centroid, pointInPoly } from '../builder/geo'
import { roomCeilingAt } from '../builder/rooms'
import { stairTreads } from '../builder/platforms'
import { SURFACE_ITEMS } from '../model/lint'
import { localPoint, snapAll, snapToWall, WALL_HUNG, type LocalBox } from './snap'
import { makeDiningSet, pendantShadeDepth } from './procedural/dining'
import { normalizeLevel } from '../builder/normalize'
import { modelPlacement } from './modelPlacement'
import { placedHearth, type Hearth } from './hearths'
import { mapPackedScreen, tvScreenMaterial } from './screens'
import { stagingKit } from './interiorPackages'
import { ASSET_MODELS, packedAsset, packedBounds, type AssetModel } from './assetCatalog'
import modelTitles from 'virtual:cuby-model-titles'
import { clearPlantCorners, dressRooms, tuckStools } from './staging'
import type { StageEntry } from './staging'
import type { LoadProp } from './stagingProps'

// Every procedural module in ./procedural exports `makeXxx(p, m)` generators; they are discovered here,
// so new modules (written by the worker models or by hand) plug in without touching this file.
const modules = import.meta.glob('./procedural/*.ts', { eager: true }) as Record<string, Record<string, unknown>>
const generators = new Map<string, Generator>()
for (const mod of Object.values(modules)) {
  for (const [name, fn] of Object.entries(mod)) {
    if (name.startsWith('make') && typeof fn === 'function') {
      const key = name.slice(4, 5).toLowerCase() + name.slice(5) // makeOutdoorSofa -> outdoorSofa
      generators.set(key, fn as Generator)
    }
  }
}

export function furnitureTypes(): string[] { return [...generators.keys()].sort() }

export const CATALOG_GROUPS = ['Living', 'Dining', 'Bedroom', 'Office', 'Kitchen', 'Bath', 'Outdoor', 'Decor'] as const
export interface CatalogEntry { type: string; label: string; group: typeof CATALOG_GROUPS[number]; p?: Params }

/** what the editor offers in its "add furniture" palette */
export const CATALOG: CatalogEntry[] = [
  { type: 'sofa', label: 'Track-arm sofa', group: 'Living', p: { style: 'track' } }, { type: 'armchair', label: 'Armchair', group: 'Living' },
  { type: 'model:lounge_chair', label: 'Lounge chair', group: 'Living' }, { type: 'coffeeTable', label: 'Coffee table', group: 'Living' },
  { type: 'mediaConsole', label: 'Media console + TV', group: 'Living', p: { tv: true } }, { type: 'rug', label: 'Rug', group: 'Living' },
  { type: 'fireplace', label: 'Fireplace', group: 'Living' }, { type: 'shelving', label: 'Bookcase', group: 'Living' },
  { type: 'kitchenRun', label: 'Kitchen run', group: 'Kitchen' }, { type: 'fridge', label: 'Panel-ready fridge', group: 'Kitchen' },
  { type: 'island', label: 'Island', group: 'Kitchen' }, { type: 'barStool', label: 'Counter stool', group: 'Kitchen' },
  { type: 'diningSet', label: 'Dining set', group: 'Dining' }, { type: 'diningTable', label: 'Dining table', group: 'Dining' }, { type: 'diningChair', label: 'Dining chair', group: 'Dining' },
  { type: 'bed', label: 'Bed', group: 'Bedroom', p: { size: 'queen' } }, { type: 'nightstand', label: 'Nightstand', group: 'Bedroom' }, { type: 'dresser', label: 'Dresser', group: 'Bedroom' },
  { type: 'bench', label: 'Bench', group: 'Bedroom' }, { type: 'wardrobe', label: 'Wardrobe', group: 'Bedroom' },
  { type: 'desk', label: 'Writing desk', group: 'Office' },
  { type: 'vanity', label: 'Vanity', group: 'Bath' }, { type: 'toilet', label: 'Toilet', group: 'Bath' }, { type: 'tub', label: 'Freestanding tub', group: 'Bath' }, { type: 'shower', label: 'Shower', group: 'Bath' },
  { type: 'outdoorSofa', label: 'Outdoor sofa', group: 'Outdoor' }, { type: 'outdoorChair', label: 'Outdoor chair', group: 'Outdoor' },
  { type: 'outdoorCoffeeTable', label: 'Outdoor table', group: 'Outdoor' }, { type: 'planterUrn', label: 'Planter', group: 'Outdoor' },
  { type: 'plantPot', label: 'Indoor plant', group: 'Decor' }, { type: 'art', label: 'Artwork', group: 'Decor' }, { type: 'vase', label: 'Vase', group: 'Decor' },
  { type: 'floorLamp', label: 'Floor lamp', group: 'Decor' }, { type: 'tableLamp', label: 'Table lamp', group: 'Decor' }, { type: 'pendant', label: 'Pendant', group: 'Decor' },
]

const groupsByRoom: Record<string, CatalogEntry['group']> = {
  living: 'Living', dining: 'Dining', primary: 'Bedroom', bedroom: 'Bedroom',
  office: 'Office', kitchen: 'Kitchen', bath: 'Bath', terrace: 'Outdoor', garden: 'Outdoor',
}
for (const [type, entries] of Object.entries(ASSET_MODELS)) {
  for (const asset of entries) {
    if (!asset.lod50) continue
    const group = type.startsWith('outdoor') || asset.key.startsWith('od_') ? 'Outdoor' :
      CATALOG.find((entry) => entry.type === type)?.group ?? groupsByRoom[asset.rooms?.[0] ?? ''] ?? 'Decor'
    CATALOG.push({ type, label: modelTitles[asset.key], group, p: { model: asset.key } })
  }
}

export async function loadModelCredits() {
  return (await import('./modelCredits.json')).default
}

export function catalogItem(entry: CatalogEntry, at: V2, level: string, id: string): FurnitureItem {
  const p: NonNullable<FurnitureItem['p']> = {}
  for (const [key, value] of Object.entries(entry.p ?? {})) if (value !== undefined) p[key] = value
  if (entry.type === 'sofa') p.wallSnap = true
  return {
    id, type: entry.type, x: at[0], z: at[1], rot: 0, level,
    ...(['pendant', 'chandelier'].includes(entry.type) ? { y: 'ceiling' } : {}),
    ...(Object.keys(p).length ? { p } : {}),
  }
}

export type FinishKind = 'fabric' | 'wood' | 'metal'
export const ITEM_FINISHES: Record<FinishKind, Record<string, { label: string; color: string }>> = {
  fabric: {
    linen: { label: 'Linen', color: INTERIOR_PALETTES['light-oak'].fabric },
    olive: { label: 'Olive', color: INTERIOR_PALETTES['light-oak'].fabricAccent },
    clay: { label: 'Clay', color: INTERIOR_PALETTES.walnut.fabricAccent },
    slate: { label: 'Slate', color: '#58666c' },
  },
  wood: {
    ...Object.fromEntries(Object.entries(INTERIOR_PALETTES).map(([key, palette]) =>
      [key, { label: key === 'light-oak' ? 'Light Oak' : key === 'ash' ? 'Ash' : palette.label, color: palette.cabinetTint }])),
    walnut: { label: 'Walnut', color: '#b68468' },
  },
  metal: METAL_FINISHES,
}
const finishKeys = {
  fabric: ['fabric', 'sofaFabric', 'fabricAccent', 'linen', 'leather', 'rug', 'lampShade'],
  wood: ['wood', 'woodDark', 'cabinet'],
  metal: ['brass', 'blackMetal', 'chrome', 'stainless'],
} satisfies Record<FinishKind, (keyof FurnMats)[]>
const finishKinds = Object.keys(finishKeys) as FinishKind[]

// The scanned materials use their own UVs. Map the known furniture surfaces by model and material.
const scannedFinishes: Record<string, Record<string, FinishKind>> = {
  se_sofa_deep_linen: { Clean_Chrome_Matte: 'metal', Material_2145965798: 'fabric' },
  se_sofa_curved_boucle: { MRS_Sofa: 'fabric' },
  se_sofa_saddle_leather: { Couchpillow_mat: 'fabric', Couchfeet_mat: 'wood', CouchFabric_mat: 'fabric' },
  se_sofa_compact: { 'Scene_-_Root': 'fabric' },
  se_sectional_chaise: { COU0001_Couch: 'fabric' },
  sofa_linen: { '1003': 'fabric', '1004': 'fabric', '1005': 'fabric', '1006': 'fabric', '1002': 'fabric' },
  sofa_beige: { Material_2145965798: 'fabric', Clean_Chrome_Matte: 'metal' },
  modern_arm_chair_01: { modern_arm_chair_01_pillow: 'fabric', modern_arm_chair_01_legs: 'wood' },
  SheenChair: { 'wood Brown': 'wood', 'fabric Mystere Mango Velvet': 'fabric', metal: 'metal' },
  coffee_table_round_01: { coffee_table_round_01: 'wood' },
  dining_chair_bentwood: { wood: 'wood' },
  dining_table_trestle: {
    'Oak_-_Hazel_-_Top_3K': 'wood', 'Oak_-_Hazel_-_End_grain_2K': 'wood',
    'Metal_-_Midnight_black': 'metal', 'Metal_-_Sunset_gold': 'metal',
  },
  nightstand_oak: { Alex_mini: 'wood' },
  bench_upholstered: { velvet_2_s_f: 'fabric', Material_2145970781: 'wood' },
  sideboard_midcentury: { wood: 'wood' },
  floor_lamp_tripod: { Lamp_Shade_Outside: 'fabric', Black_Metal: 'metal' },
  table_lamp_ceramic: { 'fabric.002': 'fabric', 'metal.002': 'metal' },
  f_outdoorChair: { outdoor_table_chair_set_01_chair: 'metal' },
}

// These authored scans use the palette's shared materials on mobile. Their geometry is
// retained while the wood, upholstery and hardware can batch with the rest of the room.
const mobileScanMaterials: Partial<Record<string, Record<string, keyof FurnMats>>> = {
  se_chair_boucle_swivel: { metal_Leg: 'blackMetal', leather_white: 'fabric' },
  se_chair_olive_oak: { WoodFineDark004_3K: 'woodDark', FabricUpholsteryMossPlainWeave001_1K: 'fabricAccent' },
  dc_olive_plant: { 'surface:ceramic': 'ceramic', 'surface:stone': 'soil', 'surface:oak': 'woodDark', Finish: 'leaf' },
  tb_side_marble_bronze: { '3D_Ash_-_Painted': 'woodDark', 'Bronze_-_Patina': 'brass', 'Granite_-_Blue_Pearl': 'counter', 'Rubber_-_Hard': 'blackMetal' },
  tb_side_open_oak: { side_table_01: 'wood' },
  tb_sideboard_walnut_slats: { modern_wooden_cabinet: 'woodDark' },
  tb_console_walnut_rail: { Nogal_Horizontal: 'woodDark', Nogal_Vertical: 'woodDark' },
  tb_nightstand_oak_taper: { 'back.001__0': 'wood', framelegs: 'wood', Drawer: 'wood' },
  tb_nightstand_walnut_open: { 'Nigthstand_-_JLRIN': 'woodDark' },
  tb_dresser_light_wood: { lambert1: 'wood' },
  tb_dresser_smoked_wood: { WoodQuarteredRecchiuti001_3K: 'woodDark' },
  tb_dining_oak_taper: { material: 'wood', Metal_1: 'blackMetal', Metal: 'blackMetal' },
  tb_dining_oak_round: { material: 'wood', '.001': 'wood' },
  tb_dining_round_pedestal: { 'Matriau.001': 'wood' },
  se_stool_counter_leather: { fabric: 'leather', wood: 'wood', metal: 'blackMetal' },
  se_stool_ocher_counter: { Sedalo_LP: 'fabricAccent', Metal_LP: 'blackMetal', Nogice_LP: 'wood' },
  se_dining_wishbone: { '01_-_Default': 'wood', '02_-_Default': 'rattan' },
  se_dining_sculpted_oak: { Material: 'woodDark' },
  dc_floor_tripod: { Finish: 'brass', 'cloth:linen': 'lampShade' },
  dc_floor_tubular: { Finish: 'blackMetal' },
  dc_floor_paper: { Finish: 'blackMetal', 'cloth:linen': 'paper' },
  dc_table_ceramic: { 'surface:ceramic': 'ceramic', Finish: 'brass', 'cloth:linen': 'lampShade' },
  dc_table_brass: { Finish: 'brass' },
  dc_table_rattan: { Finish: 'blackMetal', 'cloth:rattan': 'rattan' },
  sofa_linen: { '1001': 'stainless', '1002': 'fabric', '1003': 'fabric', '1004': 'fabric', '1005': 'fabric', '1006': 'fabric' },
  modern_arm_chair_01: { modern_arm_chair_01_legs: 'wood' },
  dining_table_trestle: {
    'Oak_-_Hazel_-_Top_3K': 'wood', 'Oak_-_Hazel_-_End_grain_2K': 'wood',
    'Metal_-_Midnight_black': 'blackMetal', 'Metal_-_Sunset_gold': 'brass',
  },
  floor_lamp_tripod: {
    Lamp_Shade_Inside: 'lampShade', Lamp_Shade_Outside: 'lampShade',
    White_Metal: 'blackMetal', Plastic: 'blackMetal', Light_grey_Plastic: 'blackMetal',
    material: 'blackMetal', Black_Metal: 'blackMetal', Lightbulb: 'glow',
  },
  table_lamp_ceramic: { light: 'glow', 'fabric.002': 'lampShade', 'Pourslin.002': 'ceramic', 'metal.002': 'brass' },
}

export function itemFinishKinds(it: FurnitureItem, proceduralNames: ReadonlySet<string>): FinishKind[] {
  const scan = furnitureScan(it)
  const surfaces = scan && scannedFinishes[scan.key]
  if (surfaces) return [...new Set(Object.values(surfaces))]
  if (scan?.key === 'bar_stool_wood') return ['metal']
  if (scan && it.type !== 'bed') return []
  return finishKinds.filter((kind) => finishKeys[kind].some((name) => proceduralNames.has(name)))
}

const materialVariants = new WeakMap<THREE.Material, Map<string, THREE.MeshStandardMaterial>>()
export function itemMaterial(source: THREE.Material, kind: FinishKind, key: unknown, scanned = false): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial) || typeof key !== 'string' || !Object.hasOwn(ITEM_FINISHES[kind], key)) return source
  const option = ITEM_FINISHES[kind][key]
  let variants = materialVariants.get(source)
  if (!variants) materialVariants.set(source, variants = new Map())
  const id = `${kind}:${key}:${scanned}`
  let mat = variants.get(id)
  if (mat) return mat
  mat = source.clone()
  mat.color.set(option.color)
  if (kind === 'fabric') capTextileAlbedo(mat.color)
  if (mat instanceof THREE.MeshPhysicalMaterial && mat.sheen > 0) mat.sheenColor.copy(mat.color)
  if (kind === 'wood' && !scanned) {
    const maps = pbr(INTERIOR_PALETTES[key].cabinet ?? 'white_oak_veneer')
    mat.map = maps.map
    mat.normalMap = maps.normalMap
    mat.aoMap = maps.aoMap
    mat.roughnessMap = maps.roughnessMap
    maps.dispose()
  }
  if (scanned) {
    // Keep the scan's normal and occlusion detail with the new surface colour.
    if (kind === 'wood' && source.map) {
      const tints: Record<string, string> = { 'light-oak': '#fff3e4', walnut: '#957254', ash: '#b4b8b8' }
      mat.color.set(tints[key] ?? option.color)
    } else mat.map = null
    mat.aoMap ??= source.roughnessMap
  }
  if (kind === 'metal') {
    mat.roughnessMap = mat.metalnessMap = null
    mat.roughness = METAL_FINISHES[key].rough
    mat.metalness = METAL_FINISHES[key].metal
  }
  variants.set(id, mat)
  return mat
}

function furnitureMaterials(it: FurnitureItem, base: FurnMats): FurnMats {
  if (!it.p?.cabinetFinish && !finishKinds.some((kind) => it.p?.[`${kind}Finish`])) return base
  const mats = { ...base }
  for (const kind of finishKinds) for (const key of finishKeys[kind]) {
    const material = base[key]
    if (material) mats[key] = itemMaterial(material, kind, it.p?.[`${kind}Finish`])
  }
  if (it.p?.cabinetFinish) mats.cabinet = itemMaterial(mats.cabinet, 'wood', it.p.cabinetFinish)
  return mats
}

export function makeItem(type: string, p: Params, m: FurnMats, tier: Quality['tier'] = 'high'): THREE.Group | null {
  const g = generators.get(type)
  if (!g) return null
  try { return generateFurniture(g, p, m, tier) } catch (e) { console.warn('furniture generator failed', type, e); return null }
}

// These fixtures are part of the static shell for the daylight bake.
export const BAKED_FIXTURES = new Set(['kitchenRun', 'fridge', 'island', 'fireplace', 'vanity', 'wardrobe'])
const FIXTURE_RECEIVERS = new Set(['cabinet', 'counter', 'tile', 'wood', 'woodDark'])

function furnitureTreads(spec: HomeSpec, ground: GroundFn, level: HomeSpec['levels'][number]): ContactSurface[] {
  const above = spec.levels.reduce<number>((y, candidate) =>
    candidate.elevation > level.elevation ? Math.min(y, candidate.elevation) : y, Infinity)
  const inside = Number.isFinite(above) ? (level.stairs ?? []).flatMap(({ from, to, width }) =>
    stairTreads(from, to, width, above, level.elevation, true)) : []
  const outside = (spec.platforms ?? []).flatMap((p) => !p.level || p.level === level.id
    ? (p.stairs ?? []).flatMap(({ from, to, width }) =>
      stairTreads(from, to, width, p.top, ground(...to), false, p.material === 'deck')) : [])
  return [...inside, ...outside]
}

/** Floor height for an item on a room floor, platform, stair tread or terrain. */
export function baseHeight(spec: HomeSpec, home: Pick<BuiltHome, 'rooms'>, ground: GroundFn, x: number, z: number, levelId?: string): number {
  const level = spec.levels.find((l) => l.id === levelId) ?? spec.levels[0]
  const room = home.rooms.find((r) => r.level === level.id && pointInPoly(x, z, r.poly) &&
    level.rooms.find(({ id }) => id === r.id)?.floorVisible !== false)
  const platform = room ? [] : (spec.platforms ?? []).flatMap((p) =>
    !p.level || p.level === level.id ? [{ outline: p.poly, y: p.top }] : [])
  let best: number | null = room?.floorY ?? null
  for (const surface of [...platform, ...furnitureTreads(spec, ground, level)]) {
    if (pointInPoly(x, z, surface.outline)) best = Math.max(best ?? -Infinity, surface.y)
  }
  return best ?? ground(x, z)
}

export function interiorDownlights(spec: HomeSpec): FurnitureItem[] {
  const fixtures: FurnitureItem[] = (spec.lights ?? []).flatMap((light) => {
    if (!light.interior || light.kind !== 'downlight') return []
    const [x, height, z] = light.pos
    const level = spec.levels.filter((level) => level.elevation < height && level.rooms.some((room) =>
      room.ceiling !== 'open' && pointInPoly(x, z, room.poly.map((id) => level.corners[id]))))
      .sort((a, b) => b.elevation - a.elevation)[0]
    if (!level) return []
    return [{ id: `light:${light.id}`, type: 'downlight', x, z, y: 'ceiling', level: level.id }]
  })
  for (const level of spec.levels) for (const room of level.rooms) {
    if (room.ceiling === 'open' || room.floorVisible === false) continue
    const poly = room.poly.map((id) => level.corners[id])
    if (fixtures.some((fixture) => fixture.level === level.id && pointInPoly(fixture.x, fixture.z, poly))) continue
    const center = centroid(poly)
    const location = [center, ...poly.map(([x, z]) => [(center[0] + x) / 2, (center[1] + z) / 2] as V2)]
      .find(([x, z]) => pointInPoly(x, z, poly))
    if (location) fixtures.push({ id: `light:${level.id}:${room.id}`, type: 'downlight',
      x: location[0], z: location[1], y: 'ceiling', level: level.id })
  }
  return fixtures
}

export async function placeFurniture(
  spec: HomeSpec, lib: MaterialLibrary, home: BuiltHome, ground: GroundFn,
  opts: {
    batch?: boolean
    lightmaps?: boolean
    bakeOnly?: boolean
    configurableKitchen?: boolean
    renderer?: THREE.WebGLRenderer
    phoneLod?: boolean
    tier?: Quality['tier']
    stream?: { pause: () => Promise<boolean>; active: () => boolean; focus?: V2 }
    onFloorFurniture?: (items: FloorFurniture[]) => void
    onFurnitureBounds?: (holder: THREE.Group, bounds: THREE.Box3) => void
  } = {},
): Promise<THREE.Group> {
  const root = new THREE.Group()
  root.name = 'furniture'
  const m = lib.furn()
  const wet = lib.furn(false, true)
  const kitchen = opts.configurableKitchen ? lib.furn(true) : wet
  // generate everything first, snap the layout as a whole (supports carry their tabletop items), then place
  const items = opts.bakeOnly ? spec.furniture ?? [] : [...spec.furniture ?? [], ...interiorDownlights(spec)]
  const movable = new Map(spec.levels.map(({ id }) => [id, new THREE.Group()]))
  const fixed = new Map<string, THREE.Group>()
  const splitFixtures = opts.batch !== false && (opts.lightmaps || opts.bakeOnly)
  const kit = stagingKit(spec)
  const bakedRugs = splitFixtures && hasLaInteriors(spec) && !kit
  const create = (it: FurnitureItem) => {
    const mats = it.type === 'kitchenRun' || it.type === 'fridge' || it.type === 'island' ? kitchen : it.type === 'vanity' ? wet : m
    const tier = splitFixtures && BAKED_FIXTURES.has(it.type) ? 'medium' : opts.bakeOnly ? 'low' : opts.tier
    const item = resolvePendant(it, spec)
    return makeObject(hasLaInteriors(spec)
      ? { ...item, p: { ...item.p, easedEdges: true, looseEdgeFinish: !opts.bakeOnly && !BAKED_FIXTURES.has(it.type) } }
      : item, mats, tier)
  }
  const stream = opts.stream
  const levelOf = (it: FurnitureItem) => spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  const roomOf = (it: FurnitureItem) => home.rooms.find((room) => room.level === levelOf(it).id && pointInPoly(it.x, it.z, room.poly))
  let objs: Awaited<ReturnType<typeof create>>[]
  if (stream) {
    // Requests are issued a room at a time. Prioritize the opening or occupied
    // room and place the complete batch only while the request is still current.
    objs = new Array(items.length)
    const rooms = new Map<ReturnType<typeof roomOf>, number[]>()
    items.forEach((item, index) => {
      const room = roomOf(item)
      const group = rooms.get(room)
      if (group) group.push(index)
      else rooms.set(room, [index])
    })
    const focus = stream.focus
    const distance = (room: ReturnType<typeof roomOf>) => room && focus
      ? Math.hypot(room.center[0] - focus[0], room.center[1] - focus[1]) : room ? 0 : Infinity
    const ordered = [...rooms].sort(([a], [b]) => distance(a) - distance(b))
    for (const [, indices] of ordered) {
      if (!await stream.pause()) return root
      await Promise.all(indices.map(async (index) => { objs[index] = await create(items[index]) }))
    }
  } else objs = await Promise.all(items.map(create))
  if (stream && !await stream.pause()) return root
  const bounds = objs.map((object) => object ? new THREE.Box3().setFromObject(object) : null)
  const boxes = new Map<FurnitureItem, LocalBox | null>()
  items.forEach((it, i) => {
    const b = bounds[i]
    boxes.set(it, b && !b.isEmpty() ? { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z } : null)
  })
  const floorFurniture: FloorFurniture[] = []
  const contactSurfaces = new Map<string, ContactSurface[]>()
  if (opts.onFloorFurniture) for (const level of spec.levels) {
    const floors = home.rooms.flatMap((room) => room.level === level.id &&
      level.rooms.find(({ id }) => id === room.id)?.floorVisible !== false
      ? [{ outline: room.poly, y: room.floorY, baked: !!opts.lightmaps }] : [])
    const platforms = (spec.platforms ?? []).flatMap((p) => !p.level || p.level === level.id
      ? [{ outline: p.poly, y: p.top }] : [])
    contactSurfaces.set(level.id, [...floors, ...platforms, ...furnitureTreads(spec, ground, level)])
  }
  const final = snapAll(items, (it) => normalizeLevel(levelOf(it)), (it) => boxes.get(it) ?? null)
  const fixtureChildCounts = splitFixtures ? objs.map((object) => object?.children.length ?? 0) : []
  if (!opts.bakeOnly || bakedRugs) {
    const staged: StageEntry[] = final.flatMap((item, i) => {
      const object = objs[i], box = bounds[i]
      if (item.imported || !object || !box || box.isEmpty()) return []
      const level = levelOf(item).id
      const room = roomOf(item)
      return [{ item, object, bounds: box, level, room: room?.kind, floor: room?.floorY ?? baseHeight(spec, home, ground, item.x, item.z, level) }]
    })
    tuckStools(staged)
    if (!opts.bakeOnly) clearPlantCorners(staged, spec.levels.map(normalizeLevel))
    const compactProps = opts.tier === 'low' && !!kit
    let bedsideLamp: ReturnType<typeof makeObject> | undefined
    if (!opts.bakeOnly) await dressRooms(staged, m, kitchen, (prop) => {
      if ((stream && !stream.active()) || (compactProps && (SIMPLE_STAGING_PROPS.has(prop) || prop === 'kettle'))) return Promise.resolve(null)
      return loadStagingModel(prop, opts.tier, prop === 'vase' ? kit?.pieces.vase : undefined)
    },
      async () => {
        bedsideLamp ??= makeObject({ id: 'staging:bedside-lamp', type: 'tableLamp', x: 0, z: 0, p: kit ? { model: kit.pieces.tableLamp, colorTemperature: kit.temperature } : undefined }, m, opts.tier)
        return (await bedsideLamp)?.clone(true) ?? null
      }, (item) => num(item.p ?? {}, 'staging', hashId(`${spec.id}:${item.id}`) % 4),
      kit?.id === 'desert-modern' || spec.finishes.interior === 'warm-minimal-organic')
    if (stream && !await stream.pause()) return root
  }
  const fixtureDressing: { holder: THREE.Group; object: THREE.Object3D; props: THREE.Object3D[]; level: string }[] = []
  const fixtureLights: { id: string; type: string; level: string; position: THREE.Vector3; temperature?: number }[] = []
  const hearths: Hearth[] = []
  final.forEach((it, i) => {
    const object = objs[i]
    if (!object) return
    const holder = placeObject(it, object, spec, home, ground, kitchen.cabinet)
    const level = levelOf(it).id
    holder.updateMatrixWorld(true)
    const objectBounds = bounds[i]
    if (!opts.bakeOnly && objectBounds && !objectBounds.isEmpty()) {
      const hearth = placedHearth(it, object, objectBounds)
      if (hearth) hearths.push(hearth)
    }
    object.traverse((node) => {
      const source = node.userData.lightSource as [number, number, number] | undefined
      if (source) fixtureLights.push({ id: it.id, type: node === object ? it.type : 'tableLamp', level,
        position: node.localToWorld(new THREE.Vector3(...source)), temperature: num(it.p ?? {}, 'colorTemperature', kit?.temperature ?? 2700) })
    })
    const rug = bakedRugs && it.type === 'rug'
    if (splitFixtures && (BAKED_FIXTURES.has(it.type) || rug)) {
      if (rug) {
        // Stripe widths are measured in metres, so equal field colors can still
        // produce different textures and separate batches.
        const receiver = it.p?.woven && it.p.pattern === 'stripe' ? it.id : it.p?.field ?? 'base'
        holder.traverse((node) => { if (node instanceof THREE.Mesh) node.userData.bakedRug = receiver })
      }
      const props = object.children.slice(fixtureChildCounts[i])
      if (props.length) fixtureDressing.push({ holder, object, props, level })
      let group = fixed.get(level)
      if (!group) { group = new THREE.Group(); fixed.set(level, group) }
      group.add(holder)
    } else if (opts.batch === false) root.add(holder)
    else movable.get(level)!.add(holder)
    const box = bounds[i]
    if (!box || box.isEmpty()) return
    opts.onFurnitureBounds?.(holder, box)
    if (!opts.onFloorFurniture || it.y === 'ceiling') return
    const floor = baseHeight(spec, home, ground, it.x, it.z, level)
    const tabletop = holder.position.y > floor + 0.18 && (SURFACE_ITEMS.has(it.type) || it.type === 'plantPot')
    if ((!WALL_HUNG.has(it.type) || it.p?.lean) && !object.userData.wallHung &&
      (tabletop || Math.abs(holder.position.y - floor) < 0.18)) {
      const skirt = ((it.type === 'sofa' || it.type === 'sectional') && it.p?.style !== 'midcentury') ||
        (it.type === 'bed' && it.p?.base !== 'tapered')
      floorFurniture.push({ id: it.id, holder, bounds: box, floor: tabletop ? undefined : floor, tabletop,
        surfaces: contactSurfaces.get(level)!, rug: it.type === 'rug' || it.type === 'outdoorRug', skirt, rugOutline: object.userData.rugOutline,
        baked: !!opts.lightmaps && (BAKED_FIXTURES.has(it.type) || it.type === 'rug'), bakedPile: rug })
    }
    holder.traverse((node) => {
      const size = node.userData.tabletopContact as [number, number, number] | undefined
      if (!size || !(node instanceof THREE.Group)) return
      const [w, h, d] = size
      floorFurniture.push({
        id: it.id,
        holder: node,
        bounds: new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2)),
        surfaces: [],
        baked: false,
        tabletop: true,
      })
    })
  })
  root.userData.hearths = hearths
  root.userData.fixtureLights = fixtureLights
  opts.onFloorFurniture?.(floorFurniture)
  // Move staged props after contact shadows are built so the atlas batches retain the original fixture geometry.
  for (const { holder, object, props, level } of fixtureDressing) {
    const dressing = new THREE.Group().copy(object, false).add(...props)
    movable.get(level)!.add(new THREE.Group().copy(holder, false).add(dressing))
  }
  if (opts.batch === false) return root
  const compact = (opts.tier === 'low' || opts.phoneLod) && !!opts.renderer && !opts.bakeOnly
  if (compact) {
    // Fixture hardware shares materials with loose furniture. Only the surfaces with atlas
    // coordinates need to stay in the per-level fixture batches.
    for (const [level, group] of fixed) {
      const hardware: THREE.Mesh[] = []
      group.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.isMesh && !Array.isArray(mesh.material) && mesh.userData.bakedRug === undefined && !FIXTURE_RECEIVERS.has(mesh.material.name)) hardware.push(mesh)
      })
      for (const mesh of hardware) movable.get(level)!.attach(mesh)
    }
  }
  const highDetail = opts.tier === 'high'
  const batchOptions = { decodeAssets: !highDetail && !!opts.renderer, renderer: opts.renderer,
    instanceBVH: highDetail, phoneLod: opts.phoneLod }
  const outdoorCell = (p: THREE.Vector3) => `out:${Math.floor(p.x / 24)},${Math.floor(p.z / 24)}`
  if (compact) {
    // Share opaque indoor draws across storeys. The batch records each storey's
    // index ranges and instance membership so Plan can render a single floor.
    const combined = new THREE.Group()
    for (const [level, group] of movable) {
      group.traverse((object) => { if ((object as THREE.Mesh).isMesh) object.userData.planLevel = level })
      combined.add(group)
    }
    const batched = batchByCluster(combined, (p, mesh) => {
      const level = mesh.userData.planLevel as string
      const transparent = (mesh.material as THREE.Material).transparent
      const inside = home.rooms.some((r) => (!transparent || r.level === level) && pointInPoly(p.x, p.z, r.poly))
      const cluster = inside ? 'inside' : outdoorCell(p)
      return transparent ? `${level}/${cluster}` : cluster
    }, { ...batchOptions, keepPartBounds: true, mergeSharedFinishes: true })
    for (const mesh of [...batched.children]) root.add(mesh)
  } else {
    for (const [level, group] of movable) {
      const rooms = home.rooms.filter((r) => r.level === level)
      const batched = batchByCluster(group, (p) =>
        rooms.some((r) => pointInPoly(p.x, p.z, r.poly)) ? `in:${level}` : outdoorCell(p), {
          ...batchOptions, keepPartBounds: opts.tier === 'medium' && hasLaInteriors(spec),
        })
      for (const mesh of [...batched.children]) {
        mesh.userData.planLevel = level
        root.add(mesh)
      }
    }
  }
  for (const [level, group] of fixed) {
    // Configurable kitchen clones share names with the other fixtures but need their own receiver IDs.
    const fixtures = batchByCluster(group, (_, mesh) => {
      if (mesh.userData.bakedRug !== undefined) return `${level}/rugs/${mesh.userData.bakedRug}`
      const material = mesh.material
      const inKitchen = opts.configurableKitchen &&
        (material === kitchen.cabinet || material === kitchen.counter || material === kitchen.tile)
      return inKitchen ? `${level}/fixtures/kitchen` : `${level}/fixtures`
    }, { keepPartBounds: bakedRugs && !highDetail && !!opts.renderer })
    for (const object of [...fixtures.children]) {
      const mesh = object as THREE.Mesh
      const mat = mesh.material as THREE.Material
      if (FIXTURE_RECEIVERS.has(mat.name) || mesh.name.startsWith(`${level}/rugs/`)) mesh.userData.lightmapLevel = level
      mesh.userData.planLevel = level
      root.add(mesh)
    }
  }
  return root
}

// ---------------------------------------------------------------------------------------------
// Objaverse, Poly Haven and Khronos models stand in for the procedural pieces they match.
// Legacy scans fit the procedural footprint. Pack assets use manifest dimensions,
// with the same attachment convention for placement, snapping, lint and plan editing.
// ?procedural switches the scans off.
// ---------------------------------------------------------------------------------------------
const assetsOn = typeof location === 'undefined' || !new URLSearchParams(location.search).has('procedural')
export function furnitureScan(it: FurnitureItem): AssetModel | undefined {
  const options = ASSET_MODELS[it.type]
  if (!assetsOn || !options?.length) return
  const p = it.p ?? {}
  if (p.procedural || it.type === 'tv' && (p.tvFrame || p.tvArt)) return
  if (typeof p.model === 'string') return options.find((option) => option.key === p.model)
  switch (it.type) {
    case 'sofa':
      if (p.material === 'leather' || p.woodFinish || ['track', 'platform', 'midcentury', 'cloud'].includes(String(p.style))) return
      return options.filter(({ explicit }) => !explicit)[num(p, 'len', 2.4) >= 2.55 ? 1 : 0]
    case 'armchair':
      if (p.style === 'track' || p.material === 'leather') return
      break
    case 'bed':
      if (p.size === 'twin' || p.throw === false || (p.style !== 'wood' && (p.fabricFinish || p.woodFinish))) return
      return options.filter(({ explicit }) => !explicit)[p.style === 'wood' ? 1 : 0]
    case 'coffeeTable':
      if (p.style === 'plinth' || p.shape === 'rect' || p.material === 'stone' || p.material === 'walnut') return
      break
    case 'diningTable':
      if (typeof p.legs === 'string') return
      break
    case 'diningChair':
      if (p.fabricFinish || p.fabric || p.fabric === '') return
      break
    case 'barStool':
      if (p.metalFinish || p.fabricFinish || p.seat === 'leather') return
      break
    case 'bench':
      if (p.utility) return
      break
    case 'floorLamp':
      if (p.arc || p.boundShade) return
      break
  }
  const defaults = options.filter(({ explicit }) => !explicit)
  return defaults[hashId(it.id) % defaults.length]
}
/** Freestanding decor keeps its proportions when resized. */
const FIT_BY_HEIGHT = new Set(['plantPot', 'vase', 'tableLamp', 'floorLamp', 'books'])
const SMALL_LOD = new Set([...FIT_BY_HEIGHT, 'diningChair', 'barStool', 'coffeeTable', 'nightstand', 'model:aircon'])
const FRONT_TURN: Record<string, number> = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const sofaFinishes = new WeakMap<THREE.MeshStandardMaterial, WeakMap<THREE.Material, THREE.MeshStandardMaterial>>()

/** Keep the source fabric maps while the upholstery follows the live palette. */
function sofaFinish(source: THREE.MeshStandardMaterial, fabric: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let variants = sofaFinishes.get(source)
  if (!variants) sofaFinishes.set(source, variants = new WeakMap())
  const existing = variants.get(fabric)
  if (existing) return existing
  const finish = source.clone()
  finish.color = fabric.color
  variants.set(fabric, finish)
  return finish
}

const scannedTextiles = new WeakMap<THREE.MeshStandardMaterial, THREE.MeshPhysicalMaterial>()
const matteTextiles = new WeakMap<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>()

function matteTextile(source: THREE.Material): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial)) return source
  const bright = Math.max(source.color.r, source.color.g, source.color.b) > TEXTILE_ALBEDO_MAX
  const glossySheen = source instanceof THREE.MeshPhysicalMaterial && source.sheen > 0 &&
    (source.sheen > 0.24 || source.sheenRoughness < 0.8)
  if (!bright && !glossySheen) return source
  let finish = matteTextiles.get(source)
  if (!finish) {
    finish = source.clone()
    capTextileAlbedo(finish.color)
    if (finish instanceof THREE.MeshPhysicalMaterial && glossySheen) {
      finish.sheen = Math.min(finish.sheen, 0.24)
      finish.sheenRoughness = Math.max(finish.sheenRoughness, 0.8)
    }
    matteTextiles.set(source, finish)
  }
  return finish
}

/** Preserve the scan maps while tuning the response of saddle leather and woven linen. */
function scannedTextile(source: THREE.MeshStandardMaterial, leather: boolean): THREE.MeshPhysicalMaterial {
  let finish = scannedTextiles.get(source)
  if (finish) return finish
  finish = new THREE.MeshPhysicalMaterial()
  copyPhysicalFinish(source, finish)
  if (leather) {
    finish.roughness = Math.min(source.roughness, 0.63)
    finish.clearcoat = 0.26
    finish.clearcoatRoughness = 0.38
    finish.clearcoatNormalMap = source.normalMap
    finish.clearcoatNormalScale.setScalar(0.16)
  } else {
    capTextileAlbedo(finish.color)
    finish.sheen = 0.17
    finish.sheenRoughness = 0.84
    finish.sheenColor.copy(finish.color)
  }
  scannedTextiles.set(source, finish)
  return finish
}

function hashId(id: string): number { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return Math.abs(h) }

const compactStagePlants = new WeakMap<THREE.Group, THREE.Group>()
const SIMPLE_STAGING_PROPS = new Set(['book', 'vase', 'bowl', 'board'])
async function loadStagingModel(prop: Parameters<LoadProp>[0], tier?: Quality['tier'], model?: string): ReturnType<LoadProp> {
  const type = `staging${prop[0].toUpperCase()}${prop.slice(1)}`
  const asset = assetsOn ? model ? packedAsset(prop, model) : ASSET_MODELS[type]?.[0] : undefined
  if (!asset) return null
  try {
    const source = await (asset.lod50 && (tier === 'low' || tier === 'medium') ? loadModel(asset.key + '-lod50') : loadModelLod(asset.key, tier === 'low' ? 15 : undefined))
    if (prop !== 'plant' || tier !== 'low') return source.clone(true)
    // The tabletop plant's pot, soil and leaves share a material. Instance the assembled scan.
    let compact = compactStagePlants.get(source)
    if (!compact) {
      compact = batchByCluster(source.clone(true), () => asset.key, { decodeAssets: true })
      compactStagePlants.set(source, compact)
    }
    return compact.clone(true)
  } catch { return null }
}

const fittedBounds = new WeakMap<THREE.Object3D, THREE.Box3>()
const loungeFinishes = new WeakMap<THREE.MeshStandardMaterial, THREE.MeshPhysicalMaterial>()

function loungeLeather(model: THREE.Object3D): void {
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshStandardMaterial)) return
    const source = node.material
    let material = loungeFinishes.get(source)
    if (!material) {
      material = new THREE.MeshPhysicalMaterial()
      copyPhysicalFinish(source, material)
      material.clearcoat = 0.17
      material.clearcoatRoughness = 0.43
      material.clearcoatNormalMap = source.normalMap
      material.clearcoatNormalScale.setScalar(0.3)
      loungeFinishes.set(source, material)
    }
    node.material = material
  })
}

function fitModel(source: THREE.Object3D, model: THREE.Object3D, proc: THREE.Object3D | null, type: string, asset: AssetModel, target?: THREE.Box3): THREE.Object3D | null {
  const turn = new THREE.Group()
  turn.add(model)
  turn.rotation.y = FRONT_TURN[asset.front ?? '+z']
  let mb = fittedBounds.get(source)
  if (!mb) {
    // Match the same conservative bounds used by snapping and walk collision.
    mb = new THREE.Box3().setFromObject(turn)
    fittedBounds.set(source, mb)
  }
  const pb = target ?? (proc ? new THREE.Box3().setFromObject(proc) : new THREE.Box3())
  if (mb.isEmpty() || pb.isEmpty()) return proc
  const ms = mb.getSize(new THREE.Vector3()), ps = pb.getSize(new THREE.Vector3())
  const out = new THREE.Group()
  out.add(turn)
  if (asset.studio) {
    out.scale.set(ps.x / Math.max(ms.x, 1e-6), ps.y / Math.max(ms.y, 1e-6), ps.z / Math.max(ms.z, 1e-6))
  } else if (FIT_BY_HEIGHT.has(type)) {
    // fitted to the authored size, whatever units the scan came in (no absolute clamp: those would break cm/mm models)
    out.scale.setScalar(ps.y / Math.max(ms.y, 1e-6))
  } else {
    const sx = ps.x / Math.max(ms.x, 1e-6), sz = ps.z / Math.max(ms.z, 1e-6)
    const s = Math.min(sx, sz)
    // Limit horizontal stretch to keep the scan's proportions recognisable.
    out.scale.set(clamp(sx, s * 0.85, s * 1.2), s, clamp(sz, s * 0.85, s * 1.2))
  }
  const fc = mb.getCenter(new THREE.Vector3()).multiply(out.scale), pc = pb.getCenter(new THREE.Vector3())
  out.position.set(pc.x - fc.x, pb.min.y - mb.min.y * out.scale.y, pc.z - fc.z)
  const wrap = new THREE.Group()
  wrap.name = asset.key
  wrap.add(out)
  wrap.userData = { ...proc?.userData, asset: true }
  wrap.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return wrap
}

export async function makeObject(it: FurnitureItem, m: FurnMats, tier?: Quality['tier']): Promise<THREE.Object3D | null> {
  if (it.imported) {
    const { size, mesh, rotation, mirrored, color } = it.imported
    let object: THREE.Object3D | null = null
    if (mesh) {
      const { loadImportedObj } = await import('./importedObj')
      object = await loadImportedObj(mesh, rotation, mirrored).catch(() => null)
    } else {
      object = makeItem(it.type, it.p ?? {}, m, tier)
    }
    if (object) {
      const bounds = new THREE.Box3().setFromObject(object)
      if (!bounds.isEmpty()) {
        const center = bounds.getCenter(new THREE.Vector3())
        const extent = bounds.getSize(new THREE.Vector3())
        object.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z))
        const holder = new THREE.Group()
        holder.scale.set(size[0] / (extent.x || 1), size[1] / (extent.y || 1), size[2] / (extent.z || 1))
        return holder.add(object)
      }
    }
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color: color ?? '#c7baaa' }))
    proxy.position.y = size[1] / 2
    proxy.userData.ownsBatchGeometry = true
    proxy.material.userData.ownsImportedTextures = true
    proxy.castShadow = proxy.receiveShadow = true
    return proxy
  }
  const lod = tier === 'low' && SMALL_LOD.has(it.type) ? 15 : tier === 'low' || tier === 'medium' ? 50 : undefined
  if (it.type.startsWith('model:')) {
    try {
      const model = (await loadModelLod(it.type.slice(6), lod)).clone(true)
      if (it.type === 'model:lounge_chair' && it.p?.looseEdgeFinish) loungeLeather(model)
      const transform = modelPlacement(it, new THREE.Box3().setFromObject(model))
      if (transform) model.applyMatrix4(transform)
      return model
    } catch { return null }
  }
  const p = it.type === 'art'
    ? { ...it.p, seed: hashId(`${it.id}:${it.p?.seed ?? ''}`), generatedArt: it.p?.print === undefined }
    : it.p ?? {}
  if (it.type === 'diningSet' && assetsOn && !packedBounds(it.type, p)) {
    const [table, chair] = await Promise.all([
      makeObject({ ...it, type: 'diningTable', p: p.tableModel ? {
        ...p, model: p.tableModel, modelWidth: num(p, 'len', 2.2), modelDepth: num(p, 'wid', 0.95), modelHeight: num(p, 'h', 0.75),
      } : p }, m, tier),
      makeObject({ ...it, type: 'diningChair', p: p.chairModel ? {
        ...p, model: p.chairModel, modelWidth: 0.47, modelDepth: 0.50,
      } : p }, m, tier),
    ])
    return makeDiningSet(p, m, { table, chair })
  }
  const mats = furnitureMaterials(it, m)
  const pick = furnitureScan(it)
  const targetBox = pick?.lod50 ? packedBounds(it.type, p) : undefined
  const procedural = () => makeItem(it.type === 'sectional' && pick?.lod50 ? 'sofa' : it.type, p, mats, tier)
  const proc = targetBox ? null : procedural()
  if (!pick || (!proc && !targetBox)) return proc
  try {
    const compact = tier === 'low' || tier === 'medium'
    const edited = p.fabricFinish || p.woodFinish || p.metalFinish
    const shared = compact && p.model === pick.key && (!pick.lod50 || !edited) ? mobileScanMaterials[pick.key] : undefined
    const sharedNames = shared && Object.keys(shared).filter((name) => mats[shared[name]])
    // The compact tripod scan lost most of its thin legs during simplification.
    const source = await (pick.lod50 && compact
      ? loadModel(pick.key + '-lod50', sharedNames) : loadModelLod(pick.key, pick.key === 'floor_lamp_tripod' ? undefined : lod))
    const model = source.clone(true)
    const surfaces = scannedFinishes[pick.key]
    const oakBedParts: [string, THREE.Material][] = pick.key === 'bed_oak_linen' ? [
      ['queen_bed_Curtins1', mats.linen], ['queen_bed4_', mats.linen],
      ['queen_bed5_', mats.fabricAccent], ['queen_bed6_', mats.linen],
      ['queen_bed7_', mats.fabric], ['pCube42143476_', mats.wood],
      ['pCube42143475_', mats.wood], ['polySurface285047_', mats.linen],
    ] : []
    const upholstery = mats.fabric
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const bedPart = oakBedParts.find(([prefix]) => node.name.startsWith(prefix))
      if (bedPart) { node.material = bedPart[1]; return }
      const finish = (material: THREE.Material) => {
        if (pick.key === 'dc_tv_flat_65' && material instanceof THREE.MeshStandardMaterial
          && Math.abs(material.roughness - 0.13) < 0.001) {
          mapPackedScreen(node.geometry)
          return tvScreenMaterial(mats.mirror)
        }
        const slot = shared?.[material.name]
        if (slot && mats[slot]) {
          node.userData.sharedFinish = !Array.isArray(node.material)
          return mats[slot]
        }
        const kind = surfaces?.[material.name]
        if (kind === 'fabric' && pick.key === 'modern_arm_chair_01' && p.fabricFinish) {
          const finish = itemMaterial(material, kind, p.fabricFinish, true)
          if (finish instanceof THREE.MeshStandardMaterial && finish !== material) {
            finish.roughness = 0.87
            finish.metalness = 0
            finish.metalnessMap = null
          }
          return finish
        }
        if (kind === 'fabric' && (!pick.lod50 || p.fabricFinish) && (it.type === 'sofa' || it.type === 'sectional' || pick.key === 'modern_arm_chair_01') && material instanceof THREE.MeshStandardMaterial
          && upholstery instanceof THREE.MeshStandardMaterial) return sofaFinish(material, upholstery)
        if (material instanceof THREE.MeshStandardMaterial && !edited) {
          if (pick.key === 'se_sofa_saddle_leather' && material.name === 'CouchFabric_mat') return scannedTextile(material, true)
          if (pick.key === 'se_sofa_deep_linen' && material.name === 'Material_2145965798') return scannedTextile(material, false)
        }
        const resolved = kind ? itemMaterial(material, kind, p[`${kind}Finish`], true) : material
        const textile = kind === 'fabric' ||
          (it.type === 'bed' && /bedding|bolster|cotton|coverlet|duvet|flax|linen|mattress|pillow|quilt|sham|sheet|throw/i.test(material.name)) ||
          (it.type === 'rug' && /rug:(flat|shag|stripe)|cloth:linen/i.test(material.name)) ||
          (pick.key === 'se_chair_boucle_swivel' && material.name === 'leather_white')
        return textile ? matteTextile(resolved) : resolved
      }
      node.material = Array.isArray(node.material) ? node.material.map(finish) : finish(node.material)
    })
    const target = targetBox && new THREE.Box3(new THREE.Vector3(...targetBox.min), new THREE.Vector3(...targetBox.max))
    const fitted = fitModel(source, model, proc, it.type, pick, target)
    if (!fitted) return proc ?? procedural()
    if (fitted !== proc && it.type === 'art' && typeof p.lean === 'number' && p.lean > 0) {
      const height = new THREE.Box3().setFromObject(fitted).max.y
      const angle = THREE.MathUtils.degToRad(Math.min(p.lean, 12))
      fitted.rotation.x = -angle
      fitted.position.z += height * Math.sin(angle)
    }
    if (it.type === 'rug' && targetBox) {
      const { min, max } = targetBox
      fitted.userData.rugOutline = [[min[0], min[2]], [max[0], min[2]], [max[0], max[2]], [min[0], max[2]]]
      fitted.traverse((object) => { object.castShadow = false })
    }
    if (it.type === 'floorLamp' || it.type === 'tableLamp') {
      const bulb = new THREE.Box3()
      fitted.updateMatrixWorld(true)
      fitted.traverse((node) => {
        if (node instanceof THREE.Mesh && !Array.isArray(node.material) && /^(lightbulb|light)$/i.test(node.material.name)) {
          bulb.expandByObject(node)
        }
      })
      if (!bulb.isEmpty()) fitted.userData.lightSource = bulb.getCenter(new THREE.Vector3()).toArray()
      else if (target) fitted.userData.lightSource = [0, target.max.y * (it.type === 'floorLamp' ? 0.86 : 0.76), 0]
    }
    if (fitted !== proc) proc?.traverse((node) => { if (node instanceof THREE.Mesh) node.geometry.dispose() })
    return fitted
  } catch { return proc ?? procedural() }
}

/** one item, snapped on its own (editor drops); whole layouts go through placeFurniture */
export async function placeOne(it: FurnitureItem, spec: HomeSpec, home: BuiltHome, ground: GroundFn, m: FurnMats): Promise<THREE.Object3D | null> {
  const obj = await makeObject(resolvePendant(it, spec), m)
  if (!obj) return null
  const b = new THREE.Box3().setFromObject(obj)
  const level = normalizeLevel(spec.levels.find((l) => l.id === it.level) ?? spec.levels[0])
  const s = b.isEmpty() ? null : snapToWall(level, it, b.min.z, (b.max.x - b.min.x) / 2)
  return placeObject(s ? { ...it, ...s } : it, obj, spec, home, ground, m.cabinet)
}

function ceilingAt(spec: HomeSpec, level: HomeSpec['levels'][number], x: number, z: number): number {
  const room = level.rooms.find((r) => pointInPoly(x, z, r.poly.map((id) => level.corners[id])))
  const above = spec.levels.filter((candidate) => candidate.elevation > level.elevation)
    .sort((a, b) => a.elevation - b.elevation)[0]
  if (above && room?.ceiling !== 'open') {
    return Math.min(level.elevation + (room?.ceilingHeight ?? level.ceiling), above.elevation - (above.floorThickness ?? 0.25))
  }
  return room ? roomCeilingAt(level, room, spec.roofs, x, z) : level.elevation + level.ceiling
}

export function resolvePendant(it: FurnitureItem, spec: HomeSpec): FurnitureItem {
  const p = it.p ?? {}
  if (it.type !== 'pendant' || it.y !== 'ceiling') return it
  const level = spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  const supports = (spec.furniture ?? []).filter((item) => {
    const island = item.type === 'island'
    if ((!island && item.type !== 'diningTable' && item.type !== 'diningSet') ||
        (item.level ?? spec.levels[0].id) !== level.id) return false
    const [x, z] = localPoint(item, it.x, it.z)
    return Math.abs(x) <= num(item.p ?? {}, 'len', island ? 2.6 : 2.2) / 2
      && Math.abs(z) <= num(item.p ?? {}, island ? 'depth' : 'wid', island ? 1.05 : 0.95) / 2
  })
  const table = supports.find(({ id }) => id === p.table) ?? supports[0]
  const island = table?.type === 'island'
  let dia = THREE.MathUtils.clamp(num(p, 'dia', 0.4), island ? 0.36 : 0.25, 0.60)
  const ceiling = ceilingAt(spec, level, it.x, it.z)
  const floor = level.elevation
  if (!table) {
    const space = ceiling - floor - 2.06 - 0.045
    const depth = pendantShadeDepth({ ...p, dia })
    if (depth > space) dia = Math.max(0.25, dia * space / depth)
  }
  const params = { ...p, dia }
  const shade = pendantShadeDepth(params)
  const bottom = table
    ? (typeof table.y === 'number' ? table.y : floor) + (island ? 0.91 : num(table.p ?? {}, 'h', 0.75)) + num(p, 'clearance', 0.82)
    : Math.max(floor + 2.06, ceiling - num(p, 'drop', 0.9) - shade)
  return { ...it, p: { ...params, drop: Math.max(0.045, ceiling - bottom - shade) } }
}

function placeObject(it: FurnitureItem, obj: THREE.Object3D, spec: HomeSpec, home: BuiltHome, ground: GroundFn, cabinet: THREE.Material): THREE.Group {
  const level = spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  const floor = () => baseHeight(spec, home, ground, it.x, it.z, it.level)
  let y = it.y === 'ceiling' ? ceilingAt(spec, level, it.x, it.z) : it.y ?? floor()
  if (it.type === 'art' && typeof it.p?.centerY === 'number') {
    y = floor() + it.p.centerY - new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()).y
  }
  const holder = new THREE.Group()
  holder.name = `item:${it.id}`
  holder.userData.item = it.id
  holder.position.set(it.x, y, it.z)
  holder.rotation.y = THREE.MathUtils.degToRad(it.rot ?? 0)
  holder.add(obj)
  obj.traverse((part) => {
    if (part instanceof THREE.Mesh && !(Array.isArray(part.material)) && part.material.name === 'cabinet') part.userData.cabinetItem = it.id
  })
  const chimney = obj.userData.chimney as { x: number; z: number; width: number; depth: number; bottom: number; material?: THREE.Material } | undefined
  if (chimney) {
    holder.updateMatrix()
    const { x, z, width, depth, bottom } = chimney
    let top = bottom
    for (const dx of [-width / 2, width / 2]) {
      for (const dz of [-depth / 2, depth / 2]) {
        const p = new THREE.Vector3(x + dx, 0, z + dz).applyMatrix4(holder.matrix)
        top = Math.max(top, ceilingAt(spec, level, p.x, p.z) - y + 0.015)
      }
    }
    if (top > bottom + 0.02) obj.add(mergeByMaterial([box(width, top - bottom, depth, x, (bottom + top) / 2, z, chimney.material ?? cabinet)], 'hood-duct'))
  }
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && it.type !== 'shower') { mesh.castShadow = true; mesh.receiveShadow = true }
  })
  return holder
}
