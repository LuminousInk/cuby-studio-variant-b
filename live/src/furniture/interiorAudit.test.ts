import { expect, it } from 'vitest'
import { withInteriorAssets } from '../test/interiorAssets'
import { HOMES } from '../model/homes/all'
import { auditCollection, auditInterior, visibleLampContinuity } from './interiorAudit'
import { makeObject } from './catalog'
import { MaterialLibrary } from '../engine/materials'
import { batchByCluster } from '../engine/batch'
import * as THREE from 'three'

it('audits every shipped layout and level without physical errors', async () => {
  const results = await withInteriorAssets(() => auditCollection())
  expect([...new Set(results.map(({ home }) => home))]).toEqual(HOMES.map(({ id }) => id))
  expect(results.filter(({ home }) => home === 'la-rebuild')).toHaveLength(5)
  for (const result of results) {
    expect(result.levels).toEqual(HOMES.find(({ id }) => id === result.home)?.levels.map(({ id }) => id))
    expect(result.objects).toBeGreaterThan(0)
  }
  const errors = results.flatMap(({ home, style, issues }) => issues
    .filter(({ severity }) => severity === 'error').map((issue) => ({ home, style, ...issue })))
  expect(errors).toEqual([])
})

it('keeps the actual tripod continuous after fitting and batching at phone detail', async () => {
  const lamp = await withInteriorAssets(() => makeObject({ id: 'flamp', type: 'floorLamp', x: 0, z: 0 },
    new MaterialLibrary().furn(), 'low'))
  expect(lamp?.name).toBe('floor_lamp_tripod')
  expect(visibleLampContinuity(lamp!)).toBe(true)
  const before = new THREE.Box3().setFromObject(lamp!, true)
  const batch = batchByCluster(lamp!, () => 'test', { decodeAssets: true })
  const after = new THREE.Box3().setFromObject(batch, true)
  for (const point of ['min', 'max'] as const) expect(after[point].distanceTo(before[point])).toBeLessThan(1e-5)
  expect(visibleLampContinuity(batch)).toBe(true)
})

it('finds unsupported objects, solid collisions and invalid scale in a generated layout', async () => {
  const spec = structuredClone(HOMES[0])
  const sofa = spec.furniture!.find(({ type }) => type === 'sofa')!
  spec.furniture = [
    { ...sofa, id: 'oversized', p: { style: 'track', len: 3.1 } },
    { ...sofa, id: 'collision' },
    { id: 'unsupported', type: 'tableLamp', x: sofa.x - 1.1, z: sofa.z - 1.7, y: 3.1 },
    { id: 'unmounted', type: 'pendant', x: sofa.x, z: sofa.z },
  ]
  const { issues } = await withInteriorAssets(() => auditInterior(spec))
  expect(issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ category: 'SCALE', item: 'oversized', severity: 'error' }),
    expect.objectContaining({ category: 'INTERPENETRATION', item: 'oversized', severity: 'error' }),
    expect.objectContaining({ category: 'FLOATING', item: 'unsupported', severity: 'error' }),
    expect.objectContaining({ category: 'FIXTURES', item: 'unmounted', severity: 'error' }),
  ]))
})
