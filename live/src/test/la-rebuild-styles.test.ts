import { writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { newCollectionHome } from '../editor/drawingImport'
import { furnitureScan } from '../furniture/catalog'
import { relayoutRoom } from '../layout/relayout'
import { packageGroups } from '../model/configuration'
import { laRebuild } from '../model/homes/laRebuild'
import { hasLaInteriors, LA_REBUILD_STYLES, laInteriorInventory, laOutdoorFurniture, laSpecWithInterior, laStyledFurniture } from '../model/homes/laRebuildStyles'
import type { FurnitureItem } from '../model/spec'
import { fmt, lintContext } from './lintHarness'

const regenerate = process.env.SOLVE_LA_INTERIORS === '1'

it.each(LA_REBUILD_STYLES)('$id has its full inventory and passes layout lint', ({ id }) => {
  const furniture = laStyledFurniture(id)
  const L = lintContext({ ...laRebuild, furniture })
  expect(furniture).toHaveLength(Object.values(laInteriorInventory(id)).flat().length + laOutdoorFurniture.length)
  expect(L.lint().map(fmt)).toEqual([])
})

it('keeps the five authored finish and furniture recipes distinct', () => {
  const cues = LA_REBUILD_STYLES.map(({ palette, furniture }) => [
    palette.floorAlbedo!.color, palette.cabinetTint, palette.counter, palette.rug,
    furniture.sofa.model ?? furniture.sofa.style, furniture.pendant.style, furniture.art[0],
  ])
  for (let i = 0; i < cues.length; i++) {
    for (let j = i + 1; j < cues.length; j++) {
      expect(cues[i].filter((cue, index) => cue !== cues[j][index]).length).toBeGreaterThanOrEqual(5)
    }
  }
})

it('traces the stepped rear bedroom, offset garage and six-post deck from the source plan', () => {
  const { walls, corners, rooms } = laRebuild.levels[0]
  expect(corners.garageFrontLeft[1]).toBeGreaterThan(corners.frontLeft[1])
  expect(corners.eastBedroom[1]).toBe(corners.bathSouth[1])
  expect(rooms.find(({ id }) => id === 'bath')?.poly).toContain('eastBath')
  const deck = laRebuild.platforms?.find(({ id }) => id === 'deck')
  expect(deck?.poly[2][0]! - deck?.poly[1][0]!).toBeCloseTo(21.167 * 0.3048, 1)
  expect(deck?.poly[0][1]! - deck?.poly[1][1]!).toBeCloseTo(11.333 * 0.3048, 1)
  expect(laRebuild.roofs.find(({ id }) => id === 'roof-deck')?.posts).toHaveLength(6)
  const openings = walls.flatMap(({ openings = [] }) => openings)
  expect(openings.filter(({ kind }) => kind === 'slider').map(({ id }) => id)).toEqual(['m-slider'])
  expect(openings.filter(({ kind }) => kind === 'window')).toHaveLength(4)
})

it('switches complete layouts and preserves edits made on the active style', () => {
  const first = laSpecWithInterior(laRebuild, 'japandi')
  expect(first.furniture).toEqual(laStyledFurniture('japandi'))
  const edited = { ...first, furniture: first.furniture?.filter(({ id }) => id !== 'living-plant').map((item) =>
    item.id === 'sofa' ? { ...item, x: item.x + 0.1 } : item) }
  const next = laSpecWithInterior(edited, 'coastal').furniture!
  expect(next.find(({ id }) => id === 'sofa')).toEqual(edited.furniture?.find(({ id }) => id === 'sofa'))
  expect(next.some(({ id }) => id === 'living-plant')).toBe(false)
  expect(next.find(({ id }) => id === 'peninsula-pendant-1')?.p?.style).toBe('woven')
})

it('keeps the five interior styles when the plan is saved as a new home', () => {
  const copy = newCollectionHome(laRebuild, 'Client copy', false)
  expect(copy.id).not.toEqual(laRebuild.id)
  expect(hasLaInteriors(copy)).toBe(true)
  expect(packageGroups(copy, copy.finishes, {}).find(({ key }) => key === 'interior')?.options).toHaveLength(5)
  expect(laSpecWithInterior(copy, 'japandi').furniture).toEqual(laStyledFurniture('japandi'))
})

it('selects the intended Variant A scans for the style-specific sofas and keeps Japandi seating procedural', () => {
  const scan = (style: string, item: string) => furnitureScan(laStyledFurniture(style).find(({ id }) => id === item)!)?.key
  expect(scan('california-modern', 'sofa')).toBe('sofa_linen')
  expect(scan('california-modern', 'lounge')).toBeUndefined()
  expect(scan('japandi', 'lounge')).toBeUndefined()
  expect(scan('coastal', 'sofa')).toBe('sofa_beige')
  expect(scan('coastal', 'lounge')).toBeUndefined()
  expect(scan('warm-minimal-organic', 'lounge')).toBeUndefined()
})

/** SOLVE_LA_INTERIORS=1 npx vitest run src/test/la-rebuild-styles.test.ts -t 'solve and bake' */
it.skipIf(!regenerate)('solve and bake the style layouts', () => {
  const layouts: Record<string, unknown[]> = {}
  for (const { id } of LA_REBUILD_STYLES) {
    const inventory = laInteriorInventory(id)
    const original = [...Object.values(inventory).flat(), ...laOutdoorFurniture]
    const L = lintContext({ ...laRebuild, furniture: original })
    let furniture = original
    for (const [roomId, pieces] of Object.entries(inventory)) {
      const byId = new Map(pieces.map((item) => [item.id, item]))
      const distance = (items: FurnitureItem[]) => items.reduce((total, item) => {
        const seed = byId.get(item.id)
        return seed ? total + Math.hypot(item.x - seed.x, item.z - seed.z) : total
      }, 0)
      const solve = (locked?: ReadonlySet<string>) => relayoutRoom(L, furniture, 'main', roomId, {
        seeds: [1, 4], maxMs: 500, locked,
      }).filter((candidate) => candidate.furniture.length === furniture.length).slice(0, 8)
        .map((candidate) => ({
          ...candidate, violations: L.lint(candidate.furniture).length,
          preference: candidate.score - 0.18 * distance(candidate.furniture),
        }))
        .sort((a, b) => a.violations - b.violations || b.preference - a.preference)

      // When both groups cannot move together, keep dining against the back wall and solve seating
      // around the occupied dining footprint. Preserve the whole inventory in either case.
      const dining = pieces.filter(({ id }) => /^dining-(?:table|chair)/.test(id)).map(({ id }) => id)
      const full = solve()[0]
      const candidate = full ?? (roomId === 'great' ? solve(new Set(dining))[0] : undefined)
      expect(candidate, `${id} / ${roomId} must have a complete layout`).toBeDefined()
      furniture = candidate!.furniture

    }
    expect(L.lint(furniture).map(fmt), id).toEqual([])
    layouts[id] = furniture.slice(0, original.length - laOutdoorFurniture.length).flatMap((item: FurnitureItem) => {
      const seed = original.find(({ id }) => id === item.id)
      if (JSON.stringify(seed) === JSON.stringify(item)) return []
      const { id, x, z, y, rot, p } = item
      return [{ id, x, z, y, rot, ...(item.type === 'rug' && { len: p?.len, wid: p?.wid }) }]
    })
  }
  const rows = Object.entries(layouts).map(([id, pieces]) =>
    `  "${id}": [\n${pieces.map((piece) => '    ' + JSON.stringify(piece)).join(',\n')}\n  ]`)
  writeFileSync('src/model/homes/laRebuildLayouts.json', `{\n${rows.join(',\n')}\n}\n`)
}, 180000)
