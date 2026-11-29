import { Box3, Mesh } from 'three'
import { makeItem } from '../furniture/catalog'
import type { FurnMats } from '../furniture/kit'
import type { FurnitureItem } from '../model/spec'
import type { ItemBounds } from '../model/lint'

import { footprintOf } from './footprints'

/** Asset-only items use their catalog footprint. Procedural pieces retain their local origin and extents. */
export function furnitureBounds(materials: FurnMats) {
  const items = new Map<string, { bounds: ItemBounds; surfaces: Set<string> }>()
  const measure = (it: FurnitureItem) => {
    if (it.imported) {
      const [w, h, d] = it.imported.size
      const bounds: ItemBounds = { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] }
      return { bounds, surfaces: new Set<string>() }
    }
    const p = Object.fromEntries(Object.entries(it.p ?? {}).filter(([name, value]) =>
      name !== 'wallSnap' && !(name.endsWith('Finish') && typeof value === 'string')))
    const key = JSON.stringify([it.type, p])
    const cached = items.get(key)
    if (cached) return cached
    const object = makeItem(it.type, p, materials)
    const box = object ? new Box3().setFromObject(object) : null
    const [w, d] = footprintOf(it.type, it.p)
    const bounds: ItemBounds = box && !box.isEmpty()
      ? { min: box.min.toArray(), max: box.max.toArray() }
      : { min: [-w / 2, 0, -d / 2], max: [w / 2, 0.8, d / 2] }
    const surfaces = new Set<string>()
    object?.traverse((node) => {
      if (!(node instanceof Mesh)) return
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) surfaces.add(mat.name)
      node.geometry.dispose()
    })
    const info = { bounds, surfaces }
    items.set(key, info)
    return info
  }
  return Object.assign((it: FurnitureItem) => measure(it).bounds, { surfaces: (it: FurnitureItem) => measure(it).surfaces })
}
