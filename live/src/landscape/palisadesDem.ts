import * as THREE from 'three'
import { unzlibSync } from 'fflate'
import { assetUrl } from '../engine/materials'
import type { SiteSpec } from '../model/spec'
import type { Coast } from './coastalSite'
import type { GroundFn } from './terrain'

const SIDE = 512
const PIXELS = SIDE ** 2
const EXTENT = 6000
const HEIGHT_METRES = 0.01
const { clamp, lerp, smoothstep } = THREE.MathUtils

export interface PalisadesDem {
  heights: Uint16Array
  slopes: Uint8Array
  coastAndDrainage: Uint8Array
}

export function decodePalisadesDem(data: ArrayBuffer): PalisadesDem {
  const header = new DataView(data)
  if (header.getUint32(0) !== 0x5044454d || header.getUint16(4, true) !== SIDE) {
    throw new Error('Invalid Palisades DEM header')
  }
  const bytes = unzlibSync(new Uint8Array(data, 6))
  if (bytes.byteLength !== 4 * PIXELS) throw new Error('Invalid Palisades DEM payload')
  const heights = new Uint16Array(PIXELS)
  const encoded = new DataView(bytes.buffer, bytes.byteOffset, 2 * PIXELS)
  for (let i = 0; i < PIXELS; i++) heights[i] = encoded.getUint16(i * 2, true)
  return { heights, slopes: bytes.slice(2 * PIXELS, 3 * PIXELS), coastAndDrainage: bytes.slice(3 * PIXELS) }
}

/** One generic terrain raster is shared by Palisades sites. Only its decoded result is reusable. */
let sharedDem: PalisadesDem | undefined

/** Load alongside the selected site. An aborted switch can retry from the browser's cache. */
export function loadPalisadesDem(site: SiteSpec, signal?: AbortSignal): Promise<PalisadesDem | undefined> | undefined {
  if (site.climate !== 'palisades' || !site.ocean || !site.slope) return
  if (sharedDem) return Promise.resolve(sharedDem)
  return fetch(assetUrl('terrain/palisades-dem.bin'), { signal }).then(async (response) => {
    if (!response.ok) throw new Error('Palisades DEM unavailable')
    const bytes = await response.arrayBuffer()
    if (signal?.aborted) return undefined
    return sharedDem ??= decodePalisadesDem(bytes)
  }).catch(() => undefined)
}

export const PALISADES_BLEND_START = 205
const END = 470
const dry = new THREE.Color('#786e51')
const chaparral = new THREE.Color('#49563c')
const rock = new THREE.Color('#877965')
const draw = new THREE.Color('#364638')

export function samplePalisadesPlane(values: Uint16Array | Uint8Array, x: number, z: number, mask = 65535,
  side = SIDE, extent = EXTENT): number {
  const u = clamp((x / extent + 0.5) * side - 0.5, 0, side - 1)
  const v = clamp((z / extent + 0.5) * side - 0.5, 0, side - 1)
  const i = Math.min(side - 2, Math.floor(u)), j = Math.min(side - 2, Math.floor(v))
  const k = j * side + i
  return lerp(lerp(values[k] & mask, values[k + 1] & mask, u - i),
    lerp(values[k + side] & mask, values[k + side + 1] & mask, u - i), v - j)
}

// Capture a different part of the same generic ridge for each home. The east/south raster frame
// follows the local coast bearing, plus a small rotation and an offset derived from the home key.
export function makePalisadesBackdrop(
  dem: PalisadesDem, coast: Coast | undefined, sea: number, near: GroundFn, homeKey: string, kind?: SiteSpec['ground'],
  georeference?: (x: number, z: number) => readonly [number, number],
) {
  let hash = 2166136261
  for (let i = 0; i < homeKey.length; i++) hash = Math.imul(hash ^ homeKey.charCodeAt(i), 16777619)
  const variation = (shift: number) => ((hash >>> shift) & 255) / 255 - 0.5
  const angle = THREE.MathUtils.degToRad(-29 + 16 * variation(0))
  const sin = Math.sin(angle), cos = Math.cos(angle)
  // Match the ground texture's reference tint for standard PBR and photo mode.
  const textureColour = new THREE.Color(kind === 'gravel' || kind === 'desert' ? '#ada396' : '#606d30')
  const tintScale = new THREE.Color().setRGB(1 / textureColour.r, 1 / textureColour.g, 1 / textureColour.b)
  // Centre the samples on the foothills just inland of the reference point.
  const east = 470 * variation(8), south = -210 - 430 * variation(16)
  const raster = (u: number, v: number) => [east + cos * u + sin * v, south - sin * u + cos * v] as const
  const demHeight = (e: number, s: number) => samplePalisadesPlane(dem.heights, e, s) * HEIGHT_METRES
  const ground: GroundFn = (x, z) => {
    const radius = Math.hypot(x, z)
    if (!coast || radius <= PALISADES_BLEND_START) return near(x, z)
    const u = coast.across(x, z), v = coast.along(x, z)
    const inland = coast.shore(u) - v
    if (inland <= 0) return near(x, z)
    const [e, s] = raster(u, v)
    // Match the existing model's vertical datum at the water and retain the site-specific bluff.
    const elevation = demHeight(e, s)
    const height = sea + elevation * (1 + 0.16 * smoothstep(elevation, 75, 240)) * smoothstep(inland, 0, 155)
    const blend = smoothstep(radius, PALISADES_BLEND_START, END) * smoothstep(inland, 12, 78)
    // Taper the last few hundred metres behind the visible ridges to close the finite mesh.
    const boundary = Math.max(Math.abs(x), Math.abs(z))
    const taper = smoothstep(boundary, 2700, 3200)
    return lerp(blend < 1 ? lerp(near(x, z), height, blend) : height, sea - 3, taper)
  }
  const colour = (x: number, z: number, target: THREE.Color): number => {
    const [e, s] = georeference ? georeference(x, z) : raster(coast!.across(x, z), coast!.along(x, z))
    const grade = samplePalisadesPlane(dem.slopes, e, s) * 1.5 / 255
    const water = samplePalisadesPlane(dem.coastAndDrainage, e, s, 128) / 128
    const drainage = samplePalisadesPlane(dem.coastAndDrainage, e, s, 127) / 127 * (1 - water)
    const downhillSouth = (demHeight(e, s - 23) - demHeight(e, s + 23)) / 46
    const eastFace = (demHeight(e - 23, s) - demHeight(e + 23, s)) / 46
    const patches = Math.sin(e * 0.027 + Math.sin(s * 0.017) * 2.1) * Math.cos(s * 0.031 - e * 0.009)
    const cover = clamp(0.49 - 0.65 * downhillSouth + patches * 0.24 + drainage * 0.38, 0, 1)
    const ledge = smoothstep(grade + patches * 0.075, 0.40, 0.78)
    const aspect = clamp(0.91 + 0.17 * eastFace - 0.12 * downhillSouth, 0.72, 1.14)
    target.copy(dry).lerp(chaparral, cover).lerp(rock, ledge * 0.67).lerp(draw, drainage * 0.66).multiplyScalar(aspect).multiply(tintScale)
    return drainage
  }
  return { ground, colour, textureColour, raster: georeference ?? ((x: number, z: number) => raster(coast!.across(x, z), coast!.along(x, z))) }
}

export type PalisadesBackdrop = ReturnType<typeof makePalisadesBackdrop>

/** Reuse the near surface's lighting, bake, fog and backplate hooks for the shared terrain draw. */
export function shadePalisadesBackdrop(material: THREE.MeshStandardMaterial, textureColour: THREE.Color, georeferenced = false): void {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.uniforms.uDemTextureColour = { value: textureColour }
    shader.fragmentShader = 'uniform vec3 uDemTextureColour;\n' + shader.fragmentShader
      .replace('float bakedBlend = 0.0;', `float bakedBlend = 0.0;
        float demAlong = dot(p, uCoastFrame.xy);
        float demAcross = dot(p, vec2(uCoastFrame.y, -uCoastFrame.x));
        float demWeight = smoothstep(${PALISADES_BLEND_START}.0, 375.0, length(p))
          ${georeferenced ? '' : '* (1.0 - smoothstep(24.0, 85.0, demAlong - 0.055 * abs(demAcross)))'};
        if (demWeight < 1.0) {`)
      .replace('#include <alphamap_fragment>', `}
        diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * uDemTextureColour * mix(0.76, 1.0, uSiteDaylight), demWeight);
        #include <alphamap_fragment>`)
  }
  material.customProgramCacheKey = () => key + (georeferenced ? '|aligned-dem' : '|palisades-dem')
}

const INNER = 220
const OUTER = 3300

/** A square heightfield grid with its centre removed for the existing transition rings. */
export function* appendPalisadesGrid(
  compact: boolean, add: (x: number, z: number) => number, indices: number[],
  offshore?: (x: number, z: number) => boolean,
) {
  const half = compact ? 32 : 64
  const hole = compact ? 7 : 12
  const side = 2 * half + 1
  const coords = Array.from({ length: side }, (_, i) => {
    const distance = Math.abs(i - half)
    const t = (distance - hole) / (half - hole)
    const radius = distance <= hole ? INNER * distance / hole : INNER + t * (700 + t * (OUTER - INNER - 700))
    return Math.sign(i - half) * radius
  })
  const grid = new Int32Array(side * side).fill(-1)
  const vertex = (i: number, j: number) => {
    const at = j * side + i
    if (grid[at] < 0) grid[at] = add(coords[i], coords[j])
    return grid[at]
  }
  const water = offshore && coords.map((z) => coords.map((x) => offshore(x, z)))
  const min = half - hole, max = half + hole
  for (let j = 0; j < side - 1; j++) {
    if (j % 4 === 0) yield
    for (let i = 0; i < side - 1; i++) {
      if (j >= min && j < max && i >= min && i < max) continue
      if (water && water[j][i] && water[j + 1][i] && water[j][i + 1] && water[j + 1][i + 1]) continue
      const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i, j + 1), d = vertex(i + 1, j + 1)
      indices.push(a, c, b, b, c, d)
    }
  }
  const perimeter: number[] = []
  for (let i = min; i < max; i++) perimeter.push(vertex(i, min))
  for (let j = min; j < max; j++) perimeter.push(vertex(max, j))
  for (let i = max; i > min; i--) perimeter.push(vertex(i, max))
  for (let j = max; j > min; j--) perimeter.push(vertex(min, j))
  return perimeter
}
