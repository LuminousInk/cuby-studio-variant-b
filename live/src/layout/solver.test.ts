import { describe, expect, it } from 'vitest'
import { blocksWindow, inWallHits, overlap, unrot, type P } from '../model/lint'
import type { LevelSpec, RoomKind, WallSpec } from '../model/spec'
import type { LocalBox } from './constraints'
import { roomGeom, solidRuns } from './room'
import { boundsOf, FloorSolver, placementOf, polyDist } from './solver'
import { roomTemplate, type InvItem } from './templates'

function rectangle(kind: RoomKind, openings: Record<string, WallSpec['openings']> = {}) {
  const level: LevelSpec = {
    id: 'main', name: 'Main', elevation: 0, ceiling: 2.7,
    corners: { nw: [0, 0], ne: [7, 0], se: [7, 5], sw: [0, 5] },
    rooms: [{ id: 'room', name: 'Room', kind, poly: ['nw', 'ne', 'se', 'sw'] }],
    walls: [
      { id: 'north', a: 'nw', b: 'ne' },
      { id: 'east', a: 'ne', b: 'se' },
      { id: 'south', a: 'se', b: 'sw' },
      { id: 'west', a: 'sw', b: 'nw' },
    ].map((wall): WallSpec => ({ ...wall, outside: 'right', openings: openings[wall.id] })),
  }
  return roomGeom(level, level.rooms[0])
}

const centeredBox = (width: number, depth: number): LocalBox => ({
  minX: -width / 2, maxX: width / 2, minZ: -depth / 2, maxZ: depth / 2,
})
const piece = (id: string, type: string, width: number, depth: number, height: number): InvItem => ({
  it: { id, type, x: 0, z: 0 }, box: centeredBox(width, depth), height,
})

describe('floor layout templates', () => {
  it('centres the bed on the longest solid stretch with a nightstand on each side', () => {
    const G = rectangle('bed', {
      north: [{ id: 'window', kind: 'window', at: 3.5, width: 3, sill: 0.82, head: 2.2 }],
      west: [{ id: 'entry', kind: 'door', at: 4, width: 0.9, sill: 0, head: 2.1 }],
    })
    const objects = roomTemplate({
      kind: 'bed', focal: null, inv: [
        piece('bed', 'bed', 1.8, 2.2, 1.2),
        piece('left', 'nightstand', 0.45, 0.45, 0.56),
        piece('right', 'nightstand', 0.45, 0.45, 0.56),
      ],
    })
    const best = new FloorSolver(G, { grid: 0.3, branch: [6, 1] }).solve(objects, [])[0]
    expect(best.missing).toEqual([])
    const bed = best.placed.get('bed')!
    expect(bed.face).toBe(solidRuns(G)[0].F)
    expect(bed.x).toBeCloseTo(3.5, 1)
    expect(bed.rot).toBe(180)
    for (const [id, side] of [['left', -1], ['right', 1]] as const) {
      const stand = best.placed.get(id)!
      const [x] = unrot(stand.x - bed.x, stand.z - bed.z, bed.rot)
      expect(x * side).toBeGreaterThan(1.1)
      expect(polyDist(bed.fp, stand.fp)).toBeLessThan(0.13)
      expect(stand.face).toBe(bed.face)
      expect(overlap(stand.fp, bed.fp)).toBe(false)
    }
    for (const p of best.placed.values()) {
      const it = { id: p.name, type: p.type, x: p.x, z: p.z, rot: p.rot }
      const b = boundsOf(p.box, p.height)
      expect(inWallHits(it, b, G.W)).toEqual([])
      expect(G.windows.some((zone) => blocksWindow(it, b, p.height, zone))).toBe(false)
      expect(G.doors.some((zone) => overlap(zone.full, p.fp))).toBe(false)
    }
  }, 20000)

  it('faces the sofa toward a fixed fireplace and groups the table and angled chair', () => {
    const G = rectangle('living', {
      west: [{ id: 'entry', kind: 'door', at: 3.6, width: 0.9, sill: 0, head: 2.1 }],
    })
    const fire = placementOf({ id: 'fire', type: 'fireplace', x: 6.6, z: 2.5, rot: -90 }, centeredBox(1.8, 0.4), 2.4)
    const objects = roomTemplate({
      kind: 'living', focal: 'fire', inv: [
        piece('sofa', 'sofa', 2.4, 1.0, 0.85),
        piece('table', 'coffeeTable', 1.2, 0.6, 0.42),
        piece('chair', 'armchair', 0.78, 0.8, 0.8),
      ],
    })
    const solver = new FloorSolver(G, { grid: 0.3, branch: [6, 2, 1] })
    const best = solver.solve(objects, [fire])[0]
    expect(best.missing).toEqual([])
    expect(best.placed.get('fire')).toBe(fire)
    const sofa = best.placed.get('sofa')!
    const table = best.placed.get('table')!
    const chair = best.placed.get('chair')!
    expect(sofa.rot).toBe(90)
    expect(table.z).toBeCloseTo(sofa.z, 1)
    expect(polyDist(sofa.fp, table.fp)).toBeCloseTo(0.5, 1)
    const toTable: P = [table.x - chair.x, table.z - chair.z]
    expect(unrot(...toTable, chair.rot)[1]).toBeGreaterThan(0)
    expect(chair.rot % 90).not.toBe(0)
    expect(overlap(chair.fp, fire.fp)).toBe(false)
  }, 20000)

  it('reserves approach behind a desk and centres a dining table with room for chairs', () => {
    const office = rectangle('office', {
      west: [{ id: 'window', kind: 'window', at: 2.5, width: 2, sill: 0.8, head: 2.2 }],
    })
    const [desk] = roomTemplate({ kind: 'office', focal: null, inv: [piece('desk', 'desk', 1.3, 1.1, 0.9)] })
    const working = new FloorSolver(office, { grid: 0.35, branch: [1] }).solve([desk], [])[0].placed.get('desk')!
    expect(working.access).toBeDefined()
    expect(office.W.some((wall) => overlap(working.access!, wall.band))).toBe(false)
    expect(Math.abs(Math.sin(working.rot * Math.PI / 180))).toBeLessThan(0.1)

    const dining = rectangle('dining')
    const objects = roomTemplate({ kind: 'dining', focal: null, inv: [piece('table', 'diningTable', 1.8, 0.9, 0.75)] })
    const table = new FloorSolver(dining, { grid: 0.35, branch: [1] }).solve(objects, [])[0].placed.get('table')!
    expect(table.x).toBeCloseTo(3.5, 2)
    expect(table.z).toBeCloseTo(2.5, 2)
    expect(dining.W.every((wall) => polyDist(table.fp, wall.band) >= 0.9)).toBe(true)
  }, 20000)
})
