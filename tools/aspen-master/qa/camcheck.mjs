#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DURATION, FPS, FRAME_COUNT, ORBIT_CENTER, ORBIT_RADIUS } from '../camera.mjs'

const path = resolve(process.argv[2] ?? '.qa-input/cam_path.json')
const data = JSON.parse(readFileSync(path, 'utf8'))
const frames = data.frames

const expectedDegreesPerSecond = 360 / DURATION
const expectedHeight = 7.6
const step = 2 * Math.PI / FRAME_COUNT
const expectedSecondDifference = 2 * (Math.cos(step) - 1) * ORBIT_RADIUS
const speedTolerance = 0.01
const secondDifferenceTolerance = 1e-8

let minRadius = Infinity
let maxRadius = -Infinity
let minHeight = Infinity
let maxHeight = -Infinity
let minSpeed = Infinity
let maxSpeed = -Infinity
let maxSpeedError = 0
let minSecondDifference = Infinity
let maxSecondDifference = -Infinity
let maxSecondDifferenceError = 0

const poseErrors = []
for (let i = 0; i < frames.length; i++) {
  const { position, fov } = frames[i]
  const [x, y, z] = position
  const offset = [x - ORBIT_CENTER[0], z - ORBIT_CENTER[2]]
  const radius = Math.hypot(...offset)
  minRadius = Math.min(minRadius, radius)
  maxRadius = Math.max(maxRadius, radius)
  minHeight = Math.min(minHeight, y)
  maxHeight = Math.max(maxHeight, y)
  if (Math.abs(radius - ORBIT_RADIUS) > 1e-6) poseErrors.push(`frame ${i}: radius ${radius}`)
  if (Math.abs(y - expectedHeight) > 1e-9) poseErrors.push(`frame ${i}: height ${y}`)
  if (Math.abs(fov - 45.7) > 1e-9) poseErrors.push(`frame ${i}: fov ${fov}`)

  if (frames.length === FRAME_COUNT) {
    const [x, z] = offset
    const [beforeX, beforeZ] = [frames[(i + FRAME_COUNT - 1) % FRAME_COUNT].position[0] - ORBIT_CENTER[0], frames[(i + FRAME_COUNT - 1) % FRAME_COUNT].position[2] - ORBIT_CENTER[2]]
    const [afterX, afterZ] = [frames[(i + 1) % FRAME_COUNT].position[0] - ORBIT_CENTER[0], frames[(i + 1) % FRAME_COUNT].position[2] - ORBIT_CENTER[2]]
    const angle = Math.atan2(x * afterZ - z * afterX, x * afterX + z * afterZ)
    const speed = angle * FPS * 180 / Math.PI
    minSpeed = Math.min(minSpeed, speed)
    maxSpeed = Math.max(maxSpeed, speed)
    maxSpeedError = Math.max(maxSpeedError, Math.abs(speed - expectedDegreesPerSecond))

    const dx = afterX - 2 * x + beforeX
    const dz = afterZ - 2 * z + beforeZ
    const radial = (dx * x + dz * z) / ORBIT_RADIUS
    const tangential = (dz * x - dx * z) / ORBIT_RADIUS
    const magnitude = Math.hypot(dx, dz)
    minSecondDifference = Math.min(minSecondDifference, magnitude)
    maxSecondDifference = Math.max(maxSecondDifference, magnitude)
    maxSecondDifferenceError = Math.max(
      maxSecondDifferenceError,
      Math.hypot(radial - expectedSecondDifference, tangential),
    )
  }
}

const frameCountOk = frames.length === FRAME_COUNT
const metadataOk = data.fps === FPS && data.duration === DURATION
const poseOk = poseErrors.length === 0
const speedOk = frameCountOk && maxSpeedError < speedTolerance
const secondDifferenceOk = frameCountOk && maxSecondDifferenceError < secondDifferenceTolerance
const passed = frameCountOk && metadataOk && poseOk && speedOk && secondDifferenceOk

console.log(`File: ${path}`)
console.log(`Frames: ${frames.length} (expected ${FRAME_COUNT}) ${frameCountOk ? 'ok' : 'FAIL'}`)
console.log(`Metadata: fps ${data.fps} duration ${data.duration} (expected ${FPS}, ${DURATION}) ${metadataOk ? 'ok' : 'FAIL'}`)
console.log(`Radius: ${minRadius.toFixed(9)} .. ${maxRadius.toFixed(9)} (expected ${ORBIT_RADIUS}) ${poseOk ? 'ok' : 'FAIL'}`)
console.log(`Height: ${minHeight.toFixed(9)} .. ${maxHeight.toFixed(9)} (expected ${expectedHeight}) ${poseOk ? 'ok' : 'FAIL'}`)
console.log(`Angular speed: ${minSpeed.toFixed(6)} .. ${maxSpeed.toFixed(6)} deg/s (expected ${expectedDegreesPerSecond.toFixed(6)}, max error ${maxSpeedError.toExponential(3)}) ${speedOk ? 'ok' : 'FAIL'}`)
console.log(`Second difference: ${minSecondDifference.toExponential(6)} .. ${maxSecondDifference.toExponential(6)} (expected magnitude ${Math.abs(expectedSecondDifference).toExponential(6)}, max vector error ${maxSecondDifferenceError.toExponential(3)}) ${secondDifferenceOk ? 'ok' : 'FAIL'}`)
if (poseErrors.length) console.log(`Pose errors: ${poseErrors.slice(0, 5).join('; ')}${poseErrors.length > 5 ? ` (+${poseErrors.length - 5} more)` : ''}`)
console.log(passed ? 'PASS' : 'FAIL')
process.exit(passed ? 0 : 1)
