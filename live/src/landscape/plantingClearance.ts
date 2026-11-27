import * as THREE from 'three'
import { pointInPoly } from '../builder/geo'
import type { V2 } from '../model/spec'

export type ClearsPlanting = (geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, margin?: number) => boolean

/** Test the transformed scan or canopy footprint against the actual exclusion polygon. */
export function plantingClearance(polygons: V2[][], roofHeight?: number): ClearsPlanting {
  const areas = polygons.map((poly) => ({
    poly,
    bounds: new THREE.Box2().setFromPoints(poly.map(([x, z]) => new THREE.Vector2(x, z))),
  }))
  const box = new THREE.Box3()
  const plan = new THREE.Box2()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const intersects = ({ poly, bounds }: (typeof areas)[number]) => bounds.intersectsBox(plan) &&
    (pointInPoly(plan.min.x, plan.min.y, poly) ||
      poly.some((p, i) => edgeIntersectsBox(p, poly[(i + 1) % poly.length], plan)))
  return (geometry, matrix, margin = 0.14) => {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    box.copy(geometry.boundingBox!).applyMatrix4(matrix)
    const top = roofHeight === undefined ? Infinity : roofHeight + margin
    if (box.min.y > top) return true
    plan.min.set(box.min.x - margin, box.min.z - margin)
    plan.max.set(box.max.x + margin, box.max.z + margin)
    const nearby = areas.filter(intersects)
    if (!nearby.length) return true
    if (roofHeight === undefined) return false

    // A canopy's combined box includes large gaps between branches. Check individual faces
    // at roof height and below before rejecting a specimen near the building.
    const position = geometry.getAttribute('position')
    const index = geometry.index
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrix)
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(matrix)
      if (Math.min(a.y, b.y, c.y) > top) continue
      plan.min.set(Math.min(a.x, b.x, c.x) - margin, Math.min(a.z, b.z, c.z) - margin)
      plan.max.set(Math.max(a.x, b.x, c.x) + margin, Math.max(a.z, b.z, c.z) + margin)
      if (nearby.some(intersects)) return false
    }
    return true
  }
}

function edgeIntersectsBox([ax, az]: V2, [bx, bz]: V2, box: THREE.Box2): boolean {
  let start = 0, end = 1
  for (const [a, b, min, max] of [[ax, bx, box.min.x, box.max.x], [az, bz, box.min.y, box.max.y]]) {
    if (a === b) {
      if (a < min || a > max) return false
      continue
    }
    const t0 = (min - a) / (b - a), t1 = (max - a) / (b - a)
    start = Math.max(start, Math.min(t0, t1))
    end = Math.min(end, Math.max(t0, t1))
    if (start > end) return false
  }
  return true
}
