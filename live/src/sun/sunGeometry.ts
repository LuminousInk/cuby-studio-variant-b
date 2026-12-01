import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { isInstanceBatch } from '../engine/instances'
import type { SunScene } from './sunHours'
import type { AttributeData, GeometryData, ShadePacket, SurfaceData, TextureData } from './sunTrace'

const shellGlass = /^(glass|glow)$/

function transparent(material: THREE.Material): boolean {
  const glazing = (material as THREE.MeshPhysicalMaterial).transmission > 0
  return glazing || (material.transparent && material.opacity < 0.95 && material.alphaTest === 0)
}

function imageCoverage(texture: THREE.Texture, channel: 1 | 3): TextureData | undefined {
  const image = texture.image as (CanvasImageSource & { width: number; height: number }) | undefined
  if (!image?.width || !image?.height || typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 192 / Math.max(image.width, image.height))
  const width = canvas.width = Math.max(1, Math.round(image.width * scale))
  const height = canvas.height = Math.max(1, Math.round(image.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  try {
    ctx.drawImage(image, 0, 0, width, height)
    const rgba = ctx.getImageData(0, 0, width, height).data
    const pixels = new Uint8Array(width * height)
    for (let i = 0; i < pixels.length; i++) pixels[i] = rgba[i * 4 + channel]
    if (texture.matrixAutoUpdate) texture.updateMatrix()
    return { width, height, pixels, matrix: texture.matrix.toArray(), wrapS: texture.wrapS, wrapT: texture.wrapT, flipY: texture.flipY }
  } catch {
    return
  }
}

function attribute(input: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): AttributeData {
  if (input instanceof THREE.BufferAttribute) {
    return { data: input.array, size: input.itemSize, normalized: input.normalized }
  }
  // De-interleave the channels used for sunlight rays. Loader attributes may be quantized.
  const result = new Float32Array(input.count * input.itemSize)
  for (let i = 0; i < input.count; i++) {
    for (let component = 0; component < input.itemSize; component++) {
      result[i * input.itemSize + component] = input.getComponent(i, component)
    }
  }
  return { data: result, size: input.itemSize, normalized: false }
}

/** Copy the scene incrementally. Engine BVH data and mesh buffers stay owned by the engine. */
export function* captureOccluders(scene: SunScene, send: (packet: ShadePacket) => void): Generator<void> {
  const geometries = new Map<THREE.BufferGeometry, number>()
  const surfaces = new Map<THREE.Material, number>()
  const instance = new THREE.Matrix4()
  for (const { object, roof = false, site = false, hidden } of scene.roots) {
    // Visibility in cutaway/plan, camera culling and LOD do not change physical occlusion.
    const stack = [object]
    object.updateWorldMatrix(true, false)
    while (stack.length) {
      const current = stack.pop()!
      if (current === hidden || current.userData.rasterOnly) continue
      current.updateWorldMatrix(false, false)
      for (const child of current.children) stack.push(child)
      const mesh = current as THREE.Mesh
      const geometry = mesh.geometry
      const position = mesh.isMesh && geometry?.getAttribute('position')
      if (!position || !position.count || shellGlass.test(mesh.userData.matKey ?? '')) continue
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      if (materials.every(transparent)) continue
      yield
      let geometryId = geometries.get(geometry)
      if (geometryId === undefined) {
        const uv = geometry.getAttribute('uv')
        const existing = geometry.boundsTree
        const data: GeometryData = {
          position: attribute(position), uv: uv && attribute(uv),
          index: geometry.index ? attribute(geometry.index) : undefined,
          groups: geometry.groups, range: geometry.drawRange,
          bvh: existing instanceof MeshBVH ? MeshBVH.serialize(existing, { cloneBuffers: false }) : undefined,
        }
        geometryId = geometries.size
        geometries.set(geometry, geometryId)
        send({ kind: 'geometry', id: geometryId, data })
      }
      const materialIds = materials.map((material) => {
        const old = surfaces.get(material)
        if (old !== undefined) return old
        const id = surfaces.size
        surfaces.set(material, id)
        const open = transparent(material)
        const surface: SurfaceData = { transparent: open }
        if (!open && (material.alphaTest || material.userData.foliageCoverage)) {
          const { map, alphaMap } = material as THREE.MeshStandardMaterial
          surface.cutout = {
            opacity: material.opacity, threshold: material.alphaTest || 0.5,
            alpha: map ? imageCoverage(map, 3) : undefined, green: alphaMap ? imageCoverage(alphaMap, 1) : undefined,
          }
        }
        send({ kind: 'material', id, surface })
        return id
      })
      const batch = isInstanceBatch(current) ? current : null
      const instanced = (mesh as THREE.InstancedMesh).isInstancedMesh ? mesh as THREE.InstancedMesh : null
      const count = batch ? batch.instancesCount : instanced ? instanced.count : 1
      const matrices: number[][] = []
      for (let index = 0; index < count; index++) {
        if (index % 48 === 0) yield
        if (batch && !batch.getActiveAt(index)) continue
        if (batch || instanced) {
          (batch ?? instanced)!.getMatrixAt(index, instance)
          matrices.push(instance.premultiply(mesh.matrixWorld).toArray())
        } else matrices.push(mesh.matrixWorld.toArray())
      }
      if (matrices.length) send({ kind: 'mesh', geometryId, materialIds, grouped: Array.isArray(mesh.material), matrices, roof, site })
    }
  }
}
