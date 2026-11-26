import '../test/domStub'
import { describe, expect, it } from 'vitest'
import { FIXTURE_HOMES } from '../test/fixtures'
import { MaterialLibrary } from '../engine/materials'
import { buildHome } from '../builder/buildHome'
import { placeFurniture } from '../furniture/catalog'
import { stats } from '../test/golden'

describe('furniture batching', () => {
  it('keeps per-material triangles and bounds while cutting draw calls', async () => {
    const spec = FIXTURE_HOMES[0]
    const ground = () => 0
    const lib = new MaterialLibrary()
    const home = buildHome(spec, lib, ground)

    // glTF models cannot be fetched under node: they are skipped in both runs, so the comparison holds
    const plain = stats(await placeFurniture(spec, lib, home, ground, { batch: false }))
    const batched = stats(await placeFurniture(spec, lib, home, ground))

    expect(Object.keys(batched.byMat)).toEqual(Object.keys(plain.byMat))
    for (const key of Object.keys(plain.byMat)) {
      expect(batched.byMat[key]!.tris, `triangles for material ${key}`).toBe(plain.byMat[key]!.tris)
    }

    expect(batched.bounds.length).toBe(plain.bounds.length)
    for (let i = 0; i < plain.bounds.length; i++) {
      expect(batched.bounds[i]!, `bounds[${i}]`).toBeCloseTo(plain.bounds[i]!, 2)
    }

    expect(batched.meshes).toBeLessThanOrEqual(Math.floor(plain.meshes * 0.4))
  })
})
