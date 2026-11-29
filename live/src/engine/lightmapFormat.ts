import type { BufferGeometry, Mesh, MeshStandardMaterial } from 'three'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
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
  /** Fraction of live diffuse lighting replaced by a shell-only bake. */
  environmentBlend?: number
  levels: { id: string; width: number; height: number; meshes: LightmapEntry[] }[]
}

/** LA Rebuild floors follow the active timber finish and live room reflection. */
export function lightmapReceivers(spec: HomeSpec, meshes: LightmapMesh[]): LightmapMesh[] {
  return hasLaInteriors(spec) ? meshes.filter((mesh) => mesh.material.name !== 'floorWood') : meshes
}

export function lightmapShellKey(spec: HomeSpec): string {
  const { levels, roofs, roofDetails, platforms, plinth, site, furniture, openingLight } = spec
  // Interior styles replace fitted furniture. One atlas can serve them all when it only receives and bounces from the shell.
  const bakedFurniture = hasLaInteriors(spec) ? ['shell-with-live-wood'] : furniture
  const json = JSON.stringify([levels, roofs, roofDetails, platforms, plinth, site, bakedFurniture, openingLight],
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
