import type { ViewSpec } from '../spec'

type Station = [x: number, z: number, aimX: number, aimZ: number, fov: number, lensShift: number, aimDrop?: number]

export function listingView(
  id: string, name: string, elevation: number, landscape: Station, portrait: Station,
  eyeHeight = 1.32, portraitEyeHeight = eyeHeight,
): ViewSpec {
  const pose = ([x, z, aimX, aimZ, , lensShift, aimDrop = 0]: Station, height: number): Pick<ViewSpec, 'pos' | 'target' | 'lensShift'> => ({
    pos: [x, elevation + height, z],
    target: [aimX, elevation + height - aimDrop, aimZ],
    lensShift,
  })
  return {
    id, name, mode: 'walk', eyeHeight, ...pose(landscape, eyeHeight), fov: landscape[4],
    portrait: { ...pose(portrait, portraitEyeHeight), horizontalFov: portrait[4],
      ...(portraitEyeHeight !== eyeHeight && { eyeHeight: portraitEyeHeight }) },
  }
}
