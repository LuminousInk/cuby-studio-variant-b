# furniture-batching iter 2 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":19302,"output_tokens":10128,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0089721,"allowance":0.00538326,"tokens":{"input":19302,"output":10128,"reasoning":6065,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/engine/batch.ts ===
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

=== END FILE ===

=== FILE: src/furniture/catalog.ts ===
import * as THREE from 'three'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import type { MaterialLibrary } from '../engine/materials'
import type { BuiltHome } from '../builder/buildHome'
import type { GroundFn } from '../landscape/terrain'
import type { FurnMats, Generator, Params } from './kit'
import { loadModel } from '../engine/models'
import { batchByCluster } from '../engine/batch'
import { pointInPoly } from '../builder/geo'
import { roomCeilingAt } from '../builder/rooms'

// Every procedural module in ./procedural exports `makeXxx(p, m)` generators; they are discovered here,
// so new modules (written by the worker models or by hand) plug in without touching this file.
const modules = import.meta.glob('./procedural/*.ts', { eager: true }) as Record<string, Record<string, unknown>>
const generators = new Map<string, Generator>()
for (const mod of Object.values(modules)) {
  for (const [name, fn] of Object.entries(mod)) {
    if (name.startsWith('make') && typeof fn === 'function') {
      const key = name.slice(4, 5).toLowerCase() + name.slice(5) // makeOutdoorSofa -> outdoorSofa
      generators.set(key, fn as Generator)
    }
  }
}

export function furnitureTypes(): string[] { return [...generators.keys()].sort() }

export interface CatalogEntry { type: string; label: string; group: 'Living' | 'Kitchen' | 'Dining' | 'Bedroom' | 'Bath' | 'Outdoor' | 'Decor' | 'Lighting'; p?: Params }

/** what the editor offers in its "add furniture" palette */
export const CATALOG: CatalogEntry[] = [
  { type: 'sofa', label: 'Sofa', group: 'Living' }, { type: 'armchair', label: 'Armchair', group: 'Living' },
  { type: 'model:lounge_chair', label: 'Lounge chair', group: 'Living' }, { type: 'coffeeTable', label: 'Coffee table', group: 'Living' },
  { type: 'mediaConsole', label: 'Media console + TV', group: 'Living', p: { tv: true } }, { type: 'rug', label: 'Rug', group: 'Living' },
  { type: 'fireplace', label: 'Fireplace', group: 'Living' }, { type: 'shelving', label: 'Bookcase', group: 'Living' },
  { type: 'kitchenRun', label: 'Kitchen run', group: 'Kitchen' }, { type: 'island', label: 'Island', group: 'Kitchen' }, { type: 'barStool', label: 'Counter stool', group: 'Kitchen' },
  { type: 'diningSet', label: 'Dining set', group: 'Dining' }, { type: 'diningTable', label: 'Dining table', group: 'Dining' }, { type: 'diningChair', label: 'Dining chair', group: 'Dining' },
  { type: 'bed', label: 'Bed', group: 'Bedroom', p: { size: 'queen' } }, { type: 'nightstand', label: 'Nightstand', group: 'Bedroom' }, { type: 'dresser', label: 'Dresser', group: 'Bedroom' },
  { type: 'bench', label: 'Bench', group: 'Bedroom' }, { type: 'desk', label: 'Desk', group: 'Bedroom' }, { type: 'wardrobe', label: 'Wardrobe', group: 'Bedroom' },
  { type: 'vanity', label: 'Vanity', group: 'Bath' }, { type: 'toilet', label: 'Toilet', group: 'Bath' }, { type: 'tub', label: 'Freestanding tub', group: 'Bath' }, { type: 'shower', label: 'Shower', group: 'Bath' },
  { type: 'outdoorSofa', label: 'Outdoor sofa', group: 'Outdoor' }, { type: 'outdoorChair', label: 'Outdoor chair', group: 'Outdoor' },
  { type: 'outdoorCoffeeTable', label: 'Outdoor table', group: 'Outdoor' }, { type: 'planterUrn', label: 'Planter', group: 'Outdoor' },
  { type: 'plantPot', label: 'Indoor plant', group: 'Decor' }, { type: 'art', label: 'Artwork', group: 'Decor' }, { type: 'vase', label: 'Vase', group: 'Decor' },
  { type: 'floorLamp', label: 'Floor lamp', group: 'Lighting' }, { type: 'tableLamp', label: 'Table lamp', group: 'Lighting' }, { type: 'pendant', label: 'Pendant', group: 'Lighting' },
]

export function makeItem(type: string, p: Params, m: FurnMats): THREE.Group | null {
  const g = generators.get(type)
  if (!g) return null
  try { return g(p, m) } catch (e) { console.warn('furniture generator failed', type, e); return null }
}

/** floor height for an item: room floor, platform top or terrain */
export function baseHeight(spec: HomeSpec, home: BuiltHome, ground: GroundFn, x: number, z: number, levelId?: string): number {
  const level = spec.levels.find((l) => l.id === levelId) ?? spec.levels[0]
  for (const r of home.rooms) if (r.level === level.id && pointInPoly(x, z, r.poly)) return r.floorY
  let best: number | null = null
  for (const p of spec.platforms ?? []) if (pointInPoly(x, z, p.poly)) best = Math.max(best ?? -1e9, p.top)
  return best ?? ground(x, z)
}

export async function placeFurniture(
  spec: HomeSpec, lib: MaterialLibrary, home: BuiltHome, ground: GroundFn,
  opts: { batch?: boolean } = {},
): Promise<THREE.Group> {
  const root = new THREE.Group()
  root.name = 'furniture'
  const m = lib.furn()
  const jobs: Promise<void>[] = []
  for (const it of spec.furniture ?? []) jobs.push(placeOne(it, spec, home, ground, m).then((o) => { if (o) root.add(o) }))
  await Promise.all(jobs)
  if (opts.batch === false) return root
  // One merged mesh per (level, material) indoors, per plot cell outdoors. Room-level granularity was
  // tried first but a furnished house still cost ~100 draw calls that way; the house shell itself is
  // merged globally per material by GeoBuilder, so furniture follows the same granularity.
  const batched = batchByCluster(root, (p) => {
    for (const r of home.rooms) if (pointInPoly(p.x, p.z, r.poly)) return `in:${r.level}`
    return `out:${Math.floor(p.x / 24)},${Math.floor(p.z / 24)}`
  })
  batched.name = 'furniture'
  return batched
}

export async function placeOne(it: FurnitureItem, spec: HomeSpec, home: BuiltHome, ground: GroundFn, m: FurnMats): Promise<THREE.Object3D | null> {
  let obj: THREE.Object3D | null = null
  if (it.type.startsWith('model:')) {
    try {
      const src = await loadModel(it.type.slice(6))
      obj = src.clone(true)
    } catch { obj = null }
  } else obj = makeItem(it.type, it.p ?? {}, m)
  if (!obj) return null
  const level = spec.levels.find((l) => l.id === it.level) ?? spec.levels[0]
  let y: number
  if (it.y === 'ceiling') {
    const room = level.rooms.find((r) => pointInPoly(it.x, it.z, r.poly.map((id) => level.corners[id])))
    y = room ? roomCeilingAt(level, room, spec.roofs, it.x, it.z) : level.elevation + level.ceiling
  } else y = it.y ?? baseHeight(spec, home, ground, it.x, it.z, it.level)
  const holder = new THREE.Group()
  holder.name = `item:${it.id}`
  holder.userData.item = it.id
  holder.position.set(it.x, y, it.z)
  holder.rotation.y = THREE.MathUtils.degToRad(it.rot ?? 0)
  holder.add(obj)
  obj.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true } })
  return holder
}

=== END FILE ===

=== FILE: src/engine/batch.test.ts ===
import '../test/domStub'
import { describe, expect, it } from 'vitest'
import { FIXTURE_HOMES } from '../test/fixtures'
import { MaterialLibrary } from '../engine/materials'
import { buildHome } from '../builder/buildHome'
import { placeFurniture } from '../furniture/catalog'
import { stats } from '../test/golden'

describe('furniture batching', () => {
  it('keeps per-material triangles and bounds while cutting draw calls', async () => {
    const spec = FIXTURE_HOMES[0]
    const ground = () => 0
    const lib = new MaterialLibrary()
    const home = buildHome(spec, lib, ground)

    // glTF models cannot be fetched under node: they are skipped in both runs, so the comparison holds
    const plain = stats(await placeFurniture(spec, lib, home, ground, { batch: false }))
    const batched = stats(await placeFurniture(spec, lib, home, ground))

    expect(Object.keys(batched.byMat)).toEqual(Object.keys(plain.byMat))
    for (const key of Object.keys(plain.byMat)) {
      expect(batched.byMat[key]!.tris, `triangles for material ${key}`).toBe(plain.byMat[key]!.tris)
    }

    expect(batched.bounds.length).toBe(plain.bounds.length)
    for (let i = 0; i < plain.bounds.length; i++) {
      expect(batched.bounds[i]!, `bounds[${i}]`).toBeCloseTo(plain.bounds[i]!, 2)
    }

    expect(batched.meshes).toBeLessThanOrEqual(Math.floor(plain.meshes * 0.4))
  })
})

=== END FILE ===