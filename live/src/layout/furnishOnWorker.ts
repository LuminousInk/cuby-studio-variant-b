import FloorWorker from './floorSolver.worker?worker&inline'
import { furnishRooms } from './furnish'
import type { WorkerFloorJob } from './floorSolver.worker'
import type { LayoutContext } from './relayout'
import { solveFloor } from './solver'
import type { FloorSolveRequest, FloorSolveResult } from './solver'
import type { HomeSpec } from '../model/spec'

export async function furnishOnWorker(spec: HomeSpec, bounds: LayoutContext['bounds'], signal: AbortSignal) {
  let worker: Worker | undefined
  try { worker = new FloorWorker({ name: 'Cuby floor layout' }) } catch { /* Yield between rooms in the fallback. */ }
  const yieldRoom = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    signal.throwIfAborted()
  }
  async function solve({ G, ...job }: FloorSolveRequest) {
    if (worker) {
      const current = worker
      const input: WorkerFloorJob = { ...job, level: G.level, room: G.room }
      let abort: (() => void) | undefined
      try {
        const result = await new Promise<FloorSolveResult | null>((resolve, reject) => {
          abort = () => reject(signal.reason)
          signal.throwIfAborted()
          signal.addEventListener('abort', abort, { once: true })
          current.onmessage = ({ data }: MessageEvent<FloorSolveResult | null>) => resolve(data)
          current.onmessageerror = () => resolve(null)
          current.onerror = (event) => { event.preventDefault(); resolve(null) }
          current.postMessage(input)
        })
        if (result) return result
      } catch {
        signal.throwIfAborted()
      } finally {
        if (abort) signal.removeEventListener('abort', abort)
      }
      current.terminate()
      worker = undefined
    }
    return solveFloor(G, job)
  }
  try {
    return await furnishRooms(spec, bounds, yieldRoom, solve)
  } finally {
    worker?.terminate()
  }
}
