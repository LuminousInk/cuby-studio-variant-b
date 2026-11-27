import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { decodeAtmosphereLookup, hourForElevation, siteFrame, solarDirection, solarElevation } from './sky'
import { marineStrength } from './weather'

describe('Pacific Palisades sun', () => {
  it('follows the real September solar arc in local daylight time', () => {
    expect(solarElevation(7)).toBeCloseTo(3.1, 1)
    expect(solarElevation(12)).toBeCloseTo(55, 1)
    expect(solarElevation(17.5)).toBeCloseTo(16.4, 1)
    expect(solarElevation(19.5)).toBeLessThan(-6)
    expect(solarElevation(22)).toBeLessThan(-18)
  })

  it.each([[-62, 14], [55, 16]])('preserves the home’s authored golden sun azimuth of %d°', (azimuth, elevation) => {
    const frame = siteFrame(azimuth, elevation)
    const hour = hourForElevation(elevation)
    const direction = solarDirection(hour).transformDirection(frame.clone().invert())
    expect(frame.determinant()).toBeCloseTo(1)
    expect(THREE.MathUtils.radToDeg(Math.atan2(direction.x, direction.z))).toBeCloseTo(azimuth, 2)
    expect(THREE.MathUtils.radToDeg(Math.asin(direction.y))).toBeCloseTo(elevation, 2)
  })
})

describe('Pacific Palisades marine layer', () => {
  it('fades through the morning and clears by 11:00', () => {
    expect(marineStrength(7)).toBe(1)
    expect(marineStrength(9)).toBeGreaterThan(0)
    expect(marineStrength(9)).toBeLessThan(1)
    expect(marineStrength(11)).toBe(0)
    expect(marineStrength(20)).toBe(0)
  })
})

it('preserves the original atmosphere table bytes and the CPU sampler storage', () => {
  const file = new URL('../../public/assets/atmosphere/lookup.bin', import.meta.url)
  const textures = decodeAtmosphereLookup(gunzipSync(readFileSync(file)))
  const hashes = Object.values(textures).map((texture) => {
    const data: Uint16Array = texture.image.data
    expect(data.byteOffset).toBe(0)
    expect(data.buffer.byteLength).toBe(data.byteLength)
    return createHash('sha256').update(new Uint8Array(data.buffer)).digest('hex')
  })
  expect(hashes).toEqual([
    '126bd4ff0419e04c877639caf9e3cd64a139ae511cf315a23a0c989fc47b51a5',
    'a2a0dd1464048d92e7bfdf385a9108e8d9c3e2748684f1f64523587d5894180a',
    '82c505fe6e3b7f1995c650cc8a1478f42bd510029bf63845e9485c078aef6617',
  ])
})
