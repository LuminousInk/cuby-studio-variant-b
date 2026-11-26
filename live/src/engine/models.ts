import * as THREE from 'three'
import { GLTFLoader, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder as WasmMeshopt } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { MeshoptDecoder as JsMeshopt } from './vendor/meshoptReference.js'
import { assetUrl } from './materials'

// The artifact viewer runs pages under a strict Content-Security-Policy: fetch() of data: URLs and WebAssembly
// compilation can both be refused. The packed models keep their mesh buffer as a base64 data: URI inside the glTF
// JSON and some are meshopt-compressed, so (1) data: buffers are decoded here in JS instead of being fetched, and
// (2) the WASM meshopt decoder is used only if it actually instantiates — otherwise the pure-JS reference decoder.

type MeshoptLike = { decodeGltfBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array, mode: string, filter?: string): void }
let meshoptImpl: MeshoptLike = JsMeshopt
let meshoptKind = 'js'
const meshoptReady: Promise<void> = Promise.race([
  WasmMeshopt.ready.then(() => true),
  new Promise<boolean>((r) => setTimeout(() => r(false), 3000)),
]).catch(() => false).then((wasm) => { if (wasm) { meshoptImpl = WasmMeshopt as unknown as MeshoptLike; meshoptKind = 'wasm' } })
const meshopt = {
  supported: true,
  ready: meshoptReady,
  decodeGltfBuffer: (target: Uint8Array, count: number, size: number, source: Uint8Array, mode: string, filter?: string) =>
    meshoptImpl.decodeGltfBuffer(target, count, size, source, mode, filter),
}
/** which meshopt decoder ended up in use ('wasm' | 'js'), for diagnostics */
export const meshoptDecoderKind = (): string => meshoptKind

function dataUriToArrayBuffer(uri: string): ArrayBuffer {
  const comma = uri.indexOf(',')
  const meta = uri.slice(5, comma), body = uri.slice(comma + 1)
  if (!meta.endsWith(';base64')) return new TextEncoder().encode(decodeURIComponent(body)).buffer as ArrayBuffer
  const bin = atob(body)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

const loader = new GLTFLoader()
loader.setMeshoptDecoder(meshopt as unknown as Parameters<GLTFLoader['setMeshoptDecoder']>[0])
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
let pending = 0
export function modelsPending(): number { return pending }

/** load assets/models/<key>.json (glTF JSON + webp textures) once; returns the scene root (do not mutate; clone or instance it) */
export function loadModel(key: string): Promise<THREE.Group> {
  let p = cache.get(key)
  if (!p) {
    pending++
    p = new Promise<THREE.Group>((resolve, reject) => {
      // never let one stalled download hold the whole load: give up after a generous timeout
      let settled = false
      const timer = setTimeout(() => { if (!settled) { settled = true; pending--; cache.delete(key); reject(new Error(`model ${key} timed out`)) } }, LOAD_TIMEOUT_MS)
      loader.load(assetUrl(`models/${key}.json`), (gltf) => {
        if (settled) return
        settled = true; clearTimeout(timer)
        pending--
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) {
            m.castShadow = true
            m.receiveShadow = true
            const mat = m.material as THREE.MeshStandardMaterial
            if (mat.map) mat.map.anisotropy = 4
            if (mat.alphaTest > 0 || mat.transparent) {
              // foliage: alpha-test, no blending, both sides
              mat.transparent = false
              mat.alphaTest = Math.max(0.4, mat.alphaTest)
              mat.side = THREE.DoubleSide
              mat.alphaToCoverage = true
            }
          }
        })
        resolve(gltf.scene)
      }, undefined, (e) => { if (settled) return; settled = true; clearTimeout(timer); pending--; cache.delete(key); reject(e) })
    })
    cache.set(key, p)
  }
  return p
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
