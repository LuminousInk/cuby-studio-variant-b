# kitchen iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":4370,"output_tokens":56672,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0346587,"allowance":0.02079522,"tokens":{"input":4370,"output":56672,"reasoning":48647,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/kitchen.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  box,
  cyl,
  lathe,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  str,
  tube,
} from '../kit'

// ---------------------------------------------------------------------------------------------
// Kitchen: a straight base/upper run with sink, cooktop + hood, fridge column, and an island.
// All units metres, origin = footprint centre on the floor, item faces +Z.
// ---------------------------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi)

interface Rect { x0: number; x1: number; z0: number; z1: number }
interface Seg { x0: number; x1: number }

function pairs<T>(arr: T[]): Array<[T, T]> {
  const out: Array<[T, T]> = []
  for (let i = 0; i < arr.length - 1; i++) {
    const a = arr[i]
    const b = arr[i + 1]
    if (a !== undefined && b !== undefined) out.push([a, b])
  }
  return out
}

function uniqueSorted(vals: number[]): number[] {
  const s = vals.slice().sort((a, b) => a - b)
  const out: number[] = []
  for (const v of s) {
    const last = out.length > 0 ? out[out.length - 1] : undefined
    if (last === undefined || v - last > 1e-6) out.push(v)
  }
  return out
}

/** a flat slab split into boxes around rectangular holes (countertops with cut-outs) */
function slabWithHoles(
  x0: number, x1: number, z0: number, z1: number,
  y0: number, y1: number, holes: Rect[], mat: THREE.Material,
): Part[] {
  const xs = uniqueSorted([x0, x1, ...holes.flatMap(h => [h.x0, h.x1])]).filter(v => v >= x0 - 1e-6 && v <= x1 + 1e-6)
  const zs = uniqueSorted([z0, z1, ...holes.flatMap(h => [h.z0, h.z1])]).filter(v => v >= z0 - 1e-6 && v <= z1 + 1e-6)
  const out: Part[] = []
  const cy = (y0 + y1) / 2
  const hh = y1 - y0
  for (const [ax, bx] of pairs(xs)) {
    for (const [az, bz] of pairs(zs)) {
      if (bx - ax < 1e-5 || bz - az < 1e-5) continue
      const cx = (ax + bx) / 2
      const cz = (az + bz) / 2
      let cut = false
      for (const h of holes) {
        if (cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1) { cut = true; break }
      }
      if (!cut) out.push(box(bx - ax, hh, bz - az, cx, cy, cz, mat))
    }
  }
  return out
}

/** slim bar pull standing off a door face; dir = which way the face points (+1 / -1 on Z) */
function barPull(
  x: number, y: number, z: number, len: number, mat: THREE.Material,
  vertical = false, dir = 1,
): Part[] {
  const h = Math.max(0.03, len) / 2
  const off = z + 0.026 * dir
  const inner = z - 0.002 * dir
  if (!vertical) {
    return [
      cyl(new THREE.Vector3(x - h, y, off), new THREE.Vector3(x + h, y, off), 0.006, 0.006, mat, 8),
      cyl(new THREE.Vector3(x - h, y, inner), new THREE.Vector3(x - h, y, off), 0.005, 0.005, mat, 6),
      cyl(new THREE.Vector3(x + h, y, inner), new THREE.Vector3(x + h, y, off), 0.005, 0.005, mat, 6),
    ]
  }
  return [
    cyl(new THREE.Vector3(x, y - h, off), new THREE.Vector3(x, y + h, off), 0.006, 0.006, mat, 8),
    cyl(new THREE.Vector3(x, y - h, inner), new THREE.Vector3(x, y - h, off), 0.005, 0.005, mat, 6),
    cyl(new THREE.Vector3(x, y + h, inner), new THREE.Vector3(x, y + h, off), 0.005, 0.005, mat, 6),
  ]
}

/** rectangular frustum (tapered box) — used for the plaster hood */
function frustum(
  bw: number, bd: number, tw: number, td: number,
  y0: number, y1: number, cx: number, cz: number, mat: THREE.Material,
): Part {
  const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, false)
  g.rotateY(Math.PI / 4)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
    const t = clamp(py + 0.5, 0, 1)
    pos.setX(i, px * (bw + (tw - bw) * t))
    pos.setZ(i, pz * (bd + (td - bd) * t))
    pos.setY(i, y0 + (y1 - y0) * t)
  }
  pos.needsUpdate = true
  g.translate(cx, 0, cz)
  return { geo: metreUV(g), mat }
}

/** low-profile gas burner ring on a cooktop */
function burnerRing(x: number, y: number, z: number, r: number, mat: THREE.Material): Part {
  const g = new THREE.TorusGeometry(r, 0.0035, 6, 24)
  g.rotateX(Math.PI / 2)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** open undermount basin sitting under a counter cut-out (inner faces = hole) */
function basin(
  cx: number, cz: number, w: number, d: number,
  topY: number, depth: number, mat: THREE.Material, drainMat: THREE.Material,
): Part[] {
  const t = 0.01
  const bot = topY - depth
  const top = topY + 0.006
  const h = top - bot
  const cy = (top + bot) / 2
  const dr = Math.min(0.045, w * 0.18)
  return [
    box(w + 2 * t, 0.012, d + 2 * t, cx, bot + 0.006, cz, mat),
    box(t, h, d + 2 * t, cx - w / 2 - t / 2, cy, cz, mat),
    box(t, h, d + 2 * t, cx + w / 2 + t / 2, cy, cz, mat),
    box(w, h, t, cx, cy, cz - d / 2 - t / 2, mat),
    box(w, h, t, cx, cy, cz + d / 2 + t / 2, mat),
    cyl(new THREE.Vector3(cx, bot + 0.01, cz), new THREE.Vector3(cx, bot + 0.019, cz), dr, dr, drainMat, 16),
  ]
}

/** gooseneck mixer tap; reach extends toward dir on Z */
function faucet(cx: number, cz: number, topY: number, m: FurnMats, reach: number, dir: number): Part[] {
  const z = (o: number): number => cz + o * dir
  return [
    // body — base sunk into the counter so it always touches
    cyl(new THREE.Vector3(cx, topY - 0.012, cz), new THREE.Vector3(cx, topY + 0.06, cz), 0.034, 0.024, m.brass, 20),
    tube([
      new THREE.Vector3(cx, topY + 0.04, cz),
      new THREE.Vector3(cx, topY + 0.18, cz),
      new THREE.Vector3(cx, topY + 0.325, z(reach * 0.22)),
      new THREE.Vector3(cx, topY + 0.345, z(reach * 0.62)),
      new THREE.Vector3(cx, topY + 0.28, z(reach * 0.94)),
      new THREE.Vector3(cx, topY + 0.205, z(reach)),
    ], 0.013, m.brass, 28),
    // aerator covering the tube end
    cyl(new THREE.Vector3(cx, topY + 0.168, z(reach)), new THREE.Vector3(cx, topY + 0.228, z(reach)), 0.017, 0.017, m.brass, 14),
    // lever
    cyl(new THREE.Vector3(cx + 0.02, topY + 0.095, cz), new THREE.Vector3(cx + 0.02, topY + 0.13, cz), 0.013, 0.011, m.brass, 10),
    cyl(new THREE.Vector3(cx + 0.02, topY + 0.122, cz), new THREE.Vector3(cx + 0.105, topY + 0.128, cz), 0.008, 0.007, m.brass, 8),
  ]
}

const BOWL_PROFILE: [number, number][] = [
  [0, 0.006], [0.03, 0.004], [0.055, 0.012], [0.082, 0.036], [0.098, 0.078],
  [0.09, 0.08], [0.075, 0.042], [0.042, 0.02], [0, 0.018],
]

const JAR_PROFILE: [number, number][] = [
  [0, 0], [0.042, 0.002], [0.048, 0.012], [0.048, 0.128], [0.044, 0.142],
  [0.036, 0.148], [0.036, 0.162], [0, 0.162],
]

// ---------------------------------------------------------------------------------------------
// 1) straight kitchen run
// ---------------------------------------------------------------------------------------------

export function makeKitchenRun(p: Params, m: FurnMats): THREE.Group {
  const len = Math.max(1.2, num(p, 'len', 3.6))
  const depth = Math.max(0.5, num(p, 'depth', 0.64))
  const backsplashH = Math.max(0, num(p, 'backsplashH', 0.55))
  const uppers = str(p, 'uppers', 'shelves')
  const hasFridge = bool(p, 'fridge', true)
  const hasRange = bool(p, 'range', true)

  const parts: Part[] = []

  // vertical / depth conventions
  const toeH = 0.1
  const counterTop = 0.91
  const counterT = 0.03
  const counterY0 = counterTop - counterT
  const backZ = -depth / 2
  const frontZ = depth / 2 - 0.02 // door face plane, counter overhangs 20 mm
  const panelT = 0.02
  const carcFrontZ = frontZ - panelT
  const gap = 0.003
  const boardT = 0.018

  // run extents
  const fridgeW = hasFridge ? Math.min(0.92, len * 0.45) : 0
  const baseX0 = -len / 2
  const baseX1 = len / 2 - fridgeW
  const baseLen = baseX1 - baseX0
  const runCx = (baseX0 + baseX1) / 2

  // sink + cooktop placement
  const sinkW = Math.min(0.7, baseLen * 0.45)
  const sinkD = Math.min(0.42, depth - 0.2)
  const sinkZ = 0
  const sinkX = clamp(num(p, 'sinkAt', 0), baseX0 + sinkW / 2 + 0.05, baseX1 - sinkW / 2 - 0.05)

  const cookW = Math.min(0.6, baseLen * 0.4)
  const cookD = Math.min(0.5, depth - 0.14)
  const cookZ = 0.01
  let rangeX = clamp(num(p, 'rangeAt', len / 2 - 0.6), baseX0 + cookW / 2 + 0.05, baseX1 - cookW / 2 - 0.05)
  if (hasRange) {
    const need = (cookW + sinkW) / 2 + 0.08
    if (Math.abs(rangeX - sinkX) < need) {
      const lo = baseX0 + cookW / 2 + 0.05
      const hi = baseX1 - cookW / 2 - 0.05
      const left = sinkX - need
      const right = sinkX + need
      const leftOk = left >= lo
      const rightOk = right <= hi
      if (leftOk && (!rightOk || Math.abs(left - rangeX) <= Math.abs(right - rangeX))) rangeX = left
      else if (rightOk) rangeX = right
      else rangeX = clamp(rangeX, lo, hi)
    }
  }

  // --- base cabinet carcass (open topped: the counter closes it) ---
  const carcD = carcFrontZ - backZ
  const carcCz = (backZ + carcFrontZ) / 2
  const carcH = counterY0 - toeH
  parts.push(box(baseLen, boardT, carcD, runCx, toeH + boardT / 2, carcCz, m.cabinet))
  parts.push(box(baseLen, carcH, 0.012, runCx, toeH + carcH / 2, backZ + 0.006, m.cabinet))
  parts.push(box(boardT, carcH, carcD, baseX0 + boardT / 2, toeH + carcH / 2, carcCz, m.cabinet))
  parts.push(box(boardT, carcH, carcD, baseX1 - boardT / 2, toeH + carcH / 2, carcCz, m.cabinet))
  // front top rail hides the slot behind the doors
  parts.push(box(baseLen - 2 * boardT, 0.08, 0.06, runCx, counterY0 - 0.04, carcFrontZ - 0.03, m.cabinet))

  // --- toe kick (recessed 60 mm behind the door face) ---
  const toeFrontZ = frontZ - 0.06
  parts.push(box(baseLen, toeH, toeFrontZ - backZ, runCx, toeH / 2, (backZ + toeFrontZ) / 2, m.blackMetal))

  // --- fronts ---
  const nMod = Math.max(1, Math.round(baseLen / 0.6))
  const mw = baseLen / nMod
  const fy0 = toeH + 0.003
  const fy1 = counterY0 - 0.003
  const rangeIdx = hasRange ? clamp(Math.floor((rangeX - baseX0) / mw), 0, nMod - 1) : -1
  let stackIdx = -1
  if (hasRange) {
    stackIdx = rangeX < sinkX ? rangeIdx - 1 : rangeIdx + 1
    if (stackIdx < 0) stackIdx = rangeIdx + 1
    if (stackIdx > nMod - 1) stackIdx = rangeIdx - 1
    if (stackIdx < 0 || stackIdx > nMod - 1) stackIdx = -1
  }

  for (let i = 0; i < nMod; i++) {
    const mx0 = baseX0 + i * mw + gap / 2
    const mx1 = baseX0 + (i + 1) * mw - gap / 2
    const fw = mx1 - mx0
    const fcx = (mx0 + mx1) / 2

    if (i === stackIdx) {
      // three-drawer stack next to the range
      const total = fy1 - fy0
      const inner = total - 2 * gap
      const heights = [inner * 0.32, inner * 0.33, inner * 0.35]
      let top = fy1
      for (let d = 0; d < 3; d++) {
        const h = heights[d] ?? inner / 3
        const yTop = d === 0 ? top : top - gap
        const yBot = yTop - h
        parts.push(rbox(fw, h, panelT, 0.0025, fcx, (yTop + yBot) / 2, frontZ - panelT / 2, m.cabinet))
        parts.push(...barPull(fcx, yTop - 0.045, frontZ, Math.min(0.3, fw - 0.1), m.brass, false, 1))
        top = yBot
      }
    } else {
      const leaves = fw > 0.45 ? 2 : 1
      const lw = fw / leaves
      for (let k = 0; k < leaves; k++) {
        const lx = mx0 + (k + 0.5) * lw
        parts.push(rbox(lw - gap, fy1 - fy0, panelT, 0.0025, lx, (fy0 + fy1) / 2, frontZ - panelT / 2, m.cabinet))
        parts.push(...barPull(lx, fy1 - 0.055, frontZ, Math.min(0.26, lw - 0.09), m.brass, false, 1))
      }
    }
  }

  // --- countertop with sink + cooktop cut-outs ---
  const holes: Rect[] = [
    { x0: sinkX - sinkW / 2, x1: sinkX + sinkW / 2, z0: sinkZ - sinkD / 2, z1: sinkZ + sinkD / 2 },
  ]
  if (hasRange) {
    holes.push({ x0: rangeX - cookW / 2, x1: rangeX + cookW / 2, z0: cookZ - cookD / 2, z1: cookZ + cookD / 2 })
  }
  parts.push(...slabWithHoles(baseX0, baseX1, backZ, depth / 2, counterY0, counterTop, holes, m.counter))

  // --- undermount sink + tap ---
  parts.push(...basin(sinkX, sinkZ, sinkW, sinkD, counterY0, 0.2, m.chrome, m.blackMetal))
  parts.push(...faucet(sinkX, sinkZ - sinkD / 2 - 0.055, counterTop, m, 0.27, 1))

  // --- cooktop ---
  if (hasRange) {
    const slabTop = counterTop + 0.0008
    parts.push(box(cookW - 0.002, 0.045, cookD - 0.002, rangeX, 0.8825, cookZ, m.blackMetal))
    parts.push(box(cookW - 0.004, 0.006, cookD - 0.004, rangeX, slabTop - 0.003, cookZ, m.blackMetal))
    const burners: Array<{ x: number; z: number; r: number }> = [
      { x: -0.14, z: -0.11, r: 0.075 },
      { x: 0.14, z: -0.11, r: 0.065 },
      { x: -0.14, z: 0.11, r: 0.065 },
      { x: 0.14, z: 0.11, r: 0.085 },
    ]
    for (const b of burners) parts.push(burnerRing(rangeX + b.x, slabTop + 0.0008, cookZ + b.z, b.r, m.chrome))

    // plaster box hood, bottom at 1.55
    const hoodW = 0.9
    const hoodD = Math.min(0.5, depth - 0.06)
    const hz = backZ + hoodD / 2
    parts.push(rbox(hoodW, 0.05, hoodD, 0.006, rangeX, 1.575, hz, m.cabinet))
    parts.push(frustum(hoodW - 0.012, hoodD - 0.012, 0.46, Math.max(0.24, hoodD - 0.18), 1.594, 2.3, rangeX, hz, m.cabinet))
  }

  // --- backsplash ---
  if (backsplashH > 0.02) {
    parts.push(box(baseLen, backsplashH, 0.012, runCx, counterTop + backsplashH / 2, backZ + 0.006, m.tile))
  }

  // --- uppers ---
  const hoodHalf = hasRange ? 0.47 : 0
  const segs: Seg[] = []
  const segMin = 0.3
  if (hasRange) {
    const a: Seg = { x0: baseX0 + 0.02, x1: Math.min(rangeX - hoodHalf, baseX1 - 0.02) }
    const b: Seg = { x0: Math.max(rangeX + hoodHalf, baseX0 + 0.02), x1: baseX1 - 0.02 }
    if (a.x1 - a.x0 >= segMin) segs.push(a)
    if (b.x1 - b.x0 >= segMin) segs.push(b)
  } else {
    const a: Seg = { x0: baseX0 + 0.02, x1: baseX1 - 0.02 }
    if (a.x1 - a.x0 >= segMin) segs.push(a)
  }

  if (uppers === 'shelves') {
    for (const sy of [1.45, 1.85]) {
      for (const s of segs) {
        const w = s.x1 - s.x0
        parts.push(rbox(w, 0.04, 0.26, 0.004, (s.x0 + s.x1) / 2, sy, backZ + 0.13, m.wood))
        const top = sy + 0.02
        const cnt = Math.max(1, Math.min(3, Math.floor(w / 0.36)))
        for (let i = 0; i < cnt; i++) {
          const ox = s.x0 + (i + 0.5) * (w / cnt)
          const oz = backZ + 0.14
          const kind = (i + (sy > 1.6 ? 1 : 0)) % 2
          if (kind === 0) parts.push(lathe(BOWL_PROFILE, ox, top, oz, m.ceramic, 24))
          else parts.push(lathe(JAR_PROFILE, ox, top, oz, m.ceramic, 24))
        }
      }
    }
  } else if (uppers === 'cabinets') {
    const upH = 0.85
    const upCy = 1.45 + upH / 2
    for (const s of segs) {
      const w = s.x1 - s.x0
      const scx = (s.x0 + s.x1) / 2
      parts.push(box(w, upH, 0.33, scx, upCy, backZ + 0.165, m.cabinet))
      const nd = Math.max(1, Math.round(w / 0.5))
      const dw = w / nd
      for (let i = 0; i < nd; i++) {
        const dx = s.x0 + (i + 0.5) * dw
        parts.push(rbox(dw - gap, upH - 2 * gap, panelT, 0.0025, dx, upCy, backZ + 0.33 + panelT / 2, m.cabinet))
        parts.push(...barPull(dx, 1.5, backZ + 0.35, Math.min(0.22, dw - 0.1), m.brass, false, 1))
      }
    }
  }

  // --- fridge / pantry column at the +X end ---
  if (hasFridge) {
    const fx0 = baseX1
    const fx1 = len / 2
    const fw = fx1 - fx0
    const fcx = (fx0 + fx1) / 2
    const fh = 2.3
    const bodyD = carcD
    const bodyCz = backZ + bodyD / 2
    parts.push(box(fw, toeH, toeFrontZ - backZ, fcx, toeH / 2, (backZ + toeFrontZ) / 2, m.blackMetal))
    parts.push(box(fw, fh - toeH, bodyD, fcx, (toeH + fh) / 2, bodyCz, m.cabinet))
    // panel-ready doors: freezer, fridge, top filler
    const doorZ = frontZ - panelT / 2
    parts.push(rbox(fw - gap, 0.7 - 0.103, panelT, 0.0025, fcx, (0.103 + 0.7) / 2, doorZ, m.cabinet))
    parts.push(rbox(fw - gap, 2.2 - 0.706, panelT, 0.0025, fcx, (0.706 + 2.2) / 2, doorZ, m.cabinet))
    parts.push(rbox(fw - gap, 2.294 - 2.206, panelT, 0.0025, fcx, (2.206 + 2.294) / 2, doorZ, m.cabinet))
    parts.push(...barPull(fx0 + 0.09, 1.2, frontZ, 0.7, m.brass, true, 1))
    parts.push(...barPull(fx0 + 0.09, 0.42, frontZ, 0.42, m.brass, true, 1))
  }

  return mergeByMaterial(parts, 'kitchen-run')
}

// ---------------------------------------------------------------------------------------------
// 2) island (seating overhang on +Z, working side with drawers on -Z)
// ---------------------------------------------------------------------------------------------

export function makeIsland(p: Params, m: FurnMats): THREE.Group {
  const len = Math.max(1.0, num(p, 'len', 2.6))
  const depth = Math.max(0.6, num(p, 'depth', 1.05))
  const seats = Math.max(1, Math.round(num(p, 'seats', 3)))
  const hasSink = bool(p, 'sink', false)
  const waterfall = bool(p, 'waterfall', true)

  const parts: Part[] = []

  const H = 0.91
  const counterT = 0.04
  const counterY0 = H - counterT
  const toeH = 0.1
  const knee = 0.3
  const panelT = 0.02
  const gap = 0.003
  const wfT = 0.04
  const boardT = 0.018

  const z0 = -depth / 2
  const z1 = depth / 2
  const zFace = z0 + 0.02 // drawer faces, 20 mm counter overhang
  const zBody = z1 - knee - 0.02 // body face under the seating overhang
  const bodyX0 = -len / 2 + (waterfall ? wfT : 0)
  const bodyX1 = len / 2 - (waterfall ? wfT : 0)
  const bodyW = bodyX1 - bodyX0
  const bodyCx = (bodyX0 + bodyX1) / 2
  const bodyZ0 = zFace + panelT
  const bodyZ1 = zBody
  const bodyD = bodyZ1 - bodyZ0
  const bodyCz = (bodyZ0 + bodyZ1) / 2

  // --- carcass (open on the drawer side, closed at the fluted side) ---
  parts.push(box(bodyW, boardT, bodyD, bodyCx, toeH + boardT / 2, bodyCz, m.cabinet))
  parts.push(box(bodyW, counterY0 - toeH, 0.012, bodyCx, (toeH + counterY0) / 2, bodyZ1 - 0.006, m.cabinet))
  parts.push(box(boardT, counterY0 - toeH, bodyD, bodyX0 + boardT / 2, (toeH + counterY0) / 2, bodyCz, m.cabinet))
  parts.push(box(boardT, counterY0 - toeH, bodyD, bodyX1 - boardT / 2, (toeH + counterY0) / 2, bodyCz, m.cabinet))
  parts.push(box(bodyW - 2 * boardT, 0.08, 0.06, bodyCx, counterY0 - 0.04, bodyZ0 + 0.03, m.cabinet))

  // --- toe kick, recessed 60 mm on the working side ---
  const toeZ = zFace + 0.06
  parts.push(box(bodyW, toeH, bodyZ1 - toeZ, bodyCx, toeH / 2, (toeZ + bodyZ1) / 2, m.blackMetal))

  // --- drawer banks on -Z ---
  const bays = Math.max(2, Math.min(4, seats))
  const bayW = bodyW / bays
  const fy0 = toeH + 0.003
  const fy1 = counterY0 - 0.003
  const inner = fy1 - fy0 - gap
  const hTop = inner * 0.36
  const hBot = inner * 0.64
  for (let i = 0; i < bays; i++) {
    const bx0 = bodyX0 + i * bayW + gap / 2
    const bx1 = bodyX0 + (i + 1) * bayW - gap / 2
    const bw = bx1 - bx0
    const bcx = (bx0 + bx1) / 2
    const yTop0 = fy1
    const yBot0 = yTop0 - hTop
    const yTop1 = yBot0 - gap
    const yBot1 = yTop1 - hBot
    parts.push(rbox(bw, hTop, panelT, 0.0025, bcx, (yTop0 + yBot0) / 2, zFace + panelT / 2, m.cabinet))
    parts.push(rbox(bw, hBot, panelT, 0.0025, bcx, (yTop1 + yBot1) / 2, zFace + panelT / 2, m.cabinet))
    const pl = Math.min(0.32, bw - 0.1)
    parts.push(...barPull(bcx, yTop0 - 0.05, zFace, pl, m.brass, false, -1))
    parts.push(...barPull(bcx, yTop1 - 0.05, zFace, pl, m.brass, false, -1))
  }

  // --- fluted panel under the seating overhang ---
  const nb = Math.max(2, Math.round(bodyW / 0.05))
  const pitch = bodyW / nb
  const batH = 0.765
  for (let i = 0; i < nb; i++) {
    parts.push(rbox(0.026, batH, 0.02, 0.003, bodyX0 + (i + 0.5) * pitch, toeH + batH / 2, zBody + 0.01, m.cabinet))
  }

  // --- countertop ---
  const skW = Math.min(0.46, len * 0.22)
  const skD = 0.34
  const skX = 0
  const skZ = -0.12
  const holes: Rect[] = []
  if (hasSink) holes.push({ x0: skX - skW / 2, x1: skX + skW / 2, z0: skZ - skD / 2, z1: skZ + skD / 2 })
  parts.push(...slabWithHoles(-len / 2, len / 2, z0, z1, counterY0, H, holes, m.counter))

  if (hasSink) {
    parts.push(...basin(skX, skZ, skW, skD, counterY0, 0.18, m.chrome, m.blackMetal))
    parts.push(...faucet(skX, skZ + skD / 2 + 0.06, H, m, Math.min(0.26, skD * 0.7), -1))
  }

  // --- waterfall ends ---
  if (waterfall) {
    for (const s of [-1, 1]) {
      parts.push(box(wfT, counterY0, depth, s * (len / 2 - wfT / 2), counterY0 / 2, 0, m.counter))
    }
  }

  return mergeByMaterial(parts, 'kitchen-island')
}
=== END FILE ===