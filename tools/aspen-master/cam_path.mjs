import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cameraAt, checkCameraPath, DURATION, FPS, FRAME_COUNT } from './camera.mjs'
import { renderRoot } from './paths.mjs'

const frames = Array.from({ length: FRAME_COUNT }, (_, frame) => {
  const t = frame / FPS
  return { frame, t, ...cameraAt(t) }
})
const checks = checkCameraPath(frames)
await mkdir(renderRoot, { recursive: true })
const path = join(renderRoot, 'cam_path.json')
await writeFile(path, JSON.stringify({ fps: FPS, duration: DURATION, frames }, null, 2) + '\n')
console.log(JSON.stringify({ path, frameCount: frames.length, ...checks }))
