import { describe, expect, it } from 'vitest'
import type { LevelSpec, V2 } from '../model/spec'
import { archToHome, homeToArch } from '../model/arch'
import { planHome } from '../model/planHome'
import { drawingSet, writeSvg } from '../export/drawings'
import { writeDxf } from '../export/dxf'
import { makeExportModel } from '../export/geometry'
import { addLevel, drawRoof, moveLevel, setDimension } from './drafting'
import { deleteWall, History, moveCorners, wallLength } from './ops'
import { drawWall, exactWallAnchor, roomGeometry, wallAnchor } from './planGeometry'
import { refreshWallRooms, syncDetectedRooms, wallFaces } from './roomDetection'
import { parseLength } from './units'

function enclosure(): LevelSpec {
  return {
    id: 'ground', name: 'Ground floor', elevation: 0.25, ceiling: 2.65, autoRooms: true,
    corners: { a: [0, 0], b: [8, 0], c: [8, 6], d: [0, 6] },
    walls: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a']].map(([a, b]) => ({ id: 'wall-' + a, a, b, autoOutside: true })),
    rooms: [],
  }
}

describe('wall drafting', () => {
  it.each([['3', 3], ['240cm', 2.4], ['2400 mm', 2.4], ['5 ft 11 in', 1.8034], ['5′-11″', 1.8034], ['30in', 0.762]])(
    'parses %s as metres', (entry, metres) => expect(parseLength(entry)).toBeCloseTo(metres, 8),
  )

  it('rejects incomplete lengths and non-positive values', () => {
    for (const input of ['', 'feet', '1 in cm', '-4 m', '0ft', 'Infinity', '1e5']) expect(parseLength(input)).toBeNull()
  })

  it('supports free, grid and angle targets, and aligns a T-junction onto its host', () => {
    const floor = enclosure()
    expect(wallAnchor(floor, [3.03, 3.17], 0.2, undefined, undefined, 'off').point).toEqual([3.03, 3.17])
    expect(wallAnchor(floor, [3.03, 3.17], 0.2).point).toEqual([3.0500000000000003, 3.1500000000000004])
    expect(wallAnchor(floor, [3.2, 3], 0.2, [2, 3], undefined, 'angles').point).toEqual([3.2, 3])
    const joined = wallAnchor(floor, [3.18, 5.96], 0.25, [3, 0], undefined, 'lines')
    expect(joined).toEqual({ point: [3, 6], wallId: 'wall-c', guides: [{ from: [3, 0], to: [3, 6], axis: 0 }] })
  })

  it('keeps typed lengths exact next to a corner', () => {
    const floor = enclosure()
    const home = planHome('test', 'Test', [floor])
    const start = { point: [0, 0] as V2, corner: 'a' }
    const end = exactWallAnchor(floor, start.point, [8, 0], 7.95)!
    expect(end).toEqual({ point: [7.95, 0] })
    const edit = drawWall(home, floor.id, start, end, true)!
    const next = edit.spec.levels[0]
    expect(wallLength(next, next.walls.at(-1)!)).toBeCloseTo(7.95, 8)
    expect(exactWallAnchor(floor, start.point, [8, 0], 8)?.corner).toBe('b')
  })
})

describe('rooms from walls', () => {
  it('ignores open tails, finds both cuts at intersections and excludes low walls', () => {
    const L = enclosure()
    Object.assign(L.corners, { north: [4, 0], south: [4, 6], west: [0, 3], east: [8, 3], tip: [2, 1] })
    L.walls.push({ id: 'tail', a: 'a', b: 'tip' }, { id: 'vertical', a: 'north', b: 'south' },
      { id: 'horizontal', a: 'west', b: 'east' })
    expect(wallFaces(L).faces).toHaveLength(4)
    let i = 0
    syncDetectedRooms(L, () => 'room-' + ++i)
    expect(roomGeometry(L).map((r) => r.area)).toEqual([12, 12, 12, 12])
    L.walls.at(-1)!.low = true
    syncDetectedRooms(L, () => 'room-' + ++i)
    expect(roomGeometry(L).map((r) => r.area)).toEqual([24, 24])
    expect(Object.values(L.corners)).not.toContainEqual([4, 3])
  })

  it('preserves room settings through wall moves, and undo restores the enclosure after deletion', () => {
    const L = enclosure()
    syncDetectedRooms(L, () => 'living')
    Object.assign(L.rooms[0], { name: 'Great room', floor: 'stone' })
    const home = planHome('test', 'Test', [L])
    const history = new History(home)
    const moved = refreshWallRooms(moveCorners(home, L.id, { c: [8, 7], d: [0, 7] }), L.id)
    history.push(moved)
    expect(roomGeometry(moved.levels[0])[0]).toMatchObject({ area: 56, room: { id: 'living', name: 'Great room', floor: 'stone' } })
    expect(moved.levels[0].walls.map((w) => w.outside)).toEqual(['left', 'left', 'left', 'left'])
    history.push(refreshWallRooms(deleteWall(moved, L.id, 'wall-a'), L.id))
    expect(history.current.levels[0].rooms).toHaveLength(0)
    expect(history.undo()).toBe(moved)
    expect(history.redo()?.levels[0].rooms).toHaveLength(0)
  })

  it('lets traced and imported room outlines take precedence', () => {
    const L = enclosure()
    const authored = { id: 'traced', name: 'Kitchen', kind: 'kitchen' as const, poly: ['a', 'b', 'c', 'd'] }
    L.rooms.push(authored)
    syncDetectedRooms(L, () => 'auto')
    expect(L.rooms).toEqual([authored])
    expect(L.rooms[0]).toBe(authored)
  })
})

it('duplicates level-local IDs and reorders physical levels while keeping objects on their floors', () => {
  const L = enclosure()
  L.walls[0].top = 2.9
  L.walls[0].openings = [{ id: 'door', kind: 'door', at: 4, width: 0.9, head: 2.1, sill: 0 }]
  syncDetectedRooms(L, () => 'room')
  const home = planHome('test', 'Test', [L])
  home.furniture = [{ id: 'chair', type: 'chair', x: 1, z: 1, y: 0.25 }]
  const { spec, id } = addLevel(home, L.id)
  const [ground, copy] = spec.levels
  expect(copy.walls[0].id).not.toEqual(ground.walls[0].id)
  expect(copy.walls[0].openings?.[0].id).not.toBe('door')
  expect(copy.corners[copy.walls[0].a]).toEqual([0, 0])
  expect(copy.rooms[0].poly.every((p) => copy.corners[p])).toBe(true)
  expect(copy.walls[0].top! - copy.elevation).toBeCloseTo(2.65)
  expect(spec.furniture?.[1]).toMatchObject({ level: id, y: copy.elevation })
  const moved = moveLevel(spec, id, -1)!
  expect(moved.levels.map((l) => l.id)).toEqual([id, L.id])
  expect(moved.levels.map((l) => l.elevation)).toEqual([ground.elevation, copy.elevation])
  expect(moved.furniture?.map((f) => [f.level, f.y])).toEqual([[L.id, copy.elevation], [id, ground.elevation]])
})

it('round-trips live rooms, edited roofs, levels and pinned dimensions through text plans and drawing exports', () => {
  const L = enclosure()
  syncDetectedRooms(L, () => 'room')
  let home = planHome('test', 'Test', [L])
  home = setDimension(home, L.id, { a: [0, 0], b: [5, 5], offset: -0.25, text: 'Diagonal check' })
  const upper = addLevel(home, L.id)
  // Replace the generated default with a roof drawn on the upper floor.
  home = drawRoof({ ...upper.spec, roofs: [] }, upper.id, [0, 0], [8, 6])!
  home.roofs[0] = { ...home.roofs[0], kind: 'gable', dir: 'ns', ridge: home.roofs[0].eave + 0.75 }
  const parsed = archToHome(homeToArch(home).arch)
  expect(parsed.home, JSON.stringify(parsed.diagnostics)).not.toBeNull()
  expect(parsed.home!.roofs).toEqual(home.roofs)
  expect(parsed.home!.levels.map((l) => l.id)).toEqual(home.levels.map((l) => l.id))
  expect(parsed.home!.levels[0]).toMatchObject({ autoRooms: true, dimensions: home.levels[0].dimensions })
  expect(parsed.home!.levels[0].rooms[0].autoFromWalls).toBe(true)
  expect(parsed.home!.levels[0].walls[0].autoOutside).toBe(true)
  const model = makeExportModel(parsed.home!)
  expect(writeSvg(drawingSet(model)[0])).toContain('Diagonal check')
  expect(writeDxf(model)).toContain('Diagonal check')
})
