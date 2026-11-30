import '../test/domStub'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { HOMES } from '../model/homes'
import { MaterialLibrary } from '../engine/materials'
import { buildHome } from '../builder/buildHome'
import { makeGround } from '../test/fixtures/ground'
import { makeItem, placeFurniture } from './catalog'
import artworks from './artworks.json'

// Use the procedural prop fallbacks under Node. The sandboxed browser loads the packed scans.
vi.mock('../engine/models', () => ({ loadModelLod: vi.fn(async () => { throw new Error('scans unavailable in test') }) }))

it.each(HOMES)('stages the indoor supports in $id', async (spec) => {
  const lib = new MaterialLibrary()
  const ground = makeGround(spec.site)
  const home = buildHome(spec, lib, ground)
  const before = JSON.stringify(spec.furniture)
  const root = await placeFurniture(spec, lib, home, ground, { batch: false, configurableKitchen: true, tier: 'low' })
  expect(JSON.stringify(spec.furniture)).toBe(before)
  root.updateMatrixWorld(true)

  const support = (type: string) => {
    const item = spec.furniture?.find((q) => q.type === type)
    return item ? root.getObjectByName(`item:${item.id}`) : undefined
  }
  const staged = (host: THREE.Object3D | undefined, prop: string) => {
    const child = host?.getObjectByName(`staging:${prop}`)
    expect(child, `${host?.name} has ${prop}`).toBeDefined()
    return new THREE.Box3().setFromObject(child!)
  }

  const coffee = support('coffeeTable')!
  const book = staged(coffee, 'book')
  expect(book.min.y).toBeCloseTo(coffee.position.y + 0.36, 4)
  if (spec.id === 'desert-694') {
    const tray = staged(coffee, 'tray')
    expect(tray.min.y).toBeCloseTo(book.min.y, 4)
    expect(staged(coffee, 'candle').min.y).toBeGreaterThan(tray.min.y)
  } else if (spec.id === 'desert-1118') {
    expect(staged(coffee, 'bowl').min.y).toBeCloseTo(book.min.y, 4)
  } else if (spec.id !== 'woodland-modern') {
    expect(staged(coffee, 'branchVase').min.y).toBeCloseTo(book.min.y, 4)
  }
  staged(support('sofa'), 'throw')
  if (spec.id === 'la-rebuild') {
    const table = support('diningTable')!
    const vessel = root.getObjectByName('item:dining-vessel')
    expect(vessel?.position.y).toBeCloseTo(table.position.y + 0.75)
    staged(table, 'bowl')
  } else staged(support('diningSet') ?? support('diningTable'), 'vase')
  staged(support('nightstand'), 'book')

  const island = support('island')!
  const bowl = staged(island, 'bowl')
  expect(bowl.min.y).toBeCloseTo(island.position.y + 0.91, 4)
  expect(staged(island, 'lemon').min.y).toBeGreaterThan(bowl.min.y)
  expect(staged(island, 'board').min.y).toBeCloseTo(bowl.min.y, 4)
  if (spec.id === 'la-rebuild') expect(island.getObjectByName('staging:kettle')).toBeUndefined()
  else expect(staged(island, 'kettle').min.y).toBeCloseTo(bowl.min.y, 4)
  const stool = support('barStool')!
  const oldStool = spec.furniture?.find((q) => q.type === 'barStool')!
  expect(stool.position.distanceTo(island.position)).toBeLessThan(Math.hypot(oldStool.x - island.position.x, oldStool.z - island.position.z))

  const vanity = support('vanity')!
  expect(staged(vanity, 'plant').min.y).toBeCloseTo(vanity.position.y + 0.86, 4)
  if (spec.id === 'la-rebuild') {
    expect(staged(vanity, 'tray').min.y).toBeCloseTo(vanity.position.y + 0.86, 4)
    expect(root.getObjectByName('item:bath-towel-rail')).toBeDefined()
    expect(root.getObjectByName('item:bath-art')).toBeDefined()
  } else {
    expect(staged(vanity, 'basket').min.y).toBeCloseTo(vanity.position.y, 4)
    staged(vanity, 'towels')
  }
  const desk = support('desk')
  if (desk) staged(desk, 'book')
})

it('keeps the framed print at the source image aspect ratio', () => {
  const lib = new MaterialLibrary()
  const frame = makeItem('art', { w: 1.35, h: 0.65, seed: 7, frame: 'oak' }, lib.furn())!
  const print = frame.children.find((node) => node instanceof THREE.Mesh && node.material.name.startsWith('AIC ')) as THREE.Mesh
  const id = Number(print.material.name.slice(4))
  const work = artworks.find((w) => w.id === id)!
  const size = new THREE.Box3().setFromObject(print).getSize(new THREE.Vector3())
  expect(size.x / size.y).toBeCloseTo(work.width / work.height, 5)
  const bounds = new THREE.Box3().setFromObject(frame)
  expect(bounds.max.z).toBeCloseTo(0.024)
  expect(bounds.max.y).toBeLessThanOrEqual(0.651)
})
