import { describe, expect, it } from 'vitest'
import { makeGround } from '../landscape/terrain'
import { addTracedRoom, blankPlan, calibrateDrawing, drawingBounds, newCollectionHome, snapToDrawing, validTrace } from './drawingImport'
import type { DrawingUnderlay } from './drawingImport'
import { woodland } from '../model/homes/woodland'
import type { V2 } from '../model/spec'

const square: V2[] = [[-4, -4], [4, -4], [4, 4], [-4, 4]]
const bitmap: DrawingUnderlay = {
  image: { width: 40, height: 40 } as HTMLCanvasElement,
  name: 'plan.png', centre: [3, 2], metresPerPixel: 0.25, rotation: 90,
  opacity: 0.55, snap: true, ink: { width: 40, height: 40, data: new Uint8Array(1600) },
}

describe('drawing tracing', () => {
  it('scales a rotated drawing from its first calibration mark', () => {
    const [a, b] = drawingBounds(bitmap)
    const scaled = calibrateDrawing(bitmap, a, b, 20, 6)!
    const [start, end] = drawingBounds(scaled)
    expect(start[0]).toBeCloseTo(a[0])
    expect(start[1]).toBeCloseTo(a[1])
    expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeCloseTo(6.2484)
    expect(calibrateDrawing(bitmap, a, a, 20, 6)).toBeNull()
  })

  it('finds a nearby straight raster line in the drawing coordinate system', () => {
    const data = new Uint8Array(1600)
    for (let y = 0; y < 40; y++) data[y * 40 + 20] = 255
    const drawing = { ...bitmap, ink: { ...bitmap.ink, data } }
    const snapped = snapToDrawing(drawing, [3, 2.3], 0.25)!
    expect(snapped[0]).toBeCloseTo(3)
    expect(snapped[1]).toBeCloseTo(2.125)
    expect(snapToDrawing({ ...drawing, snap: false }, [3, 2.3], 0.25)).toBeUndefined()
  })

  it('rejects a crossing outline and reuses wall corners for a traced room', () => {
    expect(validTrace([square[0], square[2], square[1], square[3]])).toBe(false)
    const home = blankPlan(woodland)
    const floor = home.levels[0]
    floor.corners.a = square[0]
    floor.corners.b = square[1]
    floor.walls.push({ id: 'front', a: 'a', b: 'b' })
    const { spec } = addTracedRoom(home, floor.id, square)!
    expect(spec.levels[0].rooms[0].poly.slice(0, 2)).toEqual(['a', 'b'])
    const saved = newCollectionHome(spec, 'My plan', true)
    expect(saved.levels[0].walls[0].outside).toBe('left')
    expect(saved.roofs).toHaveLength(1)
    expect(saved.facts.sqft).toBe(689)
    expect(home.levels[0].rooms).toHaveLength(0)
    const authoredRoof = { ...saved.roofs[0], id: 'drawn', w: 6 }
    expect(newCollectionHome({ ...spec, roofs: [authoredRoof] }, 'My plan', true).roofs).toEqual([authoredRoof])
  })
})

it('grades a traced lot toward the marked direction while keeping the building pad level', () => {
  const { site } = blankPlan(woodland)
  const boundary: V2[] = [[-16, -16], [16, -16], [16, 16], [-16, 16]]
  const ground = makeGround({ ...site, boundary, slope: { toward: 90, grade: 0.12 } }, square)
  expect(ground(-10, 0) - ground(10, 0)).toBeGreaterThan(1.9)
  expect(Math.abs(ground(-3, 0) - ground(3, 0))).toBeLessThan(0.15)
})
