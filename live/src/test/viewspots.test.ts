import { expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { HOMES } from '../model/homes'
import { viewMoves, walkViewFailures } from './viewspots'

it('reports suggested walk viewpoint moves for layout editing', () => {
  writeFileSync('src/test/view-moves.json', JSON.stringify(Object.fromEntries(HOMES.map((home) => [home.id, viewMoves(home)])), null, 1))
}, 60000)

it.each(HOMES)('$id opens walk views on a clear, composed frame', async (home) => {
  expect(await walkViewFailures(home)).toEqual([])
}, 60000)

it('rejects the original LA Rebuild great-room view behind the wall return', async () => {
  const home = structuredClone(HOMES.find(({ id }) => id === 'la-rebuild')!)
  const great = home.views.find(({ id }) => id === 'great')!
  const floor = home.levels[0].elevation
  great.pos = [6.50, floor + 1.55, -2.48]
  great.target = [8.7, floor + 1.08, 1.1]
  great.fov = 70
  const failures = await walkViewFailures(home)
  expect(failures.some((failure) => failure.startsWith('great on phone'))).toBe(true)
}, 60000)
