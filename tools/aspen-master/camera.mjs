export const FPS = 30
export const DURATION = 26
export const FRAME_COUNT = FPS * DURATION
export const ORBIT_CENTER = Object.freeze([0.1, 0, 3.6])
export const ORBIT_RADIUS = 38

const target = Object.freeze([0.1, 2.0, 3.6])
const angularRate = 2 * Math.PI / DURATION

export function cameraAt(t) {
  const theta = Math.PI + angularRate * t
  return {
    position: [
      ORBIT_CENTER[0] + ORBIT_RADIUS * Math.sin(theta),
      7.6,
      ORBIT_CENTER[2] - ORBIT_RADIUS * Math.cos(theta),
    ],
    target,
    fov: 45.7,
  }
}

export function checkCameraPath(frames) {
  if (frames.length !== FRAME_COUNT) throw new Error(`Expected ${FRAME_COUNT} frames`)
  const offsets = frames.map(({ position, target, fov }, i) => {
    const [x, y, z] = position
    const offset = [x - ORBIT_CENTER[0], z - ORBIT_CENTER[2]]
    if (!(Math.abs(Math.hypot(...offset) - ORBIT_RADIUS) < 1e-8) ||
      y !== 7.6 || fov !== 45.7 || target.join() !== '0.1,2,3.6') {
      throw new Error(`Invalid camera pose at frame ${i}`)
    }
    return offset
  })
  if (Math.hypot(offsets[0][0], offsets[0][1] - ORBIT_RADIUS) > 1e-8) {
    throw new Error('The camera must start on +Z')
  }

  const step = 2 * Math.PI / FRAME_COUNT
  // A circle has a rotating second-difference vector with fixed magnitude.
  // In radial coordinates the vector is constant and has no tangential component.
  const expectedSecondDifference = 2 * (Math.cos(step) - 1) * ORBIT_RADIUS
  let maxSpeedError = 0
  let maxSecondDifferenceError = 0
  for (let i = 0; i < FRAME_COUNT; i++) {
    const [x, z] = offsets[i]
    const [beforeX, beforeZ] = offsets[(i + FRAME_COUNT - 1) % FRAME_COUNT]
    const [afterX, afterZ] = offsets[(i + 1) % FRAME_COUNT]
    const angle = Math.atan2(x * afterZ - z * afterX, x * afterX + z * afterZ)
    const speedError = Math.abs(angle * FPS * 180 / Math.PI - 13.846)
    maxSpeedError = Math.max(maxSpeedError, speedError)
    const dx = afterX - 2 * x + beforeX
    const dz = afterZ - 2 * z + beforeZ
    const error = Math.hypot(
      (dx * x + dz * z) / ORBIT_RADIUS - expectedSecondDifference,
      (dz * x - dx * z) / ORBIT_RADIUS,
    )
    maxSecondDifferenceError = Math.max(maxSecondDifferenceError, error)
    if (speedError > 0.01 || error > 1e-8) throw new Error(`Nonuniform orbit at frame ${i}`)
  }
  return { degreesPerSecond: 360 / DURATION, maxSpeedError, maxSecondDifferenceError }
}
