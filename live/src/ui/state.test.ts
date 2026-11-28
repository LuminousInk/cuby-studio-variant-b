import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes'
import { LA_REBUILD_STYLES } from '../model/homes/laRebuildStyles'
import { baseEstimate, packageGroups } from '../model/configuration'
import { interiorPalette } from '../engine/materials'
import { decodeState, encodeState } from './state'
import type { AppState } from './state'
import { wallKey } from '../model/exterior'

const aspen = HOMES.find(({ id }) => id === 'aspen')!

describe('configuration share codes', () => {
  it('preserves legacy finishes, time, hyphenated views and looks', () => {
    const code = 'cuby-woodland-modern-10000102-h60-primary-suite~editorial'
    const state = decodeState(code, HOMES)!
    expect(state.homeId).toBe('woodland-modern')
    expect(state.finishes.siding).toBe('smoked-oak')
    expect(state.finishes.interior).toBe('ash')
    expect(state.hour).toBe(18)
    expect(state.viewId).toBe('primary-suite')
    expect(state.upgrades).toEqual({})
    expect(state.look).toBe('Editorial')
    expect(state.sky).toBe('Fair')
    expect(encodeState(state).split('~')[0]).toBe(code.split('~')[0])
  })

  it('round-trips all five upgrade types with an exterior palette, view, look and sky', () => {
    const state: AppState = {
      homeId: aspen.id,
      finishes: { ...aspen.finishes, siding: 'weathered', interior: 'walnut' },
      upgrades: { flooring: 'smoked', kitchen: 'dark', solar: 'panels', landscaping: 'garden', adu: 'guest' },
      hour: 16.5,
      look: 'Golden',
      sky: 'Marine layer',
      viewId: 'roof-deck',
    }
    expect(decodeState('#' + encodeState(state), HOMES)).toEqual(state)
  })

  it('round-trips two styles and individual wall finishes with legacy packages and views', () => {
    const oldCode = 'cuby-aspen-01000000-h60-roof-deck~golden!honey'
    const state = decodeState(oldCode, HOMES)!
    const level = aspen.levels.find((entry) => entry.walls.filter((wall) => wall.outside).length >= 2)!
    const [first, second] = level.walls.filter((wall) => wall.outside)
    state.exterior = {
      primary: 'charred:carbon',
      secondary: 'white-brick:cream',
      walls: { [wallKey(level.id, first.id)]: 'ledgestone:slate', [wallKey(level.id, second.id)]: 'authored:metal' },
    }
    expect(decodeState('#' + encodeState(state), HOMES)).toEqual(state)
  })

  it('round-trips every LA Rebuild style and upgrades legacy palette links', () => {
    const home = HOMES.find(({ id }) => id === 'la-rebuild')!
    const start = decodeState('cuby-la-rebuild-zzzzzzz1', HOMES)!
    expect(start.finishes.interior).toBe('mid-century-modern')
    for (const { id } of LA_REBUILD_STYLES) {
      const state = { ...start, finishes: { ...home.finishes, interior: id } }
      expect(decodeState(encodeState(state), HOMES)).toEqual(state)
    }
  })

  it('ignores invalid exterior styles, wall ids and malformed encoded fields', () => {
    const level = aspen.levels.find((entry) => entry.walls.some((wall) => wall.outside))!
    const key = wallKey(level.id, level.walls.find((wall) => wall.outside)!.id)
    const state = decodeState(`cuby-aspen@fake:natural,stucco:sand,no-wall=oak:smoked,%Q=oak:smoked,${encodeURIComponent(key)}=oak:honey`, HOMES)
    expect(state?.exterior).toEqual({ secondary: 'stucco:sand', walls: { [key]: 'oak:honey' } })
  })

  it('ignores unavailable and unknown selections while retaining valid ones', () => {
    const restored = decodeState('cuby-woodland-modern!fake.dark.panels.garden.guest', HOMES)
    expect(restored?.upgrades).toEqual({ kitchen: 'dark', landscaping: 'garden' })
  })
})

describe('home package catalog', () => {
  for (const home of HOMES) {
    it(`includes the authored ${home.name} specification in its base estimate`, () => {
      const groups = packageGroups(home, home.finishes, {})
      expect(groups.every(({ selected }) => selected.delta === 0)).toBe(true)
      expect(groups.some(({ key }) => key === 'adu')).toBe(home.id === 'aspen')
      for (const group of groups) {
        for (const option of group.options) {
          if (group.key === 'interior') expect(interiorPalette(option.id).label).toBe(option.name)
        }
      }
    })
  }

  it('uses the listed starting price when the plan has one', () => {
    expect(baseEstimate({ ...aspen, facts: { ...aspen.facts, price: 'From $1.25M' } }).price).toBe(1_250_000)
    expect(baseEstimate(aspen).price).toBe(aspen.facts.sqft * 485)
  })
})
