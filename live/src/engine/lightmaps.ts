import * as THREE from 'three'
import { hasLaInteriors, laInteriorStyle } from '../model/homes/laRebuildStyles'
import type { HomeSpec } from '../model/spec'
import { assetUrl } from './materials'
import {
  LIGHTMAP_PRESETS, LIGHTMAP_VERSION, lightmapFingerprint, lightmapShellKey,
} from './lightmapFormat'
import type { LightmapManifest, LightmapMesh, LightmapPreset } from './lightmapFormat'

const MAX_UV_BYTES = 12_000_000
const isAssetSegment = (part: string) => /^[\w-]+$/.test(part)

export async function fetchLightmapManifest(spec: HomeSpec, signal: AbortSignal): Promise<LightmapManifest | null> {
  if (!isAssetSegment(spec.id)) return null
  try {
    const response = await fetch(assetUrl(`lightmaps/${spec.id}/manifest.json`), { signal })
    if (!response.ok) return null
    const document: LightmapManifest & { styles?: Record<string, LightmapManifest> } = await response.json()
    const style = hasLaInteriors(spec) ? laInteriorStyle(spec.finishes.interior).id : undefined
    const manifest = style ? document.styles?.[style] : document
    if (manifest?.version !== LIGHTMAP_VERSION || manifest.style !== style || !!manifest.uv !== !!style
      || manifest.shell !== lightmapShellKey(spec)) return null
    const { environmentBlend, irradianceScale } = manifest
    if (environmentBlend !== undefined
      && (!Number.isFinite(environmentBlend) || environmentBlend < 0 || environmentBlend > 1)) return null
    if (irradianceScale !== undefined
      && (!Number.isFinite(irradianceScale) || irradianceScale <= 0 || irradianceScale > 16)) return null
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

interface LevelAtlases {
  day: THREE.DataTexture
  golden: THREE.DataTexture
}

async function readAtlas(response: Response, width: number, height: number, compact: boolean, packed: boolean): Promise<THREE.DataTexture> {
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' })
  try {
    if (bitmap.width !== width || bitmap.height !== height * 2) throw new Error('Invalid RGBE atlas dimensions')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height * 2
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Could not decode RGBE atlas')
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, width, height * 2).data
    canvas.width = canvas.height = 0
    const exponentOffset = width * height * 4
    if (packed) {
      // RGB9_E5 is linearly filterable in WebGL2 and uses half the storage of RGBA16F.
      // Preserve the atlas density on LA phones without adding a sampler or a variant on disk.
      const data = new Uint32Array(width * height)
      const exponents = Uint8Array.from({ length: 256 }, (_, e) => THREE.MathUtils.clamp(e - 113, 0, 31))
      const scales = Float32Array.from(exponents, (e, source) => 2 ** (source - 112 - e))
      for (let i = 0, p = 0; i < data.length; i++, p += 4) {
        const e = pixels[p + exponentOffset]
        if (!e) continue
        const scale = scales[e]
        const r = Math.min(511, Math.round(pixels[p] * scale))
        const g = Math.min(511, Math.round(pixels[p + 1] * scale))
        const b = Math.min(511, Math.round(pixels[p + 2] * scale))
        data[i] = (exponents[e] << 27) | (b << 18) | (g << 9) | r
      }
      return makeAtlas(data, width, height, THREE.RGBFormat, THREE.UnsignedInt5999Type)
    }

    // The lower half of the WebP stores the exponent. Decode before filtering it as linear HDR.
    const outWidth = compact ? Math.ceil(width / 2) : width
    const outHeight = compact ? Math.ceil(height / 2) : height
    const data = new Uint16Array(outWidth * outHeight * 4)
    const toHalf = THREE.DataUtils.toHalfFloat
    const exponentScale = Float32Array.from({ length: 256 }, (_, i) => i === 0 ? 0 : 2 ** (i - 136))
    for (let y = 0; y < outHeight; y++) {
      for (let x = 0; x < outWidth; x++) {
        const i = (y * outWidth + x) * 4
        if (compact) {
          const a = 4 * (2 * y * width + 2 * x)
          const b = a + (2 * x + 1 < width ? 4 : 0)
          const c = a + (2 * y + 1 < height ? width * 4 : 0)
          const d = c + b - a
          const sa = exponentScale[pixels[a + exponentOffset]]
          const sb = exponentScale[pixels[b + exponentOffset]]
          const sc = exponentScale[pixels[c + exponentOffset]]
          const sd = exponentScale[pixels[d + exponentOffset]]
          for (let k = 0; k < 3; k++) {
            data[i + k] = toHalf(Math.min(65504, (pixels[a + k] * sa + pixels[b + k] * sb
              + pixels[c + k] * sc + pixels[d + k] * sd) * 0.25))
          }
        } else {
          const scale = exponentScale[pixels[i + exponentOffset]]
          for (let k = 0; k < 3; k++) data[i + k] = toHalf(Math.min(65504, pixels[i + k] * scale))
        }
        data[i + 3] = 0x3c00 // half-float 1
      }
    }
    return makeAtlas(data, outWidth, outHeight, THREE.RGBAFormat, THREE.HalfFloatType)
  } finally {
    bitmap.close()
  }
}

function makeAtlas(data: Uint16Array | Uint32Array, width: number, height: number, format: THREE.PixelFormat, type: THREE.TextureDataType): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, width, height, format, type)
  texture.channel = 2
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function disposeAtlases(atlases: ReadonlyMap<string, Partial<LevelAtlases>>): void {
  for (const level of atlases.values()) {
    for (const preset of LIGHTMAP_PRESETS) level[preset]?.dispose()
  }
}

export async function fetchLightmapData(
  home: string, manifest: LightmapManifest, signal: AbortSignal, compact = false,
): Promise<LightmapData | null> {
  const root = `lightmaps/${home}`
  const textures = new Map<string, Partial<LevelAtlases>>()
  try {
    if (!isAssetSegment(home) || !Array.isArray(manifest.levels) || !manifest.levels.length
      || !Number.isInteger(manifest.geometryBytes) || manifest.geometryBytes < 1 || manifest.geometryBytes > MAX_UV_BYTES) return null
    const levels = manifest.levels.map(({ id }) => id)
    if (new Set(levels).size !== levels.length || !levels.every(isAssetSegment)
      || !manifest.levels.every(({ width, height }) => [width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 2048))) return null
    const { style, uv: slice } = manifest
    if (style !== undefined && (!isAssetSegment(style) || !slice)) return null
    const prefix = style ? `${style}-` : ''
    const results = await Promise.allSettled([
      fetchAsset(`${root}/uv.bin`, signal).then((response) => response.arrayBuffer()),
      ...manifest.levels.flatMap(({ id, width, height }) => {
        const level: Partial<Record<LightmapPreset, THREE.DataTexture>> = {}
        textures.set(id, level)
        return LIGHTMAP_PRESETS.map(async (preset) => {
          const response = await fetchAsset(`${root}/${prefix}${id}-${preset}.webp`, signal)
          if (signal.aborted) return
          const texture = await readAtlas(response, width, height, compact, style !== undefined)
          texture.name = `Cycles · ${style ? style + '/' : ''}${id}/${preset}`
          level[preset] = texture
        })
      }),
    ])
    const uv = results[0]
    if (uv.status !== 'fulfilled' || results.some((result) => result.status === 'rejected') || signal.aborted) return null
    const { inflateSync } = await import('fflate')
    if (signal.aborted) return null
    if (slice && (!Number.isSafeInteger(slice.offset) || !Number.isSafeInteger(slice.length)
      || slice.offset < 0 || slice.length < 1 || slice.offset + slice.length > uv.value.byteLength)) return null
    const compressed = slice ? new Uint8Array(uv.value, slice.offset, slice.length) : new Uint8Array(uv.value)
    const bytes = inflateSync(compressed, { out: new Uint8Array(manifest.geometryBytes) })
    if (bytes.byteLength !== manifest.geometryBytes) return null
    const atlases = new Map<string, LevelAtlases>()
    for (const [id, { day, golden }] of textures) {
      if (!day || !golden) return null
      atlases.set(id, { day, golden })
    }
    const data = new LightmapData(manifest, bytes, atlases)
    textures.clear()
    return data
  } catch {
    return null
  } finally {
    disposeAtlases(textures)
  }
}

export class LightmapData {
  constructor(
    private readonly manifest: LightmapManifest,
    private readonly bytes: Uint8Array,
    private readonly textures: Map<string, LevelAtlases>,
  ) {}

  dispose(): void { disposeAtlases(this.textures); this.textures.clear() }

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
      lightmaps = new ShellLightmaps(this.textures, this.manifest.environmentBlend, this.manifest.irradianceScale, !!this.manifest.style)
      const bindings = staged.map((entry) => ({ ...entry, material: lightmaps!.variant(entry.mesh.material, entry.level) }))
      for (const { mesh, geometry, material } of bindings) {
        lightmaps.bind(mesh, material, geometry)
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

const bakedLighting = THREE.ShaderChunk.lights_fragment_maps.replace(
  'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );',
  `vec4 lightMapTexel = vec4(0.0);
    irradiance *= 1.0 - bakedReplacement;
    if (bakedWeight > 0.0) {
      if (goldenBlend == 0.0) lightMapTexel = texture2D(lightMap, vLightMapUv);
      else if (goldenBlend == 1.0) lightMapTexel = texture2D(goldenLightMap, vLightMapUv);
      else lightMapTexel = mix(texture2D(lightMap, vLightMapUv), texture2D(goldenLightMap, vLightMapUv), goldenBlend);
    }`,
).replace(
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  'iblIrradiance += getIBLIrradiance( geometryNormal ) * (1.0 - bakedReplacement);',
)

const styledBakedLighting = bakedLighting.replace(
  '\tradiance += iblRadiance;',
  `const vec3 lightLuma = vec3(0.2126, 0.7152, 0.0722);
  float specularOcclusion = clamp(dot(lightMapIrradiance, lightLuma) /
    max(dot(getIBLIrradiance(geometryNormal), lightLuma), 0.0001), 0.0, 1.0);
  radiance += iblRadiance * mix(1.0, specularOcclusion, bakedReplacement);`,
)

// Use a small reconstructed footprint for broad architectural surfaces. Chart gutters
// remain three texels wide, so this does not sample across adjacent chart interiors.
const sampleListingIrradiance = `
  vec4 sampleListingIrradiance(sampler2D atlas, vec2 uv) {
    vec2 px = 1.1 / vec2(textureSize(atlas, 0));
    return 0.28 * texture2D(atlas, uv) + 0.18 * (
      texture2D(atlas, uv + px) + texture2D(atlas, uv - px) +
      texture2D(atlas, uv + vec2(px.x, -px.y)) + texture2D(atlas, uv + vec2(-px.x, px.y)));
  }
`
const listingSurfaceLighting = styledBakedLighting.replaceAll('texture2D(', 'sampleListingIrradiance(')

// The window area lights approximate skylight for movable furniture and unbaked
// homes. Keep their reflections on mapped surfaces, whose sky diffuse is in the atlas.
const bakedDirectLighting = THREE.ShaderChunk.lights_fragment_begin.replace(
  'RectAreaLight rectAreaLight;',
  'RectAreaLight rectAreaLight;\nvec3 diffuseBeforeWindows = reflectedLight.directDiffuse;',
).replace(
  '\n#endif\n\n#if defined( RE_IndirectDiffuse )',
  '\nreflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseBeforeWindows, bakedReplacement);'
    + '\n#endif\n\n#if defined( RE_IndirectDiffuse )',
)

export class ShellLightmaps {
  private readonly weight = new THREE.Uniform(0)
  private readonly occlusionMask = new THREE.Uniform(0)
  private readonly golden = new THREE.Uniform(0)
  private readonly ceilingBalance = new THREE.Uniform(0)
  private readonly bouncedSun = new THREE.Uniform(0)
  private readonly environmentBlend: THREE.Uniform<number>
  private readonly materials: THREE.MeshStandardMaterial[] = []
  private readonly variants = new Map<THREE.MeshStandardMaterial, Map<string, THREE.MeshStandardMaterial>>()
  private readonly bindings = new Map<LightmapMesh, { material: THREE.MeshStandardMaterial; geometry: THREE.BufferGeometry }>()

  constructor(
    private readonly textures: Map<string, LevelAtlases>, environmentBlend = 1,
    private readonly irradianceScale = 2,
    private readonly styled = false,
  ) {
    this.environmentBlend = new THREE.Uniform(environmentBlend)
  }

  get strength(): number { return this.weight.value }
  setOcclusionMask(enabled: boolean): void { this.occlusionMask.value = Number(enabled) }
  setListingBounce(daylight: number, lowSun: number): void {
    this.ceilingBalance.value = daylight
    this.bouncedSun.value = lowSun
  }

  variant(source: THREE.MeshStandardMaterial, level: string): THREE.MeshStandardMaterial {
    let variants = this.variants.get(source)
    if (!variants) { variants = new Map(); this.variants.set(source, variants) }
    const existing = variants.get(level)
    if (existing) return existing
    const material = source.clone()
    const { day, golden } = this.textures.get(level)!
    const floorReceiver = /^(floor|rug)/i.test(source.name)
    const bakedAoMaskScale = this.styled && floorReceiver ? 0.22 : 1
    const listingCeiling = this.styled && source.name === 'ceiling'
    const listingWall = this.styled && (source.name === 'wallInt' || source.name.startsWith('Wall · '))
    const paintedCabinet = this.styled && source.name === 'cabinet' && !source.map
    const listingSurface = listingCeiling || listingWall || paintedCabinet
    const surfaceGain = listingCeiling ? 0.18 : listingWall ? 1.4 : 1
    const gain = listingCeiling ? 'listingCeilingGain()' : surfaceGain.toFixed(2)
    const surfaceIrradiance = `lightMapIrradiance * ${gain}`
    const bounce = listingCeiling || listingWall
      ? `(${surfaceIrradiance}) * listingBounceTint() + listingBouncedSun()`
      : surfaceIrradiance
    const lighting = listingSurface ? listingSurfaceLighting.replace(
      'irradiance += lightMapIrradiance;', `irradiance += ${bounce};`,
    ) : this.styled ? styledBakedLighting : bakedLighting
    material.lightMap = day
    material.lightMapIntensity = 0
    material.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile.call(material, shader, renderer)
      shader.uniforms.bakedWeight = this.weight
      shader.uniforms.bakedEnvironmentBlend = this.environmentBlend
      shader.uniforms.bakedOcclusionMask = this.occlusionMask
      shader.uniforms.goldenBlend = this.golden
      shader.uniforms.goldenLightMap = new THREE.Uniform(golden)
      if (listingCeiling || listingWall) {
        shader.uniforms.ceilingBalance = this.ceilingBalance
        shader.uniforms.bouncedSun = this.bouncedSun
        shader.vertexShader = 'varying vec2 vListingXZ;\n' + shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\nvListingXZ = (modelMatrix * vec4(transformed, 1.0)).xz;')
        shader.fragmentShader = `
          varying vec2 vListingXZ;
          uniform float ceilingBalance;
          uniform float bouncedSun;

          float windowReturn(vec2 opening, vec2 spread) {
            vec2 d = (vListingXZ - opening) / spread;
            return exp(-dot(d, d));
          }

          float listingCeilingGain() {
            float front = max(windowReturn(vec2(7.9, 3.4), vec2(4.8, 4.1)),
                              0.74 * windowReturn(vec2(4.4, 3.4), vec2(3.3, 4.0)));
            float dining = windowReturn(vec2(7.0, -1.65), vec2(2.6, 2.7));
            float great = 1.0 - smoothstep(10.7, 11.9, vListingXZ.x);
            float primary = windowReturn(vec2(14.3, -5.9), vec2(3.1, 2.8));
            float guest = windowReturn(vec2(14.2, 3.4), vec2(3.0, 3.0));
            float returnLight = great * (0.041 + 0.10 * front + 0.23 * dining);
            returnLight += (1.0 - great) * (0.19 * guest + 0.039 * primary - 0.047);
            return 0.18 + ceilingBalance * returnLight;
          }

          vec3 listingBounceTint() {
            float primary = smoothstep(12.0, 13.0, vListingXZ.x) * (1.0 - smoothstep(-2.5, -1.3, vListingXZ.y));
            return mix(vec3(1.0), vec3(1.08, 0.86, 0.63), primary * bouncedSun);
          }

          vec3 listingBouncedSun() {
            // The broad return comes from the floor around the low sun patch.
            float rug = windowReturn(vec2(8.25, 0.2), vec2(3.4, 3.25));
            return vec3(0.074, 0.038, 0.013) * bouncedSun * rug * ${listingCeiling ? '1.0' : '0.76'};
          }
        ` + shader.fragmentShader
      }
      shader.fragmentShader = 'uniform float bakedWeight, bakedEnvironmentBlend, bakedOcclusionMask, goldenBlend;\nuniform sampler2D goldenLightMap;\n'
        + (listingSurface ? sampleListingIrradiance : '')
        + shader.fragmentShader
          .replace('#include <lights_fragment_begin>', 'float bakedReplacement = bakedEnvironmentBlend * bakedWeight;\n' + bakedDirectLighting)
          .replace('#include <lights_fragment_maps>', lighting)
          .replace('#include <opaque_fragment>', `#include <opaque_fragment>
            gl_FragColor.a *= 1.0 - 0.5 * ${bakedAoMaskScale.toFixed(2)} * bakedOcclusionMask * bakedReplacement;`)
    }
    material.customProgramCacheKey = () => source.customProgramCacheKey() + '|cycles-lightmap:' + Number(this.styled) + ':' + bakedAoMaskScale + ':' + (listingSurface ? surfaceGain : 0)
    variants.set(level, material)
    this.materials.push(material)
    return material
  }

  bind(mesh: LightmapMesh, variant: THREE.MeshStandardMaterial, geometry: THREE.BufferGeometry): void {
    this.bindings.set(mesh, { material: mesh.material, geometry: mesh.geometry })
    mesh.material = variant
    mesh.geometry = geometry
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

  update(hour: number, elevation: number, goldenHour: number, enabled: boolean, marine = 0, layoutBlend = 1, dayHour = 13): void {
    this.golden.value = THREE.MathUtils.smoothstep(hour, dayHour, Math.max(dayHour + 0.1, goldenHour))
    const daylight = THREE.MathUtils.smoothstep(elevation, 1, 14)
    const morning = THREE.MathUtils.smoothstep(hour, 7, 11)
    this.weight.value = enabled ? daylight * morning * (1 - marine) * layoutBlend : 0
    // The atlas is in scene-linear irradiance units. This gain matches the
    // interior's exposure anchor to the live sun across both presets.
    const intensity = this.irradianceScale * this.environmentBlend.value * this.weight.value
    for (const material of this.materials) material.lightMapIntensity = intensity
  }

  dispose(): void {
    for (const [mesh, source] of this.bindings) {
      mesh.geometry.dispose()
      mesh.material = source.material
      mesh.geometry = source.geometry
    }
    this.bindings.clear()
    for (const material of this.materials) material.dispose()
    disposeAtlases(this.textures)
    this.textures.clear()
  }
}
