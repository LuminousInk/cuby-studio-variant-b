import { expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { HOMES } from '../model/homes/all'
import { LA_DEFAULT_STYLE, LA_REBUILD_STYLES, laSpecWithInterior } from '../model/homes/laRebuildStyles'
import { viewMoves, walkViewFailures } from './viewspots'
import { fitWalkView, setWalkLensShift } from '../nav/walkSpawn'

it('reports suggested walk viewpoint moves for layout editing', () => {
  writeFileSync('src/test/view-moves.json', JSON.stringify(Object.fromEntries(HOMES.map((home) => [home.id, viewMoves(home)])), null, 1))
}, 60000)

it.each(HOMES)('$id opens walk views on a clear, composed frame', async (home) => {
  expect(await walkViewFailures(home)).toEqual([])
}, 60000)

it.each(LA_REBUILD_STYLES.filter(({ id }) => id !== LA_DEFAULT_STYLE))('$id keeps LA Rebuild viewpoints clear', async ({ id }) => {
  const home = HOMES.find(({ id }) => id === 'la-rebuild')!
  expect(await walkViewFailures(laSpecWithInterior(home, id))).toEqual([])
}, 60000)

const listingHomeIds = ['woodland-modern', 'modern-farmhouse', 'aspen', 'desert-694', 'desert-1118', 'la-rebuild']
it.each(HOMES.filter(({ id }) => listingHomeIds.includes(id)))('$id keeps listing views plumb at desktop and phone focal lengths', (home) => {
  const laListingIds = ['great', 'kitchen', 'dining', 'master', 'bedroom', 'bath', 'vanity', 'galley']
  const views = home.views.filter((view) => view.mode === 'walk' && (home.id !== 'la-rebuild' || laListingIds.includes(view.id)))
  for (const authored of views) {
    // An open stairwell faces up the flight from its foot. It is covered by the
    // walk clearance check above and does not use a level room-photo lens.
    if (home.levels.some(({ rooms }) => rooms.some(room => room.id === authored.id && room.ceiling === 'open'))) continue
    if (home.id !== 'la-rebuild') {
      expect(authored.portrait?.pos).toBeDefined()
      expect(authored.portrait?.pos).not.toEqual(authored.pos)
      expect(authored.portrait?.target).not.toEqual(authored.target)
    }
    const floor = home.platforms?.find(({ id }) =>
      (authored.id === 'porch' && id === 'porch-deck') || (authored.id === 'deckwalk' && id === 'deck'))?.top
      ?? home.levels.reduce((closest, { elevation }) =>
        Math.abs(authored.pos[1] - 1.32 - elevation) < Math.abs(authored.pos[1] - 1.32 - closest) ? elevation : closest,
      home.levels[0].elevation)
    for (const aspect of [1.6, 390 / 664]) {
      const view = fitWalkView(authored, aspect)
      expect(view.pos[1] - floor).toBeGreaterThanOrEqual(1.20)
      expect(view.pos[1] - floor).toBeLessThanOrEqual(1.40)
      expect(view.pos[1]).toBe(view.target[1])
      const fov = view.fov!
      const horizontal = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) * aspect))
      const angle = Math.round((aspect < 1 ? horizontal : fov) * 1e6) / 1e6
      expect(angle).toBeGreaterThanOrEqual(aspect < 1 ? 47 : 46)
      expect(angle).toBeLessThanOrEqual(aspect < 1 ? 70 : 58)

      const camera = new PerspectiveCamera(fov, aspect)
      camera.position.set(...view.pos)
      camera.lookAt(new Vector3(...view.target))
      camera.updateMatrixWorld(true)
      const post = new Vector3(view.target[0] + 0.35, floor, view.target[2])
      const before = post.clone().project(camera)
      setWalkLensShift(camera, view.lensShift)
      const bottom = post.clone().project(camera)
      const top = post.clone().setY(floor + 2).project(camera)
      expect(bottom.x).toBeCloseTo(top.x, 6)
      expect(bottom.y - before.y).toBeCloseTo(2 * view.lensShift!, 6)
      setWalkLensShift(camera)
      expect(post.project(camera).y).toBeCloseTo(before.y, 6)
    }
  }
})

it('rejects a LA Rebuild great-room view aimed through a nearby solid wall', async () => {
  const home = structuredClone(HOMES.find(({ id }) => id === 'la-rebuild')!)
  const great = home.views.find(({ id }) => id === 'great')!
  const floor = home.levels[0].elevation
  great.pos = [10.85, floor + 1.55, -2.11]
  great.target = [12.3, floor + 1.08, -2.22]
  great.fov = 70
  delete great.portrait
  delete great.eyeHeight
  delete great.lensShift
  const failures = await walkViewFailures(home)
  expect(failures.some((failure) => failure.startsWith('great on phone'))).toBe(true)
}, 60000)
