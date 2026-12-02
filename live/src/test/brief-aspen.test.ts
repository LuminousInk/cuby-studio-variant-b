import { expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { undersideAt } from '../builder/roofs'
import { makeGround } from '../landscape/terrain'
import { HOMES } from '../model/homes/all'
import { aspen } from '../model/homes/aspen'
import { brief } from './brief'

// For the layout driver: refresh docs/layout/aspen.md (rooms, walls, openings, furniture, room maps and the
// current lint violations of this home only).
it('aspen: writes brief', () => {
  writeFileSync('docs/layout/aspen.md', brief(aspen).replace(/[ \t]+$/gm, ''))
}, 60000)

it('aspen: appears second in the collection with the architect’s program', () => {
  expect(HOMES[1]?.id).toBe('aspen')
  expect(aspen.facts).toMatchObject({ beds: 6, baths: 5.5, sqft: 4375, width: "111'", stories: 2 })
  const [main, lower] = aspen.levels
  expect(main.walls.flatMap((wall) => wall.openings ?? []).filter((o) => o.kind === 'garage')).toHaveLength(4)
  expect(lower.elevation).toBe(-2.79)
  expect(lower.stairs).toHaveLength(2)
  const [ax, az] = main.corners.aNW
  const [bx, bz] = main.corners.aNE
  expect(Math.atan2(bz - az, bx - ax) * 180 / Math.PI).toBeCloseTo(20)
  const roof = aspen.roofs.find((r) => r.id === 'roof-adu')!
  expect(undersideAt(roof, ax, az)).toBeCloseTo(roof.ridge)
  expect(undersideAt(roof, bx, bz)).toBeCloseTo(roof.ridge)
})

it('aspen: the driveway and both walk-out thresholds meet their respective grades', () => {
  const ground = makeGround(aspen.site)
  const driveway = ground(14, -10.15)
  expect(driveway).toBeCloseTo(-0.12)
  for (const [x, z] of [[-10.6, 9.3], [3, 12.35], [-4.65, 16.7]]) {
    expect(ground(x, z)).toBeCloseTo(aspen.levels[1].elevation - 0.16)
    expect(driveway - ground(x, z)).toBeCloseTo(2.83)
  }
  expect(ground(0, 60)).toBeLessThan(ground(0, 12.4))
  for (const id of ['west-terrace', 'east-terrace']) {
    expect(aspen.platforms?.find((p) => p.id === id)?.top).toBeCloseTo(aspen.levels[1].elevation - 0.02)
  }
  expect(aspen.site.ocean).toBe(true)
})
