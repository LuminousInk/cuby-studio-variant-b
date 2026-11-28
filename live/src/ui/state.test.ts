import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes'
import { baseEstimate, packageGroups } from '../model/configuration'
import { INTERIOR_PALETTES } from '../engine/materials'
import { emptyWallPaint, paintRoom, paintWall, resolveWallFinish, wallRoomKey } from '../model/wallFinish'
import { decodeState, encodeState, OPTIONS } from './state'
import type { AppState } from './state'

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
    expect(state.wallPaint).toEqual(emptyWallPaint())
    expect(state.look).toBe('Editorial')
    expect(state.sky).toBe('Fair')
    expect(encodeState(state).split('~')[0]).toBe(code.split('~')[0])
  })

  it('round-trips all five upgrade types with an exterior palette, view, look and sky', () => {
    const state: AppState = {
      homeId: aspen.id,
      finishes: { ...aspen.finishes, siding: 'weathered', interior: 'walnut' },
      upgrades: { flooring: 'smoked', kitchen: 'dark', solar: 'panels', landscaping: 'garden', adu: 'guest' },
      wallPaint: emptyWallPaint(),
      hour: 16.5,
      look: 'Golden',
      sky: 'Marine layer',
      viewId: 'roof-deck',
    }
    expect(decodeState('#' + encodeState(state), HOMES)).toEqual(state)
  })

  it('ignores unavailable and unknown selections while retaining valid ones', () => {
    const restored = decodeState('cuby-woodland-modern!fake.dark.panels.garden.guest', HOMES)
    expect(restored?.upgrades).toEqual({ kitchen: 'dark', landscaping: 'garden' })
  })

  it('round-trips wall sides and room defaults through the URL hash alongside upgrades', () => {
    const state = decodeState('cuby-aspen!smoked.dark.panels.garden.guest', HOMES)!
    const room = wallRoomKey('main', 'custom ! accents,=;')
    const face = { id: JSON.stringify(['main', 'shared ! partition', 'left']), room }
    state.wallPaint = paintWall(paintRoom(state.wallPaint, room, 13), face, 15)
    const url = new URL('https://cuby.example/')
    url.hash = encodeState(state)
    const restored = decodeState(url.hash, HOMES)!
    expect(restored.wallPaint).toEqual(state.wallPaint)
    expect(restored.upgrades).toEqual(state.upgrades)
    expect(encodeState(restored)).toBe(encodeState(state))
  })
})

describe('wall paint', () => {
  it('preserves individual finishes when changing a default and clears them on a whole-room paint', () => {
    const room = wallRoomKey('main', 'bed')
    const other = wallRoomKey('lower', 'bed')
    const face = { id: 'main-wall-left', room }
    const opposite = { id: 'main-wall-right', room: other }
    let paint = paintWall(paintRoom(emptyWallPaint(), room, 8), face, 0)
    paint = paintWall(paint, opposite, 14)
    paint = paintRoom(paint, room, 2)
    expect(resolveWallFinish(paint, face)).toBe(0)
    expect(resolveWallFinish(paint, opposite)).toBe(14)
    expect(paintWall(paint, face, 2).faces[face.id]).toBeUndefined()
    const wholeRoom = paintRoom(paint, room, 3, [face, opposite])
    expect(resolveWallFinish(wholeRoom, face)).toBe(3)
    expect(resolveWallFinish(wholeRoom, opposite)).toBe(14)
    expect(wholeRoom.faces[face.id]).toBeUndefined()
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
          for (const [key, value] of Object.entries(option.finishes ?? {})) {
            expect(OPTIONS[key as keyof typeof OPTIONS]).toContain(value)
          }
          if (group.key === 'interior') expect(INTERIOR_PALETTES[option.id]).toBeDefined()
        }
      }
    })
  }

  it('uses the listed starting price when the plan has one', () => {
    expect(baseEstimate({ ...aspen, facts: { ...aspen.facts, price: 'From $1.25M' } }).price).toBe(1_250_000)
    expect(baseEstimate(aspen).price).toBe(aspen.facts.sqft * 485)
  })
})
