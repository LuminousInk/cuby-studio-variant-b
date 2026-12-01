import * as THREE from 'three'
import { InstancedMesh2 } from '@three.ez/instanced-mesh'

// Each batch owns its instance-index attribute while sharing the immutable model attributes.
export function instanceGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(source.index)
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
  geometry.setDrawRange(source.drawRange.start, source.drawRange.count)
  geometry.boundingBox = source.boundingBox
  geometry.boundingSphere = source.boundingSphere
  return geometry
}

export function createInstanceBatch(
  geometry: THREE.BufferGeometry, material: THREE.Material, count: number, renderer: THREE.WebGLRenderer,
): InstancedMesh2 {
  const mesh = new InstancedMesh2(instanceGeometry(geometry), material, { capacity: count, renderer })
  mesh.addInstances(count)
  releaseInstanceIndex(mesh, renderer)
  return mesh
}

/** This buffer is allocated before Three sees the geometry. Dispose it even on a canceled load. */
export function releaseInstanceIndex(mesh: InstancedMesh2, renderer: THREE.WebGLRenderer): void {
  const gl = renderer.getContext()
  mesh.geometry.addEventListener('dispose', () => gl.deleteBuffer(mesh.instanceIndex.buffer))
}

export function isInstanceBatch(object: THREE.Object3D | null): object is InstancedMesh2 {
  return (object as InstancedMesh2 | null)?.isInstancedMesh2 === true
}

// The path tracer and glTF exporter read ordinary geometry, independent of the last raster camera's culling.
export function expandInstanceBatch(batch: InstancedMesh2): THREE.Group {
  const group = new THREE.Group()
  group.name = batch.name
  group.matrix.copy(batch.matrix)
  group.matrixAutoUpdate = false
  const geometry = instanceGeometry(batch.geometry)
  geometry.deleteAttribute('instanceIndex')
  for (let i = 0; i < batch.instancesCount; i++) {
    const mesh = new THREE.Mesh(geometry, batch.material)
    mesh.castShadow = batch.castShadow
    mesh.receiveShadow = batch.receiveShadow
    batch.getMatrixAt(i, mesh.matrix)
    mesh.matrixAutoUpdate = false
    group.add(mesh)
  }
  return group
}
