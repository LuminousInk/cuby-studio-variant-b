import * as THREE from 'three'
import { WebGLPathTracer } from 'three-gpu-pathtracer'

// Progressive GPU path tracing of the current view (three-gpu-pathtracer, WebGL2).
// Instanced vegetation is expanded into plain meshes near the camera (the tracer ignores instancing);
// lawn blades and the distant forest ring stay out (the lawn texture and sky carry them).

/**
 * The tracer merges every geometry into one float buffer by copying raw attribute arrays, so quantized
 * glTF data (normalized Int16 positions, interleaved buffers, as in the Poly Haven models) must be expanded
 * to plain Float32 first — otherwise raw integers become coordinates (±32 km triangles that wall off the sky).
 * Per-instance attributes are dropped.
 */
const floatCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
function floatGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = floatCache.get(g)
  if (hit) return hit
  const plain = Object.values(g.attributes).every((a) => !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !a.normalized && (a as THREE.BufferAttribute).array instanceof Float32Array && !(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute)
  let out = g
  if (!plain) {
    out = new THREE.BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes)) {
      if ((a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) continue
      const n = a.count, k = a.itemSize, arr = new Float32Array(n * k)
      for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) arr[i * k + c] = a.getComponent(i, c)
      out.setAttribute(name, new THREE.BufferAttribute(arr, k))
    }
    if (g.index) out.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array as ArrayLike<number>), 1))
    for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex)
  }
  floatCache.set(g, out)
  return out
}

export interface PhotoOptions { scale: number; bounces: number; radius: number }

export class PhotoRenderer {
  readonly tracer: WebGLPathTracer
  readonly scene = new THREE.Scene()
  private built = false
  private readonly camera: THREE.PerspectiveCamera
  active = false

  constructor(renderer: THREE.WebGLRenderer, private src: THREE.Scene, camera: THREE.PerspectiveCamera, private opts: PhotoOptions) {
    this.camera = camera.clone()
    this.tracer = new WebGLPathTracer(renderer)
    this.tracer.bounces = opts.bounces
    this.tracer.transmissiveBounces = 6
    this.tracer.filterGlossyFactor = 0.4
    this.tracer.renderScale = opts.scale
    this.tracer.tiles.set(2, 2)
    this.tracer.minSamples = 1
    this.tracer.renderDelay = 0
    this.tracer.fadeDuration = 300
    this.tracer.multipleImportanceSampling = true
  }

  get samples(): number { return this.tracer.samples }

  /** copy the visible world (expanding instances near the camera) into the tracer's scene */
  async build(onProgress?: (p: number) => void): Promise<void> {
    const cam = this.camera
    this.scene.clear()
    // the tracer samples an equirect environment directly (a PMREM cube-UV texture would need shader chunks
    // three r187 no longer ships): hand it the source HDR sky for both lighting and background
    const sky = (this.src.background as THREE.Texture | null)
    this.scene.environment = sky && (sky as THREE.DataTexture).isDataTexture ? sky : this.src.environment
    this.scene.background = sky
    this.scene.environmentIntensity = this.src.environmentIntensity
    this.scene.backgroundIntensity = this.src.backgroundIntensity
    this.scene.environmentRotation.copy(this.src.environmentRotation)
    this.scene.backgroundRotation.copy(this.src.backgroundRotation)
    const camPos = cam.position
    const r2 = this.opts.radius * this.opts.radius
    const m4 = new THREE.Matrix4()
    const tmp = new THREE.Vector3()
    const list: THREE.Object3D[] = []
    this.src.updateMatrixWorld(true)
    this.src.traverseVisible((o) => list.push(o))
    // match the live view's shadows: what casts no shadow there (far trees, anything outside the sun's
    // shadow box) casts none here either, so a low golden sun still reaches the house through the forest
    const sun = list.find((o) => (o as THREE.DirectionalLight).isDirectionalLight && (o as THREE.DirectionalLight).castShadow) as THREE.DirectionalLight | undefined
    const sc = sun?.shadow.camera as THREE.OrthographicCamera | undefined
    const pv = new THREE.Vector3()
    const inShadowBox = (p: THREE.Vector3, r: number): boolean => {
      if (!sc) return true
      pv.copy(p).applyMatrix4(sc.matrixWorldInverse)
      return pv.x > sc.left - r && pv.x < sc.right + r && pv.y > sc.bottom - r && pv.y < sc.top + r
    }
    const shadowless = new Map<THREE.Material, THREE.Material>()
    const noShadow = (m: THREE.Material | THREE.Material[]): THREE.Material | THREE.Material[] => {
      if (Array.isArray(m)) return m.map((x) => noShadow(x) as THREE.Material)
      let c = shadowless.get(m)
      if (!c) { c = m.clone(); (c as unknown as { castShadow: boolean }).castShadow = false; shadowless.set(m, c) }
      return c
    }
    for (const o of list) {
      const light = o as THREE.Light
      if (light.isLight) {
        if ((light as THREE.DirectionalLight).isDirectionalLight || (light as THREE.SpotLight).isSpotLight || (light as THREE.PointLight).isPointLight) {
          const c = light.clone() as THREE.Light
          c.matrixAutoUpdate = false
          c.matrix.copy(light.matrixWorld)
          if ((c as THREE.DirectionalLight).target) {
            const t = new THREE.Object3D(); t.position.copy((light as THREE.DirectionalLight).target.getWorldPosition(new THREE.Vector3())); this.scene.add(t)
            ;(c as THREE.DirectionalLight).target = t
          }
          this.scene.add(c)
        }
        continue
      }
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.name === 'lawnBlades' || mesh.userData.rasterOnly) continue
      if ((mesh.material as THREE.Material).name === '__marker') continue
      const inst = mesh as THREE.InstancedMesh
      if (inst.isInstancedMesh) {
        // expand instances within the radius of the camera
        if (!inst.geometry.boundingSphere) inst.geometry.computeBoundingSphere()
        const r0 = inst.geometry.boundingSphere?.radius ?? 1
        const base = floatGeometry(inst.geometry)
        // light geometry (card conifers, ~1k triangles) is kept at any distance so the forest still frames the shot
        const tris = (base.index ? base.index.count : base.getAttribute('position').count) / 3
        const reach2 = tris < 2500 ? 250 * 250 : r2
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, m4)
          m4.premultiply(inst.matrixWorld)
          tmp.setFromMatrixPosition(m4)
          if (tmp.distanceToSquared(camPos) > reach2) continue
          const g = base.clone()
          g.applyMatrix4(m4)
          const casts = inst.castShadow && inShadowBox(tmp, r0 * m4.getMaxScaleOnAxis())
          this.scene.add(new THREE.Mesh(g, casts ? inst.material : noShadow(inst.material)))
        }
        continue
      }
      const copy = new THREE.Mesh(floatGeometry(mesh.geometry), mesh.castShadow ? mesh.material : noShadow(mesh.material))
      copy.matrixAutoUpdate = false
      copy.matrix.copy(mesh.matrixWorld)
      copy.matrixWorld.copy(mesh.matrixWorld)
      this.scene.add(copy)
    }
    // material textures are packed into one 2D-array texture; keep it within a sane GPU budget
    const sources = new Set<unknown>()
    this.scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as unknown as Record<string, unknown> | undefined
      if (!mat || !(o as THREE.Mesh).isMesh) return
      for (const k in mat) { const v = mat[k] as THREE.Texture | null; if (v && v.isTexture) sources.add(v.source) }
    })
    const layers = sources.size
    // largest layer size that fits the budget (foliage cut-outs need resolution more than anything else)
    const budget = this.opts.scale < 1 ? 128 : 320 // MB
    const size = [1024, 768, 512, 384].find((sz) => (layers * sz * sz * 4) / 1048576 <= budget) ?? 256
    this.tracer.textureSize.set(size, size)
    onProgress?.(0.3)
    await new Promise((r) => setTimeout(r, 30))
    this.tracer.setScene(this.scene, this.camera)
    this.built = true
    onProgress?.(1)
  }

  setCamera(camera: THREE.PerspectiveCamera): void {
    this.camera.copy(camera)
    this.camera.updateMatrixWorld()
    if (this.built) { this.tracer.setCamera(this.camera); this.tracer.updateCamera() }
  }

  render(): void { if (this.built && this.active) this.tracer.renderSample() }

  reset(): void { this.tracer.reset() }

  dispose(): void { this.tracer.dispose(); this.scene.clear() }
}
