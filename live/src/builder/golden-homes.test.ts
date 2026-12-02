import '../test/domStub'
import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes/all'
import { MaterialLibrary } from '../engine/materials'
import { makeGround, buildTerrain } from '../landscape/terrain'
import { buildHome } from './buildHome'
import { golden, stats } from '../test/golden'

// Every house (and its terrain) must build to exactly the same geometry before and after a refactor.
describe('house builder golden', () => {
  const lib = new MaterialLibrary()
  for (const spec of HOMES) {
    it(`${spec.id} builds unchanged`, () => {
      const ground = makeGround(spec.site)
      const home = buildHome(spec, lib, ground)
      const excl = [...home.footprint, ...(spec.platforms ?? []).map((p) => p.poly)]
      const terrain = buildTerrain(spec.site, ground, lib, excl, false, home.foundationContacts)
      const out = {
        house: stats(home.root),
        colliders: home.colliders.length,
        walkables: home.walkables.length,
        rooms: home.rooms.map((r) => [r.level, +r.floorY.toFixed(4), r.poly.length]),
        footprint: home.footprint.map((f) => f.length),
        // the terrain grid itself is covered by landscape/terrain-budget.test.ts; beds, paths and the far ring stay exact
        terrain: (() => { terrain.group.remove(terrain.mesh); const st = stats(terrain.group); terrain.group.add(terrain.mesh); return st })(),
        groundSamples: [-20, -7, 0, 9, 23].map((x) => +ground(x, x * 0.6 - 3).toFixed(4)),
      }
      expect(golden(`home-${spec.id}`, out)).toEqual([])
    })
  }
})
