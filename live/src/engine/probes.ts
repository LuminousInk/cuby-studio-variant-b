import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { RoomInfo } from '../builder/buildHome'
import { EnvironmentFade } from './environmentFade'

/**
 * Per-room light capture. A small cube render at each room's centre, prefiltered with PMREM, becomes that room's
 * environment map: three's IBL uses it for both the diffuse ambient term and reflections, so a room is lit by its
 * own windows and sunlit floor (light falls off away from the glass, floors reflect the room) instead of by the
 * open sky. Prioritize the occupied room, with background captures on high quality.
 */
export class RoomProbes {
  private readonly rt: THREE.WebGLCubeRenderTarget
  private readonly cam: THREE.CubeCamera
  private bathProbe: { rt: THREE.WebGLCubeRenderTarget; cam: THREE.CubeCamera } | null = null
  private bathSize = 0
  private readonly pmrem: THREE.PMREMGenerator
  private envs = new Map<string, THREE.WebGLCubeRenderTarget>()
  private rooms = new Map<string, RoomInfo>()
  private stale = new Set<string>()
  private mats: { m: THREE.MeshStandardMaterial; env: THREE.Texture | null; k: number }[] = []
  private applied: string | null = null
  private neutralEnvironment: THREE.WebGLRenderTarget | null = null
  private neutralDaylight = false
  private readonly neutralBackground = new THREE.Color().setRGB(0.55, 0.55, 0.55)
  private appliedEnv: THREE.Texture | null = null
  private occupied: string | null = null
  private nextFace = 0
  private blendRefresh = false
  private fade: { key: string; environment: EnvironmentFade } | null = null
  /** Currently occupied room, if any. */
  get current(): string | null { return this.occupied }
  set current(key: string | null) {
    if (key !== this.occupied) this.nextFace = 0
    this.occupied = key
  }
  /** ambient strength of the captured room light */
  private intensity = 1.7
  private daylight = 0
  private windowFill = false
  private readonly floorProjection = {
    floorProbeOn: new THREE.Uniform(0),
    floorProbeMin: new THREE.Uniform(new THREE.Vector3()),
    floorProbeMax: new THREE.Uniform(new THREE.Vector3()),
    floorProbeCenter: new THREE.Uniform(new THREE.Vector3()),
  }

  setDaylight(daylight: number): void {
    this.daylight = daylight
    this.intensity = THREE.MathUtils.lerp(this.neutralDaylight ? 0.28 : 0.48, this.neutralDaylight ? 1.85 : 2.25, daylight)
    if (this.appliedEnv) this.applyIntensity()
  }

  setWindowFill(active: boolean): void {
    if (this.windowFill === active) return
    this.windowFill = active
    if (this.appliedEnv) this.applyIntensity()
  }

  constructor(private readonly renderer: THREE.WebGLRenderer, size: number, private readonly sliceCapture = false) {
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false })
    this.cam = new THREE.CubeCamera(0.05, 120, this.rt)
    if (sliceCapture) {
      this.cam.coordinateSystem = renderer.coordinateSystem
      this.cam.updateCoordinateSystem()
    }
    this.pmrem = new THREE.PMREMGenerator(renderer)
  }

  setSize(size: number, bathSize: number): void {
    if (this.rt.width === size && this.bathSize === bathSize) return
    this.finishFade()
    this.rt.setSize(size, size)
    this.useNeutralDaylight(this.neutralDaylight, bathSize, true)
    this.nextFace = 0
    this.stale = new Set(this.rooms.keys())
    for (const [key, target] of this.envs) {
      if (key === this.applied) continue
      target.dispose()
      this.envs.delete(key)
    }
  }

  /** Reproject reflections to the room's capture point using its envelope as a proxy. */
  projectRoomReflections(material: THREE.MeshStandardMaterial): void {
    const compile = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    const env = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
      'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
      `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
        if (floorProbeOn > 0.5) {
          vec3 worldPoint = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
          if (all(greaterThanEqual(worldPoint, floorProbeMin)) && all(lessThanEqual(worldPoint, floorProbeMax))) {
            vec3 boxFace = mix(floorProbeMin, floorProbeMax, step(vec3(0.0), reflectVec));
            vec3 signRay = mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), reflectVec));
            vec3 distances = (boxFace - worldPoint) / (signRay * max(abs(reflectVec), vec3(0.0001)));
            float distanceToWall = min(min(distances.x, distances.y), distances.z);
            reflectVec = normalize(worldPoint + distanceToWall * reflectVec - floorProbeCenter);
          }
        }`,
    )
    material.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer)
      Object.assign(shader.uniforms, this.floorProjection)
      shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `
        uniform float floorProbeOn;
        uniform vec3 floorProbeMin, floorProbeMax, floorProbeCenter;
        ${env}`)
    }
    material.customProgramCacheKey = () => key + ':room-reflection-projection'
  }

  static key(r: { level: string; name: string }): string { return `${r.level}:${r.name}` }

  /** Match the neutral daylight fill while retaining room geometry in the reflection. */
  useNeutralDaylight(enabled: boolean, bathSize = 0, deferred = false): void {
    if (this.bathSize !== bathSize) {
      this.bathSize = bathSize
      if (bathSize) this.bathProbe?.rt.setSize(bathSize, bathSize)
      else this.bathProbe?.rt.dispose()
    }
    if (this.neutralDaylight !== enabled) {
      this.restore()
      this.neutralDaylight = enabled
      this.setDaylight(this.daylight)
    }
    if (!deferred) this.prepareNeutralEnvironment()
  }

  private prepareNeutralEnvironment(): void {
    if (!this.neutralDaylight || this.neutralEnvironment) return
    const studio = new RoomEnvironment()
    try {
      this.neutralEnvironment = this.pmrem.fromScene(studio, 0.12, 0.1, 100, { size: 64 })
      this.neutralEnvironment.texture.userData.roomProbe = true
    }
    finally { studio.dispose() }
  }

  /** materials that receive room light (interior surfaces + furniture); call after the home and furniture are built */
  setMaterials(list: THREE.Material[]): void {
    this.restore()
    this.mats = [...new Set(list)].filter((m): m is THREE.MeshStandardMaterial => (m as THREE.MeshStandardMaterial).isMeshStandardMaterial)
      .map((m) => {
        // Furnishing variants can be cloned while the previous room capture is still installed.
        if (m.envMap?.userData.roomProbe) {
          m.envMap = null
          m.envMapIntensity = 0.32
        }
        return { m, env: m.envMap, k: m.envMapIntensity }
      })
  }

  invalidate(rooms: RoomInfo[], blend = false): void {
    this.nextFace = 0
    this.blendRefresh = blend
    this.rooms = new Map(rooms.map((room) => [RoomProbes.key(room), room]))
    if (this.fade && !this.rooms.has(this.fade.key)) this.finishFade()
    this.stale = new Set(this.rooms.keys())
    for (const [key, target] of this.envs) {
      if (this.rooms.has(key)) continue
      if (this.applied === key) this.restore()
      target.dispose()
      this.envs.delete(key)
    }
  }

  get pending(): boolean { return this.mats.length > 0 && this.stale.size > 0 }
  get fading(): boolean { return this.fade !== null }
  get occupiedReflection(): THREE.Texture | null {
    return this.current ? this.environmentFor(this.current) ?? null : null
  }

  private environmentFor(key: string): THREE.Texture | undefined {
    return this.fade?.key === key ? this.fade.environment.target.texture : this.envs.get(key)?.texture
  }

  advance(dt: number): void {
    if (this.fade && !this.fade.environment.step(dt)) this.finishFade()
  }

  private finishFade(): void {
    if (!this.fade) return
    const { environment } = this.fade
    this.fade = null
    this.apply(this.current)
    environment.dispose()
  }

  get currentPending(): boolean { return this.pending && this.current !== null && this.stale.has(this.current) }
  get active(): boolean { return this.applied !== null && this.environmentFor(this.applied) === this.appliedEnv }

  /** Advance capture using the scene environment. Returns true when a room's map is ready. */
  step(scene: THREE.Scene, hide: THREE.Object3D[], budget = 1, currentOnly = false, immediate = false): boolean {
    if (!this.pending || budget < 1) return false
    const sliced = this.sliceCapture && !immediate
    const keys: string[] = []
    if (this.current !== null && this.stale.has(this.current)) keys.push(this.current)
    if (!currentOnly && !sliced) {
      for (const key of this.stale) {
        if (keys.length >= budget) break
        if (key !== this.current) keys.push(key)
      }
    }
    if (!keys.length) return false
    const r = this.renderer
    const vis = hide.map((o) => o.visible)
    const prev = {
      target: r.getRenderTarget(), face: r.getActiveCubeFace(), mip: r.getActiveMipmapLevel(),
      tone: r.toneMapping, auto: r.shadowMap.autoUpdate, needs: r.shadowMap.needsUpdate, xr: r.xr.enabled,
    }
    this.prepareNeutralEnvironment()
    const applied = this.applied
    const { background, environment, environmentIntensity } = scene
    this.restore()
    if (this.neutralDaylight && this.neutralEnvironment) {
      // Avoid re-injecting unoccluded blue sky into horizontal indoor surfaces during capture.
      this.neutralBackground.setScalar(THREE.MathUtils.lerp(0.025, 0.35, this.daylight))
      scene.background = this.neutralBackground
      scene.environment = this.neutralEnvironment.texture
      scene.environmentIntensity = THREE.MathUtils.lerp(0.08, 0.40, this.daylight)
    }
    hide.forEach((o) => { o.visible = false })
    r.toneMapping = THREE.NoToneMapping
    r.shadowMap.autoUpdate = false
    r.shadowMap.needsUpdate = false
    r.xr.enabled = false
    try {
      for (const key of keys) {
        const room = this.rooms.get(key)!
        const bath = room.kind === 'bath' && this.bathSize ? this.getBathProbe() : null
        const rt = bath?.rt ?? this.rt
        const cam = bath?.cam ?? this.cam
        cam.position.set(room.center[0], room.floorY + 1.3, room.center[1])
        if (!sliced) cam.update(r, scene)
        else if (this.nextFace < cam.children.length) {
          // Leave the previous environment (or the sky fallback) active until every face is complete.
          cam.updateMatrixWorld()
          r.setRenderTarget(rt, this.nextFace)
          r.render(scene, cam.children[this.nextFace] as THREE.Camera)
          this.nextFace++
          return false
        }
        const env = this.pmrem.fromCubemap(rt.texture)
        env.texture.userData.roomProbe = true
        const previous = this.envs.get(key)
        if (this.blendRefresh && this.current === key && previous && previous.width === env.width && previous.height === env.height) {
          this.finishFade()
          this.fade = { key, environment: new EnvironmentFade(r, previous, env) }
        } else previous?.dispose()
        this.envs.set(key, env)
        this.stale.delete(key)
        this.nextFace = 0
      }
    } finally {
      scene.background = background
      scene.environment = environment
      scene.environmentIntensity = environmentIntensity
      r.setRenderTarget(prev.target, prev.face, prev.mip)
      r.toneMapping = prev.tone
      r.xr.enabled = prev.xr
      r.shadowMap.autoUpdate = prev.auto
      r.shadowMap.needsUpdate = prev.needs
      hide.forEach((o, i) => { o.visible = vis[i] })
      this.apply(this.current ?? applied)
    }
    return true
  }

  private getBathProbe(): { rt: THREE.WebGLCubeRenderTarget; cam: THREE.CubeCamera } {
    if (!this.bathProbe) {
      const rt = new THREE.WebGLCubeRenderTarget(this.bathSize, {
        type: THREE.HalfFloatType, generateMipmaps: false,
      })
      const cam = new THREE.CubeCamera(0.05, 120, rt)
      if (this.sliceCapture) {
        cam.coordinateSystem = this.renderer.coordinateSystem
        cam.updateCoordinateSystem()
      }
      this.bathProbe = { rt, cam }
    }
    return this.bathProbe
  }

  /** light interior materials with a room's capture (null = back to the scene environment) */
  apply(key: string | null): void {
    const captured = key ? this.environmentFor(key) : undefined
    const env = captured ?? (key && this.neutralDaylight ? this.neutralEnvironment?.texture : undefined)
    if (!env) { this.restore(); return }
    if (this.appliedEnv === env && this.applied === key) return
    for (const e of this.mats) e.m.envMap = env
    this.applyIntensity()
    this.applied = key
    this.appliedEnv = env
    const room = this.rooms.get(key!)
    if (room && captured) {
      const xs = room.poly.map(([x]) => x), zs = room.poly.map(([, z]) => z)
      this.floorProjection.floorProbeMin.value.set(Math.min(...xs), room.floorY - 0.02, Math.min(...zs))
      this.floorProjection.floorProbeMax.value.set(Math.max(...xs), room.floorY + 2.9, Math.max(...zs))
      this.floorProjection.floorProbeCenter.value.set(room.center[0], room.floorY + 1.3, room.center[1])
      this.floorProjection.floorProbeOn.value = 1
    }
  }

  private applyIntensity(): void {
    for (const e of this.mats) {
      const key = e.m.name
      const listing = this.neutralDaylight
      const fill = listing && key === 'baseboard' ? 0.42
        : listing && (key === 'ceiling' || key === 'wallInt' || key.startsWith('Wall · ')) ? 0.62
        : key === 'ceiling' ? THREE.MathUtils.lerp(1.28, 1.06, this.daylight)
        : key === 'wallInt' || key.startsWith('Wall · ') ? 1.28
        : key === 'floorWood' ? THREE.MathUtils.lerp(1.12, 0.82, this.daylight) : 1
      e.m.envMapIntensity = e.m.envMap === this.neutralEnvironment?.texture
        ? THREE.MathUtils.lerp(0.14, 0.50, this.daylight) * fill * (listing ? 0.37 : 1)
        : this.intensity * fill * (1 - (this.windowFill ? 0.30 * this.daylight : 0))
    }
  }

  private restore(): void {
    if (this.applied === null) return
    for (const e of this.mats) { e.m.envMap = e.env; e.m.envMapIntensity = e.k }
    this.applied = null
    this.appliedEnv = null
    this.floorProjection.floorProbeOn.value = 0
  }

  clear(): void {
    this.finishFade()
    this.blendRefresh = false
    this.restore()
    for (const t of this.envs.values()) t.dispose()
    this.envs.clear()
    this.rooms.clear()
    this.stale.clear()
    this.current = null
    this.bathProbe?.rt.dispose()
    this.mats = []
  }

  dispose(): void { this.clear(); this.neutralEnvironment?.dispose(); this.rt.dispose(); this.pmrem.dispose() }
}
