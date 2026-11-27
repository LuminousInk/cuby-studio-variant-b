import * as THREE from 'three'
import type { SiteSpec, V2, ViewSpec } from '../model/spec'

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

export function makeCoast(site: SiteSpec) {
  const slope = site.slope
  if (site.climate !== 'palisades' || !site.ocean || !slope) return null
  const angle = THREE.MathUtils.degToRad(slope.toward)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const phase = slope.toward * 0.047 + 0.4
  const shoreBase = (slope.flat ?? 16) + 136
  const along = (x: number, z: number) => x * sin + z * cos
  const across = (x: number, z: number) => x * cos - z * sin
  const point = (u: number, v: number): V2 => [cos * u + sin * v, -sin * u + cos * v]
  const shore = (u: number) => shoreBase +
    bends.reduce((d, b) => d + b.amplitude * Math.sin(u * b.frequency + phase + b.phase), 0) +
    38 * (1 - Math.exp(-u * u / 18500))
  const street = (u: number) => 37 + 6 * Math.sin(u * 0.023 + phase) + 2 * Math.sin(u * 0.052)
  return { angle, along, across, point, shore, shoreBase, phase, street }
}

export type Coast = NonNullable<ReturnType<typeof makeCoast>>

/** Rounded shoulders and shallow draws between the lot and the eroded bluff. */
export function coastalShoulder(coast: Coast, x: number, z: number): number {
  const u = coast.across(x, z), v = coast.along(x, z)
  const inland = coast.shore(u) - v
  const slope = smooth(Math.hypot(u, v), 27, 53) * smooth(v, 17, 43) * smooth(inland, 51, 69)
  const fold = Math.sin(u * 0.092 + 0.72 * Math.sin(v * 0.062 + coast.phase))
  const wash = (0.5 + 0.5 * Math.cos(u * 0.067 + v * 0.036 - coast.phase)) ** 4
  return slope * (2.65 * fold + 1.15 * Math.sin(u * 0.17 - v * 0.052) - 3.6 * wash)
}

export function coastalHeight(coast: Coast, x: number, z: number, natural: number, sea: number): number {
  const u = coast.across(x, z), v = coast.along(x, z)
  const inland = coast.shore(u) - v
  const flank = Math.abs(u)
  const road = coast.street(u)
  const terrace = smooth(flank, 31, 53) * (1 - smooth(flank, 184, 213))
  const shelf = 1 - smooth(Math.abs(v - road), 16, 30)
  const shelfY = -5.9 - 0.22 * (road - 34) + 1.1 * Math.sin(u * 0.036)
  let height = mix(natural, shelfY + 0.14 * (road - v), terrace * shelf)

  // Overlapping coastal ridges fade into the marine haze with the rest of the terrain.
  const r = Math.hypot(u, v)
  const mountainSide = 1 - smooth(v - flank * 0.12, -80, 32)
  const folded = 0.46 + 0.22 * Math.sin(r * 0.008 - u * 0.004) +
    0.16 * Math.sin(u * 0.014 + v * 0.009 + coast.phase) +
    0.095 * Math.sin(u * 0.039 - v * 0.022) + 0.05 * Math.sin(u * 0.064 + v * 0.04)
  const ridge = smooth(r, 140, 630)
  height += 137 * ridge * mountainSide * folded
  // Sand shelf, incised sandstone face, then a softer shoulder with intermittent gullies.
  const bank = inland - 43
  if (bank < 52) {
    const cliff = 19 + 3.8 * Math.sin(u * 0.093 + 1.3) + 2.6 * Math.sin(u * 0.039)
    const sand = Math.max(-26, 0.091 * inland)
    const face = Math.min(sand, 4.3) + cliff * smooth(bank, 10, 34)
    return mix(sea + face, height, smooth(bank, 27, 52))
  }
  return height
}

// Cover both the authored station and the pullback used by the phone camera.
export function exteriorForegrounds(views: readonly ViewSpec[]): [V2, V2][] {
  return views.filter((view) => view.mode === 'orbit' && view.id !== 'aerial').map(({ pos, target }) => {
    const dx = pos[0] - target[0], dz = pos[2] - target[2]
    return [[target[0] + 0.67 * dx, target[2] + 0.67 * dz], [target[0] + 1.4 * dx, target[2] + 1.4 * dz]]
  })
}
