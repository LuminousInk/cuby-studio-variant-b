# kitchen iter 4 (opencode-go/glm-5.3)

usage: {"input_tokens":3661,"output_tokens":48000,"cache_read_input_tokens":4160,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.217407,"allowance":0.0652221,"tokens":{"input":3661,"output":48000,"reasoning":44049,"cache_read":4160,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/kitchen.ts ===
import * as THREE from 'three'
import {
  bool, box, cushion, cyl, lathe, mergeByMaterial, metreUV, num, rbox, str, tube,
  type FurnMats, type Params, type Part,
} from '../kit'

type Interval = [number, number]

const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b)
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)

/** free x-intervals inside [lo,hi] after removing blocked intervals */
function freeBands(lo: number, hi: number, blocked: Interval[]): Interval[] {
  const out: Interval[] = []
  let cur = lo
  for (const [s, e] of blocked) {
    if (s > cur) out.push([cur, Math.min(s, hi)])
    cur = Math.max(cur, e)
    if (cur >= hi) break
  }
  if (cur < hi) out.push([cur, hi])
  return out.filter(([a, b]) => b - a > 0.05)
}

/** slab door fronts along [x0,x1] with 3 mm shadow gaps; dir +1 faces +Z, -1 faces -Z */
function doors(parts: Part[], x0: number, x1: number, y0: number, y1: number, zFace: number, dir: number, mat: THREE.Material): void {
  const w = x1 - x0
  if (w < 0.09) return
  const n = Math.max(1, Math.round(w / 0.55))
  const dw = (w - (n + 1) * 0.003) / n
  const cy = (y0 + y1) / 2
  for (let i = 0; i < n; i++) {
    const cx = x0 + 0.003 + dw / 2 + i * (dw + 0.003)
    parts.push(rbox(dw, y1 - y0, 0.02, 0.002, cx, cy, zFace + dir * 0.011, mat))
  }
}

/** three-drawer stack with long slim brass bar pulls on feet */
function drawerStack(parts: Part[], x0: number, x1: number, zFace: number, dir: number, m: FurnMats): void {
  const w = x1 - x0 - 0.006
  if (w < 0.15) return
  const cx = (x0 + x1) / 2
  const fr = [0.22, 0.33, 0.45]
  const avail = 0.744 - (fr.length - 1) * 0.003
  let y = 0.118
  for (const f of fr) {
    const dh = avail * f
    parts.push(rbox(w, dh, 0.02, 0.002, cx, y + dh / 2, zFace + dir * 0.011, m.cabinet))
    const pw = w * 0.6
    const py = y + dh - 0.03
    parts.push(rbox(pw, 0.014, 0.014, 0.003, cx, py, zFace + dir * 0.033, m.brass))
    for (const s of [-1, 1]) {
      const px = cx + s * (pw / 2 - 0.02)
      parts.push(cyl(V(px, py, zFace + dir * 0.021), V(px, py, zFace + dir * 0.028), 0.004, 0.004, m.brass, 8))
    }
    y += dh + 0.003
  }
}

/** countertop slab built from bevelled pieces around an optional rectangular cut-out */
function counterSlab(
  parts: Part[], mat: THREE.Material,
  x0: number, x1: number, z0: number, z1: number, yb: number, yt: number,
  cut: boolean, cx: number, cz: number, hw: number, hd: number,
): void {
  const cy = (yb + yt) / 2
  const th = yt - yb
  const piece = (a: number, b: number, c: number, d: number): void => {
    if (b - a < 0.015 || d - c < 0.015) return
    parts.push(rbox(b - a, th, d - c, 0.003, (a + b) / 2, cy, (c + d) / 2, mat))
  }
  if (!cut) { piece(x0, x1, z0, z1); return }
  piece(x0, cx - hw, z0, z1)
  piece(cx + hw, x1, z0, z1)
  piece(cx - hw, cx + hw, z0, cz - hd)
  piece(cx - hw, cx + hw, cz + hd, z1)
}

/** undermount basin: steel rim overlapping the cut edges, open box + drain below */
function sinkWell(parts: Part[], m: FurnMats, cx: number, cz: number, hw: number, hd: number, rimY: number): void {
  const steel = m.chrome
  const ox = hw - 0.006, oz = hd - 0.006
  const bTop = rimY - 0.004
  const bBot = bTop - 0.074
  const bh = bTop - bBot
  const bcy = (bTop + bBot) / 2
  parts.push(rbox(2 * hw + 0.024, 0.01, 0.024, 0.002, cx, rimY, cz - hd, steel))
  parts.push(rbox(2 * hw + 0.024, 0.01, 0.024, 0.002, cx, rimY, cz + hd, steel))
  parts.push(rbox(0.024, 0.01, 2 * hd - 0.03, 0.002, cx - hw, rimY, cz, steel))
  parts.push(rbox(0.024, 0.01, 2 * hd - 0.03, 0.002, cx + hw, rimY, cz, steel))
  parts.push(box(0.012, bh, 2 * oz, cx - ox + 0.006, bcy, cz, steel))
  parts.push(box(0.012, bh, 2 * oz, cx + ox - 0.006, bcy, cz, steel))
  parts.push(box(2 * ox - 0.024, bh, 0.012, cx, bcy, cz - oz + 0.006, steel))
  parts.push(box(2 * ox - 0.024, bh, 0.012, cx, bcy, cz + oz - 0.006, steel))
  parts.push(box(2 * ox - 0.024, 0.012, 2 * oz - 0.024, cx, bBot + 0.006, cz, steel))
  parts.push(cyl(V(cx, bBot + 0.012, cz), V(cx, bBot + 0.016, cz), 0.037, 0.035, steel, 24))
}

/** gooseneck faucet with lever handle; base sits on the countertop at yTop */
function faucet(parts: Part[], m: FurnMats, x: number, z: number, yTop: number): void {
  const b = m.brass
  parts.push(cyl(V(x, yTop, z), V(x, yTop + 0.022, z), 0.027, 0.022, b, 20))
  parts.push(tube([
    V(x, yTop + 0.014, z), V(x, yTop + 0.165, z), V(x, yTop + 0.235, z + 0.02),
    V(x, yTop + 0.225, z + 0.12), V(x, yTop + 0.185, z + 0.175),
  ], 0.0135, b, 24))
  parts.push(tube([V(x, yTop + 0.062, z + 0.011), V(x, yTop + 0.085, z + 0.03), V(x, yTop + 0.155, z + 0.055)], 0.008, b, 10))
}

/** black glass cooktop, flush-inset with four low burner rings */
function cooktop(parts: Part[], m: FurnMats, x: number, z: number, yTop: number): void {
  parts.push(box(0.60, 0.014, 0.52, x, yTop - 0.0065, z, m.blackMetal))
  for (const dx of [-0.16, 0.16]) for (const dz of [-0.135, 0.135]) {
    const ring = new THREE.TorusGeometry(0.075, 0.004, 8, 36)
    ring.rotateX(Math.PI / 2)
    ring.translate(x + dx, yTop + 0.0015, z + dz)
    parts.push({ geo: metreUV(ring), mat: m.chrome })
    parts.push(cyl(V(x + dx, yTop + 0.0005, z + dz), V(x + dx, yTop + 0.004, z + dz), 0.02, 0.018, m.chrome, 14))
  }
}

/** plaster-style box hood, 0.9 wide, tapering throat + flue, bottom at 1.55 */
function hood(parts: Part[], m: FurnMats, x: number, zW: number): void {
  const bY = 1.55
  parts.push(rbox(0.9, 0.17, 0.44, 0.008, x, bY + 0.085, zW + 0.24, m.cabinet))
  const cos = Math.cos(Math.PI / 4)
  const throat = new THREE.CylinderGeometry(0.16 / cos, 0.34 / cos, 0.26, 4, 1)
  throat.rotateY(Math.PI / 4)
  throat.scale(1, 1, 0.4)
  throat.translate(x, bY + 0.30, zW + 0.17)
  parts.push({ geo: metreUV(throat), mat: m.cabinet })
  parts.push(box(0.30, 0.42, 0.14, x, bY + 0.64, zW + 0.13, m.cabinet))
}

/** bowls and jars (lathe, ceramic) sitting on a shelf top at height y */
function shelfObjects(parts: Part[], m: FurnMats, xs: number[], y: number, z: number): void {
  const bowl: [number, number][] = [[0.004, 0], [0.055, 0.008], [0.09, 0.042], [0.097, 0.06]]
  const jar: [number, number][] = [[0.004, 0], [0.046, 0.006], [0.046, 0.15], [0.038, 0.166], [0.045, 0.173]]
  xs.forEach((x, i) => parts.push(lathe(i % 2 === 0 ? bowl : jar, x, y, z, m.ceramic, 28)))
}

// ---------------------------------------------------------------------------------------------

export function makeKitchenRun(p: Params, m: FurnMats): THREE.Group {
  const len = Math.max(2.0, num(p, 'len', 3.6))
  const depth = num(p, 'depth', 0.64)
  const fridge = bool(p, 'fridge', true)
  const uppers = str(p, 'uppers', 'shelves')
  const backsplashH = num(p, 'backsplashH', 0.55)

  const fridgeW = fridge ? 0.92 : 0
  const bx0 = -len / 2
  const bx1 = len / 2 - fridgeW - 0.004
  const bw = bx1 - bx0
  const zW = -depth / 2
  const zF = depth / 2
  const parts: Part[] = []

  if (bw > 0.6) {
    const rangeOn = p.range !== false
    const rAt = rangeOn ? clamp(num(p, 'rangeAt', len / 2 - 0.6), bx0 + 0.32, bx1 - 0.32) : bx1 - 0.32

    // 3-drawer stack beside the range
    let d0 = rAt - 0.903
    if (d0 < bx0 + 0.02) d0 = rAt + 0.303
    if (d0 + 0.6 > bx1 - 0.02) d0 = bx1 - 0.62
    if (d0 < bx0 + 0.02) d0 = bx0 + 0.02
    const d1 = Math.min(d0 + 0.6, bx1 - 0.003)
    const hasStack = d1 - d0 > 0.2

    // sink centre, nudged clear of the cooktop column
    const hw = 0.35, hd = 0.21
    let scx = clamp(num(p, 'sinkAt', 0), bx0 + 0.37, bx1 - 0.37)
    if (rangeOn && scx > rAt - 0.68 && scx < rAt + 0.68) {
      scx = scx <= rAt
        ? clamp(rAt - 0.68, bx0 + 0.37, bx1 - 0.37)
        : clamp(rAt + 0.68, bx0 + 0.37, bx1 - 0.37)
    }
    const scz = zW + 0.30

    // carcass: back, floor, sides, top strips around the sink
    parts.push(box(bw, 0.778, 0.014, 0, 0.489, zW + 0.007, m.cabinet))
    parts.push(box(bw - 0.03, 0.012, depth - 0.03, 0, 0.106, 0, m.cabinet))
    parts.push(box(0.014, 0.778, depth, bx0 + 0.007, 0.489, 0, m.cabinet))
    parts.push(box(0.014, 0.778, depth, bx1 - 0.007, 0.489, 0, m.cabinet))
    const strip = (a: number, b: number): void => {
      if (b - a > 0.02) parts.push(box(b - a, 0.012, depth - 0.02, (a + b) / 2, 0.872, 0, m.cabinet))
    }
    strip(bx0, scx - hw)
    strip(scx + hw, bx1)

    // toe kick, recessed 60 mm
    parts.push(box(bw, 0.104, depth - 0.06, 0, 0.052, zW + (depth - 0.06) / 2, m.blackMetal))

    // fronts: drawer stack, doors with 3 mm shadow gaps, false-drawer strip over the sink
    if (hasStack) drawerStack(parts, d0, d1, zF, 1, m)
    const blocked: Interval[] = []
    if (hasStack) blocked.push([d0, d1])
    if (rangeOn) blocked.push([rAt - 0.3, rAt + 0.3])
    for (const [a, b] of freeBands(bx0, bx1, blocked)) {
      if (a < scx - hw - 0.02 && b > scx + hw + 0.02) {
        const fa = scx - hw - 0.02, fb = scx + hw + 0.02
        doors(parts, a, fa - 0.003, 0.118, 0.79, zF, 1, m.cabinet)
        doors(parts, fb + 0.003, b, 0.118, 0.79, zF, 1, m.cabinet)
        parts.push(rbox(fb - fa - 0.006, 0.071, 0.02, 0.002, (fa + fb) / 2, 0.8295, zF + 0.011, m.cabinet))
      } else {
        doors(parts, a, b, 0.118, 0.858, zF, 1, m.cabinet)
      }
