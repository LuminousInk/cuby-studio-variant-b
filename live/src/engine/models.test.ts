import '../test/domStub'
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
