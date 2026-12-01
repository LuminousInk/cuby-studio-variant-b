import * as THREE from 'three'
import { num } from './kit'
import type { FurnitureItem } from '../model/spec'

export interface Hearth {
  origin: THREE.Vector3
  heading: number
  width: number
  height: number
  depth: number
  open: boolean
}

/** Locate the burner after the furniture has been fitted and snapped. */
export function placedHearth(item: FurnitureItem, object: THREE.Object3D, bounds: THREE.Box3): Hearth | undefined {
  if (item.imported) return
  const key = object.name
  const ring = key === 'od_stone_fire_ring'
  const table = key === 'od_cast_fire_table'
  const wide = key === 'dc_hearth_limestone'
  const packed = wide || key === 'dc_hearth_smoked_stone'
  if (item.type !== 'fireplace' && !ring && !table && !packed) return

  let width = 1.10, height = item.p?.enclosedBurner ? 0.17 : 0.30, depth = 0.075
  let y = 0.469, z = -0.020
  if (packed) {
    // The decor pack records the recessed card's centre and size in the normalised asset.
    const size = bounds.getSize(new THREE.Vector3())
    width = (wide ? 1.0648 : 0.7744) * size.x / (wide ? 2.27 : 1.88)
    height = 0.38 * size.y / (wide ? 1.34 : 1.24)
    depth = 0.15 * size.z / 0.64
    y = bounds.min.y + 0.20 * size.y / (wide ? 1.34 : 1.24)
    z = (bounds.max.z + bounds.min.z) / 2 - 0.122 * size.z / 0.64
  } else if (ring || table) {
    const size = bounds.getSize(new THREE.Vector3())
    width = size.x * (ring ? 0.47 : 0.49)
    depth = size.z * (ring ? 0.46 : 0.29)
    height = Math.min(0.48, width * 0.68)
    y = bounds.min.y + size.y * (ring ? 0.46 : 0.91)
    z = (bounds.max.z + bounds.min.z) / 2 - (table ? 0.015 : 0)
  } else {
    width = Math.min(width, num(item.p ?? {}, 'len', 2.4) - 0.28)
  }
  return {
    origin: object.localToWorld(new THREE.Vector3(0, y, z)),
    heading: THREE.MathUtils.degToRad(item.rot ?? 0),
    width, height, depth, open: ring || table,
  }
}
