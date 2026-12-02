import '../test/domStub'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { HOMES as SITE_HOMES } from '../model/homes/all'
import { FIXTURE_HOMES as HOMES } from '../test/fixtures'
import { MaterialLibrary } from '../engine/materials'
import { buildHome } from '../builder/buildHome'
import { makeGround, buildTerrain, oceanLevel } from './terrain'
import { makeCoast } from './coastalSite'

// Acceptance test for the adaptive terrain grid: far fewer triangles, identical detail around the house.
describe('terrain budget', () => {
  const lib = new MaterialLibrary()
  it('extends the exposed foundation below a sloping grade', () => {
    const ground = (x: number) => -0.9 + x * 0.02
    const home = buildHome(HOMES[0], lib, ground)
    const footing = home.base.getObjectByName('base:foundation') as THREE.Mesh
    const pos = footing.geometry.getAttribute('position')
    const gradeSamples: number[] = []
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) >= -0.55) continue
      gradeSamples.push(pos.getY(i))
      expect(pos.getY(i)).toBeCloseTo(ground(pos.getX(i)) - 0.11, 2)
    }
    expect(gradeSamples.length).toBeGreaterThan(4)
    expect(Math.max(...gradeSamples) - Math.min(...gradeSamples)).toBeGreaterThan(0.1)
    home.dispose()
  })

  it('joins the real lots to a street above a sandy beach and bluff', () => {
    for (const { site } of SITE_HOMES) {
      const coast = makeCoast(site)
      if (!coast) continue
      const ground = makeGround(site), sea = oceanLevel(site)
      for (const u of [-55, -12, 18, 47]) {
        const shore = coast.shore(u)
        const at = (inland: number) => ground(...coast.point(u, shore - inland))
        expect(at(0)).toBeCloseTo(sea, 4)
        expect(at(6)).toBeCloseTo(sea + 0.84, 4)
        expect(at(66) - at(12)).toBeGreaterThan(26)
        const road = coast.street(u)
        expect(road).toBeLessThan(-29)
        expect(Math.abs(ground(...coast.point(u, road - 3)) -
          ground(...coast.point(u, road + 3)))).toBeLessThan(0.45)
      }
    }
  })

  for (const spec of HOMES) {
    it(`${spec.id}: connects the beach and surf across the site`, () => {
      const ground = makeGround(spec.site)
      const coast = makeCoast(spec.site)
      if (!coast) return
      const sea = oceanLevel(spec.site)
      for (const across of [-115, -50, -7, 0, 34, 88, 147]) {
        const shore = coast.shore(across)
        const at = (metresInland: number) => ground(...coast.point(across, shore - metresInland))
        expect(at(-6)).toBeLessThan(sea - 0.4)
        expect(at(0)).toBeCloseTo(sea, 5)
        expect(at(10)).toBeCloseTo(sea + 0.91, 5)
        expect(at(73) - at(63)).toBeGreaterThan(6)
      }
    })

    it(`${spec.id}: keeps near detail, follows the ground far out, uses <= 35% of the triangles`, () => {
      const ground = makeGround(spec.site)
      const home = buildHome(spec, lib, ground)
      const excl = [...home.footprint, ...(spec.platforms ?? []).map((p) => p.poly)]
      const t = buildTerrain(spec.site, ground, lib, excl)
      const g = t.mesh.geometry
      const pos = g.getAttribute('position'), uv = g.getAttribute('uv'), nrm = g.getAttribute('normal')
      const tris = (g.index ? g.index.count : pos.count) / 3
      expect(tris, 'triangle budget (old uniform grid: 180000)').toBeLessThanOrEqual(Number(process.env.TERRAIN_BUDGET ?? 0.35) * 180000)
      g.computeBoundingBox()
      const b = g.boundingBox!
      for (const [v, want] of [[b.min.x, -75], [b.max.x, 75], [b.min.z, -75], [b.max.z, 75]]) expect(Math.abs(v - want), 'extent stays a 150 m square on the origin').toBeLessThan(1e-3)
      // every vertex of the original 0.5 m lattice within 24 m of the centre is still present
      const have = new Set<string>()
      for (let i = 0; i < pos.count; i++) have.add(`${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`)
      let missing = 0
      for (let x = -24; x <= 24.001; x += 0.5) for (let z = -24; z <= 24.001; z += 0.5) if (!have.has(`${Math.round(x * 1000)},${Math.round(z * 1000)}`)) missing++
      expect(missing, 'original 0.5 m vertices missing within 24 m').toBe(0)
      // heights come from the ground function, uv = (x, -z) in metres, unit normals
      const n = new THREE.Vector3()
      for (let i = 0; i < pos.count; i += 5) {
        expect(Math.abs(pos.getY(i) - ground(pos.getX(i), pos.getZ(i)))).toBeLessThan(1e-4)
        expect(Math.abs(uv.getX(i) - pos.getX(i)) + Math.abs(uv.getY(i) + pos.getZ(i))).toBeLessThan(1e-4)
        expect(Math.abs(n.fromBufferAttribute(nrm, i).length() - 1)).toBeLessThan(1e-3)
      }
      // beyond the detailed zone the surface still follows the ground closely
      const ray = new THREE.Raycaster(), probe = new THREE.Mesh(g)
      let worst = 0
      for (let k = 0; k < 160; k++) {
        const a = k * 2.39996, r = 25 + (k * 7.3) % 48
        const x = Math.cos(a) * r, z = Math.sin(a) * r
        ray.set(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0))
        const hit = ray.intersectObject(probe)[0]
        expect(hit, `surface exists at ${x.toFixed(1)},${z.toFixed(1)}`).toBeTruthy()
        worst = Math.max(worst, Math.abs(hit.point.y - ground(x, z)))
      }
      expect(worst, 'max height error beyond 25 m (m)').toBeLessThan(0.06)
    })
  }
})
