import { expect, it } from 'vitest'
import { walls } from '../model/lint'
import type { LevelSpec } from '../model/spec'
import { measureEmptyFloor } from './emptyFloor'

function testLevel(): LevelSpec {
  return {
    id: 'main', name: 'Main', elevation: 0, ceiling: 3,
    corners: { a: [0, 0], b: [4, 0], c: [4, 4], d: [0, 4] },
    rooms: [{ id: 'room', name: 'Living room', kind: 'living', poly: ['a', 'b', 'c', 'd'] }],
    walls: [],
  }
}

it('reports the dimensions and position of bare floor on the quarter metre grid', () => {
  const level = testLevel()
  const [room] = measureEmptyFloor({ levels: [level] }, level, [], [])
  expect(room.free.rectangle).toEqual({ x: 2, z: 2, width: 4, depth: 4, area: 16 })
  expect(room.free.circle?.radius).toBeGreaterThanOrEqual(1.875)
  expect(room.flags).toEqual(['bare square', 'free floor > 55%'])
})

it('uses a rug for visual coverage while keeping it walkable', () => {
  const level = testLevel()
  const [room] = measureEmptyFloor({ levels: [level] }, level, [], [{
    item: { id: 'rug', type: 'rug', x: 2, z: 2 },
    bounds: { min: [-1.5, 0, -1.5], max: [1.5, 0.01, 1.5] }, floor: 0, min: 0, max: 0.01,
  }])
  expect(room.freeFraction).toBe(7 / 16)
  expect(room.walkableFraction).toBe(1)
  expect(room.flags).toEqual([])
})

it('deducts a clear straight passage and stops reserving it after it is blocked', () => {
  const level = testLevel()
  level.walls = [
    { id: 'north', a: 'a', b: 'b', openings: [{ id: 'entry', kind: 'opening', at: 2, width: 1, sill: 0, head: 2.1 }] },
    { id: 'south', a: 'c', b: 'd', openings: [{ id: 'slider', kind: 'slider', at: 2, width: 1, sill: 0, head: 2.1 }] },
  ]
  const spec = { levels: [level] }
  const W = walls(level)
  const [clear] = measureEmptyFloor(spec, level, W, [])
  expect(clear.routes).toEqual([expect.objectContaining({ from: 'entry', to: 'slider', width: 0.90 })])
  expect(clear.bare.square).toBeLessThan(clear.free.square)
  const [blocked] = measureEmptyFloor(spec, level, W, [{
    item: { id: 'sofa', type: 'sofa', x: 2, z: 2 },
    bounds: { min: [-0.8, 0, -0.4], max: [0.8, 0.8, 0.4] }, floor: 0, min: 0, max: 0.8,
  }])
  expect(blocked.routes).toEqual([])
  expect(blocked.unlinked).toEqual(['entry', 'slider'])
})
