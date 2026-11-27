import * as THREE from 'three'
import type { HomeSpec, RoofSpec, SolarSpec, V2 } from '../model/spec'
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
  roofs?: RoofSpec[]
  detail?: NonNullable<HomeSpec['roofDetails']>[string]
}

export function buildRoof(r: RoofSpec, ctx: RoofBuildCtx): void {
  const gb = ctx.gb
  const th = r.thickness ?? 0.28
  const fascia = r.fascia ?? 0.16
  const flat = r.kind === 'flat'
  const soffitKey = r.soffit === 'wood' ? 'soffit' : r.soffit === 'white' ? 'soffitWhite' : 'fascia'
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
    const seamSpacing = 0.46
    const nSeams = Math.max(0, Math.floor((cB - cA - 0.15) / seamSpacing))
    const startC = cA + ((cB - cA) - nSeams * seamSpacing) / 2
    const uA = cA - startC, uB = cB - startC
    const roofKey = flat ? (r.flatSurface === 'gravel' ? 'roofGravel' : 'roofMembrane')
      : ctx.detail?.metalProfile === 'corrugated' ? 'roofCorrugated' : 'roof'
    const roofUv = flat
      ? [t00.x, t00.z, t01.x, t01.z, t11.x, t11.z, t10.x, t10.z]
      : [uA, 0, uA, slopeLen, uB, slopeLen, uB, 0]
    gb.quad(roofKey, t00, t01, t11, t10, roofUv)
    // Folded metal over the edge, with a lower return hiding the roof build-up.
    const edge = (c0: number, t0: number, c1: number, t1: number) => {
      const a0 = planToWorld(p, c0, t0, yU(t0)), a1 = planToWorld(p, c1, t1, yU(t1))
      const b0 = top(c0, t0), b1 = top(c1, t1)
      gb.quad('fascia', a0, a1, b1, b0)
      const along = b1.clone().sub(b0)
      const out = new THREE.Vector3().crossVectors(along, v3(0, 1, 0)).normalize()
      if (flat && ctx.roofs?.some((neighbor) => neighbor !== r && [0.08, 0.5, 0.92].every((t) => {
        const point = b0.clone().lerp(b1, t).addScaledVector(out, 0.085)
        const height = undersideAt(neighbor, point.x, point.z, 0.06)
        return height !== null && height + (neighbor.thickness ?? 0.28) >= point.y - 0.035
      }))) return
      const hem = Math.min(flat ? 0.065 : 0.038, fascia * (flat ? 0.42 : 0.3), dTop / 3)
      const gauge = flat ? 0.014 : 0.012
      const a = b0.clone().addScaledVector(out, gauge), b = b1.clone().addScaledVector(out, gauge)
      if (flat) { a.y += 0.018; b.y += 0.018 }
      gb.quad('fascia', a.clone().add(v3(0, -hem, 0)), b.clone().add(v3(0, -hem, 0)), b, a)
      const lip = flat ? 0.09 : 0
      const endB = b1.clone().addScaledVector(out, -lip), endA = b0.clone().addScaledVector(out, -lip)
      if (flat) { endB.y += 0.014; endA.y += 0.014 }
      gb.quad('fascia', a, b, endB, endA)
    }
    // winding: (a1 - a0) x up must point outward; c x up = t in every plane frame
    edge(cA, tB, cB, tB) // low edge (eave), faces +t
    if (!p.ridgeEdge) edge(cB, tA, cA, tA) // high edge, faces -t (a gable ridge is closed by the other half)
    edge(cA, tA, cA, tB) // side at cA, faces -c
    edge(cB, tB, cB, tA) // side at cB, faces +c
    const up = new THREE.Vector3(0, 1, 0)
    const cross = v3(p.c[0], 0, p.c[1])
    // The standing ribs are in the filtered normal/AO maps. Ridge caps retain their raised profile.
    if (p.ridgeEdge) {
      const center = top((cA + cB) / 2, 0, 0.03)
      const along = new THREE.Vector3(p.c[0], 0, p.c[1])
      const b = new THREE.Matrix4().makeBasis(along, up, new THREE.Vector3().crossVectors(along, up))
      gb.box('fascia', center, v3(cB - cA, 0.06, 0.3), 0, b)
    }
    // gutter + downspouts along the low edge (not for flat roofs)
    if (r.gutters !== false && !flat && slope > 0 && cB - cA > 0.12) {
      const yG = yU(tB) + dTop - Math.min(0.06, dTop * 0.25)
      const g0 = planToWorld(p, cA + 0.02, tB + 0.006, yG), g1 = planToWorld(p, cB - 0.02, tB + 0.006, yG)
      const down = v3(p.t[0], 0, p.t[1])
      gb.profile('gutter', g0, g1, up, down, [
        [0, 0], [0, 0.008], [-0.086, 0.016], [-0.086, 0.110], [-0.012, 0.125],
        [-0.012, 0.134], [-0.098, 0.118], [-0.098, 0.009],
      ])
      // downspouts at both ends, just inside the building corners
      for (const cEnd of [p.c0 + 0.25, p.c1 - 0.25]) {
        if (r.posts && r.posts.length) continue
        if (cEnd < p.c0 || cEnd > p.c1) continue
        const top0 = planToWorld(p, cEnd, tB + 0.06, yG - 0.092)
        const wallP = planToWorld(p, cEnd, p.span + 0.17, 0)
        const gy = ctx.groundAt(wallP.x, wallP.z)
        const elbow = wallP.clone().setY(top0.y - 0.27)
        if (elbow.y < gy + 0.35) continue
        const foot = wallP.clone().setY(gy + 0.15)
        const outlet = foot.clone().addScaledVector(down, 0.19).setY(gy + 0.09)
        const spout = (a: THREE.Vector3, b: THREE.Vector3) => {
          const axis = b.clone().sub(a).normalize()
          const side = new THREE.Vector3().crossVectors(cross, axis)
          const tilt = new THREE.Matrix4().makeBasis(cross, axis, side)
          gb.box('gutter', a.clone().lerp(b, 0.5), v3(0.068, a.distanceTo(b) + 0.022, 0.062), 0, tilt)
        }
        spout(top0, elbow)
        spout(elbow, foot)
        spout(foot, outlet)
      }
    }
  }
  if (r.solar) buildRoofSolar(gb, r, r.solar)
  for (const { kind, at } of ctx.detail?.services ?? []) {
    const [x, z] = rotateAroundRoof(r, [r.x + at[0], r.z + at[1]], THREE.MathUtils.degToRad(r.rot ?? 0))
    const roof = roofPlanes(r).find((p) => {
      const [c, t] = localCT(p, x, z)
      return c > p.c0 + 0.35 && c < p.c1 - 0.35 && t > 0.35 && t < p.span - 0.35
    })
    if (!roof) continue
    const [, t] = localCT(roof, x, z)
    const slope = (roof.hi - roof.lo) / roof.span
    const top = planeY(roof, t) + th * Math.hypot(1, slope)
    if (kind === 'vent' || kind === 'drain') {
      gb.cylinder('gutter', v3(x, top - 0.045, z), v3(x, top + 0.024, z), 0.17, 10)
      if (kind === 'vent') {
        gb.cylinder('gutter', v3(x, top, z), v3(x, top + 0.3, z), 0.071, 10)
        gb.cylinder('fascia', v3(x, top + 0.29, z), v3(x, top + 0.34, z), 0.108, 10)
      }
    } else {
      gb.box('fascia', v3(x, top + 0.07, z), v3(0.84, 0.26, 0.79))
      gb.box('gutter', v3(x, top + 0.31, z), v3(0.72, 0.38, 0.67))
      for (const y of [0.23, 0.31, 0.39]) gb.box('fascia', v3(x, top + y, z + 0.338), v3(0.59, 0.025, 0.029))
      gb.cylinder('fascia', v3(x, top + 0.501, z), v3(x, top + 0.521, z), 0.26, 12)
    }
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

export function buildRoofSolar(gb: GeoBuilder, roof: RoofSpec, solar: SolarSpec): void {
  for (const p of roofPlanes(roof)) buildSolar(gb, p, solar)
}

function buildSolar(gb: GeoBuilder, p: RoofPlane, s: SolarSpec): void {
  const pw = 1.05, pl = 1.75, gap = 0.025
  const slope = (p.hi - p.lo) / p.span
  const cosA = 1 / Math.sqrt(1 + slope * slope)
  const dTop = (p.roof.thickness ?? 0.28) / cosA
  const top = (c: number, t: number, lift: number) => planToWorld(p, c, t, planeY(p, t) + dTop + lift)
  const cA = p.c0 - p.ohC0, cB = p.c1 + p.ohC1
  const tA = -p.ohHigh, tB = p.span + p.ohLow
  const dirDown = v3(p.t[0], (p.lo - p.hi) / p.span, p.t[1]).normalize()
  const cross = v3(p.c[0], 0, p.c[1])
  const normal = new THREE.Vector3().crossVectors(cross, dirDown).normalize()
  if (normal.y < 0) normal.negate()
  const basis = new THREE.Matrix4().makeBasis(cross, normal, dirDown)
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
