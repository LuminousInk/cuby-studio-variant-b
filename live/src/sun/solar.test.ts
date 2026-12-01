import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { siteFrame, siteYaw, solarDirection } from '../engine/sky'
import { civilInstant, civilMinutes, DEFAULT_SOLAR_SITE as site, solarEvents, solarPosition, sunVector } from './solar'

// NOAA GML web calculator at Pacific Palisades, 12:00 local civil time in 2026.
// The calculator displays atmosphere-corrected elevation. The model also gives geometric elevation.
const reference = [
  { date: '2026-03-20', offset: '-07:00', az: 153.8151, el: 53.1126, decl: 0.0720, eot: -7.3466, rise: 417.52, set: 1145.90, noon: 781.59 },
  { date: '2026-06-21', offset: '-07:00', az: 127.2589, el: 73.8126, decl: 23.4375, eot: -1.8877, rise: 343.21, set: 1208.79, noon: 775.90 },
  { date: '2026-09-22', offset: '-07:00', az: 159.6818, el: 54.3269, decl: 0.0837, eot: 7.3637, rise: 402.34, set: 1130.59, noon: 766.91 },
  { date: '2026-12-21', offset: '-08:00', az: 182.0803, el: 32.5137, decl: -23.4378, eot: 1.7578, rise: 415.80, set: 1008.89, noon: 712.10 },
]

describe('NOAA solar ephemeris', () => {
  it.each(reference)('matches NOAA at local noon and at the horizon on $date', ({ date, offset, az, el, decl, eot, rise, set, noon }) => {
    const time = civilInstant(date, 720, site.timeZone)
    expect(time).toBe(Date.parse(date + 'T12:00:00' + offset))
    const position = solarPosition(time, site)
    expect(Math.abs(position.azimuth - az)).toBeLessThan(0.1)
    expect(Math.abs(position.apparentElevation - el)).toBeLessThan(0.1)
    expect(Math.abs(position.declination - decl)).toBeLessThan(0.1)
    expect(Math.abs(position.equationOfTime - eot)).toBeLessThan(0.1)
    const events = solarEvents(date, site)
    for (const [event, minute] of [[events.sunrise, rise], [events.solarNoon, noon], [events.sunset, set]] as const) {
      expect(event).not.toBeNull()
      expect(Math.abs(civilMinutes(event!, site.timeZone) - minute)).toBeLessThan(1)
    }
  })

  it('resolves the Pacific spring gap and fall overlap', () => {
    const zone = site.timeZone
    expect(civilInstant('2026-03-08', 150, zone)).toBe(Date.parse('2026-03-08T03:30:00-07:00'))
    expect(civilInstant('2026-11-01', 90, zone)).toBe(Date.parse('2026-11-01T01:30:00-07:00'))
    expect(civilInstant('2026-11-02', 0, zone) - civilInstant('2026-11-01', 0, zone)).toBe(25 * 3600_000)
  })

  it('reports missing horizon crossings during polar day and night', () => {
    const arctic = { latitude: 80, longitude: 0, timeZone: 'UTC' }
    for (const date of ['2026-06-21', '2026-12-21']) {
      const events = solarEvents(date, arctic)
      expect(events.sunrise).toBeNull()
      expect(events.sunset).toBeNull()
      expect(events.solarNoon).not.toBeNull()
    }
  })

  it('agrees with the geometric Takram sky direction over the engine reference day', () => {
    const azimuth = 31, elevation = 22
    const frame = siteFrame(azimuth, elevation).invert()
    const yaw = siteYaw(azimuth, elevation)
    const midnight = civilInstant('2026-09-20', 0, site.timeZone)
    let maxError = 0
    for (let hour = 5; hour <= 22.5; hour += 0.25) {
      const comparison = new Vector3(...sunVector(solarPosition(midnight + hour * 3600_000, site), yaw))
      const engine = solarDirection(hour).transformDirection(frame)
      maxError = Math.max(maxError, engine.angleTo(comparison) * 180 / Math.PI)
    }
    expect(maxError).toBeLessThan(0.1)
  })
})
