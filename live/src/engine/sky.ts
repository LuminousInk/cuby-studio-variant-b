import * as THREE from 'three'
import { assetUrl } from './materials'

export type TimeKey = 'golden' | 'day' | 'dusk' | 'night'

export interface SkyPreset {
  label: string
  hdri: string
  /** sun light colour + intensity (directional light) */
  sun: string
  sunIntensity: number
  /** sun elevation override in degrees (null = from the home spec) */
  elevation: number | null
  envIntensity: number
  bgIntensity: number
  exposure: number
  fog: string
  night: boolean
  /** interior + sconce lights (0..1) */
  lights: number
}

export const SKIES: Record<TimeKey, SkyPreset> = {
  golden: { label: 'Golden hour', hdri: 'day', sun: '#ffbe85', sunIntensity: 6.5, elevation: null, envIntensity: 0.55, bgIntensity: 0.85, exposure: 1.0, fog: '#cfd6dc', night: false, lights: 0.25 },
  day: { label: 'Midday', hdri: 'day', sun: '#fff3e2', sunIntensity: 6.5, elevation: 55, envIntensity: 0.8, bgIntensity: 1.0, exposure: 0.8, fog: '#c9d6e2', night: false, lights: 0 },
  dusk: { label: 'Dusk', hdri: 'dusk', sun: '#ff9d6b', sunIntensity: 1.1, elevation: 3, envIntensity: 0.9, bgIntensity: 1.0, exposure: 1.25, fog: '#8f8aa0', night: false, lights: 0.8 },
  night: { label: 'Night', hdri: 'dusk', sun: '#9fb4ff', sunIntensity: 0.0, elevation: -8, envIntensity: 0.07, bgIntensity: 0.06, exposure: 1.6, fog: '#14161f', night: true, lights: 1 },
}

interface LoadedHdri { texture: THREE.DataTexture; env: THREE.Texture; sunTheta: number; sunPhi: number }

const cache = new Map<string, Promise<LoadedHdri>>()
/** GPU copies are gone after a WebGL context loss: forget them so they are rebuilt */
export function clearSkyCache(): void { cache.clear() }

/**
 * Skies ship as lossless WebP holding RGBE data side by side ([R G B | E E E], no alpha so nothing is premultiplied)
 * plus a small JSON with the sun direction; they decode here to a half-float equirect DataTexture.
 */
async function decodePackedHdr(key: string): Promise<{ texture: THREE.DataTexture; sunTheta: number; sunPhi: number }> {
  const [blob, meta] = await Promise.all([
    fetch(assetUrl(`hdri/${key}.webp`)).then((r) => { if (!r.ok) throw new Error(`sky ${key}: ${r.status}`); return r.blob() }),
    fetch(assetUrl(`hdri/${key}.json`)).then((r) => r.json() as Promise<{ width: number; height: number; sunTheta: number; sunPhi: number }>),
  ])
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const W = bmp.width / 2, H = bmp.height
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width; canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const px = ctx.getImageData(0, 0, W * 2, H).data
  const data = new Uint16Array(W * H * 4)
  const one = THREE.DataUtils.toHalfFloat(1)
  // exponent lookup: value = mantissa * 2^(e - 136)
  const scale = new Float32Array(256)
  for (let e = 1; e < 256; e++) scale[e] = Math.pow(2, e - 136)
  for (let y = 0; y < H; y++) {
    const row = y * W * 2 * 4
    for (let x = 0; x < W; x++) {
      const m = row + x * 4, ex = row + (W + x) * 4
      const f = scale[px[ex]]
      const o = (y * W + x) * 4
      data[o] = THREE.DataUtils.toHalfFloat(px[m] * f)
      data[o + 1] = THREE.DataUtils.toHalfFloat(px[m + 1] * f)
      data[o + 2] = THREE.DataUtils.toHalfFloat(px[m + 2] * f)
      data[o + 3] = one
    }
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.flipY = true
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.colorSpace = THREE.LinearSRGBColorSpace
  texture.needsUpdate = true
  return { texture, sunTheta: meta.sunTheta, sunPhi: meta.sunPhi }
}

export function loadHdri(key: string, renderer: THREE.WebGLRenderer): Promise<LoadedHdri> {
  let p = cache.get(key)
  if (!p) {
    p = decodePackedHdr(key).then(({ texture, sunTheta, sunPhi }) => {
      const pm = new THREE.PMREMGenerator(renderer)
      const env = pm.fromEquirectangular(texture).texture
      pm.dispose()
      return { texture, env, sunTheta, sunPhi }
    })
    cache.set(key, p)
  }
  return p
}

/** unit vector toward the sun for a spec azimuth (deg, from +z toward +x) and elevation (deg) */
export function sunVector(azimuthDeg: number, elevationDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg), el = THREE.MathUtils.degToRad(elevationDeg)
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize()
}

/** rotation (about Y) for scene.environmentRotation/backgroundRotation so the HDRI sun appears at `azimuthDeg` */
export function envRotationFor(h: LoadedHdri, azimuthDeg: number): number {
  const want = sunVector(azimuthDeg, 0)
  const thetaWant = Math.atan2(want.z, want.x)
  return thetaWant - h.sunTheta
}

// ---------------------------------------------------------------------------------------------
// Continuous time of day: a summer sun arc plus lighting keyframes by sun elevation.

/** sunrise / sunset hours and the noon elevation of the arc */
export const DAY_START = 5.75, DAY_END = 20.75, NOON_ELEVATION = 64
/** hours the time-of-day control spans */
export const HOUR_MIN = 5, HOUR_MAX = 22.5

const azArc = (t: number) => 110 - 220 * t // east (+110°) → south (0°) → west (−110°)
const tOf = (hour: number) => (hour - DAY_START) / (DAY_END - DAY_START)

/** hour (afternoon branch unless `morning`) at which the sun stands at `elevation` degrees */
export function hourForElevation(elevation: number, morning = false): number {
  const e = Math.max(-NOON_ELEVATION, Math.min(NOON_ELEVATION, elevation))
  if (e < 0) return DAY_END + (-e / NOON_ELEVATION) * 2.2 // after sunset: ~2 h to deep night
  const t = Math.asin(e / NOON_ELEVATION) / Math.PI
  return DAY_START + (morning ? t : 1 - t) * (DAY_END - DAY_START)
}

/**
 * Sun azimuth / elevation (degrees) at an hour. The arc is turned so the home's art-directed golden-hour light
 * (`goldenAz` at `goldenEl`) happens on the afternoon branch, which keeps each home's hero lighting.
 */
export function sunAt(hour: number, goldenAz: number, goldenEl: number): { az: number; el: number } {
  const t = tOf(hour)
  const el = t >= 0 && t <= 1 ? NOON_ELEVATION * Math.sin(Math.PI * t) : -Math.min(30, Math.abs(t < 0 ? t : t - 1) * (DAY_END - DAY_START) * (NOON_ELEVATION / 4.5))
  const tg = tOf(hourForElevation(goldenEl))
  return { az: azArc(t) + (goldenAz - azArc(tg)), el }
}

export interface Look { hdri: string; sun: THREE.Color; sunIntensity: number; env: number; bg: number; exposure: number; fog: THREE.Color; lights: number; night: boolean }

// keyframes by sun elevation, high sun first (the golden row reproduces the original golden-hour preset)
const KEYS: { el: number; sun: string; si: number; env: number; bg: number; exp: number; fog: string; lights: number }[] = [
  { el: 64, sun: '#fff6ec', si: 6.2, env: 0.85, bg: 1.0, exp: 0.78, fog: '#c9d6e2', lights: 0 },
  { el: 35, sun: '#fff1df', si: 6.4, env: 0.8, bg: 1.0, exp: 0.82, fog: '#c9d6e2', lights: 0 },
  { el: 14, sun: '#ffbe85', si: 6.5, env: 0.55, bg: 0.85, exp: 1.0, fog: '#cfd6dc', lights: 0.15 },
  { el: 5, sun: '#ffa070', si: 3.0, env: 0.62, bg: 0.92, exp: 1.12, fog: '#bfaea9', lights: 0.5 },
  { el: 0.5, sun: '#ff8b5e', si: 0.9, env: 0.9, bg: 1.0, exp: 1.25, fog: '#8f8aa0', lights: 0.8 },
  { el: -5, sun: '#9fb4ff', si: 0.32, env: 0.3, bg: 0.32, exp: 1.42, fog: '#3c3f55', lights: 1 },
  { el: -14, sun: '#9fb4ff', si: 0.22, env: 0.08, bg: 0.07, exp: 1.6, fog: '#14161f', lights: 1 },
]
const ca = new THREE.Color(), cb = new THREE.Color()

/** lighting for a sun elevation, interpolated between the keyframes */
export function lookFor(el: number): Look {
  let i = 0
  while (i < KEYS.length - 2 && el < KEYS[i + 1].el) i++
  const A = KEYS[i], B = KEYS[i + 1]
  const t = Math.max(0, Math.min(1, (A.el - el) / (A.el - B.el)))
  const mix = (a: number, b: number) => a + (b - a) * t
  return {
    hdri: el > 3 ? 'day' : 'dusk',
    sun: new THREE.Color().copy(ca.set(A.sun)).lerp(cb.set(B.sun), t),
    sunIntensity: mix(A.si, B.si), env: mix(A.env, B.env), bg: mix(A.bg, B.bg), exposure: mix(A.exp, B.exp),
    fog: new THREE.Color().copy(ca.set(A.fog)).lerp(cb.set(B.fog), t),
    lights: mix(A.lights, B.lights), night: el < -3,
  }
}

/** "6:45 PM" */
export function formatHour(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24, m = Math.round((hour - Math.floor(hour)) * 60) % 60
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
