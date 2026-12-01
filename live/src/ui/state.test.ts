import { describe, expect, it } from 'vitest'
import { interiorPackages, packageSpec } from '../furniture/interiorPackages'
import { HOMES } from '../model/homes/all'
import { LA_REBUILD_STYLES } from '../model/homes/laRebuildStyles'
import { baseEstimate, packageGroups } from '../model/configuration'
import { interiorPalette } from '../engine/materials'
import { emptyWallPaint, paintRoom, paintWall, resolveWallFinish, wallRoomKey } from '../model/wallFinish'
import { decodeState, encodeState } from './state'
import type { AppState } from './state'
import { wallKey } from '../model/exterior'
import { faceColorKey } from '../model/surfaceColor'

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
    const wallPaint = paintRoom(start.wallPaint, wallRoomKey('main', 'great'), 13)
    for (const { id } of LA_REBUILD_STYLES) {
      const state = { ...start, finishes: { ...home.finishes, interior: id }, wallPaint }
      expect(decodeState(encodeState(state), HOMES)).toEqual(state)
    }
  })

  it('retains exact colour and finish data alongside legacy state fields', () => {
    const base = decodeState('cuby-woodland-modern', HOMES)!
    const face = faceColorKey(JSON.stringify(['main', 'living', 'right']))
    const state: AppState = { ...base, exterior: { primary: 'oak:honey' },
      colors: { trim: { hex: '#622f39', finish: 'matte' }, [face]: { hex: '#a1aa93', finish: 'limewash' } } }
    const code = encodeState(state)
    expect(decodeState(code, HOMES)).toEqual(state)
    const legacy = code.replace(/@c(%7B.*)$/, '@top@c$1')
    expect(legacy).not.toBe(code)
    expect(decodeState(legacy, HOMES)).toEqual(state)
    expect(decodeState(legacy.replace(/@c%7B.*$/, ''), HOMES)).toEqual({ ...state, colors: undefined })
  })

  it('share-links each design package with its matching furniture on every home', () => {
    for (const home of HOMES) {
      const packages = interiorPackages(home)
      expect(packages.length).toBeGreaterThanOrEqual(3)
      const sofas = packages.map(({ id }) => packageSpec(home, id).furniture
        ?.find(({ type }) => type === 'sofa' || type === 'sectional')?.p?.model)
      expect(new Set(sofas).size).toBe(packages.length)
      for (const { id } of packages) {
        const state = decodeState(`cuby-${home.id}`, HOMES)!
        state.finishes = { ...home.finishes, interior: id }
        expect(decodeState(encodeState(state), HOMES)).toEqual(state)
      }
    }
  })

  it('preserves exact times in URL hashes with a readable five-minute prefix', () => {
    const legacy = 'cuby-woodland-modern-10000102-h60-primary-suite'
    const state = { ...decodeState(legacy, HOMES)!, hour: 18.0123456789 }
    const url = new URL('https://cuby.example/')
    url.hash = encodeState(state)
    expect(url.hash).toBe('#' + legacy.replace('h60', 'h60:18.0123456789'))
    expect(decodeState(url.hash, HOMES)).toEqual(state)
    expect(decodeState(url.hash.replace('18.0123456789', 'invalid'), HOMES)?.hour).toBe(18)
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

  it('round-trips interior wall sides and room defaults with and without exterior paint', () => {
    const state = decodeState('cuby-aspen!smoked.dark.panels.garden.guest', HOMES)!
    const room = wallRoomKey('main', 'custom ! accents,=;')
    const face = { id: JSON.stringify(['main', 'shared ! partition', 'left']), room }
    state.wallPaint = paintWall(paintRoom(state.wallPaint, room, 13), face, 15)
    const url = new URL('https://cuby.example/')
    url.hash = encodeState(state)
    expect(decodeState(url.hash, HOMES)).toEqual(state)

    const level = aspen.levels.find((entry) => entry.walls.some((wall) => wall.outside))!
    const key = wallKey(level.id, level.walls.find((wall) => wall.outside)!.id)
    state.exterior = { primary: 'charred:carbon', walls: { [key]: 'oak:honey' } }
    url.hash = encodeState(state)
    const restored = decodeState(url.hash, HOMES)!
    expect(restored).toEqual(state)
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
