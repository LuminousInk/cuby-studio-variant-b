import * as THREE from 'three'
import type { HomeSpec } from '../model/spec'
import { BAKED_FIXTURES } from '../furniture/catalog'
import { assetUrl } from './materials'
import {
  IRRADIANCE_RANGE, LIGHTMAP_VERSION, lightmapFingerprint, lightmapShellKey,
} from './lightmapFormat'
import type { LightmapManifest, LightmapMesh } from './lightmapFormat'

const MAX_UV_BYTES = 12_000_000
const isAssetSegment = (part: string) => /^[\w-]+$/.test(part)

export async function fetchLightmapManifest(spec: HomeSpec, signal: AbortSignal): Promise<LightmapManifest | null> {
  if (!isAssetSegment(spec.id)) return null
  try {
    const response = await fetch(assetUrl(`lightmaps/${spec.id}/manifest.json`), { signal })
    if (!response.ok) return null
    const manifest: LightmapManifest = await response.json()
    if (manifest.version !== LIGHTMAP_VERSION || manifest.shell !== lightmapShellKey(spec, BAKED_FIXTURES)) return null
    return manifest
  } catch {
    return null
  }
}

async function fetchAsset(path: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(assetUrl(path), { signal })
  if (!response.ok) throw new Error(`Lightmap asset unavailable: ${path}`)
  return response
}

export async function fetchLightmapData(home: string, manifest: LightmapManifest, signal: AbortSignal): Promise<LightmapData | null> {
  const root = `lightmaps/${home}`
  const bitmaps = new Map<string, ImageBitmap>()
  try {
    if (!Array.isArray(manifest.levels) || !manifest.levels.length
      || !Number.isInteger(manifest.geometryBytes) || manifest.geometryBytes < 1 || manifest.geometryBytes > MAX_UV_BYTES) return null
    const levels = manifest.levels.map(({ id }) => id)
    if (new Set(levels).size !== levels.length || !levels.every(isAssetSegment)) return null
    const results = await Promise.allSettled([
      fetchAsset(`${root}/uv.bin`, signal).then((response) => response.arrayBuffer()),
      ...levels.map(async (id) => {
        const response = await fetchAsset(`${root}/${id}.webp`, signal)
        const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' })
        bitmaps.set(id, bitmap)
      }),
    ])
    const uv = results[0]
    if (uv.status !== 'fulfilled' || results.some((result) => result.status === 'rejected') || signal.aborted) return null
    const { inflateSync } = await import('fflate')
    if (signal.aborted) return null
    const bytes = inflateSync(new Uint8Array(uv.value as ArrayBuffer), { out: new Uint8Array(manifest.geometryBytes) })
    if (bytes.byteLength !== manifest.geometryBytes) return null
    const data = new LightmapData(manifest, bytes, new Map(bitmaps))
    bitmaps.clear()
    return data
  } catch {
    return null
  } finally {
    for (const bitmap of bitmaps.values()) bitmap.close()
  }
}

class LightmapData {
  constructor(
    private readonly manifest: LightmapManifest,
    private readonly bytes: Uint8Array,
    private readonly bitmaps: Map<string, ImageBitmap>,
  ) {}

  dispose(): void { for (const bitmap of this.bitmaps.values()) bitmap.close(); this.bitmaps.clear() }

  apply(meshes: LightmapMesh[]): ShellLightmaps | null {
    const byId = new Map(meshes.map((mesh) => [mesh.name, mesh]))
    const view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength)
    const staged: { mesh: LightmapMesh; level: string; geometry: THREE.BufferGeometry }[] = []
    let cursor = 0
    let lightmaps: ShellLightmaps | null = null
    let applied = false
    try {
      for (const { id, meshes: entries } of this.manifest.levels) {
        for (const { id: meshId, fingerprint, vertices, indices } of entries) {
          const mesh = byId.get(meshId)
          if (!mesh || mesh.userData.lightmapLevel !== id || !mesh.geometry.index
              || !Number.isInteger(vertices) || vertices < 1 || indices !== mesh.geometry.index.count
              || cursor + vertices * 8 + indices * 4 > view.byteLength
              || lightmapFingerprint(mesh.geometry) !== fingerprint) return null
          byId.delete(meshId)
          const { geometry } = mesh
          const originalIndex = geometry.index!
          const remap = new Uint32Array(vertices)
          const uv2 = new Uint16Array(vertices * 2)
          for (let i = 0; i < vertices; i++, cursor += 8) {
            remap[i] = view.getUint32(cursor, true)
            if (remap[i] >= geometry.attributes.position.count) return null
            uv2[i * 2] = view.getUint16(cursor + 4, true)
            uv2[i * 2 + 1] = view.getUint16(cursor + 6, true)
          }
          const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
          for (let i = 0; i < indices; i++, cursor += 4) {
            const vertex = view.getUint32(cursor, true)
            if (vertex >= vertices || remap[vertex] !== originalIndex.getX(i)) return null
            index[i] = vertex
          }
          const mapped = new THREE.BufferGeometry()
          for (const [name, attribute] of Object.entries(geometry.attributes)) {
            const array = new Float32Array(vertices * attribute.itemSize)
            for (let i = 0; i < vertices; i++) {
              for (let c = 0; c < attribute.itemSize; c++) array[i * attribute.itemSize + c] = attribute.getComponent(remap[i], c)
            }
            mapped.setAttribute(name, new THREE.BufferAttribute(array, attribute.itemSize))
          }
          // Channel 2 is separate from the existing cladding/AO attribute at channel 1.
          mapped.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2, true))
          mapped.setIndex(new THREE.BufferAttribute(index, 1))
          // Navigation already indexed the shell before the asynchronous bake arrived.
          if (geometry.boundsTree) mapped.computeBoundsTree({ indirect: true })
          mapped.boundingSphere = geometry.boundingSphere?.clone() ?? null
          mapped.boundingBox = geometry.boundingBox?.clone() ?? null
          staged.push({ mesh, level: id, geometry: mapped })
        }
      }
      if (byId.size || cursor !== view.byteLength || staged.length === 0) return null
      lightmaps = new ShellLightmaps(this.bitmaps, this.manifest.environmentBlend)
      const bindings = staged.map((entry) => ({ ...entry, material: lightmaps!.variant(entry.mesh.material, entry.level) }))
      for (const { mesh, geometry, material } of bindings) {
        const previous = mesh.geometry
        mesh.geometry = geometry
        lightmaps.bind(mesh, material)
        previous.dispose()
      }
      applied = true
      return lightmaps
    } catch {
      return null
    } finally {
      if (!applied) {
        for (const { geometry } of staged) geometry.dispose()
        if (lightmaps) lightmaps.dispose()
        else this.dispose()
      }
    }
  }
}

export class ShellLightmaps {
  private readonly textures = new Map<string, THREE.Texture>()
  private readonly daylight = new THREE.Uniform(0)
  private readonly materials: THREE.MeshStandardMaterial[] = []
  private readonly variants = new Map<THREE.MeshStandardMaterial, Map<string, THREE.MeshStandardMaterial>>()
  private readonly bindings = new Map<LightmapMesh, THREE.MeshStandardMaterial>()

  constructor(bitmaps: Map<string, ImageBitmap>, private readonly environmentBlend = 0.65) {
    for (const [level, bitmap] of bitmaps) {
      const texture = new THREE.Texture(bitmap)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.channel = 2
      texture.flipY = false
      texture.generateMipmaps = false
      texture.minFilter = THREE.LinearFilter
      texture.name = `Daylight · ${level}`
      texture.needsUpdate = true
      this.textures.set(level, texture)
    }
  }

  variant(source: THREE.MeshStandardMaterial, level: string): THREE.MeshStandardMaterial {
    let variants = this.variants.get(source)
    if (!variants) { variants = new Map(); this.variants.set(source, variants) }
    const existing = variants.get(level)
    if (existing) return existing
    const material = source.clone()
    material.lightMap = this.textures.get(level)!
    material.lightMapIntensity = 0
    material.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer)
      shader.uniforms.bakedDaylight = this.daylight
      shader.fragmentShader = 'uniform float bakedDaylight;\n' + shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        '#include <lights_fragment_maps>\niblIrradiance *= 1.0 - bakedDaylight;',
      )
    }
    material.customProgramCacheKey = () => source.customProgramCacheKey() + '|baked-daylight'
    variants.set(level, material)
    this.materials.push(material)
    return material
  }

  bind(mesh: LightmapMesh, variant: THREE.MeshStandardMaterial): void {
    this.bindings.set(mesh, mesh.material)
    mesh.material = variant
  }

  variantsOf(sources: readonly THREE.MeshStandardMaterial[]): THREE.MeshStandardMaterial[] {
    return sources.flatMap((source) => [...(this.variants.get(source)?.values() ?? [])])
  }

  syncFinishes(): void {
    for (const [source, variants] of this.variants) {
      for (const material of variants.values()) {
        const { lightMap, lightMapIntensity, envMap, envMapIntensity, clippingPlanes } = material
        material.copy(source)
        Object.assign(material, { lightMap, lightMapIntensity, envMap, envMapIntensity, clippingPlanes })
        material.needsUpdate = true
      }
    }
  }

  update(sky: number, enabled: boolean): void {
    const brightness = enabled ? sky : 0
    this.daylight.value = this.environmentBlend * THREE.MathUtils.smoothstep(brightness, 0.015, 0.28)
    for (const material of this.materials) material.lightMapIntensity = IRRADIANCE_RANGE * brightness * 1.12
  }

  dispose(): void {
    for (const [mesh, source] of this.bindings) mesh.material = source
    this.bindings.clear()
    for (const material of this.materials) material.dispose()
    for (const texture of this.textures.values()) {
      texture.dispose()
      const bitmap = texture.image as ImageBitmap
      bitmap.close()
    }
  }
}
