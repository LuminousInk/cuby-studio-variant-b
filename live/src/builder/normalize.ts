import type { HomeSpec, LevelSpec, WallSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'

/**
 * Wall-graph clean-up before building, so joins never leave slits:
 *  - a wall that ends in the middle of another wall (a T-junction drawn without a shared corner, easy to make
 *    in the editor) splits that wall at the junction, so all three meet at one mitred corner;
 *  - collinear walls that continue each other through a corner get the same thickness, so their faces line up.
 * Specs stay as authored; only the built geometry (and the lint) see the normalized walls.
 */
export function normalizeSpec(spec: HomeSpec): HomeSpec {
  return { ...spec, levels: spec.levels.map(normalizeLevel) }
}

const thick = (w: WallSpec) => w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)

export function normalizeLevel(level: LevelSpec): LevelSpec {
  const C = level.corners
  let walls = level.walls.map((w) => ({ ...w }))
  // 1) split walls at corners that end on them
  for (let guard = 0; guard < 64; guard++) {
    let changed = false
    outer: for (const X of walls) {
      const a = C[X.a], b = C[X.b]
      if (!a || !b) continue
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.2) continue
      const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
      for (const V of walls) {
        if (V === X) continue
        for (const cid of [V.a, V.b]) {
          if (cid === X.a || cid === X.b) continue
          const c = C[cid]
          if (!c) continue
          const s = (c[0] - a[0]) * ux + (c[1] - a[1]) * uz
          const off = Math.abs((c[0] - a[0]) * -uz + (c[1] - a[1]) * ux)
          if (s <= 0.05 || s >= len - 0.05 || off > thick(X) / 2 + 0.02) continue
          const ops = X.openings ?? []
          const top = wallSplitTop(X, s / len)
          const first: WallSpec = { ...X, ...top?.first, id: `${X.id}~a`, b: cid, openings: ops.filter((o) => o.at < s).map((o) => ({ ...o })) }
          const second: WallSpec = { ...X, ...top?.second, id: `${X.id}~b`, a: cid, openings: ops.filter((o) => o.at >= s).map((o) => ({ ...o, at: o.at - s })) }
          walls = walls.flatMap((w) => (w === X ? [first, second] : [w]))
          changed = true
          break outer
        }
      }
    }
    if (!changed) break
  }
  if (level.preserveWallThickness) return { ...level, walls }
  // 2) collinear walls through a corner share the thicker thickness (repeat so chains settle)
  for (let pass = 0; pass < 4; pass++) {
    let changed = false
    for (const cid of Object.keys(C)) {
      const at = walls.filter((w) => w.a === cid || w.b === cid)
      for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
        const A = at[i], B = at[j]
        const da = dir(C, A), db = dir(C, B)
        if (!da || !db || Math.abs(da[0] * db[1] - da[1] * db[0]) > 0.02) continue
        const t = Math.max(thick(A), thick(B))
        if (Math.abs(thick(A) - t) > 1e-4) { A.thickness = t; changed = true }
        if (Math.abs(thick(B) - t) > 1e-4) { B.thickness = t; changed = true }
      }
    }
    if (!changed) break
  }
  return { ...level, walls }
}

export function wallSplitTop(wall: WallSpec, t: number) {
  if (wall.top === undefined || wall.topEnd === undefined) return
  const top = wall.top + (wall.topEnd - wall.top) * t
  return { first: { topEnd: top }, second: { top } }
}

function dir(C: LevelSpec['corners'], w: WallSpec): [number, number] | null {
  const a = C[w.a], b = C[w.b]
  if (!a || !b) return null
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  return l > 1e-6 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : null
}
