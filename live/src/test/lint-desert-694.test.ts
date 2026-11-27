import { expect, it } from 'vitest'
import { desertOne } from '../model/homes/desertOne'
import { lintSpec, fmt } from './lintHarness'
import budget from './lint-budget.json'

// Layout lint ratchet for one home: the number of problems may only go down (src/test/lint-budget.json), and the
// home must stay furnished. The listed problems are printed when the budget is exceeded.
it('desert-694: no new layout problems', () => {
  const v = lintSpec(desertOne).map(fmt)
  expect(v.length, v.join('\n')).toBeLessThanOrEqual((budget as Record<string, number>)['desert-694'])
}, 60000)
it('desert-694: keeps its furniture', () => {
  expect(desertOne.furniture?.length ?? 0).toBeGreaterThanOrEqual(39)
})
