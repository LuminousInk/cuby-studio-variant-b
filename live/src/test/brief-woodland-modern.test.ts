import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { woodland } from '../model/homes/woodland'
import { brief } from './brief'
import { lintSpec } from './lintHarness'

// For the layout driver: refresh docs/layout/woodland-modern.md and the violation list of this home only.
it('woodland-modern: writes brief + lint report', () => {
  writeFileSync('docs/layout/woodland-modern.md', brief(woodland))
  writeFileSync('src/test/lint-woodland-modern.json', JSON.stringify(lintSpec(woodland)))
  writeFileSync('src/test/furniture-woodland-modern.json', JSON.stringify(woodland.furniture ?? []))
}, 60000)
