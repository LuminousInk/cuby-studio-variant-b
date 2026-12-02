import '../test/domStub'
import { readdirSync, readFileSync } from 'node:fs'
import { UnsignedInt5999Type } from 'three'
import type { Mesh, MeshStandardMaterial, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildHome } from '../builder/buildHome'
import { authoredHome, packageSpec } from '../furniture/interiorPackages'
import { placeFurniture } from '../furniture/catalog'
import { makeGround } from '../landscape/terrain'
import { HOMES } from '../model/homes/all'
import { LA_REBUILD_STYLES, laSpecWithInterior } from '../model/homes/laRebuildStyles'
import { emptyWallPaint, paintWall, wallRoomKey } from '../model/wallFinish'
import '../nav/Navigator'
import { fetchLightmapData, fetchLightmapManifest } from './lightmaps'
import { LIGHTMAP_PRESETS, lightmapShellKey } from './lightmapFormat'
import type { LightmapMesh, LightmapManifest } from './lightmapFormat'
import { MaterialLibrary } from './materials'
import { WallFinishes } from './wallFinishes'

const path = new URL('../../public/assets/lightmaps/', import.meta.url)
const previousBakeBytes: Readonly<Record<string, number>> = {
  'woodland-modern': 1_305_489,
  'modern-farmhouse': 1_411_795,
  aspen: 1_429_166,
  'desert-694': 918_455,
  'desert-1118': 1_225_349,
}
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

  const la = authoredHome(HOMES.find(({ id }) => id === 'la-rebuild')!)
  const laStyles = LA_REBUILD_STYLES.map(({ id }) => laSpecWithInterior(la, id))
  const { styles: laManifests } = JSON.parse(readFileSync(new URL('la-rebuild/manifest.json', path), 'utf8')) as {
    styles?: Record<string, LightmapManifest>
  }
  const hasCurrentBake = (spec: typeof la) => laManifests?.[spec.finishes.interior]?.shell === lightmapShellKey(spec)
  const scenes = [...HOMES.filter(({ id }) => id !== la.id).map(authoredHome), ...laStyles.filter(hasCurrentBake)]

  for (const spec of scenes) {
    it.each([
      { mode: 'baking fixtures', options: { bakeOnly: true } },
      { mode: 'loading staged furniture', options: { lightmaps: true } },
      { mode: 'loading compact furniture', options: { lightmaps: true, tier: 'low' as const, renderer } },
    ])(`matches every indexed triangle of ${spec.id}/${spec.finishes.interior} when $mode`, async ({ options }) => {
      const signal = new AbortController().signal
      const manifest = await fetchLightmapManifest(spec, signal)
      expect(manifest).not.toBeNull()
      const { style, uv, levels } = manifest!
      if (style) {
        const files = levels.flatMap(({ id }) => LIGHTMAP_PRESETS.map((preset) => `${style}-${id}-${preset}.webp`))
        const size = files.reduce((total, name) => total + readFileSync(new URL(`${spec.id}/${name}`, path)).length, uv!.length)
        expect(size).toBeLessThanOrEqual(1_200_000)
      }
      const ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
      const lib = new MaterialLibrary()
      lib.furn(true)
      lib.applyFinishes(spec.finishes)
      const home = buildHome(spec, lib, ground, true)
      const furniture = await placeFurniture(spec, lib, home, ground, { ...options, configurableKitchen: true })
      const receivers = [...home.lightmapMeshes,
        ...furniture.children.filter((mesh): mesh is LightmapMesh => !!mesh.userData.lightmapLevel)]
      const originalGeometries = receivers.map((mesh) => mesh.geometry)
      for (const mesh of home.lightmapMeshes) mesh.geometry.computeBoundsTree({ indirect: true })
      const data = await fetchLightmapData(spec.id, manifest!, signal, 'tier' in options)
      const bake = data?.apply(receivers)
      expect(bake).toBeTruthy()
      bake!.update(12, 55, 17.5, true)
      expect(receivers.every((mesh) => mesh.geometry.hasAttribute('uv2') && mesh.material.lightMapIntensity > 0)).toBe(true)
      if (style) {
        const atlas = receivers[0].material.lightMap!
        expect(atlas.type).toBe(UnsignedInt5999Type)
        expect([atlas.image.width, atlas.image.height]).toEqual([levels[0].width, levels[0].height])
      }
      expect(home.lightmapMeshes.every((mesh) => mesh.geometry.boundsTree)).toBe(true)
      bake!.update(17.5, 14, 17.5, false)
      expect(receivers.every((mesh) => mesh.material.lightMapIntensity === 0)).toBe(true)
      bake!.update(21, -15, 17.5, true)
      expect(receivers.every((mesh) => mesh.material.lightMapIntensity === 0)).toBe(true)
      bake!.dispose()
      expect(receivers.every((mesh) => mesh.material.lightMap === null)).toBe(true)
      for (const [index, mesh] of receivers.entries()) expect(mesh.geometry).toBe(originalGeometries[index])
    })
  }

  it('keeps the five production bakes within their file and transfer budgets', () => {
    let growth = 0
    for (const [id, before] of Object.entries(previousBakeBytes)) {
      const directory = new URL(`${id}/`, path)
      const files = readdirSync(directory).sort()
      const { levels } = HOMES.find((spec) => spec.id === id)!
      const atlases = levels.flatMap((level) => LIGHTMAP_PRESETS.map((preset) => `${level.id}-${preset}.webp`))
      expect(files).toEqual([...atlases, 'manifest.json', 'uv.bin'].sort())
      const bytes = files.reduce((sum, name) => sum + readFileSync(new URL(name, directory)).length, 0)
      expect(bytes).toBeLessThanOrEqual(before * 2)
      growth += bytes - before
    }
    expect(growth).toBeLessThanOrEqual(6_000_000)
  })

  it('ships two LA atlases per style within the file and transfer budgets', () => {
    const directory = new URL('la-rebuild/', path)
    const files = readdirSync(directory)
    expect(files).toHaveLength(12)
    expect(files.filter((name) => name.endsWith('.webp'))).toHaveLength(10)
    expect(files.reduce((sum, name) => sum + readFileSync(new URL(name, directory)).length, 0)).toBeLessThanOrEqual(6_000_000)
  })

  it('rejects stale LA bakes across all styles and accepts current bakes for the matching specification', async () => {
    const signal = new AbortController().signal
    for (const spec of laStyles) {
      const id = spec.finishes.interior
      const manifest = await fetchLightmapManifest(spec, signal)
      const staged = await fetchLightmapManifest(packageSpec(la, id), signal)
      if (hasCurrentBake(spec)) {
        expect(manifest?.style).toBe(id)
        expect(staged?.style).toBe(id)
      } else {
        expect(manifest).toBeNull()
        expect(staged).toBeNull()
      }
      const edited = structuredClone(spec)
      edited.furniture!.find((item) => item.id === 'sofa')!.x += 0.25
      expect(await fetchLightmapManifest(edited, signal)).toBeNull()
    }
  })

  it('reuses verified shell lighting with the recipe inventory and rejects edited geometry', async () => {
    const spec = HOMES[0]
    const signal = new AbortController().signal
    const manifest = await fetchLightmapManifest(spec, signal)
    expect(manifest?.shellOnly).toBe(true)
    const ground = makeGround(spec.site)
    const library = new MaterialLibrary()
    const home = buildHome(spec, library, ground, true)
    const data = await fetchLightmapData(spec.id, manifest!, signal)
    const bake = data?.apply(home.lightmapMeshes)
    expect(bake).toBeTruthy()
    bake?.dispose()
    const edited = structuredClone(spec)
    edited.levels[0].corners[Object.keys(edited.levels[0].corners)[0]][0] += 0.25
    expect(await fetchLightmapManifest(edited, signal)).toBeNull()
    home.dispose()
  })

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

  it.each([
    { id: 'woodland-modern', roomId: 'primary', wall: ['i-l-mid', 'right'], sides: 2 },
    { id: 'la-rebuild', roomId: 'great', wall: ['w-back-living', 'left'], sides: 1 },
  ])('preserves the lighting mode and triangle count after regrouping wall finishes in $id', async ({ id, roomId, wall, sides }) => {
    const authored = HOMES.find((home) => home.id === id)!
    const spec = id === 'la-rebuild' ? packageSpec(authored, 'japandi') : authored
    const signal = new AbortController().signal
    const manifest = await fetchLightmapManifest(spec, signal)
    const lib = new MaterialLibrary()
    lib.furn(true)
    lib.applyFinishes(spec.finishes)
    const ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
    const home = buildHome(spec, lib, ground, true)
    const furniture = await placeFurniture(spec, lib, home, ground, { bakeOnly: true, configurableKitchen: true })
    const receivers = [...home.lightmapMeshes,
      ...furniture.children.filter((mesh): mesh is LightmapMesh => !!mesh.userData.lightmapLevel)]
    const daylight = manifest ? (await fetchLightmapData(spec.id, manifest, signal))!.apply(receivers) : null
    const mesh = home.lightmapMeshes.find((node) => node.geometry.hasAttribute('wallFace'))! as Mesh<
      LightmapMesh['geometry'], MeshStandardMaterial | MeshStandardMaterial[]>
    const bakedGeometry = mesh.geometry
    const bakedMaterial = mesh.material as MeshStandardMaterial
    const room = wallRoomKey('main', roomId)
    const backWall = [...home.wallFaces.values()].filter((side) =>
      side.room === room && side.id === JSON.stringify(['main', ...wall]))
    expect(backWall).toHaveLength(sides)
    const [face] = backWall
    const wallFinishes = new WallFinishes(1)
    try {
      wallFinishes.apply(home, paintWall(emptyWallPaint(), face, 13), daylight, new Map())
      expect(mesh.geometry.index!.count).toBe(bakedGeometry.index!.count)
      expect(mesh.geometry.getAttribute('uv2')?.array).toEqual(bakedGeometry.getAttribute('uv2')?.array)
      expect(mesh.geometry.groups).toHaveLength(2)
      expect((mesh.material as MeshStandardMaterial[]).find((mat) => mat.name === 'Wall · Zellige tile')?.lightMap)
        .toBe(bakedMaterial.lightMap)
      wallFinishes.reset()
      expect(mesh.geometry).toBe(bakedGeometry)
      expect(mesh.material).toBe(bakedMaterial)
    } finally {
      wallFinishes.dispose()
      daylight?.dispose()
      home.dispose()
    }
  })
})
