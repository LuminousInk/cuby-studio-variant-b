import { expect, it } from 'vitest'
import { woodland } from '../model/homes/woodland'
import { lintSpec, fmt } from './lintHarness'
import budget from './lint-budget.json'

// Layout lint ratchet for one home: the number of problems may only go down (src/test/lint-budget.json), and the
// home must stay furnished. The listed problems are printed when the budget is exceeded.
it('woodland-modern: no new layout problems', () => {
  const v = lintSpec(woodland).map(fmt)
  expect(v.length, v.join('\n')).toBeLessThanOrEqual((budget as Record<string, number>)['woodland-modern'])
}, 60000)
it('woodland-modern: keeps its furniture', () => {
  expect(woodland.furniture?.length ?? 0).toBeGreaterThanOrEqual(45)
})
