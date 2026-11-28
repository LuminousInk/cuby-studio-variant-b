import '../test/domStub'
import { readFileSync } from 'node:fs'
import type { WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildHome } from '../builder/buildHome'
import { placeFurniture } from '../furniture/catalog'
import { makeGround } from '../landscape/terrain'
import { HOMES } from '../model/homes'
import '../nav/Navigator'
import { fetchLightmapData, fetchLightmapManifest } from './lightmaps'
import { LIGHTMAP_PRESETS } from './lightmapFormat'
import type { LightmapMesh, LightmapManifest } from './lightmapFormat'
import { MaterialLibrary } from './materials'

const path = new URL('../../public/assets/lightmaps/', import.meta.url)
const renderer = {
  getContext: () => ({ createBuffer: () => ({}), bindBuffer() {}, bufferData() {} }),
} as unknown as WebGLRenderer

describe('shipped daylight atlases', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(new URL(url.replace('./assets/lightmaps/', ''), path))))
    vi.stubGlobal('createImageBitmap', async (blob: Blob) => {
      const bytes = Buffer.from(await blob.arrayBuffer())
      expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
      expect(bytes.toString('ascii', 8, 12)).toBe('WEBP')
      // Read the dimensions of the VP8L chunk in the shipped lossless WebP.
      expect(bytes.toString('ascii', 12, 16)).toBe('VP8L')
      const size = bytes.readUInt32LE(21)
      return { width: (size & 0x3fff) + 1, height: ((size >> 14) & 0x3fff) + 1, close: vi.fn() }
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  for (const spec of HOMES) {
    it.each([
      { mode: 'baking fixtures', options: { bakeOnly: true } },
      { mode: 'loading staged furniture', options: { lightmaps: true } },
      { mode: 'loading compact furniture', options: { lightmaps: true, tier: 'low' as const, renderer } },
    ])(`matches every indexed triangle of ${spec.id} when $mode`, async ({ options }) => {
      const signal = new AbortController().signal
      const manifest = await fetchLightmapManifest(spec, signal)
      expect(manifest).not.toBeNull()
      const size = ['manifest.json', 'uv.bin', ...manifest!.levels.flatMap(({ id }) => LIGHTMAP_PRESETS.map((preset) => `${id}-${preset}.webp`))]
        .reduce((total, name) => total + readFileSync(new URL(`${spec.id}/${name}`, path)).length, 0)
      expect(size).toBeLessThanOrEqual(1_500_000)
      const ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
      const lib = new MaterialLibrary()
      lib.furn(true)
      lib.applyFinishes(spec.finishes)
      const home = buildHome(spec, lib, ground, true)
      const furniture = await placeFurniture(spec, lib, home, ground, { ...options, configurableKitchen: true })
      const receivers = [...home.lightmapMeshes,
        ...furniture.children.filter((mesh): mesh is LightmapMesh => !!mesh.userData.lightmapLevel)]
      for (const mesh of home.lightmapMeshes) mesh.geometry.computeBoundsTree({ indirect: true })
      const data = await fetchLightmapData(spec.id, manifest!, signal, 'tier' in options)
      const bake = data?.apply(receivers)
      expect(bake).toBeTruthy()
      bake!.update(12, 55, 17.5, true)
      expect(receivers.every((mesh) => mesh.geometry.hasAttribute('uv2') && mesh.material.lightMapIntensity > 0)).toBe(true)
      expect(home.lightmapMeshes.every((mesh) => mesh.geometry.boundsTree)).toBe(true)
      bake!.update(17.5, 14, 17.5, false)
      expect(receivers.every((mesh) => mesh.material.lightMapIntensity === 0)).toBe(true)
      bake!.update(21, -15, 17.5, true)
      expect(receivers.every((mesh) => mesh.material.lightMapIntensity === 0)).toBe(true)
      bake!.dispose()
      expect(receivers.every((mesh) => mesh.material.lightMap === null)).toBe(true)
    })
  }

  it('rejects malformed atlas dimensions', async () => {
    const spec = HOMES[0]
    const signal = new AbortController().signal
    const manifest = await fetchLightmapManifest(spec, signal) as LightmapManifest
    manifest.levels[0].width += 1
    expect(await fetchLightmapData(spec.id, manifest, signal)).toBeNull()
  })

  it('rejects a movable furniture edit before applying the authored bake', async () => {
    const edited = structuredClone(HOMES[0])
    edited.furniture!.find(({ type }) => type === 'sofa')!.x += 0.25
    expect(await fetchLightmapManifest(edited, new AbortController().signal)).toBeNull()
  })

  it('rejects a saved layout edit before applying the authored bake', async () => {
    const edited = structuredClone(HOMES[0])
    const corners = edited.levels[0].corners
    corners[Object.keys(corners)[0]][0] += 0.25
    expect(await fetchLightmapManifest(edited, new AbortController().signal)).toBeNull()
  })
})
