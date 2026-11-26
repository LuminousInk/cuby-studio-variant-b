import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { laRebuild } from '../model/homes/laRebuild'
import { brief } from './brief'
import { lintSpec } from './lintHarness'

// For the layout driver: refresh docs/layout/la-rebuild.md and the violation list of this home only.
it('la-rebuild: writes brief + lint report', () => {
  writeFileSync('docs/layout/la-rebuild.md', brief(laRebuild))
  writeFileSync('src/test/lint-la-rebuild.json', JSON.stringify(lintSpec(laRebuild)))
  writeFileSync('src/test/furniture-la-rebuild.json', JSON.stringify(laRebuild.furniture ?? []))
}, 60000)
