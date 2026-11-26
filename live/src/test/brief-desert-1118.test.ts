import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { desertThree } from '../model/homes/desertThree'
import { brief } from './brief'
import { lintSpec } from './lintHarness'

// For the layout driver: refresh docs/layout/desert-1118.md and the violation list of this home only.
it('desert-1118: writes brief + lint report', () => {
  writeFileSync('docs/layout/desert-1118.md', brief(desertThree))
  writeFileSync('src/test/lint-desert-1118.json', JSON.stringify(lintSpec(desertThree)))
  writeFileSync('src/test/furniture-desert-1118.json', JSON.stringify(desertThree.furniture ?? []))
}, 60000)
