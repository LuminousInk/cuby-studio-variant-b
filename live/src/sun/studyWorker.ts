import SunWorker from './sun.worker?worker&inline'
import { runSunSlices } from './sunHours'
import type { DaySun, SunHome, SunScene } from './sunHours'
import { captureOccluders } from './sunGeometry'
import type { SunRequest, SunReply } from './sun.worker'
import type { SolarSite } from './solar'

export class StudyWorker {
  private readonly worker = new SunWorker({ name: 'Cuby sunlight study' })
  private readonly home: SunHome
  private pending?: {
    resolve: (day: DaySun) => void
    reject: (reason: unknown) => void
    progress?: (fraction: number) => void
  }
  private error?: Error

  constructor(scene: SunScene) {
    const { rooms, windowGlazing, wallFrames } = scene.home
    // Wall profile methods are specific to the builder and cannot be cloned into a worker.
    this.home = { rooms, windowGlazing, wallFrames: new Map([...wallFrames].map(([id, frames]) =>
      [id, frames.map(({ a, dir, len, t, exterior }) => ({ a, dir, len, t, exterior }))])) }
    this.worker.onmessage = ({ data }: MessageEvent<SunReply>) => {
      if (data.kind === 'error') { this.fail(new Error(data.message)); return }
      if (data.kind === 'progress') {
        try { this.pending?.progress?.(data.fraction) }
        catch (error) { this.fail(error instanceof Error ? error : new Error(String(error))) }
        return
      }
      this.pending?.resolve(data.day)
      this.pending = undefined
    }
    this.worker.onerror = (event) => this.fail(new Error(event.message || 'Sunlight worker failed'))
  }

  private fail(error: Error) {
    this.error = error
    this.pending?.reject(error)
    this.pending = undefined
  }

  private send(request: SunRequest) { this.worker.postMessage(request) }

  prepare(scene: SunScene, signal: AbortSignal) {
    return runSunSlices(captureOccluders(scene, (packet) => this.send(packet)), signal)
  }

  day(date: string, site: SolarSite, yaw: number, progress?: (fraction: number) => void) {
    if (this.error) return Promise.reject(this.error)
    return new Promise<DaySun>((resolve, reject) => {
      this.pending = { resolve, reject, progress }
      this.send({ kind: 'day', date, site, yaw, home: this.home })
    })
  }

  close(reason: unknown) {
    this.worker.terminate()
    this.pending?.reject(reason)
    this.pending = undefined
  }
}
