import * as THREE from 'three'
import type { Finishes, HomeSpec, V2, ViewSpec } from '../model/spec'
import { INTERIOR_MATS, MaterialLibrary, setMaxAnisotropy, texturesPending } from './materials'
import { RoomProbes } from './probes'
import { Post } from './post'
import { pickQuality, type Quality } from './quality'
import { clearSkyCache, envRotationFor, hourForElevation, loadHdri, lookFor, sunAt, sunVector, type TimeKey } from './sky'
import { buildHome, type BuiltHome } from '../builder/buildHome'
import { buildTerrain, makeGround, type GroundFn, type TerrainResult } from '../landscape/terrain'
import { buildVegetation } from '../landscape/vegetation'
import { buildLawn, updateLawnLod, windUniforms } from '../landscape/lawn'
import { placeFurniture } from '../furniture/catalog'
import { modelsPending } from './models'
import { expandInstanceBatch, isInstanceBatch } from './instances'
import { Navigator, type NavMode } from '../nav/Navigator'
import type { PhotoRenderer } from './photo'

// three r187 rotates its PCF kernel per pixel with interleaved gradient noise (meant to be averaged by TAA); without
// temporal accumulation that reads as speckled shadow edges and sun patches. Use a fixed tent-weighted 3x3 kernel.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /\/\/ Use IGN to rotate sampling pattern per pixel[\s\S]*?\) \* 0\.2;/,
  `vec2 st = radius * 0.5 + texelSize * 0.75;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy, shadowCoord.z ) ) * 4.0 +
					( texture( shadowMap, vec3( shadowCoord.xy + vec2( st.x, 0.0 ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( st.x, 0.0 ), shadowCoord.z ) ) +
					  texture( shadowMap, vec3( shadowCoord.xy + vec2( 0.0, st.y ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( 0.0, st.y ), shadowCoord.z ) ) ) * 2.0 +
					texture( shadowMap, vec3( shadowCoord.xy + st, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - st, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( st.x, - st.y ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy + vec2( - st.x, st.y ), shadowCoord.z ) )
				) * ( 1.0 / 16.0 );`)

export interface EngineEvents {
  onProgress?: (p: number, label: string) => void
  onModeChange?: (m: NavMode) => void
  onRoomChange?: (room: string | null) => void
  /** time of day changed (hours) */
  onHour?: (hour: number) => void
  /** the GPU dropped the WebGL context (true) / it came back and the scene is being rebuilt (false) */
  onContextLost?: (lost: boolean) => void
}

const JITTER_SIZE = new THREE.Vector2()
/** radical inverse in base b: the low-discrepancy sequence TAA jitters with */
function halton(i: number, b: number): number {
  let f = 1, r = 0
  while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) }
  return r
}

export class Engine {
  readonly canvas: HTMLCanvasElement
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly lib: MaterialLibrary
  readonly quality: Quality
  readonly post: Post
  readonly sun: THREE.DirectionalLight
  readonly nav: Navigator
  spec: HomeSpec | null = null
  home: BuiltHome | null = null
  terrain: TerrainResult | null = null
  ground: GroundFn = () => 0
  time: TimeKey = 'golden'
  private world = new THREE.Group()
  private interiorLights = new THREE.Group()
  private timer = new THREE.Clock()
  private raf = 0
  private loadToken = 0
  private dprScale = 1
  private frameTimes: number[] = []
  events: EngineEvents = {}
  private disposed = false
  photo: PhotoRenderer | null = null
  /** per-room light capture (null on the low tier) */
  readonly probes: RoomProbes | null
  private lawnObj: THREE.Object3D | null = null
  private lodEye = new THREE.Vector3(1e9, 0, 0)
  private vegObj: THREE.Object3D | null = null
  private hourChangedAt = 0

  constructor(canvas: HTMLCanvasElement, opts: { quality?: string | null } = {}) {
    this.canvas = canvas
    this.quality = pickQuality(opts.quality)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: true })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // the scene is static: render the shadow map only when the sun, the house or the loaded assets change
    this.renderer.shadowMap.autoUpdate = false
    setMaxAnisotropy(Math.min(this.quality.aniso, this.renderer.capabilities.getMaxAnisotropy()))
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 4000)
    this.lib = new MaterialLibrary(this.quality.tier !== 'high', this.quality.tier === 'low' && this.quality.msaa === 0)
    this.scene.add(this.world, this.interiorLights)
    // sun
    this.sun = new THREE.DirectionalLight('#ffd2a0', 3)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize)
    this.sun.shadow.bias = -0.0002
    this.sun.shadow.normalBias = 0.025
    this.sun.shadow.radius = this.quality.tier === 'high' ? 3 : 2
    this.scene.add(this.sun, this.sun.target)
    this.scene.fog = new THREE.Fog('#d6c9b6', 90, 900)
    this.post = new Post(this.renderer, this.scene, this.camera, this.quality)
    this.probes = this.quality.probe ? new RoomProbes(this.renderer, this.quality.probe) : null
    this.nav = new Navigator(this.camera, canvas, () => this.ground, this.quality)
    this.nav.onModeChange = (m) => { this.applyModeVisibility(m); this.applyRoomLight(); this.events.onModeChange?.(m) }
    this.nav.onRoomChange = (r) => { this.setIndoors(r !== null); this.trackRoom(r); this.events.onRoomChange?.(r) }
    this.resize()
    window.addEventListener('resize', this.resize)
    // phones drop WebGL contexts under memory pressure / backgrounding: pause, then rebuild everything on restore
    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)
    this.loop()
  }

  private contextLost = false
  private onContextLost = (e: Event): void => { e.preventDefault(); this.contextLost = true; this.events.onContextLost?.(true) }
  private onContextRestored = (): void => {
    this.contextLost = false
    clearSkyCache()
    this.shadowsDirty = true
    const spec = this.spec
    if (spec) void this.loadHome(spec, this.lib.finishes ?? undefined).then(() => this.setHour(this.hour)).then(() => this.events.onContextLost?.(false))
  }

  // ------------------------------------------------------------------------------------------
  resize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr) * this.dprScale
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.post.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private loop = (): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(0.1, this.timer.getDelta())
    if (this.contextLost) return
    if (this.photo?.active) { if (this.stillFrames) { this.stillFrames = 0; this.camera.updateProjectionMatrix() } this.photo.render(); return }
    // foliage holds its pose while a still view accumulates (swaying leaves would ghost in the average)
    if (!(this.post.accum && this.stillFrames > 0)) windUniforms.uTime.value += dt
    this.nav.update(dt)
    if (this.lawnObj && this.camera.position.distanceToSquared(this.lodEye) > 1) { this.lodEye.copy(this.camera.position); updateLawnLod(this.lawnObj, this.lodEye) }
    const pending = texturesPending() + modelsPending()
    if (pending !== this.lastPending) { this.lastPending = pending; this.shadowsDirty = true }
    // Room light follows the sun after it settles. Phones capture the occupied room on demand.
    if (this.probes && this.home && this.hourChangedAt && performance.now() - this.hourChangedAt > 350) {
      this.hourChangedAt = 0
      this.probes.invalidate(this.home.rooms)
    }
    const currentRoomOnly = this.quality.tier !== 'high'
    const capturePending = this.probes && (currentRoomOnly
      ? this.nav.mode === 'walk' && this.probes.currentPending
      : this.probes.pending)
    if (this.shadowsDirty || pending > 0 || (capturePending && this.nav.mode === 'walk')) this.post.accum?.reset()
    if (this.shadowsDirty) { this.renderer.shadowMap.needsUpdate = true; this.shadowsDirty = false }
    if (capturePending && !this.renderer.shadowMap.needsUpdate) {
      this.probes?.step(this.scene, [this.lawnObj, this.vegObj].filter((o): o is THREE.Object3D => !!o), 1, currentRoomOnly)
    }
    const target = this.baseExposure * (this.indoors && this.nav.mode === 'walk' ? (this.night ? 1.3 : this.probes ? 1.45 : 2.1) : 1)
    this.exposureNow += (target - this.exposureNow) * Math.min(1, dt * 2.5)
    this.post.exposure.exposure = this.exposureNow
    this.jitter()
    this.post.render(dt)
    // the sub-pixel shear belongs to the render only: raycasts, labels and photo mode see the true projection
    if (this.stillFrames > 2) this.camera.updateProjectionMatrix()
    this.adaptResolution(dt)
  }

  private stillFrames = 0
  private stillAt = new THREE.Matrix4()
  private stillLens = ''
  /**
   * While the camera holds still, offset the projection by a sub-pixel Halton(2,3) step each frame so the
   * accumulation pass (post.ts) supersamples the view; any camera or lens change drops straight back to plain frames.
   */
  private jitter(): void {
    const acc = this.post.accum
    if (!acc) return
    const cam = this.camera
    cam.updateMatrixWorld()
    const lens = `${cam.fov}|${cam.aspect}|${cam.zoom}|${cam.near}|${cam.far}`
    const a = cam.matrixWorld.elements, b = this.stillAt.elements
    let moved = lens !== this.stillLens
    for (let i = 0; i < 16 && !moved; i++) if (Math.abs(a[i] - b[i]) > 4e-5) moved = true
    if (moved) {
      this.stillAt.copy(cam.matrixWorld)
      this.stillLens = lens
      this.stillFrames = 0
      acc.reset()
      cam.updateProjectionMatrix()
      return
    }
    this.stillFrames++
    if (this.stillFrames < 3) { acc.reset(); return } // let damping settle before averaging
    // shear the projection by a sub-pixel step (the TAA way) rather than setViewOffset, which other passes read
    const i = (this.stillFrames % 16) + 1
    const size = this.renderer.getDrawingBufferSize(JITTER_SIZE)
    cam.updateProjectionMatrix()
    const e = cam.projectionMatrix.elements
    e[8] += (2 * (halton(i, 2) - 0.5)) / size.x
    e[9] += (2 * (halton(i, 3) - 0.5)) / size.y
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }

  /** keep phones smooth: drop the render scale when frames are slow, recover when fast */
  private adaptResolution(dt: number): void {
    // every change reallocates the post-processing targets (a visible hitch), so change rarely and only on a trend
    if (performance.now() - this.loadedAt < 4000) return
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 90) return
    const sorted = [...this.frameTimes].sort((a, b) => a - b)
    const median = sorted[sorted.length >> 1]
    this.frameTimes.length = 0
    const slow = median > 1 / 26, fast = median < 1 / 52
    this.slowWindows = slow ? this.slowWindows + 1 : 0
    this.fastWindows = fast ? this.fastWindows + 1 : 0
    const before = this.dprScale
    if (this.slowWindows >= 2 && this.dprScale > 0.75) { this.dprScale = Math.max(0.75, this.dprScale - 0.1); this.slowWindows = 0 }
    else if (this.fastWindows >= 3 && this.dprScale < 1) { this.dprScale = Math.min(1, this.dprScale + 0.1); this.fastWindows = 0 }
    if (before !== this.dprScale) this.resize()
  }
  private slowWindows = 0
  private fastWindows = 0
  private loadedAt = 0
  private lastPending = -1
  private shadowsDirty = true
  private night = false
  private lightsOn = false
  private roomLights: THREE.PointLight[] = []
  private sconceLights: THREE.SpotLight[] = []

  private get mobileRenderer(): THREE.WebGLRenderer | undefined {
    return this.quality.tier === 'high' ? undefined : this.renderer
  }

  // ------------------------------------------------------------------------------------------
  async loadHome(spec: HomeSpec, finishes?: Finishes, viewId?: string): Promise<void> {
    const token = ++this.loadToken
    const progress = (p: number, l: string) => { if (token === this.loadToken) this.events.onProgress?.(p, l) }
    progress(0.05, 'Preparing site')
    // clear the previous home
    this.clearWorld()
    this.spec = spec
    this.lib.applyFinishes(finishes ?? spec.finishes)
    this.ground = makeGround(spec.site)
    // house
    progress(0.15, 'Building the house')
    this.home = buildHome(spec, this.lib, this.ground)
    this.world.add(this.home.root)
    this.buildLightPool()
    // terrain (exclude footprint + platforms from the lawn)
    const excl = [...this.home.footprint, ...(spec.platforms ?? []).map((p) => p.poly)]
    this.terrain = buildTerrain(spec.site, this.ground, this.lib, excl, this.quality.tier === 'low')
    this.world.add(this.terrain.group)
    this.nav.setWorld({ home: this.home, terrain: this.terrain.mesh, spec })
    // camera to the first view immediately so something is on screen
    const view = spec.views.find((v) => v.id === viewId) ?? spec.views[0]
    this.nav.jumpTo(view, { immediate: true })
    progress(0.3, 'Lighting')
    await this.setTime(spec.site.sky as TimeKey, true)
    if (token !== this.loadToken) return
    // furniture + vegetation stream in
    progress(0.45, 'Furnishing')
    const furn = await placeFurniture(spec, this.lib, this.home, this.ground, { renderer: this.mobileRenderer, tier: this.quality.tier })
    if (token !== this.loadToken) { this.disposeBatches(furn); return }
    this.furnitureRoot = furn
    this.world.add(furn)
    progress(0.65, 'Planting')
    const centre: [number, number] = [(this.home.bounds.min.x + this.home.bounds.max.x) / 2, (this.home.bounds.min.z + this.home.bounds.max.z) / 2 + 2]
    if (spec.site.ground === 'lawn' || spec.site.ground === 'meadow') {
      const lawn = buildLawn({ ground: this.ground, lawnAt: this.terrain.lawnAt, count: this.quality.grass, centre, radius: 30, renderer: this.mobileRenderer })
      this.world.add(lawn)
      this.lawnObj = lawn
      this.lodEye.set(1e9, 0, 0)
    }
    const dbg = new URLSearchParams(location.search).get('skip') ?? ''
    if (dbg.includes('veg')) { spec = { ...spec, site: { ...spec.site, trees: dbg.includes('trees') ? [] : spec.site.trees, forest: dbg.includes('forest') ? undefined : spec.site.forest, beds: dbg.includes('beds') ? [] : spec.site.beds } } }
    const mobile = this.mobileRenderer ? { renderer: this.mobileRenderer, low: this.quality.tier === 'low' } : undefined
    try {
      const veg = await buildVegetation(spec.site, { ground: this.ground, lawnAt: this.terrain.lawnAt, clear: excl, forestScale: this.quality.forest, grassCount: 0, mobile, stations: spec.views.filter((v) => v.mode === 'orbit').map((v) => [v.pos[0], v.pos[2]] as V2) })
      if (token !== this.loadToken) { this.disposeBatches(veg); return }
      this.world.add(veg)
      this.vegObj = veg
    } catch (e) {
      // the house is still worth showing without its garden
      console.warn('planting failed', e)
      if (token !== this.loadToken) return
    }
    this.fitShadow()
    this.applyModeVisibility(this.nav.mode)
    progress(0.9, 'Textures')
    await this.waitForAssets(token)
    if (token !== this.loadToken) return
    this.shadowsDirty = true
    this.refreshRoomLight()
    this.loadedAt = performance.now()
    progress(1, 'Ready')
  }

  private furnitureRoot: THREE.Group | null = null

  /** fast path for the editor: rebuild only the house + furniture from an edited spec */
  async rebuild(spec: HomeSpec, finishes?: Finishes): Promise<void> {
    if (!this.home || !this.terrain) return
    const token = ++this.loadToken
    this.spec = spec
    const old = this.home
    const next = buildHome(spec, this.lib, this.ground)
    this.world.remove(old.root)
    old.dispose()
    this.home = next
    this.world.add(next.root)
    if (finishes) this.lib.applyFinishes(finishes)
    this.nav.setWorld({ home: next, terrain: this.terrain.mesh, spec })
    const furn = await placeFurniture(spec, this.lib, next, this.ground, { renderer: this.mobileRenderer, tier: this.quality.tier })
    if (token !== this.loadToken) { this.disposeBatches(furn); return }
    if (this.furnitureRoot) {
      this.world.remove(this.furnitureRoot)
      this.disposeBatches(this.furnitureRoot)
    }
    this.furnitureRoot = furn
    this.world.add(furn)
    this.applyModeVisibility(this.nav.mode)
    this.buildLightPool()
    this.refreshRoomLight()
    this.setNightLights(lookFor(sunAt(this.hour, this.spec?.site.sunAzimuth ?? -60, this.spec?.site.sunElevation ?? 15).el).lights, this.night)
    this.fitShadow()
  }

  /** binary glTF of the house + furniture (for CAD / other tools) */
  async exportGLB(): Promise<Blob> {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    const root = new THREE.Group()
    if (this.home) root.add(this.home.root.clone(true))
    if (this.furnitureRoot) {
      const furniture = new THREE.Group()
      for (const child of this.furnitureRoot.children) {
        furniture.add(isInstanceBatch(child) ? expandInstanceBatch(child) : child.clone(true))
      }
      root.add(furniture)
    }
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh && mesh.material === this.lib.m.glass) mesh.material = this.lib.physicalGlass
    })
    const out = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true })
    return new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' })
  }

  private async waitForAssets(token: number): Promise<void> {
    for (let i = 0; i < 200 && token === this.loadToken; i++) {
      if (texturesPending() === 0 && modelsPending() === 0) return
      await new Promise((r) => setTimeout(r, 100))
    }
  }

  /** interior surfaces + every furniture material receive the captured room light */
  private refreshRoomLight(): void {
    if (!this.probes || !this.home) return
    const mats: THREE.Material[] = INTERIOR_MATS.map((k) => this.lib.m[k])
    this.furnitureRoot?.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) mats.push(...(Array.isArray(m) ? m : [m])) })
    this.probes.setMaterials(mats)
    this.probes.invalidate(this.home.rooms)
    this.applyRoomLight()
  }

  private roomKey: string | null = null
  private trackRoom(name: string | null): void {
    const feet = this.camera.position.y - 1.62
    const room = name ? this.home?.rooms.find((r) => r.name === name && Math.abs(r.floorY - feet) < 0.8) : undefined
    this.roomKey = room ? RoomProbes.key(room) : null
    this.applyRoomLight()
  }

  /** room light only while walking inside; outside and in plan view the sky lights everything */
  private applyRoomLight(): void {
    if (!this.probes) return
    const key = this.nav.mode === 'walk' ? this.roomKey : null
    this.probes.current = key
    this.probes.apply(key)
  }

  private disposeBatches(root: THREE.Object3D): void {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh && mesh.userData.ownsBatchGeometry) mesh.geometry.dispose()
      if (!isInstanceBatch(o)) return
      if (!o.parent || !isInstanceBatch(o.parent)) o.dispose()
      o.geometry.dispose()
    })
  }

  private clearWorld(): void {
    this.probes?.clear()
    this.lawnObj = null
    this.vegObj = null
    this.furnitureRoot = null
    for (const c of [...this.world.children]) {
      this.world.remove(c)
      this.disposeBatches(c)
      c.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && !mesh.userData.ownsBatchGeometry) mesh.geometry.dispose()
      })
    }
    this.interiorLights.clear()
    this.home = null
  }

  /** shadow camera hugging the house + near landscape */
  private fitShadow(): void {
    if (!this.home) return
    const b = this.home.bounds.clone().expandByScalar(9)
    const c = b.getCenter(new THREE.Vector3())
    const r = b.getSize(new THREE.Vector3()).length() / 2
    const dir = this.sunDir.clone()
    this.sun.position.copy(c).addScaledVector(dir, r * 2.2)
    this.sun.target.position.copy(c)
    const cam = this.sun.shadow.camera
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r
    cam.near = 0.5; cam.far = r * 4.5
    cam.updateProjectionMatrix()
    this.sun.shadow.needsUpdate = true
    this.shadowsDirty = true
  }

  private sunDir = new THREE.Vector3(0, 1, 0)
  /** exposure for the current sky; walk mode indoors opens up like an eye/camera would */
  private baseExposure = 1
  private exposureNow = 1
  private indoors = false
  setIndoors(v: boolean): void { this.indoors = v }

  /** time of day, hours (see HOUR_MIN / HOUR_MAX in sky.ts) */
  hour = 19.7
  private hourBusy = false
  private hourPending: number | null = null

  /** the hour that recreates one of the named looks for the current home */
  presetHour(t: TimeKey): number {
    if (t === 'day') return 12.5
    if (t === 'dusk') return hourForElevation(2)
    if (t === 'night') return hourForElevation(-12)
    return hourForElevation(this.spec?.site.sunElevation ?? 15)
  }

  async setTime(t: TimeKey, _initial = false): Promise<void> {
    void _initial
    this.time = t
    await this.setHour(this.presetHour(t))
  }

  /** move the sun to `hour` and light the scene to match; cheap enough to call on every slider move */
  async setHour(hour: number): Promise<void> {
    this.hourPending = hour
    if (this.hourBusy) return
    this.hourBusy = true
    try {
      while (this.hourPending !== null) { const h = this.hourPending; this.hourPending = null; await this.applyHour(h) }
    } finally { this.hourBusy = false }
  }

  private async applyHour(hour: number): Promise<void> {
    this.hour = hour
    const spec = this.spec
    const sun = sunAt(hour, spec?.site.sunAzimuth ?? -60, spec?.site.sunElevation ?? 15)
    const look = lookFor(sun.el)
    const qp = new URLSearchParams(location.search)
    const num = (k: string, d: number) => (qp.get(k) !== null ? Number(qp.get(k)) : d)
    const h = await loadHdri(qp.get('hdri') ?? look.hdri, this.renderer)
    const rot = envRotationFor(h, sun.az)
    this.scene.environment = h.env
    this.scene.background = h.texture
    this.scene.environmentRotation.set(0, rot, 0)
    this.scene.backgroundRotation.set(0, rot, 0)
    this.scene.environmentIntensity = num('env', look.env)
    this.scene.backgroundIntensity = look.bg
    // after sunset the key light becomes a faint, cool moon high on the opposite side
    this.sunDir.copy(sun.el > 0 ? sunVector(sun.az, Math.max(sun.el, 1.5)) : sunVector(sun.az + 180, 30))
    this.sun.color.copy(look.sun)
    this.sun.intensity = num('sun', look.sunIntensity)
    ;(this.scene.fog as THREE.Fog).color.copy(look.fog)
    this.baseExposure = num('exp', look.exposure)
    this.night = look.night
    this.setNightLights(look.lights, look.night)
    this.fitShadow()
    this.hourChangedAt = performance.now()
    this.events.onHour?.(hour)
  }

  /** a fixed set of room + sconce lights per home; only their brightness changes, so shaders never recompile mid-drag */
  private buildLightPool(): void {
    this.interiorLights.clear()
    this.lightsOn = false
    this.roomLights = []
    this.sconceLights = []
    if (!this.home) return
    const rooms = [...this.home.rooms].filter((r) => r.area >= 3).sort((a, b) => b.area - a.area).slice(0, this.quality.tier === 'high' ? 8 : 5)
    for (const r of rooms) {
      const l = new THREE.PointLight('#ffc98f', 0, Math.sqrt(r.area) * 2.4, 1.6)
      l.position.set(r.center[0], r.floorY + 2.2, r.center[1])
      l.userData.area = r.area
      this.roomLights.push(l)
    }
    for (const sc of this.home.sconces.slice(0, this.quality.tier === 'high' ? 6 : 3)) {
      const l = new THREE.SpotLight('#ffcf9a', 0, 5, Math.PI / 3, 0.8, 1.5)
      l.position.copy(sc.pos).addScaledVector(sc.dir, 0.05)
      l.target.position.copy(sc.pos).add(new THREE.Vector3(0, -2, 0)).addScaledVector(sc.dir, 0.4)
      this.sconceLights.push(l)
    }
  }

  /** warm interior + sconce lighting for dusk/night (k 0..1) */
  private setNightLights(k: number, night: boolean): void {
    const m = this.lib.m
    m.glow.emissiveIntensity = 0.6 + k * 4
    m.lampShade.emissiveIntensity = k * 0.8
    // real lights only from dusk on: in daylight their pools are invisible but every pixel would still pay for them
    const on = k > 0.3
    if (on !== this.lightsOn) {
      // adding / removing the whole pool happens once when crossing dusk (one recompile), never per slider step
      for (const l of this.roomLights) on ? this.interiorLights.add(l) : this.interiorLights.remove(l)
      for (const l of this.sconceLights) on ? this.interiorLights.add(l, l.target) : this.interiorLights.remove(l, l.target)
      this.lightsOn = on
    }
    for (const l of this.roomLights) l.intensity = (night ? 14 : 6) * k * Math.min(1.6, (l.userData.area as number) / 18)
    for (const l of this.sconceLights) l.intensity = 8 * k
  }

  setFinishes(f: Finishes): void { this.lib.applyFinishes(f) }

  flyTo(view: ViewSpec): void { this.nav.flyTo(view) }

  setMode(m: NavMode): void { this.nav.setMode(m) }

  /** dollhouse / plan: hide roofs + ceilings and cut the walls */
  private applyModeVisibility(m: NavMode): void {
    if (!this.home) return
    this.lib.setWindowCamera(m === 'walk' ? this.camera : null)
    const cut = m === 'plan'
    if (this.home.roofs.visible === cut) this.shadowsDirty = true
    this.home.roofs.visible = !cut
    this.home.ceilings.visible = !cut
    this.renderer.localClippingEnabled = cut
    const plane = cut ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), (this.spec?.levels[0].elevation ?? 0) + 1.25)] : []
    this.home.walls.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) mat.clippingPlanes = plane.length ? plane : null
    })
  }

  screenshot(): string { return this.canvas.toDataURL('image/jpeg', 0.92) }

  /** world -> normalised device coordinates (null when behind the camera) */
  project(p: { x: number; y: number; z: number }): THREE.Vector3 | null {
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera)
    if (v.z > 1) return null
    return v
  }

  /** start progressive path tracing of the current view */
  async startPhoto(onProgress?: (p: number) => void): Promise<void> {
    this.stopPhoto()
    const mobile = this.quality.tier !== 'high'
    const { PhotoRenderer } = await import('./photo')
    this.photo = new PhotoRenderer(this.renderer, this.scene, this.camera, { scale: mobile ? 0.6 : 1, bounces: mobile ? 3 : 5, radius: mobile ? 30 : 55, glass: [this.lib.m.glass, this.lib.physicalGlass] })
    this.photo.setCamera(this.camera)
    await this.photo.build(onProgress)
    this.renderer.toneMapping = THREE.AgXToneMapping
    this.renderer.toneMappingExposure = this.exposureNow * 1.3 // traced shadows get no ambient fill
    this.photo.active = true
  }

  stopPhoto(): void {
    if (!this.photo) return
    this.photo.active = false
    this.photo.dispose()
    this.photo = null
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.toneMappingExposure = 1
  }

  photoSamples(): number { return this.photo?.samples ?? 0 }

  dispose(): void {
    this.disposed = true
    this.loadToken++
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.nav.dispose()
    this.stopPhoto()
    this.clearWorld()
    this.lib.disposeWindowBackdrop()
    this.probes?.dispose()
    this.post.dispose()
    this.renderer.dispose()
  }
}
