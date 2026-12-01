import { MathUtils, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'
import type { BuiltHome } from '../builder/buildHome'
import { pointInPoly } from '../builder/geo'
import type { ViewSpec } from '../model/spec'
import type { TourObstacle } from './tourPath'

const PAD = 0.6

export function walkViewFov(fov: number, aspect: number): number {
  return aspect >= 1.25 ? fov : Math.min(78, fov * Math.pow(1.25 / aspect, 0.42))
}

export function fitWalkView(view: ViewSpec, aspect: number): ViewSpec {
  if (aspect > 0 && aspect < 1 && view.portrait) {
    const { horizontalFov, ...pose } = view.portrait
    const fov = horizontalFov === undefined ? pose.fov ?? view.fov
      : Math.min(100, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(horizontalFov / 2)) / aspect)))
    return { ...view, ...pose, fov }
  }
  if (view.eyeHeight !== undefined || view.lensShift !== undefined) return view
  return { ...view, fov: walkViewFov(view.fov ?? 50, aspect) }
}

export function setWalkLensShift(camera: PerspectiveCamera, shift = 0, horizontal = 0): void {
  if (shift || horizontal) camera.setViewOffset(camera.aspect, 1, horizontal * camera.aspect, shift, camera.aspect, 1)
  else if (camera.view?.enabled) camera.clearViewOffset()
}

/** Find clear floor near an authored walk camera that starts too close to furniture. */
export function clearWalkSpawn(
  eye: Vector3,
  floor: number,
  home: Pick<BuiltHome, 'rooms' | 'colliders'>,
  furniture: readonly TourObstacle[],
): Vector3 {
  // Include seats and tables in the lower frustum. Exclude rugs and overhead fixtures.
  const blockers = furniture.filter(({ baseY, bounds }) =>
    baseY + bounds.max.y > floor + 0.55 && baseY + bounds.min.y < eye.y + 0.15)
  const local = new Vector3()
  const hitsFurniture = (p: Vector3): boolean => blockers.some(({ inverse, bounds: { min, max } }) => {
    local.copy(p).applyMatrix4(inverse)
    return local.x > min.x - PAD && local.x < max.x + PAD && local.z > min.z - PAD && local.z < max.z + PAD
  })
  if (!hitsFurniture(eye)) return eye

  const rooms = home.rooms.filter((room) => Math.abs(room.floorY - floor) < 0.3)
  const room = rooms.find((r) => pointInPoly(eye.x, eye.z, r.poly))
  const walls = home.colliders.filter(({ y0, y1 }) => eye.y > y0 && eye.y < y1)
  const candidate = eye.clone()
  for (let radius = 0.1; radius <= 1.5; radius += 0.1) {
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12
      candidate.set(eye.x + radius * Math.cos(angle), eye.y, eye.z + radius * Math.sin(angle))
      if (room && !pointInPoly(candidate.x, candidate.z, room.poly)) continue
      if (!room && rooms.some((r) => pointInPoly(candidate.x, candidate.z, r.poly))) continue
      if (walls.some(({ a, b, r }) => {
        const dx = b[0] - a[0], dz = b[1] - a[1]
        const along = ((candidate.x - a[0]) * dx + (candidate.z - a[1]) * dz) / (dx * dx + dz * dz || 1)
        const t = Math.max(0, Math.min(1, along))
        return Math.hypot(candidate.x - a[0] - t * dx, candidate.z - a[1] - t * dz) < r + 0.25
      })) continue
      if (!hitsFurniture(candidate)) return candidate
    }
  }
  return eye
}
