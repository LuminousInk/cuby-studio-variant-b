import * as THREE from 'three'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Golden geometry stats: triangles / vertices / bounds / a position checksum per material, so refactors can be
// proven to leave every generated mesh unchanged. The first run writes src/test/golden/<name>.json; later runs
// must match it exactly (bounds and checksums are rounded to absorb float-ordering noise).

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'golden')
const r = (v: number, q = 1e-4): number => Math.round(v / q) * q

export interface MatStats { meshes: number; tris: number; verts: number; checksum: number }
export interface Stats { meshes: number; instances: number; byMat: Record<string, MatStats>; bounds: number[] }

export function stats(root: THREE.Object3D): Stats {
  root.updateMatrixWorld(true)
  const byMat: Record<string, MatStats> = {}
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  let meshes = 0, instances = 0
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    meshes++
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1
    instances += inst
    const geo = m.geometry, pos = geo.getAttribute('position')
    const tris = ((geo.index ? geo.index.count : pos.count) / 3) * inst
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    const name = mats.map((x) => x.name || x.type).join('+')
    let sum = 0
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      sum += v.x + v.y * 1.31 + v.z * 1.73
      box.expandByPoint(v)
    }
    const s = (byMat[name] ??= { meshes: 0, tris: 0, verts: 0, checksum: 0 })
    s.meshes++; s.tris += tris; s.verts += pos.count; s.checksum = r(s.checksum + sum, 1e-3)
  })
  const sorted: Record<string, MatStats> = {}
  for (const k of Object.keys(byMat).sort()) sorted[k] = byMat[k]
  return { meshes, instances, byMat: sorted, bounds: box.isEmpty() ? [] : [...box.min.toArray(), ...box.max.toArray()].map((x) => r(x)) }
}

/** compare against (or create) the stored baseline; returns a readable diff list, empty when equal */
export function golden(name: string, value: unknown): string[] {
  if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true })
  const file = join(DIR, `${name}.json`)
  const json = JSON.parse(JSON.stringify(value))
  if (!existsSync(file)) { writeFileSync(file, JSON.stringify(json, null, 1)); return [] }
  const base = JSON.parse(readFileSync(file, 'utf8'))
  const diffs: string[] = []
  const walk = (a: unknown, b: unknown, path: string) => {
    if (diffs.length > 40) return
    if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > 2e-3 * Math.max(1, Math.abs(a))) diffs.push(`${path}: expected ${a}, got ${b}`); return }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      for (const k of new Set([...Object.keys(a as object), ...Object.keys(b as object)])) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`)
      return
    }
    if (a !== b) diffs.push(`${path}: expected ${JSON.stringify(a)}, got ${JSON.stringify(b)}`)
  }
  walk(base, json, name)
  return diffs
}

/** plain named materials standing in for the furniture palette */
export function mockMats<T extends string>(keys: readonly T[]): Record<T, THREE.Material> {
  const out = {} as Record<T, THREE.Material>
  for (const k of keys) { const m = new THREE.MeshStandardMaterial(); m.name = k; out[k] = m }
  return out
}
