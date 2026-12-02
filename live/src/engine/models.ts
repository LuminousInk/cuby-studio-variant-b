import * as THREE from 'three'
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { decodeMeshoptOnWorker } from './assetDecodeClient'
import { assetUrl } from './materials'
import modelLods from './modelLods.json'
import phoneFurnitureLods from './phoneFurnitureLods.json'

// Packed glTF meshes use inline buffers and WebP images. Decode buffers and
// meshopt streams in JavaScript to comply with the artifact CSP.
/** Decoder name exposed for diagnostics. */
export const meshoptDecoderKind = (): string => 'js'

function dataUriToArrayBuffer(uri: string): ArrayBuffer {
  const comma = uri.indexOf(',')
  const meta = uri.slice(5, comma), body = uri.slice(comma + 1)
  if (!meta.endsWith(';base64')) return new TextEncoder().encode(decodeURIComponent(body)).buffer as ArrayBuffer
  const Uint8 = Uint8Array as typeof Uint8Array & { fromBase64?: (value: string) => Uint8Array<ArrayBuffer> }
  if (Uint8.fromBase64) return Uint8.fromBase64(body).buffer
  const bin = atob(body)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

// GLTFLoader picks this handler for both glTF images and EXT_texture_webp.
// The artifact CSP only permits data: URLs as image sources.
const manager = new THREE.LoadingManager()
manager.addHandler(/^data:image\//i, new THREE.TextureLoader(manager))
const loader = new GLTFLoader(manager)
// Reuse decoded images across LODs while letting glTF configure each sampler.
const modelImages = new Map<string, Promise<THREE.Texture>>()
loader.register((parser) => {
  const original = parser.loadImageSource.bind(parser)
  parser.loadImageSource = (index, imageLoader) => {
    const uri = parser.json.images?.[index]?.uri
    if (typeof uri !== 'string') return original(index, imageLoader)
    const key = uri.startsWith('data:image/') ? uri
      : /^[\w-]+\.webp$/i.test(uri) ? new URL(THREE.LoaderUtils.resolveURL(uri, parser.options.path), document.baseURI).href
        : null
    if (!key) return original(index, imageLoader)
    let image = modelImages.get(key)
    if (!image) {
      image = original(index, imageLoader).catch((error) => {
        if (modelImages.get(key) === image) modelImages.delete(key)
        throw error
      })
      modelImages.set(key, image)
    }
    return image.then((source) => source.clone())
  }
  return { name: 'CUBY_shared_webp_sources' }
})
loader.setMeshoptDecoder({ supported: true, decodeGltfBufferAsync: decodeMeshoptOnWorker } as Parameters<GLTFLoader['setMeshoptDecoder']>[0])
loader.register((parser: GLTFParser) => {
  const p = parser as GLTFParser & { loadBuffer(index: number): Promise<ArrayBuffer>; json: { buffers?: { uri?: string }[] } }
  const original = p.loadBuffer.bind(p)
  p.loadBuffer = (index: number) => {
    const uri = p.json.buffers?.[index]?.uri
    if (uri && uri.startsWith('data:')) {
      try { return Promise.resolve(dataUriToArrayBuffer(uri)) } catch (e) { return Promise.reject(e) }
    }
    return original(index)
  }
  return { name: 'CUBY_inline_data_buffers' }
})

const LOAD_TIMEOUT_MS = 90000

const cache = new Map<string, Promise<THREE.Group>>()
export interface FurnitureLod { error: number; index: string }
const furnitureIndices: Record<string, Record<string, FurnitureLod>> = phoneFurnitureLods
export const furnitureLod = new WeakMap<THREE.BufferGeometry, FurnitureLod>()
interface ModelImage { uri?: string; source?: number }
interface ModelDocument {
  images?: ModelImage[]
  materials?: (Record<string, unknown> & { name?: string })[]
}
interface PackedModel extends ModelDocument {
  extras?: { cubyLevel?: number; cubyLods?: Record<number, ModelDocument> }
}
interface ModelLods { levels: number[]; primary: number }
const packedFiles = new Map<string, Promise<PackedModel>>()
let pending = 0
export function modelsPending(): number { return pending }

/** The HTTP cache can serve these files again without retaining parsed scenes, JSON or WebP data in JS. */
export function clearModelCache(): void {
  cache.clear()
  packedFiles.clear()
  modelImages.clear()
  archiveFiles.clear()
  archiveModels.clear()
  modelLoad.abort()
  modelLoad = new AbortController()
}

type ModelLod = 5 | 15 | 50
const lods: Record<string, ModelLods> = modelLods

function modelLodLevel(key: string, level?: ModelLod): number | undefined {
  const levels = lods[key]?.levels
  if (!levels || !level) return
  const best = Math.min(...levels.filter((candidate) => candidate >= level))
  if (Number.isFinite(best)) return best
}

/** Scene cache key, including the selected offline geometry level. */
export function modelLodKey(key: string, level?: ModelLod): string {
  const best = modelLodLevel(key, level)
  return best === undefined ? key : `${key}-lod${best}`
}

export function loadModelLod(key: string, level?: ModelLod): Promise<THREE.Group> {
  const best = modelLodLevel(key, level)
  if (best === undefined) return loadModel(key)
  const { signal } = modelLoad
  return loadScene(key, best).catch((error) => {
    if (signal.aborted) throw error
    return loadModel(key)
  })
}

type ArchiveRecord = [archive: string, offset: number, bytes: number]
const modelArchives: Record<string, ArchiveRecord> = import.meta.env.CUBY_MODEL_ARCHIVES ?? {}
const archiveFiles = new Map<string, Promise<Blob>>()
const archiveModels = new Map<string, Promise<PackedModel>>()
let modelLoad = new AbortController()

function loadArchiveModel(name: string, [archive, offset, bytes]: ArchiveRecord): Promise<PackedModel> {
  const model = archiveModels.get(name)
  if (model) return model
  let file = archiveFiles.get(archive)
  if (!file) {
    const path = assetUrl(`models/${archive}`)
    const timeout = AbortSignal.timeout(LOAD_TIMEOUT_MS)
    const signal = AbortSignal.any?.([modelLoad.signal, timeout]) ?? timeout
    file = fetch(path, { signal }).then((response) => {
      if (!response.ok) throw new Error(`Model archive ${path} returned ${response.status}`)
      return response.blob()
    }).catch((error) => {
      if (archiveFiles.get(archive) === file) archiveFiles.delete(archive)
      throw error
    })
    archiveFiles.set(archive, file)
  }
  // The build supplies the byte ranges. Keep the backing Blob for later rooms,
  // and deserialize only requested records without materializing the archive text.
  const record = file.then((blob) => {
    if (offset + bytes > blob.size) throw new Error(`Model ${name} is missing from ${archive}`)
    return new Response(blob.slice(offset, offset + bytes)).json() as Promise<PackedModel>
  }).catch((error) => {
    if (archiveModels.get(name) === record) archiveModels.delete(name)
    throw error
  })
  archiveModels.set(name, record)
  return record
}

async function fetchModelDocument(url: string): Promise<PackedModel> {
  const name = url.split('/').at(-1)!
  const archive = modelArchives[name]
  if (archive) return loadArchiveModel(name, archive)
  const timeout = AbortSignal.timeout(LOAD_TIMEOUT_MS)
  const signal = AbortSignal.any?.([modelLoad.signal, timeout]) ?? timeout
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Model ${url} returned ${response.status}`)
  return response.json()
}

function parseModelDocument(document: ModelDocument, url: string, sharedMaterials: readonly string[] = []): Promise<GLTF> {
  if (sharedMaterials.length && document.materials) {
    // These surfaces are assigned the room's shared materials after loading. Leave
    // the source maps available for the full-detail variant and individual edits.
    const omitMaps = (properties: unknown) => properties && typeof properties === 'object'
      ? Object.fromEntries(Object.entries(properties).filter(([key]) => !key.endsWith('Texture'))) : properties
    document = {
      ...document,
      materials: document.materials.map((material) => {
        if (!material.name || !sharedMaterials.includes(material.name)) return material
        const { pbrMetallicRoughness, extensions, ...properties } = material
        return {
          ...omitMaps(properties) as Record<string, unknown>,
          pbrMetallicRoughness: omitMaps(pbrMetallicRoughness),
          extensions: extensions && typeof extensions === 'object'
            ? Object.fromEntries(Object.entries(extensions).map(([key, value]) => [key, omitMaps(value)])) : extensions,
        }
      }),
    }
  }
  // Three accepts parsed glTF objects. The declaration only lists string and ArrayBuffer.
  return loader.parseAsync(document as unknown as string, THREE.LoaderUtils.extractUrlBase(url))
}

async function parsePackedModel(url: string, level: number, primary: number): Promise<GLTF> {
  let file = packedFiles.get(url)
  if (!file) {
    file = fetchModelDocument(url).catch((error) => {
      if (packedFiles.get(url) === file) packedFiles.delete(url)
      throw error
    })
    packedFiles.set(url, file)
  }
  const suffix = level === 0 ? 'full' : `lod${level}`
  const geometry = primary !== 0 && level !== primary ? fetchModelDocument(url.replace(/\.json$/, `-${suffix}.json`)) : undefined
  const [{ extras, ...base }, external] = await Promise.all([file, geometry])
  const { cubyLods, cubyLevel, ...baseExtras } = extras ?? {}
  const variant = external ?? cubyLods?.[level]
  if (level !== primary && !variant) throw new Error(`Missing LOD ${level} in ${url}`)
  const gltf = variant ? {
    ...variant,
    images: variant.images?.map(({ source, ...image }) => {
      if (source === undefined) return image
      const uri = base.images?.[source]?.uri
      if (!uri) throw new Error(`Missing image ${source} in ${url}`)
      return { ...image, uri }
    }),
  } : { ...base, extras: baseExtras }
  return parseModelDocument(gltf, url)
}

/** Load a cached scene root. Clone or instance it before modifying it. */
export function loadModel(key: string, sharedMaterials: readonly string[] = []): Promise<THREE.Group> {
  const variant = /^(.+)-lod(\d+)$/.exec(key)
  if (variant) {
    const level = Number(variant[2])
    if (lods[variant[1]]?.levels.includes(level)) return loadScene(variant[1], level)
  }
  return loadScene(key, 0, sharedMaterials)
}

function loadScene(key: string, level = 0, sharedMaterials: readonly string[] = []): Promise<THREE.Group> {
  const url = assetUrl(`models/${key}.json`)
  const cacheKey = sharedMaterials.length
    ? `${url}:${level}:${JSON.stringify([...sharedMaterials].sort())}` : `${url}:${level}`
  const cached = cache.get(cacheKey)
  if (cached) return cached

  pending++
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Model ${cacheKey} timed out`)), LOAD_TIMEOUT_MS)
  })
  const entry = lods[key]
  // FileLoader registers a pending URL before constructing its Request. A synchronous URL
  // failure there leaves later callers waiting for a request that never started.
  const load = entry ? parsePackedModel(url, level, entry.primary)
    : fetchModelDocument(url).then((document) => parseModelDocument(document, url, sharedMaterials))
  const scene = Promise.race([load, timeout]).then(({ scene, parser }) => {
    const indices = furnitureIndices[level ? `${key}-lod${level}` : key]
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const part = indices && parser.associations.get(m)
      const lod = part && indices[`${part.meshes}:${part.primitives}`]
      if (lod) furnitureLod.set(m.geometry, lod)
      m.castShadow = true
      m.receiveShadow = true
      const mat = m.material as THREE.MeshStandardMaterial
      if (mat.map) mat.map.anisotropy = 4
      if (mat.alphaTest > 0 || mat.transparent) {
        // Foliage uses alpha testing on both sides.
        mat.transparent = false
        mat.alphaTest = Math.max(0.4, mat.alphaTest)
        mat.side = THREE.DoubleSide
        mat.alphaToCoverage = true
      }
    })
    return scene
  }).catch((error) => {
    if (cache.get(cacheKey) === scene) cache.delete(cacheKey)
    throw error
  }).finally(() => {
    clearTimeout(timer)
    pending--
  })
  cache.set(cacheKey, scene)
  return scene
}

export interface MeshPart { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4; name: string }

/** flatten a loaded model into (geometry, material, local matrix) parts, optionally only nodes whose name starts with `prefix` */
export function modelParts(root: THREE.Object3D, prefix?: string): MeshPart[] {
  const parts: MeshPart[] = []
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    if (prefix) {
      let n: THREE.Object3D | null = m, ok = false
      while (n) { if (n.name.startsWith(prefix)) { ok = true; break } n = n.parent }
      if (!ok) return
    }
    parts.push({ geometry: m.geometry, material: m.material as THREE.Material, matrix: m.matrixWorld.clone(), name: m.name })
  })
  return parts
}

export function variantNames(root: THREE.Object3D): string[] {
  const s = new Set<string>()
  root.traverse((o) => { if (/^variant_[a-z]+$/.test(o.name)) s.add(o.name) }) // not the per-primitive children (variant_a_1, ...)
  return [...s].sort()
}
