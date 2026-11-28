import '../test/domStub'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildHome } from '../builder/buildHome'
import { MaterialLibrary } from '../engine/materials'
import { laRebuild } from '../model/homes/laRebuild'
import { plantingClearance } from './plantingClearance'
import { instanceSpecimenTrees } from './specimenTrees'
import { makeGround } from './terrain'

describe('planting clearance', () => {
  it('blocks a tilted scan that crosses a wall with its centre outside', () => {
    const clears = plantingClearance([[[0, 0], [3, 0], [3, 2], [0, 2]]])
    const rock = new THREE.BoxGeometry(0.6, 1.5, 0.4).translate(0, 0.75, 0)
    const matrix = new THREE.Matrix4().makeRotationX(-Math.PI / 5).setPosition(1.5, 0, 2.65)

    expect(clears(rock, matrix)).toBe(false)
    matrix.setPosition(1.5, 0, 3.35)
    expect(clears(rock, matrix)).toBe(true)
    rock.dispose()
  })

  it.each(['mobile', 'specimen'] as const)('keeps the authored oak and rejects its old Bedroom placement at %s detail', (detail) => {
    const ground = makeGround(laRebuild.site)
    const lib = new MaterialLibrary()
    const home = buildHome(laRebuild, lib, ground)
    const clear = plantingClearance([...home.footprint, ...laRebuild.platforms!.map((p) => p.poly)], home.bounds.max.y)
    const oak = laRebuild.site.trees!.find((t) => t.species === 'oak')!
    const placement = { x: oak.x, y: ground(oak.x, oak.z) - 0.05, z: oak.z, scale: oak.scale!, rot: THREE.MathUtils.degToRad(oak.rot!) }
    const old = instanceSpecimenTrees('oak', [{ ...placement, x: 21, z: -6, scale: 1 }], detail, false, undefined, clear)
    const current = instanceSpecimenTrees('oak', [placement], detail, false, undefined, clear)

    expect(old.children).toHaveLength(0)
    expect(current.children).toHaveLength(2)
    for (const mesh of current.children) (mesh as THREE.InstancedMesh).dispose()
    home.dispose()
  })
})
