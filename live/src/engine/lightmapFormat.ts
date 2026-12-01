import type { BufferGeometry, Mesh, MeshStandardMaterial } from 'three'
import { hasLaInteriors, laInteriorStyle } from '../model/homes/laRebuildStyles'
import type { HomeSpec } from '../model/spec'

export const LIGHTMAP_VERSION = 3
export const LIGHTMAP_PRESETS = ['day', 'golden'] as const
export type LightmapPreset = typeof LIGHTMAP_PRESETS[number]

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
  /** Fraction of live diffuse lighting replaced by the bake. */
  environmentBlend?: number
  irradianceScale?: number
  /** For packed style sets sharing one UV file. Each slice is independently deflated. */
  uv?: { offset: number; length: number }
  style?: string
  /** A newly staged package can reuse the verified architectural receivers. */
  shellOnly?: boolean
  levels: { id: string; width: number; height: number; meshes: LightmapEntry[] }[]
}

export function lightmapShellKey(spec: HomeSpec): string {
  const { levels, roofs, roofDetails, platforms, plinth, site, furniture, openingLight } = spec
  const data: unknown[] = [levels, roofs, roofDetails, platforms, plinth, site, furniture, openingLight]
  if (hasLaInteriors(spec)) data.push(laInteriorStyle(spec.finishes.interior).id, spec.lights)
  const json = JSON.stringify(data, (_key, value: unknown) => {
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
