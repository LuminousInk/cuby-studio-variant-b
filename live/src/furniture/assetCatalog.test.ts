import { describe, expect, it } from 'vitest'
import { Box3, Vector3, type Mesh } from 'three'
import { loadModel } from '../engine/models'
import { withInteriorAssets } from '../test/interiorAssets'
import { ASSET_MODELS } from './assetCatalog'
import credits from './modelCredits.json'

interface Entry {
  type: string
  key: string
  size: [number, number, number]
  front: string
  styles: string[]
  rooms: string[]
  tris: number
  tris50: number
  credit: object
}
const smallProps = new Set(['vase', 'books', 'bowl', 'candle', 'candleholder', 'magazine', 'plate',
  'wineGlass', 'towel', 'pillow', 'throw', 'tray', 'oliveOil', 'cuttingBoard'])
const packs = import.meta.glob('./packs/*.json', { eager: true, import: 'default' }) as Record<string, Entry[]>

describe('merged furniture packs', () => {
  it('registers each model once with its donated dimensions, orientation and credit', () => {
    const keys = Object.values(ASSET_MODELS).flat().map(({ key }) => key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const entry of Object.values(packs).flat()) {
      expect(ASSET_MODELS[entry.type].find(({ key }) => key === entry.key)).toMatchObject({
        size: entry.size, front: entry.front, styles: entry.styles, rooms: entry.rooms, studio: true, lod50: true,
      })
      expect(credits[entry.key as keyof typeof credits]).toEqual(entry.credit)
    }
  })
  for (const [path, pack] of Object.entries(packs)) {
    it(`loads both levels of every model in ${path.split('/').at(-1)}`, async () => {
      await withInteriorAssets(async () => {
        const errors: string[] = []
        for (const { key, size, tris, tris50, type } of pack) for (const [suffix, triangles] of [['', tris], ['-lod50', tris50]] as const) {
          const name = key + suffix
          const scene = await loadModel(name)
          const bounds = new Box3().setFromObject(scene, true)
          const v = bounds.getSize(new Vector3())
          const actualSize = [v.x, v.z, v.y]
          if (actualSize.some((n, i) => Math.abs(n - size[i]) > Math.max(0.025, size[i] * 0.07))) {
            errors.push(`${name}: bounds ${actualSize.map((n) => n.toFixed(3)).join(' × ')}; manifest ${size.join(' × ')}`)
          }
          let actualTriangles = 0
          scene.traverse((node) => {
            const mesh = node as Mesh
            if (mesh.isMesh) actualTriangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3
          })
          const budget = smallProps.has(type) ? 6_000 : /sofa|sectional|bed|diningSet|outdoorLoungeSet|pergola/i.test(type) ? 45_000 : 15_000
          if (actualTriangles !== triangles || actualTriangles > budget * (suffix ? 0.5 : 1)) {
            errors.push(`${name}: ${actualTriangles} triangles; manifest ${triangles}; budget ${budget * (suffix ? 0.5 : 1)}`)
          }
        }
        expect(errors).toEqual([])
      })
    })
  }
})
