import * as THREE from 'three'
import type { LevelSpec, OpeningSpec, RoofSpec, V2, WallSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'
import { GeoBuilder, clipHalfPlane, lineIntersect, pointInPoly, v3 } from './geo'
import { EXTERIOR_FRAME_INSET } from './openings'
import { ridgeCrossings, wallTopAt } from './roofs'

export interface WallFrame {
  wall: WallSpec
  a: V2
  b: V2
  dir: V2
  len: number
  /** left normal (looking from a to b) */
  nl: V2
  t: number
  /** side points after mitering: [start, end] for left and right faces */
  left: [V2, V2]
  right: [V2, V2]
  exterior: boolean
  /** outward normal for exterior walls */
  nOut: V2 | null
  /** top height (absolute) as a function of s along the centreline */
  topAt: (s: number) => number
  /** s values where the top profile has kinks */
  kinks: number[]
  bottom: number
}

export function wallThickness(w: WallSpec): number {
  return w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)
}

/** Compute mitered side points for every wall of a level (classic corner-graph miter). */
export function wallFrames(level: LevelSpec, roofs: RoofSpec[], above?: LevelSpec): WallFrame[] {
  const C = level.corners
  const frames: WallFrame[] = []
  const byCorner = new Map<string, { w: WallSpec; out: V2; isA: boolean }[]>()
  for (const w of level.walls) {
    const a = C[w.a], b = C[w.b]
    if (!a || !b) continue
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const len = Math.hypot(dx, dz)
    if (len < 1e-4) continue
    const d: V2 = [dx / len, dz / len]
    const push = (k: string, e: { w: WallSpec; out: V2; isA: boolean }) => { const l = byCorner.get(k) ?? []; l.push(e); byCorner.set(k, l) }
    push(w.a, { w, out: d, isA: true })
    push(w.b, { w, out: [-d[0], -d[1]], isA: false })
  }
  // for each corner, sort walls by angle and compute miter points between neighbours
  // miter[wallId][isA ? 0 : 1] = { left: V2, right: V2 } in the wall's own left/right convention
  const miter = new Map<string, [{ l: V2; r: V2 } | null, { l: V2; r: V2 } | null]>()
  for (const [cid, list] of byCorner) {
    const c = C[cid]
    const ang = list.map((e) => Math.atan2(e.out[1], e.out[0]))
    const order = list.map((_, i) => i).sort((i, j) => ang[i] - ang[j])
    const n = order.length
    // side lines for each wall as seen from the corner (direction = out)
    // "ccw side" of out-direction e: normal rotated +90° (in x,z with angle measured atan2(z,x)) = (-oz, ox)
    const sideLine = (e: { w: WallSpec; out: V2 }, ccw: boolean): [V2, V2] => {
      const h = wallThickness(e.w) / 2
      const nrm: V2 = ccw ? [-e.out[1], e.out[0]] : [e.out[1], -e.out[0]]
      return [[c[0] + nrm[0] * h, c[1] + nrm[1] * h], e.out]
    }
    const ccwPt = new Map<number, V2>(), cwPt = new Map<number, V2>()
    for (let k = 0; k < n; k++) {
      const i = order[k], j = order[(k + 1) % n]
      const ei = list[i], ej = list[j]
      if (n === 1) break
      const [pi, di] = sideLine(ei, true)
      const [pj, dj] = sideLine(ej, false)
      let pt = lineIntersect(pi, di, pj, dj)
      const lim = Math.max(wallThickness(ei.w), wallThickness(ej.w)) * 3
      if (!pt || Math.hypot(pt[0] - c[0], pt[1] - c[1]) > lim) pt = null
      if (pt) { ccwPt.set(i, pt); cwPt.set(j, pt) }
    }
    for (let i = 0; i < n; i++) {
      const e = list[i]
      const h = wallThickness(e.w) / 2
      const ccw: V2 = ccwPt.get(i) ?? [c[0] - e.out[1] * h, c[1] + e.out[0] * h]
      const cw: V2 = cwPt.get(i) ?? [c[0] + e.out[1] * h, c[1] - e.out[0] * h]
      // translate ccw/cw (relative to out-direction) into the wall's left/right (relative to a->b)
      // wall left normal nl = (dz, -dx) for d = a->b. At corner a, out = d, ccw normal = (-dz, dx) = -nl -> ccw is RIGHT.
      const entry = miter.get(e.w.id) ?? [null, null]
      if (e.isA) entry[0] = { l: cw, r: ccw }
      else entry[1] = { l: ccw, r: cw }
      miter.set(e.w.id, entry)
    }
  }
  for (const w of level.walls) {
    const a = C[w.a], b = C[w.b]
    if (!a || !b) continue
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const len = Math.hypot(dx, dz)
    if (len < 1e-4) continue
    const d: V2 = [dx / len, dz / len]
    const nl: V2 = [d[1], -d[0]]
    const t = wallThickness(w)
    const m = miter.get(w.id)!
    const exterior = !!w.outside
    const nOut: V2 | null = w.outside === 'left' ? nl : w.outside === 'right' ? [-nl[0], -nl[1]] : null
    const kinks = ridgeCrossings(roofs, a, b).map((f) => f * len)
    const fallbackTop = level.elevation + level.ceiling
    const topAt = (s: number): number => {
      if (w.top !== undefined) return w.top + ((w.topEnd ?? w.top) - w.top) * (s / len)
      const x = a[0] + d[0] * s, z = a[1] + d[1] * s
      if (!exterior) {
        // interior partitions stop at the ceiling, or under a low roof
        // partitions run up to the roof underside (vaulted rooms need it; flat ceilings hide the rest)
        if (above && coveredBy(above, x, z)) return above.elevation - 0.02
        const r = wallTopAt(roofs, x, z)
        return r ?? fallbackTop
      }
      if (above && coveredBy(above, x, z)) return above.elevation - 0.14
      const r = wallTopAt(roofs, x, z)
      return r ?? fallbackTop
    }
    frames.push({
      wall: w, a, b, dir: d, len, nl, t,
      left: [m[0]!.l, m[1]!.l], right: [m[0]!.r, m[1]!.r],
      exterior, nOut, topAt, kinks: exterior ? kinks : [], bottom: level.elevation,
    })
  }
  return frames
}

/** is (x,z) under (or on the edge of) a room of the given level */
function coveredBy(level: LevelSpec, x: number, z: number): boolean {
  for (const r of level.rooms) {
    const poly = r.poly.map((id) => level.corners[id]).filter(Boolean)
    if (pointInPolyEps(x, z, poly, 0.2)) return true
  }
  return false
}

function pointInPolyEps(x: number, z: number, poly: V2[], eps: number): boolean {
  if (pointInPoly(x, z, poly)) return true
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length]
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < eps) return true
  }
  return false
}

const CLADDING_KEY: Record<string, string> = {
  siding: 'siding', metal: 'metal', stucco: 'stucco', stone: 'stone', panel: 'panel', board: 'board', batten: 'batten', concrete: 'boardConcrete',
}

export interface WallBuildOpts {
  gb: GeoBuilder
  interior?: GeoBuilder
  paintable?: (side: 'left' | 'right', needsRoom: boolean) => number
  level: LevelSpec
  /** extend exterior cladding below the floor by this much (covers the rim) */
  skirt: number
}

/** param s along the centreline for a plan point */
function sOf(f: WallFrame, p: V2): number { return (p[0] - f.a[0]) * f.dir[0] + (p[1] - f.a[1]) * f.dir[1] }

export function buildWall(f: WallFrame, o: WallBuildOpts): void {
  const gb = o.gb
  const interior = o.interior ?? gb
  const w = f.wall
  const zone = w.cladding ?? 'siding'
  const outKey = CLADDING_KEY[zone]
  const bucket = f.exterior ? gb.bucket(outKey) : undefined
  const start = bucket?.idx.length ?? 0
  const ops = (w.openings ?? []).map((op) => ({ op, s0: op.at - op.width / 2, s1: op.at + op.width / 2 }))
  const elev = o.level.elevation
  for (const side of ['left', 'right'] as const) {
    const pts = side === 'left' ? f.left : f.right
    const sS = sOf(f, pts[0]), sE = sOf(f, pts[1])
    const sgn = side === 'left' ? 1 : -1
    const off: V2 = [f.nl[0] * sgn * f.t / 2, f.nl[1] * sgn * f.t / 2]
    const isOut = (w.outside === side)
    const yb = isOut ? elev - o.skirt : elev
    // top profile samples
    const ss = [sS, ...f.kinks.filter((k) => k > sS + 1e-3 && k < sE - 1e-3), sE]
    const P = (s: number, y: number) => v3(f.a[0] + f.dir[0] * s + off[0], y, f.a[1] + f.dir[1] * s + off[1])
    // 2D polygon in (s, y)
    const poly2: V2[] = [[sS, yb], [sE, yb], ...[...ss].reverse().map((s) => [s, f.topAt(Math.min(Math.max(s, 0), f.len))] as V2)]
    const holes2: V2[][] = ops.filter((h) => h.s1 > sS + 0.01 && h.s0 < sE - 0.01).map((h) => {
      const y0 = elev + h.op.sill, y1 = elev + h.op.head
      const lo = h.op.sill <= 0.001 ? yb - 0.001 : y0
      return [[h.s0, lo], [h.s1, lo], [h.s1, y1], [h.s0, y1]] as V2[]
    })
    // door openings that touch the bottom must cut the contour instead of being holes
    const cutHoles = holes2.filter((h) => h[0][1] <= yb)
    const realHoles = holes2.filter((h) => h[0][1] > yb)
    let contour = poly2
    for (const h of cutHoles) contour = subtractNotch(contour, h[0][0], h[1][0], h[2][1], yb)
    // material split
    const pieces: { key: string; poly: V2[] }[] = []
    if (isOut) {
      if (w.claddingFrom !== undefined) {
        pieces.push({ key: outKey, poly: clipHalfPlane(contour, 0, 1, -w.claddingFrom) })
        pieces.push({ key: 'wallInt', poly: clipHalfPlane(contour, 0, -1, w.claddingFrom) })
      } else pieces.push({ key: outKey, poly: contour })
    } else pieces.push({ key: 'wallInt', poly: contour })
    // frame for this face: u along +dir for the right face, -dir for the left face so that u x up = outward normal
    const uAxis = side === 'left' ? v3(-f.dir[0], 0, -f.dir[1]) : v3(f.dir[0], 0, f.dir[1])
    const frame = { origin: P(0, 0), u: uAxis, v: v3(0, 1, 0) }
    const claddingBase = Math.max(yb, w.claddingFrom ?? yb)
    const wallEdge = (p: THREE.Vector3): V2 => {
      const s = Math.min(f.len, Math.max(0, sOf(f, [p.x, p.z])))
      return [p.y - claddingBase, f.topAt(s) - p.y]
    }
    for (const pc of pieces) {
      if (pc.poly.length < 3) continue
      const holes3 = realHoles
        .filter((h) => polyContainsRect(pc.poly, h))
        .map((h) => h.map(([s, y]) => P(s, y)))
      // Keep the panel grid and timber joints continuous through every opening.
      const cladding = pc.key !== 'wallInt'
      const uvFrame = cladding
        ? { ...frame, origin: frame.origin.clone().addScaledVector(uAxis, -frame.origin.dot(uAxis)), wallEdge }
        : { ...frame, wallFace: o.paintable?.(side, isOut) }
      const builder = isOut ? gb : interior
      builder.polygon(pc.key, pc.poly.map(([s, y]) => P(s, y)), uvFrame, holes3)
    }
    // baseboard on interior faces
    if (!isOut) {
      let segs: [number, number][] = [[sS + 0.005, sE - 0.005]]
      for (const h of ops) if (h.op.sill < 0.05) {
        segs = segs.flatMap(([a, b]) => {
          const r: [number, number][] = []
          if (h.s0 > a) r.push([a, Math.min(b, h.s0)])
          if (h.s1 < b) r.push([Math.max(a, h.s1), b])
          return r
        })
      }
      const outN = v3(f.nl[0] * sgn, 0, f.nl[1] * sgn)
      for (const [a, b] of segs) {
        if (b - a < 0.08) continue
        const c = P((a + b) / 2, elev + 0.045).addScaledVector(outN, 0.006)
        interior.box('baseboard', c, v3(b - a, 0.09, 0.012), Math.atan2(f.dir[0], f.dir[1]) + Math.PI / 2)
      }
    }
  }
  // reveals (jambs, sill, head) through the wall thickness
  const L = (s: number, y: number) => v3(f.a[0] + f.dir[0] * s + f.nl[0] * f.t / 2, y, f.a[1] + f.dir[1] * s + f.nl[1] * f.t / 2)
  const R = (s: number, y: number) => v3(f.a[0] + f.dir[0] * s - f.nl[0] * f.t / 2, y, f.a[1] + f.dir[1] * s - f.nl[1] * f.t / 2)
  for (const h of ops) {
    const y0 = h.op.sill <= 0.001 ? elev : elev + h.op.sill, y1 = elev + h.op.head
    const reveal = (key: string, left: typeof L, right: typeof R, depth: number) => {
      const builder = key === 'wallInt' ? interior : gb
      builder.quad(key, right(h.s0, y0), left(h.s0, y0), left(h.s0, y1), right(h.s0, y1), [0, y0, depth, y0, depth, y1, 0, y1])
      builder.quad(key, left(h.s1, y0), right(h.s1, y0), right(h.s1, y1), left(h.s1, y1), [0, y0, depth, y0, depth, y1, 0, y1])
      builder.quad(key, left(h.s0, y1), left(h.s1, y1), right(h.s1, y1), right(h.s0, y1))
      if (h.op.sill > 0.001) builder.quad(key, left(h.s1, y0), left(h.s0, y0), right(h.s0, y0), right(h.s1, y0))
    }
    if (f.exterior && h.op.kind !== 'opening') {
      const left = w.outside === 'left'
      const inset = Math.min(EXTERIOR_FRAME_INSET, f.t * 0.24)
      const setback = left ? inset : f.t - inset
      const F = (s: number, y: number) => L(s, y).lerp(R(s, y), setback / f.t)
      reveal(left ? 'trim' : 'wallInt', L, F, setback)
      reveal(left ? 'wallInt' : 'trim', F, R, f.t - setback)
    } else reveal('wallInt', L, R, f.t)
  }
  // top cap (visible on walls that end below a roof, e.g. interior partitions under vaults)
  if (!f.exterior) {
    const ss = [0, ...f.kinks, f.len]
    for (let i = 0; i < ss.length - 1; i++) {
      const s0 = ss[i], s1 = ss[i + 1]
      const y0 = f.topAt(s0), y1 = f.topAt(s1)
      interior.quad('wallInt', L(s1, y1), L(s0, y0), R(s0, y0), R(s1, y1))
    }
  }
  // free-end caps
  for (const end of [0, 1] as const) {
    const lp = f.left[end], rp = f.right[end]
    const dl = Math.hypot(lp[0] - rp[0], lp[1] - rp[1])
    if (Math.abs(dl - f.t) > 0.01) continue // mitered -> joined
    const s = end === 0 ? 0 : f.len
    const y1 = f.topAt(s), y0 = elev - (f.exterior ? o.skirt : 0)
    const capKey = f.exterior ? outKey : 'wallInt'
    const builder = f.exterior ? gb : interior
    if (end === 0) builder.quad(capKey, L(s, y0), R(s, y0), R(s, y1), L(s, y1)) // faces -dir
    else builder.quad(capKey, R(s, y0), L(s, y0), L(s, y1), R(s, y1)) // faces +dir
  }
  if (bucket && start < bucket.idx.length) {
    (bucket.wallRanges ??= []).push({ id: w.id, zone, start, count: bucket.idx.length - start })
  }
}

/** cut a rectangular notch [s0,s1] x [yb, top] from the bottom edge of a contour (door openings) */
function subtractNotch(contour: V2[], s0: number, s1: number, top: number, yb: number): V2[] {
  // contour starts with [sS,yb],[sE,yb] then the top profile back; insert the notch in the bottom edge
  const out: V2[] = []
  for (let i = 0; i < contour.length; i++) {
    const p = contour[i], q = contour[(i + 1) % contour.length]
    out.push(p)
    if (Math.abs(p[1] - yb) < 1e-6 && Math.abs(q[1] - yb) < 1e-6 && q[0] > p[0]) {
      const a = Math.max(s0, p[0]), b = Math.min(s1, q[0])
      if (b > a + 1e-4) {
        if (a > p[0] + 1e-4) out.push([a, yb])
        out.push([a, top], [b, top])
        if (b < q[0] - 1e-4) out.push([b, yb])
        else out.push([b, yb])
      }
    }
  }
  // remove consecutive duplicates
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5 })
}

function polyContainsRect(poly: V2[], rect: V2[]): boolean {
  // rect fully inside poly's y-range (pieces are split horizontally)
  let ymin = Infinity, ymax = -Infinity
  for (const p of poly) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]) }
  const r0 = rect[0][1], r1 = rect[2][1]
  return r0 >= ymin - 1e-4 && r1 <= ymax + 1e-4
}

export function openingWorld(f: WallFrame, op: OpeningSpec): { center: THREE.Vector3; along: THREE.Vector3; out: THREE.Vector3 } {
  const c = v3(f.a[0] + f.dir[0] * op.at, f.bottom, f.a[1] + f.dir[1] * op.at)
  const out = f.nOut ? v3(f.nOut[0], 0, f.nOut[1]) : v3(f.nl[0], 0, f.nl[1])
  return { center: c, along: v3(f.dir[0], 0, f.dir[1]), out }
}
