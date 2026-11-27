import { expect, it } from 'vitest'
import { aspen } from '../model/homes/aspen'
import { lintSpec, fmt } from './lintHarness'
import budget from './lint-budget.json'

// Layout lint ratchet for one home: the number of problems may only go down (src/test/lint-budget.json), and the
// home must stay furnished. The listed problems are printed when the budget is exceeded.
it('aspen: no new layout problems', () => {
  const v = lintSpec(aspen).map(fmt)
  expect(v.length, v.join('\n')).toBeLessThanOrEqual((budget as Record<string, number>)['aspen'] ?? 0)
}, 60000)
it('aspen: keeps its furniture', () => {
  expect(aspen.furniture?.length ?? 0).toBeGreaterThanOrEqual(120)
})
