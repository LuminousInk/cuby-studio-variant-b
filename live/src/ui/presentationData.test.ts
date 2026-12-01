import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes'
import { presentationHomes, viewFromPose, viewPose } from './presentationData'
import type { ViewSpec } from '../model/spec'

describe('presentation viewpoints', () => {
  it('gives every shipped home an exterior render and distinct walkable photo tour stops', () => {
    expect(presentationHomes.map(({ id }) => id)).toEqual(HOMES.map(({ id }) => id))
    for (const { shots, stops } of presentationHomes) {
      expect(shots.some(({ category }) => category === 'Exteriors')).toBe(true)
      expect(stops.length).toBeGreaterThan(0)
      expect(new Set(stops.map(({ view }) => view.id)).size).toBe(stops.length)
      expect(stops.every(({ view }) => view.mode === 'walk')).toBe(true)
    }
  })

  it('aims the live camera from the cleared walk spawn using the panorama yaw, pitch and field of view', () => {
    const view = presentationHomes[0].stops[0].view
    const cleared: ViewSpec['pos'] = [view.pos[0] + 0.15, view.pos[1], view.pos[2] - 0.2]
    const pose = { yaw: -2.35, pitch: 0.42, fov: 79 }
    const live = viewFromPose(view, pose, cleared)
    expect(live.pos).toEqual(view.pos)
    const actual = viewPose({ ...live, pos: cleared })
    expect(actual.yaw).toBeCloseTo(pose.yaw)
    expect(actual.pitch).toBeCloseTo(pose.pitch)
    expect(actual.fov).toBe(pose.fov)
  })
})
