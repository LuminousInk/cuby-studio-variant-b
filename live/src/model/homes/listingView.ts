import type { ViewSpec } from '../spec'

type Station = [x: number, z: number, aimX: number, aimZ: number, fov: number, lensShift: number, aimDrop?: number]

export function listingView(
  id: string, name: string, elevation: number, landscape: Station, portrait: Station, eyeHeight = 1.32,
): ViewSpec {
  const y = elevation + eyeHeight
  const pose = ([x, z, aimX, aimZ, , lensShift, aimDrop = 0]: Station): Pick<ViewSpec, 'pos' | 'target' | 'lensShift'> => ({
    pos: [x, y, z],
    target: [aimX, y - aimDrop, aimZ],
    lensShift,
  })
  return {
    id, name, mode: 'walk', eyeHeight, ...pose(landscape), fov: landscape[4],
    portrait: { ...pose(portrait), horizontalFov: portrait[4] },
  }
}
