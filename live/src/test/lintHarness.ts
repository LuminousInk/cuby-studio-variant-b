import './domStub'
import * as THREE from 'three'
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
import { footprintOf } from '../editor/footprints'

// Runs the layout lint against the real builder (floor heights) and the real furniture generators (item bounds).
// generators are discovered directly (not via furniture/catalog.ts) so this harness stays independent of catalog edits
const GENERATORS = new Map<string, Generator>()
for (const mod of Object.values(import.meta.glob('../furniture/procedural/*.ts', { eager: true }) as Record<string, Record<string, unknown>>))
  for (const [name, fn] of Object.entries(mod)) if (name.startsWith('make') && typeof fn === 'function') GENERATORS.set(name.slice(4, 5).toLowerCase() + name.slice(5), fn as Generator)
export const makeItem = (type: string, p: Params, m: FurnMats): THREE.Group | null => { const g = GENERATORS.get(type); return g ? g(p, m) : null }
export const furnitureTypes = (): string[] => [...GENERATORS.keys()].sort()
const MODEL_HEIGHT: Record<string, number> = { 'model:lounge_chair': 0.8, 'model:aircon': 0.95 }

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
    let b: ItemBounds | null = null
    if (it.type.startsWith('model:')) {
      const [w, d] = footprintOf(it.type, it.p ?? {})
      b = { min: [-w / 2, 0, -d / 2], max: [w / 2, MODEL_HEIGHT[it.type] ?? 0.8, d / 2] }
    } else {
      const obj = makeItem(it.type, (it.p ?? {}) as Params, mats)
      if (obj) { const box = new THREE.Box3().setFromObject(obj); b = { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] } }
    }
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
