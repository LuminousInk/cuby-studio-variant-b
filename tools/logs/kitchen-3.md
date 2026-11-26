# kitchen iter 3 (opencode-go/glm-5.3)

usage: {"input_tokens":1122,"output_tokens":48000,"cache_read_input_tokens":3136,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.21358616,"allowance":0.06407585,"tokens":{"input":1122,"output":48000,"reasoning":44471,"cache_read":3136,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/kitchen.ts ===
import * as THREE from 'three'
import {
  bool, box, cyl, lathe, mergeByMaterial, metreUV, num, rbox, str, tube,
  type FurnMats, type Params, type Part,
} from '../kit'

type Interval = [number, number]

const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b)
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)

/** slab door fronts along [x0,x1] with 3 mm shadow gaps, facing +Z off zFace */
function doors(parts: Part[], x0: number, x1: number, y0: number, y1: number, zFace: number, mat: THREE.Material): void {
  const w = x1 - x0
  if (w < 0.09) return
  const n = Math.max(1, Math.round(w / 0.55))
  const dw = (w - (n + 1) * 0.003) / n
  for (let i = 0; i < n; i++) {
    const cx = x0 + 0.003 + dw / 2 + i * (dw + 0.003)
    parts.push(rbox(dw, y1 - y0, 0.02, 0.002, cx, (y0 + y1) / 2, zFace + 0.011, mat))
  }
}

/** three-drawer stack (long slim brass bar pulls), dir +1 faces +Z, -1 faces -Z */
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
    parts.push(rbox(pw, 0.016, 0.016, 0.004, cx, py, zFace + dir * 0.034, m.brass))
    for (const s of [-1, 1]) {
      const px = cx + s * (pw / 2 - 0.04)
      parts.push(cyl(V(px, py, zFace + dir * 0.021), V(px, py, zFace + dir * 0.026), 0.005, 0.005, m.brass, 8))
    }
    y += dh + 0.003
  }
}

/** countertop slab built from pieces around a rectangular cut-out */
function counterSlab(
  parts: Part[], mat: THREE.Material,
  x0: number, x1: number, z0: number, z1: number, yb: number, yt: number,
  cut: boolean, cx: number, cz: number, hw: number, hd: number,
): void {
  const cy = (yb + yt) / 2
  const th = yt - yb
  const piece = (a: number, b: number, c: number, d: number): void => {
    if (b - a < 0.012 || d - c < 0.012) return
    parts.push(rbox(b - a, th, d - c, 0.003, (a + b) / 2, cy, (c + d) / 2, mat))
  }
  if (!cut) { piece(x0, x1, z0, z1); return }
  piece(x0, cx - hw, z0, z1)
  piece(cx + hw, x1, z0, z1)
  piece(cx - hw, cx + hw, z0, cz - hd)
  piece(cx - hw, cx + hw, cz + hd, z1)
}

/** undermount steel basin hanging below the counter cut-out, plus drain */
function sinkWell(parts: Part[], m: FurnMats, cx: number, cz: number, hw: number, hd: number, yBot: number): void {
  const steel = m.chrome
  const t = 0.012
  const ox0 = cx - hw + 0.004, ox1 = cx + hw - 0.004
  const oz0 = cz - hd + 0.004, oz1 = cz + hd - 0.004
  const topY = yBot - 0.002
  const botY = topY - 0.075
  const cy = (topY + botY) / 2
  const wh = topY - botY
  parts.push(box(t, wh, oz1 - oz0, ox0 + t / 2, cy, cz, steel))
  parts.push(box(t, wh, oz1 - oz0, ox1 - t / 2, cy, cz, steel))
  parts.push(box(ox1 - ox0 - 2 * t, wh, t, cx, cy, oz0 + t / 2, steel))
  parts.push(box(ox1 - ox0 - 2 * t, wh, t, cx, cy, oz1 - t / 2, steel))
  parts.push(box(ox1 - ox0 - 2 * t, 0.012, oz1 - oz0 - 2 * t, cx, botY + 0.006, cz, steel))
  parts.push(cyl(V(cx, botY + 0.012, cz), V(cx, botY + 0.0155, cz), 0.036, 0.034, steel, 24))
}

/** gooseneck faucet with lever handle, base sitting on the counter top */
function faucet(parts: Part[], m: FurnMats, x: number, z: number, yTop: number): void {
  const b = m.brass
  parts.push(cyl(V(x, yTop, z), V(x, yTop + 0.02, z), 0.026, 0.021, b, 20))
  parts.push(tube([
    V(x, yTop + 0.015, z), V(x, yTop + 0.17, z), V(x, yTop + 0.24, z + 0.02),
    V(x, yTop + 0.23, z + 0.12), V(x, yTop + 0.19, z + 0.17),
  ], 0.014, b, 24))
  parts.push(tube([V(x, yTop + 0.05, z + 0.011), V(x, yTop + 0.12, z + 0.07)], 0.008, b, 8))
}

/** black glass cooktop inset flush in the counter, four low burner rings */
function cooktop(parts: Part[], m: FurnMats, x: number, z: number, yTop: number): void {
  parts.push(box(0.60, 0.005, 0.52, x, yTop + 0.0035, z, m.blackMetal))
  for (const dx of [-0.16, 0.16]) for (const dz of [-0.135, 0.135]) {
    const ring = new THREE.TorusGeometry(0.075, 0.0045, 8, 40)
    ring.rotateX(Math.PI / 2)
    ring.translate(x + dx, yTop + 0.008, z + dz)
    parts.push({ geo: metreUV(ring), mat: m.chrome })
    parts.push(cyl(V(x + dx, yTop + 0.0065, z + dz), V(x + dx, yTop + 0.01, z + dz), 0.02, 0.018, m.chrome, 12))
  }
}

/** plaster-style box hood, 0.9 wide tapering, bottom at 1.55, mounted on the wall */
function hood(parts: Part[], m: FurnMats, x: number, zW: number): void {
  const yb = 1.55
  parts.push(rbox(0.9, 0.18, 0.46, 0.008, x, yb + 0.09, zW + 0.23, m.cabinet))
  parts.push(box(0.72, 0.003, 0.34, x, yb - 0.0015, zW + 0.22, m.blackMetal))
  const taper = new THREE.CylinderGeometry(0.26 / Math.SQRT2, 0.9 / Math.SQRT2, 0.32, 4, 1)
  taper.rotateY(Math.PI / 4)
  taper.scale(1, 1, 0.46 / 0.9)
  taper.translate(x, yb + 0.18 + 0.16, zW + 0.23)
  parts.push({ geo: metreUV(taper), mat: m.cabinet })
  parts.push(box(0.26, 0.30, 0.14, x, yb + 0.18 + 0.32 + 0.15, zW + 0.07, m.cabinet))
}

/** simple bowls / jars (lathe, ceramic) sitting on a shelf top at height y */
function shelfObjects(parts: Part[], m: FurnMats, xs: number[], y: number, z: number): void {
  const bowl: [number, number][] = [[0.001, 0], [0.05, 0.006], [0.088, 0.034], [0.096, 0.056]]
  const jar: [number, number][] = [[0.001, 0], [0.048, 0.005], [0.048, 0.126], [0.04, 0.15], [0.047, 0.157]]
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

  const rangeWanted = p.range !== false && bw > 0.7
  const rAt = rangeWanted ? clamp(num(p, 'rangeAt', len / 2 - 0.6), bx0 + 0.32, bx1 - 0.32) : 0

  // --- drawer stack (next to the range)
  let d0: number
  if (rangeWanted) d0 = rAt - 0.303 - 0.6
  else d0 = bx1 - 0.62
  if (d0 < bx0 + 0.02) d0 = rangeWanted ? rAt + 0.303 : bx0 + 0.02
  if (d0 + 0.6 > bx1 - 0.02) d0 = bx1 - 0.62
  if (d0 < bx0 + 0.02) d0 = bx0 + 0.02
  const d1 = Math.min(d0 + 0.6, bx1 - 0.003)

  // --- sink position (kept clear of the cooktop)
  const hw = 0.35, hd = 0.21
  let scx = clamp(num(p, 'sinkAt', 0), bx0 + 0.37, bx1 - 0.37)
  if (rangeWanted && scx > rAt - 0.68 && scx < rAt + 0.68) {
    scx = clamp(scx <= rAt ? rAt - 0.68 : rAt + 0.68, bx0 + 0.37, bx1 - 0.37)
  }
  const scz = zW + (depth + 0.02) / 2 - 0.05

  // --- base carcass: open-front panel construction
  const carcY0 = 0.10, carcY1 = 0.88
  const ch = carcY1 - carcY0
  const midY = (carcY0 + carcY1) / 2
  parts.push(box(bw, ch, 0.014, 0, midY, zW + 0.007, m.cabinet)) // back
  parts.push(box(bw - 0.03, 0.012, depth - 0.03, 0, carcY0 + 0.006, 0, m.cabinet)) // floor
  parts.push(box(0.014, ch, depth - 0.02, bx0 + 0.007, midY, 0, m.cabinet))
  parts.push(box(0.014, ch, depth - 0.02, bx1 - 0.007, midY, 0, m.cabinet))
  const topPiece = (a: number, b: number): void => {
    if (b - a > 0.02) parts.push(box(b - a, 0.012, depth - 0.02, (a + b) / 2, 0.874, 0, m.cabinet))
  }
  topPiece(bx0, scx - hw)
  topPiece(scx + hw, bx1)

  // --- toe kick, recessed 60 mm
  parts.push(box(bw, 0.098, depth - 0.06, 0, 0.049, zW + (depth - 0.06) / 2, m.blackMetal))

  // --- drawer stack + slab doors with 3 mm shadow gaps
  drawerStack(parts, d0, d1, zF, 1, m)
  const blockers: Interval[] = [[d0, d1]]
  if (rangeWanted) blockers.push([rAt - 0.3, rAt + 0.3])
  blockers.sort((a, b) => a[0] - b[0])
  let cur = bx0
  const bands: Interval[] = []
  for (const [s, e] of blockers) {
