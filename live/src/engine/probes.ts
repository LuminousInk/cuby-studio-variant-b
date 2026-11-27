import * as THREE from 'three'
import type { RoomInfo } from '../builder/buildHome'

/**
 * Per-room light capture. A small cube render at each room's centre, prefiltered with PMREM, becomes that room's
 * environment map: three's IBL uses it for both the diffuse ambient term and reflections, so a room is lit by its
 * own windows and sunlit floor (light falls off away from the glass, floors reflect the room) instead of by the
 * open sky. Prioritize the occupied room, with background captures on high quality.
 */
export class RoomProbes {
  private readonly rt: THREE.WebGLCubeRenderTarget
  private readonly cam: THREE.CubeCamera
  private readonly pmrem: THREE.PMREMGenerator
  private envs = new Map<string, THREE.WebGLRenderTarget>()
  private rooms = new Map<string, RoomInfo>()
  private stale = new Set<string>()
  private mats: { m: THREE.MeshStandardMaterial; env: THREE.Texture | null; k: number }[] = []
  private applied: string | null = null
  private appliedEnv: THREE.Texture | null = null
  /** Currently occupied room, if any. */
  current: string | null = null
  /** ambient strength of the captured room light */
  private intensity = 1.7
  private daylight = 0

  setDaylight(daylight: number): void {
    this.daylight = daylight
    this.intensity = THREE.MathUtils.lerp(1.45, 2.25, daylight)
    if (this.appliedEnv) this.applyIntensity()
  }

  constructor(private readonly renderer: THREE.WebGLRenderer, size: number) {
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false })
    this.cam = new THREE.CubeCamera(0.05, 120, this.rt)
    this.pmrem = new THREE.PMREMGenerator(renderer)
  }

  static key(r: { level: string; name: string }): string { return `${r.level}:${r.name}` }

  /** materials that receive room light (interior surfaces + furniture); call after the home and furniture are built */
  setMaterials(list: THREE.Material[]): void {
    this.restore()
    this.mats = [...new Set(list)].filter((m): m is THREE.MeshStandardMaterial => (m as THREE.MeshStandardMaterial).isMeshStandardMaterial)
      .map((m) => ({ m, env: m.envMap, k: m.envMapIntensity }))
  }

  invalidate(rooms: RoomInfo[]): void {
    this.rooms = new Map(rooms.map((room) => [RoomProbes.key(room), room]))
    this.stale = new Set(this.rooms.keys())
    for (const [key, target] of this.envs) {
      if (this.rooms.has(key)) continue
      if (this.applied === key) this.restore()
      target.dispose()
      this.envs.delete(key)
    }
  }

  get pending(): boolean { return this.mats.length > 0 && this.stale.size > 0 }
  get currentPending(): boolean { return this.pending && this.current !== null && this.stale.has(this.current) }
  get active(): boolean { return this.appliedEnv !== null }

  /** Capture up to `budget` rooms using the scene environment, with the occupied room first. */
  step(scene: THREE.Scene, hide: THREE.Object3D[], budget = 1, currentOnly = false): boolean {
    if (!this.pending || budget < 1) return false
    const keys: string[] = []
    if (this.current !== null && this.stale.has(this.current)) keys.push(this.current)
    if (!currentOnly) {
      for (const key of this.stale) {
        if (keys.length >= budget) break
        if (key !== this.current) keys.push(key)
      }
    }
    if (!keys.length) return false
    const r = this.renderer
    const vis = hide.map((o) => o.visible)
    const prev = { target: r.getRenderTarget(), tone: r.toneMapping, auto: r.shadowMap.autoUpdate, needs: r.shadowMap.needsUpdate }
    const applied = this.applied
    this.restore()
    hide.forEach((o) => { o.visible = false })
    r.toneMapping = THREE.NoToneMapping
    r.shadowMap.autoUpdate = false
    r.shadowMap.needsUpdate = false
    try {
      for (const key of keys) {
        const room = this.rooms.get(key)!
        this.cam.position.set(room.center[0], room.floorY + 1.3, room.center[1])
        this.cam.update(r, scene)
        const env = this.pmrem.fromCubemap(this.rt.texture)
        this.envs.get(key)?.dispose()
        this.envs.set(key, env)
        this.stale.delete(key)
      }
    } finally {
      r.setRenderTarget(prev.target)
      r.toneMapping = prev.tone
      r.shadowMap.autoUpdate = prev.auto
      r.shadowMap.needsUpdate = prev.needs
      hide.forEach((o, i) => { o.visible = vis[i] })
      this.apply(this.current ?? applied)
    }
    return true
  }

  /** light interior materials with a room's capture (null = back to the scene environment) */
  apply(key: string | null): void {
    const env = key ? this.envs.get(key)?.texture : undefined
    if (!env) { this.restore(); return }
    if (this.appliedEnv === env) return
    for (const e of this.mats) e.m.envMap = env
    this.applyIntensity()
    this.applied = key
    this.appliedEnv = env
  }

  private applyIntensity(): void {
    for (const e of this.mats) {
      const key = e.m.name
      const fill = key === 'ceiling' ? THREE.MathUtils.lerp(1.28, 1.85, this.daylight)
        : key === 'wallInt' ? 1.28 : key === 'floorWood' ? 1.12 : 1
      e.m.envMapIntensity = this.intensity * fill
    }
  }

  private restore(): void {
    if (this.applied === null) return
    for (const e of this.mats) { e.m.envMap = e.env; e.m.envMapIntensity = e.k }
    this.applied = null
    this.appliedEnv = null
  }

  clear(): void {
    this.restore()
    for (const t of this.envs.values()) t.dispose()
    this.envs.clear()
    this.rooms.clear()
    this.stale.clear()
    this.current = null
    this.mats = []
  }

  dispose(): void { this.clear(); this.rt.dispose(); this.pmrem.dispose() }
}
