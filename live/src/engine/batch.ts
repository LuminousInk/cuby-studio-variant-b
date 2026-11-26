import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// ---------------------------------------------------------------------------------------------
// Static-mesh batching.
//
// Furniture is generated as many small meshes (one per material per item) so a furnished house costs
// hundreds of draw calls. `batchByCluster` flattens every mergeable mesh into one merged mesh per
// (cluster, material) pair. Clusters are spatial buckets chosen by the caller (a room, a plot cell,
// a level ...) so that culling still has something to work with.
//
// Mergeable = plain THREE.Mesh, single material, all attributes plain non-normalized Float32 buffers.
// Anything else (instanced, skinned, quantized glTF geometry, multi-material) is kept intact and simply
// re-parented, keeping its world transform.
//
// The result replaces `root` (it carries root's children in root's local space and is named like root).
// ---------------------------------------------------------------------------------------------

type AnyAttr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute

function canMerge(mesh: THREE.Mesh): boolean {
  if ((mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return false
  if (!mesh.material || Array.isArray(mesh.material)) return false
  const g = mesh.geometry
  if (!g || !g.getAttribute('position')) return false
  if (g.morphAttributes && Object.keys(g.morphAttributes).length > 0) return false
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as AnyAttr
    if ((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) return false
    const b = a as THREE.BufferAttribute
    if (b.normalized) return false
    if (!(b.array instanceof Float32Array)) return false
  }
  return true
}

/**
 * Clone a mergeable geometry, normalise its attribute set to exactly (position, normal, uv), make it
 * indexed, and bake `rel` (the mesh's world matrix relative to the batch root) into the vertices.
 * The source geometry is never mutated: it may be shared with the unbatched scene graph.
 */
function prepare(src: THREE.BufferGeometry, rel: THREE.Matrix4): THREE.BufferGeometry {
  const g = src.clone()
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
  }
  g.morphAttributes = {}
  g.clearGroups()

  const pos = g.getAttribute('position') as THREE.BufferAttribute
  if (!g.getAttribute('normal')) g.computeVertexNormals()
  const uv = g.getAttribute('uv') as AnyAttr | undefined
  // mergeGeometries needs every input to carry exactly the same attributes
  if (!uv || (uv as THREE.BufferAttribute).itemSize !== 2) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2))
  }
  if (!g.index) {
    const idx = new Uint32Array(pos.count)
    for (let i = 0; i < idx.length; i++) idx[i] = i
    g.setIndex(new THREE.Uint32BufferAttribute(idx, 1))
  }
  g.applyMatrix4(rel)
  return g
}

function mergedMesh(geo: THREE.BufferGeometry, mat: THREE.Material, cluster: string): THREE.Mesh {
  geo.computeBoundingSphere()
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = `${cluster}|${mat.name || mat.type}`
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/**
 * Merge static meshes under `root` into one mesh per (cluster, material).
 * `clusterOf` receives the mesh's world bounding-box centre (a reused vector — copy it if you keep it).
 */
export function batchByCluster(root: THREE.Object3D, clusterOf: (worldPos: THREE.Vector3) => string): THREE.Group {
  root.updateMatrixWorld(true)
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert()

  // snapshot world matrices first: re-parenting below must not invalidate later lookups
  const mergeables: { mesh: THREE.Mesh; world: THREE.Matrix4 }[] = []
  const kept: { mesh: THREE.Mesh; world: THREE.Matrix4 }[] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const entry = { mesh, world: mesh.matrixWorld.clone() }
    if (canMerge(mesh)) mergeables.push(entry)
    else kept.push(entry)
  })

  const clusters = new Map<string, Map<THREE.Material, THREE.BufferGeometry[]>>()
  const box = new THREE.Box3()
  const centre = new THREE.Vector3()
  const rel = new THREE.Matrix4()
  for (const { mesh, world } of mergeables) {
    const g = mesh.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    box.copy(g.boundingBox!).applyMatrix4(world)
    box.getCenter(centre)
    const key = clusterOf(centre)
    rel.copy(rootInv).multiply(world)
    let byMat = clusters.get(key)
    if (!byMat) { byMat = new Map(); clusters.set(key, byMat) }
    const mat = mesh.material as THREE.Material
    const list = byMat.get(mat) ?? []
    list.push(prepare(g, rel))
    byMat.set(mat, list)
  }

  const out = new THREE.Group()
  out.name = root.name
  for (const [cluster, byMat] of clusters) {
    for (const [mat, geos] of byMat) {
      if (geos.length === 0) continue
      if (geos.length === 1) { out.add(mergedMesh(geos[0], mat, cluster)); continue }
      const merged = mergeGeometries(geos, false)
      if (!merged) {
        // unexpected layout mismatch: keep the pieces rather than lose geometry
        console.warn('batchByCluster: merge failed for', mat.name || mat.type)
        for (const geo of geos) out.add(mergedMesh(geo, mat, cluster))
        continue
      }
      for (const geo of geos) geo.dispose()
      out.add(mergedMesh(merged, mat, cluster))
    }
  }

  // non-mergeable meshes keep their own look, flattened under the result with their world transform
  for (const { mesh, world } of kept) {
    mesh.removeFromParent()
    rel.copy(rootInv).multiply(world)
    rel.decompose(mesh.position, mesh.quaternion, mesh.scale)
    mesh.updateMatrix()
    out.add(mesh)
  }

  out.updateMatrixWorld(true)
  return out
}
