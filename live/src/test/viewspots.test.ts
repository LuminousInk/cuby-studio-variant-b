import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { HOMES } from '../model/homes'
import { viewMoves } from './viewspots'

// Not an assertion: writes the walk-view moves for tools/apply-views.mjs.
it('computes walk viewpoint moves', () => {
  writeFileSync('src/test/view-moves.json', JSON.stringify(Object.fromEntries(HOMES.map((h) => [h.id, viewMoves(h)])), null, 1))
}, 60000)
