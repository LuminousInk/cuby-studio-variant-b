import { Color, MathUtils } from 'three'
import { unzlibSync } from 'fflate'
import { assetUrl } from '../engine/materials'
import type { V2 } from '../model/spec'

const regions = new Map([
  ['woodland-modern', 'palisades'], ['aspen', 'aspen'], ['modern-farmhouse', 'ranch'],
  ['desert-694', 'sonoran'], ['desert-1118', 'sonoran'],
])
const SIDE = 256, EXTENT = 6000, PIXELS = SIDE ** 2
const { clamp, lerp, smoothstep } = MathUtils
const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})

export interface Canopy { x: number; z: number; height: number; radius: number }
interface Mass { x: number; z: number; height: number; width: number; depth: number; yaw: number }
export interface SurfaceData { texels: Uint8Array; canopy: Canopy[]; masses: Mass[] }

export function decodeTerrainImagery(data: ArrayBuffer): SurfaceData {
  const header = new DataView(data)
  if (header.getUint32(0) !== 0x474e4431 || header.getUint16(4, true) !== SIDE || header.getUint16(6, true) !== EXTENT) {
    throw new Error('Invalid ground imagery header')
  }
  const trees = header.getUint16(8, true), buildings = header.getUint16(10, true)
  if (trees > 2400 || buildings > 340) throw new Error('Invalid ground imagery object counts')
  const bytes = unzlibSync(new Uint8Array(data, 12))
  const length = 5 * PIXELS + 8 * trees + 12 * buildings
  if (bytes.length !== length) throw new Error('Invalid ground imagery payload')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  let cursor = 5 * PIXELS
  const next = () => { const n = view.getInt16(cursor, true); cursor += 2; return n }
  const canopy = Array.from({ length: trees }, () => ({ x: next(), z: next(), height: next() / 100, radius: next() / 100 }))
  const masses = Array.from({ length: buildings }, () => ({ x: next(), z: next(), height: next() / 100,
    width: next() / 100, depth: next() / 100, yaw: next() / 1000 }))
  return { texels: bytes.subarray(0, 5 * PIXELS), canopy, masses }
}

const shared = new Map<string, SurfaceData>()
export function loadTerrainImagery(home: string, signal: AbortSignal): Promise<SurfaceData | undefined> | undefined {
  const region = regions.get(home)
  if (!region) return
  const cached = shared.get(region)
  if (cached) return Promise.resolve(cached)
  return fetch(assetUrl(`terrain/${region}-surface.bin`), { signal }).then(async (response) => {
    if (!response.ok) return undefined
    const bytes = await response.arrayBuffer()
    if (signal.aborted) return undefined
    const surface = decodeTerrainImagery(bytes)
    shared.set(region, surface)
    return surface
  }).catch(() => undefined)
}

type Raster = (x: number, z: number) => readonly [number, number]
const localRaster: Raster = (x, z) => [x, z]

/** Register a north-up bake to the selected scene's existing terrain frame. */
export function registerTerrainImagery(data: SurfaceData, raster: Raster = localRaster) {
  const [e0, s0] = raster(0, 0), [ex, sx] = raster(1, 0), [ez, sz] = raster(0, 1)
  const a = ex - e0, b = ez - e0, c = sx - s0, d = sz - s0
  const determinant = a * d - b * c
  const world = <T extends { x: number; z: number }>(entry: T): T => {
    const e = entry.x - e0, s = entry.z - s0
    return { ...entry, x: (d * e - b * s) / determinant, z: (a * s - c * e) / determinant }
  }
  const canopy = data.canopy.map(world)
  const rotation = Math.atan2(c, d)
  const masses = data.masses.map((entry) => ({ ...world(entry), yaw: entry.yaw + rotation }))
  const sample = (x: number, z: number, target?: Color) => {
    const [e, s] = raster(x, z)
    const edge = 1 - smoothstep(Math.max(Math.abs(e), Math.abs(s)), 2720, 2990)
    if (edge <= 0) return 0
    const u = clamp((e / EXTENT + 0.5) * SIDE - 0.5, 0, SIDE - 1)
    const v = clamp((s / EXTENT + 0.5) * SIDE - 0.5, 0, SIDE - 1)
    const i = Math.min(SIDE - 2, Math.floor(u)), j = Math.min(SIDE - 2, Math.floor(v))
    const value = (plane: number, lookup?: Float32Array) => {
      const k = plane * PIXELS + j * SIDE + i
      const pixels = data.texels
      const at = (offset: number) => lookup ? lookup[pixels[k + offset]] : pixels[k + offset] / 255
      return lerp(lerp(at(0), at(1), u - i), lerp(at(SIDE), at(SIDE + 1), u - i), v - j)
    }
    const land = value(4)
    if (!target) return lerp(0.45, value(3), land * edge)
    target.setRGB(value(0, linear), value(1, linear), value(2, linear))
    return land * edge
  }
  return { canopy, masses, sample }
}

export type TerrainImagery = ReturnType<typeof registerTerrainImagery>

/** Match measured dimensions to the existing mesh without changing its program or topology. */
export interface SurveyedTree { height: number; radius: number; variantAnchor?: V2 }
