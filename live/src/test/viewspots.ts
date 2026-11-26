import * as THREE from 'three'
import type { HomeSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'
import { normalizeSpec } from '../builder/normalize'
import { box } from './brief'

/**
 * Walk viewpoints must open on clear floor: for every walk view whose spot is inside / too close to furniture or a
 * wall, find the nearest spot (rings outward) that is inside a room of its level and ≥ 0.45 m from every floor item
 * and wall face. Returns the moves (x, z only; eye height and target stay as authored).
 */
export function viewMoves(authored: HomeSpec): { id: string; from: [number, number]; to: [number, number] }[] {
  const spec = normalizeSpec(authored)
  const moves: { id: string; from: [number, number]; to: [number, number] }[] = []
  const inPoly = (x: number, z: number, q: number[][]) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, zi] = q[i], [xj, zj] = q[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
  for (const v of spec.views) {
    if (v.mode !== 'walk') continue
    const level = spec.levels.reduce((b, l) => (Math.abs(v.pos[1] - 1.62 - l.elevation) < Math.abs(v.pos[1] - 1.62 - b.elevation) ? l : b), spec.levels[0])
    const rooms = level.rooms.map((r) => r.poly.map((id) => level.corners[id]))
    const items = (spec.furniture ?? []).filter((it) => (it.level ?? spec.levels[0].id) === level.id && it.y !== 'ceiling' && it.type !== 'rug' && it.type !== 'art' && it.type !== 'curtain')
      .map((it) => ({ it, b: box(it.type, (it.p ?? {}) as Record<string, unknown>) })).filter((q): q is { it: typeof q.it; b: THREE.Box3 } => !!q.b)
    const clearance = (x: number, z: number): number => {
      let d = Infinity
      for (const { it, b } of items) {
        const t = ((it.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), dx = x - it.x, dz = z - it.z
        const lx = dx * c - dz * s, lz = dx * s + dz * c
        d = Math.min(d, Math.hypot(Math.max(b.min.x - lx, 0, lx - b.max.x), Math.max(b.min.z - lz, 0, lz - b.max.z)))
      }
      for (const w of level.walls) {
        const a = level.corners[w.a], e = level.corners[w.b]
        const len = Math.hypot(e[0] - a[0], e[1] - a[1]); if (len < 1e-6) continue
        const ux = (e[0] - a[0]) / len, uz = (e[1] - a[1]) / len
        const sA = Math.max(0, Math.min(len, (x - a[0]) * ux + (z - a[1]) * uz))
        const t = (w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)) / 2
        d = Math.min(d, Math.hypot(x - (a[0] + ux * sA), z - (a[1] + uz * sA)) - t)
      }
      return d
    }
    const ok = (x: number, z: number) => rooms.some((q) => inPoly(x, z, q)) && clearance(x, z) >= 0.45
    const [x0, , z0] = v.pos
    if (ok(x0, z0)) continue
    let found: [number, number] | null = null
    for (let r = 0.15; r <= 3 && !found; r += 0.15) for (let k = 0; k < 24 && !found; k++) {
      const a = (k / 24) * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r
      if (ok(x, z)) found = [Math.round(x * 100) / 100, Math.round(z * 100) / 100]
    }
    if (found) moves.push({ id: v.id, from: [x0, z0], to: found })
  }
  return moves
}
