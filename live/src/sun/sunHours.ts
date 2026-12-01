import * as THREE from 'three'
import type { BuiltHome, RoomInfo } from '../builder/buildHome'
import type { WallFrame } from '../builder/walls'
import { pointInPoly } from '../builder/geo'
import { runSlices } from '../engine/sceneWork'
import { civilDay, civilInstant, solarPosition, sunVector } from './solar'
import type { SolarSite } from './solar'
import { captureOccluders } from './sunGeometry'
import { ShadeScene } from './sunTrace'
import type { SunTrace } from './sunTrace'

export const CELL_SIZE = 0.5
const STEP_MS = 10 * 60_000
const STEP_HOURS = 1 / 6
const RAY_EPSILON = 0.002

export interface SunCell { x: number; z: number; hours: number }
export interface RoomSun {
  room: RoomInfo
  cells: SunCell[]
  mean: number
  max: number
  deep: number | null
  first: number | null
  last: number | null
}
export interface WindowSun {
  id: string
  level: string
  room: string | null
  bearing: number
  area: number
  hours: number
  roofShade: number
}
export interface DaySun {
  date: string
  rooms: RoomSun[]
  windows: WindowSun[]
  first: number | null
  last: number | null
}

export type SunHome = Pick<BuiltHome, 'rooms' | 'windowGlazing'> & {
  wallFrames: ReadonlyMap<string, readonly Pick<WallFrame, 'a' | 'dir' | 'len' | 't' | 'exterior'>[]>
}

export interface SunScene {
  home: SunHome
  roots: { object: THREE.Object3D; roof?: boolean; site?: boolean; hidden?: THREE.Object3D }[]
}

/** Idle callback slices on browsers that support them, short timer slices elsewhere.
 * Bounded work also progresses when a busy WebGL renderer exhausts idle deadlines. */
export async function runSunSlices<T>(work: Generator<void, T>, signal: AbortSignal): Promise<T> {
  const result = await runSlices(work, () => {
    if (signal.aborted) return Promise.resolve(0)
    return new Promise<number>((resolve) => {
      if (typeof requestIdleCallback !== 'function') {
        setTimeout(() => resolve(signal.aborted ? 0 : 4), 0)
      } else {
        requestIdleCallback((idle) => resolve(signal.aborted ? 0 : idle.didTimeout ? 4 : Math.max(0.75, Math.min(4, idle.timeRemaining()))), { timeout: 16 })
      }
    })
  })
  signal.throwIfAborted()
  return result as T
}

export function prepareSunTrace(scene: SunScene, signal: AbortSignal): Promise<SunTrace> {
  const geometry = new ShadeScene()
  return runSunSlices(captureOccluders(scene, (packet) => geometry.add(packet)), signal).then(() => geometry.trace())
}

export function* studySlices(home: SunHome, trace: SunTrace, site: SolarSite, yaw: number, date: string, progress?: (value: number) => void): Generator<void, DaySun> {
  const rooms = home.rooms.map((room): RoomSun => ({ room, cells: [], mean: 0, max: 0, deep: null, first: null, last: null }))
  const samples: { point: THREE.Vector3; room: RoomSun; cell: SunCell; deep: boolean }[] = []
  for (const room of rooms) {
    yield
    const { level, poly, center, floorY } = room.room
    if (poly.length < 3) continue
    const xs = poly.map(([x]) => x), zs = poly.map(([, z]) => z)
    const minX = Math.min(...xs), minZ = Math.min(...zs)
    const nx = Math.max(1, Math.ceil((Math.max(...xs) - minX) / CELL_SIZE))
    const nz = Math.max(1, Math.ceil((Math.max(...zs) - minZ) / CELL_SIZE))
    const spanX = Math.max(...xs) - minX, spanZ = Math.max(...zs) - minZ
    const walls = home.wallFrames.get(level)?.filter(({ exterior }) => exterior) ?? []
    const addSample = (x: number, z: number) => {
      const deep = walls.every(({ a, dir, len, t }) => {
        const along = THREE.MathUtils.clamp((x - a[0]) * dir[0] + (z - a[1]) * dir[1], 0, len)
        return Math.hypot(x - a[0] - dir[0] * along, z - a[1] - dir[1] * along) >= 1 + t / 2
      })
      const cell = { x, z, hours: 0 }
      room.cells.push(cell)
      samples.push({ point: new THREE.Vector3(x, floorY + 0.9, z), room, cell, deep })
    }
    for (let i = 0; i < nx; i++) {
      yield
      for (let j = 0; j < nz; j++) {
        const x = minX + (i + 0.5) * spanX / nx
        const z = minZ + (j + 0.5) * spanZ / nz
        if (pointInPoly(x, z, poly)) addSample(x, z)
      }
    }
    if (!room.cells.length && pointInPoly(...center, poly)) addSample(...center)
  }

  const glazing = home.windowGlazing.map(({ id, level, room, outward, panes }) => {
    const bearing = ((Math.atan2(outward.x, -outward.z) - yaw) * 180 / Math.PI + 720) % 360
    const result: WindowSun = { id, level, room, bearing, area: 0, hours: 0, roofShade: 0 }
    const normal = new THREE.Vector3().copy(outward)
    const points = panes.flatMap(([a, b, d]) => {
      const across = new THREE.Vector3().subVectors(b, a), up = new THREE.Vector3().subVectors(d, a)
      const area = across.length() * up.length()
      if (area <= 0) return []
      result.area += area
      return [0.25, 0.75].flatMap((u) => [0.25, 0.75].map((v) => ({
        point: new THREE.Vector3().copy(a).addScaledVector(across, u).addScaledVector(up, v).addScaledVector(normal, RAY_EPSILON),
        area: area / 4,
      })))
    })
    return { result, outward: normal, points }
  })
  const start = civilInstant(date, 0, site.timeZone)
  const end = civilInstant(civilDay(date, 1), 0, site.timeZone)
  const directions: { time: number; dir: THREE.Vector3 }[] = []
  for (let time = start + STEP_MS / 2; time < end; time += STEP_MS) {
    const position = solarPosition(time, site)
    if (position.elevation > 0) directions.push({ time, dir: new THREE.Vector3(...sunVector(position, yaw)) })
  }

  const ray = new THREE.Ray()
  let first: number | null = null, last: number | null = null
  for (const [index, { time, dir }] of directions.entries()) {
    ray.direction.copy(dir)
    for (let i = 0; i < samples.length; i++) {
      if (i % 32 === 0) yield
      const { point, room, cell } = samples[i]
      ray.origin.copy(point)
      if (trace(ray)) continue
      cell.hours += STEP_HOURS
      room.first ??= time
      room.last = time
      first ??= time
      last = time
    }
    for (const { result, outward, points } of glazing) {
      yield
      if (dir.dot(outward) <= 0) continue
      for (const { point, area } of points) {
        ray.origin.copy(point)
        const blocked = trace(ray)
        if (!blocked) result.hours += STEP_HOURS * area / result.area
        else if (blocked.roof && !trace(ray, true)) result.roofShade += STEP_HOURS * area / result.area
      }
    }
    if (index % 6 === 0) progress?.((index + 1) / directions.length)
  }
  const deepCounts = new Map<RoomSun, number>()
  for (const { room, cell, deep } of samples) {
    room.mean += cell.hours
    room.max = Math.max(room.max, cell.hours)
    if (!deep) continue
    room.deep = (room.deep ?? 0) + cell.hours
    deepCounts.set(room, (deepCounts.get(room) ?? 0) + 1)
  }
  for (const room of rooms) {
    room.mean /= room.cells.length || 1
    if (room.deep !== null) room.deep /= deepCounts.get(room)!
  }
  progress?.(1)
  return { date, rooms, windows: glazing.map(({ result }) => result), first, last }
}

export function analyzeSunDay(home: SunHome, trace: SunTrace, site: SolarSite, yaw: number, date: string, signal: AbortSignal, progress?: (value: number) => void): Promise<DaySun> {
  return runSunSlices(studySlices(home, trace, site, yaw, date, (value) => {
    signal.throwIfAborted()
    progress?.(value)
  }), signal)
}
