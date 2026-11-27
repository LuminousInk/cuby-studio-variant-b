import '../test/domStub'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { instanceSpecimenTrees } from './specimenTrees'

const placements = Array.from({ length: 8 }, (_, i) => ({ x: i * 3, y: 0, z: 0, rot: i, scale: 1 }))
const species = ['oak', 'olive', 'stonePine', 'eucalyptus', 'jacaranda'] as const

function triangles(group: THREE.Group) {
  return group.children.reduce((total, object) => {
    const mesh = object as THREE.InstancedMesh
    return total + mesh.geometry.index!.count * mesh.count / 3
  }, 0)
}

describe('EZ-Tree landscape batches', () => {
  it.each(species)('instances four textured %s shapes with cutout foliage shadows', (name) => {
    const forest = instanceSpecimenTrees(name, placements, 'forest', false)

    expect(forest.children).toHaveLength(8)
    for (const object of forest.children) {
      const mesh = object as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
      expect(mesh.isInstancedMesh).toBe(true)
      expect(mesh.count).toBe(2)
      expect(mesh.geometry.boundingSphere!.radius).toBeGreaterThan(0)
      expect(mesh.castShadow).toBe(true)
      expect(mesh.material.map).toBeInstanceOf(THREE.Texture)
      if (mesh.name.includes(':leaves:')) {
        expect(mesh.material.alphaTest).toBeGreaterThan(0)
        expect(mesh.material.alphaToCoverage).toBe(false)
      }
    }
  })

  it('reuses seeded meshes and reduces triangles by detail level', () => {
    const high = instanceSpecimenTrees('stonePine', placements, 'specimen', true)
    const mobile = instanceSpecimenTrees('stonePine', placements, 'mobile', false)
    const forest = instanceSpecimenTrees('stonePine', placements, 'forest', false)
    const again = instanceSpecimenTrees('stonePine', placements, 'specimen', true)

    expect(triangles(forest)).toBeLessThan(triangles(mobile))
    expect(triangles(mobile)).toBeLessThan(triangles(high))
    high.children.forEach((object, i) => {
      const mesh = object as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
      expect(mesh.geometry).toBe((again.children[i] as THREE.InstancedMesh).geometry)
      if (mesh.name.includes(':leaves:')) expect(mesh.material.alphaToCoverage).toBe(true)
    })
  })
})
