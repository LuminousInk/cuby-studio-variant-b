import { expect, it } from 'vitest'
import { HOMES } from '../model/homes'
import { modernFarmhouse } from '../model/homes/modernFarmhouse'
import { fmt, lintSpec } from './lintHarness'
import budget from './lint-budget.json'

it('Modern Farmhouse meets its layout budget', () => {
  const violations = lintSpec(modernFarmhouse).map(fmt)
  expect(violations.length, violations.join('\n')).toBeLessThanOrEqual(budget['modern-farmhouse'])
})

it('Modern Farmhouse is the third home and stays furnished', () => {
  expect(HOMES[2]).toBe(modernFarmhouse)
  const furniture = modernFarmhouse.furniture ?? []
  expect(furniture.length).toBeGreaterThanOrEqual(60)
  expect(furniture.filter(({ type }) => type === 'bed')).toHaveLength(4)
  expect(furniture.filter(({ type }) => type === 'toilet')).toHaveLength(2)
})
