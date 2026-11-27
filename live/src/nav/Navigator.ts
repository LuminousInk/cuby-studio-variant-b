import * as THREE from 'three'
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh'
import type { HomeSpec, ViewSpec } from '../model/spec'
import type { BuiltHome, Collider } from '../builder/buildHome'
import type { GroundFn } from '../landscape/terrain'
import type { Quality } from '../engine/quality'
import { pointInPoly } from '../builder/geo'

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree
THREE.Mesh.prototype.raycast = acceleratedRaycast

export type NavMode = 'orbit' | 'walk' | 'plan'

interface Ptr { x: number; y: number; sx: number; sy: number; t: number; moved: boolean }

interface FlyAnim {
  t: number
  dur: number
  fromPos: THREE.Vector3
  fromLook: THREE.Vector3
  toPos: THREE.Vector3
  toLook: THREE.Vector3
  done: () => void
}

const EYE = 1.62
const RADIUS = 0.24
const STEP = 0.42

export interface NavSnapshot {
  mode: NavMode
  target: [number, number, number]
  radius: number
  theta: number
  phi: number
  feet: [number, number, number]
  yaw: number
  pitch: number
  fov: number
}

/** never written to: one shared instance is enough and keeps hot paths allocation free */
const DOWN = new THREE.Vector3(0, -1, 0)
const NO_COLLIDERS: Collider[] = []

export class Navigator {
  mode: NavMode = 'orbit'
  onModeChange: ((m: NavMode) => void) | null = null
  onRoomChange: ((room: string | null) => void) | null = null
  /** virtual joystick input (-1..1), written by the UI */
  joy = { x: 0, y: 0 }

  /** marker ring shown where a tap will take you */
  readonly marker: THREE.Mesh
  private readonly markerMat: THREE.MeshBasicMaterial

  // orbit state
  private readonly target = new THREE.Vector3()
  private radius = 20
  private theta = 0 // azimuth around +y, 0 = camera on +z
  private phi = 1.2 // polar from +y
  private vTheta = 0
  private vPhi = 0
  private vRadius = 0
  private readonly panVel = new THREE.Vector3()
  // walk state
  private readonly feet = new THREE.Vector3()
  private yaw = 0
  private pitch = 0
  private vYaw = 0
  private vPitch = 0
  private walkTarget: THREE.Vector3 | null = null
  private readonly keys = new Set<string>()
  // transitions
  private anim: FlyAnim | null = null
  // world
  private home: BuiltHome | null = null
  private spec: HomeSpec | null = null
  private walkables: THREE.Mesh[] = []
  private pickables: THREE.Object3D[] = []
  // input
  private readonly ptrs = new Map<number, Ptr>()
  private p0: Ptr | null = null
  private p1: Ptr | null = null
  private lastPinch = 0
  private lastCX = 0
  private lastCY = 0
  private lastTap = 0
  private room: string | null = null
  private readonly raycaster = new THREE.Raycaster()
  private readonly camera: THREE.PerspectiveCamera
  private readonly el: HTMLElement
  private readonly ground: () => GroundFn

  // ---- scratch: every hot path reuses these instead of allocating ----
  private readonly vA = new THREE.Vector3()
  private readonly vB = new THREE.Vector3()
  private readonly vLook = new THREE.Vector3()
  private readonly vFwd = new THREE.Vector3()
  private readonly vRight = new THREE.Vector3()
  private readonly vMove = new THREE.Vector3()
  private readonly vNext = new THREE.Vector3()
  private readonly vRayOrigin = new THREE.Vector3()
  private readonly vPanR = new THREE.Vector3()
  private readonly vPanF = new THREE.Vector3()
  private readonly ndc = new THREE.Vector2()
  private readonly floorHits: THREE.Intersection[] = []
  private readonly pickHits: THREE.Intersection[] = []

  constructor(camera: THREE.PerspectiveCamera, el: HTMLElement, ground: () => GroundFn, quality: Quality) {
    this.camera = camera
    this.el = el
    this.ground = ground
    void quality // navigation cost is flat across quality tiers; the arg is part of the engine-facing signature
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKey)
    const ring = new THREE.RingGeometry(0.16, 0.22, 40)
    ring.rotateX(-Math.PI / 2)
    this.markerMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })
    this.marker = new THREE.Mesh(ring, this.markerMat)
    this.marker.renderOrder = 10
  }

  setWorld(w: { home: BuiltHome; terrain: THREE.Mesh; spec: HomeSpec }): void {
    this.home = w.home
    this.spec = w.spec
    this.walkables = [...w.home.walkables, w.terrain]
    for (const m of this.walkables) if (!m.geometry.boundsTree) m.geometry.computeBoundsTree()
    this.pickables = [w.home.root, w.terrain]
    w.home.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.geometry.boundsTree) m.geometry.computeBoundsTree() })
    w.home.root.add(this.marker)
  }

  // ------------------------------------------------------------------------------------------
  // views & modes
  // ------------------------------------------------------------------------------------------

  /** adapt authored (landscape) views to tall phone screens: widen + pull back so the house still fits */
  private fitView(v: ViewSpec): ViewSpec {
    const aspect = this.camera.aspect || 1.6
    if (aspect >= 1.25) return v
    const k = 1.25 / aspect
    const fov = Math.min(v.mode === 'walk' ? 78 : 66, (v.fov ?? 50) * Math.pow(k, 0.42))
    if (v.mode === 'walk') return { ...v, fov }
    const p = this.vA.set(v.target[0], v.target[1], v.target[2])
    const off = this.vB.set(v.pos[0], v.pos[1], v.pos[2]).sub(p).multiplyScalar(Math.pow(k, 0.38))
    return { ...v, fov, pos: [p.x + off.x, p.y + off.y, p.z + off.z] }
  }

  jumpTo(view: ViewSpec, fit = true): void {
    const v = fit ? this.fitView(view) : view
    this.anim = null
    this.applyView(v)
    if (v.fov) { this.camera.fov = v.fov; this.camera.updateProjectionMatrix() }
    this.syncCamera()
    this.updateRoom()
  }

  /** re-probe the room under the camera (off-screen captures jump without pointer feedback) */
  refreshRoom(): void { this.updateRoom() }

  /** exact camera state, so an off-screen capture can put the view back without re-fitting it */
  snapshot(): NavSnapshot {
    return {
      mode: this.mode, target: [this.target.x, this.target.y, this.target.z],
      radius: this.radius, theta: this.theta, phi: this.phi,
      feet: [this.feet.x, this.feet.y, this.feet.z], yaw: this.yaw, pitch: this.pitch, fov: this.camera.fov,
    }
  }

  restore(s: NavSnapshot): void {
    this.anim = null
    this.setModeRaw(s.mode)
    this.target.set(s.target[0], s.target[1], s.target[2])
    this.radius = s.radius; this.theta = s.theta; this.phi = s.phi
    this.feet.set(s.feet[0], s.feet[1], s.feet[2])
    this.yaw = s.yaw; this.pitch = s.pitch
    this.vTheta = this.vPhi = this.vRadius = 0
    this.vYaw = this.vPitch = 0
    this.panVel.set(0, 0, 0)
    this.walkTarget = null
    this.camera.fov = s.fov
    this.camera.updateProjectionMatrix()
    this.syncCamera()
    this.updateRoom()
  }

  flyTo(view: ViewSpec, dur = 1.1): void {
    const v = this.fitView(view)
    const fromPos = this.camera.position.clone()
    // persistent copies: the anim keeps them for its whole duration
    const fromLook = this.camera.getWorldDirection(this.vA).multiplyScalar(5).add(fromPos).clone()
    const toPos = new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2])
    const toLook = new THREE.Vector3(v.target[0], v.target[1], v.target[2])
    const fov1 = v.fov ?? this.camera.fov
    this.anim = {
      t: 0, dur, fromPos, fromLook, toPos, toLook,
      done: () => {
        this.camera.fov = fov1
        this.camera.updateProjectionMatrix()
        this.applyView(v)
        this.syncCamera()
      },
    }
    if (v.mode !== this.mode) this.setModeRaw(v.mode)
  }

  private applyView(v: ViewSpec): void {
    const pos = this.vA.set(v.pos[0], v.pos[1], v.pos[2])
    const tgt = this.vB.set(v.target[0], v.target[1], v.target[2])
    // read the authored look direction before anything can reuse the scratch vectors
    const dx = tgt.x - pos.x, dy = tgt.y - pos.y, dz = tgt.z - pos.z
    const ox = pos.x - tgt.x, oy = pos.y - tgt.y, oz = pos.z - tgt.z
    this.setModeRaw(v.mode)
    if (v.mode === 'walk') {
      this.feet.set(pos.x, pos.y - EYE, pos.z)
      const fy = this.floorAt(this.feet.x, this.feet.z, this.feet.y + 0.3)
      if (fy !== null) this.feet.y = fy
      this.yaw = Math.atan2(-dx, -dz)
      this.pitch = Math.atan2(dy, Math.hypot(dx, dz))
      this.walkTarget = null
    } else {
      this.target.copy(tgt)
      this.radius = Math.hypot(ox, oy, oz)
      this.theta = Math.atan2(ox, oz)
      this.phi = Math.acos(THREE.MathUtils.clamp(oy / this.radius, -1, 1))
    }
    this.vTheta = this.vPhi = this.vRadius = 0
  }

  setMode(m: NavMode): void {
    if (m === this.mode) return
    if (m === 'walk') {
      // enter at the best interior view
      const v = this.spec?.views.find((x) => x.mode === 'walk')
      if (v) { this.flyTo(v); return }
    }
    if (m === 'plan' && this.home) {
      // fit the footprint to the screen; on portrait screens turn the plan so its long side runs vertically
      const b = this.home.bounds
      const c = b.getCenter(this.vA)
      const cx = c.x, cy = c.y, cz = c.z
      const sizeX = b.max.x - b.min.x, sizeZ = b.max.z - b.min.z
      const aspect = this.camera.aspect || 1.6
      const portrait = aspect < 1 && sizeX > sizeZ
      const across = portrait ? sizeZ : sizeX, along = portrait ? sizeX : sizeZ
      const fov = 42
      const t = Math.tan(THREE.MathUtils.degToRad(fov / 2))
      const dist = Math.max(along / (2 * t), across / (2 * t * aspect)) * 1.12 + 3
      const az = portrait ? Math.PI / 2 : 0
      const tilt = 0.32
      const px = Math.sin(az) * Math.sin(tilt) * dist + cx
      const py = Math.cos(tilt) * dist + cy
      const pz = Math.cos(az) * Math.sin(tilt) * dist + cz
      this.flyTo({ id: 'plan', name: 'Plan', mode: 'plan', pos: [px, py, pz], target: [cx, b.min.y + 1, cz], fov }, 1.2)
      return
    }
    if (m === 'orbit') {
      const v = this.spec?.views.find((x) => x.mode === 'orbit')
      if (v) { this.flyTo(v); return }
    }
    this.setModeRaw(m)
  }

  private setModeRaw(m: NavMode): void {
    if (m === this.mode) return
    this.mode = m
    this.walkTarget = null
    this.onModeChange?.(m)
  }

  // ------------------------------------------------------------------------------------------
  // per-frame
  // ------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.anim) {
      const a = this.anim
      a.t += dt / a.dur
      const k = a.t >= 1 ? 1 : a.t * a.t * (3 - 2 * a.t)
      this.camera.position.lerpVectors(a.fromPos, a.toPos, k)
      this.camera.lookAt(this.vLook.lerpVectors(a.fromLook, a.toLook, k))
      if (a.t >= 1) { this.anim = null; a.done() }
      return
    }
    if (this.mode === 'walk') this.updateWalk(dt)
    else this.updateOrbit(dt)
    this.syncCamera()
    this.markerMat.opacity = Math.max(0, this.markerMat.opacity - dt * 1.2)
  }

  private updateOrbit(dt: number): void {
    const damp = Math.pow(0.0025, dt)
    this.theta += this.vTheta * dt
    this.phi += this.vPhi * dt
    this.radius *= Math.exp(this.vRadius * dt)
    this.target.addScaledVector(this.panVel, dt)
    this.vTheta *= damp; this.vPhi *= damp; this.vRadius *= damp; this.panVel.multiplyScalar(damp)
    const plan = this.mode === 'plan'
    this.phi = THREE.MathUtils.clamp(this.phi, plan ? 0.02 : 0.12, plan ? 1.1 : 1.62)
    this.radius = THREE.MathUtils.clamp(this.radius, plan ? 8 : 2.5, plan ? 90 : 120)
    // keep the orbit target near the house
    if (this.home) {
      const b = this.home.bounds
      this.target.x = THREE.MathUtils.clamp(this.target.x, b.min.x - 15, b.max.x + 15)
      this.target.z = THREE.MathUtils.clamp(this.target.z, b.min.z - 15, b.max.z + 22)
      this.target.y = THREE.MathUtils.clamp(this.target.y, -0.5, b.max.y + 2)
    }
    // keyboard orbit
    if (this.keys.size) {
      if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) this.theta -= dt * 0.9
      if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) this.theta += dt * 0.9
      if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) this.radius *= 1 - dt * 0.9
      if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) this.radius *= 1 + dt * 0.9
    }
  }

  private updateWalk(dt: number): void {
    const damp = Math.pow(0.0005, dt)
    this.yaw += this.vYaw * dt
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.vPitch * dt, -1.35, 1.35)
    this.vYaw *= damp; this.vPitch *= damp
    // input -> desired velocity in the horizontal plane
    let fx = 0, fz = 0
    const k = this.keys
    if (k.has('KeyW') || k.has('ArrowUp')) fz += 1
    if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1
    if (k.has('KeyA')) fx -= 1
    if (k.has('KeyD')) fx += 1
    if (k.has('ArrowLeft')) this.yaw += dt * 1.6
    if (k.has('ArrowRight')) this.yaw -= dt * 1.6
    fx += this.joy.x; fz += this.joy.y
    const run = k.has('ShiftLeft') || k.has('ShiftRight') ? 2.2 : 1
    const speed = 1.7 * run
    const fwd = this.vFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const right = this.vRight.set(-fwd.z, 0, fwd.x)
    const move = this.vMove.set(0, 0, 0)
    if (fx || fz) {
      this.walkTarget = null
      move.addScaledVector(fwd, fz).addScaledVector(right, fx)
      if (move.lengthSq() > 1) move.normalize()
      move.multiplyScalar(speed * dt)
    } else if (this.walkTarget) {
      move.copy(this.walkTarget).sub(this.feet)
      move.y = 0
      const dist = move.length()
      if (dist < 0.05) {
        this.walkTarget = null
        move.set(0, 0, 0)
      } else {
        const v = Math.min(dist, 2.6 * dt * Math.min(1, dist * 2 + 0.3))
        move.multiplyScalar(v / dist)
      }
    }
    if (move.lengthSq() > 0) this.tryMove(move)
    // settle on the floor
    const fy = this.floorAt(this.feet.x, this.feet.z, this.feet.y + STEP)
    if (fy !== null) this.feet.y += (fy - this.feet.y) * Math.min(1, dt * 12)
    this.updateRoom()
  }

  private tryMove(move: THREE.Vector3): void {
    const next = this.vNext.copy(this.feet).add(move)
    // floor check: no climbing walls or falling off decks too abruptly
    const fy = this.floorAt(next.x, next.z, this.feet.y + STEP)
    if (fy === null || fy > this.feet.y + STEP) { this.walkTarget = null; return }
    this.collide(next)
    const dx = next.x - this.feet.x, dz = next.z - this.feet.z
    this.feet.x = next.x; this.feet.z = next.z
    if (this.walkTarget && Math.hypot(dx, dz) < move.length() * 0.2) this.walkTarget = null // stuck
  }

  /** push a circle out of wall segments */
  private collide(p: THREE.Vector3): void {
    const cols = this.home?.colliders ?? NO_COLLIDERS
    for (let iter = 0; iter < 3; iter++) {
      for (const c of cols) {
        if (p.y + 1.0 < c.y0 || p.y + 0.3 > c.y1) continue
        const ax = c.a[0], az = c.a[1], bx = c.b[0], bz = c.b[1]
        const dx = bx - ax, dz = bz - az
        const L2 = dx * dx + dz * dz
        const t = L2 > 0 ? THREE.MathUtils.clamp(((p.x - ax) * dx + (p.z - az) * dz) / L2, 0, 1) : 0
        const cx = ax + dx * t, cz = az + dz * t
        const ex = p.x - cx, ez = p.z - cz
        const d = Math.hypot(ex, ez)
        const min = c.r + RADIUS
        if (d < min && d > 1e-6) { p.x = cx + (ex / d) * min; p.z = cz + (ez / d) * min }
      }
    }
  }

  /** highest walkable surface under (x,z) that is not above `maxY` */
  floorAt(x: number, z: number, maxY: number): number | null {
    this.raycaster.set(this.vRayOrigin.set(x, maxY + 0.05, z), DOWN)
    this.raycaster.far = 30
    this.raycaster.firstHitOnly = true
    const hits = this.floorHits
    let best: number | null = null
    for (const m of this.walkables) {
      if (!isVisible(m)) continue
      hits.length = 0
      this.raycaster.intersectObject(m, false, hits)
      if (hits.length && (best === null || hits[0].point.y > best)) best = hits[0].point.y
    }
    if (best === null) return this.ground()(x, z)
    return best
  }

  private updateRoom(): void {
    let r: string | null = null
    for (const room of this.home?.rooms ?? []) {
      if (Math.abs(room.floorY - this.feet.y) < 0.6 && pointInPoly(this.feet.x, this.feet.z, room.poly)) { r = room.name; break }
    }
    if (r !== this.room) { this.room = r; this.onRoomChange?.(r) }
  }

  private syncCamera(): void {
    if (this.mode === 'walk') {
      this.camera.position.set(this.feet.x, this.feet.y + EYE, this.feet.z)
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
      return
    }
    const s = Math.sin(this.phi)
    this.camera.position.set(
      this.target.x + this.radius * s * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * s * Math.cos(this.theta),
    )
    // never below the ground
    const gy = this.ground()(this.camera.position.x, this.camera.position.z) + 0.35
    if (this.camera.position.y < gy) this.camera.position.y = gy
    this.camera.lookAt(this.target)
  }

  // ------------------------------------------------------------------------------------------
  // input
  // ------------------------------------------------------------------------------------------

  /** first two active pointers in insertion order; false when there are fewer than two */
  private readPair(): boolean {
    this.p0 = null
    this.p1 = null
    for (const p of this.ptrs.values()) {
      if (this.p0 === null) this.p0 = p
      else { this.p1 = p; return true }
    }
    return false
  }

  private onDown = (e: PointerEvent): void => {
    this.el.setPointerCapture?.(e.pointerId)
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false })
    this.anim = null
    if (this.ptrs.size === 2 && this.readPair()) {
      const a = this.p0, b = this.p1
      if (!a || !b) return
      this.lastPinch = Math.hypot(a.x - b.x, a.y - b.y)
      this.lastCX = (a.x + b.x) * 0.5
      this.lastCY = (a.y + b.y) * 0.5
    }
  }

  private onMove = (e: PointerEvent): void => {
    const p = this.ptrs.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    p.x = e.clientX; p.y = e.clientY
    if (Math.hypot(p.x - p.sx, p.y - p.sy) > 7) p.moved = true
    const h = this.el.clientHeight || 800
    if (this.ptrs.size === 1) {
      const pan = e.button === 2 || e.buttons === 2 || e.shiftKey
      if (this.mode === 'walk') {
        // drag to look: grab-the-world feel; vertical drag looks up/down
        const k = (this.camera.fov * Math.PI / 180) / h
        this.yaw += dx * k * 1.15
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k * 1.15, -1.35, 1.35)
        this.vYaw = dx * k * 1.15 / 0.016 * 0.25
        this.vPitch = dy * k * 1.15 / 0.016 * 0.25
      } else if (pan) {
        this.panBy(dx, dy)
      } else {
        const k = 5.2 / h
        this.theta -= dx * k
        this.phi -= dy * k
        this.vTheta = -dx * k / 0.016 * 0.35
        this.vPhi = -dy * k / 0.016 * 0.35
      }
    } else if (this.ptrs.size === 2 && this.readPair()) {
      const a = this.p0, b = this.p1
      if (!a || !b) return
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const cx = (a.x + b.x) * 0.5, cy = (a.y + b.y) * 0.5
      const scale = this.lastPinch > 0 ? dist / this.lastPinch : 1
      if (this.mode === 'walk') {
        // pinch = step forward/back, two-finger drag = turn
        this.vFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
        this.tryMove(this.vFwd.multiplyScalar((scale - 1) * 4))
        this.yaw += (cx - this.lastCX) * 0.004
      } else {
        this.radius /= Math.max(0.5, Math.min(2, scale))
        this.panBy(cx - this.lastCX, cy - this.lastCY)
      }
      this.lastPinch = dist
      this.lastCX = cx
      this.lastCY = cy
    }
  }

  private onUp = (e: PointerEvent): void => {
    const p = this.ptrs.get(e.pointerId)
    this.ptrs.delete(e.pointerId)
    if (!p) return
    const quick = performance.now() - p.t < 350
    if (!p.moved && quick && this.ptrs.size === 0) this.onTap(e.clientX, e.clientY)
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    const d = Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100)
    if (this.mode === 'walk') {
      this.vFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
      this.tryMove(this.vFwd.multiplyScalar(-d * 0.6))
    } else this.vRadius += d * 2.2
  }

  private onKey = (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return
    if (e.type === 'keydown') this.keys.add(e.code); else this.keys.delete(e.code)
  }

  private onContextMenu = (e: Event): void => { e.preventDefault() }

  private panBy(dx: number, dy: number): void {
    const h = this.el.clientHeight || 800
    const k = (this.radius * Math.tan((this.camera.fov * Math.PI) / 360) * 2) / h
    const right = this.vPanR.setFromMatrixColumn(this.camera.matrix, 0)
    const fwd = this.vPanF.set(-Math.sin(this.theta), 0, -Math.cos(this.theta))
    if (this.mode === 'plan') this.target.addScaledVector(right, -dx * k).addScaledVector(fwd, dy * k)
    else {
      this.target.addScaledVector(right, -dx * k)
      this.target.y += dy * k
    }
  }

  /** raycast the scene under a screen point */
  pick(cx: number, cy: number): THREE.Intersection | null {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(this.ndc, this.camera)
    this.raycaster.far = 400
    this.raycaster.firstHitOnly = false
    const hits = this.pickHits
    hits.length = 0
    this.raycaster.intersectObjects(this.pickables, true, hits)
    for (const h of hits) {
      const o = h.object as THREE.Mesh
      if (!o.isMesh || o === this.marker) continue
      if (o.userData.matKey === 'glass' || !isVisible(o)) continue
      return h
    }
    return null
  }

  private onTap(cx: number, cy: number): void {
    const now = performance.now()
    const dbl = now - this.lastTap < 320
    this.lastTap = now
    const hit = this.pick(cx, cy)
    if (!hit) return
    const n = hit.face
      ? this.vA.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
      : this.vA.set(0, 1, 0)
    const floorLike = n.y > 0.7
    if (this.mode === 'walk') {
      if (!floorLike) return
      this.walkTarget = hit.point.clone()
      this.showMarker(hit.point)
      return
    }
    if (this.mode === 'plan' && floorLike) {
      // tap a room in plan view: walk into it, looking across the room
      const p = hit.point
      const room = this.home?.rooms.find((r) => pointInPoly(p.x, p.z, r.poly))
      let lx = 0, lz = -1
      if (room) {
        lx = room.center[0] - p.x
        lz = room.center[1] - p.z
        if (lx * lx + lz * lz < 0.5) { lx = 0; lz = -1 }
        const l = Math.hypot(lx, lz)
        lx /= l; lz /= l
      }
      const sx = room ? p.x - lx * 0.2 : p.x
      const sz = room ? p.z - lz * 0.2 : p.z
      this.flyTo({ id: 'tap', name: '', mode: 'walk', pos: [sx, p.y + EYE, sz], target: [sx + lx * 4, p.y + EYE - 0.3, sz + lz * 4], fov: 62 }, 1.2)
      return
    }
    if (this.mode === 'orbit' && dbl) {
      // double tap: glide toward that point
      this.target.copy(hit.point)
      this.radius = Math.max(4, this.radius * 0.6)
    }
  }

  private showMarker(p: THREE.Vector3): void {
    this.marker.position.set(p.x, p.y + 0.02, p.z)
    this.markerMat.opacity = 0.9
  }

  get position(): THREE.Vector3 { return this.mode === 'walk' ? this.feet.clone() : this.target.clone() }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.onDown)
    this.el.removeEventListener('pointermove', this.onMove)
    this.el.removeEventListener('pointerup', this.onUp)
    this.el.removeEventListener('pointercancel', this.onUp)
    this.el.removeEventListener('wheel', this.onWheel)
    this.el.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKey)
  }
}

function isVisible(o: THREE.Object3D): boolean {
  let n: THREE.Object3D | null = o
  while (n) { if (!n.visible) return false; n = n.parent }
  return true
}
