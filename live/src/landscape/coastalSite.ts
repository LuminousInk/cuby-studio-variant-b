import * as THREE from 'three'
import type { SiteSpec, V2, ViewSpec } from '../model/spec'
import { gullyAt } from './landform'

const smooth = THREE.MathUtils.smoothstep
const mix = THREE.MathUtils.lerp

// World-space coast coordinates. The water and the terrain share the same shoreline equation.
const bends = [
  { amplitude: 12, frequency: 0.028, phase: 0 },
  { amplitude: 6.5, frequency: 0.066, phase: -0.8 },
  { amplitude: 2.1, frequency: 0.147, phase: 1.2 },
] as const

export const shorelineGLSL = bends.map(({ amplitude, frequency, phase }) =>
  `${amplitude.toFixed(2)} * sin(across * ${frequency} + phase + (${phase.toFixed(2)}))`,
).join(' + ') + ' + 38.0 * (1.0 - exp(-across * across / 18500.0))'

export const STREET_HALF_WIDTH = 3.25
export const STREET_END = 185
export const streetGLSL = '-35.0 + 4.0 * sin(across * 0.021 + phase) + 1.3 * sin(across * 0.052)'

export function makeCoast(site: SiteSpec) {
  const slope = site.slope
  if (site.climate !== 'palisades' || !site.ocean || !slope) return null
  const angle = THREE.MathUtils.degToRad(slope.toward)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const phase = slope.toward * 0.047 + 0.4
  const shoreBase = (slope.flat ?? 16) + 97
  const along = (x: number, z: number) => x * sin + z * cos
  const across = (x: number, z: number) => x * cos - z * sin
  const point = (u: number, v: number): V2 => [cos * u + sin * v, -sin * u + cos * v]
  const shore = (u: number) => shoreBase +
    bends.reduce((d, b) => d + b.amplitude * Math.sin(u * b.frequency + phase + b.phase), 0) +
    38 * (1 - Math.exp(-u * u / 18500))
  // The local street runs uphill of the houses. It grades across the lot frontage.
  const street = (u: number) => -35 + 4 * Math.sin(u * 0.021 + phase) + 1.3 * Math.sin(u * 0.052)
  const streetY = (u: number) => 2.1 + 1.55 * Math.sin(u * 0.036 + phase) + 0.013 * Math.abs(u)
  return { angle, along, across, point, shore, shoreBase, phase, street, streetY }
}

export type Coast = NonNullable<ReturnType<typeof makeCoast>>

export function isStreet(coast: Coast, x: number, z: number, margin = 0.35): boolean {
  const u = coast.across(x, z)
  return Math.abs(u) < STREET_END && Math.abs(coast.along(x, z) - coast.street(u)) < STREET_HALF_WIDTH + margin
}

/** Rounded shoulders and shallow draws between the lot and the eroded bluff. */
export function coastalShoulder(coast: Coast, x: number, z: number): number {
  const u = coast.across(x, z), v = coast.along(x, z)
  const inland = coast.shore(u) - v
  const slope = smooth(Math.hypot(u, v), 27, 53) * smooth(v, 17, 43) * smooth(inland, 51, 69)
  const fold = Math.sin(u * 0.092 + 0.72 * Math.sin(v * 0.062 + coast.phase))
  const wash = gullyAt(u + coast.phase * 4, v)
  return slope * (2.65 * fold + 1.15 * Math.sin(u * 0.17 - v * 0.052) - 3.6 * wash)
}

export function coastalHeight(coast: Coast, x: number, z: number, natural: number, sea: number): number {
  const u = coast.across(x, z), v = coast.along(x, z)
  const inland = coast.shore(u) - v
  const flank = Math.abs(u)
  const road = coast.street(u)
  const terrace = 1 - smooth(flank, 155, 203)
  const offset = v - road
  const shelf = offset < 0 ? 1 - smooth(-offset, 14, 28) : 1 - smooth(offset, 7, 20)
  let height = mix(natural, coast.streetY(u) + 0.06 * (road - v), terrace * shelf)

  // Fold the inland slopes into successive crests, with lower saddles between
  // them. The front of the site and its access road keep their surveyed grade.
  const r = Math.hypot(u, v)
  const mountainSide = 1 - smooth(v - flank * 0.12, -80, 32)
  if (r > 245 && mountainSide > 0) {
    const flankBend = 0.46 * Math.sin(u * 0.006 + coast.phase) + u * 0.0017
    const folded = 0.38 + 0.22 * Math.cos(13.8 * Math.log(r / 215) + flankBend) +
      0.13 * Math.sin(u * 0.014 + v * 0.009 + coast.phase) +
      0.095 * Math.sin(u * 0.039 - v * 0.022) + 0.05 * Math.sin(u * 0.064 + v * 0.04)
    const ridge = smooth(r, 245, 760)
    const crest = 2.25 * Math.sin(u * 0.103 + v * 0.051) * Math.cos(v * 0.062 - u * 0.029)
      + 1.35 * Math.sin(u * 0.19 - v * 0.12)
    const relief = mix(124, 222, smooth(r, 620, 1750))
    height += ridge * mountainSide * (relief * folded + crest)
  }
  // An exposed sandstone face rises off the narrow beach; the rim grades back to the parcel.
  if (v > 23) {
    const start = 14 + 3.3 * Math.sin(u * 0.051 + coast.phase) + 1.7 * Math.sin(u * 0.179)
    const rim = start + 43 + 3.6 * Math.sin(u * 0.078 + 1.3) + 2.4 * Math.sin(u * 0.133)
    const bluff = 35.9 + 1.65 * Math.sin(u * 0.064 + 1.3) + 1.1 * Math.sin(u * 0.039)
    const sand = Math.max(-26, Math.min(3.0, 0.14 * inland))
    const cut = gullyAt(u + coast.phase * 4, v) * smooth(inland, 14, 27) * (1 - smooth(inland, rim - 8, rim))
    const face = sea + mix(sand, bluff, smooth(inland, start, rim)) - cut * 1.7
    const ledge = sea + bluff + 0.027 * (inland - rim)
    const shoulder = mix(height, ledge, smooth(v, 23, 55))
    height = mix(face, shoulder, smooth(inland, rim - 0.5, rim + 2.0))
  }
  return height
}

// Callers supply the authored and fitted stations. Include the strip of ground from each eye toward the house.
export function exteriorForegrounds(views: readonly ViewSpec[]): [V2, V2][] {
  const seen = new Set<string>()
  return views.filter(({ mode, id, pos }) => {
    if (mode !== 'orbit' || id === 'aerial') return false
    const key = pos.join(',')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).map(({ pos, target }) => {
    const dx = pos[0] - target[0], dz = pos[2] - target[2]
    return [[target[0] + 0.67 * dx, target[2] + 0.67 * dz], [pos[0], pos[2]]]
  })
}
