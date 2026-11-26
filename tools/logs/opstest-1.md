# opstest iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":6175,"output_tokens":23837,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.01522845,"allowance":0.00913707,"tokens":{"input":6175,"output":23837,"reasoning":16454,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/editor/ops.test.ts ===
import { describe, expect, it } from 'vitest'
import type { FurnitureItem, HomeSpec, LevelSpec, OpeningSpec, V2, WallSpec } from '../model/spec'
import {
  addFurniture,
  addOpening,
  addWall,
  deleteFurniture,
  deleteWall,
  History,
  moveCorner,
  nearestCorner,
  nearestWall,
  snap,
  splitWall,
  updateFurniture,
  updateOpening,
  wallLength,
} from './ops'

// ---------------------------------------------------------------------------------------------
// fixture: one 6 x 4 m room, four exterior walls a->b->c->d->a, one interior wall m1->m2,
// one room polygon, one roof, one piece of furniture.
// ---------------------------------------------------------------------------------------------

function fixture(): HomeSpec {
  return {
    id: 'test-home',
    name: 'Test Home',
    collection: 'test',
    tagline: 'a fixture',
    description: 'hand built fixture for ops tests',
    facts: { beds: 2, baths: 1, sqft: 1200, width: "20'", depth: "13'", stories: 1 },
    finishOptions: ['siding', 'roof'],
    finishes: {
      siding: '#d8d4cc',
      metal: '#3a3d40',
      stucco: '#e6e2da',
      roof: '#33373a',
      trim: '#f4f2ee',
      frames: 'black',
      door: '#2b2b2b',
      interior: '#efece6',
    },
    site: { climate: 'urban', sky: 'day', sunAzimuth: 180, sunElevation: 45, ground: 'lawn' },
    levels: [
      {
        id: 'L1',
        name: 'Main',
        elevation: 0,
        ceiling: 2.7,
        corners: {
          a: [0, 0],
          b: [6, 0],
          c: [6, 4],
          d: [0, 4],
          m1: [3, 0],
          m2: [3, 4],
        },
        walls: [
          { id: 'w1', a: 'a', b: 'b', thickness: 0.32, outside: 'right', cladding: 'siding' },
          { id: 'w2', a: 'b', b: 'c', thickness: 0.32, outside: 'right', cladding: 'siding' },
          { id: 'w3', a: 'c', b: 'd', thickness: 0.32, outside: 'right', cladding: 'siding' },
          { id: 'w4', a: 'd', b: 'a', thickness: 0.32, outside: 'right', cladding: 'siding' },
          { id: 'wi', a: 'm1', b: 'm2', thickness: 0.12 },
        ],
        rooms: [{ id: 'r1', name: 'Living', kind: 'living', poly: ['a', 'b', 'c', 'd'], floor: 'wood' }],
      },
    ],
    roofs: [
      {
        id: 'roof1',
        kind: 'flat',
        x: 3,
        z: 2,
        w: 6,
        d: 4,
        eave: 2.7,
        ridge: 2.7,
        dir: 'n',
        overhang: { n: 0.3, s: 0.3, e: 0.3, w: 0.3 },
      },
    ],
    furniture: [{ id: 'f1', type: 'sofa', x: 1, z: 1, rot: 0 }],
    views: [{ id: 'v1', name: 'Front', mode: 'orbit', pos: [3, 1.7, 12], target: [3, 1.2, 2] }],
  }
}

/** fixture with two openings on w1: a window at 1.0 m and a door at 4.5 m */
function fixtureWithOpenings(): HomeSpec {
  const spec = fixture()
  wallOf(spec, 'w1').openings = [
    { id: 'o-win', kind: 'window', at: 1, width: 1.4, sill: 0.85, head: 2.25, panes: 2 },
    { id: 'o-door', kind: 'door', at: 4.5, width: 0.9, sill: 0, head: 2.1 },
  ]
  return spec
}

// helpers that keep the tests friendly to strict / noUncheckedIndexedAccess settings -----------

function lvl(spec: HomeSpec, id = 'L1'): LevelSpec {
  const found = spec.levels.find((l) => l.id === id)
  if (!found) throw new Error(`missing level ${id}`)
  return found
}

function cornerAt(spec: HomeSpec, id: string): V2 {
  const c = lvl(spec).corners[id]
  if (!c) throw new Error(`missing corner ${id}`)
  return c
}

function wallOf(spec: HomeSpec, id: string): WallSpec {
  const w = lvl(spec).walls.find((x) => x.id === id)
  if (!w) throw new Error(`missing wall ${id}`)
  return w
}

function roomPoly(spec: HomeSpec, id: string): string[] {
  const r = lvl(spec).rooms.find((x) => x.id === id)
  if (!r) throw new Error(`missing room ${id}`)
  return r.poly
}

function itemOf(spec: HomeSpec, id: string): FurnitureItem {
  const f = (spec.furniture ?? []).find((x) => x.id === id)
  if (!f) throw new Error(`missing furniture ${id}`)
  return f
}

function openingOf(w: WallSpec, id: string): OpeningSpec {
  const o = (w.openings ?? []).find((x) => x.id === id)
  if (!o) throw new Error(`missing opening ${id}`)
  return o
}

function openingIds(w: WallSpec): string[] {
  return (w.openings ?? []).map((o) => o.id)
}

// ---------------------------------------------------------------------------------------------
// corners
// ---------------------------------------------------------------------------------------------

describe('moveCorner', () => {
  it('returns a new spec and leaves the input untouched', () => {
    const spec = fixture()
    const next = moveCorner(spec, 'L1', 'a', [1, 1])

    expect(next).not.toBe(spec)
    expect(next.levels).not.toBe(spec.levels)
    expect(lvl(next)).not.toBe(lvl(spec))
    expect(lvl(next).corners).not.toBe(lvl(spec).corners)

    expect(cornerAt(next, 'a')).toEqual([1, 1])
    expect(cornerAt(spec, 'a')).toEqual([0, 0])

    // everything else is unchanged
    expect(cornerAt(next, 'b')).toEqual([0, 6].reverse().reverse() ? [6, 0] : [6, 0])
    expect(lvl(next).walls).toEqual(lvl(spec).walls)
    expect(roomPoly(next, 'r1')).toEqual(['a', 'b', 'c', 'd'])
  })

  it('ignores unknown corner ids but still clones', () => {
    const spec = fixture()
    const next = moveCorner(spec, 'L1', 'nope', [9, 9])
    expect(next).not.toBe(spec)
    expect(lvl(next).corners).toEqual(lvl(spec).corners)
  })

  it('falls back to the first level for an unknown level id', () => {
    const spec = fixture()
    const next = moveCorner(spec, 'missing-level', 'a', [2, 2])
    expect(cornerAt(next, 'a')).toEqual([2, 2])
    expect(cornerAt(spec, 'a')).toEqual([0, 0])
  })
})

// ---------------------------------------------------------------------------------------------
// splitting walls
// ---------------------------------------------------------------------------------------------

describe('splitWall', () => {
  it('splits into two walls whose lengths sum to the original', () => {
    const spec = fixture()
    const originalLength = wallLength(lvl(spec), wallOf(spec, 'w1'))
    expect(originalLength).toBeCloseTo(6, 10)

    const res = splitWall(spec, 'L1', 'w1', 0.5)
    const next = res.spec
    const cornerId = res.corner
    expect(cornerId).toBeTruthy()
    if (!cornerId) throw new Error('splitWall returned no corner')

    expect(next).not.toBe(spec)
    const L = lvl(next)
    expect(L.walls).toHaveLength(lvl(spec).walls.length + 1)

    expect(cornerAt(next, cornerId)[0]).toBeCloseTo(3, 10)
    expect(cornerAt(next, cornerId)[1]).toBeCloseTo(0, 10)

    const first = L.walls.find((w) => w.a === 'a' && w.b === cornerId)
    const second = L.walls.find((w) => w.a === cornerId && w.b === 'b')
    if (!first || !second) throw new Error('split walls not found')

    expect(wallLength(L, first)).toBeCloseTo(3, 10)
    expect(wallLength(L, second)).toBeCloseTo(3, 10)
    expect(wallLength(L, first) + wallLength(L, second)).toBeCloseTo(originalLength, 10)

    // fresh ids, both derived from the original wall
    expect(first.id).not.toBe('w1')
    expect(second.id).not.toBe('w1')
    expect(first.id).not.toBe(second.id)
    expect(L.walls.find((w) => w.id === 'w1')).toBeUndefined()

    // the original wall is still intact in the input spec
    expect(lvl(spec).walls.filter((w) => w.id === 'w1')).toHaveLength(1)
    expect(cornerAt(spec, 'a')).toEqual([0, 0])
    expect(lvl(spec).corners[cornerId]).toBeUndefined()
  })

  it('keeps each opening on the correct wall with its absolute position preserved', () => {
    const spec = fixtureWithOpenings()
    const res = splitWall(spec, 'L1', 'w1', 0.5)
    const next = res.spec
    const cornerId = res.corner
    if (!cornerId) throw new Error('splitWall returned no corner')

    const L = lvl(next)
    const first = L.walls.find((w) => w.a === 'a' && w.b === cornerId)
    const second = L.walls.find((w) => w.a === cornerId && w.b === 'b')
    if (!first || !second) throw new Error('split walls not found')

    // window at 1.0 m stays on the first wall, still 1.0 m from corner a
    expect(openingIds(first)).toEqual(['o-win'])
    expect(openingOf(first, 'o-win').at).toBeCloseTo(1, 10)

    // door at 4.5 m moves to the second wall, now 1.5 m from the cut
    expect(openingIds(second)).toEqual(['o-door'])
    expect(openingOf(second, 'o-door').at).toBeCloseTo(1.5, 10)

    // absolute position along the original wall is preserved
    expect(cornerAt(next, cornerId)[0] + openingOf(second, 'o-door').at).toBeCloseTo(4.5, 10)

    // input openings are untouched
    expect(openingIds(wallOf(spec, 'w1'))).toEqual(['o-win', 'o-door'])
    expect(openingOf(wallOf(spec, 'w1'), 'o-door').at).toBeCloseTo(4.5, 10)
  })

  it('clamps the cut away from the ends and sends every opening to the long piece', () => {
    const spec = fixtureWithOpenings()
    const res = splitWall(spec, 'L1', 'w1', 0.01)
    const cornerId = res.corner
    if (!cornerId) throw new Error('splitWall returned no corner')
    const L = lvl(res.spec)

    expect(cornerAt(res.spec, cornerId)[0]).toBeCloseTo(0.1, 10)

    const first = L.walls.find((w) => w.a === 'a' && w.b === cornerId)
    const second = L.walls.find((w) => w.a === cornerId && w.b === 'b')
    if (!first || !second) throw new Error('split walls not found')

    expect(wallLength(L, first)).toBeCloseTo(0.1, 10)
    expect(wallLength(L, second)).toBeCloseTo(5.9, 10)
    expect(openingIds(first)).toEqual([])
    expect(openingIds(second)).toEqual(['o-win', 'o-door'])
    expect(openingOf(second, 'o-win').at).toBeCloseTo(0.9, 10)
    expect(openingOf(second, 'o-door').at).toBeCloseTo(4.4, 10)
  })

  it('inserts the new corner into room polygons between the original corners', () => {
    const spec = fixture()
    const res = splitWall(spec, 'L1', 'w1', 0.5)
    const cornerId = res.corner
    if (!cornerId) throw new Error('splitWall returned no corner')

    expect(roomPoly(res.spec, 'r1')).toEqual(['a', cornerId, 'b', 'c', 'd'])
    expect(roomPoly(spec, 'r1')).toEqual(['a', 'b', 'c', 'd'])
  })

  it('also inserts the corner when the room polygon runs b -> a', () => {
    const spec = fixture()
    lvl(spec).rooms[0].poly = ['b', 'a', 'd', 'c']
    const res = splitWall(spec, 'L1', 'w1', 0.5)
    const cornerId = res.corner
    if (!cornerId) throw new Error('splitWall returned no corner')

    expect(roomPoly(res.spec, 'r1')).toEqual(['b', cornerId, 'a', 'd', 'c'])
  })
})

// ---------------------------------------------------------------------------------------------
// openings
// ---------------------------------------------------------------------------------------------

describe('addOpening', () => {
  it('adds a default opening and returns its id', () => {
    const spec = fixture()
    const { spec: next, id } = addOpening(spec, 'L1', 'w2', 2, 'window')

    expect(next).not.toBe(spec)
    expect(wallOf(spec, 'w2').openings).toBeUndefined()

    const w2 = wallOf(next, 'w2')
    expect(w2.openings).toHaveLength(1)
    const o = openingOf(w2, id)
    expect(o.kind).toBe('window')
    expect(o.width).toBeCloseTo(1.4, 10)
    expect(o.sill).toBeCloseTo(0.85, 10)
    expect(o.head).toBeCloseTo(2.25, 10)
    expect(o.at).toBeCloseTo(2, 10)
  })

  it('clamps an opening that would overflow the wall end', () => {
    const spec = fixture()
    // w2 is b -> c: 4 m long
    const { spec: next, id } = addOpening(spec, 'L1', 'w2', 3.9, 'window')
    const o = openingOf(wallOf(next, 'w2'), id)

    expect(o.width).toBeCloseTo(1.4, 10)
    expect(o.at).toBeCloseTo(3.18, 10) // 4 - 1.4 / 2 - 0.12
    expect(o.at + o.width / 2).toBeLessThanOrEqual(4 - 0.12 + 1e-9)
  })

  it('clamps the width on a short wall', () => {
    const spec = addWall(fixture(), 'L1', [1, 1], [1.6, 1])
    const L = lvl(spec)
    const shortWall = L.walls[L.walls.length - 1]
    expect(shortWall).toBeDefined()
    expect(wallLength(L, shortWall)).toBeCloseTo(0.6, 10)

    const { spec: next, id } = addOpening(spec, 'L1', shortWall.id, 0.3, 'window')
    const o = openingOf(wallOf(next, shortWall.id), id)

    expect(o.width).toBeCloseTo(0.4, 10)
    expect(o.at).toBeCloseTo(0.32, 10)
  })

  it('is a no-op for an unknown wall', () => {
    const spec = fixture()
    const { spec: next } = addOpening(spec, 'L1', 'nope', 1, 'window')
    expect(next).not.toBe(spec)
    expect(lvl(next).walls).toEqual(lvl(spec).walls)
  })
})

describe('updateOpening', () => {
  it("clamps 'at' inside the wall", () => {
    const spec = fixtureWithOpenings()
    const next = updateOpening(spec, 'L1', 'w1', 'o-win', { at: 99 })
    const o = openingOf(wallOf(next, 'w1'), 'o-win')

    // 6 - 1.4 / 2 - 0.12
    expect(o.at).toBeCloseTo(5.18, 10)
    expect(o.at + o.width / 2).toBeLessThanOrEqual(6 - 0.12 + 1e-9)

    // untouched siblings and input
    expect(openingOf(wallOf(next, 'w1'), 'o-door').at).toBeCloseTo(4.5, 10)
    expect(openingOf(wallOf(spec, 'w1'), 'o-win').at).toBeCloseTo(1, 10)
  })

  it('re-clamps the position when the width grows', () => {
    const spec = fixtureWithOpenings()
    const next = updateOpening(spec, 'L1', 'w1', 'o-win', { width: 2 })
    const o = openingOf(wallOf(next, 'w1'), 'o-win')

    expect(o.width).toBeCloseTo(2, 10)
    expect(o.at).toBeCloseTo(1.12, 10) // 2 / 2 + 0.12
  })

  it('is a no-op for unknown openings and walls without openings', () => {
    const spec = fixtureWithOpenings()
    expect(lvl(updateOpening(spec, 'L1', 'w1', 'nope', { at: 2 })).walls).toEqual(lvl(spec).walls)
    expect(lvl(updateOpening(spec, 'L1', 'w2', 'o-win', { at: 2 })).walls).toEqual(lvl(spec).walls)
  })
})

// ---------------------------------------------------------------------------------------------
// walls
// ---------------------------------------------------------------------------------------------

describe('deleteWall', () => {
  it('removes the wall and prunes corners that nothing else uses', () => {
    const spec = fixture()
    const next = deleteWall(spec, 'L1', 'wi')
    const L = lvl(next)

    expect(L.walls.find((w) => w.id === 'wi')).toBeUndefined()
    expect(L.walls).toHaveLength(4)
    expect(lvl(spec).walls).toHaveLength(5)

    // m1 / m2 were only used by the interior wall -> orphaned
    expect(L.corners.m1).toBeUndefined()
    expect(L.corners.m2).toBeUndefined()
    expect(Object.keys(L.corners).sort()).toEqual(['a', 'b', 'c', 'd'])

    // input untouched
    expect(cornerAt(spec, 'm1')).toEqual([3, 0])
    expect(wallOf(spec, 'wi').id).toBe('wi')
  })

  it('keeps corners that are still referenced by room polygons', () => {
    const spec = fixture()
    const next = deleteWall(spec, 'L1', 'w1')
    const L = lvl(next)

    expect(L.walls).toHaveLength(4)
    expect(L.corners.a).toEqual([0, 0])
    expect(L.corners.b).toEqual([6, 0])
    expect(roomPoly(next, 'r1')).toEqual(['a', 'b', 'c', 'd'])
  })
})

// ---------------------------------------------------------------------------------------------
// furniture
// ---------------------------------------------------------------------------------------------

describe('furniture ops', () => {
  it('addFurniture appends an item and leaves the input alone', () => {
    const spec = fixture()
    const { spec: next, id } = addFurniture(spec, { type: 'chair', x: 2, z: 2, rot: 90, p: { w: 0.5 } })

    expect(next).not.toBe(spec)
    expect(spec.furniture).toHaveLength(1)
    expect(next.furniture).toHaveLength(2)

    const added = itemOf(next, id)
    expect(added.type).toBe('chair')
    expect(added.x).toBe(2)
    expect(added.z).toBe(2)
    expect(added.rot).toBe(90)
    expect(added.p).toEqual({ w: 0.5 })

    expect(itemOf(next, 'f1').type).toBe('sofa')
  })

  it('updateFurniture merges patches including generator params', () => {
    const spec = fixture()
    const base = updateFurniture(spec, 'f1', { p: { w: 1, d: 3 } })
    expect(itemOf(base, 'f1').p).toEqual({ w: 1, d: 3 })

    const next = updateFurniture(base, 'f1', { x: 2.5, rot: 45, p: { w: 2 } })
    const f = itemOf(next, 'f1')

    expect(f.x).toBe(2.5)
    expect(f.rot).toBe(45)
    expect(f.z).toBe(1) // untouched
    expect(f.type).toBe('sofa') // untouched
    expect(f.p).toEqual({ w: 2, d: 3 })

    // input untouched
    expect(itemOf(base, 'f1').x).toBe(1)
    expect(itemOf(base, 'f1').p).toEqual({ w: 1, d: 3 })

    // unknown id is a no-op
    expect(updateFurniture(next, 'nope', { x: 9 }).furniture).toEqual(next.furniture)
  })

  it('deleteFurniture removes the item and keeps the input intact', () => {
    const spec = fixture()
    const next = deleteFurniture(spec, 'f1')

    expect(next).not.toBe(spec)
    expect(next.furniture).toHaveLength(0)
    expect(spec.furniture).toHaveLength(1)
    expect(itemOf(spec, 'f1').type).toBe('sofa')

    // unknown id is a no-op
    expect(deleteFurniture(spec, 'nope').furniture).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------------------------
// history
// ---------------------------------------------------------------------------------------------

describe('History', () => {
  it('push / undo / redo', () => {
    const a = fixture()
    const b = moveCorner(a, 'L1', 'a', [1, 0])
    const c = moveCorner(b, 'L1', 'b', [6, 1])

    const h = new History(a)
    expect(h.current).toBe(a)
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(false)

    // pushing the current spec is a no-op
    expect(h.push(a)).toBe(a)
    expect(h.canUndo).toBe(false)
    expect(h.current).toBe(a)

    expect(h.push(b)).toBe(b)
    expect(h.current).toBe(b)
    expect(h.canUndo).toBe(true)
    expect(h.canRedo).toBe(false)

    expect(h.push(c)).toBe(c)
    expect(h.current).toBe(c)

    expect(h.undo()).toBe(b)
    expect(h.current).toBe(b)
    expect(h.canUndo).toBe(true)
    expect(h.canRedo).toBe(true)

    expect(h.undo()).toBe(a)
    expect(h.current).toBe(a)
    expect(h.canUndo).toBe(false)
    expect(h.canRedo).toBe(true)

    // nothing left to undo: returns null and does not change state
    expect(h.undo()).toBeNull()
    expect(h.current).toBe(a)
    expect(h.canRedo).toBe(true)

    expect(h.redo()).toBe(b)
    expect(h.current).toBe(b)
    expect(h.redo()).toBe(c)
    expect(h.current).toBe(c)
    expect(h.canRedo).toBe(false)
    expect(h.redo()).toBeNull()
    expect(h.current).toBe(c)
  })

  it('pushing after an undo clears the redo stack', () => {
    const a = fixture()
    const b = moveCorner(a, 'L1', 'a', [1, 0])
    const c = moveCorner(b, 'L1', 'b', [6, 1])
    const d = moveCorner(b, 'L1', 'c', [6, 5])

    const h = new History(a)
    h.push(b)
    h.push(c)
    h.undo()
    expect(h.canRedo).toBe(true)

    h.push(d)
    expect(h.current).toBe(d)
    expect(h.canRedo).toBe(false)
    expect(h.undo()).toBe(b)
  })

  it('replace changes the current spec without adding an undo step', () => {
    const a = fixture()
    const b = moveCorner(a, 'L1', 'a', [1, 0])
    const c = moveCorner(a, 'L1', 'b', [6, 1])

    const h = new History(a)
    h.push(b)
    expect(h.canUndo).toBe(true)

    expect(h.replace(c)).toBe(c)
    expect(h.current).toBe(c)
    expect(h.canUndo).toBe(true) // unchanged
    expect(h.canRedo).toBe(false)

    expect(h.undo()).toBe(a) // only the single push(b) step existed
    expect(h.undo()).toBeNull()
    expect(h.redo()).toBe(c)
  })

  it('drops the oldest entries past the limit', () => {
    const a = fixture()
    const b = moveCorner(a, 'L1', 'a', [1, 0])
    const c = moveCorner(a, 'L1', 'b', [6, 1])
    const d = moveCorner(a, 'L1', 'c', [6, 5])

    const h = new History(a, 2)
    h.push(b)
    h.push(c)
    h.push(d) // pushes drop `a`

    expect(h.undo()).toBe(c)
    expect(h.undo()).toBe(b)
    expect(h.undo()).toBeNull()
    expect(h.current).toBe(b)
  })
})

// ---------------------------------------------------------------------------------------------
// hit testing helpers
// ---------------------------------------------------------------------------------------------

describe('nearestWall', () => {
  it('returns the closest wall with t, dist and at', () => {
    const L = lvl(fixture())

    const hit = nearestWall(L, [2, 0.3])
    if (!hit) throw new Error('expected a hit')
    expect(hit.wall.id).toBe('w1')
    expect(hit.dist).toBeCloseTo(0.3, 10)
    expect(hit.t).toBeCloseTo(1 / 3, 10)
    expect(hit.at).toBeCloseTo(2, 10)
    expect(hit.at).toBeCloseTo(hit.t * wallLength(L, hit.wall), 10)
  })

  it('picks the nearest of the four exterior walls', () => {
    const L = lvl(fixture())

    const hit = nearestWall(L, [5.6, 2])
    if (!hit) throw new Error('expected a hit')
    expect(hit.wall.id).toBe('w2')
    expect(hit.dist).toBeCloseTo(0.4, 10)
    expect(hit.t).toBeCloseTo(0.5, 10)
    expect(hit.at).toBeCloseTo(2, 10)
  })

  it('clamps t to the wall segment', () => {
    const L = lvl(fixture())

    const hit = nearestWall(L, [7, 2])
    if (!hit) throw new Error('expected a hit')
    expect(hit.wall.id).toBe('w2')
    expect(hit.t).toBeCloseTo(0.5, 10)
    expect(hit.dist).toBeCloseTo(1, 10)
    expect(hit.at).toBeCloseTo(2, 10)
  })

  it('skips degenerate walls and returns null for a level with no walls', () => {
    const spec = fixture()
    lvl(spec).walls.push({ id: 'wz', a: 'a', b: 'a' })
    const hit = nearestWall(lvl(spec), [2, 0.3])
    if (!hit) throw new Error('expected a hit')
    expect(hit.wall.id).toBe('w1')

    const empty: LevelSpec = { ...lvl(spec), walls: [] }
    expect(nearestWall(empty, [1, 1])).toBeNull()
  })
})

describe('nearestCorner', () => {
  it('finds corners within the (default) max radius', () => {
    const L = lvl(fixture())
    expect(nearestCorner(L, [0.2, 0.2])).toBe('a')
    expect(nearestCorner(L, [5.9, 3.9])).toBe('c')
    expect(nearestCorner(L, [2.9, 0.1])).toBe('m1')
  })

  it('respects the max distance argument', () => {
    const L = lvl(fixture())
    // hypot(0.5, 0.5) = 0.707 -> outside the default 0.4
    expect(nearestCorner(L, [0.5, 0.5])).toBeNull()
    expect(nearestCorner(L, [0.5, 0.5], 1)).toBe('a')
    expect(nearestCorner(L, [5.9, 3.9], 0.1)).toBeNull()
    expect(nearestCorner(L, [3, 2], 0.1)).toBeNull()
  })

  it('returns the closest corner when several are inside the radius', () => {
    const L = lvl(fixture())
    // a is 1.414 away, m1 is 2.236 away -> a wins once the radius allows both
    expect(nearestCorner(L, [1, 1], 2.5)).toBe('a')
    expect(nearestCorner(L, [1, 1], 1.5)).toBe('a')
  })
})

// ---------------------------------------------------------------------------------------------
// snap
// ---------------------------------------------------------------------------------------------

describe('snap', () => {
  it('rounds to the nearest 0.05 m by default', () => {
    expect(snap(0.07)).toBeCloseTo(0.05, 10)
    expect(snap(0.12)).toBeCloseTo(0.1, 10)
    expect(snap(0.234)).toBeCloseTo(0.25, 10)
    expect(snap(1.024)).toBeCloseTo(1, 10)
    expect(snap(2.25)).toBeCloseTo(2.25, 10)
    expect(snap(-0.234)).toBeCloseTo(-0.25, 10)
  })

  it('honours a custom step', () => {
    expect(snap(0.234, 0.1)).toBeCloseTo(0.2, 10)
    expect(snap(1.26, 0.5)).toBeCloseTo(1.5, 10)
    expect(snap(0.31, 1)).toBeCloseTo(0, 10)
  })
})
=== END FILE ===