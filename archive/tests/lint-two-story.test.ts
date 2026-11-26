import { expect, it } from 'vitest'
import { twoStory } from '../model/homes/twoStory'
import { lintSpec, fmt } from './lintHarness'
import budget from './lint-budget.json'

// Layout lint ratchet for one home: the number of problems may only go down (src/test/lint-budget.json), and the
// home must stay furnished. The listed problems are printed when the budget is exceeded.
it('two-story: no new layout problems', () => {
  const v = lintSpec(twoStory).map(fmt)
  expect(v.length, v.join('\n')).toBeLessThanOrEqual((budget as Record<string, number>)['two-story'])
})
it('two-story: keeps its furniture', () => {
  expect(twoStory.furniture?.length ?? 0).toBeGreaterThanOrEqual(49)
})
