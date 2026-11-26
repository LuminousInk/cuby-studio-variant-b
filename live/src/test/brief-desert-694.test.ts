import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { desertOne } from '../model/homes/desertOne'
import { brief } from './brief'
import { lintSpec } from './lintHarness'

// For the layout driver: refresh docs/layout/desert-694.md and the violation list of this home only.
it('desert-694: writes brief + lint report', () => {
  writeFileSync('docs/layout/desert-694.md', brief(desertOne))
  writeFileSync('src/test/lint-desert-694.json', JSON.stringify(lintSpec(desertOne)))
  writeFileSync('src/test/furniture-desert-694.json', JSON.stringify(desertOne.furniture ?? []))
}, 60000)
