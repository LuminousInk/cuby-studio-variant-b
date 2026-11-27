import { Box3, Mesh } from 'three'
import { makeItem } from '../furniture/catalog'
import type { FurnMats } from '../furniture/kit'
import type { FurnitureItem } from '../model/spec'
import type { ItemBounds } from '../model/lint'

import { footprintOf } from './footprints'

/** Asset-only items use their catalog footprint. Procedural pieces retain their local origin and extents. */
export function furnitureBounds(materials: FurnMats) {
  const items = new Map<string, ItemBounds>()
  return (it: FurnitureItem): ItemBounds => {
    const key = JSON.stringify([it.type, it.p ?? {}])
    const cached = items.get(key)
    if (cached) return cached
    const object = makeItem(it.type, it.p ?? {}, materials)
    const box = object ? new Box3().setFromObject(object) : null
    const [w, d] = footprintOf(it.type, it.p)
    const bounds: ItemBounds = box && !box.isEmpty()
      ? { min: box.min.toArray(), max: box.max.toArray() }
      : { min: [-w / 2, 0, -d / 2], max: [w / 2, 0.8, d / 2] }
    object?.traverse((node) => { if (node instanceof Mesh) node.geometry.dispose() })
    items.set(key, bounds)
    return bounds
  }
}
