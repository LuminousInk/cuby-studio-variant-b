import CameraControls from 'camera-controls'
import { Box3, OrthographicCamera, Vector3 } from 'three'

export const PROJECTION_MODES = ['top', 'front', 'side', 'ortho'] as const
export type ProjectionMode = typeof PROJECTION_MODES[number]

export function isProjectionMode(value: unknown): value is ProjectionMode {
  return typeof value === 'string' && PROJECTION_MODES.some((mode) => mode === value)
}

export function projectionFrame(bounds: Box3, mode: ProjectionMode, aspect: number, front: 1 | -1 = 1) {
  const target = bounds.getCenter(new Vector3())
  const size = bounds.getSize(new Vector3())
  const portraitTop = mode === 'top' && aspect < 1 && size.x > size.z
  const direction = new Vector3()
  const up = new Vector3(0, 1, 0)
  switch (mode) {
    case 'top': direction.set(0, 1, 0); up.set(portraitTop ? 1 : 0, 0, portraitTop ? 0 : -1); break
    case 'front': direction.set(0, 0, front); break
    case 'side': direction.set(1, 0, 0); break
    case 'ortho': direction.set(1, 0.86, front).normalize(); break
  }
  const right = new Vector3().crossVectors(up, direction).normalize()
  const vertical = new Vector3().crossVectors(direction, right)
  const projected = (axis: Vector3) => Math.abs(axis.x) * size.x + Math.abs(axis.y) * size.y + Math.abs(axis.z) * size.z
  const halfHeight = Math.max(1, projected(vertical) / (aspect < 1 ? 1.24 : 1.45), projected(right) / (1.72 * aspect))
  const distance = Math.max(4, projected(direction) * 0.5 + 3)
  const axes = mode === 'top' ? (portraitTop ? ['Z', 'X'] : ['X', '−Z'])
    : mode === 'front' ? [front === 1 ? 'X' : '−X', 'Y'] : mode === 'side' ? ['−Z', 'Y'] : ['X', 'Y', 'Z']
  return {
    target, position: target.clone().addScaledVector(direction, distance), up, halfHeight,
    near: 0.05, far: distance + Math.max(10, projected(direction) * 0.5 + 4), axes,
  }
}

export function fitOrthographicCamera(camera: OrthographicCamera, frame: ReturnType<typeof projectionFrame>, aspect: number): void {
  camera.left = -frame.halfHeight * aspect
  camera.right = frame.halfHeight * aspect
  camera.top = frame.halfHeight
  camera.bottom = -frame.halfHeight
  camera.near = frame.near
  camera.far = frame.far
  camera.updateProjectionMatrix()
}

interface Pose {
  camera: OrthographicCamera
  target: Vector3
  axes: string[]
}

const { ACTION } = CameraControls

/** Owns only the parallel camera. The established walk and orbit controls keep their poses. */
export class ProjectionControls {
  private readonly poses = new Map<ProjectionMode, Pose>()
  private controls: CameraControls | null = null
  mode: ProjectionMode | null = null
  moving = false
  get camera(): OrthographicCamera | undefined { return this.mode ? this.poses.get(this.mode)?.camera : undefined }
  get axes(): string[] { return this.mode ? this.poses.get(this.mode)?.axes ?? [] : [] }

  constructor(private readonly canvas: HTMLCanvasElement, private readonly invalidate: () => void) {}

  setMode(mode: ProjectionMode | null, bounds: Box3, aspect: number, front: 1 | -1): void {
    if (this.mode === mode) return
    if (this.controls && this.mode) {
      this.controls.getTarget(this.poses.get(this.mode)!.target)
      this.controls.dispose()
      this.controls = null
    }
    this.mode = mode
    if (!mode) return

    const frame = projectionFrame(bounds, mode, aspect, front)
    let pose = this.poses.get(mode)
    if (!pose) {
      const camera = new OrthographicCamera()
      camera.up.copy(frame.up)
      camera.position.copy(frame.position)
      camera.lookAt(frame.target)
      pose = { camera, target: frame.target, axes: frame.axes }
      this.poses.set(mode, pose)
    }
    this.resize(bounds, aspect, front)
    const controls = this.controls = new CameraControls(pose.camera, this.canvas)
    controls.mouseButtons.left = ACTION.SCREEN_PAN
    controls.mouseButtons.right = ACTION.SCREEN_PAN
    controls.mouseButtons.wheel = ACTION.ZOOM
    controls.touches.one = ACTION.TOUCH_SCREEN_PAN
    controls.touches.two = ACTION.TOUCH_ZOOM_TRUCK
    controls.minZoom = 0.55
    controls.maxZoom = 5
    controls.dollyToCursor = true
    controls.smoothTime = 0.16
    controls.addEventListener('control', this.invalidate)
    controls.addEventListener('transitionstart', this.invalidate)
    const { position } = pose.camera, { target } = pose
    void controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z)
    controls.update(0)
  }

  resize(bounds: Box3, aspect: number, front: 1 | -1): void {
    if (!this.mode || !this.camera) return
    const frame = projectionFrame(bounds, this.mode, aspect, front)
    if (this.mode === 'top' && !frame.up.equals(this.camera.up)) {
      const size = bounds.getSize(new Vector3())
      const rotated = this.camera.up.x !== 0
      const vertical = rotated ? size.x : size.z, horizontal = rotated ? size.z : size.x
      frame.halfHeight = Math.max(1, vertical / (aspect < 1 ? 1.24 : 1.45), horizontal / (1.72 * aspect))
    }
    fitOrthographicCamera(this.camera, frame, aspect)
  }

  update(dt: number): void { this.moving = this.controls?.update(dt) ?? false }

  clear(): void {
    this.controls?.dispose()
    this.controls = null
    this.mode = null
    this.poses.clear()
  }
}
