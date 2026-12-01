import { expect, it } from 'vitest'
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { wallFrames } from '../builder/walls'
import type { V2 } from '../model/spec'
import { civilInstant, DEFAULT_SOLAR_SITE as site } from './solar'
import { analyzeSunDay, prepareSunTrace } from './sunHours'
import type { SunScene } from './sunHours'
import { captureOccluders } from './sunGeometry'
import { ShadeScene } from './sunTrace'
import { finishSlices } from '../engine/sceneWork'

function toyRoom(overhang: boolean): SunScene {
  const solid = new MeshBasicMaterial()
  const shell = new Group()
  const roof = new Group()
  function panel(width: number, height: number, x: number, y: number, z: number, yaw = 0) {
    const mesh = new Mesh(new PlaneGeometry(width, height), solid)
    mesh.position.set(x, y, z)
    mesh.rotation.y = yaw
    shell.add(mesh)
    return mesh
  }
  // This south wall has a 1.50 m by 1.25 m opening. The 2 m square sample
  // floor has sixteen cell centres, spaced 0.5 m apart.
  panel(2, 2.5, 0, 1.25, -1)
  panel(2, 2.5, -1, 1.25, 0, Math.PI / 2)
  panel(2, 2.5, 1, 1.25, 0, Math.PI / 2)
  panel(2, 0.75, 0, 0.375, 1)
  panel(2, 0.5, 0, 2.25, 1)
  panel(0.25, 1.25, -0.875, 1.375, 1)
  panel(0.25, 1.25, 0.875, 1.375, 1)
  const glass = panel(1.5, 1.25, 0, 1.375, 1)
  glass.userData.matKey = 'glass'
  glass.geometry.boundsTree = new MeshBVH(glass.geometry)
  const ceiling = panel(4, overhang ? 3.5 : 2, 0, 2.5, overhang ? 0.75 : 0)
  ceiling.rotation.x = Math.PI / 2
  roof.add(ceiling)
  roof.visible = false // the analysis still sees the roof when the app shows a cutaway
  const poly: V2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  const level = { id: 'ground', name: 'Ground', elevation: 0, ceiling: 2.5,
    corners: { a: poly[2], b: poly[3] }, rooms: [],
    walls: [{ id: 'front', a: 'a', b: 'b', thickness: 0.02, outside: 'right' as const }] }
  return {
    roots: [{ object: shell }, { object: roof, roof: true }],
    home: {
      rooms: [{ id: 'test', name: 'Test room', level: 'ground', poly, center: [0, 0], area: 4, kind: 'living', floorY: 0 }],
      wallFrames: new Map([['ground', wallFrames(level, [])]]),
      windowGlazing: [{ id: 'south', level: 'ground', room: 'test', outward: new Vector3(0, 0, 1),
        panes: [[new Vector3(-0.75, 0.75, 1), new Vector3(0.75, 0.75, 1), new Vector3(-0.75, 2, 1)]] }],
    },
  }
}

it('traces a clear window and a roof overhang through the winter and summer sun paths', async () => {
  const signal = new AbortController().signal
  const scene = toyRoom(true)
  const workerScene = new ShadeScene(true)
  finishSlices(captureOccluders(scene, (packet) => workerScene.add(structuredClone(packet))))
  const trace = workerScene.trace()
  const winter = await analyzeSunDay(scene.home, trace, site, 0, '2026-12-21', signal)
  const summer = await analyzeSunDay(scene.home, trace, site, 0, '2026-06-21', signal)
  const open = toyRoom(false)
  const unshaded = await analyzeSunDay(open.home, await prepareSunTrace(open, signal), site, 0, winter.date, signal)
  // Independent ray-plane intersections at the ten-minute midpoints yield
  // these winter bin counts, with four sampled points per pane.
  const bins = [0, 12, 29, 29, 0, 6, 37, 58, 0, 5, 37, 58, 0, 11, 29, 29]
  expect(winter.rooms[0].cells.map(({ hours }) => Math.round(hours * 6))).toEqual(bins)
  expect(winter.rooms[0].mean).toBeCloseTo(bins.reduce((a, b) => a + b) / 96)
  expect(winter.rooms[0].max).toBeCloseTo(58 / 6)
  expect(winter.rooms[0].deep).toBeCloseTo((12 + 6 + 5 + 11) / 48)
  expect(winter.first).toBe(civilInstant(winter.date, 425, site.timeZone))
  expect(winter.last).toBe(civilInstant(winter.date, 995, site.timeZone))
  expect(winter.windows[0].hours).toBeCloseTo(89 / 12)
  expect(unshaded.windows[0].hours).toBeCloseTo(29 / 3)
  expect(unshaded.rooms[0].mean).toBeGreaterThan(winter.rooms[0].mean)
  expect(summer.rooms[0].mean).toBe(0)
  expect(summer.first).toBeNull()
  expect(summer.windows[0].hours).toBe(0)
  expect(summer.windows[0].roofShade).toBeCloseTo(20 / 3)
})

it('cancels pending work and never reports a completed date', async () => {
  const scene = toyRoom(true)
  const controller = new AbortController()
  const trace = await prepareSunTrace(scene, controller.signal)
  const progress: number[] = []
  await expect(analyzeSunDay(scene.home, trace, site, 0, '2026-12-21', controller.signal, (fraction) => {
    progress.push(fraction)
    controller.abort()
  })).rejects.toMatchObject({ name: 'AbortError' })
  expect(progress.length).toBeGreaterThan(0)
  expect(progress).not.toContain(1)
})
