import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { twoStory } from '../model/homes/twoStory'
import { brief } from './brief'
import { lintSpec } from './lintHarness'

// For the layout driver: refresh docs/layout/two-story.md and the violation list of this home only.
it('two-story: writes brief + lint report', () => {
  writeFileSync('docs/layout/two-story.md', brief(twoStory))
  writeFileSync('src/test/lint-two-story.json', JSON.stringify(lintSpec(twoStory)))
  writeFileSync('src/test/furniture-two-story.json', JSON.stringify(twoStory.furniture ?? []))
}, 60000)
