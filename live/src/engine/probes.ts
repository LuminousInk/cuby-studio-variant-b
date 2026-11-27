import * as THREE from 'three'
import type { RoomInfo } from '../builder/buildHome'

/**
 * Per-room light capture. A small cube render at each room's centre, prefiltered with PMREM, becomes that room's
 * environment map: three's IBL uses it for both the diffuse ambient term and reflections, so a room is lit by its
 * own windows and sunlit floor (light falls off away from the glass, floors reflect the room) instead of by the
 * open sky. Rooms are captured a few per frame after loading and after the time of day changes; the room the
 * camera stands in is applied to every interior material.
 */
export class RoomProbes {
  private readonly rt: THREE.WebGLCubeRenderTarget
  private readonly cam: THREE.CubeCamera
  private readonly pmrem: THREE.PMREMGenerator
  private envs = new Map<string, THREE.Texture>()
  private queue: RoomInfo[] = []
  private mats: { m: THREE.MeshStandardMaterial; env: THREE.Texture | null; k: number }[] = []
  private applied: string | null = null
  /** room the camera is in (key) — captured first and kept applied */
  current: string | null = null
  /** ambient strength of the captured room light */
  intensity = 1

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

  /** (re)capture every room, progressively; the current room goes first */
  invalidate(rooms: RoomInfo[]): void {
    this.queue = [...rooms].filter((r) => r.area >= 2).sort((a, b) => (RoomProbes.key(b) === this.current ? 1 : 0) - (RoomProbes.key(a) === this.current ? 1 : 0))
  }

  get pending(): boolean { return this.queue.length > 0 }
  get currentPending(): boolean { return this.current !== null && this.queue.some((room) => RoomProbes.key(room) === this.current) }

  /**
   * Capture up to `budget` rooms this frame. `hide` are objects left out of the capture (lawn, forest) to keep it cheap.
   * Returns true when something was captured.
   */
  step(scene: THREE.Scene, hide: THREE.Object3D[], budget = 1, currentOnly = false): boolean {
    const rooms = currentOnly
      ? this.queue.filter((room) => RoomProbes.key(room) === this.current).slice(0, budget)
      : this.queue.slice(0, budget)
    if (!rooms.length) return false
    if (currentOnly) this.queue = this.queue.filter((room) => !rooms.includes(room))
    else this.queue.splice(0, rooms.length)
    const r = this.renderer
    const vis = hide.map((o) => o.visible)
    hide.forEach((o) => { o.visible = false })
    // capture with the outdoor light on every surface (no room env feeding back into itself)
    const was = this.applied
    this.restore()
    const prev = { target: r.getRenderTarget(), tone: r.toneMapping, auto: r.shadowMap.autoUpdate, needs: r.shadowMap.needsUpdate }
    r.toneMapping = THREE.NoToneMapping
    r.shadowMap.autoUpdate = false
    r.shadowMap.needsUpdate = false
    for (const room of rooms) {
      this.cam.position.set(room.center[0], room.floorY + 1.45, room.center[1])
      this.cam.update(r, scene)
      const key = RoomProbes.key(room)
      this.envs.get(key)?.dispose()
      this.envs.set(key, this.pmrem.fromCubemap(this.rt.texture).texture)
    }
    r.setRenderTarget(prev.target)
    r.toneMapping = prev.tone
    r.shadowMap.autoUpdate = prev.auto
    r.shadowMap.needsUpdate = prev.needs
    hide.forEach((o, i) => { o.visible = vis[i] })
    this.apply(was ?? this.current)
    return true
  }

  /** light interior materials with a room's capture (null = back to the scene environment) */
  apply(key: string | null): void {
    const env = key ? this.envs.get(key) : undefined
    if (!env) { this.restore(); return }
    for (const e of this.mats) { e.m.envMap = env; e.m.envMapIntensity = this.intensity }
    this.applied = key
  }

  private restore(): void {
    if (this.applied === null) return
    for (const e of this.mats) { e.m.envMap = e.env; e.m.envMapIntensity = e.k }
    this.applied = null
  }

  clear(): void {
    this.restore()
    for (const t of this.envs.values()) t.dispose()
    this.envs.clear()
    this.queue = []
    this.mats = []
  }

  dispose(): void { this.clear(); this.rt.dispose(); this.pmrem.dispose() }
}
