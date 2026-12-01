import * as THREE from 'three'
import type { FurnitureItem } from '../model/spec'
import { footprintOf } from '../editor/footprints'

/** Fit the directly placed lounge chair to its authored plan footprint. */
export function modelPlacement(item: FurnitureItem, bounds: THREE.Box3): THREE.Matrix4 | null {
  if (bounds.isEmpty()) return null
  if (item.type === 'model:aircon') return new THREE.Matrix4().makeTranslation(0, -bounds.min.y, 0)
  if (item.type !== 'model:lounge_chair') return null
  const [width, depth] = footprintOf(item.type, item.p)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const sx = width / size.x, sz = depth / size.z
  const sy = Math.min(sx, sz)
  return new THREE.Matrix4().makeScale(sx, sy, sz)
    .setPosition(-center.x * sx, -bounds.min.y * sy, -center.z * sz)
}
