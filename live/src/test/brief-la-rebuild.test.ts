import { it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { laRebuild } from '../model/homes/laRebuild'
import { brief } from './brief'
import { lintSpec } from './lintHarness'

it('la-rebuild: writes brief + lint report', () => {
  mkdirSync('../docs-private', { recursive: true })
  writeFileSync('../docs-private/la-rebuild-layout-lint.md', brief(laRebuild))
  writeFileSync('src/test/lint-la-rebuild.json', JSON.stringify(lintSpec(laRebuild)))
  writeFileSync('src/test/furniture-la-rebuild.json', JSON.stringify(laRebuild.furniture ?? []))
}, 60000)
