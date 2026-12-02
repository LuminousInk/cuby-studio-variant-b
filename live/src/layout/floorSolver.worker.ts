import { roomGeom } from './room'
import { solveFloor } from './solver'
import type { FloorSolveJob } from './solver'
import type { LevelSpec, RoomSpec } from '../model/spec'

export type WorkerFloorJob = FloorSolveJob & { level: LevelSpec; room: RoomSpec }

self.onmessage = ({ data: { level, room, ...job } }: MessageEvent<WorkerFloorJob>) => {
  try {
    self.postMessage(solveFloor(roomGeom(level, room), job))
  } catch {
    self.postMessage(null)
  }
}
