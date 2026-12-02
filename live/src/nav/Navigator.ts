import * as THREE from 'three'
import CameraControls from 'camera-controls'
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh'
import type { HomeSpec, ViewSpec } from '../model/spec'
import type { BuiltHome, Collider, RoomInfo } from '../builder/buildHome'
import type { GroundFn } from '../landscape/terrain'
import type { Quality } from '../engine/quality'
import { finishSlices } from '../engine/sceneWork'
import { pointInPoly } from '../builder/geo'
import type { TourObstacle, TourPose } from './tourPath'
import { clearWalkSpawn, fitWalkView, setWalkLensShift, walkViewFov } from './walkSpawn'

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree
THREE.Mesh.prototype.raycast = acceleratedRaycast
CameraControls.install({
  THREE: {
    Vector2: THREE.Vector2, Vector3: THREE.Vector3, Vector4: THREE.Vector4,
    Quaternion: THREE.Quaternion, Matrix4: THREE.Matrix4, Spherical: THREE.Spherical,
    Box3: THREE.Box3, Sphere: THREE.Sphere, Raycaster: THREE.Raycaster,
  },
})

const pickBounds = new WeakMap<THREE.BufferGeometry, { start: number; count: number }>()
const localPickRay = new THREE.Ray()
const inversePickMatrix = new THREE.Matrix4()

function preparePickBounds(mesh: THREE.Mesh, ray: THREE.Ray): void {
  const { geometry } = mesh
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || mesh.morphTargetInfluences?.length) return
  const { start, count } = geometry.drawRange
  const previous = pickBounds.get(geometry)
  if (previous && (previous.start !== start || previous.count !== count)) geometry.disposeBoundsTree()
  if (geometry.boundsTree || Math.min(count, geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0) < 512 * 3) return
  // Build only when the pointer reaches a dense mesh. Keep the original indices
  // for cladding ranges, material groups and per-face design selection.
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  localPickRay.copy(ray).applyMatrix4(inversePickMatrix.copy(mesh.matrixWorld).invert())
  const instanced = (mesh as THREE.InstancedMesh).isInstancedMesh
  if (!instanced && !localPickRay.intersectsBox(geometry.boundingBox!)) return
  geometry.computeBoundsTree({ indirect: true })
  pickBounds.set(geometry, { start, count })
}

export type NavMode = 'orbit' | 'walk' | 'plan'
export type NavGesture = 'orbit' | 'zoom' | 'walk'

interface Ptr { x: number; y: number; sx: number; sy: number; t: number; moved: boolean; touch: boolean; skipTap: boolean }

interface WalkTarget {
  point: THREE.Vector3
  waypoints: readonly THREE.Vector3[]
  desktop: boolean
}

interface WalkFlight {
  elapsed: number
  duration: number
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromYaw: number
  fromPitch: number
  toYaw: number
  toPitch: number
  fromFov: number
  toFov: number
  fromShift: number
  toShift: number
  eyeHeight: number
  authored: boolean
}

const EYE = 1.62
const RADIUS = 0.24
const STEP = 0.42
const GROUND_CLEARANCE = 0.35
const { ACTION } = CameraControls

export interface NavSnapshot {
  mode: NavMode
  position: THREE.Vector3
  rotation: THREE.Quaternion
  fov: number
  zoom: number
  orbitPosition: THREE.Vector3
  orbitTarget: THREE.Vector3
  orbitEndPosition: THREE.Vector3
  orbitEndTarget: THREE.Vector3
  orbitFov: number
  feet: THREE.Vector3
  walkEyeHeight: number
  lensShift: number
  yaw: number
  pitch: number
  vYaw: number
  vPitch: number
  touchLook: boolean
  desktopWalkLens: boolean
  walkTarget: WalkTarget | null
  walkFlight: WalkFlight | null
}

/** never written to: one shared instance is enough and keeps hot paths allocation free */
const DOWN = new THREE.Vector3(0, -1, 0)
const UP = new THREE.Vector3(0, 1, 0)
const NO_COLLIDERS: Collider[] = []

function exteriorBounds(home: BuiltHome, box: THREE.Box3): THREE.Box3 {
  return box.setFromObject(home.walls).expandByObject(home.roofs)
}

/** Eye-level full-house views widen the lens before moving the station. */
export function fitViewToAspect(view: ViewSpec, aspect: number, bounds: THREE.Box3): ViewSpec {
  if (!aspect || aspect >= 1.25 || view.mode === 'plan') return view
  const k = 1.25 / aspect
  if (view.mode === 'walk') return fitWalkView(view, aspect)
  const fov = Math.min(66, (view.fov ?? 50) * Math.pow(k, 0.42))
  const eye = new THREE.Vector3(...view.pos)
  const target = new THREE.Vector3(...view.target)
  const offset = eye.clone().sub(target)
  if (offset.lengthSq() < 0.001) return { ...view, fov }

  if ((view.id === 'front' || view.fitHouseInPortrait) && !bounds.isEmpty() && view.id !== 'aerial') {
    const back = offset.clone().normalize()
    const right = new THREE.Vector3().crossVectors(UP, back).normalize()
    const corners: THREE.Vector3[] = []
    let left = Infinity, farRight = -Infinity
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          const corner = new THREE.Vector3(x, y, z).sub(eye)
          corners.push(corner)
          const angle = Math.atan2(corner.dot(right), Math.max(0.1, -corner.dot(back)))
          left = Math.min(left, angle)
          farRight = Math.max(farRight, angle)
        }
      }
    }
    // Re-aim only when the house outgrows the base lens so ordinary front compositions keep their aim.
    const required = Math.max(-left, farRight)
    const frameSlope = aspect * 0.975
    if (required <= Math.atan(Math.tan(THREE.MathUtils.degToRad(fov * 0.5)) * frameSlope)) return { ...view, fov }
    const yaw = (farRight + left) * 0.5
    const aim = target.sub(eye).applyAxisAngle(UP, -yaw).add(eye)
    const fit = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan((farRight - left) * 0.5) / frameSlope))
    if (fit > 95) {
      back.copy(eye).sub(aim).normalize()
      right.crossVectors(UP, back).normalize()
      const slope = Math.tan(THREE.MathUtils.degToRad(95 / 2)) * aspect * 0.999
      const setback = Math.max(0, ...corners.map((corner) => corner.dot(back) + Math.abs(corner.dot(right)) / slope))
      return { ...view, pos: eye.addScaledVector(back, setback).toArray(), target: aim.toArray(), fov: 95 }
    }
    return { ...view, target: aim.toArray(), fov: Math.max(fov, fit) }
  }

  // Elevated aerials and looser compositions retain the traditional portrait offset.
  offset.multiplyScalar(Math.pow(k, 0.38))
  if (view.id === 'aerial' && !bounds.isEmpty()) {
    const back = offset.clone().normalize()
    const right = new THREE.Vector3().crossVectors(UP, back).normalize()
    const sideSlope = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect * 0.92
    const corner = new THREE.Vector3()
    let left = -Infinity, farRight = -Infinity
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          corner.set(x, y, z).sub(target)
          const depth = corner.dot(back), side = corner.dot(right) / sideSlope
          left = Math.max(left, depth - side)
          farRight = Math.max(farRight, depth + side)
        }
      }
    }
    const distance = offset.length()
    if (Math.max(left, farRight) > distance) {
      target.addScaledVector(right, (farRight - left) * sideSlope / 2)
      offset.copy(back).multiplyScalar(Math.max(distance, (left + farRight) / 2))
    }
  }
  return { ...view, fov, pos: target.add(offset).toArray() }
}

const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD']
const WALK_LOOK_KEYS = ['KeyQ', 'KeyE']
const SHIFT_KEYS = ['ShiftLeft', 'ShiftRight']

export class Navigator {
  mode: NavMode = 'orbit'
  editingPlan = false
  onModeChange: ((m: NavMode) => void) | null = null
  onRoomChange: ((room: string | null) => void) | null = null
  onPlanRoomTap: ((room: RoomInfo) => void) | null = null
  onViewChange: ((viewId: string | null) => void) | null = null
  onInvalidate: (() => void) | null = null
  onGesture: ((gesture: NavGesture) => void) | null = null
  onWallPress: ((x: number, y: number, held: boolean) => boolean) | null = null
  /** virtual joystick input (-1..1), written by the UI */
  private joystick = { x: 0, y: 0 }
  get joy() { return this.joystick }
  set joy(joy: { x: number; y: number }) {
    this.joystick = joy
    this.onInvalidate?.()
  }

  get moving(): boolean {
    if (this.tourActive) return false
    const walk = this.mode === 'walk'
    const key = MOVE_KEYS.some((code) => this.keys.has(code)) || (walk && WALK_LOOK_KEYS.some((code) => this.keys.has(code)))
    const walkSettling = walk && (Math.abs(this.vYaw) + Math.abs(this.vPitch) > 0.002 ||
      (this.desktopWalkLens && this.camera.fov !== this.freeWalkFov))
    return !!(key || this.walkFlight || this.walkTarget || this.joy.x || this.joy.y ||
      this.markerMat.opacity > 0 || walkSettling || (!walk && (this.controls.active || this.camera.fov !== this.orbitFov)))
  }

  /** marker ring shown where a tap will take you */
  readonly marker: THREE.Mesh
  private readonly markerMat: THREE.MeshBasicMaterial

  private readonly controls: CameraControls
  private readonly lotBoundary = new THREE.Box3()
  private readonly exteriorBounds = new THREE.Box3()
  private homeSpan = 20
  private orbitFov: number
  // walk state
  private readonly feet = new THREE.Vector3()
  private yaw = 0
  private pitch = 0
  private vYaw = 0
  private vPitch = 0
  private touchLook = false
  private desktopWalkLens = false
  private walkTarget: WalkTarget | null = null
  private readonly keys = new Set<string>()
  // transitions
  private walkFlight: WalkFlight | null = null
  private tourActive = false
  // world
  private home: BuiltHome | null = null
  private spec: HomeSpec | null = null
  private walkables: THREE.Mesh[] = []
  private pickables: THREE.Object3D[] = []
  private spawnFurniture: readonly TourObstacle[] = []
  // input
  private readonly ptrs = new Map<number, Ptr>()
  private p0: Ptr | null = null
  private p1: Ptr | null = null
  private lastPinch = 0
  private lastCX = 0
  private orbitDragged = false
  private lastOrbitWheel = -Infinity
  private furnitureGestures = false
  private lastTap: { x: number; y: number; time: number } | null = null
  private room: RoomInfo | null = null
  private readonly raycaster = new THREE.Raycaster()
  private readonly camera: THREE.PerspectiveCamera
  private readonly el: HTMLElement
  private readonly ground: () => GroundFn
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  private orbitTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false

  // ---- scratch: every hot path reuses these instead of allocating ----
  private readonly vA = new THREE.Vector3()
  private readonly vB = new THREE.Vector3()
  private readonly vFwd = new THREE.Vector3()
  private readonly vRight = new THREE.Vector3()
  private readonly vMove = new THREE.Vector3()
  private readonly vNext = new THREE.Vector3()
  private readonly vRayOrigin = new THREE.Vector3()
  private readonly ndc = new THREE.Vector2()
  private readonly floorHits: THREE.Intersection[] = []
  interceptTap?: (x: number, y: number) => boolean
  onUnclaimedTap?: () => boolean
  private readonly pickHits: THREE.Intersection[] = []

  setFurnitureGestures(active: boolean): void {
    this.furnitureGestures = active
    if (this.mode === 'orbit') this.controls.touches.two = active ? ACTION.TOUCH_DOLLY_ROTATE : ACTION.TOUCH_DOLLY_TRUCK
  }

  holdFurnitureDrag(): void {
    const controls = this.controls
    const p = controls.getPosition(new THREE.Vector3(), false)
    const t = controls.getTarget(new THREE.Vector3(), false)
    controls.cancel()
    void controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, false)
    void controls.zoomTo(this.camera.zoom, false)
  }

  orbitFurnitureGesture(dx: number, dy: number, scale: number): void {
    const controls = this.controls
    const radians = 2 * Math.PI / Math.max(1, this.el.clientHeight)
    void controls.rotate(-dx * radians * 0.9, -dy * radians * 0.7, true)
    if (Math.abs(scale - 1) > 0.002) void controls.dollyTo(controls.distance / scale, true)
    if (!this.orbitDragged) { this.orbitDragged = true; this.onViewChange?.(null) }
  }

  constructor(camera: THREE.PerspectiveCamera, el: HTMLElement, ground: () => GroundFn, quality: Quality) {
    this.camera = camera
    this.el = el
    this.ground = ground
    void quality // navigation cost is flat across quality tiers; the arg is part of the engine-facing signature
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('lostpointercapture', this.onUp)
    el.addEventListener('wheel', this.onWheel, { passive: false, capture: true })
    el.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKey)
    window.addEventListener('blur', this.clearKeys)
    this.controls = new CameraControls(camera, el)
    this.controls.addEventListener('transitionstart', this.invalidate)
    this.controls.addEventListener('control', this.invalidate)
    this.controls.dollyToCursor = true
    this.controls.minZoom = 0.75
    this.controls.maxZoom = 2
    this.configureOrbitResponse('orbit')
    this.orbitFov = camera.fov
    const ring = new THREE.RingGeometry(0.16, 0.22, 40)
    ring.rotateX(-Math.PI / 2)
    this.markerMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })
    this.marker = new THREE.Mesh(ring, this.markerMat)
    this.marker.renderOrder = 10
  }

  private invalidate = (): void => { this.onInvalidate?.() }
  private clearKeys = (): void => { this.keys.clear() }

  clearWorld(): void {
    this.marker.removeFromParent()
    this.home = null
    this.spec = null
    this.spawnFurniture = []
    this.walkables = []
    this.pickables = []
    this.floorHits.length = 0
    this.pickHits.length = 0
  }

  setWorld(world: { home: BuiltHome; terrain: THREE.Mesh; spec: HomeSpec }): void {
    finishSlices(this.setWorldSlices(world))
  }

  *setWorldSlices(w: { home: BuiltHome; terrain: THREE.Mesh; spec: HomeSpec }): Generator<void> {
    const walkables = [...w.home.walkables, w.terrain]
    for (const { geometry } of walkables) {
      if (geometry.boundsTree || !geometry.getAttribute('position')?.count) continue
      yield
      if (!geometry.boundsTree) geometry.computeBoundsTree({ indirect: true })
    }
    this.home = w.home
    this.spec = w.spec
    this.spawnFurniture = []
    this.walkables = walkables
    this.floorSample.setScalar(NaN)
    this.pickables = [w.home.root, w.terrain]
    w.home.root.add(this.marker)
    exteriorBounds(w.home, this.exteriorBounds)
    const bounds = w.home.bounds
    this.homeSpan = Math.hypot(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z)
    const margin = Math.max(12, this.homeSpan * 0.35)
    this.lotBoundary.copy(bounds).expandByVector(this.vA.set(margin, 6, margin))
    for (const view of w.spec.views) {
      if (view.mode !== 'walk') this.lotBoundary.expandByPoint(this.vA.set(...view.target))
    }
    this.controls.setBoundary(this.lotBoundary)
    this.configureControls(this.mode)
    if (this.room !== null) {
      this.room = null
      this.onRoomChange?.(null)
    }
    if (this.mode === 'walk') this.updateRoom()
  }

  // ------------------------------------------------------------------------------------------
  // views & modes
  // ------------------------------------------------------------------------------------------

  setSpawnFurniture(furniture: readonly TourObstacle[], clearCurrent = false): void {
    this.spawnFurniture = furniture
    if (!clearCurrent || !this.home || this.tourActive || this.mode !== 'walk') return
    const eye = this.camera.position
    const floor = this.floorAt(eye.x, eye.z, eye.y - this.walkEyeHeight + 0.3)
    if (floor === null) return
    const clear = clearWalkSpawn(eye, floor, this.home, furniture)
    if (clear === eye) return
    eye.copy(clear)
    this.feet.copy(clear).y = floor
    this.walkTarget = null
    this.updateRoom(false)
  }

  fitView(view: ViewSpec): ViewSpec {
    return fitViewToAspect(view, this.camera.aspect, this.exteriorBounds)
  }

  /** Stations used to landscape the opening and named views across supported screen shapes. */
  exteriorCameraViews(home: BuiltHome, views: readonly ViewSpec[]): ViewSpec[] {
    const bounds = exteriorBounds(home, new THREE.Box3())
    return views.filter((view) => view.mode === 'orbit').flatMap((view) =>
      [view, ...[this.camera.aspect, 0.45].map((aspect) => fitViewToAspect(view, aspect, bounds))])
  }

  /** Save the rendered pose and navigation targets before an off-screen capture. */
  snapshot(): NavSnapshot {
    return {
      mode: this.mode, position: this.camera.position.clone(), rotation: this.camera.quaternion.clone(),
      fov: this.camera.fov, zoom: this.camera.zoom, orbitFov: this.orbitFov,
      orbitPosition: this.controls.getPosition(this.vA, false).clone(),
      orbitTarget: this.controls.getTarget(this.vA, false).clone(),
      orbitEndPosition: this.controls.getPosition(this.vA).clone(),
      orbitEndTarget: this.controls.getTarget(this.vA).clone(),
      feet: this.feet.clone(), walkEyeHeight: this.walkEyeHeight, lensShift: this.lensShift,
      yaw: this.yaw, pitch: this.pitch, vYaw: this.vYaw, vPitch: this.vPitch,
      touchLook: this.touchLook, desktopWalkLens: this.desktopWalkLens,
      walkTarget: this.walkTarget, walkFlight: this.walkFlight,
    }
  }

  restore(s: NavSnapshot): void {
    this.onInvalidate?.()
    this.controls.cancel()
    this.walkFlight = s.walkFlight
    this.walkTarget = s.walkTarget
    this.feet.copy(s.feet)
    this.walkEyeHeight = s.walkEyeHeight
    this.yaw = s.yaw; this.pitch = s.pitch
    this.vYaw = s.vYaw; this.vPitch = s.vPitch
    this.touchLook = s.touchLook
    this.desktopWalkLens = s.desktopWalkLens
    this.orbitFov = s.orbitFov
    this.configureControls(s.mode)
    const p = s.orbitPosition, t = s.orbitTarget
    void this.controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z)
    void this.controls.zoomTo(s.zoom)
    this.controls.update(0)
    const end = s.orbitEndPosition, target = s.orbitEndTarget
    void this.controls.setLookAt(end.x, end.y, end.z, target.x, target.y, target.z, true)
    this.controls.normalizeRotations()
    this.camera.position.copy(s.position)
    this.camera.quaternion.copy(s.rotation)
    this.camera.zoom = s.zoom
    this.camera.fov = s.fov
    this.camera.updateProjectionMatrix()
    this.setLensShift(s.lensShift)
    this.setModeRaw(s.mode)
    if (s.mode === 'walk') this.updateRoom(false)
  }

  jumpTo(view: ViewSpec, { immediate = false, fit = true } = {}): void {
    this.goToView(fit ? this.fitView(view) : view, 1.1, immediate || !!this.reducedMotion?.matches)
  }

  flyTo(view: ViewSpec, dur = 1.1): void {
    this.goToView(this.fitView(view), dur, dur <= 0 || !!this.reducedMotion?.matches)
  }

  startTour(): void {
    this.tourActive = true
    this.controls.cancel()
    this.controls.enabled = false
    this.walkFlight = this.walkTarget = null
    this.ptrs.clear()
    this.lastTap = null
    this.keys.clear()
    this.joy = { x: 0, y: 0 }
    this.markerMat.opacity = 0
    this.walkEyeHeight = EYE
    this.desktopWalkLens = false
    this.setLensShift(0)
    this.camera.zoom = 1
    this.camera.updateProjectionMatrix()
  }

  setTourPose(pose: TourPose): void {
    this.onInvalidate?.()
    this.camera.position.copy(pose.position)
    this.camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
    this.setFov(pose.fov)
    this.setLensShift(pose.lensShift ?? 0)
    this.setModeRaw(pose.mode)
    if (pose.mode === 'walk') {
      this.feet.copy(pose.position).y -= EYE
      this.updateRoom(false)
    }
  }

  endTour(): void {
    this.tourActive = false
    this.configureControls(this.mode)
  }

  private goToView(v: ViewSpec, duration: number, immediate: boolean): void {
    this.onInvalidate?.()
    const fromWalk = this.mode === 'walk' || this.walkFlight !== null
    this.walkFlight = null
    this.walkTarget = null
    this.desktopWalkLens = false
    this.ptrs.clear()
    this.lastTap = null
    this.controls.cancel()
    const authored = this.spec?.views.some((view) => view.id === v.id && view.mode === v.mode) ?? false
    if (v.mode !== 'plan' || !this.editingPlan) this.onViewChange?.(authored ? v.id : null)
    if (v.mode === 'walk') {
      this.startWalkFlight(v, duration, immediate, authored)
      return
    }
    this.walkEyeHeight = EYE
    this.setLensShift(0)

    if (!immediate) {
      // Start from the rendered pose, including any lift applied by the terrain clamp.
      const eye = this.camera.position
      const aim = fromWalk
        ? this.camera.getWorldDirection(this.vA).multiplyScalar(4).add(eye)
        : this.controls.getTarget(this.vA, false)
      void this.controls.setLookAt(eye.x, eye.y, eye.z, aim.x, aim.y, aim.z)
      void this.controls.zoomTo(this.camera.zoom)
      this.controls.update(0)
    }
    this.configureControls(v.mode)
    const p = this.vA.set(...v.pos)
    const t = this.vB.set(...v.target)
    if (this.home) this.lotBoundary.clampPoint(t, t)
    void this.controls.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, !immediate)
    this.controls.normalizeRotations()
    void this.controls.zoomTo(1, !immediate)
    this.orbitFov = v.fov ?? this.camera.fov
    if (immediate) {
      this.setFov(this.orbitFov)
      this.updateOrbitCamera(0)
    }
    this.setModeRaw(v.mode)
  }

  private startWalkFlight(view: ViewSpec, duration: number, immediate: boolean, authored: boolean): void {
    this.controls.enabled = false
    let toPos = new THREE.Vector3(...view.pos)
    const eyeHeight = view.eyeHeight ?? EYE
    const floor = this.floorAt(toPos.x, toPos.z, toPos.y - eyeHeight + 0.3)
    if (floor !== null) {
      toPos.y = floor + eyeHeight
      // LA listing stations are composed against their authored furniture. The free-walk
      // clearance radius would shift the camera by different amounts for each interior.
      const listing = authored && this.spec?.interiorStyles === 'la-rebuild' && view.lensShift !== undefined
      if (this.home && !listing) {
        const clear = clearWalkSpawn(toPos, floor, this.home, this.spawnFurniture)
        if (clear !== toPos) {
          const clearFloor = this.floorAt(clear.x, clear.z, floor + 0.25)
          if (clearFloor !== null && Math.abs(floor - clearFloor) < 0.25) {
            toPos = clear
            toPos.y = clearFloor + eyeHeight
          }
        }
      }
    }
    const dir = this.vA.set(...view.target).sub(toPos)
    const toYaw = Math.atan2(-dir.x, -dir.z)
    const toPitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z))
    const fromFov = this.camera.getEffectiveFOV()
    const toFov = view.fov ?? fromFov
    this.camera.zoom = 1
    this.camera.fov = fromFov
    this.camera.updateProjectionMatrix()
    if (immediate) {
      this.enterWalk(toPos, toYaw, toPitch, toFov, eyeHeight, view.lensShift ?? 0, authored)
      return
    }

    // YXZ angles keep the horizon level throughout the flight, including when interrupted.
    const from = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ')
    const yawDelta = Math.atan2(Math.sin(toYaw - from.y), Math.cos(toYaw - from.y))
    this.walkFlight = {
      elapsed: 0, duration, fromPos: this.camera.position.clone(), toPos,
      fromYaw: from.y, fromPitch: from.x, toYaw: from.y + yawDelta, toPitch, fromFov, toFov,
      fromShift: this.lensShift, toShift: view.lensShift ?? 0, eyeHeight, authored,
    }
  }

  private walkEyeHeight = EYE
  private lensShift = 0
  private viewportX = 0
  private viewportY = 0

  setViewportOffset(x: number, y: number): void {
    this.viewportX = x
    this.viewportY = y
    setWalkLensShift(this.camera, this.lensShift + y, x)
  }

  private setLensShift(shift: number): void {
    if (shift === this.lensShift) return
    this.lensShift = shift
    this.setViewportOffset(this.viewportX, this.viewportY)
  }

  private get freeWalkFov(): number {
    return this.camera.aspect < 0.8 ? 72 : 64
  }

  private leaveWalkStation(desktop: boolean): void {
    this.desktopWalkLens = desktop
    if (this.lensShift || this.walkEyeHeight !== EYE) {
      this.setLensShift(0)
      this.walkEyeHeight = EYE
      if (!desktop) this.setFov(walkViewFov(62, this.camera.aspect))
      this.onViewChange?.(null)
    }
  }

  private enterWalk(eye: THREE.Vector3, yaw: number, pitch: number, fov: number, height: number, shift: number, authored: boolean): void {
    this.walkEyeHeight = height
    this.feet.copy(eye).y -= height
    this.yaw = yaw
    this.pitch = pitch
    this.vYaw = this.vPitch = 0
    this.desktopWalkLens = false
    this.setFov(fov)
    this.setLensShift(shift)
    this.syncWalkCamera()
    this.setModeRaw('walk')
    this.updateRoom(false)
    if (!authored) this.selectRoomView(this.room)
  }

  private configureControls(mode: NavMode): void {
    const plan = mode === 'plan'
    const c = this.controls
    const aspect = this.camera.aspect || 1
    c.minDistance = plan ? Math.max(8, this.homeSpan * 0.3) : THREE.MathUtils.clamp(this.homeSpan * 0.1, 2.5, 6)
    c.maxDistance = Math.max(60, this.homeSpan * 3 / Math.min(1, aspect * 2))
    c.minPolarAngle = 0.05
    // Some authored downhill views look slightly uphill. The local terrain still sets the height floor.
    c.maxPolarAngle = 1.66
    c.mouseButtons.left = plan ? ACTION.SCREEN_PAN : ACTION.ROTATE
    c.mouseButtons.right = plan ? ACTION.SCREEN_PAN : ACTION.TRUCK
    c.touches.one = plan ? ACTION.TOUCH_SCREEN_PAN : ACTION.TOUCH_ROTATE
    // v3.1.2 handles this action in its touch handler but omits it from the binding type.
    c.touches.two = plan ? ACTION.TOUCH_DOLLY_SCREEN_PAN as typeof c.touches.two
      : this.furnitureGestures ? ACTION.TOUCH_DOLLY_ROTATE : ACTION.TOUCH_DOLLY_TRUCK
    c.touches.three = ACTION.NONE
    c.enabled = mode !== 'walk' && !this.walkFlight
    this.configureOrbitResponse(mode)
  }

  private configureOrbitResponse(mode: NavMode): void {
    const desktop = mode === 'orbit' && !this.orbitTouch
    const c = this.controls
    c.smoothTime = desktop ? 0.24 : 0.3
    c.draggingSmoothTime = desktop ? 0.11 : 0.12
    c.restThreshold = desktop ? 0.001 : 0.01
    c.dollySpeed = desktop ? 0.85 : 1
    c.azimuthRotateSpeed = desktop ? 0.76 : 0.9
    c.polarRotateSpeed = desktop ? 0.76 : 0.7
  }

  private interruptOrbit(): void {
    const c = this.controls
    if (!c.active && this.camera.fov === this.orbitFov) return
    const p = this.camera.position
    const t = c.getTarget(this.vA, false)
    void c.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z)
    void c.zoomTo(this.camera.zoom)
    c.stop()
    this.orbitFov = this.camera.fov
  }

  setMode(m: NavMode, immediate = false): void {
    this.onInvalidate?.()
    if (m === this.mode && !this.walkFlight) return
    const view = this.spec?.views.find((v) => v.mode === m)
    if (view) { this.jumpTo(view, { immediate }); return }
    if (m === 'plan' && this.home) {
      const b = this.home.bounds
      const c = b.getCenter(this.vA)
      const sizeX = b.max.x - b.min.x, sizeZ = b.max.z - b.min.z
      const aspect = this.camera.aspect || 1.6
      // On tall screens, put the long dimension of the plan along the screen height.
      const portrait = aspect < 1 && sizeX > sizeZ
      const across = portrait ? sizeZ : sizeX, along = portrait ? sizeX : sizeZ
      const fov = 40
      const t = Math.tan(THREE.MathUtils.degToRad(fov / 2))
      // Leave vertical space for the home card and view dock.
      const usableHeight = aspect < 1 ? 0.68 : 0.76
      const dist = Math.max(along / usableHeight, across / (aspect * 0.87)) / (2 * t) + 3
      const tilt = 0.18
      const offset = Math.sin(tilt) * dist
      const y = b.min.y + 1
      this.jumpTo({
        id: 'plan', name: 'Plan', mode: 'plan', fov, target: [c.x, y, c.z],
        pos: [c.x + (portrait ? offset : 0), y + Math.cos(tilt) * dist, c.z + (portrait ? 0 : offset)],
      }, { immediate })
      return
    }
    this.walkFlight = null
    this.onViewChange?.(null)
    this.configureControls(m)
    this.setModeRaw(m)
  }

  private setModeRaw(m: NavMode): void {
    if (m === this.mode) return
    this.mode = m
    if (m !== 'walk' && this.room !== null) {
      this.room = null
      this.onRoomChange?.(null)
    }
    this.onModeChange?.(m)
  }

  // ------------------------------------------------------------------------------------------
  // per-frame
  // ------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.tourActive) return
    const a = this.walkFlight
    if (a) {
      a.elapsed += dt
      const t = Math.min(1, a.elapsed / a.duration)
      const k = t * t * (3 - 2 * t)
      const yaw = THREE.MathUtils.lerp(a.fromYaw, a.toYaw, k)
      const pitch = THREE.MathUtils.lerp(a.fromPitch, a.toPitch, k)
      const fov = THREE.MathUtils.lerp(a.fromFov, a.toFov, k)
      this.camera.position.lerpVectors(a.fromPos, a.toPos, k)
      this.camera.rotation.set(pitch, yaw, 0, 'YXZ')
      this.setFov(fov)
      this.setLensShift(THREE.MathUtils.lerp(a.fromShift, a.toShift, k))
      if (t === 1) {
        this.walkFlight = null
        this.enterWalk(a.toPos, a.toYaw, a.toPitch, a.toFov, a.eyeHeight, a.toShift, a.authored)
      }
    } else if (this.mode === 'walk') {
      this.updateWalk(dt)
      this.syncWalkCamera()
      if (!this.feet.equals(this.roomSample)) this.updateRoom()
    } else if (this.home) {
      this.updateOrbitKeys(dt)
      const fov = this.camera.fov
      const desktop = this.mode === 'orbit' && !this.orbitTouch
      this.setFov(Math.abs(fov - this.orbitFov) < (desktop ? 0.015 : 0.001)
        ? this.orbitFov
        : THREE.MathUtils.damp(fov, this.orbitFov, desktop ? 10 : 12, dt))
      this.updateOrbitCamera(dt)
    }
    this.markerMat.opacity = Math.max(0, this.markerMat.opacity - dt * 1.2)
  }

  private setFov(fov: number): void {
    if (fov === this.camera.fov) return
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
  }

  private updateOrbitCamera(dt: number): void {
    this.controls.update(dt)
    const eye = this.camera.position
    const groundY = this.ground()(eye.x, eye.z) + GROUND_CLEARANCE
    if (eye.y < groundY) {
      // Keep the correction out of the damping state so the camera can settle against a hillside.
      eye.y = groundY
      this.camera.lookAt(this.controls.getTarget(this.vA, false))
    }
  }

  private updateOrbitKeys(dt: number): void {
    if (!this.keys.size) return
    const k = this.keys
    const left = Number(k.has('ArrowLeft') || k.has('KeyA'))
    const right = Number(k.has('ArrowRight') || k.has('KeyD'))
    const up = Number(k.has('ArrowUp') || k.has('KeyW'))
    const down = Number(k.has('ArrowDown') || k.has('KeyS'))
    const c = this.controls
    if (this.mode === 'plan') {
      if (left !== right) void c.truck((right - left) * c.distance * dt * 0.5, 0)
      if (up !== down) void c.dollyTo(c.distance * Math.exp((down - up) * dt * 0.9))
      return
    }
    if (left !== right) void c.rotate((left - right) * dt * 0.9, 0, true)
    if (up !== down) void c.dollyTo(c.distance * (1 - (up - down) * dt * 0.8), true)
  }

  private readonly floorSample = new THREE.Vector3(NaN, NaN, NaN)
  private readonly roomSample = new THREE.Vector3(NaN, NaN, NaN)

  private updateWalk(dt: number): void {
    if (this.touchLook || !this.ptrs.size) {
      const damp = this.touchLook ? Math.pow(0.0005, dt) : Math.exp(-dt * 8)
      this.yaw += this.vYaw * dt
      this.pitch += this.vPitch * dt
      this.vYaw *= damp; this.vPitch *= damp
    }
    let fx = 0, fz = 0
    const k = this.keys
    if (k.has('KeyW') || k.has('ArrowUp')) fz += 1
    if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1
    if (k.has('KeyA')) fx -= 1
    if (k.has('KeyD')) fx += 1
    if (k.has('ArrowLeft')) this.yaw += dt * 1.6
    if (k.has('ArrowRight')) this.yaw -= dt * 1.6
    if (k.has('KeyQ')) this.pitch += dt
    if (k.has('KeyE')) this.pitch -= dt
    const desktopKeys = MOVE_KEYS.some((code) => k.has(code)) || WALK_LOOK_KEYS.some((code) => k.has(code))
    const pitchLimit = this.touchLook && !desktopKeys ? 1.35 : 1.45
    this.pitch = THREE.MathUtils.clamp(this.pitch, -pitchLimit, pitchLimit)
    if (desktopKeys) this.leaveWalkStation(true)
    fx += this.joy.x; fz += this.joy.y
    if (!desktopKeys && (fx || fz)) this.leaveWalkStation(false)
    const speed = desktopKeys ? (SHIFT_KEYS.some((code) => k.has(code)) ? 3.2 : 1.5) : 1.7
    const fwd = this.vFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const right = this.vRight.set(-fwd.z, 0, fwd.x)
    const move = this.vMove.set(0, 0, 0)
    if (fx || fz) {
      this.walkTarget = null
      move.addScaledVector(fwd, fz).addScaledVector(right, fx)
      if (!desktopKeys && move.lengthSq() > 1) move.normalize()
      move.multiplyScalar(speed * dt)
    } else if (this.walkTarget) {
      const { point, waypoints, desktop } = this.walkTarget
      move.copy(point).sub(this.feet)
      move.y = 0
      const dist = move.length()
      if (dist < 0.05) {
        const [next, ...remaining] = waypoints
        this.walkTarget = next ? { point: next, waypoints: remaining, desktop } : null
        move.set(0, 0, 0)
      } else {
        const speed = desktop ? Math.max(0.9, dist * 2.2) : 2.6 * Math.min(1, dist * 2 + 0.3)
        const v = Math.min(dist, (desktop && this.spec ? Math.min(3.2, speed) : speed) * dt)
        move.multiplyScalar(v / dist)
      }
    }
    if (move.lengthSq() > 0) {
      const x = this.feet.x, z = this.feet.z
      this.tryMove(move, this.walkTarget?.desktop)
      if (this.walkTarget && this.feet.x === x && this.feet.z === z) this.walkTarget = null
    }
    // settle on the floor
    if (!this.feet.equals(this.floorSample)) {
      this.floorSample.copy(this.feet)
      const fy = this.floorAt(this.feet.x, this.feet.z, this.feet.y + STEP)
      if (fy !== null) {
        const dy = fy - this.feet.y
        if (Math.abs(dy) > 1e-5) this.feet.y += dy * Math.min(1, dt * 12)
        else this.floorSample.y = this.feet.y = fy
      }
    }
    if (this.desktopWalkLens) {
      const fov = this.camera.fov, target = this.freeWalkFov
      this.setFov(Math.abs(fov - target) <= 0.1 ? target : THREE.MathUtils.lerp(fov, target, Math.min(1, dt * 4)))
    }
  }

  private tryMove(move: THREE.Vector3, desktop = false): void {
    const steps = desktop ? Math.max(1, Math.ceil(move.length() / 0.15)) : 1
    move.divideScalar(steps)
    for (let step = 0; step < steps; step++) {
      if (!this.walkStep(move)) break
    }
  }

  private walkStep(move: THREE.Vector3): boolean {
    const next = this.vNext.copy(this.feet).add(move)
    // floor check: no climbing walls or falling off decks too abruptly
    const fy = this.floorAt(next.x, next.z, this.feet.y + STEP)
    if (fy === null || fy > this.feet.y + STEP) { this.walkTarget = null; return false }
    this.collide(next)
    const dx = next.x - this.feet.x, dz = next.z - this.feet.z
    this.feet.x = next.x; this.feet.z = next.z
    const moved = Math.hypot(dx, dz) >= move.length() * 0.2
    if (!moved) this.walkTarget = null
    return moved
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
      // Walk entry can resolve its landing while Plan still hides the destination level.
      if (!isVisible(m) && !(this.mode === 'plan' && m.userData.planLevel)) continue
      hits.length = 0
      this.raycaster.intersectObject(m, false, hits)
      if (hits.length && (best === null || hits[0].point.y > best)) best = hits[0].point.y
    }
    if (best === null) return this.ground()(x, z)
    return best
  }

  private updateRoom(selectView = true): void {
    this.roomSample.copy(this.feet)
    let room: RoomInfo | null = null
    for (const candidate of this.home?.rooms ?? []) {
      if (Math.abs(candidate.floorY - this.feet.y) < 0.6 && pointInPoly(this.feet.x, this.feet.z, candidate.poly)) {
        room = candidate
        break
      }
    }
    if (room === this.room) return
    this.room = room
    this.onRoomChange?.(room?.name ?? null)
    if (selectView) this.selectRoomView(room)
  }

  private selectRoomView(room: RoomInfo | null): void {
    if (!room || !this.spec) { this.onViewChange?.(null); return }
    let match: string | null = null
    let nearest = Infinity
    for (const view of this.spec.views) {
      if (view.mode !== 'walk') continue
      if (view.id === room.id) { match = view.id; break }
      const [x, y, z] = view.pos
      if (Math.abs(y - EYE - room.floorY) >= 0.6 || !pointInPoly(x, z, room.poly)) continue
      const distance = Math.hypot(x - this.feet.x, z - this.feet.z)
      if (distance < nearest) { match = view.id; nearest = distance }
    }
    this.onViewChange?.(match)
  }

  private syncWalkCamera(): void {
    this.camera.position.set(this.feet.x, this.feet.y + this.walkEyeHeight, this.feet.z)
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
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
    if (this.walkFlight || this.tourActive) return
    if (this.ptrs.size === 0) this.orbitDragged = false
    this.el.setPointerCapture?.(e.pointerId)
    const touch = e.pointerType === 'touch'
    this.ptrs.set(e.pointerId, {
      x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, moved: false,
      touch, skipTap: !touch && e.shiftKey && this.mode !== 'plan',
    })
    if (this.mode === 'orbit') {
      this.orbitTouch = touch
      this.configureOrbitResponse('orbit')
      if (!touch) this.interruptOrbit()
      this.controls.mouseButtons.left = e.shiftKey ? ACTION.TRUCK : ACTION.ROTATE
    } else if (this.mode === 'walk' && !touch) {
      this.touchLook = false
      this.vYaw = this.vPitch = 0
    }
    if (this.ptrs.size > 1) {
      for (const p of this.ptrs.values()) p.moved = true
      this.lastTap = null
    }
    if (this.ptrs.size === 2 && this.readPair()) {
      const a = this.p0!, b = this.p1!
      this.lastPinch = Math.hypot(a.x - b.x, a.y - b.y)
      this.lastCX = (a.x + b.x) * 0.5
    }
  }

  private onMove = (e: PointerEvent): void => {
    const p = this.ptrs.get(e.pointerId)
    if (!p) return
    this.onInvalidate?.()
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    p.x = e.clientX; p.y = e.clientY
    const displacement = Math.hypot(p.x - p.sx, p.y - p.sy)
    const dragged = p.touch || this.mode === 'plan' ? displacement > 7 : displacement >= 8
    if (dragged) p.moved = true
    if (this.mode === 'orbit') {
      if (dragged && !this.orbitDragged) {
        this.orbitDragged = true
        this.onViewChange?.(null)
      }
      if (this.ptrs.size === 1 && dragged && e.buttons === 1 && !e.shiftKey) this.onGesture?.('orbit')
      if (this.ptrs.size === 2 && this.readPair()) {
        const a = this.p0!, b = this.p1!
        if (Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - this.lastPinch) > 7) this.onGesture?.('zoom')
      }
      return
    }
    // The floating stick claims movement while keeping this pointer's tap tracking.
    if (this.mode !== 'walk' || e.defaultPrevented) return
    if (dragged || this.ptrs.size === 2) this.leaveWalkStation(!p.touch)
    if (this.ptrs.size === 1) {
      // drag to look: grab-the-world feel; vertical drag looks up/down
      if (!dx && !dy && !p.touch) return
      this.touchLook = p.touch
      const k = THREE.MathUtils.degToRad(this.camera.fov) * 1.15 / (this.el.clientHeight || 800)
      const limit = p.touch ? 1.35 : 1.45
      const releaseSpeed = p.touch ? 0.25 / 0.016 : 21
      this.yaw += dx * k
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -limit, limit)
      this.vYaw = dx * k * releaseSpeed
      this.vPitch = dy * k * releaseSpeed
    } else if (this.ptrs.size === 2 && this.readPair()) {
      const a = this.p0!, b = this.p1!
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const cx = (a.x + b.x) * 0.5
      const scale = this.lastPinch > 0 ? dist / this.lastPinch : 1
      // pinch = step forward/back, two-finger drag = turn
      this.vFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
      this.tryMove(this.vFwd.multiplyScalar((scale - 1) * 4))
      this.yaw += (cx - this.lastCX) * 0.004
      this.lastPinch = dist
      this.lastCX = cx
    }
  }

  private onUp = (e: PointerEvent): void => {
    const p = this.ptrs.get(e.pointerId)
    this.ptrs.delete(e.pointerId)
    if (!p) return
    if (e.type === 'pointerup' && e.button === 0 && !p.moved && this.ptrs.size === 0) {
      const duration = e.timeStamp - p.t
      const painted = this.mode !== 'plan' && this.onWallPress?.(e.clientX, e.clientY, duration >= 500)
      const desktop = !p.touch && this.mode !== 'plan'
      const atStart = !desktop || Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8
      if (!painted && !this.interceptTap?.(e.clientX, e.clientY) && !p.skipTap &&
          atStart && duration < (desktop ? 320 : 350) && !this.onUnclaimedTap?.()) {
        this.onTap(e.clientX, e.clientY, desktop)
        return
      }
    }
    if (!p.touch && e.type === 'pointercancel') this.vYaw = this.vPitch = 0
    this.lastTap = null
    this.invalidate()
  }

  private onWheel = (e: WheelEvent): void => {
    if (this.tourActive) return
    this.invalidate()
    if (this.walkFlight || !e.deltaY) return
    if (this.mode === 'walk') {
      e.preventDefault()
      this.leaveWalkStation(true)
      const d = THREE.MathUtils.clamp(e.deltaY / 100, -1, 1)
      this.vFwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
      this.tryMove(this.vFwd.multiplyScalar(d * 0.6), true)
    } else if (this.mode === 'orbit') {
      this.orbitTouch = false
      this.configureOrbitResponse('orbit')
      const now = performance.now()
      if (now - this.lastOrbitWheel > 140) this.interruptOrbit()
      this.lastOrbitWheel = now
      this.lastTap = null
      this.onGesture?.('zoom')
      if (!e.ctrlKey) return
      // CameraControls interprets control-wheel as a lens zoom. A trackpad
      // pinch moves the camera and trucks toward the cursor instead.
      e.preventDefault()
      e.stopImmediatePropagation()
      const rect = this.el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const c = this.controls
      const from = c.distance
      const distance = THREE.MathUtils.clamp(from * Math.exp(e.deltaY * 0.012), c.minDistance, c.maxDistance)
      const height = 2 * (from - distance) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)
      const x = (e.clientX - rect.left) / rect.width - 0.5
      const y = (e.clientY - rect.top) / rect.height - 0.5
      void c.truck(x * height * this.camera.aspect, y * height, true)
      void c.dollyTo(distance, true)
    }
  }

  private onKey = (e: KeyboardEvent): void => {
    if (e.type === 'keyup') { this.keys.delete(e.code); return }
    if (this.tourActive || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || this.el.closest('[inert]')) return
    if (e.target instanceof Element && e.target.closest('input, select, textarea, [contenteditable]')) return
    if (SHIFT_KEYS.includes(e.code)) {
      this.keys.add(e.code)
      return
    }
    if (!MOVE_KEYS.includes(e.code) && !(this.mode === 'walk' && WALK_LOOK_KEYS.includes(e.code))) return
    e.preventDefault()
    this.keys.add(e.code)
    if (this.mode === 'orbit' && !this.walkFlight) {
      this.orbitTouch = false
      this.configureOrbitResponse('orbit')
      if (!e.repeat) this.interruptOrbit()
    }
    this.invalidate()
  }

  private onContextMenu = (e: Event): void => { e.preventDefault() }

  /** raycast the scene under a screen point */
  pick(cx: number, cy: number, furniture: THREE.Object3D | null = null, foreground?: THREE.Object3D, far = 400): THREE.Intersection | null {
    const r = this.el.getBoundingClientRect()
    if (!r.width || !r.height || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null
    const camera = this.camera
    camera.updateMatrixWorld()
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(this.ndc, camera)
    this.raycaster.far = far
    this.raycaster.firstHitOnly = false
    const hits = this.pickHits
    hits.length = 0
    let objects = this.pickables
    if (furniture) objects = [...objects, furniture]
    if (foreground?.visible) objects = [...objects, foreground]
    for (const root of objects) root.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || mesh === this.marker || mesh.userData.matKey === 'glass' || (furniture && mesh.userData.rasterOnly)) return
      preparePickBounds(mesh, this.raycaster.ray)
      this.raycaster.intersectObject(mesh, false, hits)
    })
    hits.sort((a, b) => a.distance - b.distance)
    for (const h of hits) {
      const o = h.object as THREE.Mesh
      if (!isVisible(o)) continue
      const material = Array.isArray(o.material) ? o.material[h.face?.materialIndex ?? 0] : o.material
      if (foreground && material?.transparent && !material.depthWrite) continue
      if (material?.clippingPlanes?.some((plane) => plane.distanceToPoint(h.point) < 0)) continue
      return h
    }
    return null
  }

  private onTap(cx: number, cy: number, desktop: boolean): void {
    if (this.mode === 'plan' && this.editingPlan) return
    if (this.mode === 'orbit') {
      if (desktop) return
      const now = performance.now()
      const last = this.lastTap
      if (!last || now - last.time >= 320 || Math.hypot(cx - last.x, cy - last.y) > 24) {
        this.lastTap = { x: cx, y: cy, time: now }
        return
      }
      this.lastTap = null
      const hit = this.pick(cx, cy)
      if (!hit) return
      const { x, y, z } = hit.point
      void this.controls.moveTo(x, y, z, !this.reducedMotion?.matches)
      void this.controls.dollyTo(Math.max(4, this.controls.distance * 0.6), !this.reducedMotion?.matches)
      return
    }
    const hit = this.pick(cx, cy)
    if (!hit) return
    const n = hit.face
      ? this.vA.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
      : this.vA.set(0, 1, 0)
    const floorLike = n.y > 0.7
    if (this.mode === 'walk') {
      if (!desktop && !floorLike) return
      const point = hit.point.clone()
      if (desktop) {
        this.leaveWalkStation(true)
        if (n.y < 0.6) {
          const offset = this.vA.subVectors(this.feet, point)
          offset.y = 0
          point.addScaledVector(offset.normalize(), 0.55)
        }
      }
      const route = desktop ? this.walkRoute(point) : []
      this.walkTarget = { point: route[0] ?? point, waypoints: route.slice(1), desktop }
      this.showMarker(hit.point)
      this.onGesture?.('walk')
      return
    }
    if (floorLike) {
      // tap a room in plan view: walk into it, looking across the room
      const p = hit.point
      const room = this.home?.rooms.find((r) => r.level === hit.object.userData.planLevel && pointInPoly(p.x, p.z, r.poly))
      if (room && this.onPlanRoomTap) { this.onPlanRoomTap(room); return }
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
    }
  }

  private walkRoute(to: THREE.Vector3): THREE.Vector3[] {
    if (!this.spec || this.spec.levels.length < 2) return []
    const levels = [...this.spec.levels].sort((a, b) => a.elevation - b.elevation)
    const start = levels.findIndex((level) => Math.abs(level.elevation - this.feet.y) < 0.6)
    const end = levels.findIndex((level) => Math.abs(level.elevation - to.y) < 0.6)
    if (start < 0 || end < 0 || Math.abs(start - end) !== 1) return []
    const lower = levels[Math.min(start, end)], upper = levels[Math.max(start, end)]
    let best: THREE.Vector3[] = []
    let bestDistance = Infinity
    for (const stair of lower.stairs ?? []) {
      const dx = stair.to[0] - stair.from[0], dz = stair.to[1] - stair.from[1]
      const length = Math.hypot(dx, dz)
      if (!length) continue
      const x = this.feet.x - stair.from[0], z = this.feet.z - stair.from[1]
      const along = (x * dx + z * dz) / length
      if (along > 0 && along < length && Math.abs(x * dz - z * dx) / length < stair.width / 2) return []
      const bottom = new THREE.Vector3(stair.from[0] - dx / length * 0.35, lower.elevation, stair.from[1] - dz / length * 0.35)
      const top = new THREE.Vector3(stair.to[0] + dx / length * 0.35, upper.elevation, stair.to[1] + dz / length * 0.35)
      const [entry, exit] = start < end ? [bottom, top] : [top, bottom]
      const distance = this.feet.distanceTo(entry) + to.distanceTo(exit)
      if (distance < bestDistance) {
        best = [entry, exit, to]
        bestDistance = distance
      }
    }
    return best
  }

  private showMarker(p: THREE.Vector3): void {
    this.marker.position.set(p.x, p.y + 0.02, p.z)
    this.markerMat.opacity = 0.9
    this.onInvalidate?.()
  }

  get position(): THREE.Vector3 { return this.mode === 'walk' ? this.feet.clone() : this.controls.getTarget(new THREE.Vector3(), false) }

  dispose(): void {
    this.controls.dispose()
    this.marker.geometry.dispose()
    this.markerMat.dispose()
    this.el.removeEventListener('pointerdown', this.onDown)
    this.el.removeEventListener('pointermove', this.onMove)
    this.el.removeEventListener('pointerup', this.onUp)
    this.el.removeEventListener('pointercancel', this.onUp)
    this.el.removeEventListener('lostpointercapture', this.onUp)
    this.el.removeEventListener('wheel', this.onWheel, true)
    this.el.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKey)
    window.removeEventListener('blur', this.clearKeys)
  }
}

function isVisible(o: THREE.Object3D): boolean {
  let n: THREE.Object3D | null = o
  while (n) { if (!n.visible) return false; n = n.parent }
  return true
}
