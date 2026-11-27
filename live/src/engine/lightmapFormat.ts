import type { BufferGeometry, Mesh, MeshStandardMaterial } from 'three'
import type { HomeSpec } from '../model/spec'

export const LIGHTMAP_VERSION = 1
// WebP stores sRGB-encoded linear irradiance divided by this range.
export const IRRADIANCE_RANGE = 4

export type LightmapMesh = Mesh<BufferGeometry, MeshStandardMaterial>

export interface LightmapEntry {
  id: string
  fingerprint: string
  vertices: number
  indices: number
}

export interface LightmapManifest {
  version: number
  shell: string
  geometryBytes: number
  levels: { id: string; meshes: LightmapEntry[] }[]
}

export function lightmapShellKey(spec: HomeSpec, fixtures: ReadonlySet<string>): string {
  const { levels, roofs, platforms, site, furniture } = spec
  const json = JSON.stringify([levels, roofs, platforms, site, furniture?.filter((item) => fixtures.has(item.type))],
    (_key, value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value
      const object = value as Record<string, unknown>
      return Object.fromEntries(Object.keys(object).sort().map((key) => [key, object[key]]))
    })
  let hash = 2166136261
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(16)
}

export function lightmapFingerprint(geometry: BufferGeometry): string {
  let hash = 2166136261
  for (const name of ['position', 'normal', 'uv']) {
    const a = geometry.getAttribute(name)
    for (let i = 0; i < a.count; i++) {
      for (let c = 0; c < a.itemSize; c++) {
        hash = Math.imul(hash ^ Math.round(a.getComponent(i, c) * 100000), 16777619)
      }
    }
  }
  const index = geometry.index!
  for (let i = 0; i < index.count; i++) hash = Math.imul(hash ^ index.getX(i), 16777619)
  return (hash >>> 0).toString(16)
}
