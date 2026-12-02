import type { Engine } from '../engine/Engine'
import { siteYaw } from '../engine/sky'
import { DEFAULT_SOLAR_SITE, SEASONS } from './solar'
import type { SolarSite } from './solar'
import { analyzeSunDay, prepareSunTrace } from './sunHours'
import type { DaySun, SunScene } from './sunHours'
import type { SunTrace } from './sunTrace'
import type { StudyWorker } from './studyWorker'

export interface StudySettings { site: SolarSite; year: number }
export const DEFAULT_STUDY: StudySettings = { site: DEFAULT_SOLAR_SITE, year: 2026 }
export const studySettings = (engine?: Engine | null): StudySettings =>
  engine?.siteGeography ? { ...DEFAULT_STUDY, site: engine.siteGeography } : DEFAULT_STUDY
export const comparisonDates = (year: number) => SEASONS.slice(0, 3).map(({ date }) => `${year}-${date}`)
export const roomKey = ({ level, id }: { level: string; id: string }) => JSON.stringify([level, id])
export function compass(bearing: number, full = false): string {
  const names = full ? ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
    : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  return names[Math.round(bearing / 45) % names.length]
}

interface CachedStudy {
  roots: SunScene['roots']
  trace?: SunTrace
  days: Map<string, DaySun>
}
const scenes = new WeakMap<SunScene['home'], CachedStudy>()

function sameRoots(a: SunScene['roots'], b: SunScene['roots']): boolean {
  return a.length === b.length && a.every(({ object, hidden }, i) => object === b[i].object && hidden === b[i].hidden)
}

function checkScene(engine: Engine, scene: SunScene, signal: AbortSignal) {
  signal.throwIfAborted()
  const current = engine.getSunScene()
  if (!current || current.home !== scene.home || !sameRoots(scene.roots, current.roots)) {
    throw new DOMException('Scene changed during sunlight study', 'AbortError')
  }
}

async function waitForLandscape(engine: Engine, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    void engine.whenSunLandscapeReady().then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

export async function runSunStudy(
  engine: Engine, site: SolarSite, dates: readonly string[], signal: AbortSignal,
  report?: (fraction: number, stage: string) => void, onDay?: (day: DaySun) => void,
): Promise<{ days: DaySun[]; elapsedMs: number }> {
  const home = engine.home
  report?.(0, 'Waiting for landscape')
  await waitForLandscape(engine, signal)
  const scene = engine.getSunScene()
  const spec = engine.spec
  if (!scene || !spec || home !== scene.home) throw new DOMException('Scene changed during sunlight study', 'AbortError')
  const started = performance.now()
  const yaw = engine.siteGeography?.yaw ?? siteYaw(spec.site.sunAzimuth, spec.site.sunElevation)
  let cached = scenes.get(scene.home)
  if (!cached || !sameRoots(cached.roots, scene.roots)) {
    cached = { roots: scene.roots, days: new Map() }
    scenes.set(scene.home, cached)
  }
  const days: DaySun[] = []
  let worker: StudyWorker | undefined
  let background = typeof Worker === 'function'
  const cancel = () => worker?.close(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  try {
    for (const [index, date] of dates.entries()) {
      checkScene(engine, scene, signal)
      const key = JSON.stringify([site.latitude, site.longitude, site.timeZone, yaw, date])
      let result = cached.days.get(key)
      const hadResult = result !== undefined
      const progress = (fraction: number) => report?.(0.1 + 0.9 * (index + fraction) / dates.length, `Tracing ${date}`)
      if (!result && background) {
        try {
          if (!worker) {
            report?.(0.02, 'Preparing shade geometry')
            const { StudyWorker } = await import('./studyWorker')
            checkScene(engine, scene, signal)
            worker = new StudyWorker(scene)
            await worker.prepare(scene, signal)
            checkScene(engine, scene, signal)
          }
          progress(0)
          result = await worker.day(date, site, yaw, progress)
        } catch (error) {
          worker?.close(error)
          worker = undefined
          checkScene(engine, scene, signal)
          background = false
        }
      }
      if (!result) {
        if (!cached.trace) {
          report?.(0.02, 'Preparing shade geometry')
          cached.trace = await prepareSunTrace(scene, signal)
        }
        checkScene(engine, scene, signal)
        progress(0)
        result = await analyzeSunDay(scene.home, cached.trace, site, yaw, date, signal, progress)
      }
      checkScene(engine, scene, signal)
      if (!hadResult) {
        if (cached.days.size >= 12) cached.days.delete(cached.days.keys().next().value!)
        cached.days.set(key, result)
      }
      days.push(result)
      progress(1)
      onDay?.(result)
    }
    return { days, elapsedMs: performance.now() - started }
  } finally {
    signal.removeEventListener('abort', cancel)
    worker?.close(signal.reason)
  }
}
