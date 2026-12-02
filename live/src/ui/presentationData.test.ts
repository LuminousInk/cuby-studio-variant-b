import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes/all'
import { HOME_ORDER } from '../model/homes'
import { hasPhotoTour, presentationHomes, viewFromPose, viewPose } from './presentationData'
import { loadPhotoStations } from './presentationTours'
import type { ViewSpec } from '../model/spec'

describe('presentation viewpoints', () => {
  it('gives every shipped home an exterior render and advertises current, distinct walkable photo stops', async () => {
    expect(presentationHomes.map(({ id }) => id)).toEqual(HOMES.map(({ id }) => id))
    expect(HOME_ORDER).toEqual(HOMES.map(({ id, name, collection, facts: { beds, baths, sqft } }) =>
      ({ id, name, collection, facts: { beds, baths, sqft } })))
    for (const { id, shots } of presentationHomes) {
      const stops = await loadPhotoStations(id)
      expect(shots.some(({ category }) => category === 'Exteriors')).toBe(true)
      const home = HOMES.find((home) => home.id === id)!
      for (const shot of shots) {
        const view = home.views.find(({ id }) => id === shot.id.split('/')[1])
        expect(view?.name).toBe(shot.label)
        expect(view?.mode === 'walk' ? 'Interiors' : 'Exteriors').toBe(shot.category)
      }
      if (home.planRevision === undefined) expect(stops.length).toBeGreaterThan(0)
      else expect(stops.every(({ view }) => (view as ViewSpec & { planRevision?: number }).planRevision === home.planRevision)).toBe(true)
      expect(hasPhotoTour(id)).toBe(stops.length > 0)
      expect(new Set(stops.map(({ view }) => view.id)).size).toBe(stops.length)
      expect(stops.every(({ view }) => view.mode === 'walk')).toBe(true)
    }
  })

  it('aims the live camera from the cleared walk spawn using the panorama yaw, pitch and field of view', async () => {
    const view = (await loadPhotoStations(presentationHomes[0].id))[0].view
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
