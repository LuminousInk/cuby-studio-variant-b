import './domStub'
import * as THREE from 'three'
import { existsSync, readFileSync } from 'node:fs'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import { lintHome, type ItemBounds, type Violation } from '../model/lint'
import { MaterialLibrary } from '../engine/materials'
import { buildHome } from '../builder/buildHome'
import { normalizeSpec } from '../builder/normalize'
import { snapAll, type LocalBox } from '../furniture/snap'
import { makeGround } from './fixtures/ground'
import type { FurnMats, Generator, Params } from '../furniture/kit'
import { pointInPoly } from '../builder/geo'
import { roomCeilingAt } from '../builder/rooms'
import { modelPlacement } from '../furniture/modelPlacement'

// Runs the layout lint against the real builder (floor heights) and the real furniture generators (item bounds).
// generators are discovered directly (not via furniture/catalog.ts) so this harness stays independent of catalog edits
const GENERATORS = new Map<string, Generator>()
for (const mod of Object.values(import.meta.glob('../furniture/procedural/*.ts', { eager: true }) as Record<string, Record<string, unknown>>))
  for (const [name, fn] of Object.entries(mod)) if (name.startsWith('make') && typeof fn === 'function') GENERATORS.set(name.slice(4, 5).toLowerCase() + name.slice(5), fn as Generator)
export const makeItem = (type: string, p: Params, m: FurnMats): THREE.Group | null => { const g = GENERATORS.get(type); return g ? g(p, m) : null }
export const furnitureTypes = (): string[] => [...GENERATORS.keys()].sort()
const modelBoxes = new Map<string, THREE.Box3 | null>()
type ModelNode = {
  children?: number[]
  mesh?: number
  matrix?: number[]
  translation?: [number, number, number]
  rotation?: [number, number, number, number]
  scale?: [number, number, number]
}
const NORMALIZED_DIVISORS: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }
type ModelGeometry = {
  scene?: number
  scenes: { nodes: number[] }[]
  nodes: ModelNode[]
  meshes: { primitives: { attributes: { POSITION: number } }[] }[]
  accessors: { min: [number, number, number]; max: [number, number, number]; normalized?: boolean; componentType: number }[]
}

/** Real local bounds for directly placed glTF models, using position extrema and node transforms. */
export function modelBox(type: string, params?: FurnitureItem['p']): THREE.Box3 | null {
  const source = sourceModelBox(type)
  if (!source) return null
  const transform = modelPlacement({ id: '', type, x: 0, z: 0, p: params }, source)
  return transform ? source.clone().applyMatrix4(transform) : source
}

function sourceModelBox(type: string): THREE.Box3 | null {
  if (modelBoxes.has(type)) return modelBoxes.get(type) ?? null
  const name = type.slice('model:'.length)
  if (!/^[a-z0-9_-]+$/i.test(name)) return null
  const file = new URL(`../../public/assets/models/${name}.json`, import.meta.url)
  if (!existsSync(file)) return null
  const gltf = JSON.parse(readFileSync(file, 'utf8')) as ModelGeometry
  const bounds = new THREE.Box3()
  const visit = (id: number, parent: THREE.Matrix4) => {
    const node = gltf.nodes[id]
    const local = node.matrix ? new THREE.Matrix4().fromArray(node.matrix) : new THREE.Matrix4().compose(
      new THREE.Vector3(...(node.translation ?? [0, 0, 0])),
      new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
      new THREE.Vector3(...(node.scale ?? [1, 1, 1])),
    )
    const world = local.premultiply(parent)
    if (node.mesh !== undefined) for (const { attributes } of gltf.meshes[node.mesh].primitives) {
      const { min, max, normalized, componentType } = gltf.accessors[attributes.POSITION]
      const divisor = normalized ? NORMALIZED_DIVISORS[componentType] ?? 1 : 1
      const point = ([x, y, z]: [number, number, number]) => normalized
        ? new THREE.Vector3(Math.max(-1, x / divisor), Math.max(-1, y / divisor), Math.max(-1, z / divisor))
        : new THREE.Vector3(x, y, z)
      bounds.union(new THREE.Box3(point(min), point(max)).applyMatrix4(world))
    }
    for (const child of node.children ?? []) visit(child, world)
  }
  for (const id of gltf.scenes[gltf.scene ?? 0].nodes) visit(id, new THREE.Matrix4())
  const result = bounds.isEmpty() ? null : bounds
  modelBoxes.set(type, result)
  return result
}

export function lintSpec(authored: HomeSpec): Violation[] {
  return lintContext(authored).lint()
}

/** the snapped layout exactly as placeFurniture builds it (wall-attached items on their walls, tabletop items riding along) */
export interface LintContextFor {
  /** the normalized spec (walls as built) */
  spec: HomeSpec
  bounds(it: FurnitureItem): ItemBounds | null
  baseY(it: FurnitureItem): number
  floorAt(levelId: string, x: number, z: number): number
  snap(items: FurnitureItem[]): FurnitureItem[]
  /** lint the home with `furniture` in place of its own (default: its own) */
  lint(furniture?: FurnitureItem[]): Violation[]
}
/** builds the home once (floor heights) and caches item bounds, so many alternative layouts can be linted cheaply */
export function lintContext(authored: HomeSpec): LintContextFor {
  const spec = normalizeSpec(authored)
  const lib = new MaterialLibrary()
  const ground = makeGround(spec.site)
  const home = buildHome(spec, lib, ground)
  const mats = lib.furn()
  const cache = new Map<string, ItemBounds | null>()
  const bounds = (it: FurnitureItem): ItemBounds | null => {
    const key = it.type + JSON.stringify(it.p ?? {})
    if (cache.has(key)) return cache.get(key) ?? null
    const obj = it.type.startsWith('model:') ? null : makeItem(it.type, (it.p ?? {}) as Params, mats)
    const box = it.type.startsWith('model:') ? modelBox(it.type, it.p) : obj && new THREE.Box3().setFromObject(obj)
    const b: ItemBounds | null = box ? { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] } : null
    cache.set(key, b)
    return b
  }
  const floorAt = (levelId: string, x: number, z: number): number => {
    for (const r of home.rooms) if (r.level === levelId && pointInPoly(x, z, r.poly)) return r.floorY
    let best: number | null = null
    for (const p of spec.platforms ?? []) if (pointInPoly(x, z, p.poly)) best = Math.max(best ?? -1e9, p.top)
    return best ?? ground(x, z)
  }
  const baseY = (it: FurnitureItem): number => {
    const level = spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
    if (it.y === 'ceiling') {
      const room = level.rooms.find((r) => pointInPoly(it.x, it.z, r.poly.map((id) => level.corners[id])))
      return room ? roomCeilingAt(level, room, spec.roofs, it.x, it.z) : level.elevation + level.ceiling
    }
    return typeof it.y === 'number' ? it.y : floorAt(level.id, it.x, it.z)
  }
  // lint what gets built: wall-attached items snapped exactly as placeFurniture does
  const snap = (items: FurnitureItem[]) => snapAll(items, (it) => spec.levels.find((l) => l.id === it.level) ?? spec.levels[0], (it) => {
    const b = bounds(it)
    return b ? boundsToLocalBox(b) : null
  })
  const lint = (furniture?: FurnitureItem[]) => lintHome({ ...spec, furniture: snap(furniture ?? spec.furniture ?? []) }, { bounds, baseY, floorAt })
  return { spec, bounds, baseY, floorAt, snap, lint }
}

export const boundsToLocalBox = (b: ItemBounds): LocalBox => ({ minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] })

export const fmt = (v: Violation): string => `[${v.rule}] ${v.msg}`
