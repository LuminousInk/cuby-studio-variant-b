import '../test/domStub'
import { Box3, Matrix4, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { buildHome } from '../builder/buildHome'
import { MaterialLibrary } from '../engine/materials'
import { makeGround } from '../landscape/terrain'
import { HOMES } from '../model/homes/all'
import type { ViewSpec } from '../model/spec'
import { fitViewToAspect } from './Navigator'
import { TourPlayer } from './TourPlayer'
import { buildTour } from './tourPath'
import type { TourPose } from './tourPath'

const lib = new MaterialLibrary()
const newPose = (): TourPose => ({ position: new Vector3(), fov: 50, pitch: 0, yaw: 0, mode: 'orbit' })

it('fits a wide eye-level view with the lens and keeps the camera on its turf', () => {
  const bounds = new Box3(new Vector3(-17, -3, -8), new Vector3(17, 4, 9))
  const view: ViewSpec = {
    id: 'hero', name: 'Walk-out', mode: 'orbit', pos: [-6, 1, 35], target: [-3, 0, 1], fov: 47, fitHouseInPortrait: true,
  }
  const aspect = 390 / 664
  const fit = fitViewToAspect(view, aspect, bounds)
  expect(fit.pos).toEqual(view.pos)
  expect(fit.fov).toBeGreaterThan(68)
  expect(fit.fov).toBeLessThanOrEqual(95)
  const camera = new PerspectiveCamera(fit.fov, aspect, 0.05, 150)
  camera.position.set(...fit.pos)
  camera.lookAt(...fit.target)
  camera.updateMatrixWorld()
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        expect(Math.abs(new Vector3(x, y, z).project(camera).x)).toBeLessThan(1)
      }
    }
  }
})

it('moves a close portrait station back when the widest lens still clips the house', () => {
  const bounds = new Box3(new Vector3(-14, 0, -4), new Vector3(14, 4, 4))
  const view: ViewSpec = {
    id: 'hero', name: 'Terrace', mode: 'orbit', pos: [-3, 1.7, 10], target: [0, 2.5, 1], fov: 54, fitHouseInPortrait: true,
  }
  const aspect = 360 / 640
  const fit = fitViewToAspect(view, aspect, bounds)
  expect(fit.fov).toBe(95)
  expect(fit.pos).not.toEqual(view.pos)
  const camera = new PerspectiveCamera(fit.fov, aspect, 0.05, 150)
  camera.position.set(...fit.pos)
  camera.lookAt(...fit.target)
  camera.updateMatrixWorld()
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        expect(Math.abs(new Vector3(x, y, z).project(camera).x)).toBeLessThan(1)
      }
    }
  }
})

for (const spec of HOMES) {
  it.each([1.6, 390 / 664])(`${spec.name} has clear tour stops at aspect %f`, (aspect) => {
    const ground = makeGround(spec.site)
    const home = buildHome(spec, lib, ground)
    const bounds = new Box3().setFromObject(home.walls).expandByObject(home.roofs)
    const plan = buildTour(spec, home, (view) => fitViewToAspect(view, aspect, bounds), ground)!
    expect(plan).not.toBeNull()
    expect(plan.shots.map((s) => s.title)).toEqual(spec.tour?.map(({ title }) => title) ?? [
      spec.name, 'Entry', spec.views.find((v) => v.id === 'great' || v.id === 'living')!.name,
      'Kitchen', ...(spec.id === 'la-rebuild' ? ['Dining', 'Primary Suite', 'Covered Deck'] : ['View Deck', 'Primary Suite']),
      'Golden Hour',
    ])
    expect(plan.shots.find((s) => s.title === 'Kitchen')?.cut).toBeFalsy()
    const greatName = spec.views.find((v) => v.id === 'great' || v.id === 'living')!.name
    for (const title of [greatName, 'Primary Suite']) {
      const stop = plan.shots.find((s) => s.title === title)!
      const start = newPose()
      stop.sample(0, start)
      expect(start.position.distanceTo(stop.end.position), stop.title).toBeGreaterThan(0.5)
    }
    home.root.updateMatrixWorld(true)
    const ray = new Raycaster()
    const from = newPose(), to = newPose()
    const direction = new Vector3()
    const architecture = [home.walls, home.roofs, home.ceilings]
    const hits: string[] = []
    for (const shot of plan.shots) {
      shot.sample(0, from)
      for (let i = 1; i <= 120; i++) {
        shot.sample(i / 120, to)
        direction.subVectors(to.position, from.position)
        ray.far = direction.length()
        if (ray.far > 1e-5) {
          ray.set(from.position, direction.normalize())
          const hit = ray.intersectObjects(architecture, true)[0]
          if (hit) hits.push(`${shot.title} at ${(i / 120).toFixed(2)}: ${hit.object.name}`)
        }
        from.position.copy(to.position)
      }
    }
    expect(hits).toEqual([])
    home.dispose()
  })
}

it('holds the camera on pause and skips to the next stop without resuming', () => {
  const spec = HOMES[0]
  const ground = makeGround(spec.site)
  const home = buildHome(spec, lib, ground)
  const plan = buildTour(spec, home, (view) => view, ground)!
  const events = { pose: vi.fn(), status: vi.fn(), hourProgress: vi.fn(), finish: vi.fn() }
  const player = new TourPlayer(plan, events)
  player.update(0)
  player.update(0.8)
  player.togglePause()
  expect(player.moving).toBe(false)
  const frames = events.pose.mock.calls.length
  player.update(1)
  expect(events.pose).toHaveBeenCalledTimes(frames)
  player.skip()
  expect(events.status).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Entry', paused: true }))
  player.togglePause()
  for (let i = 0; i < 320 && !events.finish.mock.calls.length; i++) player.update(0.1)
  expect(events.hourProgress).toHaveBeenLastCalledWith(1)
  expect(events.finish).toHaveBeenCalledOnce()
  home.dispose()
})

it('steers around a hanging fixture at eye height', () => {
  const spec = HOMES.find((home) => home.id === 'aspen')!
  const ground = makeGround(spec.site)
  const home = buildHome(spec, lib, ground)
  const pose = newPose()
  const original = buildTour(spec, home, (view) => view, ground)!
  original.shots[5].sample(0.32, pose)
  const center = pose.position.clone()
  const fixture = {
    baseY: center.y,
    inverse: new Matrix4().makeTranslation(-center.x, -center.y, -center.z),
    bounds: new Box3(new Vector3(-0.14, -0.08, -0.14), new Vector3(0.14, 0.17, 0.14)),
  }
  const plan = buildTour(spec, home, (view) => view, ground, [fixture])!
  const suite = plan.shots[5]
  suite.sample(0, pose)
  expect(pose.position.distanceTo(suite.end.position)).toBeGreaterThan(0.5)
  for (let i = 0; i <= 120; i++) {
    suite.sample(i / 120, pose)
    expect(pose.position.distanceTo(center)).toBeGreaterThan(0.31)
  }
  home.dispose()
})
