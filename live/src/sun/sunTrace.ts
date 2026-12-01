import * as THREE from 'three'
import { MeshBVH, ObjectBVH } from 'three-mesh-bvh'
import type { SerializedBVH } from 'three-mesh-bvh'

export interface AttributeData { data: THREE.TypedArray; size: number; normalized: boolean }
export interface GeometryData {
  position: AttributeData
  uv?: AttributeData
  index?: AttributeData
  groups: THREE.BufferGeometry['groups']
  range: THREE.BufferGeometry['drawRange']
  bvh?: SerializedBVH
}
export interface TextureData {
  width: number
  height: number
  pixels: Uint8Array
  matrix: number[]
  wrapS: THREE.Wrapping
  wrapT: THREE.Wrapping
  flipY: boolean
}
export interface SurfaceData {
  transparent: boolean
  cutout?: { opacity: number; threshold: number; alpha?: TextureData; green?: TextureData }
}
export type ShadePacket =
  | { kind: 'geometry'; id: number; data: GeometryData }
  | { kind: 'material'; id: number; surface: SurfaceData }
  | { kind: 'mesh'; geometryId: number; materialIds: number[]; grouped: boolean; matrices: number[][]; roof: boolean; site: boolean }

interface Occluder {
  tree: MeshBVH
  inverse?: THREE.Matrix4
  roof: boolean
  side: typeof THREE.DoubleSide | THREE.Material[]
  covers?: (hit: THREE.Intersection) => boolean
}
export type SunTrace = (ray: THREE.Ray, skipRoof?: boolean) => { roof: boolean } | undefined

const identity = new THREE.Matrix4()
const twoSided = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
const rayStart = 0.002
const roofBlock = { roof: true }, shellBlock = { roof: false }

function sampler(data?: TextureData) {
  if (!data) return undefined
  const { width, height, pixels, matrix, wrapS, wrapT, flipY } = data
  const texture = new THREE.Texture()
  texture.matrix.fromArray(matrix)
  texture.wrapS = wrapS
  texture.wrapT = wrapT
  texture.flipY = flipY
  const sample = new THREE.Vector2()
  return (uv: THREE.Vector2) => {
    texture.transformUv(sample.copy(uv))
    const x = Math.min(width - 1, Math.max(0, Math.floor(sample.x * width)))
    const y = Math.min(height - 1, Math.max(0, Math.floor(sample.y * height)))
    return pixels[y * width + x] / 255
  }
}

function surfaceTest({ transparent, cutout }: SurfaceData) {
  if (transparent) return () => false
  if (!cutout) return undefined
  const alpha = sampler(cutout.alpha), green = sampler(cutout.green)
  return ({ uv }: THREE.Intersection) => !uv || (alpha?.(uv) ?? 1) * (green?.(uv) ?? 1) * cutout.opacity >= cutout.threshold
}

function bufferGeometry(data: GeometryData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const attr = ({ data, size, normalized }: AttributeData) => new THREE.BufferAttribute(data, size, normalized)
  geometry.setAttribute('position', attr(data.position))
  if (data.uv) geometry.setAttribute('uv', attr(data.uv))
  if (data.index) geometry.setIndex(attr(data.index))
  geometry.groups = data.groups
  geometry.setDrawRange(data.range.start, data.range.count)
  return geometry
}

interface SolidPart { geometry: THREE.BufferGeometry; matrix: number[]; roof: boolean }

/** Most floor rays terminate in the envelope. One triangle tree avoids another
 * broad-phase traversal per ray, while preserving the exact wall and roof triangles. */
function solidTrace(parts: SolidPart[]): SunTrace {
  if (!parts.length) return () => undefined
  const ordered = [...parts.filter((part) => !part.roof), ...parts.filter((part) => part.roof)]
  const chunks = ordered.map(({ geometry, matrix, roof }) => {
    const position = geometry.getAttribute('position')
    const source = geometry.index
    const { start, count } = geometry.drawRange
    const length = Math.max(0, Math.min(count, (source?.count ?? position.count) - start))
    return { position, source, start, length: length - length % 3, matrix, roof }
  })
  const vertices = new Float32Array(chunks.reduce((sum, part) => sum + part.position.count, 0) * 3)
  const indices = new Uint32Array(chunks.reduce((sum, part) => sum + part.length, 0))
  if (!indices.length) return () => undefined
  const transform = new THREE.Matrix4(), point = new THREE.Vector3()
  let vertexOffset = 0, indexOffset = 0, solidCount = 0
  for (const { position, source, start, length, matrix, roof } of chunks) {
    transform.fromArray(matrix)
    for (let i = 0; i < position.count; i++) {
      point.set(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(transform)
      point.toArray(vertices, (vertexOffset + i) * 3)
    }
    for (let i = 0; i < length; i++) indices[indexOffset + i] = vertexOffset + (source?.getX(start + i) ?? start + i)
    vertexOffset += position.count
    indexOffset += length
    if (!roof) solidCount += length
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  const all = new MeshBVH(geometry, { indirect: true })
  const walls = solidCount === indices.length ? all : solidCount ? new MeshBVH(geometry, { indirect: true, range: { start: 0, count: solidCount } }) : null
  return (ray, skipRoof) => {
    const hit = (skipRoof ? walls : all)?.raycastFirst(ray, THREE.DoubleSide, rayStart)
    if (!hit) return
    return (hit.faceIndex ?? 0) * 3 >= solidCount ? roofBlock : shellBlock
  }
}

export class ShadeScene {
  private readonly geometries: { data: GeometryData; geometry: THREE.BufferGeometry; tree?: MeshBVH }[] = []
  private readonly solidParts: SolidPart[] = []
  private readonly surfaces: ReturnType<typeof surfaceTest>[] = []
  private readonly shell = new Map<THREE.Object3D, Occluder>()
  private readonly site = new Map<THREE.Object3D, Occluder>()

  constructor(private readonly combineShell = false) {}

  add(packet: ShadePacket) {
    if (packet.kind === 'geometry') {
      this.geometries[packet.id] = { data: packet.data, geometry: bufferGeometry(packet.data) }
      return
    }
    if (packet.kind === 'material') {
      this.surfaces[packet.id] = surfaceTest(packet.surface)
      return
    }
    const entry = this.geometries[packet.geometryId]
    const tests = packet.materialIds.map((id) => this.surfaces[id])
    const covers = tests.some(Boolean) ? (hit: THREE.Intersection) => tests[hit.face?.materialIndex ?? 0]?.(hit) ?? true : undefined
    if (this.combineShell && !packet.site && !packet.grouped && !covers) {
      for (const matrix of packet.matrices) this.solidParts.push({ geometry: entry.geometry, matrix, roof: packet.roof })
      return
    }
    const { geometry, data } = entry
    const tree = entry.tree ??= data.bvh
      ? MeshBVH.deserialize(data.bvh, geometry, { setIndex: false })
      : new MeshBVH(geometry, { indirect: true })
    const side = packet.grouped ? tests.map(() => twoSided) : THREE.DoubleSide
    const target = packet.site ? this.site : this.shell
    for (const matrix of packet.matrices) {
      const proxy = new THREE.Mesh(tree.geometry, twoSided)
      proxy.matrixWorld.fromArray(matrix)
      target.set(proxy, {
        tree, inverse: proxy.matrixWorld.equals(identity) ? undefined : proxy.matrixWorld.clone().invert(),
        roof: packet.roof, side, covers,
      })
    }
  }

  trace(): SunTrace {
    const shell = rootTrace(this.shell)
    const site = rootTrace(this.site)
    const solid = solidTrace(this.solidParts)
    return (ray, skipRoof) => solid(ray, skipRoof) ?? shell(ray, skipRoof) ?? site(ray, skipRoof)
  }
}

function rootTrace(byObject: Map<THREE.Object3D, Occluder>): SunTrace {
  if (!byObject.size) return () => undefined
  const hierarchy = new ObjectBVH([...byObject.keys()])
  const localRay = new THREE.Ray()
  let ray: THREE.Ray
  let ignoreRoof: boolean
  let hit: Occluder | undefined
  const callbacks = {
    intersectsBounds: (box: THREE.Box3) => ray.intersectsBox(box),
    intersectsObject: (object: THREE.Object3D) => {
      const entry = byObject.get(object)!
      if (ignoreRoof && entry.roof) return false
      const local = entry.inverse ? localRay.copy(ray).applyMatrix4(entry.inverse) : ray
      const blocked = entry.covers
        ? entry.tree.raycast(local, entry.side, rayStart).some(entry.covers)
        : entry.tree.raycastFirst(local, entry.side, rayStart) !== null
      if (blocked) hit = entry
      return blocked
    },
  }
  return (worldRay, skipRoof = false) => {
    ray = worldRay
    ignoreRoof = skipRoof
    hit = undefined
    hierarchy.shapecast(callbacks)
    return hit
  }
}
