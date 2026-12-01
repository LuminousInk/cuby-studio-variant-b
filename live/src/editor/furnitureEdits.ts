import { hasRegisteredPackage, packageSpec } from '../furniture/interiorPackages'
import { hasLaInteriors, laStyledFurniture } from '../model/homes/laRebuildStyles'
import type { FurnitureItem, HomeSpec } from '../model/spec'

type Params = NonNullable<FurnitureItem['p']>
type Pose = Omit<FurnitureItem, 'id' | 'p' | 'imported'>
type Patch = Partial<{ [K in keyof Pose]: Pose[K] | null }> & {
  p?: Record<string, Params[string] | null>
  imported?: FurnitureItem['imported'] | null
}
export type FurnitureEdits = [id: string, patch: Patch | null][]

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  const keys = Object.keys(x)
  return keys.length === Object.keys(y).length && keys.every((key) => Object.hasOwn(y, key) && equal(x[key], y[key]))
}

/** A pose or finish edit can follow its object ID across LA interior styles. */
export function diffFurniture(base: readonly FurnitureItem[] = [], next: readonly FurnitureItem[] = []): FurnitureEdits {
  const previous = new Map(base.map((item) => [item.id, item]))
  const edits: FurnitureEdits = []
  for (const { id, p, ...fields } of next) {
    const before = previous.get(id)
    previous.delete(id)
    const patch: Patch = {}
    for (const key of ['type', 'x', 'z', 'y', 'rot', 'level', 'imported'] as const) {
      if (!equal(fields[key], before?.[key])) Object.assign(patch, { [key]: fields[key] ?? null })
    }
    const params: Record<string, Params[string] | null> = {}
    for (const key of new Set([...Object.keys(before?.p ?? {}), ...Object.keys(p ?? {})])) {
      if (p?.[key] !== before?.p?.[key]) params[key] = p?.[key] ?? null
    }
    if (Object.keys(params).length) patch.p = params
    if (Object.keys(patch).length) edits.push([id, patch])
  }
  for (const id of previous.keys()) edits.push([id, null])
  return edits
}

export function applyFurnitureEdits(base: readonly FurnitureItem[] = [], edits: FurnitureEdits = []): FurnitureItem[] {
  const items = new Map(base.map((item) => [item.id, item]))
  for (const [id, patch] of edits) {
    if (!patch) { items.delete(id); continue }
    const { p, ...fields } = patch
    const item = { ...items.get(id), id }
    for (const [key, value] of Object.entries(fields)) {
      if (value === null) Reflect.deleteProperty(item, key)
      else Object.assign(item, { [key]: value })
    }
    if (p) {
      const params = { ...item.p }
      for (const [key, value] of Object.entries(p)) {
        if (value === null) Reflect.deleteProperty(params, key)
        else Object.assign(params, { [key]: value })
      }
      if (Object.keys(params).length) item.p = params
      else delete item.p
    }
    if (typeof item.type === 'string' && Number.isFinite(item.x) && Number.isFinite(item.z)) items.set(id, item as FurnitureItem)
  }
  return [...items.values()]
}

export function withFurnitureEdits(home: HomeSpec, edits: FurnitureEdits | undefined): HomeSpec {
  return edits?.length ? { ...home, furniture: applyFurnitureEdits(home.furniture, edits) } : home
}

export function switchFurnitureStyle(home: HomeSpec, interior: string, keep: boolean): HomeSpec {
  const legacyListing = hasLaInteriors(home) && !hasRegisteredPackage(home)
  const furniture = (id: string) => legacyListing ? laStyledFurniture(id) : packageSpec(home, id).furniture
  const base = furniture(interior)
  const edits = keep ? diffFurniture(furniture(home.finishes.interior), home.furniture) : undefined
  return { ...home, finishes: { ...home.finishes, interior }, furniture: applyFurnitureEdits(base, edits) }
}

const optionalNumber = (v: unknown) => v === null || typeof v === 'number' && Number.isFinite(v)
const optionalText = (v: unknown) => v === null || typeof v === 'string'
const validPatch: Record<string, (value: unknown) => boolean> = {
  type: (v) => typeof v === 'string' && v.length > 0,
  x: (v) => v !== null && optionalNumber(v), z: (v) => v !== null && optionalNumber(v),
  y: (v) => v === 'ceiling' || optionalNumber(v), rot: optionalNumber, level: optionalText,
  p: (v) => !!v && typeof v === 'object' && !Array.isArray(v) &&
    Object.entries(v).every(([key, value]) => key !== '__proto__' &&
      (optionalText(value) || optionalNumber(value) || typeof value === 'boolean')),
  imported: (v) => v === null || !!v && typeof v === 'object' && 'name' in v && typeof v.name === 'string' &&
    'size' in v && Array.isArray(v.size) && v.size.length === 3 && v.size.every((n) => typeof n === 'number' && n > 0 && Number.isFinite(n)),
}

export function decodeFurnitureEdits(field: string): FurnitureEdits | undefined {
  if (!field.startsWith('f')) return undefined
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(field.slice(1)))
    if (!Array.isArray(parsed)) return undefined
    const edits: FurnitureEdits = []
    for (const row of parsed) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string') continue
      const patch = row[1]
      if (patch === null || patch && typeof patch === 'object' && !Array.isArray(patch) &&
          Object.entries(patch).every(([key, value]) => Object.hasOwn(validPatch, key) && validPatch[key](value))) {
        edits.push([row[0], patch])
      }
    }
    return edits.length ? edits : undefined
  } catch { return undefined }
}
