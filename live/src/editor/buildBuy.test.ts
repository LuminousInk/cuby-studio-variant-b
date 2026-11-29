import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { wallFrames } from '../builder/walls'
import type { Engine } from '../engine/Engine'
import { cutawayFacing } from '../engine/cutaway'
import { lightmapShellKey } from '../engine/lightmapFormat'
import { laStyledFurniture } from '../model/homes/laRebuildStyles'
import { woodland } from '../model/homes/woodland'
import type { FurnitureItem, HomeSpec, LevelSpec, V2 } from '../model/spec'
import { decodeState, encodeState } from '../ui/state'
import { applyFurnitureEdits, diffFurniture, switchFurnitureStyle } from './furnitureEdits'
import { placementContext, rotatedFurniture } from './furnitureEditing'
import type { MeasureFurniture } from './furnitureEditing'
import { addFurniture, deleteFurniture, History, updateFurniture } from './ops'

const level: LevelSpec = {
  id: 'main', name: 'Main', elevation: 0, ceiling: 2.75,
  corners: { a: [-4, -3], b: [4, -3], c: [4, 3], d: [-4, 3] },
  rooms: [{ id: 'great', kind: 'living', name: 'Great room', poly: ['a', 'b', 'c', 'd'] }],
  walls: [
    { id: 'north', a: 'a', b: 'b', outside: 'left', thickness: 0.16, openings: [
      { id: 'window', kind: 'window', at: 4, width: 1.4, sill: 0.55, head: 2.1 },
    ] },
    { id: 'east', a: 'b', b: 'c', thickness: 0.16, openings: [
      { id: 'door', kind: 'door', at: 3, width: 0.9, sill: 0, head: 2.1 },
    ] },
    { id: 'south', a: 'c', b: 'd', thickness: 0.16 },
    { id: 'west', a: 'd', b: 'a', thickness: 0.16 },
  ],
}
const bounds: MeasureFurniture = Object.assign(() => ({
  min: [-0.6, 0, -0.3] as [number, number, number],
  max: [0.6, 0.85, 0.3] as [number, number, number],
}), { surfaces: () => new Set<string>() })
const ground = { home: { rooms: [] }, ground: () => 0 } as unknown as Engine
const scene: HomeSpec = { ...woodland, levels: [level], platforms: [], furniture: [] }
const chair: FurnitureItem = { id: 'preview', type: 'sofa', x: 0, z: 0, rot: 0, level: 'main' }
const aim = (point: V2, free = false) => placementContext(scene, level, bounds, ground, true).aim(chair, { point }, free)

describe('3D furniture placement', () => {
  it('snaps in 0.25 m increments and bypasses grid and wall snapping in free placement', () => {
    expect(aim([-2.07, 1.12])).toMatchObject({ valid: true, item: { x: -2, z: 1 } })
    expect(aim([-2.07, -2.41], true)).toMatchObject({ valid: true, item: { x: -2.07, z: -2.41, rot: 0, p: { wallSnap: false } } })
  })

  it('aligns the back to a nearby wall and faces into the room', () => {
    const aligned = aim([3.55, 1.23])
    expect(aligned).toMatchObject({ valid: true, hint: 'Snapped to wall', item: { z: 1.25, rot: -90 } })
    expect(aligned.item.x).toBeCloseTo(3.615)
    expect(aim([2.5, 1.25]).item).toMatchObject({ x: 2.5, rot: 0 })
  })

  it('normalizes 45 degree rotations and preserves manually placed orientation', () => {
    expect(rotatedFurniture({ ...chair, rot: 340 }, 45)).toMatchObject({ rot: 25, p: { wallSnap: false } })
    expect(rotatedFurniture(chair, -45).rot).toBe(315)
  })

  it('blocks collision with walls, furniture, a narrow doorway and a low window', () => {
    const scenario = { ...scene, furniture: [{ ...chair, id: 'existing', x: 0, z: 1 }] }
    const context = placementContext(scenario, level, bounds, ground, true)
    const inspect = (x: number, z: number, rot = 0) => context.inspect({ ...chair, x, z, rot })
    expect(inspect(3.86, 2)).toMatchObject({ hint: 'Overlaps a wall', valid: false })
    expect(inspect(0, 1)).toMatchObject({ hint: 'Overlaps track-arm sofa', valid: false })
    expect(inspect(3.48, 0, 90)).toMatchObject({ hint: 'Keep the doorway clear', valid: false })
    expect(inspect(0, -2.6)).toMatchObject({ hint: 'Blocks a window', valid: false })
    expect(inspect(-2, 1)).toMatchObject({ valid: true })
    expect(placementContext(scenario, level, bounds, ground).inspect({ ...chair, x: 0, z: 1 }))
      .toMatchObject({ warning: true, valid: true })
    const swingLevel: LevelSpec = { ...level, walls: level.walls.map((wall) => wall.id === 'east'
      ? { ...wall, openings: wall.openings?.map((opening) => ({ ...opening, swing: 'out' })) } : wall) }
    expect(placementContext(scene, swingLevel, bounds, ground, true).inspect({ ...chair, x: 3.48, z: 0, rot: 90 }))
      .toMatchObject({ hint: 'Keep the door swing clear', valid: false })
  })

  it('classifies the camera side of an exterior wall', () => {
    const north = wallFrames(level, [])[0]
    expect(cutawayFacing(north, [], new Vector3(0, 10, -10))).toBeGreaterThan(0.9)
    expect(cutawayFacing(north, [], new Vector3(0, 10, 10))).toBeLessThan(-0.9)
  })
})

describe('shared design history', () => {
  it('undoes and redoes placement and recolouring, round-trips a share link, and recovers the baked signature', () => {
    const history = new History(woodland)
    const placed = addFurniture(woodland, chair)
    history.push(placed.spec)
    const recoloured = history.push(updateFurniture(placed.spec, placed.id, { p: { fabricFinish: 'olive' } }))
    const state = decodeState('cuby-woodland-modern', [woodland])!
    const hash = encodeState({ ...state, exterior: { primary: 'modern' }, furniture: diffFurniture(woodland.furniture, recoloured.furniture) })
    const decoded = decodeState(hash, [woodland])!
    expect(applyFurnitureEdits(woodland.furniture, decoded.furniture)).toEqual(recoloured.furniture)
    expect(lightmapShellKey(recoloured)).not.toEqual(lightmapShellKey(woodland))
    expect(history.undo()).toBe(placed.spec)
    expect(lightmapShellKey(history.undo()!)).toEqual(lightmapShellKey(woodland))
    expect(history.redo()).toBe(placed.spec)
    expect(history.redo()).toBe(recoloured)
  })

  it('carries only the edited fields, additions and removals into a new LA interior style', () => {
    const baseline = { ...scene, id: 'la-rebuild', furniture: laStyledFurniture('california-modern'),
      finishes: { ...scene.finishes, interior: 'california-modern' } }
    const moved = updateFurniture(baseline, 'sofa', { x: 9, p: { fabricFinish: 'olive' } })
    const deleted = deleteFurniture(moved, 'coffee')
    const added = addFurniture(deleted, chair)
    const kept = switchFurnitureStyle(added.spec, 'japandi', true)
    const japandi = laStyledFurniture('japandi')
    expect(kept.furniture?.find(({ id }) => id === 'sofa')).toMatchObject({ x: 9, p: { style: 'platform', fabricFinish: 'olive' } })
    expect(kept.furniture?.some(({ id }) => id === 'coffee')).toBe(false)
    expect(kept.furniture?.some(({ id }) => id === added.id)).toBe(true)
    expect(switchFurnitureStyle(added.spec, 'japandi', false).furniture).toEqual(japandi)
  })
})
