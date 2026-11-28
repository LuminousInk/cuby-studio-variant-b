import * as THREE from 'three'
import type { FloorFurniture } from './contactShadows'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import { INTERIOR_PALETTES, METAL_FINISHES, pbr } from '../engine/materials'
import type { MaterialLibrary } from '../engine/materials'
import type { BuiltHome } from '../builder/buildHome'
import type { GroundFn } from '../landscape/terrain'
import type { FurnMats, Generator, Params } from './kit'
import { box, generateFurniture, mergeByMaterial, num, str } from './kit'
import type { Quality } from '../engine/quality'
import { loadModelLod } from '../engine/models'
import { batchByCluster } from '../engine/batch'
import { pointInPoly } from '../builder/geo'
import { roomCeilingAt } from '../builder/rooms'
import { localPoint, snapAll, snapToWall, type LocalBox } from './snap'
import { pendantShadeDepth } from './procedural/dining'
import { normalizeLevel } from '../builder/normalize'
import { modelPlacement } from './modelPlacement'
import { dressRooms, tuckStools } from './staging'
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

export type FinishKind = 'fabric' | 'wood' | 'metal'
export const ITEM_FINISHES: Record<FinishKind, Record<string, { label: string; color: string }>> = {
  fabric: {
    linen: { label: 'Linen', color: INTERIOR_PALETTES['light-oak'].fabric },
    olive: { label: 'Olive', color: INTERIOR_PALETTES['light-oak'].fabricAccent },
    clay: { label: 'Clay', color: INTERIOR_PALETTES.walnut.fabricAccent },
    slate: { label: 'Slate', color: INTERIOR_PALETTES.ash.fabricAccent },
  },
  wood: Object.fromEntries(Object.entries(INTERIOR_PALETTES).map(([key, palette]) =>
    [key, { label: key === 'light-oak' ? 'Light Oak' : key === 'walnut' ? 'Walnut' : key === 'ash' ? 'Ash' : palette.label, color: palette.cabinetTint }])),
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
  f_sofa: { sofa_02: 'fabric' },
  f_armchair: { modern_arm_chair_01_legs: 'wood', modern_arm_chair_01_pillow: 'fabric' },
  f_coffeeTable: { modern_coffee_table_01: 'wood' },
  f_diningChair: { dining_chair_02: 'wood' },
  f_diningTable: { round_wooden_table_01: 'wood' },
  f_nightstand: { side_table_01: 'wood' },
  f_barStool: { metal_stool_01: 'metal' },
  f_outdoorChair: { outdoor_table_chair_set_01_chair: 'metal' },
}

export function itemFinishKinds(it: FurnitureItem, proceduralNames: ReadonlySet<string>): FinishKind[] {
  const scan = furnitureScans(it)?.[0]
  if (scan) return [...new Set(Object.values(scannedFinishes[scan.key] ?? {}))]
  return finishKinds.filter((kind) => finishKeys[kind].some((name) => proceduralNames.has(name)))
}

const materialVariants = new WeakMap<THREE.Material, Map<string, THREE.MeshStandardMaterial>>()
function itemMaterial(source: THREE.Material, kind: FinishKind, key: unknown, scanned = false): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial) || typeof key !== 'string' || !Object.hasOwn(ITEM_FINISHES[kind], key)) return source
  const option = ITEM_FINISHES[kind][key]
  let variants = materialVariants.get(source)
  if (!variants) materialVariants.set(source, variants = new Map())
  const id = `${kind}:${key}:${scanned}`
  let mat = variants.get(id)
  if (mat) return mat
  mat = source.clone()
  mat.color.set(option.color)
  if (mat instanceof THREE.MeshPhysicalMaterial && mat.sheen > 0) mat.sheenColor.copy(mat.color)
  if (kind === 'wood' && !scanned) {
    const maps = pbr(INTERIOR_PALETTES[key].cabinet)
    mat.map = maps.map
    mat.normalMap = maps.normalMap
    mat.aoMap = maps.aoMap
    mat.roughnessMap = maps.roughnessMap
    maps.dispose()
  }
  if (scanned) {
    // Keep the scan's normal and occlusion detail with the new surface colour.
    mat.map = null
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
  if (!finishKinds.some((kind) => it.p?.[`${kind}Finish`])) return base
  const mats = { ...base }
  for (const kind of finishKinds) for (const key of finishKeys[kind]) {
    const material = base[key]
    if (material) mats[key] = itemMaterial(material, kind, it.p?.[`${kind}Finish`])
  }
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

/** floor height for an item: room floor, platform top or terrain */
export function baseHeight(spec: HomeSpec, home: Pick<BuiltHome, 'rooms'>, ground: GroundFn, x: number, z: number, levelId?: string): number {
  const level = spec.levels.find((l) => l.id === levelId) ?? spec.levels[0]
  for (const r of home.rooms) if (r.level === level.id && pointInPoly(x, z, r.poly)) return r.floorY
  let best: number | null = null
  for (const p of spec.platforms ?? []) {
    if ((!p.level || p.level === level.id) && pointInPoly(x, z, p.poly)) best = Math.max(best ?? -Infinity, p.top)
  }
  return best ?? ground(x, z)
}

export async function placeFurniture(
  spec: HomeSpec, lib: MaterialLibrary, home: BuiltHome, ground: GroundFn,
  opts: {
    batch?: boolean
    lightmaps?: boolean
    bakeOnly?: boolean
    configurableKitchen?: boolean
    renderer?: THREE.WebGLRenderer
    tier?: Quality['tier']
    stream?: { pause: () => Promise<boolean>; active: () => boolean }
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
  const all = spec.furniture ?? []
  const items = opts.bakeOnly ? all.filter((it) => BAKED_FIXTURES.has(it.type)) : all
  const movable = new Map(spec.levels.map(({ id }) => [id, new THREE.Group()]))
  const fixed = new Map<string, THREE.Group>()
  const splitFixtures = opts.batch !== false && (opts.lightmaps || opts.bakeOnly)
  const create = (it: FurnitureItem) => {
    const mats = it.type === 'kitchenRun' || it.type === 'fridge' || it.type === 'island' ? kitchen : it.type === 'vanity' ? wet : m
    return makeObject(resolvePendant(it, spec), mats, splitFixtures && BAKED_FIXTURES.has(it.type) ? 'medium' : opts.tier)
  }
  const stream = opts.stream
  const objects: ReturnType<typeof create>[] = []
  const batchSize = stream ? 8 : Math.max(1, items.length)
  for (let i = 0; i < items.length; i += batchSize) {
    if (stream && !await stream.pause()) return root
    objects.push(...items.slice(i, i + batchSize).map(create))
  }
  const objs = await Promise.all(objects)
  if (stream && !await stream.pause()) return root
  const bounds = objs.map((object) => object ? new THREE.Box3().setFromObject(object) : null)
  const boxes = new Map<FurnitureItem, LocalBox | null>()
  items.forEach((it, i) => {
    const b = bounds[i]
    boxes.set(it, b && !b.isEmpty() ? { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z } : null)
  })
  const levelOf = (it: FurnitureItem) => spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  const floorFurniture: FloorFurniture[] = []
  const final = snapAll(items, (it) => normalizeLevel(levelOf(it)), (it) => boxes.get(it) ?? null)
  const fixtureChildCounts = splitFixtures ? objs.map((object) => object?.children.length ?? 0) : []
  if (!opts.bakeOnly) {
    const staged: StageEntry[] = final.flatMap((item, i) => {
      const object = objs[i], box = bounds[i]
      if (!object || !box || box.isEmpty()) return []
      const level = levelOf(item).id
      const room = home.rooms.find((r) => r.level === level && pointInPoly(item.x, item.z, r.poly))
      return [{ item, object, bounds: box, level, room: room?.kind, floor: room?.floorY ?? baseHeight(spec, home, ground, item.x, item.z, level) }]
    })
    tuckStools(staged)
    await dressRooms(staged, m, kitchen, (prop) => !stream || stream.active() ? loadStagingModel(prop, opts.tier) : Promise.resolve(null),
      () => makeItem('tableLamp', {}, m, opts.tier), (item) => hashId(`${spec.id}:${item.id}`) % 4)
    if (stream && !await stream.pause()) return root
  }
  const fixtureDressing: { holder: THREE.Group; object: THREE.Object3D; props: THREE.Object3D[]; level: string }[] = []
  final.forEach((it, i) => {
    const object = objs[i]
    if (!object) return
    const holder = placeObject(it, object, spec, home, ground, kitchen.cabinet)
    const level = levelOf(it).id
    if (splitFixtures && BAKED_FIXTURES.has(it.type)) {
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
    const onFloor = home.rooms.some((r) => Math.abs(r.floorY - holder.position.y) < 0.008 && pointInPoly(it.x, it.z, r.poly))
    if (onFloor) floorFurniture.push({ holder, bounds: box, rug: it.type === 'rug' })
    holder.traverse((node) => {
      const size = node.userData.tabletopContact as [number, number, number] | undefined
      if (!size || !(node instanceof THREE.Group)) return
      const [w, h, d] = size
      floorFurniture.push({
        holder: node,
        bounds: new THREE.Box3(new THREE.Vector3(-w / 2, 0, -d / 2), new THREE.Vector3(w / 2, h, d / 2)),
        rug: false,
        tabletop: true,
      })
    })
  })
  opts.onFloorFurniture?.(floorFurniture)
  // Move staged props after contact shadows are built so the atlas batches retain the original fixture geometry.
  for (const { holder, object, props, level } of fixtureDressing) {
    const dressing = new THREE.Group().copy(object, false).add(...props)
    movable.get(level)!.add(new THREE.Group().copy(holder, false).add(dressing))
  }
  if (opts.batch === false) return root
  const compact = opts.tier === 'low' && !!opts.renderer && !opts.bakeOnly
  if (compact) {
    // Fixture hardware shares materials with loose furniture. Only the surfaces with atlas
    // coordinates need to stay in the per-level fixture batches.
    for (const [level, group] of fixed) {
      const hardware: THREE.Mesh[] = []
      group.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.isMesh && !Array.isArray(mesh.material) && !FIXTURE_RECEIVERS.has(mesh.material.name)) hardware.push(mesh)
      })
      for (const mesh of hardware) movable.get(level)!.attach(mesh)
    }
  }
  const batchOptions = { decodeAssets: !!opts.renderer, renderer: opts.renderer }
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
    }, { ...batchOptions, keepPartBounds: true })
    for (const mesh of [...batched.children]) root.add(mesh)
  } else {
    for (const [level, group] of movable) {
      const rooms = home.rooms.filter((r) => r.level === level)
      const batched = batchByCluster(group, (p) =>
        rooms.some((r) => pointInPoly(p.x, p.z, r.poly)) ? `in:${level}` : outdoorCell(p), batchOptions)
      for (const mesh of [...batched.children]) {
        mesh.userData.planLevel = level
        root.add(mesh)
      }
    }
  }
  for (const [level, group] of fixed) {
    // Configurable kitchen clones share names with the other fixtures but need their own receiver IDs.
    const fixtures = batchByCluster(group, (_, mesh) => {
      const material = mesh.material
      const inKitchen = opts.configurableKitchen &&
        (material === kitchen.cabinet || material === kitchen.counter || material === kitchen.tile)
      return inKitchen ? `${level}/fixtures/kitchen` : `${level}/fixtures`
    })
    for (const object of [...fixtures.children]) {
      const mesh = object as THREE.Mesh
      const mat = mesh.material as THREE.Material
      if (FIXTURE_RECEIVERS.has(mat.name)) mesh.userData.lightmapLevel = level
      mesh.userData.planLevel = level
      root.add(mesh)
    }
  }
  return root
}

// ---------------------------------------------------------------------------------------------
// Scanned CC0 models (Poly Haven, see assets-pipeline/CREDITS.md) stand in for the procedural pieces they match.
// The procedural item still defines the footprint: the model is turned to face +z and fitted into the procedural
// bounding box, so layouts, wall snapping and the layout lint mean exactly the same thing with either. ?procedural
// switches the models off.
// ---------------------------------------------------------------------------------------------
interface AssetModel { key: string; size?: [number, number, number]; front?: '+z' | '-z' | '+x' | '-x' }
const ASSET_MODELS = (Object.values(import.meta.glob('./assetModels.json', { eager: true, import: 'default' }))[0] ?? {}) as Record<string, AssetModel[]>
const assetsOn = typeof location === 'undefined' || !new URLSearchParams(location.search).has('procedural')
function furnitureScans(it: FurnitureItem): AssetModel[] | undefined {
  const style = it.p?.style
  const procedural = (it.type === 'sofa' || it.type === 'armchair') && style === 'track'
    || it.type === 'coffeeTable' && style === 'plinth'
    || it.type === 'diningTable' && typeof it.p?.legs === 'string'
    || it.type === 'diningChair' && typeof it.p?.fabric === 'string'
  return assetsOn && !procedural ? ASSET_MODELS[it.type] : undefined
}
/** decor is fitted by height (a vase is a vase); seating and tables by footprint */
// These scans support other objects authored at the procedural tabletop height.
const TABLETOP_MODELS = new Set(['nightstand', 'coffeeTable', 'diningTable'])
const FIT_BY_HEIGHT = new Set(['plantPot', 'vase', 'tableLamp', 'floorLamp', 'books'])
const SMALL_LOD = new Set([...FIT_BY_HEIGHT, 'diningChair', 'barStool', 'coffeeTable', 'nightstand', 'model:aircon'])
const FRONT_TURN: Record<string, number> = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const sofaFinishes = new WeakMap<THREE.MeshStandardMaterial, WeakMap<THREE.Material, THREE.MeshStandardMaterial>>()

/** The scan's baked brown colour is nearly black. Keep the seam and leather normals over the live palette. */
function sofaFinish(source: THREE.MeshStandardMaterial, fabric: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let variants = sofaFinishes.get(source)
  if (!variants) sofaFinishes.set(source, variants = new WeakMap())
  const existing = variants.get(fabric)
  if (existing) return existing
  const finish = source.clone()
  finish.map = null
  finish.color = fabric.color
  // The packed leather map still carries occlusion around stitches and folds in its red channel.
  finish.aoMap = source.roughnessMap
  finish.aoMapIntensity = 0.7
  finish.roughnessMap = null
  finish.roughness = 0.55
  finish.metalnessMap = null
  finish.metalness = 0
  variants.set(fabric, finish)
  return finish
}

function hashId(id: string): number { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return Math.abs(h) }

const compactStagePlants = new WeakMap<THREE.Group, THREE.Group>()
async function loadStagingModel(prop: Parameters<LoadProp>[0], tier?: Quality['tier']): ReturnType<LoadProp> {
  const type = `staging${prop[0].toUpperCase()}${prop.slice(1)}`
  const asset = assetsOn ? ASSET_MODELS[type]?.[0] : undefined
  if (!asset) return null
  try {
    const source = await loadModelLod(asset.key, tier === 'low' ? 15 : undefined)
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

function fitModel(model: THREE.Object3D, proc: THREE.Object3D, type: string, front: AssetModel['front']): THREE.Object3D {
  const turn = new THREE.Group()
  turn.add(model)
  turn.rotation.y = FRONT_TURN[front ?? '+z'] ?? 0
  turn.updateMatrixWorld(true)
  const mb = new THREE.Box3().setFromObject(turn), pb = new THREE.Box3().setFromObject(proc)
  if (mb.isEmpty() || pb.isEmpty()) return proc
  const ms = mb.getSize(new THREE.Vector3()), ps = pb.getSize(new THREE.Vector3())
  const out = new THREE.Group()
  out.add(turn)
  if (TABLETOP_MODELS.has(type)) {
    out.scale.set(ps.x / Math.max(ms.x, 1e-6), ps.y / Math.max(ms.y, 1e-6), ps.z / Math.max(ms.z, 1e-6))
  } else if (FIT_BY_HEIGHT.has(type)) {
    // fitted to the authored size, whatever units the scan came in (no absolute clamp: those would break cm/mm models)
    out.scale.setScalar(ps.y / Math.max(ms.y, 1e-6))
  } else {
    const sx = ps.x / Math.max(ms.x, 1e-6), sz = ps.z / Math.max(ms.z, 1e-6)
    const s = Math.min(sx, sz)
    // Keep a bedside table's authored top height so its lamp still lands on it.
    const sy = type === 'nightstand' ? ps.y / Math.max(ms.y, 1e-6) : s
    // Limit horizontal stretch to keep the scan's proportions recognisable.
    out.scale.set(clamp(sx, s * 0.85, s * 1.2), sy, clamp(sz, s * 0.85, s * 1.2))
  }
  out.updateMatrixWorld(true)
  const fb = new THREE.Box3().setFromObject(out)
  const fc = fb.getCenter(new THREE.Vector3()), pc = pb.getCenter(new THREE.Vector3())
  out.position.set(pc.x - fc.x, pb.min.y - fb.min.y, pc.z - fc.z)
  const wrap = new THREE.Group()
  wrap.add(out)
  wrap.userData = { ...proc.userData, asset: true }
  wrap.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return wrap
}

export async function makeObject(it: FurnitureItem, m: FurnMats, tier?: Quality['tier']): Promise<THREE.Object3D | null> {
  const lod = tier === 'low' && SMALL_LOD.has(it.type) ? 15 : tier === 'low' || tier === 'medium' ? 50 : undefined
  if (it.type.startsWith('model:')) {
    try {
      const model = (await loadModelLod(it.type.slice(6), lod)).clone(true)
      const transform = modelPlacement(it, new THREE.Box3().setFromObject(model))
      if (transform) model.applyMatrix4(transform)
      return model
    } catch { return null }
  }
  const p = it.type === 'art' ? { ...it.p, seed: hashId(`${it.id}:${it.p?.seed ?? ''}`) } : it.p ?? {}
  const proc = makeItem(it.type, p, furnitureMaterials(it, m), tier)
  const options = furnitureScans(it)
  if (!proc || !options?.length) return proc
  const pick = options[hashId(it.id) % options.length]
  try {
    const model = (await loadModelLod(pick.key, lod)).clone(true)
    if (pick.key === 'f_sofa' && m.fabric instanceof THREE.MeshStandardMaterial) {
      const fabric = m.fabric
      model.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial) {
          node.material = sofaFinish(node.material, fabric)
        }
      })
    }
    const surfaces = scannedFinishes[pick.key]
    if (surfaces && it.p) model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const finish = (material: THREE.Material) => {
        const kind = surfaces[material.name]
        return kind ? itemMaterial(material, kind, it.p?.[`${kind}Finish`], true) : material
      }
      node.material = Array.isArray(node.material) ? node.material.map(finish) : finish(node.material)
    })
    const fitted = fitModel(model, proc, it.type, pick.front)
    if (fitted !== proc) proc.traverse((node) => { if (node instanceof THREE.Mesh) node.geometry.dispose() })
    return fitted
  } catch { return proc }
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
  return room ? roomCeilingAt(level, room, spec.roofs, x, z) : level.elevation + level.ceiling
}

export function resolvePendant(it: FurnitureItem, spec: HomeSpec): FurnitureItem {
  const p = it.p ?? {}
  if (it.type !== 'pendant' || it.y !== 'ceiling') return it
  const level = spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  const island = spec.furniture?.find((item) => {
    if (item.type !== 'island' || (item.level ?? spec.levels[0].id) !== level.id) return false
    const [x, z] = localPoint(item, it.x, it.z)
    return Math.abs(x) <= num(item.p ?? {}, 'len', 2.6) / 2 && Math.abs(z) <= num(item.p ?? {}, 'depth', 1.05) / 2
  })
  const table = island ?? (typeof p.table === 'string' && str(p, 'style', '') === 'globe'
    ? spec.furniture?.find(({ id, type }) => id === p.table && (type === 'diningTable' || type === 'diningSet')) : undefined)
  if (!table) return it
  const tableTop = (typeof table.y === 'number' ? table.y : level.elevation) + (island ? 0.91 : num(table.p ?? {}, 'h', 0.75))
  const drop = ceilingAt(spec, level, it.x, it.z) - tableTop - 0.8 - pendantShadeDepth(p)
  return { ...it, p: { ...p, drop: Math.max(0.04, drop) } }
}

function placeObject(it: FurnitureItem, obj: THREE.Object3D, spec: HomeSpec, home: BuiltHome, ground: GroundFn, cabinet: THREE.Material): THREE.Group {
  const level = spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  const y = it.y === 'ceiling' ? ceilingAt(spec, level, it.x, it.z) : it.y ?? baseHeight(spec, home, ground, it.x, it.z, it.level)
  const holder = new THREE.Group()
  holder.name = `item:${it.id}`
  holder.userData.item = it.id
  holder.position.set(it.x, y, it.z)
  holder.rotation.y = THREE.MathUtils.degToRad(it.rot ?? 0)
  holder.add(obj)
  const chimney = obj.userData.chimney as { x: number; z: number; width: number; depth: number; bottom: number } | undefined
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
    if (top > bottom + 0.02) obj.add(mergeByMaterial([box(width, top - bottom, depth, x, (bottom + top) / 2, z, cabinet)], 'hood-duct'))
  }
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && it.type !== 'shower') { mesh.castShadow = true; mesh.receiveShadow = true }
  })
  return holder
}
