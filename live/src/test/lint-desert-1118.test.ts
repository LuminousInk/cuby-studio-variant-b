import { expect, it } from 'vitest'
import { desertThree } from '../model/homes/desertThree'
import { lintSpec, fmt } from './lintHarness'
import budget from './lint-budget.json'

// Layout lint ratchet for one home: the number of problems may only go down (src/test/lint-budget.json), and the
// home must stay furnished. The listed problems are printed when the budget is exceeded.
it('desert-1118: no new layout problems', () => {
  const v = lintSpec(desertThree).map(fmt)
  expect(v.length, v.join('\n')).toBeLessThanOrEqual((budget as Record<string, number>)['desert-1118'])
}, 60000)
it('desert-1118: keeps its furniture', () => {
  expect(desertThree.furniture?.length ?? 0).toBeGreaterThanOrEqual(62)
})
