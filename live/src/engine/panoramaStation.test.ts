import '../test/domStub'
import { Raycaster, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { buildHome } from '../builder/buildHome'
import { placeFurniture } from '../furniture/catalog'
import { makeGround } from '../landscape/terrain'
import { HOMES } from '../model/homes/all'
import { laSpecWithInterior } from '../model/homes/laRebuildStyles'
import type { TourObstacle } from '../nav/tourPath'
import stations from '../../../tools/panos/stations.json'
import { MaterialLibrary } from './materials'
import { panoramaStation } from './panoramaStation'

vi.mock('./models', () => ({ loadModelLod: vi.fn(async () => { throw new Error('scans unavailable in test') }) }))

it.each(HOMES)('finds a supported eye-level pose for every $id panorama', async (base) => {
  const spec = base.interiorStyles === 'la-rebuild' ? laSpecWithInterior(base, base.finishes.interior) : base
  const lib = new MaterialLibrary()
  const ground = makeGround(spec.site)
  const home = buildHome(spec, lib, ground)
  const furniture: TourObstacle[] = []
  await placeFurniture(spec, lib, home, ground, {
    batch: false, configurableKitchen: true, tier: 'low',
    onFurnitureBounds(holder, bounds) {
      holder.updateWorldMatrix(true, false)
      furniture.push({ bounds, baseY: holder.position.y, inverse: holder.matrixWorld.clone().invert() })
    },
  })
  home.root.updateMatrixWorld(true)
  const ray = new Raycaster()
  const floorAt = (x: number, z: number, maxY: number) => {
    ray.set(new Vector3(x, maxY + 0.05, z), new Vector3(0, -1, 0))
    return ray.intersectObjects(home.walkables, false)[0]?.point.y ?? ground(x, z)
  }
  const route = stations[spec.id as keyof typeof stations]
  expect(route.length).toBeGreaterThanOrEqual(5)
  expect(route.length).toBeLessThanOrEqual(6)
  for (const station of route) {
    const pose = panoramaStation(station, spec, home, furniture, floorAt)
    const [x, y, z] = pose.pos
    expect(y - floorAt(x, z, y - 1.3), station.id).toBeCloseTo(1.55)
    expect(Math.hypot(pose.target[0] - x, pose.target[2] - z), station.id).toBeGreaterThan(0.55)
  }
  home.dispose()
})
