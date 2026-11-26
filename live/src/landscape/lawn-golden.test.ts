import '../test/domStub'
import * as THREE from 'three'
import { expect, it } from 'vitest'
import { buildLawn } from './lawn'
import { golden, stats } from '../test/golden'

// Lawn placement must stay identical however the instances are organised (one mesh or spatial chunks).
it('lawn clumps are placed exactly as before', () => {
  const ground = (x: number, z: number) => 0.3 * Math.sin(x * 0.2) + 0.2 * Math.cos(z * 0.3)
  const lawn: THREE.Object3D = buildLawn({ ground, lawnAt: (x, z) => x * x + z * z > 16, count: 6000, centre: [0, 2], radius: 30 })
  lawn.updateMatrixWorld(true)
  const m = new THREE.Matrix4(), p = new THREE.Vector3()
  let count = 0, sx = 0, sy = 0, sz = 0, s2 = 0
  let geo: THREE.BufferGeometry | null = null
  lawn.traverse((o) => {
    const im = o as THREE.InstancedMesh
    if (!im.isInstancedMesh) return
    geo = im.geometry
    for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.premultiply(im.matrixWorld); p.setFromMatrixPosition(m); sx += p.x; sy += p.y; sz += p.z; s2 += p.x * p.z; count++ }
  })
  expect(golden('lawn-analytic', { count, geo: stats(new THREE.Mesh(geo!)), sum: [sx, sy, sz, s2].map((v) => Math.round(v * 100) / 100) })).toEqual([])
})
