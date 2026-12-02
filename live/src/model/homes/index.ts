import type { HomeSpec } from '../spec'
import { registerInteriorPackages } from '../../furniture/interiorPackages'
import { woodland } from './woodland'
import { getOverride, getShippedOverride, isCustomHome } from './overrides'

// Every module in this folder that exports a HomeSpec joins the collection automatically
// (the worker models write new homes here). Woodland Modern stays first.
const mods = import.meta.glob('./*.ts', { eager: true }) as Record<string, Record<string, unknown>>
const found: HomeSpec[] = []
for (const [path, mod] of Object.entries(mods)) {
  if (path.endsWith('index.ts')) continue
  for (const v of Object.values(mod)) {
    const h = v as HomeSpec
    if (h && typeof h === 'object' && typeof h.id === 'string' && Array.isArray(h.levels) && Array.isArray(h.views)) found.push(h)
  }
}

const ORDER = ['woodland-modern', 'aspen', 'modern-farmhouse', 'la-rebuild', 'desert-694', 'desert-1118']
export const HOMES: HomeSpec[] = [woodland, ...found.filter((h) => h.id !== woodland.id)]
  .filter((h, i, a) => a.findIndex((x) => x.id === h.id) === i)
  .sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99))
  .map(registerInteriorPackages)

/** the home, or this device's edited version of it */
export function homeById(id: string): HomeSpec {
  if (isCustomHome(id)) {
    const saved = getOverride(id)
    if (saved?.id === id && saved.levels?.length && saved.views?.length) return saved
  }
  const base = HOMES.find((h) => h.id === id) ?? HOMES[0]
  return getShippedOverride(base) ?? base
}
