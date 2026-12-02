import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { HOMES } from '../model/homes/all'
import { lintSpec } from './lintHarness'

// Not an assertion: dumps every home's violations to src/test/lint-report.json for review.
it('writes the layout lint report', () => {
  const out: Record<string, unknown> = {}
  for (const h of HOMES) out[h.id] = lintSpec(h)
  writeFileSync(new URL('./lint-report.json', import.meta.url), JSON.stringify(out, null, 1))
}, 60000)
