import * as THREE from 'three'
import type { PlatformSpec, V2 } from '../model/spec'
import { GeoBuilder, signedArea, v3 } from './geo'

const MAT: Record<PlatformSpec['material'], string> = { deck: 'deck', concrete: 'concrete', stone: 'pavers', pavers: 'pavers' }

export function buildPlatform(gb: GeoBuilder, p: PlatformSpec, groundAt: (x: number, z: number) => number): void {
  const deck = p.deckFinish === 'ipe' ? 'deckIpe' : 'deck'
  const key = p.material === 'deck' ? deck : MAT[p.material]
  const poly = signedArea(p.poly) > 0 ? p.poly : [...p.poly].reverse()
  // body: from below grade to the top, skirt material on the sides
  const skirtKey = p.skirt === 'deck' ? deck : p.skirt === 'stone' ? 'pavers' : p.material === 'deck' ? 'fascia' : 'concrete'
  const bottom = p.thickness === undefined ? -0.4 : p.top - p.thickness
  const surfaceBottom = p.top - 0.04
  const bodyTop = p.material === 'deck' || p.thickness !== undefined ? surfaceBottom : p.top
  gb.prism(skirtKey, poly, bottom, bodyTop, { top: false, bottom: p.thickness !== undefined })
  // top surface
  gb.prism(key, poly, surfaceBottom, p.top, { sides: true, top: true }, key)
  if (p.material === 'deck') {
    // board seams: thin dark gaps every 14 cm across the deck (parallel to x)
    let zmin = Infinity, zmax = -Infinity, xmin = Infinity, xmax = -Infinity
    for (const [x, z] of poly) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); xmin = Math.min(xmin, x); xmax = Math.max(xmax, x) }
    void xmin; void xmax
  }
  for (const s of p.stairs ?? []) buildStair(gb, s.from, s.to, s.width, p.top, groundAt(s.to[0], s.to[1]), key === 'pavers' ? 'pavers' : key, s.railing ?? false)
  for (const ei of p.railings ?? []) {
    const a = poly[ei % poly.length], b = poly[(ei + 1) % poly.length]
    buildRailing(gb, a, b, p.top, p.railingStyle ?? 'horizontal', p.stairs ?? [])
  }
}

/** straight stair from `from` (top, at platform edge) to `to` (bottom) */
function stairRun(from: V2, to: V2, yTop: number, yBot: number) {
  const dx = to[0] - from[0], dz = to[1] - from[1]
  const run = Math.hypot(dx, dz)
  const rise = yTop - yBot
  if (rise < 0.05 || run < 1e-6) return
  const n = Math.max(1, Math.round(rise / 0.175))
  return { d: [dx / run, dz / run] as V2, n, rh: rise / n, tread: run / n }
}

/** The horizontal receiver of each tread, including the small nosing. */
export function stairTreads(from: V2, to: V2, width: number, yTop: number, yBot: number, interior: boolean, deck = false) {
  const run = stairRun(from, to, yTop, yBot)
  if (!run) return []
  const { d, n, rh, tread } = run
  const side: V2 = [d[1] * width / 2, -d[0] * width / 2]
  const nose = deck ? 0.015 : 0.01
  const point = (along: number, across: number): V2 =>
    [from[0] + along * d[0] + across * side[0], from[1] + along * d[1] + across * side[1]]
  return Array.from({ length: n }, (_, i) => {
    const a = i * tread - nose, b = (i + 1) * tread + nose
    return { outline: [point(a, -1), point(a, 1), point(b, 1), point(b, -1)],
      y: interior ? yBot + rh * (i + 1) : yTop - rh * i }
  })
}

export function buildStair(gb: GeoBuilder, from: V2, to: V2, width: number, yTop: number, yBot: number, key: string, railing: boolean | 'both', interior = false): void {
  const run = stairRun(from, to, yTop, yBot)
  if (!run) return
  const { d, n, rh, tread } = run
  const rotY = Math.atan2(d[0], d[1])
  const deck = key === 'deck' || key === 'deckIpe'
  for (let i = 0; i < n; i++) {
    const yT = yTop - rh * (i + 1)
    const s0 = tread * i, s1 = tread * (i + 1)
    const cx = from[0] + d[0] * (s0 + s1) / 2, cz = from[1] + d[1] * (s0 + s1) / 2
    // solid block steps (concrete/stone) vs open treads (deck)
    if (interior) {
      // interior stair climbing from `from` (bottom) to `to` (top): treads + risers + a solid stringer block
      const yS = yBot + rh * (i + 1)
      gb.box(key, v3(cx, yS - 0.02, cz), v3(width, 0.04, tread + 0.02), rotY)
      gb.box('wallInt', v3(cx, yS - rh / 2 - 0.02, cz), v3(width - 0.02, rh - 0.04, tread), rotY)
    } else if (deck) {
      gb.box(key, v3(cx, yT + rh - 0.02, cz), v3(width, 0.04, tread + 0.03), rotY)
    } else {
      const h = yT + rh - (yBot - 0.2)
      gb.box(key, v3(cx, (yBot - 0.2) + h / 2, cz), v3(width, h, tread + 0.02), rotY)
    }
  }
  if (deck) {
    // stringers
    const nl: V2 = [d[1], -d[0]]
    for (const sgn of [-1, 1]) {
      const ox = nl[0] * sgn * (width / 2 - 0.03), oz = nl[1] * sgn * (width / 2 - 0.03)
      const a = v3(from[0] + ox, yTop - 0.12, from[1] + oz), b = v3(to[0] + ox, yBot, to[1] + oz)
      const len = a.distanceTo(b)
      const mid = a.clone().add(b).multiplyScalar(0.5)
      const dir = b.clone().sub(a).normalize()
      const up = v3(0, 1, 0)
      const side = new THREE.Vector3().crossVectors(dir, up).normalize()
      const nUp = new THREE.Vector3().crossVectors(side, dir).normalize()
      const basis = new THREE.Matrix4().makeBasis(side, nUp, dir)
      gb.box('post', mid, v3(0.05, 0.28, len), 0, basis)
    }
  }
  if (railing) {
    const nl: V2 = [d[1], -d[0]]
    for (const sgn of railing === 'both' ? [1, -1] : [1]) {
      const ox = nl[0] * sgn * (width / 2 + 0.03), oz = nl[1] * sgn * (width / 2 + 0.03)
      const a: V2 = [from[0] + ox, from[1] + oz], b: V2 = [to[0] + ox, to[1] + oz]
      buildSlopedRailing(gb, a, b, yTop, yBot)
    }
  }
}

function buildSlopedRailing(gb: GeoBuilder, a: V2, b: V2, yTop: number, yBot: number): void {
  const h = 0.92
  const pa = v3(a[0], yTop, a[1]), pb = v3(b[0], yBot, b[1])
  for (const [p, y] of [[pa, yTop], [pb, yBot]] as const) gb.box('railing', v3(p.x, y + h / 2, p.z), v3(0.06, h, 0.06))
  // horizontal slats following the slope (6 bars)
  const dir = pb.clone().sub(pa)
  const len = dir.length()
  dir.normalize()
  const up = v3(0, 1, 0)
  const side = new THREE.Vector3().crossVectors(dir, up).normalize()
  const nUp = new THREE.Vector3().crossVectors(side, dir).normalize()
  const basis = new THREE.Matrix4().makeBasis(side, nUp, dir)
  for (let i = 0; i < 6; i++) {
    const y = 0.16 + i * 0.145
    const mid = pa.clone().add(pb).multiplyScalar(0.5).add(v3(0, y, 0))
    gb.box('railing', mid, v3(0.025, 0.05, len), 0, basis)
  }
}

export function buildRailing(gb: GeoBuilder, a: V2, b: V2, y: number, style: NonNullable<PlatformSpec['railingStyle']>, stairs: PlatformSpec['stairs'] & object): void {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const len = Math.hypot(dx, dz)
  const d: V2 = [dx / len, dz / len]
  const rotY = Math.atan2(d[0], d[1])
  const h = 0.95
  // gaps where stairs leave the edge
  let segs: [number, number][] = [[0.02, len - 0.02]]
  for (const s of stairs) {
    const sp = (s.from[0] - a[0]) * d[0] + (s.from[1] - a[1]) * d[1]
    const off = Math.abs((s.from[0] - a[0]) * d[1] - (s.from[1] - a[1]) * d[0])
    if (off > 0.3 || sp < -0.2 || sp > len + 0.2) continue
    const g0 = sp - s.width / 2 - 0.02, g1 = sp + s.width / 2 + 0.02
    segs = segs.flatMap(([p, q]) => {
      const r: [number, number][] = []
      if (g0 > p) r.push([p, Math.min(q, g0)])
      if (g1 < q) r.push([Math.max(p, g1), q])
      return r
    })
  }
  for (const [s0, s1] of segs) {
    if (s1 - s0 < 0.1) continue
    const P = (s: number, yy: number) => v3(a[0] + d[0] * s, yy, a[1] + d[1] * s)
    const nPosts = Math.max(1, Math.ceil((s1 - s0) / 1.6))
    for (let i = 0; i <= nPosts; i++) gb.box('railing', P(s0 + (s1 - s0) * i / nPosts, y + h / 2), v3(0.06, h, 0.06), rotY)
    const mid = (s0 + s1) / 2
    if (style === 'glass') {
      const p0 = P(s0, y + 0.08), p1 = P(s1, y + 0.08), p2 = P(s1, y + h - 0.05), p3 = P(s0, y + h - 0.05)
      gb.quad('glass', p0, p1, p2, p3)
      gb.box('railing', P(mid, y + h), v3(0.05, 0.04, s1 - s0), rotY)
    } else if (style === 'vertical') {
      gb.box('railing', P(mid, y + h - 0.02), v3(0.06, 0.04, s1 - s0), rotY)
      gb.box('railing', P(mid, y + 0.1), v3(0.04, 0.04, s1 - s0), rotY)
      const nb = Math.floor((s1 - s0) / 0.11)
      for (let i = 1; i < nb; i++) gb.box('railing', P(s0 + i * (s1 - s0) / nb, y + h / 2 + 0.02), v3(0.02, h - 0.16, 0.02), rotY)
    } else {
      // horizontal slats (cable look when thin)
      const thin = style === 'cable'
      const n = thin ? 9 : 6
      for (let i = 0; i < n; i++) {
        const yy = y + 0.14 + i * ((h - 0.2) / (n - 1))
        gb.box('railing', P(mid, yy), thin ? v3(0.008, 0.008, s1 - s0) : v3(0.025, 0.05, s1 - s0), rotY)
      }
      gb.box('railing', P(mid, y + h), v3(0.06, 0.035, s1 - s0), rotY)
    }
  }
}

/** handrail with balusters along an interior stair edge */
export function buildStairRail(gb: GeoBuilder, a: V2, b: V2, yBot: number, yTop: number): void {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t
    const y = yBot + (yTop - yBot) * t
    gb.box('stair', v3(x, y + 0.45, z), v3(0.03, 0.9, 0.03))
  }
  const pa = v3(a[0], yBot + 0.92, a[1]), pb = v3(b[0], yTop + 0.92, b[1])
  const dir = pb.clone().sub(pa)
  const len = dir.length()
  dir.normalize()
  const up = v3(0, 1, 0)
  const side = new THREE.Vector3().crossVectors(dir, up).normalize()
  const nUp = new THREE.Vector3().crossVectors(side, dir).normalize()
  gb.box('stair', pa.clone().add(pb).multiplyScalar(0.5), v3(0.06, 0.04, len), 0, new THREE.Matrix4().makeBasis(side, nUp, dir))
}
