import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { EMPTY_EXTERIOR } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import { ExteriorWalls } from './exteriorWalls'
import { Cutaway } from './cutaway'
import type { WallView } from './cutaway'
import { MaterialBalls } from './materialBalls'
import { EMPTY_OPTIONS, optionsExterior, withOptions } from '../model/options'
import type { HomeOptions } from '../model/options'
import { OPTIONAL_SOLAR, type Upgrades } from '../model/configuration'
import { canonicalInterior, hasInteriorPackages, withInteriorPackage } from '../furniture/interiorPackages'
import { hasLaInteriors, laStyleWallPaint } from '../model/homes/laRebuildStyles'
import { isCustomHome } from '../model/homes/overrides'
import type { Finishes, FloorZone, FurnitureItem, HomeSpec, V2, ViewSpec } from '../model/spec'
import type { SurfaceCategory, SurfaceTarget } from '../model/surfaceFinish'
import type { ItemBounds } from '../model/lint'
import { emptyWallPaint } from '../model/wallFinish'
import type { WallPaint } from '../model/wallFinish'
import { interiorPalette, INTERIOR_PALETTES, INTERIOR_MATS, MaterialLibrary, meshMaterialTextures, SceneTextures, setMaxAnisotropy, texturesPending, unloadSceneTextures } from './materials'
import { Firelight } from './firelight'
import type { Hearth } from '../furniture/hearths'
import { tvScreenMaterial } from '../furniture/screens'
import { RoomProbes } from './probes'
import { fetchLightmapData, fetchLightmapManifest } from './lightmaps'
import type { LightmapData, ShellLightmaps } from './lightmaps'
import { lightmapShellKey } from './lightmapFormat'
import type { LightmapManifest, LightmapMesh } from './lightmapFormat'
import { pickedWall, WallFinishes } from './wallFinishes'
import { SurfaceCoatings } from './paintGrain'
import type { ColorTarget, SurfaceColor, SurfaceColors } from '../model/surfaceColor'
import { Post } from './post'
import './shadowKernel'
import { LandscapeLights } from './landscapeLights'
import { WindowEnvironment } from './windowEnvironment'
import { ThinTransmission } from './thinTransmission'
import { LaBackplate } from './laBackplate'
import type { Look } from './looks'
import { desktopDpr, detectGpu, isTouchDevice, pickQuality, QualityGovernor, type Quality, type QualityMode } from './quality'
import { PerformanceReport } from './performanceReport'
import { Atmosphere, HOUR_MAX, HOUR_MIN, hourForHome, hourForSky, lookFor, type TimeKey } from './sky'
import type { SkyMode } from './weather'
import type { SunScene } from '../sun/sunHours'
import { buildHome, buildHomeSlices, type BuiltHome, type RoomInfo } from '../builder/buildHome'
import { GeoBuilder, pointInPoly, signedArea } from '../builder/geo'
import { buildRoofSolar } from '../builder/roofs'
import { FLOOR_KEY } from '../builder/rooms'
import { exteriorForegrounds } from '../landscape/coastalSite'
import { groundSkyDiffuse, groundValleyHaze, pathSides, segmentDistance } from '../landscape/groundMaterial'
import { buildTerrain, buildTerrainSlices, makeGround, type GroundFn, type TerrainResult } from '../landscape/terrain'
import { loadPalisadesDem } from '../landscape/palisadesDem'
import type { PrivateParcel } from '../landscape/privateParcel'
import { loadTerrainImagery } from '../landscape/terrainImagery'
import { buildVegetation } from '../landscape/vegetation'
import { buildLawn, buildLawnSlices, updateLawnLod, windUniforms, type Lawn } from '../landscape/lawn'
import { itemMaterial, placeFurniture } from '../furniture/catalog'
import { furnitureContacts } from '../furniture/contactShadows'
import type { ContactShadowBatch } from '../furniture/contactShadows'
import { hotTubWater } from '../furniture/procedural/outdoor'
import { clearModelCache, modelsPending } from './models'
import { expandInstanceBatch, instanceGeometry, isInstanceBatch } from './instances'
import { cabinetAt, setBatchLevel, StaticBatchCuller, WallOcclusion } from './batch'
import { Navigator, type NavMode, type NavSnapshot } from '../nav/Navigator'
import { fitWalkView, setWalkLensShift } from '../nav/walkSpawn'
import { buildTour, type TourObstacle } from '../nav/tourPath'
import { TourPlayer, type TourStatus } from '../nav/TourPlayer'
import type { PhotoCamera, PhotoRenderer } from './photo'
import { photoProfile } from './photoSettings'
import type { PhotoSettings, PhotoShot } from './photoSettings'
import { panoramaStation } from './panoramaStation'
import type { PanoramaStation } from './panoramaStation'
import { prepareGLTFTextures } from './gltfTextures'
import { runSlices } from './sceneWork'
import type { OpeningProgress, SceneYield } from './sceneWork'

type OpeningWork = {
  signal: AbortSignal
  resume: SceneYield
} & (
  | { preloading: () => boolean; revealed: Promise<void>; report?: never }
  | { report: OpeningProgress; revealed: Promise<void>; requireFurniture: boolean }
)

export interface EngineEvents {
  onQualityReduced?: () => void
  onProgress?: (p: number, label: string) => void
  onModeChange?: (m: NavMode) => void
  onPlanChange?: (levels: HomeSpec['levels'], levelId: string) => void
  onRoomChange?: (room: string | null) => void
  onViewChange?: (viewId: string | null) => void
  /** time of day changed (hours) */
  onHour?: (hour: number, committed: boolean) => void
  onTourChange?: (status: TourStatus | null, finalView?: ViewSpec) => void
  /** the GPU dropped the WebGL context (true) / it came back and the scene is being rebuilt (false) */
  onContextLost?: (lost: boolean) => void
}

interface FurniturePlacement {
  mesh: ContactShadowBatch | null
  tourObstacles: TourObstacle[]
  poses?: Map<string, FurniturePose>
}

interface FurniturePose {
  x: number
  z: number
  rot: number
  box: ItemBounds
  baseY: number
}

declare const __CUBY_PRIVATE_PARCEL__: boolean

const JITTER_SIZE = new THREE.Vector2()
const VIEWPORT_SIZE = new THREE.Vector2()
const ROOM_EXPOSURE_EV: Readonly<Record<string, number>> = {
  hall: 0.30, closet: 0.30, laundry: 0.20, bath: 0.13,
  living: -0.20, dining: -0.14, kitchen: -0.10, bed: -0.08,
}
/** radical inverse in base b: the low-discrepancy sequence TAA jitters with */
function halton(i: number, b: number): number {
  let f = 1, r = 0
  while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) }
  return r
}

export interface ComparisonStills {
  before: string
  after: string
  width: number
  height: number
}

function lowSunWeight(elevation: number): number {
  return THREE.MathUtils.smoothstep(elevation, 1, 10) * (1 - THREE.MathUtils.smoothstep(elevation, 16, 31))
}

export class Engine {
  readonly canvas: HTMLCanvasElement
  private readonly appRoot: HTMLElement | null
  private paused = false
  get renderPaused(): boolean { return this.paused }
  set renderPaused(paused: boolean) {
    if (paused === this.paused) return
    this.paused = paused
    if (paused) this.updateMovingChrome(false)
    else this.requestFrame()
  }
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly lib: MaterialLibrary
  readonly quality: Quality
  readonly gpu: ReturnType<typeof detectGpu>
  private readonly governor: QualityGovernor
  private readonly embedded: boolean
  private readonly performanceReport: PerformanceReport
  private readonly autoQuality: boolean
  get fps(): number { return this.quality.desktop ? this.governor.fps : this.phoneFps }
  get idleRendering(): boolean { return this.raf === 0 }
  private phoneFps = 0
  readonly post: Post
  readonly sun: THREE.DirectionalLight
  private readonly farSun: THREE.DirectionalLight | null
  private readonly atmosphere: Atmosphere
  private readonly windowEnvironment: WindowEnvironment
  private readonly laBackplate = new LaBackplate()
  private windowProbePending = false
  private readonly distanceFog: THREE.FogExp2 | null
  private readonly staticBatchCuller: StaticBatchCuller | null
  private readonly shadowPass = new THREE.Scene()
  private readonly furnitureOcclusion = new WallOcclusion()
  private readonly thinTransmission = new ThinTransmission()
  readonly nav: Navigator
  private readonly navigationPoses = new Map<NavMode, { pose: NavSnapshot; viewId: string | null }>()
  private currentViewId: string | null = null
  private viewportX = 0
  private viewportY = 0
  private overlays?: Set<() => void>
  spec: HomeSpec | null = null
  baseSpec: HomeSpec | null = null
  private parcel: PrivateParcel | undefined
  get siteGeography() { return this.parcel?.location }
  get siteViews() { return this.parcel?.views }
  private options: HomeOptions = EMPTY_OPTIONS
  home: BuiltHome | null = null
  terrain: TerrainResult | null = null
  ground: GroundFn = () => 0
  time: TimeKey = 'golden'
  private exteriorDesign: ExteriorDesign = EMPTY_EXTERIOR
  private exteriorWalls: ExteriorWalls | null = null
  private cutaway: Cutaway | null = null
  wallView: WallView = 'up'
  private furnitureLighting: { key: string; root: THREE.Group; placement: FurniturePlacement } | null = null
  private furniturePoses: FurniturePlacement['poses']
  private lightmapBlend = 1
  private lightmapLayoutMatches = true
  private exteriorRevision = 0
  private materialBalls: MaterialBalls | null = null
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private world = new THREE.Group()
  private readonly interiorLights = new THREE.Group()
  private readonly practicalLights = new THREE.Group()
  private readonly spotSlots = Array.from({ length: 6 }, () => new THREE.SpotLight(0xffffff, 0))
  private readonly pointSlots = Array.from({ length: 2 }, () => new THREE.PointLight(0xffffff, 0))
  private readonly practicalEye = new THREE.Vector3(Infinity, Infinity, Infinity)
  private practicalRoom: RoomInfo | undefined
  private readonly firelight = new Firelight()
  private readonly interiorTaskLight = new THREE.SpotLight('#fff2dd', 0, 5.5, 1.05, 0.55, 2)
  private taskLightPower = 0
  private readonly nightFill = new THREE.AmbientLight('#a5bad7', 0)
  private readonly exteriorBounce = new THREE.HemisphereLight('#f3e6d4', '#9a7751', 0)
  private bounceAtHour = 0
  private readonly moonDirection = new THREE.Vector3(0.4, 0.6, 0.7).normalize()
  private moonActive = false
  private readonly floorBounce = new THREE.HemisphereLight('#ada8a1', '#fff1e2', 0)
  private readonly windowLights: THREE.RectAreaLight[]
  private readonly windowLightTarget = new THREE.Vector3()
  private readonly frustumCorner = new THREE.Vector3()
  private windowLightCount = 0
  private readonly timer = new THREE.Timer()
  private raf = 0
  private rafTime = 0
  private quietFrames = 0
  private frameMoving = false
  private exposureSettled = false
  private probesDeferred = false
  private landscapeDensity = 1
  private probeScale = 1
  private loadToken = 0
  private dprScale = 1
  private frameTimes: number[] = []
  events: EngineEvents = {}
  private disposed = false
  photo: PhotoRenderer | null = null
  private photoRequest = 0
  /** Per-room light capture, sized by tier. */
  readonly probes: RoomProbes | null
  private lawnObj: Lawn | null = null
  private lodEye = new THREE.Vector3(1e9, 0, 0)
  private landscapeMoving = false
  private readonly movingLandscapeView = (camera: THREE.Camera): boolean => this.landscapeMoving && camera === this.camera
  private vegObj: THREE.Object3D | null = null
  private groundBakePending = false
  private daylight = 1
  private gardenUpgrade: THREE.Group | null = null
  private solarUpgrade: THREE.Group | null = null
  private upgrades: Upgrades = {}
  private hourChangedAt = 0
  private queuedHour: { hour: number; commit: boolean } | null = null
  private scrubSteps = 0
  private scrubbing = false
  private releasedHour = false
  private tour: TourPlayer | null = null
  private tourOrigin: { camera: NavSnapshot; hour: number } | null = null
  private tourObstacles: TourObstacle[] = []
  private lightmapLoad: AbortController | null = null
  private lightmaps: ShellLightmaps | null = null
  private readonly wallFinishes: WallFinishes
  private surfaceColors: SurfaceColors = {}
  private previewColors: SurfaceColors | undefined
  private faceColorKeys = new Set<string>()
  private readonly surfaceCoatings = new SurfaceCoatings(() => { this.applySurfaceColors(); this.invalidate() })
  private wallPaint = emptyWallPaint()
  private sceneTextures: SceneTextures | null = null
  private preparingScene = true
  private openingFrameDrawn = false
  private streaming: Promise<void> = Promise.resolve()
  private vegetationReady: Promise<void> = Promise.resolve()
  private furnishing: Promise<void> = Promise.resolve()
  private interiorChange: Promise<void> = Promise.resolve()
  private shellChange: Promise<void> | null = null
  private interiorRevision = 0
  private interiorFade: Animation | null = null

  /** Captures and exports use the finished scene even if requested during background loading. */
  async whenSettled(): Promise<void> {
    await this.streaming
    let pending: Promise<void>
    do {
      pending = this.interiorChange
      await pending
    } while (pending !== this.interiorChange)
  }

  whenSunLandscapeReady(): Promise<void> { return this.vegetationReady }

  /** Physical geometry used by the sunlight study, regardless of the active camera or cutaway. */
  getSunScene(): (SunScene & { home: BuiltHome }) | null {
    const { home, terrain } = this
    if (!home || !terrain || this.disposed || this.contextLost) return null
    const roots: SunScene['roots'] = [
      { object: home.walls },
      { object: home.roofs, roof: true, hidden: this.upgrades.solar ? undefined : this.solarUpgrade ?? undefined },
      { object: home.ceilings },
      { object: home.base },
      { object: terrain.group, site: true, hidden: terrain.group.getObjectByName('ocean') },
    ]
    if (this.vegObj) roots.push({ object: this.vegObj, site: true, hidden: this.upgrades.landscaping ? undefined : this.gardenUpgrade ?? undefined })
    return { home, roots }
  }

  private async waitForScene(): Promise<void> {
    const token = this.loadToken
    await this.whenSettled()
    await this.wallFinishes.ready()
    if (this.disposed || this.contextLost || token !== this.loadToken) throw new Error('Scene changed during preparation')
    this.refreshWindowEnvironment()
  }
  private skyBrightness = 0
  private planLevelId: string | null = null

  constructor(canvas: HTMLCanvasElement, opts: { quality?: string | null; qualityMode?: QualityMode; resume?: SceneYield; embed?: boolean } = {}) {
    this.canvas = canvas
    this.appRoot = canvas.closest<HTMLElement>('.app')
    this.embedded = !!opts.embed
    const query = new URLSearchParams(location.search)
    const attributes = { antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!opts.embed } as const
    const touch = isTouchDevice()
    const accelerated = touch ? null : canvas.getContext('webgl2', { ...attributes, failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null
    const context = accelerated ?? canvas.getContext('webgl2', attributes) as WebGL2RenderingContext | null
    if (!context) throw new Error('WebGL 2 is unavailable')
    this.gpu = detectGpu(context, !touch && !accelerated, query.get('gpu'))
    this.quality = pickQuality(opts.quality, this.gpu.kind, opts.qualityMode, !opts.embed)
    this.autoQuality = !this.gpu.software && ((opts.embed ? null : query.get('quality')) ?? opts.quality ?? opts.qualityMode ?? 'auto') === 'auto'
    this.governor = new QualityGovernor(context)
    this.staticBatchCuller = this.quality.desktop || this.quality.tier !== 'high' ? new StaticBatchCuller() : null
    this.renderer = new THREE.WebGLRenderer({ canvas, context, ...attributes })
    this.performanceReport = new PerformanceReport(this.renderer)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // the scene is static: render the shadow map only when the sun, the house or the loaded assets change
    this.renderer.shadowMap.autoUpdate = false
    const shadowMap = this.renderer.shadowMap
    const drawShadows = shadowMap.render.bind(shadowMap)
    shadowMap.render = (lights, scene, camera) => {
      if (!shadowMap.needsUpdate && !shadowMap.autoUpdate) return
      if (scene === this.shadowPass) {
        lights = this.farSun ? [this.sun, this.farSun] : [this.sun]
        lights = lights.filter((light) => light.visible && light.castShadow && light.layers.test(camera.layers))
        scene = this.scene
      }
      if (lights.length) this.lastShadowRefresh = performance.now()
      this.performanceReport.time('Shadow refresh', () => drawShadows(lights, scene, camera))
    }
    const deviceAniso = this.renderer.capabilities.getMaxAnisotropy()
    setMaxAnisotropy(Math.min(this.quality.aniso, deviceAniso), Math.min(Math.max(4, this.quality.aniso), deviceAniso))
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 45000)
    this.lib = new MaterialLibrary(true)
    this.windowEnvironment = new WindowEnvironment(this.lib.m.glass, this.lib.windowRoomSide)
    for (const spot of this.spotSlots) this.practicalLights.add(spot, spot.target)
    this.practicalLights.add(...this.pointSlots, this.interiorTaskLight, this.interiorTaskLight.target)
    this.scene.add(this.world, this.interiorLights, this.practicalLights, this.firelight.group, this.firelight.light,
      this.nightFill, this.exteriorBounce, this.floorBounce)
    RectAreaLightUniformsLib.init()
    const maxWindowLights = this.quality.tier === 'low' ? 1 : 3
    this.windowLights = Array.from({ length: maxWindowLights }, () => new THREE.RectAreaLight('#fff9f1', 0))
    this.scene.add(...this.windowLights)
    // sun
    this.sun = new THREE.DirectionalLight(0xffffff, 0)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize)
    this.sun.shadow.bias = -0.0002
    this.sun.shadow.normalBias = 0.025
    this.scene.add(this.sun, this.sun.target)
    // The second light contributes only a static receiver map for the first light.
    this.farSun = this.quality.tier === 'low' ? null : new THREE.DirectionalLight(0xffffff, 0)
    if (this.farSun) {
      const far = this.farSun
      const size = this.quality.tier === 'high' ? 2048 : 1536
      far.castShadow = true
      far.shadow.autoUpdate = false
      far.shadow.mapSize.set(size, size)
      far.shadow.radius = 2.5
      far.shadow.bias = -0.00016
      far.shadow.normalBias = 0.055
      const camera = far.shadow.camera
      camera.left = camera.bottom = -82
      camera.right = camera.top = 82
      camera.near = 0.5
      camera.far = 350
      camera.updateProjectionMatrix()
      this.scene.add(far, far.target)
    }
    this.post = new Post(this.renderer, this.scene, this.camera, this.quality, this.sun, this.gpu.software)
    this.performanceStages = this.createPerformanceStages()
    this.post.performanceReport = this.performanceReport
    this.atmosphere = new Atmosphere(this.renderer, this.scene, this.post.aerial, this.quality.skyProbe, this.post.weather, this.post.clouds, opts.resume, this.laBackplate)
    this.distanceFog = this.quality.aerialPerspective ? null : new THREE.FogExp2(0xb0bec9, 0.00036)
    this.scene.fog = this.distanceFog
    this.probes = this.quality.probe ? new RoomProbes(this.renderer, this.quality.probe, this.quality.desktop || this.quality.tier === 'low') : null
    if (this.quality.tier !== 'low') this.probes?.projectRoomReflections(this.lib.m.floorWood)
    this.probes?.projectRoomReflections(this.lib.m.mirror)
    this.probes?.projectRoomReflections(tvScreenMaterial(this.lib.m.mirror))
    this.wallFinishes = new WallFinishes(Math.min(this.quality.aniso, deviceAniso),
      (material) => this.probes?.projectRoomReflections(material))
    this.nav = new Navigator(this.camera, canvas, () => this.ground, this.quality)
    this.nav.onInvalidate = this.invalidate
    this.nav.onModeChange = (m) => {
      if (m === 'plan') this.exteriorWalls?.clearFeedback()
      this.applyModeVisibility(m)
      this.applyRoomLight()
      if (!this.capturing) this.events.onModeChange?.(m)
    }
    this.nav.onRoomChange = (r) => {
      this.setIndoors(r !== null)
      this.trackRoom(r)
      if (!this.capturing) this.events.onRoomChange?.(r)
    }
    this.nav.onViewChange = (id) => {
      if (!this.capturing && !this.tour && !this.nav.editingPlan) this.currentViewId = id
      if (id) {
        const station = this.spec?.views.find((view) => view.id === id)
        if (station) this.lawnObj?.setDetailView?.(this.nav.fitView(station))
      }
      if (!this.capturing && !this.tour) this.events.onViewChange?.(id)
    }
    this.resize()
    window.addEventListener('resize', this.resize)
    // phones drop WebGL contexts under memory pressure / backgrounding: pause, then rebuild everything on restore
    canvas.addEventListener('webglcontextlost', this.onContextLost)
    canvas.addEventListener('webglcontextrestored', this.onContextRestored)
    this.timer.connect(document)
    document.addEventListener('visibilitychange', this.onFireVisibility)
    this.timer.reset()
    this.requestFrame()
  }

  private contextLost = false
  private onFireVisibility = (): void => {
    if (document.hidden) this.firelight.halt()
    else this.invalidate()
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault()
    this.contextLost = true
    this.updateMovingChrome(false)
    this.firelight.halt()
    this.governor.reset()
    this.performanceReport.clearGpu()
    this.openingFrameDrawn = false
    this.stopPhoto()
    this.stopTour()
    this.events.onContextLost?.(true)
  }
  private onContextRestored = (): void => {
    this.contextLost = false
    this.governor.restore()
    this.performanceReport.restore()
    this.shadowsDirty = true
    this.post.clouds?.restoreContext()
    const spec = this.baseSpec ?? this.spec
    const hour = this.hour
    if (spec) void this.loadHome(spec, this.comparisonOrigin ?? this.lib.finishes ?? undefined, this.currentViewId ?? undefined,
      this.upgrades, null, this.exteriorDesign, this.wallPaint, undefined, this.options).then(() => {
      this.applyHour(hour)
      this.updateSkyEnvironment()
      this.events.onContextLost?.(false)
    })
  }

  // ------------------------------------------------------------------------------------------
  setViewportOffset(x: number, y: number): void {
    if (x === this.viewportX && y === this.viewportY) return
    this.viewportX = x
    this.viewportY = y
    if (this.capturing) return
    this.nav.setViewportOffset(x, y)
    this.invalidate()
  }

  resize = (): void => {
    if (this.capturing || this.photo?.active) return
    this.openingFrameDrawn = false
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight
    const scale = this.stillResolution ? 1 : this.dprScale
    const deviceDpr = window.devicePixelRatio || 1
    const movingPixels = this.conservativeMediumBudget && this.governor.step >= 0 ? 1_100_000 : 1_450_000
    const dpr = this.quality.desktop ? desktopDpr(this.quality, w, h, deviceDpr, scale, this.stillResolution, movingPixels)
      : Math.min(deviceDpr, this.stillResolution ? (this.quality.tier === 'low' ? 1.5 : 2) : this.quality.maxDpr) * scale
    const size = this.renderer.getSize(VIEWPORT_SIZE)
    if (this.renderer.getPixelRatio() !== dpr || size.x !== w || size.y !== h) {
      this.renderer.setDrawingBufferSize(w, h, dpr)
      this.post.setSize(w, h)
    }
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.nav.setViewportOffset(this.viewportX, this.viewportY)
    this.invalidate()
  }

  observeSceneOverlay(draw: () => void): () => void {
    const observers = this.overlays ??= new Set()
    observers.add(draw)
    draw()
    return () => {
      observers.delete(draw)
      if (!observers.size) this.overlays = undefined
    }
  }

  private updateMovingChrome(moving: boolean): void {
    const app = this.appRoot
    if (app && moving !== (app.dataset.moving === 'true')) {
      if (moving) app.dataset.moving = 'true'
      else delete app.dataset.moving
    }
  }

  invalidate = (): void => {
    this.quietFrames = 0
    this.post.accum?.reset()
    this.requestFrame()
  }

  setPerformanceReporting(enabled: boolean): void {
    this.performanceReport.setEnabled(enabled)
    if (enabled) this.requestFrame()
  }

  getPerformanceReport() {
    return {
      ...this.performanceReport.snapshot(),
      renderer: this.gpu.renderer, gpuClass: this.gpu.kind,
      tier: this.quality.tier, step: this.governor.step,
      adaptive: this.quality.desktop && this.autoQuality,
      targetFps: this.quality.desktop ? this.governor.targetFps : null,
      timingSource: this.governor.measurement,
      scale: this.stillResolution ? 1 : this.dprScale,
      renderState: this.paused ? 'Paused' : !this.raf ? 'Idle' : this.frameMoving || this.nav.moving || this.scrubbing ? 'Moving' : 'Refining',
      msaa: this.post.composer.multisampling,
      aoMode: !this.post.ao?.enabled ? 'Off' : this.post.ao.configuration.halfRes ? 'Half resolution' : 'Full resolution',
    }
  }

  private requestFrame(): void {
    if (!this.raf && !this.disposed && !this.contextLost && !this.preparingScene && (!this.paused || this.capturing)) {
      this.raf = requestAnimationFrame(this.loop)
    }
  }

  /** Submit the first frame while the loading UI still covers the canvas. */
  drawOpeningFrame(): void {
    if (this.openingFrameDrawn || this.disposed || this.contextLost || this.preparingScene) return
    if (this.raf) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
    const now = performance.now()
    this.performanceReport.startFrame(now, 0)
    try { this.renderFrame(0) }
    finally { this.performanceReport.endFrame() }
    this.openingFrameDrawn = true
    this.requestFrame()
  }

  /** Prepare the actual first view while the animation loop is paused. */
  async prepareEmbeddedFrame(signal: AbortSignal, report: OpeningProgress): Promise<void> {
    const active = () => !signal.aborted && !this.disposed
    if (!active()) return
    if (this.contextLost || this.preparingScene) throw new Error('The scene could not be prepared')
    if (this.hourChangedAt) this.updateSkyEnvironment()
    this.settleExposure()
    await this.compileFirstView((done) => { if (active()) report('shaders', 83 + 5 * done) })
    if (!await this.idle(active)) return
    this.drawOpeningFrame()
    // The shadow map must exist before capturing the occupied room.
    if (this.probes?.currentPending && this.nav.mode === 'walk') {
      if (!await this.idle(active)) return
      this.captureRoomProbe(this.probes, true)
      report('shaders', 96)
      this.settleExposure()
      this.renderFrame(0)
    }
    if (!active()) return
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!fence) throw new Error('The first frame could not be prepared')
    gl.flush()
    try {
      while (active()) {
        const status = gl.clientWaitSync(fence, 0, 0)
        if (status === gl.WAIT_FAILED) throw new Error('The first frame could not be prepared')
        if (status !== gl.TIMEOUT_EXPIRED) break
        await this.idle(active)
      }
    } finally { gl.deleteSync(fence) }
    if (active()) {
      performance.mark('first-usable-frame')
      report('shaders', 100)
    }
  }

  private loop = (now: number): void => {
    this.raf = 0
    if (this.disposed || this.preparingScene || this.contextLost || (this.paused && !this.capturing)) {
      this.rafTime = 0
      this.governor.pause()
      return
    }
    this.timer.update(now)
    const previousFrame = this.rafTime
    const dt = this.rafTime ? Math.min(0.1, this.timer.getDelta()) : 1 / 60
    this.rafTime = now
    const sample = this.quality.desktop && !this.photo && !this.capturing
    if (this.quality.desktop && !sample) this.governor.pause()
    const query = sample && !this.performanceReport.enabled ? this.governor.begin() : null
    this.performanceReport.startFrame(now, previousFrame)
    try { this.renderFrame(dt) }
    finally {
      this.performanceReport.endFrame()
      this.governor.end(query)
    }
    this.updateMovingChrome((this.quality.tier !== 'high' || this.gpu.isArc) &&
      (this.frameMoving || this.nav.moving) && !this.photo && !this.capturing)
    this.overlays?.forEach((draw) => draw())
    const minStep = this.conservativeMediumBudget ? -1 : 0
    const measuredGpu = this.performanceReport.takeGpuSample()
    const previousStep = this.governor.step
    if (sample &&
      this.governor.sample(now, this.autoQuality && now - this.loadedAt > 1500, this.performanceStages.length, minStep, measuredGpu)) {
      if (previousStep <= 0 && this.governor.step > 0) this.events.onQualityReduced?.()
      this.applyPerformanceStep()
    }
    const lightingPending = this.queuedHour || !this.scrubbing && this.hourChangedAt || this.atmosphere.fading || this.probes?.fading
    const probesPending = this.pendingRoomProbe()
    const animating = this.frameMoving || this.nav.moving || this.tour?.playing || lightingPending
      || this.firelight.active && !this.reducedMotion.matches
      || this.shadowsDirty || this.renderer.shadowMap.needsUpdate || probesPending
      || this.lightmapBlend !== Number(this.lightmapLayoutMatches) || !this.exposureSettled || this.exteriorWalls?.animating
    const accumulating = this.post.accum?.enabled
    const refining = accumulating ? this.post.accum!.n < (this.quality.desktop ? 16 : 18) : ++this.quietFrames < 5
    const photoActive = this.photo?.active
    const photoPending = this.photo?.active && !this.photo.error && this.photo.samples < this.photo.targetSamples
    if (this.capturing || photoPending || (!photoActive && (animating || refining))) this.requestFrame()
    if (!this.raf) {
      this.rafTime = 0
      this.governor.pause()
    }
  }

  private get currentRoomOnly(): boolean {
    return this.quality.desktop || this.nav.mode === 'walk' && this.indoors || this.quality.tier !== 'high' || this.lightmaps !== null
  }

  private pendingRoomProbe(): boolean {
    return !!this.probes && !this.probesDeferred && !this.scrubbing && this.nav.mode !== 'plan'
      && (this.currentRoomOnly ? this.probes.currentPending : this.probes.pending)
  }

  private readonly performanceStages: ReturnType<Engine['createPerformanceStages']>

  private get conservativeMediumBudget(): boolean {
    return this.quality.tier === 'medium' && (this.gpu.kind === 'integrated' || this.gpu.kind === 'unknown')
  }

  private createPerformanceStages() {
    const q = this.quality
    return [
      ...(this.post.composer.multisampling ? [{ msaa: 0 }] : []),
      ...(q.ao && !q.aoHalfRes ? [{ aoHalfRes: true }] : []),
      ...(this.post.clouds ? [{ clouds: false }] : []),
      ...(this.post.hasShafts ? [{ shafts: false }] : []),
      ...(this.post.reflections ? [{ ssr: false }] : []),
      { scale: 0.85 },
      ...(q.shadowSize > 2048 ? [{ shadowSize: 2048 }] : []),
      ...(q.ao ? [{ ao: false }] : []),
      { scale: 0.72, probeScale: 0.5, density: 0.6 },
      { shadowSize: 1024, aerial: false, scale: 0.60 },
    ]
  }

  private applyPerformanceStep(): void {
    const q = this.quality
    const step = this.governor.step
    const state = Object.assign({
      scale: 1, msaa: q.msaa, ao: q.ao, aoHalfRes: q.aoHalfRes, shadowSize: q.shadowSize,
      probeScale: 1, density: 1, aerial: q.aerialPerspective, clouds: true, shafts: true, ssr: true,
    }, ...this.performanceStages.slice(0, Math.max(0, step)))
    this.dprScale = state.scale
    const previousSamples = this.post.composer.multisampling
    this.post.applyPerformance(state.msaa, state.ao, state.aoHalfRes, state.aerial, state)
    if (previousSamples !== this.post.composer.multisampling) {
      this.setFoliageMultisampling(this.vegObj)
      this.setFoliageMultisampling(this.lawnObj)
      this.setFoliageMultisampling(this.terrain?.group)
    }
    const farSize = Math.min(q.tier === 'high' ? 2048 : 1536, state.shadowSize)
    for (const [light, size] of [[this.sun, state.shadowSize], [this.farSun, farSize]] as const) {
      const shadow = light?.shadow
      if (!shadow || shadow.mapSize.x === size) continue
      shadow.map?.dispose()
      shadow.map = null
      shadow.mapSize.setScalar(size)
      this.shadowsDirty = true
    }
    if (this.probeScale !== state.probeScale) {
      this.probeScale = state.probeScale
      const bathSize = this.spec && hasLaInteriors(this.spec) ? (q.tier === 'high' ? 512 : 256) : 0
      this.probes?.setSize(Math.max(16, q.probe * this.probeScale), bathSize * this.probeScale)
      this.atmosphere.setProbeSize(Math.max(32, q.skyProbe * this.probeScale))
      this.hourChangedAt = performance.now()
      this.windowProbePending = true
    }
    if (this.landscapeDensity !== state.density) {
      this.landscapeDensity = state.density
      this.applyLandscapeDensity(this.lawnObj)
      this.applyLandscapeDensity(this.vegObj)
      this.lodEye.set(1e9, 0, 0)
      this.shadowsDirty = true
    }
    this.resize()
  }

  private setFoliageMultisampling(root: THREE.Object3D | null | undefined): void {
    const enabled = this.post.composer.multisampling > 0
    root?.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (material.transparent || material.alphaTest <= 0) continue
        if (material.alphaToCoverage === enabled && material.alphaHash === !enabled) continue
        material.alphaToCoverage = enabled
        material.alphaHash = !enabled
        material.needsUpdate = true
      }
    })
  }

  private applyLandscapeDensity(root: THREE.Object3D | null): void {
    if (!root) return
    root.traverse((object) => {
      if (root !== this.lawnObj && !object.userData.forestInstances) return
      if (isInstanceBatch(object)) {
        if (isInstanceBatch(object.parent)) return
        const count = Math.ceil((object.userData.full ?? object.instancesCount) * this.landscapeDensity)
        for (let i = 0; i < object.instancesCount; i++) object.setActiveAt(i, i < count)
      } else if (object instanceof THREE.InstancedMesh && (object.userData.full !== undefined || object.userData.forestInstances)) {
        const full = object.userData.full ??= object.count
        object.count = Math.ceil(full * this.landscapeDensity)
      }
    })
  }

  private renderFrame(dt: number): void {
    if (this.photo?.active) { if (this.stillFrames) { this.stillFrames = 0; this.camera.updateProjectionMatrix() } this.photo.render(); return }
    if (this.groundBakePending && !this.paused) {
      this.groundBakePending = false
      this.terrain?.bakeGround?.(this.renderer)
    }
    this.applyQueuedHour()
    const skyWasFading = this.atmosphere.fading
    this.atmosphere.advanceEnvironment(dt)
    this.probes?.advance(dt)
    if (skyWasFading) this.syncSkyReflection()
    if (skyWasFading || this.probes?.fading) this.post.accum?.reset()
    // foliage holds its pose while a still view accumulates (swaying leaves would ghost in the average)
    if (!this.comparing && !(this.post.accum && this.stillFrames > 0)) windUniforms.uTime.value += dt
    if (!this.capturing) {
      this.tour?.update(dt)
      this.nav.update(dt)
      this.terrain?.ocean?.advance(dt)
      if (!this.comparing && !this.reducedMotion.matches && !(this.post.accum && this.stillFrames > 0)) {
        this.post.weather?.advance(dt)
      }
    }
    if (this.exteriorWalls?.step(performance.now())) this.post.accum?.reset()
    if (this.cutaway?.update(this.wallView, this.camera.position, dt, !this.reducedMotion.matches)) this.shadowsDirty = true
    const lighting = this.lightmapLayoutMatches ? 1 : 0
    if (Math.abs(this.lightmapBlend - lighting) > 0.001) {
      this.lightmapBlend = THREE.MathUtils.damp(this.lightmapBlend, lighting, 13, dt)
      if (Math.abs(this.lightmapBlend - lighting) < 0.001) this.lightmapBlend = lighting
      this.updateLightmaps()
      this.post.accum?.reset()
    }
    const touring = this.tour?.moving ?? false
    const interiorWalk = this.indoors && this.nav.mode === 'walk'
    const laInterior = interiorWalk && this.spec !== null && hasLaInteriors(this.spec)
    const lowListing = laInterior && this.quality.tier === 'low'
    if (this.quality.tier === 'low') this.post.prepareLowRefinement(lowListing)
    else if (!this.quality.desktop) this.post.setAccumulationEnabled(!touring && !this.comparing)
    if (!lowListing && this.quality.tier === 'low' && (!this.quality.desktop || this.gpu.software) && this.stillFrames) {
      this.stillFrames = 0
      this.setStillResolution(false)
    }
    if (touring || this.comparing) {
      this.setStillResolution(false)
      if (this.stillFrames) { this.stillFrames = 0; this.camera.updateProjectionMatrix() }
    }
    if (this.lawnObj && this.camera.position.distanceToSquared(this.lodEye) > 1) {
      this.lodEye.copy(this.camera.position)
      updateLawnLod(this.lawnObj, this.lodEye, this.landscapeDensity)
    }
    const pending = texturesPending() + modelsPending()
    // Refresh IBL on release, after the final shadow update has been submitted.
    if (!touring && !this.scrubbing && this.hourChangedAt &&
      (this.releasedHour ? !this.shadowsDirty && !this.renderer.shadowMap.needsUpdate : performance.now() - this.hourChangedAt > 280)) {
      this.updateSkyEnvironment(true, this.releasedHour && this.quality.desktop)
      this.post.accum?.reset()
    }
    const plan = this.nav.mode === 'plan'
    const windowView = laInterior && this.exposureRoom?.kind !== 'bath'
    // The distant listing plate is composed for brochure stills. Walking up
    // to a live window should keep the same coastline and sky as the orbit.
    this.setListingExterior(windowView && this.capturing && !this.comparing)
    // Light the editor cutaway and return diffuse floor bounce from sunlit surfaces and practicals.
    const probes = this.probes
    const bakedWeight = this.lightmaps?.strength ?? 0
    // The windowless bath's practical is live. Restore some of its room fill while its daylight atlas is active.
    const isBath = this.exposureRoom?.kind === 'bath'
    const nightLiving = laInterior && this.exposureRoom?.id === 'great' ? this.practicals : 0
    const goldenBounce = laInterior && !isBath ? lowSunWeight(this.sunElevation) * bakedWeight : 0
    const goldenPrimary = laInterior && this.exposureRoom?.id === 'master' ? lowSunWeight(this.sunElevation) : 0
    const bathBounce = isBath ? 0.72 * bakedWeight : 0
    const practicalBounce = this.quality.tier === 'low' && this.exposureRoom?.kind === 'bed' ? 0.085 : 0.067
    const floorBounce = laInterior
      ? (0.16 * (1 - bakedWeight) + bathBounce + (this.quality.tier === 'medium' ? 0.22 : 0.09) * bakedWeight) *
        this.skyBrightness + practicalBounce * this.practicals + 0.085 * nightLiving
      : 0.22 * this.skyBrightness + 0.31 * this.practicals
    this.updatePracticalSlots(interiorWalk ? this.exposureRoom : undefined)
    this.interiorTaskLight.intensity = laInterior ? this.taskLightPower * (1 - 0.50 * bakedWeight) : 0
    this.floorBounce.intensity = this.cutaway?.group.visible ? 0.48
      : this.nav.editingPlan && plan ? 0.65 : interiorWalk ? floorBounce : 0
    this.exteriorBounce.intensity = interiorWalk ? 0 : this.bounceAtHour
    this.lib.windowRoomSide.value = interiorWalk
    const roomReflection = interiorWalk && !!this.exposureRoom && (!laInterior || windowView)
    const reflectionGain = this.quality.tier === 'low' ? 0.74 : this.quality.tier === 'medium' ? 0.91 : 1.08
    this.windowEnvironment.setInterior(roomReflection, roomReflection ? probes?.occupiedReflection ?? null : null,
      reflectionGain * (laInterior ? this.practicals : THREE.MathUtils.lerp(0.14, 1, this.practicals)))
    this.lightmaps?.setListingBounce(laInterior && !isBath ? this.skyBrightness : 0, goldenBounce)
    const windowDaylight = THREE.MathUtils.smoothstep(this.skyBrightness, 0.06, 1)
    const windowPower = interiorWalk ? (laInterior ? THREE.MathUtils.lerp(1.22, 0.50, bakedWeight) : 1.65) * windowDaylight : 0
    for (const [i, light] of this.windowLights.entries()) light.intensity = i < this.windowLightCount ? windowPower : 0
    // Baked diffuse light is already available in empty rooms. Capture probes on demand for the occupied room.
    const capturePending = !this.hourChangedAt && pending === 0 && this.pendingRoomProbe()
    const refreshShadows = this.shadowsDirty &&
      (!this.streamingShadows || performance.now() - this.lastShadowRefresh >= 500)
    if (refreshShadows || pending > 0) this.post.accum?.reset()
    if (refreshShadows) {
      this.shadowFitPending = false
      this.renderer.shadowMap.needsUpdate = true
      if (this.farSun?.shadow.intensity) this.farSun.shadow.needsUpdate = true
      this.shadowsDirty = false
    }
    if (!plan && this.staticBatchCuller && this.renderer.shadowMap.needsUpdate) this.renderShadows()
    if (!this.comparing && !touring && !this.hourChangedAt && pending === 0 && !this.frameMoving &&
      !this.renderer.shadowMap.needsUpdate) this.refreshWindowEnvironment()
    if (probes && capturePending && !this.renderer.shadowMap.needsUpdate) this.captureRoomProbe(probes, this.capturing)
    this.post.setInterior(interiorWalk, laInterior)
    this.post.setListingRoomLook(goldenPrimary, nightLiving)
    // A room lit by practicals needs less gain than the dark landscape outside its windows.
    const target = this.walkExposure(interiorWalk)
    const adaptation = target > this.exposureNow ? 2.2 : 4.5
    if (!this.comparing) {
      this.exposureNow = 2 ** THREE.MathUtils.damp(Math.log2(this.exposureNow), Math.log2(target), adaptation, dt)
    }
    this.post.exposure.exposure = this.exposureNow
    this.exposureSettled = Math.abs(this.exposureNow - target) < Math.max(0.001, target * 0.006)
    const animateFire = !this.reducedMotion.matches && !this.comparing && !this.capturing
    this.camera.updateMatrixWorld()
    this.firelight.update(this.camera, dt, this.daylight, !plan && !document.hidden && !this.cutaway?.group.visible, animateFire)
    const movingFire = this.firelight.active && animateFire
    if (!touring && !this.comparing) this.jitter(lowListing, movingFire)
    else this.frameMoving = touring
    if (this.quality.desktop && !this.gpu.software) {
      this.post.setAccumulationEnabled(!movingFire && !touring && !this.comparing && this.stillFrames >= 3)
    } else if (this.quality.tier === 'low') {
      const refining = !movingFire && lowListing && this.stillFrames >= 3 && !touring && !this.comparing
      this.post.setAccumulationEnabled(refining)
    }
    if (movingFire && !this.quality.desktop) this.post.setAccumulationEnabled(false)
    // Shadow and probe captures above use the full caster geometry and their own frustums.
    const culler = !plan ? this.staticBatchCuller : null
    const hiddenExterior = culler && laInterior && this.bathFacesAwayFromDoor()
      ? [this.terrain?.group, this.vegObj, this.lawnObj, this.gardenUpgrade].filter((root): root is THREE.Object3D => !!root?.visible)
      : []
    for (const root of hiddenExterior) root.visible = false
    const maskBakedAo = laInterior && !!this.lightmaps?.strength && !!this.post.ao?.enabled
    this.lightmaps?.setOcclusionMask(maskBakedAo)
    this.post.setLightmapAoMask(maskBakedAo)
    const fastShadows = this.quality.desktop && this.quality.tier !== 'high' && !this.capturing && !this.comparing
      && (this.frameMoving || this.nav.moving || this.scrubbing)
    this.post.setMoving(fastShadows)
    const sunRadius = this.sun.shadow.radius, farRadius = this.farSun?.shadow.radius
    if (fastShadows) {
      // Keep this tag local to the viewer draw. Capture and still frames use the full kernel.
      this.sun.shadow.radius += Math.sign(sunRadius) * 16
      if (this.farSun) this.farSun.shadow.radius += 16
    }
    this.landscapeMoving = fastShadows && this.quality.tier === 'medium'
    try {
      if (culler && this.home && this.wallView === 'up' && !this.capturing && !this.comparing
        && (!this.quality.desktop || !laInterior)) {
        this.scene.updateMatrixWorld()
        this.furnitureOcclusion.updateFrames(this.home.wallFrames, this.camera.position, this.home.base)
        // Convert the baked model-space error to projected CSS pixels with a
        // margin for objects near the edges of the frustum.
        const pixelScale = interiorWalk || this.quality.desktop ? 0 : 0.9 * this.canvas.clientHeight * this.camera.projectionMatrix.elements[5]
        culler.cullThroughWalls(this.camera, this.furnitureOcclusion, pixelScale, this.home.root, this.furnitureRoot,
          interiorWalk ? this.vegObj : null)
        if (!interiorWalk && this.quality.tier !== 'low') culler.cull(this.camera, this.vegObj)
      } else if (culler && interiorWalk && this.spec && hasLaInteriors(this.spec)) {
        this.furnitureOcclusion.update(this.spec.levels, this.camera.position)
        culler.cull(this.camera, this.home?.root)
        culler.cullFurniture(this.camera, this.furnitureRoot, this.furnitureOcclusion)
      } else if (this.quality.tier === 'low') culler?.cull(this.camera, this.home?.root, this.furnitureRoot)
      const thinGlass = this.quality.desktop ? this.frameMoving || this.nav.moving : this.quality.tier !== 'high'
      if (thinGlass && !this.capturing && !this.comparing) {
        this.thinTransmission.apply(this.furnitureRoot, this.renderer)
      }
      this.post.render(this.comparing ? 0 : dt, plan)
    } finally {
      this.landscapeMoving = false
      this.sun.shadow.radius = sunRadius
      if (this.farSun && farRadius !== undefined) this.farSun.shadow.radius = farRadius
      this.lightmaps?.setOcclusionMask(false)
      this.post.setLightmapAoMask(false)
      this.thinTransmission.restore(this.renderer)
      culler?.restore()
      for (const root of hiddenExterior) root.visible = true
    }
    // the sub-pixel shear belongs to the render only: raycasts, labels and photo mode see the true projection
    if (this.stillFrames > 2) this.camera.updateProjectionMatrix()
    if (!this.quality.desktop) this.adaptResolution(dt)
  }

  private renderShadows(): void {
    // renderBufferDirect needs the renderer's active render state. An empty
    // scene supplies it without projecting or drawing the main camera's meshes.
    const autoClear = this.renderer.autoClear
    this.renderer.autoClear = false
    this.scene.updateMatrixWorld()
    try { this.renderer.render(this.shadowPass, this.camera) }
    finally { this.renderer.autoClear = autoClear }
  }

  private captureRoomProbe(probes: RoomProbes, immediate = false): void {
    const currentPending = probes.currentPending
    const hidden = [this.lawnObj, this.vegObj, this.contacts, this.firelight.group].filter((o): o is THREE.Object3D => !!o)
    if (this.spec && hasLaInteriors(this.spec)) {
      for (const name of ['atmosphere', 'stars']) {
        const sky = this.scene.getObjectByName(name)
        if (sky) hidden.push(sky)
      }
    }
    const captured = this.withMutedLights([...this.windowLights, this.floorBounce, this.firelight.light],
      () => probes.step(this.scene, hidden, 1, this.currentRoomOnly, immediate))
    if (captured && currentPending) this.post.accum?.reset()
  }

  private bathFacesAwayFromDoor(): boolean {
    // A validated LA shell has a windowless bath with its doorway on the west side.
    // The entire frustum must face into the room to leave out the exterior draws.
    if (this.spec?.id !== 'la-rebuild' || !this.lightmaps || this.exposureRoom?.id !== 'bath') return false
    const camera = this.camera
    camera.updateMatrixWorld()
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        if (this.frustumCorner.set(x, y, 0).unproject(camera).x <= camera.position.x + 0.002) return false
      }
    }
    return true
  }

  private stillFrames = 0
  private stillResolution = false
  private stillSince = 0
  private stillAt = new THREE.Matrix4()
  private stillLens = ''

  private setStillResolution(active: boolean): void {
    if (active && (this.quality.desktop || this.gpu.software)) return
    if (this.stillResolution === active) return
    this.stillResolution = active
    this.resize()
  }
  /**
   * While the camera holds still, offset the projection by a sub-pixel Halton(2,3) step each frame so the
   * accumulation pass (post.ts) supersamples the view; any camera or lens change drops straight back to plain frames.
   */
  private jitter(lowListing: boolean, movingFire: boolean): void {
    const acc = this.post.accum
    const cam = this.camera
    const view = cam.view?.enabled ? cam.view : null
    const lens = `${cam.fov}|${cam.aspect}|${cam.zoom}|${cam.near}|${cam.far}|${view?.offsetX ?? 0}|${view?.offsetY ?? 0}`
    const a = cam.matrixWorld.elements, b = this.stillAt.elements
    let moved = lens !== this.stillLens
    for (let i = 0; i < 16 && !moved; i++) if (Math.abs(a[i] - b[i]) > 4e-5) moved = true
    this.frameMoving = moved
    if (moved) {
      this.quietFrames = 0
      this.stillAt.copy(cam.matrixWorld)
      this.stillLens = lens
      this.stillFrames = 0
      this.stillSince = performance.now()
      this.setStillResolution(false)
      acc?.reset()
      cam.updateProjectionMatrix()
      return
    }
    if (!lowListing && !acc) return
    this.stillFrames++
    if (this.stillFrames < 3) { acc?.reset(); return } // let damping settle before averaging
    if (!this.quality.desktop && !this.capturing && !this.scrubbing && this.quality.tier !== 'high' && window.devicePixelRatio > this.quality.maxDpr &&
      this.nav.mode !== 'plan' && performance.now() - this.stillSince >= 350) this.setStillResolution(true)
    if (!acc || movingFire || this.nav.mode !== 'plan' && this.post.usesTemporalClouds ||
      !this.quality.desktop && !acc.enabled && !lowListing) return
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
    if (this.capturing || this.stillResolution) return
    if (performance.now() - this.loadedAt < 4000) return
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 90) return
    const sorted = [...this.frameTimes].sort((a, b) => a - b)
    const median = sorted[sorted.length >> 1]
    this.frameTimes.length = 0
    this.phoneFps = Math.round(1 / median)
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
  private dirtyShadows = true
  private streamingShadows = false
  private lastShadowRefresh = -Infinity
  private get shadowsDirty(): boolean { return this.dirtyShadows }
  private set shadowsDirty(dirty: boolean) {
    this.dirtyShadows = dirty
    if (dirty) this.requestFrame()
  }
  private practicals = 0
  private roomLights: { light: THREE.PointLight | THREE.SpotLight; intensity: number; room: RoomInfo }[] = []
  private sconceLights: THREE.SpotLight[] = []
  private spotFixtures: { light: THREE.SpotLight; intensity: number; room?: RoomInfo }[] = []
  private pointFixtures: { light: THREE.PointLight; intensity: number; room: RoomInfo }[] = []
  private landscapeLights: LandscapeLights | null = null
  private spaWater: THREE.MeshStandardMaterial | null = null

  private get mobileRenderer(): THREE.WebGLRenderer | undefined {
    return this.quality.tier === 'high' ? undefined : this.renderer
  }

  // ------------------------------------------------------------------------------------------
  private siteEdit: { camera: NavSnapshot; hour: number; level: string | null } | null = null

  async loadHome(spec: HomeSpec, finishes?: Finishes, viewId?: string, upgrades: Upgrades = {}, siteEdit: typeof this.siteEdit = null,
    exterior: ExteriorDesign = EMPTY_EXTERIOR,
    wallPaint = spec.id === this.spec?.id ? this.wallPaint : emptyWallPaint(), opening?: OpeningWork, options: HomeOptions = EMPTY_OPTIONS, colors = spec.id === this.spec?.id ? this.surfaceColors : {}): Promise<void> {
    if (opening && !await opening.resume()) return
    const report = opening?.report
    const landing = opening && 'preloading' in opening ? opening : undefined
    if (!siteEdit) this.siteEdit = null
    this.stopPhoto()
    this.preparingScene = true
    this.governor.reset()
    this.groundBakePending = false
    this.streamingShadows = false
    this.lastShadowRefresh = -Infinity
    this.queuedHour = null
    this.scrubbing = this.releasedHour = false
    this.scrubSteps = 0
    this.probesDeferred = this.quality.desktop
    this.openingFrameDrawn = false
    this.streaming = Promise.resolve()
    this.vegetationReady = Promise.resolve()
    this.furnishing = Promise.resolve()
    this.interiorChange = Promise.resolve()
    this.shellChange = null
    this.interiorRevision++
    this.interiorFade?.cancel()
    this.interiorFade = null
    if (hasInteriorPackages(spec)) {
      finishes = this.canonicalFinishes(spec, finishes ?? spec.finishes)
      spec = withInteriorPackage(spec, finishes.interior)
    }
    const token = ++this.loadToken
    performance.clearMarks('scene-settled')
    performance.clearMarks('first-usable-frame')
    performance.clearMeasures('opening-programs')
    performance.clearMarks('opening-textures')
    const progress = (p: number, l: string) => { if (token === this.loadToken) this.events.onProgress?.(p, l) }
    progress(0.05, 'Preparing site')
    // clear the previous home
    this.clearWorld(!!this.spec && this.spec.id !== spec.id)
    this.baseSpec = spec
    this.options = options
    spec = withOptions(spec, options)
    this.exteriorDesign = exterior
    this.surfaceColors = colors
    this.previewColors = undefined
    this.faceColorKeys = new Set(Object.keys(colors).filter((key) => key.startsWith('face:')))
    if (this.spec?.id !== spec.id) { this.planLevelId = null; this.wallView = 'up' }
    this.spec = spec
    this.wallPaint = wallPaint
    this.setEditingPlan(this.nav.editingPlan)
    const lightmapLoad = this.lightmapLoad = new AbortController()
    const signal = lightmapLoad.signal
    opening?.signal.addEventListener('abort', () => lightmapLoad.abort(), { once: true, signal })
    const active = () => token === this.loadToken && !signal.aborted && !this.disposed && !this.contextLost
    const resume = opening ? async () => {
      if (!active()) return 0
      const budget = await opening.resume()
      return active() ? budget : 0
    } : undefined
    const builtIn = !isCustomHome(spec.id)
    const textures = this.sceneTextures = new SceneTextures(builtIn ? spec.id : '', signal)
    const manifestRequest = this.requestLightmapManifest(spec, signal)
    const parcelRequest = import.meta.env.CUBY_PUBLIC !== '1' && __CUBY_PRIVATE_PARCEL__ && spec.id === 'la-rebuild'
      ? import('../landscape/privateParcel').then(({ loadPrivateParcel }) => loadPrivateParcel(signal, spec)) : undefined
    const demRequest = parcelRequest ? undefined : loadPalisadesDem(spec.site, signal)
    const imageryRequest = builtIn && !parcelRequest ? loadTerrainImagery(spec.id, signal) : undefined
    this.upgrades = upgrades
    this.lib.furn(true)
    this.lib.applyFinishes(finishes ?? spec.finishes, upgrades, spec.finishes.roof)
    this.finishListingTrim()
    if (!parcelRequest) this.ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
    const [manifest, parcel] = await Promise.all([manifestRequest, parcelRequest]).catch((error) => {
      if (active()) throw error
      return [null, undefined] as const
    })
    if (!active() || (resume && !await resume())) return
    this.parcel = parcel
    const renderSite = parcel?.site(spec.site) ?? spec.site
    if (parcel) this.ground = parcel.ground
    report?.('data', 8)
    progress(0.15, 'Building the house')
    const lightmapReceivers = manifest !== null || (builtIn && hasLaInteriors(spec))
    const home = resume ? await runSlices(buildHomeSlices(spec, this.lib, this.ground, lightmapReceivers), resume)
      : buildHome(spec, this.lib, this.ground, lightmapReceivers)
    if (!home) return
    if (!active()) { home.dispose(); return }
    this.home = home
    this.post.setAoScale(spec.levels[0]?.ceiling)
    this.setCutaway(home)
    this.exteriorWalls = new ExteriorWalls(this.home, spec, this.lib)
    this.exteriorWalls.apply(this.configuredExterior(this.exteriorDesign))
    this.world.add(this.home.root)
    this.buildSolarUpgrade()
    this.buildLightPool()
    report?.('scene', 15)
    // terrain (exclude footprint + platforms from the lawn)
    const excl = [...this.home.footprint, ...(spec.platforms ?? []).map((p) => p.poly)]
    const exteriorViews = this.nav.exteriorCameraViews(this.home, spec.views)
    progress(0.32, 'Preparing the landscape')
    const backplate = !parcel && hasLaInteriors(spec) ? this.laBackplate : undefined
    const cacheGround = this.quality.desktop && (this.quality.tier === 'high' ? 'high' : true)
    const [dem, surfaceData] = await Promise.all([demRequest, imageryRequest])
    if (!active()) return
    const terrainArgs = [renderSite, this.ground, this.lib, excl, this.quality.tier === 'low', home.foundationContacts, exteriorViews, backplate, cacheGround, dem, spec.id, parcel, surfaceData] as const
    const terrain = resume ? await runSlices(buildTerrainSlices(...terrainArgs), resume) : buildTerrain(...terrainArgs)
    if (!terrain) return
    if (!active()) {
      terrain.dispose()
      terrain.group.traverse((object) => { if (object instanceof THREE.Mesh) object.geometry.dispose() })
      return
    }
    this.terrain = terrain
    // Building, planting and opaque furniture can reject covered ground fragments
    // before the desktop terrain shader samples its cache or material layers.
    if (this.quality.desktop) {
      for (const surface of terrain.surfaces) surface.renderOrder = 8
      this.setFoliageMultisampling(terrain.group)
    }
    this.world.add(terrain.group)
    report?.('scene', 22)
    const world = { home, terrain: terrain.mesh, spec: this.navigationSpec(spec) }
    if (resume) {
      await runSlices(this.nav.setWorldSlices(world), resume)
      if (!active()) return
    } else this.nav.setWorld(world)
    const wallTextures = this.applyWallPaint()
    this.applySurfaceColors()
    // camera to the first view immediately so something is on screen
    const view = world.spec.views.find((v) => v.id === viewId) ?? spec.views[0]
    if (siteEdit) {
      this.planLevelId = siteEdit.level
      this.nav.restore(siteEdit.camera)
    } else this.nav.jumpTo(view, { immediate: true })
    this.syncPlanLevels()
    progress(0.52, 'Preparing textures')
    const openingFrustum = this.quality.desktop ? this.openingFrustum() : null
    const initialTextures = textures.prepare(this.world, openingFrustum, report
      ? (done, total) => { if (active()) report('assets', 24 + Math.floor(14 * done / total)) }
      : undefined)
    const openingBackplate = view.mode === 'walk' ? backplate?.prepare() : undefined
    await Promise.all([this.atmosphere.ready, initialTextures, wallTextures, openingBackplate]).catch((error) => {
      if (token === this.loadToken) this.preparingScene = false
      throw error
    })
    if (!active() || (resume && !await resume())) return
    report?.('assets', 41)
    if (resume) {
      await runSlices(this.atmosphere.upload(), resume)
      if (!await resume()) return
    }
    progress(0.68, 'Lighting the scene')
    this.atmosphere.setSite(spec.site.sunAzimuth, spec.site.sunElevation, this.parcel?.site(spec.site) ?? spec.site, this.siteGeography)
    if (siteEdit) this.setHour(siteEdit.hour)
    else {
      this.setTime(spec.openingLight?.sky ?? spec.site.sky, !resume)
      if (resume) {
        const probes = this.atmosphere.environmentSlices(this.scene.environmentIntensity)
        if (report) {
          await runSlices((function* () {
            for (const step of probes) {
              report('scene', 45)
              yield step
            }
            report('scene', 49)
          })(), resume)
        } else await runSlices(probes, resume)
        if (!active()) return
        this.applySkyEnvironment(false)
        this.exposureNow = this.baseExposure
      }
    }
    if (!this.quality.desktop) await this.prepareLawn(spec, view, exteriorViews, active, resume)
    if (!active()) return
    this.refreshRoomLight()
    this.applyModeVisibility(this.nav.mode)
    const afterOpening = opening
      ? opening.revealed.then(() => this.paused ? this.idle(active) : this.afterOpening(active))
      : undefined
    let openingPlanting: Promise<void> | undefined
    if (report && view.mode === 'orbit') {
      let mounted!: () => void
      const visiblePlanting = new Promise<void>((resolve) => { mounted = resolve })
      openingPlanting = this.prepareVegetation(spec, textures, signal, { ready: mounted, continue: afterOpening! }).catch((error) => {
        if (active()) console.warn('planting failed', error)
      }).finally(mounted)
      await Promise.all([visiblePlanting, this.quality.desktop ? this.prepareLawn(spec, view, exteriorViews, active, resume) : undefined])
      if (!active()) return
      report('scene', 57)
    }
    const prepareFurnitureBeforeOpening = view.mode === 'walk' || (opening && 'requireFurniture' in opening && opening.requireFurniture)
    if (prepareFurnitureBeforeOpening) {
      progress(0.78, 'Furnishing')
      this.furnishing = this.prepareFurniture(spec, textures, manifest, signal, token, view).catch((error) => {
        if (token === this.loadToken) console.warn('furnishing failed', error)
      })
      await this.furnishing
    }
    if (!active()) return
    if (resume) {
      progress(0.88, 'Finishing the scene')
      await runSlices(textures.upload(this.world, this.renderer), resume)
      if (!this.quality.desktop && landing?.preloading()) await runSlices(this.compileOpeningMaterials(), async () => {
        const budget = await resume()
        return landing.preloading() ? budget : 0
      })
      if (!active()) return
    }
    report?.('scene', 81)
    if (!report && this.quality.desktop && !this.gpu.software && this.renderer.extensions.has('KHR_parallel_shader_compile')) {
      progress(0.91, 'Preparing the first view')
      await this.compileFirstView()
      if (!active()) return
    }
    this.preparingScene = false
    this.shadowsDirty = true
    performance.mark('opening-textures', { detail: textures.openingFiles() })
    this.loadedAt = performance.now()
    const streamAfter = afterOpening ?? this.afterOpening(active)
    if (!prepareFurnitureBeforeOpening) {
      this.furnishing = streamAfter.then(async (ready) => {
        if (ready) await this.prepareFurniture(spec, textures, manifest, signal, token)
      }).catch((error) => { if (active()) console.warn('furnishing failed', error) })
    }
    this.streaming = this.streamHome(spec, view, exteriorViews, textures, signal, active, streamAfter, this.furnishing, openingPlanting).catch((error) => {
      if (!signal.aborted) console.warn('scene streaming failed', error)
    })
    progress(1, 'Ready')
  }

  private async prepareLawn(spec: HomeSpec, view: ViewSpec, exteriorViews: ViewSpec[], active: () => boolean, resume?: SceneYield): Promise<void> {
    if (!this.quality.grass) return
    const centre: [number, number] = [(this.home!.bounds.min.x + this.home!.bounds.max.x) / 2, (this.home!.bounds.min.z + this.home!.bounds.max.z) / 2 + 2]
    if (spec.site.ground === 'lawn' || spec.site.ground === 'meadow') {
      const foregrounds = spec.site.climate === 'palisades' ? exteriorForegrounds(exteriorViews) : []
      const radius = Math.max(30, ...foregrounds.map(([, b]) => Math.hypot(b[0] - centre[0], b[1] - centre[1]) + 9))
      const lawnOptions = {
        ground: this.ground, lawnAt: this.terrain!.lawnAt, count: this.quality.grass, centre, radius, foregrounds,
        renderer: this.quality.desktop ? this.renderer : this.mobileRenderer, movingView: this.quality.desktop && this.quality.tier === 'medium' ? this.movingLandscapeView : undefined,
        compact: this.quality.tier === 'low', detailView: this.nav.fitView(view),
        batchedDetail: this.quality.desktop ? this.quality.tier === 'high' : this.quality.tier === 'medium',
        alphaToCoverage: this.post.composer.multisampling > 0,
        meadow: spec.site.ground === 'meadow',
      }
      const lawn = resume ? await runSlices(buildLawnSlices(lawnOptions), resume) : buildLawn(lawnOptions)
      if (!lawn) return
      if (!active()) { this.disposeBatches(lawn); return }
      if (this.quality.desktop) this.setFoliageMultisampling(lawn)
      this.world.add(lawn)
      this.lawnObj = lawn
      this.applyLandscapeDensity(lawn)
      this.shadowsDirty = true
      this.lodEye.set(1e9, 0, 0)
    }
  }

  private openingFrustum(): THREE.Frustum {
    this.scene.updateMatrixWorld()
    this.camera.updateMatrixWorld()
    const projection = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    return new THREE.Frustum().setFromProjectionMatrix(projection)
  }

  private async compileFirstView(onCompiled?: (done: number) => void): Promise<void> {
    const frustum = this.openingFrustum()
    const visible = new THREE.Group()
    this.scene.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh && (!mesh.frustumCulled || frustum.intersectsObject(mesh))) visible.children.push(mesh)
    })
    const target = this.renderer.getRenderTarget()
    const start = performance.now()
    this.renderer.setRenderTarget(this.post.composer.inputBuffer)
    let compilation: Promise<unknown>
    try { compilation = this.renderer.compileAsync(visible, this.camera, this.scene) }
    finally { this.renderer.setRenderTarget(target) }
    const work = [compilation, this.post.compileOpening()]
    let done = 0
    await Promise.all(onCompiled ? work.map((job) => job.then(() => onCompiled(++done))) : work)
    performance.measure('opening-programs', { start, end: performance.now() })
  }

  private *compileOpeningMaterials(): Generator<void> {
    const meshes: THREE.Object3D[] = []
    this.scene.traverseVisible((object) => {
      if ((object as THREE.Mesh).isMesh) meshes.push(object)
    })
    for (const mesh of meshes) {
      const target = this.renderer.getRenderTarget()
      this.renderer.setRenderTarget(this.post.composer.inputBuffer)
      try {
        this.renderer.compile(mesh, this.camera, this.scene)
      } finally {
        this.renderer.setRenderTarget(target)
      }
      yield
    }
  }

  private async idle(active: () => boolean): Promise<boolean> {
    if (!active()) return false
    await new Promise<void>((resolve) => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 120 })
      else setTimeout(resolve, 16)
    })
    return active()
  }

  private async afterOpening(active: () => boolean): Promise<boolean> {
    // Give the first painted frame the GPU before background work.
    for (let i = 0; i < 3 && active(); i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    return this.idle(active)
  }

  private async streamHome(spec: HomeSpec, view: ViewSpec, exteriorViews: ViewSpec[], textures: SceneTextures, signal: AbortSignal, active: () => boolean,
    afterOpening: Promise<boolean>, furnishing: Promise<void>, openingPlanting?: Promise<void>): Promise<void> {
    let vegetationReady!: () => void
    this.vegetationReady = new Promise<void>((resolve) => { vegetationReady = resolve })
    if (!await afterOpening || !active()) { vegetationReady(); return }
    this.streamingShadows = true
    try {
      this.probesDeferred = false
      this.invalidate()
      const refine = textures.refine(() => this.idle(active), this.quality.desktop || this.embedded ? this.world : undefined)
      const terrain = this.terrain
      const bakeGround = async () => {
        if (!terrain?.bakeGround) return
        const material = terrain.mesh.material
        await textures.prepareMaterials(Array.isArray(material) ? material : [material])
        if (!await this.idle(active)) return
        if (this.embedded && this.paused) this.groundBakePending = true
        else terrain.bakeGround(this.renderer)
        this.invalidate()
      }
      const work = [
        this.quality.desktop && !this.lawnObj ? this.prepareLawn(spec, view, exteriorViews, active, async () => await this.idle(active) ? 5 : 0) : undefined,
        this.post.clouds?.prepare(),
        (openingPlanting ?? this.prepareVegetation(spec, textures, signal)).finally(vegetationReady),
        furnishing,
        this.atmosphere.loadStars(),
        !this.parcel && hasLaInteriors(spec) ? this.laBackplate.prepare() : undefined,
        bakeGround(),
        refine,
      ]
      await Promise.all(work)
      if (!await this.idle(active) || !this.home) return
      this.windowProbePending = true
      if (!this.embedded && (!this.quality.desktop || this.paused)) this.refreshWindowEnvironment()
      this.shadowsDirty = true
      this.refreshRoomLight()
      if (this.parcel && terrain) this.prepareParcelPrograms(terrain.group)
      performance.mark('scene-settled')
    } finally {
      if (active()) this.streamingShadows = false
    }
  }

  private prepareParcelPrograms(group: THREE.Group): void {
    const target = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.post.composer.inputBuffer)
    try {
      // Permanent light slots keep the same shader layout as the user scrubs time.
      this.renderer.compile(group, this.camera, this.scene)
    } finally {
      this.renderer.setRenderTarget(target)
    }
  }

  private setListingExterior(interior: boolean): void {
    if (this.parcel || !this.spec || !hasLaInteriors(this.spec)) return
    const active = this.laBackplate.setView(interior)
    this.terrain?.setWindowDetail?.(active)
    // Distant coverage is already in the photograph. Keep the authored
    // planting and the neighbouring buildings where they meet the real parcel.
    for (const part of this.vegObj?.children ?? []) {
      if (part.userData.forestInstances || part.userData.horizonFoliage) part.visible = !active
    }
  }

  private refreshWindowEnvironment(): void {
    if (!this.windowProbePending || !this.home || !this.spec || !this.scene.environment ||
      this.daylight < 0.45 || this.nav.mode === 'plan') return
    // The site reflection needs the streamed trees and the visible garden upgrade.
    const hidden: THREE.Object3D[] = [this.home.walls, this.home.roofs, this.home.ceilings, this.firelight.group]
    const landscape = this.landscapeLights
    if (landscape) hidden.push(...landscape.children.filter((child) => child !== landscape.lights))
    if (this.cutaway) hidden.push(this.cutaway.group)
    if (this.furnitureRoot) hidden.push(this.furnitureRoot)
    if (this.contacts) hidden.push(this.contacts)
    if (this.solarUpgrade) hidden.push(this.solarUpgrade)
    const backplateActive = this.laBackplate.uniforms.uLaBackplateOn.value
    this.setListingExterior(false)
    const bounce = this.exteriorBounce.intensity
    this.exteriorBounce.intensity = this.bounceAtHour
    this.windowProbePending = false
    try {
      const home = this.home, spec = this.spec
      const muted = [...this.windowLights, this.practicalLights, this.floorBounce, this.firelight.light]
      if (landscape) muted.push(landscape.lights)
      this.withMutedLights(muted, () => this.windowEnvironment.capture(this.renderer, this.scene, home.bounds, spec.views[0].pos,
        Math.max(32, (this.quality.tier === 'high' ? 128 : 64) * this.probeScale), hidden))
      this.windowEnvironment.setLight(this.daylight, this.scene.environmentIntensity)
      this.post.accum?.reset()
    } catch (error) {
      console.warn('Window environment capture failed', error)
    } finally {
      this.exteriorBounce.intensity = bounce
      this.setListingExterior(backplateActive)
    }
  }

  private requestLightmapManifest(spec: HomeSpec, signal: AbortSignal | undefined) {
    return !signal || isCustomHome(spec.id) || new URLSearchParams(location.search).get('lightmaps') === 'off'
      ? null : fetchLightmapManifest(spec, signal)
  }

  private bindLightmaps(bake: LightmapData, spec: HomeSpec, home: BuiltHome, root: THREE.Group, placement: FurniturePlacement) {
    this.surfaceCoatings.clear()
    this.wallFinishes.reset()
    this.probes?.apply(null)
    this.lightmaps = bake.apply([
      ...home.lightmapMeshes,
      ...root.children.filter((mesh): mesh is LightmapMesh => !!mesh.userData.lightmapLevel),
    ])
    if (this.lightmaps) {
      this.furnitureLighting = { key: lightmapShellKey(spec), root, placement }
      this.lightmapLayoutMatches = true
      this.lightmapBlend = 1
    }
    const wallTextures = this.applyWallPaint()
    this.applySurfaceColors()
    return wallTextures
  }

  private async buildFurnishing(
    spec: HomeSpec, home: BuiltHome, ground: GroundFn, placement: FurniturePlacement,
    manifest: LightmapManifest | null, signal?: AbortSignal, stream?: NonNullable<Parameters<typeof placeFurniture>[4]>['stream'],
  ) {
    const [furnishing, lighting] = await Promise.allSettled([
      placeFurniture(spec, this.lib, home, ground, { ...this.furnitureOptions(placement, ground), lightmaps: !!manifest, stream }),
      manifest && signal ? fetchLightmapData(spec.id, manifest, signal, this.quality.tier !== 'high') : null,
    ])
    const bake = lighting.status === 'fulfilled' ? lighting.value : null
    if (furnishing.status === 'rejected') {
      bake?.dispose()
      throw furnishing.reason
    }
    return { root: furnishing.value, bake }
  }

  private async prepareFurniture(spec: HomeSpec, textures: SceneTextures, manifest: LightmapManifest | null,
    signal: AbortSignal, token: number, openingView?: ViewSpec): Promise<void> {
    const home = this.home
    const terrain = this.terrain
    if (!home || !terrain) return
    const contacts: FurniturePlacement = { mesh: null, tourObstacles: [] }
    const active = () => token === this.loadToken && !signal.aborted && !this.contextLost
    const stream = openingView && this.quality.tier === 'high' ? undefined : {
      active, pause: () => this.idle(active),
      focus: openingView ? [openingView.pos[0], openingView.pos[2]] as [number, number] : undefined,
    }
    let bake: LightmapData | null = null
    let furn: THREE.Group | undefined
    let prepared = false
    try {
      const result = await this.buildFurnishing(spec, home, terrain.ground, contacts, manifest, signal, stream)
      furn = result.root
      bake = result.bake
      if (!active()) return
      await textures.prepare(furn)
      if (!active()) return
      prepared = true
    } finally {
      if (!prepared) {
        bake?.dispose()
        this.disposeContacts(contacts.mesh)
        if (furn) this.disposeBatches(furn)
      }
    }
    if (bake) this.bindLightmaps(bake, spec, home, furn, contacts)
    this.furnitureRoot = furn
    this.applySurfaceColors()
    this.furniturePoses = contacts.poses
    this.world.add(furn)
    this.replaceContacts(contacts.mesh)
    this.tourObstacles = contacts.tourObstacles
    this.nav.setSpawnFurniture(contacts.tourObstacles)
    if (openingView?.mode === 'walk' && this.nav.mode === 'walk') this.nav.jumpTo(openingView, { immediate: true })
    this.applyModeVisibility(this.nav.mode)
    this.shadowsDirty = true
    this.buildLightPool(true)
    this.setNightLights(this.nightMix)
    this.refreshRoomLight()
    this.updateLightmaps()
  }

  private async prepareVegetation(spec: HomeSpec, textures: SceneTextures, signal: AbortSignal,
    opening?: { ready: () => void; continue: Promise<boolean> }): Promise<void> {
    if (this.parcel) {
      // Keep the planted garden. The real parcel has no synthetic coastal shelf or street.
      spec = { ...spec, site: { ...this.parcel.site(spec.site, false), slope: undefined } }
    }
    const dbg = new URLSearchParams(location.search).get('skip') ?? ''
    if (dbg.includes('veg')) { spec = { ...spec, site: { ...spec.site, trees: dbg.includes('trees') ? [] : spec.site.trees, forest: dbg.includes('forest') ? undefined : spec.site.forest, beds: dbg.includes('beds') ? [] : spec.site.beds } } }
    const mobile = this.mobileRenderer ? {
      renderer: this.mobileRenderer, low: this.quality.tier === 'low', phone: !this.quality.desktop,
    } : undefined
    const active = () => !signal.aborted && !this.disposed && !this.contextLost
    let mounted = false
    const pause = async () => (!mounted || !opening || await opening.continue) && await this.idle(active)
    const register = async (root: THREE.Group, part?: THREE.Group): Promise<boolean> => {
      if (active()) {
        const frustum = opening && !part ? this.openingFrustum() : null
        if (frustum) root.updateMatrixWorld(true)
        await textures.prepare(part ?? root, frustum)
      }
      if (!active()) {
        if (part) this.disposeBatches(part)
        return false
      }
      if (part) root.add(part)
      else {
        this.world.add(root)
        this.vegObj = root
        mounted = true
        opening?.ready()
      }
      if (this.quality.desktop) this.setFoliageMultisampling(part ?? root)
      if (this.landscapeDensity < 1) this.applyLandscapeDensity(root)
      this.shadowsDirty = true
      return true
    }
    const home = this.home, terrain = this.terrain
    if (!home || !terrain || !active()) return
    try {
      const platforms = spec.platforms ?? []
      const circulation = platforms.flatMap((p) => (p.stairs ?? []).map(({ from, to, width }) => {
        const [left, right] = pathSides([from, to], width / 2)
        return [...left, ...right.reverse()]
      }))
      const planting = {
        ground: this.ground, lawnAt: terrain.lawnAt, clear: [...home.rooms.map((r) => r.poly), ...platforms.map((p) => p.poly)],
        circulation, roofHeight: home.bounds.max.y, forestScale: this.quality.forest,
        foliageMSAA: this.post.composer.multisampling > 0, grassCount: 0, mobile,
        renderer: this.quality.desktop ? this.renderer : this.mobileRenderer,
        movingView: this.quality.desktop && this.quality.tier === 'medium' ? this.movingLandscapeView : undefined,
        exteriorViews: this.nav.exteriorCameraViews(home, spec.views),
        imagery: terrain.imagery,
        backdropGround: terrain.backdropGround,
        stations: spec.views.filter((v) => v.mode === 'orbit').map((v) => [v.pos[0], v.pos[2]] as V2),
      }
      const veg = await buildVegetation({ ...spec.site, paths: terrain.paths }, { ...planting, stream: { pause, register } })
      if (!active()) { if (!mounted) this.disposeBatches(veg); return }
      const beds = [...(spec.site.beds ?? [])]
        .sort((a, b) => Math.abs(signedArea(b.poly)) - Math.abs(signedArea(a.poly))).slice(0, 2)
        .map((bed) => ({ ...bed, density: 0.65, rocks: 0, plants: ['grassPlume', 'rosemary', 'lavender'] }))
      if (beds.length && await pause()) {
        const { climate, ground, sky, sunAzimuth, sunElevation } = spec.site
        const garden = await buildVegetation({ climate, ground, sky, sunAzimuth, sunElevation, beds, boundary: spec.site.boundary }, { ...planting, rng: 379 })
        if (active()) await textures.prepare(garden)
        if (!active()) { this.disposeBatches(garden); return }
        garden.visible = !!this.upgrades.landscaping
        veg.add(garden)
        this.gardenUpgrade = garden
        if (garden.visible) this.shadowsDirty = true
      }
    } catch (e) {
      // the house is still worth showing without its garden
      console.warn('planting failed', e)
    }
  }

  private buildSolarUpgrade(): void {
    this.solarUpgrade = null
    if (!this.spec || !this.home) return
    const option = OPTIONAL_SOLAR[this.spec.id]
    const roof = option && this.spec.roofs.find(({ id }) => id === option.roof)
    if (!roof) return
    const geometry = new GeoBuilder()
    buildRoofSolar(geometry, roof, option.array)
    const group = geometry.build(this.lib.m, { name: 'optional-solar', castShadow: false })
    group.visible = !!this.upgrades.solar
    this.home.roofs.add(group)
    this.solarUpgrade = group
  }

  private furnitureRoot: THREE.Group | null = null
  private contacts: ContactShadowBatch | null = null
  private readonly vanityShades = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>()
  private readonly scannedLampShades = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>()

  private prepareVanityLighting(listing: boolean): void {
    for (const [source, shade] of this.vanityShades) {
      shade.color.copy(source.color)
      shade.emissiveIntensity = listing ? THREE.MathUtils.lerp(1.25, 2.05, this.practicals) : 0
    }
  }

  private furnitureOptions(result: FurniturePlacement, ground = this.ground): Parameters<typeof placeFurniture>[4] {
    const poses = result.poses = new Map<string, FurniturePose>()
    return {
      renderer: this.quality.desktop ? this.renderer : this.mobileRenderer,
      tier: this.quality.tier,
      phoneLod: !this.quality.desktop && this.quality.tier !== 'high',
      configurableKitchen: true,
      onFloorFurniture: (items) => {
        result.mesh = furnitureContacts(items, ground)
      },
      onFurnitureBounds: (holder, bounds) => {
        if (this.spec && hasLaInteriors(this.spec)) {
          // Full-detail scans keep the fabric's own UVs and maps. Give the drum
          // its transmitted light separately from the procedural/mobile shade.
          holder.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return
            const lightShade = (source: THREE.Material) => {
              if (!(source instanceof THREE.MeshStandardMaterial) ||
                !['Lamp_Shade_Inside', 'Lamp_Shade_Outside'].includes(source.name)) return source
              let shade = this.scannedLampShades.get(source)
              if (!shade) {
                shade = source.clone()
                shade.emissive.set('#f5c994')
                shade.emissiveMap = null
                this.scannedLampShades.set(source, shade)
              }
              shade.emissiveIntensity = 0.53 * this.practicals
              return shade
            }
            object.material = Array.isArray(object.material) ? object.material.map(lightShade) : lightShade(object.material)
          })
          const vanity = holder.getObjectByName('vanity')
          vanity?.traverse((object) => {
            if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return
            const source = object.material
            // The mirror backlight already shares the glow batch with the tube sconces.
            if (!['glow', 'lampShade', 'paper', 'rattan'].includes(source.name)) return
            let shade = this.vanityShades.get(source)
            if (!shade) {
              shade = source.clone()
              shade.emissive.set('#ffe0bd')
              this.vanityShades.set(source, shade)
            }
            shade.emissiveIntensity = THREE.MathUtils.lerp(1.25, 2.05, this.practicals)
            object.material = shade
          })
        }
        holder.updateWorldMatrix(true, false)
        result.tourObstacles.push({ bounds, inverse: holder.matrixWorld.clone().invert(), baseY: holder.position.y })
        const { x, y, z } = holder.position
        poses.set(holder.userData.item, { x, z, rot: THREE.MathUtils.radToDeg(holder.rotation.y),
          box: { min: bounds.min.toArray(), max: bounds.max.toArray() }, baseY: y })
      },
    }
  }

  furniturePose(item: FurnitureItem, spec: HomeSpec) {
    const pose = spec === this.spec && this.furniturePoses?.get(item.id)
    if (!pose) return
    const { box, baseY, ...position } = pose
    return { item: { ...item, ...position }, box, baseY }
  }

  addFurnitureOverlay(group: THREE.Group): void { this.world.add(group); this.invalidate() }
  refreshFurnitureOverlay(): void { this.invalidate() }

  hideFurniturePreviewContact(id?: string): void {
    const mesh = this.contacts
    if (!mesh) return
    const range = id ? mesh.userData.contactRanges.get(id) : undefined
    mesh.material.uniforms.hiddenRange.value.set(range?.[0] ?? 0, range?.[1] ?? 0)
    this.invalidate()
  }

  private disposeContacts(mesh: ContactShadowBatch | null): void {
    if (!mesh) return
    mesh.removeFromParent()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }

  private replaceContacts(mesh: ContactShadowBatch | null): void {
    if (this.contacts === this.furnitureLighting?.placement.mesh) this.contacts?.removeFromParent()
    else this.disposeContacts(this.contacts)
    this.contacts = mesh
    if (mesh) {
      mesh.visible = this.nav.mode !== 'plan'
      mesh.material.uniforms.hiddenRange.value.set(0, 0)
      this.updateContactShadows()
      this.world.add(mesh)
    }
  }

  private updateContactShadows(goldenHour = this.presetHour('golden')): void {
    const uniforms = this.contacts?.material.uniforms
    if (!uniforms) return
    uniforms.daylight.value = THREE.MathUtils.lerp(0.035, 1, THREE.MathUtils.smoothstep(this.sunElevation, -6, 7))
    // Some lots use an earlier golden preset to keep their shaded rooms legible.
    const nearPreset = 1 - THREE.MathUtils.smoothstep(Math.abs(this.hour - goldenHour), 0.25, 1.6)
    const presetWarmth = 0.75 * nearPreset * THREE.MathUtils.smoothstep(this.sunElevation, -2, 7)
    uniforms.golden.value = Math.max(lowSunWeight(this.sunElevation), presetWarmth)
    uniforms.bakedWeight.value = this.lightmaps?.strength ?? 0
  }

  /** Rebuild the edited house, and reload the site if its terrain or planting inputs changed. */
  async rebuild(base: HomeSpec, finishes?: Finishes): Promise<void> {
    this.baseSpec = base
    const spec = withOptions(base, this.options, this.spec)
    if (this.spec?.id === spec.id && (this.siteEdit || JSON.stringify(this.spec.site) !== JSON.stringify(spec.site))) {
      const siteEdit = this.siteEdit ??= { camera: this.nav.snapshot(), hour: this.hour, level: this.planLevelId }
      const pending = this.loadHome(base, finishes ?? this.lib.finishes ?? undefined, undefined, this.upgrades, siteEdit, this.exteriorDesign, this.wallPaint, undefined, this.options)
      const token = this.loadToken
      try { await pending }
      finally { if (token === this.loadToken) this.siteEdit = null }
      return
    }
    if (!this.home || !this.terrain) return
    const current = this.spec
    if (!this.shellChange && current && current.id === spec.id && current.levels === spec.levels && current.site === spec.site &&
        current.roofs === spec.roofs && current.platforms === spec.platforms && current.roofDetails === spec.roofDetails &&
        current.plinth === spec.plinth && current.openingLight === spec.openingLight) {
      if (hasInteriorPackages(spec) && spec.finishes.interior !== current.finishes.interior) {
        await this.setFinishes({ ...(this.lib.finishes ?? spec.finishes), interior: spec.finishes.interior }, this.upgrades, false, spec)
      } else await this.installFurniture(spec)
      return
    }
    const pending = this.rebuildShell(spec, finishes)
    this.shellChange = pending
    this.furnishing = this.interiorChange = pending.catch(() => {})
    try { await pending }
    finally { if (this.shellChange === pending) this.shellChange = null }
  }

  private async rebuildShell(spec: HomeSpec, finishes?: Finishes): Promise<void> {
    const old = this.home
    const terrain = this.terrain
    if (!old || !terrain) return
    this.stopTour()
    const token = ++this.loadToken
    this.interiorRevision++
    this.interiorFade?.cancel()
    const active = () => token === this.loadToken && !this.disposed && !this.contextLost
    if (finishes) {
      this.lib.applyFinishes(finishes, this.upgrades, spec.finishes.roof)
      this.finishListingTrim()
    }
    const next = buildHome(spec, this.lib, this.ground, spec.id === 'la-rebuild')
    const contacts: FurniturePlacement = { mesh: null, tourObstacles: [] }
    let furn: THREE.Group | undefined
    let ready = false
    try {
      furn = await placeFurniture(spec, this.lib, next, this.ground, this.furnitureOptions(contacts))
      if (active()) await this.sceneTextures?.prepare(furn)
      ready = active()
    } finally {
      if (!ready) {
        next.dispose()
        this.disposeContacts(contacts.mesh)
        if (furn) this.disposeBatches(furn)
      }
    }
    if (!ready) return

    // Present the new shell and its furniture together so they share one shadow refresh.
    this.probes?.clear()
    this.clearLightmaps(false)
    this.spec = spec
    this.world.remove(old.root)
    this.exteriorWalls?.dispose()
    old.dispose()
    this.home = next
    this.post.setAoScale(spec.levels[0]?.ceiling)
    this.setCutaway(next)
    this.exteriorWalls = new ExteriorWalls(next, spec, this.lib)
    this.exteriorWalls.apply(this.configuredExterior(this.exteriorDesign))
    this.windowEnvironment.setBounds(next.bounds)
    this.world.add(next.root)
    this.buildSolarUpgrade()
    void this.sceneTextures?.prepare(next.root)
    this.nav.setWorld({ home: next, terrain: terrain.mesh, spec: this.navigationSpec(spec) })
    this.applyWallPaint()
    this.syncPlanLevels()
    if (this.furnitureRoot) {
      this.world.remove(this.furnitureRoot)
      this.disposeBatches(this.furnitureRoot)
    }
    this.furnitureRoot = furn
    this.applySurfaceColors()
    this.furniturePoses = contacts.poses
    this.world.add(furn)
    this.replaceContacts(contacts.mesh)
    this.tourObstacles = contacts.tourObstacles
    this.nav.setSpawnFurniture(contacts.tourObstacles)
    this.applyModeVisibility(this.nav.mode)
    this.buildLightPool()
    this.refreshRoomLight()
    this.atmosphere.setSite(spec.site.sunAzimuth, spec.site.sunElevation, this.parcel?.site(spec.site) ?? spec.site, this.siteGeography)
    this.applyHour(this.hour)
    if (this.moonActive) this.fitShadow()
  }

  /** Install prepared furniture in one frame, keeping the shell and the camera throughout the edit. */
  setFurniture(base: HomeSpec, settle?: Promise<void>): Promise<void> {
    this.baseSpec = base
    return this.installFurniture(withOptions(base, this.options, this.spec), settle)
  }

  private installFurniture(next: HomeSpec, settle?: Promise<void>): Promise<void> {
    const token = this.loadToken
    const revision = ++this.interiorRevision
    this.interiorFade?.cancel()
    const pending = this.furnishing.then(async () => {
      const { home, terrain } = this
      const active = () => token === this.loadToken && revision === this.interiorRevision && !this.disposed && !this.contextLost
      if (!home || !terrain || !active()) return
      const baked = this.furnitureLighting
      const matches = baked && baked.key === lightmapShellKey(next)
      const placement: FurniturePlacement = matches ? baked.placement : { mesh: null, tourObstacles: [] }
      const signal = this.lightmapLoad?.signal
      const manifest = !baked && hasLaInteriors(next) ? await this.requestLightmapManifest(next, signal) : null
      if (!active()) return
      let bake: LightmapData | null = null
      let root: THREE.Group | undefined
      let installed = false
      try {
        if (matches) root = baked.root
        else ({ root, bake } = await this.buildFurnishing(next, home, terrain.ground, placement, manifest, signal))
        if (!matches && active()) await this.sceneTextures?.prepare(root)
        if (settle && active()) await settle
        if (!active()) return
        const old = this.furnitureRoot
        if (old !== root) {
          old?.removeFromParent()
          if (old && old !== baked?.root) this.disposeBatches(old)
          this.furnitureRoot = root
          this.applySurfaceColors()
          this.world.add(root)
          this.replaceContacts(placement.mesh)
        }
        this.spec = next
        this.furniturePoses = placement.poses
        this.lightmapLayoutMatches = !baked || !!matches
        const wallTextures = bake ? this.bindLightmaps(bake, next, home, root, placement) : undefined
        this.updateLightmaps()
        installed = true
        this.tourObstacles = placement.tourObstacles
        this.nav.setSpawnFurniture(placement.tourObstacles)
        this.applyModeVisibility(this.nav.mode)
        this.buildLightPool(hasLaInteriors(next))
        this.setNightLights(this.nightMix)
        this.refreshRoomLight()
        this.probes?.invalidate(home.rooms)
        if (old !== root) this.shadowsDirty = true
        await wallTextures
      } finally {
        if (!installed && !matches) {
          bake?.dispose()
          this.disposeContacts(placement.mesh)
          if (root) this.disposeBatches(root)
        }
      }
    })
    this.interiorChange = pending.catch(() => {})
    return pending
  }

  /** binary glTF of the house + furniture (for CAD / other tools) */
  async exportGLB({ includeSite = false, offline = false } = {}): Promise<Blob> {
    await this.waitForScene()
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    const root = new THREE.Group()
    if (this.home) root.add(this.home.root.clone(true))
    if (this.furnitureRoot) {
      const furniture = new THREE.Group()
      for (const child of this.furnitureRoot.children) {
        const copy = isInstanceBatch(child) ? expandInstanceBatch(child) : child.clone(true)
        copy.visible = true
        furniture.add(copy)
      }
      root.add(furniture)
    }
    if (includeSite) {
      if (this.terrain) root.add(this.terrain.group.clone(true))
      const transform = new THREE.Matrix4()
      const position = new THREE.Vector3()
      const copyPlanting = (source: THREE.Object3D): THREE.Object3D => {
        if (isInstanceBatch(source)) {
          const geometry = instanceGeometry(source.geometry)
          geometry.deleteAttribute('instanceIndex')
          const copy = new THREE.InstancedMesh(geometry, source.material, source.instancesCount)
          let count = 0
          for (let i = 0; i < source.instancesCount; i++) {
            source.getMatrixAt(i, transform)
            position.setFromMatrixPosition(transform)
            if (position.distanceToSquared(this.camera.position) < (offline ? 105 : 40) ** 2) copy.setMatrixAt(count++, transform)
          }
          copy.count = count
          copy.visible = count > 0
          copy.name = source.name
          copy.matrix.copy(source.matrix)
          copy.matrixAutoUpdate = false
          return copy
        }
        const copy = source.clone(false)
        for (const child of source.children) if (child.visible) copy.add(copyPlanting(child))
        return copy
      }
      if (this.vegObj) root.add(copyPlanting(this.vegObj))
    }
    const offlineWater = offline ? new THREE.MeshStandardMaterial({ name: 'Cycles ocean', color: '#356377', roughness: 0.21 }) : null
    root.traverse((o) => {
      if (o.userData.planLevel) o.visible = true
      const mesh = o as THREE.Mesh
      if (mesh.isMesh && mesh.material === this.lib.m.glass) mesh.material = this.lib.physicalGlass
      if (mesh.isMesh && offlineWater && mesh.name === 'ocean') mesh.material = offlineWater
      if (includeSite && mesh.isMesh && !Array.isArray(mesh.material) && mesh.material instanceof THREE.ShaderMaterial) {
        mesh.visible = false
      }
    })
    try {
      prepareGLTFTextures(root)
      const out = await new GLTFExporter().parseAsync(root, {
        binary: true, onlyVisible: true, maxTextureSize: includeSite ? 768 : Infinity,
      })
      return new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' })
    } finally { offlineWater?.dispose() }
  }

  /** Offline photo export uses the same finish selection and lighting layout as the configurator. */
  async exportStillScene(exterior: ExteriorDesign = this.exteriorDesign, interior?: string) {
    await this.waitForScene()
    if (interior && this.lib.finishes) await this.setFinishes({ ...this.lib.finishes, interior }, this.upgrades, false)
    this.exteriorDesign = exterior
    await this.applyExterior(exterior)
    const blob = await this.exportGLB({ includeSite: true, offline: true })
    return {
      blob,
      ground: this.spec?.site.ground,
      azimuth: this.spec?.site.sunAzimuth ?? -45,
      openings: this.home?.daylightOpenings.map(({ pos, inward, width, height }) => ({
        position: pos.toArray(), inward: inward.toArray(), width, height,
      })) ?? [],
      lamps: [...this.roomLights, ...this.sconceLights.map((light) => ({ light, intensity: 7.5 }))].map(({ light, intensity }) => ({
        position: light.position.toArray(), color: light.color.toArray(), intensity,
        ...(light instanceof THREE.SpotLight ? { target: light.target.position.toArray(), angle: light.angle } : {}),
      })),
    }
  }

  /** Offline tours share the settled app's default finishes and walkable floor geometry. */
  async exportPanoramaScene(stations: PanoramaStation[]) {
    await this.waitForScene()
    const { spec, home } = this
    if (!spec || !home) throw new Error('Load a home before exporting its panorama stations')
    const poses = Object.fromEntries(stations.map((station) => [station.id, {
      view: { ...panoramaStation(station, spec, home, this.tourObstacles,
        (x, z, maxY) => this.nav.floorAt(x, z, maxY)),
        ...(spec.planRevision !== undefined && { planRevision: spec.planRevision }) },
      exterior: !!station.platform,
    }]))
    this.camera.position.fromArray(Object.values(poses)[0].view.pos)
    return { ...await this.exportStillScene(), poses, site: spec.site }
  }

  /** Sample the settled app tour for a short, edited, offline walkthrough. */
  sampleStillTour(frameCount: number, fps: number) {
    if (!this.spec || !this.home) throw new Error('Load a home before sampling its tour')
    const plan = buildTour(this.spec, this.home, view => this.nav.fitView(view), this.ground, this.tourObstacles)
    if (!plan) throw new Error('This home has no walkable tour')
    const pose = { ...plan.shots[0].end, position: new THREE.Vector3() }
    const shots = plan.shots.map((shot, index) => ({
      shot, index,
      // A short edit uses the closing part of long moves, where the camera settles.
      weight: shot.duration ? Math.min(2.6, shot.duration) : 1,
    }))
    const total = shots.reduce((sum, shot) => sum + shot.weight, 0)
    const scale = Math.min(1, frameCount / (fps * total))
    let end = 0
    let first = 0
    return shots.flatMap(({ shot, index, weight }) => {
      end += weight
      const count = Math.round(end / total * frameCount) - first
      first += count
      return Array.from({ length: count }, (_, frame) => {
        const tail = shot.duration ? Math.min(1, weight * scale / shot.duration) : 0
        const progress = count > 1 ? frame / (count - 1) : 1
        shot.sample(1 - tail * (1 - progress), pose)
        return { shot: index, title: shot.title, position: pose.position.toArray(),
          yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov, interior: pose.mode === 'walk' && !shot.title.endsWith('Deck') }
      })
    })
  }

  /** interior surfaces + every furniture material receive the captured room light */
  private refreshRoomLight(): void {
    if (!this.home) return
    const { floorWood, floorStone, floorTile, counter, stainless, brass } = this.lib.m
    const la = this.spec !== null && hasLaInteriors(this.spec)
    const reflective = [floorWood, floorStone, floorTile, counter, stainless, brass]
    if (!la) reflective.splice(4, 0, this.lib.kitchenCounter)
    this.post.reflections?.setReceivers([this.home.root, ...(this.furnitureRoot ? [this.furnitureRoot] : [])],
      [...reflective, ...(this.lightmaps?.variantsOf(reflective) ?? [])])
    if (!this.probes) return
    if (this.spec?.interiorLighting?.reflections === 'sky') {
      this.probes.clear()
      return
    }
    this.probes.useNeutralDaylight(la, la ? (this.quality.tier === 'high' ? 512 : 256) * this.probeScale : 0, this.quality.desktop && this.nav.mode !== 'walk')
    const interior = INTERIOR_MATS.map((k) => this.lib.m[k])
    interior.push(this.lib.m.mirror, tvScreenMaterial(this.lib.m.mirror))
    this.lib.m.mirror.roughness = la ? 0.025 : 0.075
    this.prepareVanityLighting(la)
    const mats: THREE.Material[] = [...interior, ...(this.lightmaps?.variantsOf(interior) ?? []), ...this.wallFinishes.activeMaterials()]
    this.furnitureRoot?.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) mats.push(...(Array.isArray(m) ? m : [m])) })
    this.probes.setMaterials(mats)
    this.probes.invalidate(this.home.rooms)
    this.applyRoomLight()
  }

  private roomKey: string | null = null
  private exposureRoom: RoomInfo | undefined
  private trackRoom(name: string | null): void {
    const feet = this.camera.position.y - 1.62
    const room = name ? this.home?.rooms.find((r) => r.name === name && Math.abs(r.floorY - feet) < 0.8) : undefined
    const key = room ? RoomProbes.key(room) : null
    this.exposureRoom = room
    if (key !== this.roomKey) {
      this.roomKey = key
      this.setRoomWindows(room)
      this.fitShadow()
    }
    this.applyRoomLight()
  }

  /** room light only while walking inside; outside and in plan view the sky lights everything */
  private applyRoomLight(): void {
    const key = this.nav.mode === 'walk' ? this.roomKey : null
    if (!this.probes) return
    this.probes.current = key
    this.probes.setWindowFill(key !== null && this.windowLightCount > 0)
    this.probes.apply(key)
  }

  private setRoomWindows(room: BuiltHome['rooms'][number] | undefined): void {
    const spec = this.spec
    const taskLight = this.interiorTaskLight
    if (room) {
      const bounds = new THREE.Box3()
      for (const [x, z] of room.poly) bounds.expandByPoint(new THREE.Vector3(x, room.floorY, z))
      bounds.max.y += room.kind === 'living' ? 4.3 : 2.6
      this.windowEnvironment.setRoom(bounds, new THREE.Vector3(room.center[0], room.floorY + 1.3, room.center[1]))
    }
    taskLight.intensity = this.taskLightPower = 0
    if (spec && hasLaInteriors(spec) && room && ['bath', 'closet', 'garage', 'hall'].includes(room.kind)) {
      const fixture = spec.lights?.find((light) => light.interior && pointInPoly(light.pos[0], light.pos[2], room.poly))
      if (fixture) {
        taskLight.position.set(...fixture.pos)
        taskLight.position.y -= 0.03
        taskLight.target.position.copy(taskLight.position).y -= 1
        taskLight.angle = room.kind === 'bath' ? 1.26 : 1.05
        this.taskLightPower = room.kind === 'garage' ? 6 : room.kind === 'bath' ? 3.0 : 2.7
      }
    }
    const windowsEnabled = this.quality.tier !== 'low' || (spec !== null && hasLaInteriors(spec))
    const openings = room && windowsEnabled ? this.home?.daylightOpenings
      .filter(({ level, pos }) => level === room.level && pointInPoly(pos.x, pos.z, room.poly))
      .sort((a, b) => b.width * b.height - a.width * a.height) : undefined
    this.windowLightCount = Math.min(openings?.length ?? 0, this.windowLights.length)
    this.windowLights.forEach((light, i) => {
      const opening = openings?.[i]
      light.intensity = 0
      if (!opening) return
      light.width = opening.width
      light.height = opening.height
      light.position.copy(opening.pos)
      light.lookAt(this.windowLightTarget.copy(opening.pos).add(opening.inward))
    })
  }

  private disposeBatches(root: THREE.Object3D): void {
    const importedMaterials = new Set<THREE.Material>()
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) {
        if (mesh instanceof THREE.InstancedMesh) mesh.dispose()
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (material.userData.ownsImportedTextures) importedMaterials.add(material)
        }
      }
      if (isInstanceBatch(o)) {
        if (!isInstanceBatch(o.parent)) o.dispose()
        o.geometry.dispose()
      } else if (mesh.isMesh && mesh.userData.ownsBatchGeometry) mesh.geometry.dispose()
    })
    for (const material of importedMaterials) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose()
      material.dispose()
    }
  }

  private clearLightmaps(cancelLoad = true): void {
    this.surfaceCoatings.clear()
    this.wallFinishes.reset()
    if (cancelLoad) {
      this.lightmapLoad?.abort()
      this.lightmapLoad = null
    }
    this.lightmaps?.dispose()
    this.lightmaps = null
    const baked = this.furnitureLighting
    this.furnitureLighting = null
    this.lightmapBlend = 1
    this.lightmapLayoutMatches = true
    if (baked && baked.root !== this.furnitureRoot) this.disposeBatches(baked.root)
    if (baked && baked.placement.mesh !== this.contacts) this.disposeContacts(baked.placement.mesh)
  }

  private clearWorld(releaseAssets = false): void {
    const materials = new Set<THREE.Material>()
    if (releaseAssets) {
      const collect = (root: THREE.Object3D | undefined) => root?.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh) return
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material)
      })
      collect(this.world)
      collect(this.furnitureLighting?.root)
    }
    this.cutaway?.dispose()
    this.cutaway = null
    this.exteriorWalls?.dispose()
    this.exteriorWalls = null
    this.stopTour()
    this.navigationPoses.clear()
    this.currentViewId = null
    this.nav.clearWorld()
    this.tourObstacles = []
    this.replaceContacts(null)
    this.post.reflections?.setReceivers([], [])
    this.probes?.clear()
    this.clearLightmaps()
    this.windowEnvironment.clear()
    this.furnitureOcclusion.clear()
    this.thinTransmission.clear()
    this.laBackplate.setView(false)
    this.parcel = undefined
    this.windowProbePending = false
    this.lawnObj = null
    this.vegObj = null
    this.gardenUpgrade = null
    this.solarUpgrade = null
    if (this.home) {
      this.world.remove(this.home.root)
      this.home.dispose()
    }
    this.terrain?.dispose()
    this.terrain = null
    this.furnitureRoot = null
    this.furniturePoses = undefined
    for (const c of [...this.world.children]) {
      this.world.remove(c)
      this.disposeBatches(c)
      c.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh || mesh.userData.ownsBatchGeometry || isInstanceBatch(mesh)) return
        mesh.geometry.dispose()
      })
    }
    if (releaseAssets) {
      this.materialBalls?.dispose()
      this.materialBalls = null
      const textures = new Set<THREE.Texture>()
      for (const material of materials) {
        for (const texture of meshMaterialTextures(material)) {
          if (!texture.isRenderTargetTexture) textures.add(texture)
        }
        material.dispose()
      }
      for (const texture of textures) texture.dispose()
      for (const shade of this.vanityShades.values()) shade.dispose()
      for (const shade of this.scannedLampShades.values()) shade.dispose()
      this.vanityShades.clear()
      this.scannedLampShades.clear()
      clearModelCache()
      unloadSceneTextures()
      this.laBackplate.clear()
      this.lib.clearExteriorMaterials()
      this.renderer.renderLists.dispose()
    }
    this.sceneTextures = null
    this.clearLightPool()
    this.home = null
    this.roomKey = null
    this.exposureRoom = undefined
    this.setRoomWindows(undefined)
  }

  private shadowFitPending = false

  /** shadow camera hugging the house + near landscape */
  private fitShadow(refresh = true): void {
    if (!this.home) return
    const b = this.home.bounds.clone().expandByScalar(this.farSun || this.nav.mode === 'walk' ? 9 : 16)
    const c = b.getCenter(new THREE.Vector3())
    const r = b.getSize(new THREE.Vector3()).length() / 2
    const dir = this.moonActive ? this.moonDirection : this.atmosphere.sunDirection
    this.sun.position.copy(c).addScaledVector(dir, r * 2.2)
    this.sun.target.position.copy(c)
    const cam = this.sun.shadow.camera
    const room = this.nav.mode === 'walk' && this.home.rooms.find((room) => RoomProbes.key(room) === this.roomKey)
    if (this.farSun) {
      this.farSun.shadow.intensity = Number(!this.moonActive && !room)
      this.farSun.position.copy(c).addScaledVector(dir, 160)
      this.farSun.target.position.copy(c)
    }
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r
    cam.near = 0.5; cam.far = r * 4.5
    // Keep the walk bias in the millimetre range so the near side of a miter
    // still shades the opposite face close to a join.
    this.sun.shadow.normalBias = room ? 0.008 : 0.025
    this.sun.shadow.bias = room ? -0.00015 : -0.0002
    // The low-tier map has larger texels, so keep its kernel narrow at wall caps and jambs.
    const laRoom = room && this.spec && hasLaInteriors(this.spec)
    const golden = lowSunWeight(this.sunElevation)
    const goldenRadius = this.quality.tier === 'high' ? 8 : this.quality.tier === 'medium' ? 6.8 : 5.8
    // The signed radius selects the denser PCF tent only for the listing sun.
    const guestSun = room && room.id === 'bedroom' && this.sunElevation > 0
    const listingRadius = golden > 0.36 ? -THREE.MathUtils.lerp(4, goldenRadius, golden) : guestSun ? -4.8 : 1.15
    const exteriorRadius = this.quality.tier === 'low' ? 1.15 : this.quality.tier === 'high' ? 3.7 : 3.15
    // A wider low-angle kernel softens the floor patch edges from tall glazing.
    const interiorRadius = THREE.MathUtils.lerp(1.8, this.quality.tier === 'low' ? 3.9 : 5.4, golden)
    this.sun.shadow.radius = room ? (laRoom ? listingRadius : interiorRadius) : exteriorRadius * (1 + 0.20 * golden)
    if (room) {
      // Crop the receiver region in light space. Preserve the depth of the roof,
      // nearby walls and landscaping that can cast shadows into that region.
      const roomBounds = new THREE.Box3()
      for (const [x, z] of room.poly) {
        roomBounds.expandByPoint(new THREE.Vector3(x, room.floorY, z))
        roomBounds.expandByPoint(new THREE.Vector3(x, Math.min(room.floorY + 5, b.max.y), z))
      }
      b.copy(roomBounds).expandByScalar(laRoom ? 1.55 : 2.5)
    }
    if (room || this.quality.tier === 'low') {
      cam.position.copy(this.sun.position)
      cam.lookAt(c)
      cam.updateMatrixWorld()
      b.applyMatrix4(cam.matrixWorldInverse)
      cam.left = b.min.x; cam.right = b.max.x; cam.bottom = b.min.y; cam.top = b.max.y
      if (room) {
        const shell = this.home.bounds.clone().applyMatrix4(cam.matrixWorldInverse)
        cam.near = Math.max(0.5, -shell.max.z - 15)
        cam.far = -b.min.z + 2
      }
    }
    cam.updateProjectionMatrix()
    this.shadowFitPending = !refresh
    if (refresh) this.shadowsDirty = true
  }

  /** Exposure for the current sky. Walk mode indoors opens up like a camera would. */
  private baseExposure = 1
  private exposureNow = 1
  private indoors = false
  setIndoors(v: boolean): void { this.indoors = v }

  private viewExposure(interior: boolean): number {
    const gain = THREE.MathUtils.lerp(this.probes?.active ? 1.23 : 1.39, 0.86, this.practicals)
    return this.baseExposure * (interior ? gain : 1)
  }

  private walkExposure(interior: boolean): number {
    const low = this.quality.tier === 'low'
    const neutral = this.spec && hasLaInteriors(this.spec)
    const gain = neutral ? (low ? 1.70 : 1.59) : (low ? 3.25 : 2.1)
    const daylightGain = interior ? THREE.MathUtils.lerp(1, gain, this.skyBrightness) : 1
    const room = interior ? this.exposureRoom : undefined
    const smallBath = neutral && room?.kind === 'bath'
    const bias = room && !smallBath ? ROOM_EXPOSURE_EV[room.kind] ?? 0 : 0
    let weight = 0
    if (room && bias !== 0) {
      const { x, z } = this.camera.position
      let edge = Infinity
      for (let i = 0; i < room.poly.length; i++) {
        edge = Math.min(edge, segmentDistance(x, z, room.poly[i], room.poly[(i + 1) % room.poly.length]))
      }
      weight = THREE.MathUtils.smoothstep(edge, 0.05, 0.8)
    }
    const bathExposure = smallBath ? -0.37 * this.skyBrightness : 0
    // Apply the same fade as the atlas, including streamed loading, an edited
    // floor plan, overcast weather and darkness.
    const bakedGain = neutral && interior ? 1 + 1.7 * (this.lightmaps?.strength ?? 0) : 1
    const nightExposure = neutral && interior ? -0.70 * this.practicals : 0
    const primaryGolden = neutral && room?.id === 'master' ? -0.24 * lowSunWeight(this.sunElevation) : 0
    return this.viewExposure(interior) * daylightGain * bakedGain * 2 ** (bias * weight + bathExposure + nightExposure + primaryGolden)
  }

  /** Snap the live exposure for stills and visual QA. */
  settleExposure(): void {
    this.invalidate()
    this.exposureNow = this.walkExposure(this.indoors && this.nav.mode === 'walk')
    this.post.exposure.exposure = this.exposureNow
    this.post.exposure.settle()
    this.post.accum?.reset()
  }

  /** Time of day in local civil hours. */
  hour = 17.5

  presetHour(t: TimeKey): number {
    return this.spec ? hourForHome(this.spec, t) : hourForSky(t, 15)
  }

  setTime(t: TimeKey, initial = false): void {
    this.time = t
    this.applyHour(this.presetHour(t))
    if (initial) {
      this.updateSkyEnvironment(false)
      this.exposureNow = this.baseExposure
    }
  }

  setHour(hour: number, committed = true): void {
    if (!Number.isFinite(hour)) return
    hour = THREE.MathUtils.clamp(hour, HOUR_MIN, HOUR_MAX)
    if (hour !== this.hour) this.applyHour(hour, true, committed)
    else if (committed) this.events.onHour?.(hour, true)
  }

  /** Consume only the newest slider input on each rendered frame. */
  queueHour(hour: number, commit: boolean): void {
    if (!Number.isFinite(hour)) return
    this.queuedHour = { hour: THREE.MathUtils.clamp(hour, HOUR_MIN, HOUR_MAX), commit }
    this.invalidate()
  }

  cancelQueuedHour(): void {
    this.queuedHour = null
    if (this.scrubbing) this.queueHour(this.hour, true)
  }

  private applyQueuedHour(): void {
    const input = this.queuedHour
    if (!input) return
    this.queuedHour = null
    if (input.commit) {
      const wasScrubbing = this.scrubbing
      this.scrubbing = false
      this.scrubSteps = 0
      if (input.hour !== this.hour) this.applyHour(input.hour)
      else {
        if (wasScrubbing && this.shadowFitPending) this.fitShadow()
        this.events.onHour?.(input.hour, true)
      }
      this.releasedHour = Boolean(this.hourChangedAt)
    } else {
      this.scrubbing = true
      this.releasedHour = false
      if (this.quality.desktop) {
        this.setStillResolution(false)
        this.stillFrames = 0
        this.stillSince = performance.now()
      }
      if (input.hour !== this.hour) {
        const refresh = !this.quality.desktop || ++this.scrubSteps % 3 === 0
        this.applyHour(input.hour, refresh, false)
      }
    }
  }

  setSkyMode(mode: SkyMode): void {
    const weather = this.post.weather
    if (!weather || weather.mode === mode) return
    weather.mode = mode
    this.applyHour(this.hour)
  }

  private sunElevation = 0

  private updateLightmaps(): void {
    const goldenHour = this.presetHour('golden')
    this.lightmaps?.update(this.hour, this.sunElevation, goldenHour, this.nav.mode !== 'plan' && !this.cutaway?.group.visible,
      this.post.weather?.uniforms.weatherMarine.value, this.lightmapBlend,
      this.spec && hasLaInteriors(this.spec) ? this.presetHour('day') : 13)
    this.updateContactShadows(goldenHour)
  }

  private applyHour(hour: number, refreshShadow = true, committed = true): void {
    this.invalidate()
    this.hour = hour
    const elevation = this.sunElevation = this.atmosphere.setHour(hour)
    const look = lookFor(elevation)
    const qp = new URLSearchParams(location.search)
    const num = (k: string, d: number) => (qp.has(k) ? Number(qp.get(k)) : d)
    const irradiance = this.atmosphere.sunIrradiance
    const peak = Math.max(irradiance.r, irradiance.g, irradiance.b)
    const wasMoon = this.moonActive
    this.moonActive = elevation < -0.5
    this.lib.setRoofMoonlight(this.moonActive)
    if (this.moonActive) {
      this.sun.color.set('#8fa6d6')
      this.sun.intensity = num('sun', 0.12 * (1 - THREE.MathUtils.smoothstep(elevation, -10, -1)))
    } else {
      this.sun.color.copy(irradiance).multiplyScalar(peak > 0 ? 1 / peak : 0)
      this.sun.intensity = num('sun', peak)
    }
    this.terrain?.ocean?.setAtmosphere(this.atmosphere.sunDirection, irradiance, !!this.distanceFog)
    if (this.distanceFog) {
      const daylight = THREE.MathUtils.smoothstep(elevation, -10, 18)
      this.distanceFog.color.setRGB(0.005 + 0.26 * daylight, 0.008 + 0.34 * daylight, 0.016 + 0.45 * daylight)
    }
    this.baseExposure = Math.max(0.001, num('exp', look.exposure) || look.exposure)
    this.daylight = THREE.MathUtils.smoothstep(elevation, -4, 10)
    this.laBackplate.setLight(this.daylight, lowSunWeight(elevation))
    if (this.terrain) this.terrain.daylight.value = this.daylight
    this.scene.environmentIntensity = num('env', 2.1) * THREE.MathUtils.lerp(0.075, 1, this.daylight)
    // The fair-weather reflection cube contains bright cloud highlights. Limit the
    // diffuse ground contribution at low sun angles to retain the lawn's shadow shape.
    const clouds = this.post.weather?.uniforms.weatherFair.value ?? 0
    const lowSun = 1 - THREE.MathUtils.smoothstep(elevation, 24, 48)
    groundValleyHaze.value = lowSun * this.daylight
    const cloudFill = clouds * lowSun * this.daylight
    groundSkyDiffuse.value = qp.has('env') ? 1 : THREE.MathUtils.lerp(1, 0.23, cloudFill)
    // The lower hemisphere returns a little moonlit ground bounce to vertical surfaces.
    const nightBounce = 1 - THREE.MathUtils.smoothstep(elevation, -10, -3)
    this.exteriorBounce.color.set(this.moonActive ? '#213044' : '#e8effa')
    this.exteriorBounce.groundColor.set(this.moonActive ? '#b0bed1' : '#a58362')
    this.bounceAtHour = this.moonActive
      ? 0.20 * nightBounce
      : THREE.MathUtils.lerp(0.34, 0.07, cloudFill) * peak * Math.max(0, this.atmosphere.sunDirection.y)
    this.exteriorBounce.intensity = this.indoors && this.nav.mode === 'walk' ? 0 : this.bounceAtHour
    this.skyBrightness = THREE.MathUtils.smoothstep(elevation, -3, 34)
    this.windowEnvironment.setLight(this.daylight, this.scene.environmentIntensity)
    this.updateLightmaps()
    // Cool sky bounce keeps unlit siding and planting legible once the sun is below the horizon.
    this.nightFill.intensity = 0.045 * (1 - THREE.MathUtils.smoothstep(elevation, -8, -3))
    this.probes?.setDaylight(THREE.MathUtils.smoothstep(elevation, -4, 18))
    this.post.setLight(elevation, look.lights)
    this.setNightLights(look.lights)
    if (!this.moonActive || !wasMoon) this.fitShadow(refreshShadow || wasMoon !== this.moonActive)
    this.hourChangedAt = performance.now()
    this.events.onHour?.(hour, committed)
  }

  private updateSkyEnvironment(refreshProbes = true, fade = false): void {
    this.performanceReport.time('Sky capture', () => this.atmosphere.captureEnvironment(this.scene.environmentIntensity, fade))
    this.applySkyEnvironment(refreshProbes, fade)
  }

  private applySkyEnvironment(refreshProbes: boolean, fade = false): void {
    this.hourChangedAt = 0
    this.releasedHour = false
    this.syncSkyReflection()
    if (refreshProbes && this.home) this.probes?.invalidate(this.home.rooms, fade)
  }

  private syncSkyReflection(): void {
    const ocean = this.terrain?.ocean
    const fair = this.post.weather?.uniforms.weatherFair.value
    ocean?.setReflection(this.atmosphere.reflection, fair ? this.atmosphere.filteredReflection : null)
    // three uses the scene's intensity for an inherited environment. The panes have their own coating.
    this.windowEnvironment.setSky(this.scene.environment)
  }

  private clearLightPool(keepLandscape = false): void {
    if (!keepLandscape) {
      this.landscapeLights?.dispose()
      this.landscapeLights = null
    }
    this.interiorLights.clear()
    this.firelight.setHearths([], [])
    this.roomLights = []
    this.sconceLights = []
    this.spotFixtures = []
    this.pointFixtures = []
    this.practicalEye.setScalar(Infinity)
    for (const light of [...this.spotSlots, ...this.pointSlots]) light.intensity = 0
    this.spaWater = null
  }

  /** Gather authored fixture parameters for the permanent render slots. */
  private buildLightPool(keepLandscape = false): void {
    this.clearLightPool(keepLandscape)
    const { home, spec } = this
    if (!home || !spec) return
    const hero = spec.views[0]
    const towardHero = new THREE.Vector3(hero.pos[0] - hero.target[0], 0, hero.pos[2] - hero.target[2]).normalize()
    const moonAzimuth = THREE.MathUtils.degToRad(towardHero.x < 0 ? 100 : -100)
    const moonElevation = THREE.MathUtils.degToRad(35)
    this.moonDirection.copy(towardHero).applyAxisAngle(THREE.Object3D.DEFAULT_UP, moonAzimuth)
      .multiplyScalar(Math.cos(moonElevation)).setY(Math.sin(moonElevation))
    const tier = this.quality.tier
    if (!this.landscapeLights) {
      const paths = this.parcel?.site(spec.site, false).paths
      const lightingSpec = paths ? { ...spec, site: { ...spec.site, paths } } : spec
      this.landscapeLights = new LandscapeLights(lightingSpec, this.ground, tier)
    }
    this.interiorLights.add(this.landscapeLights)
    const hearths = this.furnitureRoot?.userData.hearths as Hearth[] | undefined
    if (hearths?.length) {
      const occluders: THREE.Mesh[] = []
      home.root.traverse((object) => {
        if (object instanceof THREE.Mesh && !Array.isArray(object.material) && !object.material.transparent) occluders.push(object)
      })
      this.firelight.setHearths(hearths, occluders)
    }
    if (spec.furniture?.some((item) => item.type === 'hotTub')) {
      this.spaWater = hotTubWater(this.lib.m.porcelain)
      this.spaWater.emissive.set('#56d9cd')
      this.spaWater.emissiveIntensity = 0
    }
    const lamps = (this.furnitureRoot?.userData.fixtureLights ?? []) as
      { type: string; level: string; position: THREE.Vector3; temperature?: number }[]
    const laRebuild = hasLaInteriors(spec)
    const rooms = home.rooms.filter((r) => laRebuild || (r.area >= 3 && !['garage', 'closet'].includes(r.kind)))
      .sort((a, b) => b.area - a.area).slice(0, tier === 'high' || laRebuild ? 8 : 5)
    for (const r of rooms) {
      const fixtures = lamps.filter(({ level, position }) => level === r.level && pointInPoly(position.x, position.z, r.poly))
        .sort((a, b) => Number(b.type === 'floorLamp') - Number(a.type === 'floorLamp'))
      const positions = fixtures.map(({ position }) => position)
      if (!positions.length) continue
      const bedsidePair = laRebuild && fixtures.filter(({ type }) => type === 'tableLamp').length >= 2
      const limit = bedsidePair ? 2 : r.kind === 'living' && r.area > 38 ? (tier === 'high' ? 3 : 2) : 1
      const sources: THREE.Vector3[] = []
      for (const position of positions) {
        if (sources.length === limit) break
        if (sources.every((source) => source.distanceToSquared(position) > 1.6 ** 2)) sources.push(position)
      }
      const principalColor = r.kind === 'bed' ? '#ffc48a' : '#ffdbb4'
      // Limit spill from unshadowed fixtures by sharing the room's light budget among the active sources.
      const intensity = THREE.MathUtils.clamp(r.area * 0.4 / sources.length, 3, 11)
      const reach = THREE.MathUtils.clamp(Math.sqrt(r.area) * 1.1, 2.5, 8)
      for (const [index, position] of sources.entries()) {
        const fixture = fixtures.find((item) => item.position === position)
        const color = new THREE.Color(index === 0 ? principalColor : '#ffd09f')
        if (fixture?.temperature) color.lerp(new THREE.Color('#ffeed3'), THREE.MathUtils.clamp((fixture.temperature - 2550) / 900, 0, 0.65))
        const pendant = fixture && fixture.type === 'pendant'
        const tableLamp = laRebuild && fixture?.type === 'tableLamp'
        const floorLamp = laRebuild && fixture?.type === 'floorLamp'
        const light = pendant || tableLamp || floorLamp
          ? new THREE.SpotLight(color, 0, reach, THREE.MathUtils.degToRad(50), 0.6, tableLamp ? -0.16 : floorLamp ? -0.36 : 2)
          : new THREE.PointLight(color, 0, reach, 2)
        light.position.copy(position)
        if (light instanceof THREE.SpotLight) {
          // Shade openings face vertically. The horizontal axis favors the
          // seating side and softens the spill toward the wall behind the lamp.
          const sofa = floorLamp && spec.furniture?.find(({ id }) => id === 'sofa')
          if (tableLamp || floorLamp) {
            light.target.position.set(sofa ? sofa.x : r.center[0], light.position.y, sofa ? sofa.z - 0.55 : r.center[1])
          } else {
            light.target.position.copy(position).y -= 1
          }
        }
        const power = tableLamp ? Math.min(10.0, intensity * 2.45) : floorLamp ? intensity * 1.72 : intensity
        const source = { intensity: power, room: r }
        this.roomLights.push({ ...source, light })
        if (light instanceof THREE.SpotLight) this.spotFixtures.push({ ...source, light })
        else this.pointFixtures.push({ ...source, light })
      }
    }
    for (const sc of home.sconces.slice(0, tier === 'high' ? 6 : 3)) {
      const l = new THREE.SpotLight('#ffc894', 0, 5.5, Math.PI / 3.6, 0.92, 2)
      l.position.copy(sc.pos).addScaledVector(sc.dir, 0.05)
      l.target.position.copy(sc.pos).add(new THREE.Vector3(0, -2, 0)).addScaledVector(sc.dir, 0.4)
      this.sconceLights.push(l)
      this.spotFixtures.push({ light: l, intensity: 7.5 })
    }
    const openings = home.glazedOpenings.filter(({ width }) => width >= 2)
      .map((opening) => ({ ...opening, score: opening.width + 2 * opening.dir.dot(towardHero) }))
      .sort((a, b) => b.score - a.score).slice(0, tier === 'high' ? 4 : tier === 'medium' ? 2 : 1)
    for (const { pos, dir, width } of openings) {
      const spill = new THREE.SpotLight('#ffcc9e', 0, 5, 0.93, 1, 2)
      spill.position.copy(pos)
      spill.target.position.copy(pos).addScaledVector(dir, 1.8)
      spill.target.position.y -= 1.65
      this.spotFixtures.push({ light: spill, intensity: THREE.MathUtils.clamp(width * 4, 9, 19) })
    }
  }

  /** warm interior + sconce lighting for dusk/night (k 0..1) */
  private nightMix = 0

  private setNightLights(k: number): void {
    this.nightMix = k
    const m = this.lib.m
    const level = THREE.MathUtils.smoothstep(k, 0.06, 1)
    this.practicals = level
    m.glow.emissiveIntensity = 0.08 + level * 0.90
    const listing = this.spec !== null && hasLaInteriors(this.spec)
    m.lampShade.emissiveIntensity = level * (listing ? 0.88 : 0.32)
    if (listing) for (const shade of this.scannedLampShades.values()) shade.emissiveIntensity = 0.53 * level
    this.lib.setPaperLight(level, listing)
    this.prepareVanityLighting(listing)
    if (this.spaWater) this.spaWater.emissiveIntensity = level * 0.43
    // Exterior guidance lights become visible before the room fixtures reach full brightness.
    const landscapeLevel = THREE.MathUtils.smoothstep(k, 0.035, 0.82)
    this.landscapeLights?.setLevel(landscapeLevel, landscapeLevel > 0.02)
    this.updatePracticalSlots(this.indoors && this.nav.mode === 'walk' ? this.exposureRoom : undefined)
  }

  private updatePracticalSlots(room: RoomInfo | undefined): void {
    const eye = this.camera.position
    const moved = room !== this.practicalRoom || !eye.equals(this.practicalEye)
    const level = this.practicals > 0.02 ? this.practicals : 0
    if (level > 0 && moved) {
      this.practicalEye.copy(eye)
      this.practicalRoom = room
      const compare = (a: { light: THREE.Light; room?: RoomInfo }, b: { light: THREE.Light; room?: RoomInfo }) =>
        (room ? Number(b.room === room) - Number(a.room === room) : 0)
        || a.light.position.distanceToSquared(eye) - b.light.position.distanceToSquared(eye)
      this.spotFixtures.sort(compare)
      this.pointFixtures.sort(compare)
    }
    for (const [i, slot] of this.spotSlots.entries()) {
      const fixture = this.spotFixtures[i]
      slot.intensity = fixture ? fixture.intensity * level : 0
      if (!fixture || level === 0 || !moved) continue
      const { light } = fixture
      slot.position.copy(light.position)
      slot.target.position.copy(light.target.position)
      slot.color.copy(light.color)
      slot.distance = light.distance
      slot.decay = light.decay
      slot.angle = light.angle
      slot.penumbra = light.penumbra
    }
    for (const [i, slot] of this.pointSlots.entries()) {
      const fixture = this.pointFixtures[i]
      slot.intensity = fixture ? fixture.intensity * level : 0
      if (!fixture || level === 0 || !moved) continue
      const { light } = fixture
      slot.position.copy(light.position)
      slot.color.copy(light.color)
      slot.distance = light.distance
      slot.decay = light.decay
    }
  }

  /** Captures can omit light contributions while retaining the live shader layout. */
  private withMutedLights<T>(roots: readonly THREE.Object3D[], capture: () => T): T {
    const muted: { light: THREE.Light; intensity: number }[] = []
    for (const root of roots) root.traverse((light) => {
      if (light instanceof THREE.Light && light.intensity !== 0) {
        muted.push({ light, intensity: light.intensity })
        light.intensity = 0
      }
    })
    try { return capture() }
    finally {
      for (const { light, intensity } of muted) light.intensity = intensity
    }
  }

  setLook(look: Look): void { this.post.setLook(look); this.invalidate() }

  setExterior(design: ExteriorDesign): void {
    this.exteriorDesign = design
    void this.applyExterior(design, !this.reducedMotion.matches)
  }

  private configuredExterior(design: ExteriorDesign) {
    return this.spec && this.options.siding ? optionsExterior(this.spec, this.options, design) : design
  }

  async setOptions(options: HomeOptions): Promise<void> {
    const base = this.baseSpec
    if (!base) return
    const previous = this.options
    this.options = options
    if (previous.roof !== options.roof || previous.kitchen !== options.kitchen || previous.furniture !== options.furniture)
      await this.rebuild(base)
    if (this.baseSpec?.id === base.id && this.options === options) await this.applyExterior(this.exteriorDesign)
  }

  private async applyExterior(design: ExteriorDesign, animate = false): Promise<void> {
    design = this.configuredExterior(design)
    const walls = this.exteriorWalls
    const revision = ++this.exteriorRevision
    if (!walls) return
    const materials = walls.prepare(design)
    const prepared = this.sceneTextures?.prepareMaterials(materials)
    if (materials.some((material) => material.map && !material.map.image)) await prepared
    if (walls !== this.exteriorWalls || revision !== this.exteriorRevision) return
    walls.apply(design, animate)
    this.applySurfaceColors()
    this.cutaway?.invalidate()
    if (this.nav.mode === 'plan') this.applyModeVisibility(this.nav.mode)
    this.invalidate()
  }

  pickExteriorWall(x: number, y: number) {
    return this.nav.mode !== 'plan' && !this.capturing && !this.photo
      ? this.exteriorWalls?.pick(this.nav.pick(x, y), this.configuredExterior(this.exteriorDesign)) ?? null
      : null
  }

  highlightExteriorWall(key: string | null): void {
    if (this.exteriorWalls?.highlight(key)) this.invalidate()
  }

  async prepareMaterialBalls(values: string[]): Promise<void> {
    await this.sceneTextures?.prepareMaterials(values.map((value) => this.lib.exterior(value)))
  }

  materialBall(value: string): string | undefined {
    if (this.disposed || this.contextLost || this.capturing || this.photo) return undefined
    const ball = this.materialBalls ??= new MaterialBalls(this.renderer)
    return ball.get(value) ?? ball.render(value, this.lib.exterior(value))
  }

  pickSurface(x: number, y: number): SurfaceTarget | undefined {
    if (!this.home || !this.spec || this.capturing || this.photo) return
    const hit = this.pickScene(x, y)
    if (!hit) return
    const face = pickedWall(this.home, hit)
    if (face) return { category: 'wall', label: 'Interior wall', face }
    const cladding = this.exteriorWalls?.pick(hit, this.configuredExterior(this.exteriorDesign))
    if (cladding) return { category: 'cladding', label: 'Exterior cladding', ...cladding }
    const item = cabinetAt(hit)
    if (item) return { category: 'cabinet', label: 'Cabinet finish', item }
    if (!this.home.walkables.includes(hit.object as THREE.Mesh) ||
        !Object.values(FLOOR_KEY).some((key) => key === hit.object.userData.matKey) || (hit.face?.normal.y ?? 0) < 0.8) return
    const { x: px, y: py, z: pz } = hit.point
    const room = this.home.rooms.find((r) => r.level === hit.object.userData.planLevel &&
      Math.abs(r.floorY - py) < 0.02 && pointInPoly(px, pz, r.poly))
    if (room) return { category: 'floor', label: room.name + ' floor', level: room.level, room: room.id }
  }

  private surfaceMaterial(category: SurfaceCategory, id: string): THREE.MeshStandardMaterial {
    switch (category) {
      case 'wall': return this.wallFinishes.preview(Number(id))
      case 'floor': return this.lib.m[FLOOR_KEY[id as FloorZone]]
      case 'cabinet': return itemMaterial(this.lib.m.cabinet, 'wood', id) as THREE.MeshStandardMaterial
      case 'cladding': return this.lib.exterior(id)
    }
  }

  async prepareSurfaceBalls(category: SurfaceCategory, ids: string[]): Promise<void> {
    if (category === 'wall') await this.wallFinishes.preload()
    await this.sceneTextures?.prepareMaterials(ids.map((id) => this.surfaceMaterial(category, id)))
  }

  surfaceBall(category: SurfaceCategory, id: string): string | undefined {
    if (this.disposed || this.contextLost || this.capturing || this.photo) return
    if (category === 'cladding') return this.materialBall(id)
    const ball = this.materialBalls ??= new MaterialBalls(this.renderer)
    const key = `${category}:${id}:${this.lib.finishes?.interior ?? ''}:${this.upgrades.flooring ?? ''}`
    return ball.get(key) ?? ball.render(key, this.surfaceMaterial(category, id))
  }

  private canonicalFinishes(spec: HomeSpec, finishes: Finishes): Finishes {
    const manualPalette = !hasLaInteriors(spec) && Object.hasOwn(INTERIOR_PALETTES, finishes.interior)
    return hasInteriorPackages(spec) && !manualPalette ? { ...finishes, interior: canonicalInterior(spec, finishes.interior) } : finishes
  }

  setFinishes(finishes: Finishes, upgrades = this.upgrades, animate = true, target?: HomeSpec): Promise<void> {
    const spec = this.spec
    if (!spec || !hasInteriorPackages(spec)) {
      this.upgrades = upgrades
      const prepared = this.applyConfiguration(finishes, upgrades)
      if (this.home) this.probes?.invalidate(this.home.rooms)
      return prepared ?? Promise.resolve()
    }
    const token = this.loadToken
    const revision = ++this.interiorRevision
    const pending = Promise.all([this.furnishing, this.interiorChange]).then(async () => {
      if (token !== this.loadToken || revision !== this.interiorRevision) return
      await this.configureInterior(this.canonicalFinishes(spec, finishes), upgrades, revision, animate, target)
    })
    this.interiorChange = pending.catch(() => {})
    return pending
  }

  private async configureInterior(finishes: Finishes, upgrades: Upgrades, revision: number, animate: boolean, target?: HomeSpec): Promise<void> {
    const { spec, home, sceneTextures } = this
    if (!spec || !home) return
    const currentBase = this.baseSpec ?? spec
    const base = target ?? withInteriorPackage(currentBase, finishes.interior)
    const next = base === currentBase && !target ? spec : withOptions(base, this.options, spec)
    if (next === spec) {
      if (!this.comparing) this.upgrades = upgrades
      await this.applyConfiguration(finishes, upgrades)
      this.probes?.invalidate(home.rooms)
      return
    }
    const active = () => spec === this.spec && home === this.home && revision === this.interiorRevision &&
      !this.disposed && !this.contextLost
    const signal = this.lightmapLoad?.signal
    const manifest = await this.requestLightmapManifest(next, signal)
    if (!active()) return
    const contacts: FurniturePlacement = { mesh: null, tourObstacles: [] }
    let bake: LightmapData | null = null
    let root: THREE.Group | undefined
    let installed = false
    let fade: Animation | undefined
    try {
      const stream = this.quality.tier === 'high' ? undefined : {
        active, pause: () => this.idle(active), focus: [this.camera.position.x, this.camera.position.z] as [number, number],
      }
      ;({ root, bake } = await this.buildFurnishing(next, home, this.ground, contacts, manifest, signal, stream))
      if (!active()) return
      await sceneTextures?.prepare(root)
      if (!active()) return
      if (animate && !this.reducedMotion.matches && !this.tour) {
        this.interiorFade?.cancel()
        fade = this.canvas.animate([{ opacity: 1 }, { opacity: 0.22 }], { duration: 140, fill: 'forwards' })
        this.interiorFade = fade
        await fade.finished.catch(() => {})
        if (!active()) return
      }
      if (!this.comparing) this.upgrades = upgrades
      const old = this.furnitureRoot
      this.clearLightmaps(false)
      this.spec = next
      this.baseSpec = base
      this.furnitureRoot = root
      this.furniturePoses = contacts.poses
      this.world.add(root)
      installed = true
      const materials = this.applyConfiguration(finishes, upgrades)
      const wallTextures = bake ? this.bindLightmaps(bake, next, home, root, contacts) : this.applyWallPaint()
      this.updateLightmaps()
      if (old) {
        old.removeFromParent()
        this.disposeBatches(old)
      }
      this.replaceContacts(contacts.mesh)
      this.tourObstacles = contacts.tourObstacles
      this.nav.setSpawnFurniture(contacts.tourObstacles, animate && !this.capturing)
      this.applyModeVisibility(this.nav.mode)
      this.buildLightPool(true)
      this.setNightLights(this.nightMix)
      this.refreshRoomLight()
      this.shadowsDirty = true
      this.probes?.invalidate(home.rooms)
      await Promise.all([materials, wallTextures])
      if (this.interiorFade === fade && fade) {
        fade.cancel()
        const reveal = this.canvas.animate([{ opacity: 0.22 }, { opacity: 1 }], { duration: 250 })
        this.interiorFade = reveal
        await reveal.finished.catch(() => {})
        if (this.interiorFade === reveal) this.interiorFade = null
      }
    } finally {
      if (this.interiorFade === fade && fade) {
        fade.cancel()
        this.interiorFade = null
      }
      if (!installed) {
        bake?.dispose()
        this.disposeContacts(contacts.mesh)
        if (root) this.disposeBatches(root)
      }
    }
  }

  private paintMaterials(target: keyof SurfaceColors): THREE.MeshStandardMaterial[] {
    const m = this.lib.m
    switch (target) {
      case 'siding': return [...(this.exteriorWalls?.paintMaterials(target) ?? []), m.siding, m.board, m.batten, m.metal, m.panel].filter(Boolean)
      case 'stucco': return [m.stucco, ...(this.exteriorWalls?.paintMaterials(target) ?? [])]
      case 'trim': return [m.trim, m.post, m.railing]
      case 'fascia': return [m.fascia, m.gutter]
      case 'doors': return [m.door, m.garage]
      case 'roof': return [m.roof, m.roofCorrugated, m.roofMembrane, m.roofGravel]
      case 'walls': return [m.wallInt]
      case 'ceiling': return [m.ceiling]
      case 'baseboard': return [m.baseboard]
      case 'cabinetry': return this.lib.paintCabinets
      default: return this.wallFinishes.features.get(target) ?? []
    }
  }

  surfaceColorDefault(target: ColorTarget | `face:${string}`): string {
    const material = this.paintMaterials(target)[0]
    return material ? '#' + this.surfaceCoatings.originalColor(material) : '#' + this.lib.m.wallInt.color.getHexString()
  }

  featureWall() {
    if (!this.home) return undefined
    if (this.nav.mode === 'walk') {
      const { left, top, width, height } = this.canvas.getBoundingClientRect()
      const center = this.getWallAt(left + width / 2, top + height / 2)
      if (center) return center
    }
    const faces = [...this.home.wallFaces.values()]
    return faces.find(({ room }) => room && /great|living/i.test(room)) ?? faces.find(({ room }) => room)
  }

  setSurfaceColors(colors: SurfaceColors, preview = false): void {
    if (preview) this.previewColors = colors
    else {
      this.surfaceColors = colors
      this.previewColors = undefined
    }
    const faceKeys = new Set(Object.keys(colors).filter((key) => key.startsWith('face:')))
    if (faceKeys.size !== this.faceColorKeys.size || [...faceKeys].some((key) => !this.faceColorKeys.has(key))) {
      this.faceColorKeys = faceKeys
      this.surfaceCoatings.clear()
      this.applyWallPaint()
      this.applyModeVisibility(this.nav.mode)
    }
    this.applySurfaceColors()
    this.invalidate()
  }

  private applySurfaceColors(colors = this.previewColors ?? this.surfaceColors): void {
    if (!this.home) return
    const active = new Map<THREE.MeshStandardMaterial, SurfaceColor>()
    for (const [target, paint] of Object.entries(colors)) {
      if (!paint) continue
      const materials = this.paintMaterials(target as keyof SurfaceColors)
      for (const material of [...materials, ...(this.lightmaps?.variantsOf(materials) ?? [])]) active.set(material, paint)
    }
    this.surfaceCoatings.sync(active)
  }

  preloadWallFinishes(): void { void this.wallFinishes.preload() }

  getWallAt(x: number, y: number) {
    if (!this.home || this.capturing || this.nav.mode === 'plan') return
    const hit = this.nav.pick(x, y, this.furnitureRoot)
    return hit ? pickedWall(this.home, hit) : undefined
  }

  setWallPaint(paint: WallPaint): void {
    this.wallPaint = paint
    this.displayWallPaint(paint)
  }

  private displayWallPaint(paint: WallPaint): void {
    this.surfaceCoatings.clear()
    const ready = this.applyWallPaint(paint)
    this.applySurfaceColors()
    this.applyModeVisibility(this.nav.mode)
    this.refreshRoomLight()
    this.invalidate()
    if (ready) {
      const token = this.loadToken
      void ready.then(() => {
        if (token !== this.loadToken) return
        if (this.home) this.probes?.invalidate(this.home.rooms)
        this.invalidate()
      })
    }
  }

  private applyWallPaint(paint = this.wallPaint): Promise<void> | undefined {
    if (!this.home || !this.spec) return
    const elevations = new Map(this.spec.levels.map(({ id, elevation }) => [id, elevation]))
    const styled = hasLaInteriors(this.spec)
    const appearance = styled ? laStyleWallPaint(this.spec, this.lib.finishes?.interior ?? this.spec.finishes.interior,
      this.home.wallFaces.values(), paint) : paint
    this.wallFinishes.apply(this.home, appearance, this.lightmaps, elevations, styled && this.quality.tier === 'low', styled, this.faceColorKeys)
    this.cutaway?.invalidate()
    if (this.wallFinishes.activeMaterials().length) return this.wallFinishes.preload()
  }

  private finishListingTrim(): void {
    const { baseboard, wallInt } = this.lib.m
    const listing = this.spec !== null && hasLaInteriors(this.spec)
    baseboard.roughness = listing ? 0.88 : 0.60
    if (listing) baseboard.color.copy(wallInt.color).multiplyScalar(0.92)
  }

  private applyConfiguration(finishes: Finishes, upgrades: Upgrades): Promise<void> | undefined {
    this.surfaceCoatings.clear()
    this.lib.applyFinishes(finishes, upgrades, this.spec?.finishes.roof)
    this.finishListingTrim()
    this.lightmaps?.syncFinishes()
    this.applySurfaceColors()
    this.cutaway?.invalidate()
    const textures = this.sceneTextures?.prepare(this.world)
    if (this.solarUpgrade) this.solarUpgrade.visible = !!upgrades.solar
    if (this.gardenUpgrade && this.gardenUpgrade.visible !== !!upgrades.landscaping) {
      this.gardenUpgrade.visible = !!upgrades.landscaping
      this.windowProbePending = true
      this.shadowsDirty = true
    }
    this.invalidate()
    void textures?.then(this.invalidate, this.invalidate)
    return textures
  }

  private navigationSpec(spec: HomeSpec): HomeSpec {
    return this.siteViews ? { ...spec, views: [...spec.views, ...this.siteViews] } : spec
  }

  flyTo(view: ViewSpec, immediate = false): void {
    if (this.nav.mode !== view.mode) this.rememberNavigation()
    if (immediate) this.nav.jumpTo(view, { immediate })
    else this.nav.flyTo(view)
  }

  flyToRoom(room: RoomInfo, immediate = false): void {
    const views = this.spec?.views.filter(({ mode }) => mode === 'walk') ?? []
    const preferred = views.find(({ id }) => id === room.id) ?? views.find(({ pos, eyeHeight }) =>
      Math.abs(pos[1] - (eyeHeight ?? 1.62) - room.floorY) < 0.6 && pointInPoly(pos[0], pos[2], room.poly))
    if (preferred) { this.flyTo(preferred, immediate); return }
    let [x, z] = room.center
    if (!pointInPoly(x, z, room.poly)) {
      const shape = room.poly.map(([x, z]) => new THREE.Vector2(x, z))
      const triangle = THREE.ShapeUtils.triangulateShape(shape, [])[0]
      if (!triangle) return
      const [a, b, c] = triangle.map((i) => room.poly[i])
      x = (a[0] + b[0] + c[0]) / 3
      z = (a[1] + b[1] + c[1]) / 3
    }
    const eye = room.floorY + 1.62
    this.flyTo({ id: room.id, name: room.name, mode: 'walk', pos: [x, eye, z], target: [x, eye - 0.08, z - 3], fov: 58 }, immediate)
  }

  setMode(m: NavMode, immediate = false): void {
    if (m === this.nav.mode) { this.nav.setMode(m, immediate); return }
    this.rememberNavigation()
    const saved = this.navigationPoses.get(m)
    if (saved) {
      this.nav.restore(saved.pose)
      this.currentViewId = saved.viewId
      this.events.onViewChange?.(saved.viewId)
    } else this.nav.setMode(m, immediate)
  }

  private rememberNavigation(): void {
    if (this.nav.editingPlan) return
    this.navigationPoses.set(this.nav.mode, { pose: this.nav.snapshot(), viewId: this.currentViewId })
  }

  startTour(interior = false): boolean {
    if (!this.spec || !this.home || this.capturing || this.contextLost || this.tour) return false
    const title = interiorPalette(this.spec.finishes.interior).label
    const views = this.spec.views
    const tour = [
      { ids: ['great', 'living'], title: 'Living Room' },
      { ids: ['kitchen'], title: 'Kitchen' },
      { ids: ['master', 'primary', 'suite', 'bedroom'], title: 'Primary Suite' },
    ].flatMap(({ ids, title: room }) => {
      const view = views.find((view) => ids.includes(view.id))
      return view ? [{ view: view.id, title: room, caption: title }] : []
    })
    const spec = interior ? { ...this.spec, tour } : this.spec
    const plan = buildTour(spec, this.home, (view) => this.nav.fitView(view), this.ground, this.tourObstacles)
    if (!plan) return false
    this.stopPhoto()
    this.tourOrigin = { camera: this.nav.snapshot(), hour: this.hour }
    this.nav.startTour()
    const golden = this.presetHour('golden')
    const startHour = golden - 0.8
    const playback = this.reducedMotion.matches ? { ...plan,
      shots: plan.shots.map((shot) => ({ ...shot, duration: 0, cut: false, hold: Math.max(3, shot.hold) })) } : plan
    this.tour = new TourPlayer(playback, {
      pose: (pose, fade) => {
        this.nav.setTourPose(pose)
        const opacity = fade === 1 ? '' : String(fade)
        if (this.canvas.style.opacity !== opacity) this.canvas.style.opacity = opacity
      },
      status: (status) => this.events.onTourChange?.(status),
      hourProgress: (progress) => {
        // Throttle shadow updates while the sun settles toward the site's authored golden hour.
        if (!interior) this.setHour(THREE.MathUtils.lerp(startHour, golden, Math.round(progress * 12) / 12), false)
      },
      finish: () => this.stopTour(interior ? undefined : plan.hero),
    })
    this.applyModeVisibility(this.nav.mode)
    this.tour.update(0)
    return true
  }

  toggleTourPause(): void { this.tour?.togglePause(); this.invalidate() }
  skipTour(): void { this.tour?.skip(); this.invalidate() }

  stopTour(finalView?: ViewSpec): void {
    if (!this.tour || !this.tourOrigin) return
    const origin = this.tourOrigin
    this.tour = this.tourOrigin = null
    this.canvas.style.opacity = ''
    this.nav.endTour()
    if (finalView) {
      this.setHour(this.presetHour('golden'))
      this.nav.jumpTo(finalView, { immediate: true })
    } else {
      this.nav.restore(origin.camera)
      this.setHour(origin.hour)
    }
    this.applyModeVisibility(this.nav.mode)
    this.events.onTourChange?.(null, finalView)
  }

  get activePlanLevel(): string | null { return this.planLevelId }

  setEditingPlan(active: boolean): void {
    this.invalidate()
    this.nav.editingPlan = active
    this.floorBounce.color.set(active ? '#d9e6f2' : (this.spec?.interiorLighting?.daylightTint ?? '#ada8a1'))
    this.floorBounce.groundColor.set(active ? '#e6d6c5' : '#fff1e2')
  }

  setPlanLevel(levelId: string): void {
    const levels = this.spec?.levels
    if (!levels?.some((level) => level.id === levelId) || levelId === this.planLevelId) return
    this.planLevelId = levelId
    if (this.nav.mode === 'plan' || this.cutaway?.group.visible) {
      this.shadowsDirty = true
      this.applyModeVisibility(this.nav.mode)
    }
    this.events.onPlanChange?.(levels, levelId)
  }

  private syncPlanLevels(): void {
    if (!this.spec) return
    const { levels } = this.spec
    const level = levels.find(({ id }) => id === this.planLevelId) ?? levels[0]
    this.planLevelId = level.id
    this.events.onPlanChange?.(levels, level.id)
  }

  private levelObjects(): THREE.Object3D[] {
    return [...(this.home?.walls.children ?? []), ...(this.home?.base.children ?? []), ...(this.furnitureRoot?.children ?? [])]
  }

  private setCutaway(home: BuiltHome): void {
    this.cutaway?.dispose()
    this.cutaway = new Cutaway(home, this.lib)
    this.world.add(this.cutaway.group)
  }

  setWallView(view: WallView): void {
    if (this.wallView === view) return
    this.wallView = view
    this.applyModeVisibility(this.nav.mode)
  }

  focusFurnitureLevel(buying: boolean): void {
    const level = this.spec?.levels.find(({ id }) => id === this.planLevelId)
    if (!level || !this.home) return
    const floor = this.home.rooms.filter((room) => room.level === level.id)
    const points = floor.flatMap(({ poly }) => poly)
    if (!points.length) return
    const box = new THREE.Box2().setFromPoints(points.map(([x, z]) => new THREE.Vector2(x, z)))
    const center = box.getCenter(new THREE.Vector2())
    const angle = Math.atan2(this.camera.position.x - center.x, this.camera.position.z - center.y)
    const bearing = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle))
    const right = new THREE.Vector3(bearing.z, 0, -bearing.x)
    const across = points.map(([x, z]) => right.x * (x - center.x) + right.z * (z - center.y))
    const along = points.map(([x, z]) => bearing.x * (x - center.x) + bearing.z * (z - center.y))
    const portrait = this.camera.aspect < 1
    const fov = 40
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    const distance = Math.max(
      (Math.max(...across) - Math.min(...across)) / (2 * tan * this.camera.aspect * 0.82),
      (Math.max(...along) - Math.min(...along)) / (2 * tan * (buying ? 0.50 : 0.66)),
      9,
    )
    const elevation = THREE.MathUtils.degToRad(62)
    const target = new THREE.Vector3(center.x, level.elevation + 0.25, center.y)
    if (buying) target.addScaledVector(bearing, distance * (portrait ? 0.105 : 0.038))
    const camera = target.clone().addScaledVector(bearing, distance * Math.cos(elevation))
    camera.y += distance * Math.sin(elevation)
    this.nav.jumpTo({ id: 'aerial', name: 'Aerial', mode: 'orbit', pos: camera.toArray(), target: target.toArray(), fov }, { fit: false })
  }

  /** Show one level in Plan and cut its walls above the floor. */
  private applyModeVisibility(m: NavMode): void {
    if (!this.home) return
    this.invalidate()
    if (this.contacts) this.contacts.visible = m !== 'plan' && (m === 'walk' || this.wallView === 'up')
    const plan = m === 'plan'
    const orbitCut = m === 'orbit' && this.wallView !== 'up' && !this.tour && !this.capturing && !this.photo
    const cut = plan || orbitCut
    if (this.home.roofs.visible === cut) this.shadowsDirty = true
    this.home.roofs.visible = !cut
    this.home.ceilings.visible = !cut
    const levels = this.spec?.levels
    const level = cut ? levels?.find(({ id }) => id === this.planLevelId) ?? levels?.[0] : undefined
    if (this.cutaway && this.cutaway.group.visible !== orbitCut) this.shadowsDirty = true
    this.cutaway?.setLevel(orbitCut ? level : undefined)
    this.updateLightmaps()
    for (const object of this.levelObjects()) {
      const visible = setBatchLevel(object, level?.id) && !(orbitCut && object.parent === this.home.walls)
      if (object.visible !== visible) this.shadowsDirty = true
      object.visible = visible
    }
    this.renderer.localClippingEnabled = plan
    const plane = plan && level ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), level.elevation + 1.25)] : null
    this.home.walls.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) mat.clippingPlanes = plane
    })
  }

  screenshot(): string {
    this.renderFrame(0)
    return this.canvas.toDataURL('image/jpeg', 0.92)
  }

  private capturing = false
  private comparing = false
  private comparisonOrigin: Finishes | null = null

  /** Freeze the current camera, light level and animation while rendering both finish sets. */
  async captureComparison(baseline: Finishes, compareStyle = false): Promise<ComparisonStills> {
    await this.waitForScene()
    const finishes = this.lib.finishes
    if (!finishes || !this.home || this.capturing || this.contextLost || this.tour || this.photo) {
      throw new Error('Comparison is unavailable')
    }
    const upgrades = this.upgrades
    const initialSpec = this.spec
    const options = this.options
    const compareOptions = !compareStyle && Object.keys(options).length > 0
    const room = compareStyle ? initialSpec?.views.find((view) => (view.id === 'great' || view.id === 'living')) : undefined
    const pose = room && this.nav.snapshot()
    let token = this.loadToken
    const switchOptions = async (next: HomeOptions) => {
      const change = this.setOptions(next)
      token = this.loadToken
      await change
    }
    const marker = this.nav.marker.visible
    const aspect = this.camera.aspect
    const width = Math.min(this.canvas.width, Math.round(1280 * Math.min(1, aspect)))
    const height = Math.round(width / aspect)
    const checkScene = () => {
      if (token !== this.loadToken || this.disposed || this.contextLost) throw new Error('Comparison interrupted')
    }
    const still = async () => {
      const deadline = performance.now() + 20_000
      while (texturesPending()) {
        if (performance.now() >= deadline) throw new Error('Comparison textures timed out')
        await new Promise((resolve) => setTimeout(resolve, 50))
        checkScene()
      }
      if (this.probes?.currentPending) {
        const probeDeadline = performance.now() + 3000
        while (this.probes?.currentPending && performance.now() < probeDeadline) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          checkScene()
        }
      }
      if (room) this.settleExposure()
      await new Promise((resolve) => requestAnimationFrame(resolve))
      checkScene()
      return this.screenshot()
    }

    this.capturing = this.comparing = true
    this.nav.setViewportOffset(0, 0)
    this.applyModeVisibility(this.nav.mode)
    this.comparisonOrigin = finishes
    this.nav.marker.visible = false
    try {
      this.exteriorWalls?.clearFeedback()
      await this.applyExterior(this.exteriorDesign)
      checkScene()
      this.renderer.setPixelRatio(1)
      this.post.setSize(width, height)
      if (room) this.nav.jumpTo(room, { immediate: true })
      if (this.hourChangedAt) this.updateSkyEnvironment()
      const after = await still()
      if (compareOptions) { await switchOptions(EMPTY_OPTIONS); checkScene() }
      if (this.spec && hasInteriorPackages(this.spec)) {
        await this.configureInterior(this.canonicalFinishes(this.spec, baseline), compareStyle ? upgrades : {}, ++this.interiorRevision, false)
      } else await this.applyConfiguration(baseline, {})
      checkScene()
      if (!compareStyle) {
        if (Object.keys(this.surfaceColors).length) this.setSurfaceColors({}, true)
        if (this.wallFinishes.activeMaterials().length) this.displayWallPaint(emptyWallPaint())
        await this.applyExterior(EMPTY_EXTERIOR)
      }
      checkScene()
      const before = await still()
      return { before, after, width, height }
    } finally {
      try {
        if (token === this.loadToken && !this.disposed) {
          if (compareOptions) await switchOptions(options)
          if (this.spec && hasInteriorPackages(this.spec)) {
            await this.configureInterior(finishes, upgrades, ++this.interiorRevision, false, initialSpec ?? undefined)
          } else this.applyConfiguration(finishes, upgrades)
        }
      } finally {
        this.capturing = this.comparing = false
        if (pose && token === this.loadToken) this.nav.restore(pose)
        this.applyModeVisibility(this.nav.mode)
        this.comparisonOrigin = null
        if (token === this.loadToken && !this.disposed) {
          if (Object.keys(this.wallPaint.rooms).length || Object.keys(this.wallPaint.faces).length) this.displayWallPaint(this.wallPaint)
          if (this.previewColors) this.setSurfaceColors(this.surfaceColors)
          void this.applyExterior(this.exteriorDesign)
          this.nav.marker.visible = marker
        }
        if (!this.disposed && !this.contextLost) this.resize()
      }
    }
  }

  /**
   * Render one authored view off-screen at an exact pixel size for the brochure and return a JPEG data URL.
   * The visible canvas is hidden while the renderer is resized, then the whole view, size and nav state are
   * put back so the reader never sees the capture happen.
   */
  async captureView(view: ViewSpec, width: number, height: number, opts: { frames?: number; timeout?: number } = {}): Promise<string> {
    await this.waitForScene()
    if (this.capturing) throw new Error('A view capture is already in progress')
    const load = this.loadToken
    this.stopTour()
    this.stopPhoto()
    const target = opts.frames ?? 16
    const timeout = opts.timeout ?? 8000
    const before = this.nav.snapshot()
    const joy = { ...this.nav.joy }
    const prevVisibility = this.canvas.style.visibility
    const prevMarker = this.nav.marker.visible
    this.nav.joy = { x: 0, y: 0 }
    this.nav.marker.visible = false
    this.capturing = true
    this.nav.setViewportOffset(0, 0)
    this.applyModeVisibility(this.nav.mode)
    this.canvas.style.visibility = 'hidden'
    try {
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(width, height, false)
      this.post.setSize(width, height)
      this.camera.aspect = width / height
      this.camera.updateProjectionMatrix()
      this.nav.jumpTo(view, { immediate: true, fit: false })
      if (this.spec && hasLaInteriors(this.spec)) this.settleExposure()
      this.post.accum?.reset()
      const start = performance.now()
      let frames = 0
      while (performance.now() - start < timeout) {
        await new Promise((r) => requestAnimationFrame(r))
        if (load !== this.loadToken) throw new DOMException('Home changed during capture', 'AbortError')
        frames++
        const n = this.post.accum?.enabled ? this.post.accum.n : frames
        const lightingPending = this.shadowsDirty || this.renderer.shadowMap.needsUpdate
          || (view.mode === 'walk' && this.probes?.currentPending)
        if (n >= target && (!lightingPending || performance.now() - start > 3000)) break
      }
      this.renderFrame(0)
      return this.canvas.toDataURL('image/jpeg', 0.94)
    } finally {
      this.nav.marker.visible = prevMarker
      if (load === this.loadToken) {
        this.nav.joy = joy
        this.nav.restore(before)
      }
      this.capturing = false
      this.applyModeVisibility(this.nav.mode)
      this.resize()
      this.post.accum?.reset()
      this.stillFrames = 0
      this.stillAt.identity()
      this.stillLens = ''
      this.canvas.style.visibility = prevVisibility
    }
  }

  pickScene(x: number, y: number) {
    return this.nav.pick(x, y, this.furnitureRoot)
  }

  /** world -> normalised device coordinates (null when behind the camera) */
  project(p: { x: number; y: number; z: number }): THREE.Vector3 | null {
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera)
    if (v.z < -1 || v.z > 1) return null
    return v
  }

  photoProfile() {
    return photoProfile(isTouchDevice() && this.quality.tier === 'high' ? 'medium' : this.quality.tier)
  }

  private photoCamera(view: ViewSpec | undefined, aspect: number, autofocus: boolean): PhotoCamera {
    const camera = this.camera.clone()
    camera.aspect = aspect
    const focusPoint = new THREE.Vector3()
    if (view) {
      if (view.mode === 'walk' && (view.eyeHeight !== undefined || view.lensShift !== undefined)) view = fitWalkView(view, aspect)
      camera.position.set(...view.pos)
      focusPoint.set(...view.target)
      camera.lookAt(focusPoint)
      camera.fov = view.fov ?? 50
      camera.zoom = 1
      setWalkLensShift(camera, view.lensShift)
    } else if (autofocus && this.nav.mode !== 'walk') {
      focusPoint.copy(this.nav.snapshot().orbitTarget)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const forward = camera.getWorldDirection(new THREE.Vector3())
    let focus = focusPoint.sub(camera.position).dot(forward)
    if (!view && autofocus && this.nav.mode === 'walk') {
      const ray = new THREE.Raycaster(camera.position, forward, 0.65, 40)
      const subject = ray.intersectObjects([this.home!.root, ...(this.furnitureRoot ? [this.furnitureRoot] : [])])
        .find(({ object }) => (object as THREE.Mesh).material !== this.lib.m.glass)
      focus = subject?.distance ?? 5
    }
    const interior = view ? view.mode === 'walk' : this.indoors && this.nav.mode === 'walk'
    // Taper the diffuse fill and the indoor exposure compensation as the practicals come on.
    const indoorCompensation = interior ? THREE.MathUtils.lerp(1.5, 1, this.practicals) : 1
    const fill = interior ? THREE.MathUtils.lerp(0.85, 0.18, this.practicals) : 0
    return { camera, focus: Math.max(0.65, focus), exposure: this.viewExposure(interior) * indoorCompensation, fill }
  }

  /** Build once for the requested shots, then progressively render the first camera. */
  async startPhoto(shots: PhotoShot[], settings: PhotoSettings): Promise<PhotoRenderer | null> {
    const preparing = this.photoRequest
    await this.waitForScene()
    if (preparing !== this.photoRequest) return null
    if (!shots.length || !this.home || this.capturing || this.contextLost || this.disposed || !this.renderer.extensions.has('EXT_color_buffer_float')) {
      throw new Error('Photo mode is unavailable on this device or while the scene loads')
    }
    this.stopTour()
    this.stopPhoto()
    const request = this.photoRequest
    const profile = this.photoProfile()
    const edge = profile.resolutions.includes(settings.longEdge) ? settings.longEdge : profile.longEdge
    const aspect = shots[0].view ? 1.5 : this.camera.aspect
    const width = Math.max(1, Math.round(edge * Math.min(1, aspect)))
    const height = Math.max(1, Math.round(edge / Math.max(1, aspect)))
    const cameras = shots.map(({ view }) => this.photoCamera(view, width / height, settings.depthOfField))
    const { PhotoRenderer } = await import('./photo')
    // Let the preparation state paint before the CPU builds the BVH.
    await new Promise((resolve) => setTimeout(resolve, 30))
    if (request !== this.photoRequest || this.capturing) return null
    if (this.hourChangedAt) this.updateSkyEnvironment()
    const photo = new PhotoRenderer(this.renderer, this.scene, this.atmosphere.photoSky, {
      ...profile, ...settings, shots: cameras, look: this.post.lookLut, sun: this.sun,
      visible: shots[0].view ? [this.home.roofs, this.home.ceilings, ...this.levelObjects().filter((object) => !object.visible)] : [],
      planLevel: !shots[0].view && this.nav.mode === 'plan' ? this.planLevelId ?? undefined : undefined,
      glass: [this.lib.m.glass, this.lib.physicalGlass],
      onShotChange: () => this.requestFrame(),
    })
    this.photo = photo
    this.applyModeVisibility(this.nav.mode)
    try {
      this.firelight.halt()
      photo.build()
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(width, height, false)
      this.canvas.dataset.photoPreview = 'true'
      photo.active = true
      this.requestFrame()
      return photo
    } catch (error) {
      this.stopPhoto()
      throw error
    }
  }

  stopPhoto(): void {
    this.photoRequest++
    if (!this.photo) return
    const resize = this.photo.active
    this.photo.dispose()
    this.photo = null
    this.applyModeVisibility(this.nav.mode)
    delete this.canvas.dataset.photoPreview
    if (resize && !this.disposed && !this.contextLost) this.resize()
    this.post.accum?.reset()
    this.stillFrames = 0
  }

  photoSamples(): number { return this.photo?.samples ?? 0 }

  dispose(): void {
    this.disposed = true
    this.loadToken++
    cancelAnimationFrame(this.raf)
    this.timer.dispose()
    document.removeEventListener('visibilitychange', this.onFireVisibility)
    this.governor.reset()
    this.performanceReport.setEnabled(false)
    window.removeEventListener('resize', this.resize)
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.stopPhoto()
    this.clearWorld(true)
    this.firelight.dispose()
    this.nav.dispose()
    this.probes?.dispose()
    this.surfaceCoatings.dispose()
    this.wallFinishes.dispose()
    this.atmosphere.dispose()
    this.post.dispose()
    this.sun.dispose()
    this.farSun?.dispose()
    this.lib.clearExteriorMaterials()
    this.updateMovingChrome(false)
    this.renderer.dispose()
  }
}
