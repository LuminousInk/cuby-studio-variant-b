import { describe, expect, it } from 'vitest'
import { normalizeLevel } from '../builder/normalize'
import { wallFrames } from '../builder/walls'
import type { HomeSpec, LevelSpec } from '../model/spec'
import { History } from './ops'
import { drawWall, facadeDimensions, feetInches, openingPlacement, reshapeWalls, wallAnchor, wallJunctions } from './planGeometry'

function layout(): LevelSpec {
  return {
    id: 'ground', name: 'Ground', elevation: 0, ceiling: 2.8,
    corners: { a: [0, 0], b: [8, 0], c: [8, 4], d: [0, 4], tee: [4, 0], end: [4, 2] },
    walls: [
      { id: 'north', a: 'a', b: 'b', outside: 'left',
        openings: [{ id: 'door', kind: 'door', at: 6, width: 1, sill: 0, head: 2 }] },
      { id: 'partition', a: 'tee', b: 'end' },
    ],
    rooms: [{ id: 'living', name: 'Living', kind: 'living', poly: ['a', 'b', 'c', 'd'] }],
  }
}

describe('architectural dimension text', () => {
  it('rounds inches, carries a full foot and handles signed values', () => {
    expect(feetInches(0)).toBe('0′-0″')
    expect(feetInches(13 * 0.0254)).toBe('1′-1″')
    expect(feetInches(23.8 * 0.0254)).toBe('2′-0″')
    expect(feetInches(-2 * 0.0254)).toBe('−0′-2″')
  })

  it('measures a continuous façade across a normalized T-junction', () => {
    const frames = wallFrames(normalizeLevel(layout()), [])
    const result = facadeDimensions(frames)
    expect(frames).toHaveLength(3)
    expect(result).toEqual([{ a: [0, 0], b: [8, 0], dir: [1, 0], n: [0, -1], halfThickness: 0.16 }])
  })
})

describe('plan snapping', () => {
  it('prefers existing corners and T-junctions to angle snapping', () => {
    const L = layout()
    expect(wallAnchor(L, [8.1, 0.1], 0.2, [8, 4])).toEqual({ point: [8, 0], corner: 'b' })
    expect(wallAnchor(L, [2.4, 0.08], 0.2, [8, 4])).toEqual({ point: [2.4, 0], wallId: 'north' })
    expect(wallAnchor(L, [6, 0.1], 0.2).wallId).toBeUndefined()
  })

  it('retains the 15° angle when rounding the wall length', () => {
    const { point } = wallAnchor(layout(), [2, 3.15], 0.1, [0, 2.5])
    expect(Math.atan2(point[1] - 2.5, point[0]) * 180 / Math.PI).toBeCloseTo(15)
  })

  it('persists a shared T-junction in the wall and room with one undo step', () => {
    const L = layout()
    const spec = { levels: [L] } as HomeSpec
    const end = wallAnchor(L, [2.4, 0.08], 0.2)
    const edit = drawWall(spec, L.id, { point: [2, 3] }, end)!
    const next = edit.spec.levels[0]
    const id = edit.end.corner
    expect(next.walls.filter((w) => w.a === id || w.b === id)).toHaveLength(3)
    expect(next.rooms[0].poly).toEqual(['a', id, 'b', 'c', 'd'])
    expect(next.walls.flatMap((w) => w.openings ?? [])).toEqual([{ ...L.walls[0].openings![0], at: 3.6 }])
    const history = new History(spec)
    history.push(edit.spec)
    expect(history.undo()).toBe(spec)
    expect(history.redo()).toBe(edit.spec)
  })

  it('carries a legacy T through a wall translation', () => {
    const L = layout()
    const spec = { levels: [L] } as HomeSpec
    const joins = wallJunctions(L, wallFrames(normalizeLevel(L), []), new Set(L.walls.map((w) => w.id)))
    const moved = reshapeWalls(spec, L, joins, { a: [0, 1], b: [8, 1] })
    expect(moved.levels[0].corners.tee).toEqual([4, 1])
    expect(moved.levels[0].corners.end).toEqual([4, 2])
    expect(spec.levels[0].corners.tee).toEqual([4, 0])
  })

  it('keeps openings clear of ends, other openings, and junctions', () => {
    const L = layout()
    const wall = L.walls[0]
    const joints = new Map([['tee', 0.5]])
    expect(openingPlacement(L, wall, 0, 'window', joints)?.at).toBeCloseTo(0.82)
    expect(openingPlacement(L, wall, 4, 'window', joints)?.at).toBeCloseTo(3.18)
    expect(openingPlacement(L, wall, 8, 'door', joints)?.at).toBeCloseTo(7.43)
    expect(openingPlacement(L, { ...wall, b: 'tee' }, 2, 'window', new Map([['one', 0.25], ['two', 0.5], ['three', 0.75]]))).toBeNull()
  })
})
