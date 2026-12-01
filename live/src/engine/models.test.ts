import '../test/domStub'
import { readFile } from 'node:fs/promises'
import { afterEach, expect, it, vi } from 'vitest'
import { loadModel, modelsPending } from './models'

afterEach(() => vi.unstubAllGlobals())

it('can retry a plain model after its relative URL fails to resolve', async () => {
  const request = vi.fn(globalThis.fetch)
  vi.stubGlobal('fetch', request)

  await expect(loadModel('retry-fixture')).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(1)
  expect(modelsPending()).toBe(0)

  request.mockResolvedValueOnce(Response.json({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ name: 'retried scene', nodes: [] }],
  }))
  const model = await loadModel('retry-fixture')
  expect(model.name).toBe('retried_scene')
  expect(request).toHaveBeenCalledTimes(2)
  expect(modelsPending()).toBe(0)
})

it('loads compact geometry without decoding the maps its shared materials replace', async () => {
  const file = new URL('../../public/assets/models/tb_nightstand_oak_taper-lod50.json', import.meta.url)
  const document = JSON.parse(await readFile(file, 'utf8'))
  const materials = document.materials.map(({ name }: { name: string }) => name)
  const request = vi.fn(async () => Response.json(document))
  vi.stubGlobal('fetch', request)

  const key = 'compact-material-test-lod50'
  const model = await loadModel(key, materials)
  expect(model.children.length).toBeGreaterThan(0)
  expect(await loadModel(key, materials.toReversed())).toBe(model)
  expect(request).toHaveBeenCalledTimes(1)
})
