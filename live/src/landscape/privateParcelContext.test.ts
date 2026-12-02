import { expect, it } from 'vitest'
import type { SiteSpec, V2 } from '../model/spec'
import { parcelArrival, parcelFrontage } from './privateParcelContext'

it('connects the authored garage and steps to the appropriate edges of a curved street', () => {
  // Synthetic local geometry exercises an adjacent street and a crossing road.
  const site: SiteSpec = {
    climate: 'palisades', sky: 'day', sunAzimuth: 180, sunElevation: 45, ground: 'gravel',
    paths: [
      { id: 'drive', kind: 'drive', width: 3, pts: [[0, 2], [0, 15]] },
      { id: 'walk', kind: 'pavers', width: 1.2, pts: [[7, 3], [7, 14], [0, 14]] },
    ],
  }
  const boundary: V2[] = [[-5, -5], [12, -5], [12, 6], [-5, 6]]
  const frontage = parcelFrontage([
    { width: 6, points: [[-20, 11], [0, 11], [20, 12]] },
    { width: 4, points: [[-15, 30], [-15, -30]] },
  ], 11, [0, 2.25])
  const arrival = parcelArrival(site, frontage, boundary)
  const [drive, entry] = arrival.paths
  expect(drive.pts[0][1]).toBeLessThan(2)
  expect(drive.pts.at(-1)![1]).toBeCloseTo(frontage.curb(0), 1)
  expect(entry.pts.at(-1)![1] - frontage.back(7)).toBeCloseTo(0.06, 5)
  expect(frontage.curb(7)).toBeGreaterThan(frontage.curb(-4))
  expect(arrival.frontBeds).toHaveLength(3)
  for (const { poly } of arrival.frontBeds) for (const [x, z] of poly) {
    expect(z).toBeLessThan(frontage.back(x))
    expect(Math.abs(x)).toBeGreaterThan(1.5)
    expect(Math.abs(x - 7)).toBeGreaterThan(0.6)
  }
})
