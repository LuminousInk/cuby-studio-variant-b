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
