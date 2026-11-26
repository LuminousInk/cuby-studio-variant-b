import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { aspen } from '../model/homes/aspen'
import { brief } from './brief'

// For the layout driver: refresh docs/layout/aspen.md (rooms, walls, openings, furniture, room maps and the
// current lint violations of this home only).
it('aspen: writes brief', () => {
  writeFileSync('docs/layout/aspen.md', brief(aspen))
}, 60000)
