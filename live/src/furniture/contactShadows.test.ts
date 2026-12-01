import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { stairTreads } from '../builder/platforms'
import { furnitureContacts } from './contactShadows'
import type { ContactSurface, FloorFurniture } from './contactShadows'
import type { V2 } from '../model/spec'

function box(id: string, size: [number, number, number], floor: number, surfaces: ContactSurface[]): FloorFurniture {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size))
  mesh.position.y = size[1] / 2
  const holder = new THREE.Group().add(mesh)
  const bounds = new THREE.Box3().setFromObject(holder)
  holder.position.y = floor
  return { id, holder, bounds, surfaces, floor }
}

const outline = (left: number, right: number): V2[] => [[left, -1], [right, -1], [right, 1], [left, 1]]
const terrain = () => -2

describe('furniture contact batch', () => {
  it('clips floor patches at a platform edge and puts a second copy on the actual rug pile', () => {
    const surfaces = [{ outline: outline(-1, 0.26), y: 0, baked: true }]
    const bench = box('bench', [0.7, 0.5, 0.5], 0, surfaces)
    const rug = { ...box('rug', [0.5, 0.017, 0.5], 0, surfaces), rug: true, rugOutline: outline(-0.32, 0.18), bakedPile: true }
    const hidden = box('hidden', [0.5, 0.5, 0.5], 0, surfaces)
    hidden.holder.visible = false
    const batch = furnitureContacts([bench, rug, hidden], terrain)!
    const { position, opacity } = batch.geometry.attributes
    const [start, end] = batch.userData.contactRanges.get('bench')
    expect(batch.userData.contactRanges.has('hidden')).toBe(false)
    expect(batch.material.transparent).toBe(false)
    expect(batch.material.depthWrite).toBe(false)
    const ontoPile = []
    for (let i = start; i < end; i++) {
      if (position.getY(i) > 0.01) ontoPile.push(i)
      else expect(position.getX(i)).toBeLessThanOrEqual(0.26001)
    }
    expect(ontoPile.length).toBeGreaterThan(0)
    for (const i of ontoPile) {
      expect(position.getY(i)).toBeCloseTo(0.0184, 5)
      expect(position.getX(i)).toBeGreaterThanOrEqual(-0.32001)
      expect(position.getX(i)).toBeLessThanOrEqual(0.18001)
      expect(opacity.getY(i)).toBeGreaterThan(0)
    }
  })

  it('gives the supporting stair tread the tight core and the lower tread only a soft falloff', () => {
    const surfaces = stairTreads([0, 0], [0, 1], 1, 0.34, 0, false)
    const plant = box('plant', [0.28, 0.5, 0.28], 0.34, surfaces)
    plant.holder.position.z = 0.43
    const { geometry } = furnitureContacts([plant], terrain)!
    const { position, opacity } = geometry.attributes
    const strengths = { upper: 0, lower: 0 }
    for (let i = 0; i < position.count; i++) {
      const tread = position.getY(i) > 0.3 ? 'upper' : 'lower'
      strengths[tread] = Math.max(strengths[tread], opacity.getX(i))
    }
    expect(strengths.upper).toBeCloseTo(0.49)
    expect(strengths.lower).toBeGreaterThan(0)
    expect(strengths.lower).toBeLessThan(0.23)
  })
})
