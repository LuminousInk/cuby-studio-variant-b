import { expect, it } from 'vitest'
import { laRebuild } from '../model/homes/laRebuild'
import { lintSpec, fmt } from './lintHarness'
import budget from './lint-budget.json'

// Layout lint ratchet for one home: the number of problems may only go down (src/test/lint-budget.json), and the
// home must stay furnished. The listed problems are printed when the budget is exceeded.
it('la-rebuild: no new layout problems', () => {
  const v = lintSpec(laRebuild).map(fmt)
  expect(v.length, v.join('\n')).toBeLessThanOrEqual((budget as Record<string, number>)['la-rebuild'])
}, 60000)
it('la-rebuild: keeps its furniture', () => {
  expect(laRebuild.furniture?.length ?? 0).toBeGreaterThanOrEqual(54)
})
