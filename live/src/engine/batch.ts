import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createInstanceBatch, instanceGeometry, isInstanceBatch, releaseInstanceIndex } from './instances'
import { furnitureLod } from './models'
import { floatGeometry } from './geometry'
import type { LevelSpec } from '../model/spec'
import type { WallFrame } from '../builder/walls'
import type { InstancedMesh2 } from '@three.ez/instanced-mesh'
import { FLOOR_KEY } from '../builder/rooms'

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

function canMerge(mesh: THREE.Mesh, decode: boolean): boolean {
  if ((mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return false
  if (mesh.userData.lightmapLevel !== undefined || !mesh.material || Array.isArray(mesh.material)) return false
  const g = mesh.geometry
  if (!g || !g.getAttribute('position')) return false
  if (g.morphAttributes && Object.keys(g.morphAttributes).length > 0) return false
  if (decode) return true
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
function prepare(src: THREE.BufferGeometry, rel: THREE.Matrix4, preserveAttributes: boolean): THREE.BufferGeometry {
  const g = src.clone()
  for (const name of Object.keys(g.attributes)) {
    if (!preserveAttributes && name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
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
  const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i)
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.applyMatrix4(rel)
  return g
}

function mergedMesh(geo: THREE.BufferGeometry, mat: THREE.Material, cluster: string, castShadow: boolean, receiveShadow: boolean): THREE.Mesh {
  geo.computeBoundingSphere()
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = `${cluster}|${mat.name || mat.type}`
  mesh.userData.ownsBatchGeometry = true
  mesh.castShadow = castShadow
  mesh.receiveShadow = receiveShadow
  return mesh
}

/**
 * Merge static meshes under `root` into one mesh per (cluster, material).
 * `clusterOf` receives the source mesh and its world bounding-box centre (a reused vector).
 */
const cabinetRanges = new WeakMap<THREE.Object3D, { end: number; item: string }[]>()
const cabinetInstances = new WeakMap<THREE.Object3D, (string | undefined)[]>()

export function cabinetAt(hit: THREE.Intersection): string | undefined {
  if (hit.instanceId !== undefined) return cabinetInstances.get(hit.object)?.[hit.instanceId]
  if (hit.faceIndex == null) return
  const index = hit.faceIndex * 3
  return hit.object.userData.cabinetItem ?? cabinetRanges.get(hit.object)?.find(({ end }) => index < end)?.item
}

interface BatchOptions {
  decodeAssets?: boolean
  renderer?: THREE.WebGLRenderer
  keepPartBounds?: boolean
  instanceBVH?: boolean
  phoneLod?: boolean
  /** Merge palette-mapped pieces by material unless they can use a phone LOD as instances. */
  mergeSharedFinishes?: boolean
}
type Entry = { mesh: THREE.Mesh; world: THREE.Matrix4 }
type DrawRange = { start: number; count: number }
type BatchPart = { bounds: THREE.Box3; start: number; end: number }
const levelRanges = new WeakMap<THREE.Object3D, Map<string, DrawRange>>()
const instanceLevels = new WeakMap<THREE.Object3D, (string | undefined)[]>()
const batchParts = new WeakMap<THREE.Mesh, BatchPart[]>()
const lodError = new WeakMap<InstancedMesh2, { error: number; radius: number }>()
const lodIndices = new WeakMap<THREE.BufferGeometry, THREE.BufferAttribute>()

/** Tighten the static shell and furniture draws for the live camera. The ordinary sphere test
 * can pass a long, narrow batch even when it is entirely outside the view. Within a merged draw
 * we can also skip offscreen ranges at either end without uploading a new index buffer. */
export class StaticBatchCuller {
  private readonly frustum = new THREE.Frustum()
  private readonly projection = new THREE.Matrix4()
  private readonly box = new THREE.Box3()
  private readonly hidden: THREE.Mesh[] = []
  private readonly trimmed: { geometry: THREE.BufferGeometry; start: number; count: number }[] = []
  private readonly instances: { mesh: InstancedMesh2; filter: InstancedMesh2['onFrustumEnter'] }[] = []
  private readonly instanceMatrix = new THREE.Matrix4()

  cull(camera: THREE.Camera, ...roots: (THREE.Object3D | null | undefined)[]): void {
    this.setFrustum(camera)
    for (const root of roots) this.cullRoot(root)
  }

  cullFurniture(camera: THREE.Camera, root: THREE.Object3D | null, walls: WallOcclusion): void {
    this.setFrustum(camera)
    this.cullRoot(root, walls)
  }

  cullThroughWalls(camera: THREE.Camera, walls: WallOcclusion, pixelScale: number, ...roots: (THREE.Object3D | null | undefined)[]): void {
    this.setFrustum(camera)
    for (const root of roots) this.cullRoot(root, walls, camera, pixelScale)
  }

  private setFrustum(camera: THREE.Camera): void {
    camera.updateMatrixWorld()
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projection, camera.coordinateSystem)
  }

  private cullRoot(root: THREE.Object3D | null | undefined, walls?: WallOcclusion, camera?: THREE.Camera, pixelScale = 0): void {
    const visible = (bounds: THREE.Box3, world: THREE.Matrix4) => {
      const box = this.box.copy(bounds).applyMatrix4(world)
      return this.frustum.intersectsBox(box) && !walls?.occludes(box)
    }
    root?.traverseVisible((object) => {
      if (camera && isInstanceBatch(object) && !isInstanceBatch(object.parent)) {
        const { geometry, matrixWorld, onFrustumEnter: filter } = object
        const lod = lodError.get(object)
        if (lod) object.updateLOD(1, pixelScale ? lod.radius + pixelScale * lod.error : Infinity)
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        const bounds = geometry.boundingBox!
        // Vegetation has vertex wind beyond the static bounds.
        this.instances.push({ mesh: object, filter })
        object.onFrustumEnter = (index, eye, lodEye, lod) => {
          if (filter && !filter(index, eye, lodEye, lod)) return false
          if (eye !== camera) return true
          object.getMatrixAt(index, this.instanceMatrix)
          this.instanceMatrix.premultiply(matrixWorld)
          return !walls?.occludes(this.box.copy(bounds).applyMatrix4(this.instanceMatrix).expandByScalar(0.3))
        }
        return
      }
      if (!(object instanceof THREE.Mesh) || !object.frustumCulled ||
          (object as THREE.InstancedMesh).isInstancedMesh || (object as THREE.BatchedMesh).isBatchedMesh ||
          (object as THREE.SkinnedMesh).isSkinnedMesh || object.morphTargetInfluences) return
      if (!(object.material instanceof THREE.MeshStandardMaterial) || object.material.displacementMap) return
      const { geometry, matrixWorld } = object
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      if (!visible(geometry.boundingBox!, matrixWorld)) {
        this.hide(object)
        return
      }
      const parts = batchParts.get(object)
      if (!parts) return
      const first = parts.findIndex(({ bounds }) => visible(bounds, matrixWorld))
      if (first < 0) {
        this.hide(object)
        return
      }
      let last = parts.length - 1
      while (last > first && !visible(parts[last].bounds, matrixWorld)) last--
      const { start, count } = geometry.drawRange
      const a = Math.max(start, parts[first].start)
      const b = Math.min(start + count, parts[last].end)
      if (b <= a) this.hide(object)
      else if (first > 0 || last < parts.length - 1) {
        this.trimmed.push({ geometry, start, count })
        geometry.setDrawRange(a, b - a)
      }
    })
  }

  private hide(mesh: THREE.Mesh): void {
    mesh.visible = false
    this.hidden.push(mesh)
  }

  restore(): void {
    for (const mesh of this.hidden) mesh.visible = true
    for (const { geometry, start, count } of this.trimmed) geometry.setDrawRange(start, count)
    for (const { mesh, filter } of this.instances) {
      mesh.onFrustumEnter = filter
      if (lodError.has(mesh)) mesh.updateLOD(1, Infinity)
    }
    this.hidden.length = 0
    this.trimmed.length = 0
    this.instances.length = 0
  }
}

/** Cull only bounds fully hidden by a solid wall panel or floor triangle. */
export class WallOcclusion {
  private levels?: LevelSpec[]
  private frames?: Map<string, WallFrame[]>
  private panels: THREE.Vector3[][] = []
  private floors: THREE.Vector3[][] = []
  private volumes: THREE.Plane[][] = []
  private readonly eye = new THREE.Vector3(Infinity, Infinity, Infinity)
  private readonly corner = new THREE.Vector3()

  update(levels: LevelSpec[], eye: THREE.Vector3): void {
    if (this.levels !== levels) {
      this.levels = levels
      this.frames = undefined
      this.panels = []
      this.floors = []
      for (const level of levels) {
        const floor = level.elevation
        const ceiling = floor + Math.min(level.ceiling, ...level.rooms.map((room) => room.ceilingHeight ?? level.ceiling)) - 0.12
        for (const wall of level.walls) {
          const a = level.corners[wall.a], b = level.corners[wall.b]
          if (!a || !b) continue
          const dx = b[0] - a[0], dz = b[1] - a[1]
          const length = Math.hypot(dx, dz)
          if (length < 0.12) continue
          const openings = [...wall.openings ?? []].sort((first, next) => first.at - next.at)
          const point = (distance: number, y: number) => new THREE.Vector3(a[0] + dx * distance / length, y, a[1] + dz * distance / length)
          let start = 0.055
          for (const opening of openings) {
            const end = opening.at - opening.width / 2 - 0.04
            if (end > start + 0.08) this.panels.push([point(start, floor), point(end, floor), point(end, ceiling), point(start, ceiling)])
            start = Math.max(start, opening.at + opening.width / 2 + 0.04)
          }
          const end = length - 0.055
          if (end > start + 0.08) this.panels.push([point(start, floor), point(end, floor), point(end, ceiling), point(start, ceiling)])
        }
      }
      this.eye.set(Infinity, Infinity, Infinity)
    }
    this.updateEye(eye)
  }

  updateFrames(frames: Map<string, WallFrame[]>, eye: THREE.Vector3, base?: THREE.Object3D): void {
    if (this.frames !== frames) {
      this.frames = frames
      this.levels = undefined
      this.panels = []
      for (const level of frames.values()) for (const frame of level) this.addWallPanels(frame)
      this.floors = []
      this.addFloors(base)
      this.eye.setScalar(Infinity)
    }
    this.updateEye(eye)
  }

  clear(): void {
    this.levels = undefined
    this.frames = undefined
    this.panels = []
    this.floors = []
    this.volumes = []
  }

  private addFloors(base?: THREE.Object3D): void {
    const keys = new Set(Object.values(FLOOR_KEY))
    base?.traverseVisible((object) => {
      if (!(object instanceof THREE.Mesh) || !keys.has(object.userData.matKey)) return
      const { geometry, matrixWorld } = object
      const index = geometry.index
      const positions = geometry.getAttribute('position')
      if (!index) return
      const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(positions, index.getX(i)).applyMatrix4(matrixWorld)
      for (let i = 0; i < index.count; i += 3) {
        const triangle = [vertex(i), vertex(i + 1), vertex(i + 2)]
        const [a, b, c] = triangle
        // Use the built faces so stair wells and other holes remain clear.
        if (Math.abs(a.y - b.y) > 0.001 || Math.abs(a.y - c.y) > 0.001) continue
        if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0.001) this.floors.push(triangle)
      }
    })
  }

  private addWallPanels(frame: WallFrame): void {
    const { a, dir, len, left, right, bottom, topAt, kinks, wall } = frame
    const along = (p: readonly number[]) => (p[0] - a[0]) * dir[0] + (p[1] - a[1]) * dir[1]
    const start = Math.max(0, along(left[0]), along(right[0])) + 0.012
    const end = Math.min(len, along(left[1]), along(right[1])) - 0.012
    if (end <= start) return
    const openings = (wall.openings ?? []).map(({ at, width, sill, head }) => ({
      start: at - width / 2 - 0.012,
      end: at + width / 2 + 0.012,
      bottom: bottom + sill - 0.012,
      top: bottom + head + 0.012,
    })).sort((a, b) => a.bottom - b.bottom)
    const edges = [start, end, ...kinks, ...openings.flatMap((opening) => [opening.start, opening.end])]
      .filter((s) => s >= start && s <= end).sort((a, b) => a - b)
    const point = (s: number, y: number) => new THREE.Vector3(a[0] + dir[0] * s, y, a[1] + dir[1] * s)
    for (let i = 1; i < edges.length; i++) {
      const lo = edges[i - 1], hi = edges[i]
      if (hi - lo < 0.01) continue
      const top = Math.min(topAt(lo), topAt(hi)) - 0.015
      const add = (y: number, height: number) => {
        if (height > y + 0.01) this.panels.push([point(lo, y), point(hi, y), point(hi, height), point(lo, height)])
      }
      let y = bottom + 0.015
      for (const opening of openings) {
        if (opening.start >= hi || opening.end <= lo) continue
        add(y, Math.min(top, opening.bottom))
        y = Math.max(y, opening.top)
      }
      add(y, top)
    }
  }

  private updateEye(eye: THREE.Vector3): void {
    if (this.eye.equals(eye)) return
    this.eye.copy(eye)
    this.volumes = [...this.panels, ...this.floors.filter(([point]) => eye.y > point.y + 0.20)].flatMap((panel) => {
      const blocker = new THREE.Plane().setFromCoplanarPoints(panel[0], panel[1], panel[2])
      const side = blocker.distanceToPoint(eye)
      if (Math.abs(side) < 0.20) return []
      if (side > 0) blocker.negate()
      const center = panel.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(1 / panel.length)
      const borders = panel.map((point, i) => {
        const plane = new THREE.Plane().setFromCoplanarPoints(eye, point, panel[(i + 1) % panel.length])
        return plane.distanceToPoint(center) < 0 ? plane.negate() : plane
      })
      return [[blocker, ...borders]]
    })
  }

  occludes(box: THREE.Box3): boolean {
    return this.volumes.some((planes) => planes.every((plane) => {
      const n = plane.normal
      this.corner.set(n.x < 0 ? box.max.x : box.min.x, n.y < 0 ? box.max.y : box.min.y, n.z < 0 ? box.max.z : box.min.z)
      return plane.distanceToPoint(this.corner) > 0.002
    }))
  }
}

function planLevel(mesh: THREE.Mesh): string | undefined {
  return mesh.userData.planLevel
}

export function setBatchLevel(object: THREE.Object3D, level?: string): boolean {
  const levels = instanceLevels.get(object)
  if (levels && isInstanceBatch(object)) {
    let anyVisible = false
    levels.forEach((owner, index) => {
      const visible = level === undefined || owner === level
      object.setVisibilityAt(index, visible)
      anyVisible ||= visible
    })
    return anyVisible
  }
  const ranges = levelRanges.get(object)
  if (ranges) {
    const range = level === undefined ? undefined : ranges.get(level)
    const mesh = object as THREE.Mesh
    mesh.geometry.setDrawRange(range?.start ?? 0, level === undefined ? Infinity : range?.count ?? 0)
    return level === undefined || range !== undefined
  }
  return level === undefined || object.userData.planLevel === level
}

export function batchInstanceOnLevel(object: THREE.Object3D, index: number, level: string): boolean {
  const levels = instanceLevels.get(object)
  return !levels || levels[index] === level
}

// The path tracer reads full index buffers, so a Plan shot needs its own index slice.
export function batchGeometryOnLevel(mesh: THREE.Mesh, level: string): THREE.BufferGeometry {
  const range = levelRanges.get(mesh)?.get(level)
  if (!range) return mesh.geometry
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, attribute)
  geometry.setIndex(new THREE.BufferAttribute(mesh.geometry.index!.array.slice(range.start, range.start + range.count), 1))
  return geometry
}

export function batchByCluster(
  root: THREE.Object3D, clusterOf: (worldPos: THREE.Vector3, mesh: THREE.Mesh) => string, options: BatchOptions = {},
): THREE.Group {
  root.updateMatrixWorld(true)
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const mergeables: Entry[] = []
  const kept: Entry[] = []
  const repeated = new Map<string, Entry[]>()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const entry = { mesh, world: mesh.matrixWorld.clone() }
    const positiveTransform = entry.world.determinant() > 0
    const merge = positiveTransform && canMerge(mesh, options.decodeAssets ?? false)
    if (merge) mergeables.push(entry)
    else kept.push(entry)

    // Instance attributes can retain their original compressed layout. Decoding
    // and merging unrelated scans can make more off-camera furniture draw.
    if (!options.renderer || !positiveTransform || (!merge && !canMerge(mesh, true))) return
    const mat = mesh.material as THREE.Material
    const mergeSharedFinish = options.mergeSharedFinishes && mesh.userData.sharedFinish
    const hasPhoneLod = options.phoneLod && furnitureLod.has(mesh.geometry)
    if (mat.transparent || (mergeSharedFinish && !hasPhoneLod)) return
    const key = `${mesh.geometry.id}:${mat.id}:${mesh.castShadow}:${mesh.receiveShadow}`
    const entries = repeated.get(key) ?? []
    entries.push(entry)
    repeated.set(key, entries)
  })

  const out = new THREE.Group()
  out.name = root.name
  const instanced = new Set<Entry>()
  const rel = new THREE.Matrix4()
  if (options.renderer) {
    for (const entries of repeated.values()) {
      if (entries.length < 2) continue
      const { mesh } = entries[0]
      const batch = createInstanceBatch(mesh.geometry, mesh.material as THREE.Material, entries.length, options.renderer)
      batch.name = mesh.name || 'furniture instances'
      batch.castShadow = mesh.castShadow
      batch.receiveShadow = mesh.receiveShadow
      entries.forEach((entry, i) => {
        batch.setMatrixAt(i, rel.copy(rootInv).multiply(entry.world))
        instanced.add(entry)
      })
      const lod = options.phoneLod && furnitureLod.get(mesh.geometry)
      if (lod) {
        let index = lodIndices.get(mesh.geometry)
        if (!index) {
          const binary = atob(lod.index)
          const values = new Uint16Array(binary.length / 2)
          for (let i = 0; i < values.length; i++) values[i] = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8)
          index = new THREE.BufferAttribute(values, 1)
          lodIndices.set(mesh.geometry, index)
        }
        const geometry = instanceGeometry(mesh.geometry)
        geometry.setIndex(index)
        batch.addLOD(geometry, batch.material, Infinity)
        const lower = batch.LODinfo.render.levels[1].object
        lower.name = batch.name + ' (distance LOD)'
        lower.receiveShadow = batch.receiveShadow
        releaseInstanceIndex(lower, options.renderer)
        if (batch.castShadow) batch.addShadowLOD(batch.geometry)
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
        const scale = Math.max(...entries.map(({ world }) => world.getMaxScaleOnAxis()))
        lodError.set(batch, { error: lod.error * scale, radius: mesh.geometry.boundingSphere!.radius * scale })
      }
      const level = planLevel(mesh)
      if (mesh.userData.cabinetItem) cabinetInstances.set(batch, entries.map((entry) => entry.mesh.userData.cabinetItem))
      if (entries.every((entry) => planLevel(entry.mesh) === level)) {
        if (level !== undefined) batch.userData.planLevel = level
      } else {
        instanceLevels.set(batch, entries.map((entry) => planLevel(entry.mesh)))
      }
      batch.computeBoundingSphere()
      if (options.instanceBVH || entries.length >= 12) batch.computeBVH()
      out.add(batch)
    }
  }

  const clusters = new Map<string, {
    name: string; mat: THREE.Material; cast: boolean; receive: boolean;
    levels: Map<string | undefined, THREE.BufferGeometry[]>;
  }>()
  const cabinetOwners = new WeakMap<THREE.BufferGeometry, string>()
  const box = new THREE.Box3()
  const centre = new THREE.Vector3()
  for (const entry of mergeables) {
    if (instanced.has(entry)) continue
    const { mesh, world } = entry
    const g = mesh.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    box.copy(g.boundingBox!).applyMatrix4(world).getCenter(centre)
    const name = clusterOf(centre, mesh)
    const mat = mesh.material as THREE.Material
    const cast = mesh.castShadow, receive = mesh.receiveShadow
    const decoded = options.decodeAssets ? floatGeometry(g) : g
    const needsExtraAttributes = mat instanceof THREE.MeshStandardMaterial && (mat.vertexColors || !!mat.map?.channel)
    const prepared = prepare(decoded, rel.copy(rootInv).multiply(world), (!!options.decodeAssets && !mesh.userData.sharedFinish) || needsExtraAttributes)
    if (mesh.userData.cabinetItem) cabinetOwners.set(prepared, mesh.userData.cabinetItem)
    const layout = Object.keys(prepared.attributes).sort().map((k) => k + prepared.attributes[k].itemSize).join(',')
    const key = `${name}|${mat.id}|${cast}|${receive}|${layout}`
    let cluster = clusters.get(key)
    if (!cluster) {
      cluster = { name, mat, cast, receive, levels: new Map() }
      clusters.set(key, cluster)
    }
    const level = planLevel(mesh)
    const geometries = cluster.levels.get(level)
    if (geometries) geometries.push(prepared)
    else cluster.levels.set(level, [prepared])
  }

  for (const { name, mat, cast, receive, levels } of clusters.values()) {
    const geometries = [...levels.values()].flat()
    const merged = geometries.length > 1 ? mergeGeometries(geometries, false) : null
    if (merged) {
      const mesh = mergedMesh(merged, mat, name, cast, receive)
      if (geometries.some((geo) => cabinetOwners.has(geo))) {
        let end = 0
        cabinetRanges.set(mesh, geometries.map((geo) => ({ end: end += geo.index!.count, item: cabinetOwners.get(geo)! })))
      }
      if (options.keepPartBounds) {
        let start = 0
        const parts = geometries.map((geometry) => {
          geometry.computeBoundingBox()
          const end = start + geometry.index!.count
          const part = { bounds: geometry.boundingBox!, start, end }
          start = end
          return part
        })
        batchParts.set(mesh, parts)
      }
      if (levels.size === 1) {
        const level = levels.keys().next().value
        if (level !== undefined) mesh.userData.planLevel = level
      } else {
        let start = 0
        const ranges = new Map<string, DrawRange>()
        for (const [level, parts] of levels) {
          const count = parts.reduce((total, geo) => total + geo.index!.count, 0)
          if (level !== undefined) ranges.set(level, { start, count })
          start += count
        }
        levelRanges.set(mesh, ranges)
      }
      for (const geo of geometries) geo.dispose()
      out.add(mesh)
    } else {
      for (const [level, parts] of levels) {
        for (const geo of parts) {
          const mesh = mergedMesh(geo, mat, name, cast, receive)
          if (level !== undefined) mesh.userData.planLevel = level
          if (cabinetOwners.has(geo)) mesh.userData.cabinetItem = cabinetOwners.get(geo)
          out.add(mesh)
        }
      }
    }
  }

  // non-mergeable meshes keep their own look, flattened under the result with their world transform
  for (const entry of kept) {
    if (instanced.has(entry)) continue
    const { mesh, world } = entry
    mesh.removeFromParent()
    rel.copy(rootInv).multiply(world)
    rel.decompose(mesh.position, mesh.quaternion, mesh.scale)
    // A rotated scan under nonuniform furniture fitting can have affine shear.
    // Preserve its full transform when flattening instead of recomposing it as TRS.
    mesh.matrix.copy(rel)
    mesh.matrixAutoUpdate = false
    out.add(mesh)
  }

  out.updateMatrixWorld(true)
  return out
}
