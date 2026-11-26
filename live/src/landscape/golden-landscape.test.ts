import '../test/domStub'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { coniferGeometry, CONIFER_SPECIES } from './conifer'
import { buildLawn } from './lawn'
import { makeGround } from './terrain'
import { FIXTURE_HOMES as HOMES } from '../test/fixtures'
import { golden, stats } from '../test/golden'

describe('landscape golden', () => {
  it('conifer geometry unchanged', () => {
    const out: Record<string, unknown> = {}
    for (const [sp, def] of Object.entries(CONIFER_SPECIES)) {
      for (const seed of [1, 2]) {
        const g = coniferGeometry(seed * 31 + def.height, def.kind, def.height)
        const grp = new THREE.Group()
        grp.add(new THREE.Mesh(g.foliage, Object.assign(new THREE.MeshStandardMaterial(), { name: 'foliage' })))
        grp.add(new THREE.Mesh(g.trunk, Object.assign(new THREE.MeshStandardMaterial(), { name: 'bark' })))
        out[`${sp}#${seed}`] = stats(grp)
      }
    }
    expect(golden('landscape-conifers', out)).toEqual([])
  })
  it('lawn placement unchanged', () => {
    const out: Record<string, unknown> = {}
    for (const spec of HOMES.filter((h) => h.site.ground === 'lawn' || h.site.ground === 'meadow')) {
      const ground = makeGround(spec.site)
      const lawn: THREE.Object3D = buildLawn({ ground, lawnAt: () => true, count: 3000, centre: [0, 2], radius: 30 })
      lawn.updateMatrixWorld(true)
      const m = new THREE.Matrix4(), p = new THREE.Vector3()
      let sx = 0, sy = 0, sz = 0, count = 0
      let geo: THREE.BufferGeometry | null = null
      lawn.traverse((o) => {
        const im = o as THREE.InstancedMesh
        if (!im.isInstancedMesh) return
        geo = im.geometry
        for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.premultiply(im.matrixWorld); p.setFromMatrixPosition(m); sx += p.x; sy += p.y; sz += p.z; count++ }
      })
      out[spec.id] = { count, geo: stats(new THREE.Mesh(geo!)), sum: [sx, sy, sz].map((v) => Math.round(v * 100) / 100) }
    }
    expect(golden('landscape-lawn', out)).toEqual([])
  })
})
