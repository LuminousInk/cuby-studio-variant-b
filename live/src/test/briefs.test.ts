import './domStub'
import * as THREE from 'three'
import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { HOMES } from '../model/homes'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'
import { MaterialLibrary } from '../engine/materials'
import { makeItem, furnitureTypes } from './lintHarness'
import { brief } from './brief'

// Writes the briefs the layout workers read: furniture sizes (from the real generators) and, per home,
// rooms / walls / openings / furniture in world coordinates plus the current lint violations.
const f = (v: number) => (Math.round(v * 100) / 100).toFixed(2)
const mats = new MaterialLibrary().furn()
function box(type: string, p: Record<string, unknown> = {}): THREE.Box3 | null {
  if (type.startsWith('model:')) return null
  const o = makeItem(type, p as never, mats)
  return o ? new THREE.Box3().setFromObject(o) : null
}

it('writes briefs', () => {
  const homes = HOMES.filter((home) => !hasLaInteriors(home))
  // ---- furniture sizes
  const used = new Map<string, Record<string, unknown>>()
  for (const t of furnitureTypes()) used.set(`${t}|{}`, {})
  for (const h of homes) for (const it of h.furniture ?? []) used.set(`${it.type}|${JSON.stringify(it.p ?? {})}`, it.p ?? {})
  const rows = [...used.entries()].sort().map(([k, p]) => {
    const [type] = k.split('|')
    const b = box(type, p)
    if (!b) return `| ${type} | ${JSON.stringify(p)} | (model) see footprints | | | |`
    return `| ${type} | ${JSON.stringify(p)} | ${f(b.max.x - b.min.x)} | ${f(b.max.z - b.min.z)} | ${f(b.max.y - b.min.y)} | x ${f(b.min.x)}..${f(b.max.x)}, z ${f(b.min.z)}..${f(b.max.z)}, y ${f(b.min.y)}..${f(b.max.y)} |`
  })
  writeFileSync('docs/furniture-sizes.md', [
    '# Furniture sizes (measured from the real generators)',
    '',
    'Local axes: the item faces **+z** (its front: seat front, drawer fronts, bed foot, art face). `rot` (degrees) turns it about Y:',
    'rot 0 → front faces +z, rot 90 → front faces +x, rot 180 → -z, rot -90 (=270) → -x. A local point (lx, lz) lands at',
    'world (x + lx·cos θ + lz·sin θ, z − lx·sin θ + lz·cos θ). The item origin is (x, z); `y` is the ABSOLUTE world height of the',
    'origin (omit it for floor items — they sit on the floor / platform automatically). Art: origin at its bottom-centre, back',
    'at local z ≈ min z (put the back on the wall face and face into the room). Ceiling items use y: "ceiling".',
    'Wall-hung art/mirrors: centre ≈ floor + 1.5 m; bottom ≥ floor + 0.9 m; never across a door/window span.',
    'Tabletop items (tableLamp, vase, books, potted plants on furniture): y = the supporting item\'s top (floor + its height).',
    'kitchenRun p.uppers: "shelves" (default) | "cabinets" | "none" (use "none" when the run sits under a window). vanity p.mirror: false',
    'removes the mirror + sconces (use under a window).',
    '',
    '| type | params | width (x) | depth (z) | height | local bounds |',
    '|---|---|---|---|---|---|',
    ...rows,
  ].join('\n'))

  // ---- per-home layout briefs
  for (const h of homes) writeFileSync(`docs/layout/${h.id}.md`, brief(h))
}, 60000)
