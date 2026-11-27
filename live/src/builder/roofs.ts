import * as THREE from 'three'
import type { RoofSpec, SolarSpec, V2 } from '../model/spec'
import { GeoBuilder, v3 } from './geo'

// A roof is one or two planes. We describe each plane in a local frame:
//   cross axis  c (unit, horizontal, along the eave)
//   down  axis  t (unit, horizontal, pointing downhill)
//   high edge at t = 0 (underside height hi), low edge at t = span (underside height lo)
// Overhangs extend t to [-ohHigh, span + ohLow] and c to [c0 - ohL, c1 + ohR].

export interface RoofPlane {
  roof: RoofSpec
  origin: V2 // plan point at (c=0, t=0)
  c: V2
  t: V2
  c0: number
  c1: number
  span: number
  hi: number
  lo: number
  ohHigh: number
  ohLow: number
  ohC0: number
  ohC1: number
  /** true for the two halves of a gable whose high edge is the ridge */
  ridgeEdge: boolean
}

export function roofPlanes(r: RoofSpec): RoofPlane[] {
  const x0 = r.x - r.w / 2, x1 = r.x + r.w / 2, z0 = r.z - r.d / 2, z1 = r.z + r.d / 2
  const o = r.overhang
  const angle = THREE.MathUtils.degToRad(r.rot ?? 0)
  const mk = (origin: V2, c: V2, t: V2, c0: number, c1: number, span: number, hi: number, lo: number, ohHigh: number, ohLow: number, ohC0: number, ohC1: number, ridgeEdge = false): RoofPlane => {
    if (angle) {
      origin = rotateAroundRoof(r, origin, angle)
      c = rotateXZ(c, angle)
      t = rotateXZ(t, angle)
    }
    return { roof: r, origin, c, t, c0, c1, span, hi, lo, ohHigh, ohLow, ohC0, ohC1, ridgeEdge }
  }
  switch (r.kind) {
    case 'flat':
      // treat as a shed falling to the south with zero slope
      return [mk([x0, z0], [1, 0], [0, 1], 0, r.w, r.d, r.eave, r.eave, o.n, o.s, o.w, o.e)]
    case 'shed': {
      if (r.dir === 's') return [mk([x0, z0], [1, 0], [0, 1], 0, r.w, r.d, r.ridge, r.eave, o.n, o.s, o.w, o.e)]
      if (r.dir === 'n') return [mk([x1, z1], [-1, 0], [0, -1], 0, r.w, r.d, r.ridge, r.eave, o.s, o.n, o.e, o.w)]
      if (r.dir === 'e') return [mk([x0, z1], [0, -1], [1, 0], 0, r.d, r.w, r.ridge, r.eave, o.w, o.e, o.s, o.n)]
      return [mk([x1, z0], [0, 1], [-1, 0], 0, r.d, r.w, r.ridge, r.eave, o.e, o.w, o.n, o.s)] // 'w'
    }
    case 'gable': {
      const f = r.ridgeAt ?? 0.5
      if (r.dir === 'ew') {
        // ridge along x at z = zr; south half slopes to +z, north half to -z
        const zr = z0 + r.d * f
        return [
          mk([x0, zr], [1, 0], [0, 1], 0, r.w, z1 - zr, r.ridge, r.eave, 0, o.s, o.w, o.e, true),
          mk([x1, zr], [-1, 0], [0, -1], 0, r.w, zr - z0, r.ridge, r.eave, 0, o.n, o.e, o.w, true),
        ]
      }
      const xr = x0 + r.w * f
      return [
        mk([xr, z1], [0, -1], [1, 0], 0, r.d, x1 - xr, r.ridge, r.eave, 0, o.e, o.s, o.n, true),
        mk([xr, z0], [0, 1], [-1, 0], 0, r.d, xr - x0, r.ridge, r.eave, 0, o.w, o.n, o.s, true),
      ]
    }
  }
}

function rotateXZ([x, z]: V2, angle: number): V2 {
  const c = Math.cos(angle), s = Math.sin(angle)
  return [x * c + z * s, z * c - x * s]
}

function rotateAroundRoof(r: RoofSpec, [x, z]: V2, angle: number): V2 {
  const [dx, dz] = rotateXZ([x - r.x, z - r.z], angle)
  return [r.x + dx, r.z + dz]
}

/** local (c, t) of a plan point for a plane */
function localCT(p: RoofPlane, x: number, z: number): [number, number] {
  const dx = x - p.origin[0], dz = z - p.origin[1]
  return [dx * p.c[0] + dz * p.c[1], dx * p.t[0] + dz * p.t[1]]
}
function planeY(p: RoofPlane, t: number): number { return p.hi + (p.lo - p.hi) * (t / p.span) }
function planToWorld(p: RoofPlane, c: number, t: number, y: number): THREE.Vector3 {
  return v3(p.origin[0] + p.c[0] * c + p.t[0] * t, y, p.origin[1] + p.c[1] * c + p.t[1] * t)
}

/** underside height of a roof at plan point (x,z) if the point lies within the building rectangle */
export function undersideAt(r: RoofSpec, x: number, z: number, eps = 0.02): number | null {
  if (!r.rot && (x < r.x - r.w / 2 - eps || x > r.x + r.w / 2 + eps || z < r.z - r.d / 2 - eps || z > r.z + r.d / 2 + eps)) return null
  let best: number | null = null
  for (const p of roofPlanes(r)) {
    const [c, t] = localCT(p, x, z)
    if (c < p.c0 - eps || c > p.c1 + eps || t < -eps || t > p.span + eps) continue
    const y = planeY(p, Math.min(Math.max(t, 0), p.span))
    best = best === null ? y : Math.min(best, y)
  }
  return best
}

/** highest roof underside covering (x,z) among the given roofs (porch roofs with posts excluded when others exist) */
export function wallTopAt(roofs: RoofSpec[], x: number, z: number): number | null {
  let best: number | null = null
  for (const r of roofs) {
    const y = undersideAt(r, x, z)
    if (y !== null && (best === null || y > best)) best = y
  }
  return best
}

/** plan x/z points along a segment where the roof height function has kinks (gable ridges) */
export function ridgeCrossings(roofs: RoofSpec[], a: V2, b: V2): number[] {
  const out: number[] = []
  for (const r of roofs) {
    if (r.kind !== 'gable') continue
    const angle = -THREE.MathUtils.degToRad(r.rot ?? 0)
    const p = angle ? rotateAroundRoof(r, a, angle) : a
    const q = angle ? rotateAroundRoof(r, b, angle) : b
    const dx = q[0] - p[0], dz = q[1] - p[1]
    const f = r.ridgeAt ?? 0.5
    if (r.dir === 'ew') {
      const zr = r.z - r.d / 2 + r.d * f
      if (Math.abs(dz) > 1e-6) { const s = (zr - p[1]) / dz; if (s > 0.001 && s < 0.999) out.push(s) }
    } else {
      const xr = r.x - r.w / 2 + r.w * f
      if (Math.abs(dx) > 1e-6) { const s = (xr - p[0]) / dx; if (s > 0.001 && s < 0.999) out.push(s) }
    }
    // rectangle boundaries of roofs also create kinks when walls run across two roofs
    const xs = [r.x - r.w / 2, r.x + r.w / 2], zs = [r.z - r.d / 2, r.z + r.d / 2]
    for (const xb of xs) if (Math.abs(dx) > 1e-6) { const s = (xb - p[0]) / dx; if (s > 0.001 && s < 0.999) out.push(s) }
    for (const zb of zs) if (Math.abs(dz) > 1e-6) { const s = (zb - p[1]) / dz; if (s > 0.001 && s < 0.999) out.push(s) }
  }
  return out.sort((p, q) => p - q)
}

// ---------------------------------------------------------------------------------------------
// geometry
// ---------------------------------------------------------------------------------------------

export interface RoofBuildCtx {
  gb: GeoBuilder
  /** ground / platform height under a plan point, for posts and downspouts */
  groundAt: (x: number, z: number) => number
}

export function buildRoof(r: RoofSpec, ctx: RoofBuildCtx): void {
  const gb = ctx.gb
  const th = r.thickness ?? 0.28
  const fascia = r.fascia ?? 0.16
  const soffitKey = r.soffit === 'wood' ? 'soffit' : r.soffit === 'white' ? 'ceiling' : 'fascia'
  for (const p of roofPlanes(r)) {
    const slope = (p.hi - p.lo) / p.span
    const cosA = 1 / Math.sqrt(1 + slope * slope)
    const dTop = th / cosA // vertical offset to the top surface
    const tA = -p.ohHigh, tB = p.span + p.ohLow
    const cA = p.c0 - p.ohC0, cB = p.c1 + p.ohC1
    const yU = (t: number) => planeY(p, t)
    // underside (soffit), facing down
    const u00 = planToWorld(p, cA, tA, yU(tA)), u10 = planToWorld(p, cB, tA, yU(tA))
    const u11 = planToWorld(p, cB, tB, yU(tB)), u01 = planToWorld(p, cA, tB, yU(tB))
    const slopeLen = (tB - tA) / cosA
    gb.quad(soffitKey, u00, u10, u11, u01, [cA, 0, cB, 0, cB, slopeLen, cA, slopeLen])
    // top surface
    const top = (c: number, t: number, lift = 0) => planToWorld(p, c, t, yU(t) + dTop + lift)
    const t00 = top(cA, tA), t10 = top(cB, tA), t11 = top(cB, tB), t01 = top(cA, tB)
    gb.quad('roof', t00, t01, t11, t10, [cA, 0, cA, slopeLen, cB, slopeLen, cB, 0])
    // edges: fascia band (dark) on the outer part, roof body above it
    const edge = (c0: number, t0: number, c1: number, t1: number) => {
      const a0 = planToWorld(p, c0, t0, yU(t0)), a1 = planToWorld(p, c1, t1, yU(t1))
      const b0 = top(c0, t0), b1 = top(c1, t1)
      gb.quad('fascia', a0, a1, b1, b0)
    }
    // winding: (a1 - a0) x up must point outward; c x up = t in every plane frame
    edge(cA, tB, cB, tB) // low edge (eave), faces +t
    if (!p.ridgeEdge) edge(cB, tA, cA, tA) // high edge, faces -t (a gable ridge is closed by the other half)
    edge(cA, tA, cA, tB) // side at cA, faces -c
    edge(cB, tB, cB, tA) // side at cB, faces +c
    void fascia
    // standing seams down the slope
    const seamSpacing = 0.46
    const nSeams = Math.floor((cB - cA - 0.1) / seamSpacing)
    const startC = cA + ((cB - cA) - nSeams * seamSpacing) / 2
    const dirDown = new THREE.Vector3(p.t[0], (p.lo - p.hi) / p.span, p.t[1]).normalize()
    const up = new THREE.Vector3(0, 1, 0)
    const nrm = new THREE.Vector3().crossVectors(new THREE.Vector3(p.c[0], 0, p.c[1]), dirDown).normalize()
    if (nrm.dot(up) < 0) nrm.negate()
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(p.c[0], 0, p.c[1]), nrm, dirDown)
    for (let i = 0; i <= nSeams; i++) {
      const c = startC + i * seamSpacing
      const tm = (tA + tB) / 2
      const center = top(c, tm, 0.022)
      gb.box('roofSeam', center, v3(0.022, 0.04, slopeLen - 0.02), 0, basis)
    }
    // ridge cap for gables
    if (p.ridgeEdge) {
      const center = top((cA + cB) / 2, 0, 0.03)
      const along = new THREE.Vector3(p.c[0], 0, p.c[1])
      const b = new THREE.Matrix4().makeBasis(along, up, new THREE.Vector3().crossVectors(along, up))
      gb.box('fascia', center, v3(cB - cA, 0.06, 0.3), 0, b)
    }
    // gutter + downspouts along the low edge (not for flat roofs)
    if (r.gutters !== false && r.kind !== 'flat' && slope > 0.02) {
      const yG = yU(tB) + dTop * 0.35
      const g0 = planToWorld(p, cA + 0.02, tB + 0.08, yG), g1 = planToWorld(p, cB - 0.02, tB + 0.08, yG)
      const along = new THREE.Vector3().subVectors(g1, g0)
      const len = along.length()
      along.normalize()
      const gBasis = new THREE.Matrix4().makeBasis(along, up, new THREE.Vector3().crossVectors(along, up))
      gb.box('gutter', g0.clone().add(g1).multiplyScalar(0.5), v3(len, 0.12, 0.13), 0, gBasis)
      // downspouts at both ends, just inside the building corners
      for (const cEnd of [p.c0 + 0.25, p.c1 - 0.25]) {
        if (r.posts && r.posts.length) continue
        const top0 = planToWorld(p, cEnd, tB + 0.08, yG - 0.05)
        const wallP = planToWorld(p, cEnd, p.span + 0.06, 0)
        const gy = ctx.groundAt(wallP.x, wallP.z)
        // elbow back to the wall then straight down
        gb.box('gutter', top0.clone().lerp(wallP.clone().setY(top0.y), 0.5).setY(top0.y - 0.12), v3(0.075, 0.075, Math.max(0.05, p.ohLow + 0.02)), Math.atan2(p.t[0], p.t[1]))
        const h = top0.y - 0.15 - (gy + 0.18)
        if (h > 0.2) gb.box('gutter', v3(wallP.x, gy + 0.18 + h / 2, wallP.z), v3(0.075, h, 0.075), Math.atan2(p.t[0], p.t[1]))
        // kick-out at the bottom
        const kick = planToWorld(p, cEnd, p.span + 0.2, gy + 0.12)
        gb.box('gutter', kick, v3(0.075, 0.075, 0.3), Math.atan2(p.t[0], p.t[1]))
      }
    }
    if (r.solar) buildSolar(gb, p, r.solar, top, cA, cB, tA, tB, basis)
  }
  // posts for open covers
  if (r.posts) {
    const ps = r.postSize ?? 0.12
    for (const [x, z] of r.posts) {
      const yTop = undersideAt(r, x, z, 0.5) ?? r.eave
      const y0 = ctx.groundAt(x, z)
      gb.box('post', v3(x, (y0 + yTop) / 2, z), v3(ps, yTop - y0, ps))
    }
  }
}

function buildSolar(gb: GeoBuilder, p: RoofPlane, s: SolarSpec, top: (c: number, t: number, lift?: number) => THREE.Vector3,
  cA: number, cB: number, tA: number, tB: number, basis: THREE.Matrix4): void {
  const pw = 1.05, pl = 1.75, gap = 0.025
  const slope = (p.hi - p.lo) / p.span
  const cosA = 1 / Math.sqrt(1 + slope * slope)
  const arrW = s.cols * pw + (s.cols - 1) * gap
  const cMid = (cA + cB) / 2 + (s.shift ?? 0)
  const tStart = tA + (s.fromTop ?? 0.6) * cosA
  for (let i = 0; i < s.cols; i++) for (let j = 0; j < s.rows; j++) {
    const c = cMid - arrW / 2 + pw / 2 + i * (pw + gap)
    const tl = tStart + (pl / 2 + j * (pl + gap)) * cosA
    if (tl + (pl / 2) * cosA > tB - 0.15) continue
    const center = top(c, tl, 0.09)
    gb.box('solarFrame', center, v3(pw, 0.04, pl), 0, basis)
    // cell surface just above the frame top: explicit quad with 0..1 UVs (one texture = one panel)
    const cx = new THREE.Vector3().setFromMatrixColumn(basis, 0), ny = new THREE.Vector3().setFromMatrixColumn(basis, 1), tz = new THREE.Vector3().setFromMatrixColumn(basis, 2)
    const hw = (pw - 0.05) / 2, hl = (pl - 0.05) / 2
    const ctr = center.clone().addScaledVector(ny, 0.0215)
    const q = (a: number, b: number) => ctr.clone().addScaledVector(cx, a).addScaledVector(tz, b)
    gb.quad('solar', q(-hw, -hl), q(-hw, hl), q(hw, hl), q(hw, -hl), [0, 1, 0, 0, 1, 0, 1, 1])
  }
}
