import { Box3, OrthographicCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { fitOrthographicCamera, projectionFrame, PROJECTION_MODES } from './projections'

const bounds = new Box3(new Vector3(-10, -2, -5), new Vector3(17, 6, 12))

it.each(PROJECTION_MODES)('fits an undistorted %s frame in portrait and landscape', (mode) => {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const aspect = width / height
    const framing = projectionFrame(bounds, mode, aspect)
    const camera = new OrthographicCamera()
    camera.up.copy(framing.up)
    camera.position.copy(framing.position)
    camera.lookAt(framing.target)
    fitOrthographicCamera(camera, framing, aspect)
    camera.updateMatrixWorld()
    expect((camera.right - camera.left) / (camera.top - camera.bottom)).toBeCloseTo(aspect)
    expect(framing.target.clone().project(camera).x).toBeCloseTo(0)
    expect(framing.target.clone().project(camera).y).toBeCloseTo(0)
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const p = new Vector3(x, y, z).project(camera)
          expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThan(1)
        }
    const [left, right] = [new Vector3(-1, 0, -2), new Vector3(1, 0, -2)]
    const span = right.clone().applyMatrix4(camera.matrixWorld).project(camera).x -
      left.clone().applyMatrix4(camera.matrixWorld).project(camera).x
    left.z = right.z = -9
    expect(right.applyMatrix4(camera.matrixWorld).project(camera).x - left.applyMatrix4(camera.matrixWorld).project(camera).x).toBeCloseTo(span)
  }
})

it('uses the authored front side and labels portrait top axes', () => {
  const front = projectionFrame(bounds, 'front', 1.6, -1)
  expect(front.position.z).toBeLessThan(bounds.min.z)
  expect(front.axes).toEqual(['−X', 'Y'])
  expect(projectionFrame(bounds, 'top', 390 / 844).axes).toEqual(['Z', 'X'])
})
