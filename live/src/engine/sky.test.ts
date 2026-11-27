import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { hourForElevation, siteFrame, solarDirection, solarElevation } from './sky'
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
