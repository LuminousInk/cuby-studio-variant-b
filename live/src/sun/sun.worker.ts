import { finishSlices } from '../engine/sceneWork'
import { studySlices } from './sunHours'
import type { DaySun, SunHome } from './sunHours'
import { ShadeScene } from './sunTrace'
import type { ShadePacket } from './sunTrace'
import type { SolarSite } from './solar'

export type SunRequest = ShadePacket | { kind: 'day'; date: string; site: SolarSite; yaw: number; home: SunHome }
export type SunReply =
  | { kind: 'progress'; fraction: number }
  | { kind: 'result'; day: DaySun }
  | { kind: 'error'; message: string }

const scene = new ShadeScene(true)
let trace: ReturnType<ShadeScene['trace']> | undefined
const respond = (reply: SunReply) => globalThis.postMessage(reply)
globalThis.addEventListener('message', ({ data }: MessageEvent<SunRequest>) => {
  try {
    if (data.kind !== 'day') { scene.add(data); return }
    trace ??= scene.trace()
    const { date, site, yaw, home } = data
    const day = finishSlices(studySlices(home, trace, site, yaw, date, (fraction) => respond({ kind: 'progress', fraction })))
    respond({ kind: 'result', day })
  } catch (error) {
    respond({ kind: 'error', message: String(error) })
  }
})
