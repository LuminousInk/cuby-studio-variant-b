# furn-b iter 1 (opencode-go/glm-5.3)

usage: {"input_tokens":21495,"output_tokens":64186,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.3125114,"allowance":0.09375342,"tokens":{"input":21495,"output":64186,"reasoning":48054,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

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

/** unique ascending values across [lo, hi]: the slab edges plus any interior cut edges */
function cuts(lo: number, hi: number, extra: number[]): number[] {
  const s = [lo, hi, ...extra.filter(v => v > lo && v < hi)].sort((a, b) => a - b)
  const out: number[] = []
  for (const v of s) if (out.length === 0 || v - out[out.length - 1] > 1e-6) out.push(v)
  return out
}

/** a flat slab split into boxes around rectangular holes (countertops with cut-outs) */
function slabWithHoles(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, holes: Rect[], mat: THREE.Material): Part[] {
  const xs = cuts(x0, x1, holes.flatMap(h => [h.x0, h.x1]))
  const zs = cuts(z0, z1, holes.flatMap(h => [h.z0, h.z1]))
  const out: Part[] = []
  const cy = (y0 + y1) / 2, hh = y1 - y0
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < zs.length; j++) {
      const ax = xs[i - 1], bx = xs[i], az = zs[j - 1], bz = zs[j]
      if (bx - ax < 1e-5 || bz - az < 1e-5) continue
      const cx = (ax + bx) / 2, cz = (az + bz) / 2
      if (holes.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) continue
      out.push(box(bx - ax, hh, bz - az, cx, cy, cz, mat))
    }
  }
  return out
}

/** slim bar pull standing off a door face; dir = which way the face points (+1 / -1 on Z) */
function barPull(x: number, y: number, z: number, len: number, mat: THREE.Material, vertical = false, dir = 1): Part[] {
  const h = Math.max(0.03, len) / 2
  const end = (s: number, zz: number): THREE.Vector3 =>
    vertical ? new THREE.Vector3(x, y + s * h, zz) : new THREE.Vector3(x + s * h, y, zz)
  const off = z + 0.026 * dir, inner = z - 0.002 * dir
  return [
    cyl(end(-1, off), end(1, off), 0.006, 0.006, mat, 8),
    cyl(end(-1, inner), end(-1, off), 0.005, 0.005, mat, 6),
    cyl(end(1, inner), end(1, off), 0.005, 0.005, mat, 6),
  ]
}

/** rectangular frustum (tapered box) — the plaster hood */
function frustum(bw: number, bd: number, tw: number, td: number, y0: number, y1: number, cx: number, cz: number, mat: THREE.Material): Part {
  const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, false)
  g.rotateY(Math.PI / 4)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const t = clamp(pos.getY(i) + 0.5, 0, 1)
    pos.setX(i, pos.getX(i) * (bw + (tw - bw) * t))
    pos.setZ(i, pos.getZ(i) * (bd + (td - bd) * t))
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
function basin(cx: number, cz: number, w: number, d: number, topY: number, depth: number, mat: THREE.Material, drainMat: THREE.Material): Part[] {
  const t = 0.01, bot = topY - depth, top = topY + 0.006
  const h = top - bot, cy = (top + bot) / 2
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
    cyl(new THREE.Vector3(cx, topY + 0.168, z(reach)), new THREE.Vector3(cx, topY + 0.228, z(reach)), 0.017, 0.017, m.brass, 14), // aerator
    cyl(new THREE.Vector3(cx + 0.02, topY + 0.095, cz), new THREE.Vector3(cx + 0.02, topY + 0.13, cz), 0.013, 0.011, m.brass, 10),
    cyl(new THREE.Vector3(cx + 0.02, topY + 0.122, cz), new THREE.Vector3(cx + 0.105, topY + 0.128, cz), 0.008, 0.007, m.brass, 8), // lever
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

  // layout: toe kick, counter, door face plane (counter overhangs it 20 mm)
  const toeH = 0.1, counterTop = 0.91, counterT = 0.03
  const counterY0 = counterTop - counterT
  const backZ = -depth / 2
  const frontZ = depth / 2 - 0.02
  const panelT = 0.02, carcFrontZ = frontZ - panelT
  const gap = 0.003, boardT = 0.018

  const fridgeW = hasFridge ? Math.min(0.92, len * 0.45) : 0
  const baseX0 = -len / 2
  const baseX1 = len / 2 - fridgeW
  const baseLen = baseX1 - baseX0
  const runCx = (baseX0 + baseX1) / 2

  // sink + cooktop footprints; the cooktop is nudged clear of the sink toward the nearer free side
  const sinkW = Math.min(0.7, baseLen * 0.45), sinkD = Math.min(0.42, depth - 0.2)
  const sinkX = clamp(num(p, 'sinkAt', 0), baseX0 + sinkW / 2 + 0.05, baseX1 - sinkW / 2 - 0.05)
  const cookW = Math.min(0.6, baseLen * 0.4), cookD = Math.min(0.5, depth - 0.14), cookZ = 0.01
  const cookLo = baseX0 + cookW / 2 + 0.05, cookHi = baseX1 - cookW / 2 - 0.05
  let rangeX = clamp(num(p, 'rangeAt', len / 2 - 0.6), cookLo, cookHi)
  if (hasRange && Math.abs(rangeX - sinkX) < (cookW + sinkW) / 2 + 0.08) {
    const left = sinkX - ((cookW + sinkW) / 2 + 0.08)
    const right = sinkX + ((cookW + sinkW) / 2 + 0.08)
    const pickLeft = left >= cookLo && (right > cookHi || Math.abs(left - rangeX) <= Math.abs(right - rangeX))
    rangeX = pickLeft ? left : right <= cookHi ? right : clamp(rangeX, cookLo, cookHi)
  }

  // base cabinet carcass (open topped: the counter closes it) + recessed toe kick
  const carcD = carcFrontZ - backZ, carcCz = (backZ + carcFrontZ) / 2, carcH = counterY0 - toeH
  parts.push(box(baseLen, boardT, carcD, runCx, toeH + boardT / 2, carcCz, m.cabinet))
  parts.push(box(baseLen, carcH, 0.012, runCx, toeH + carcH / 2, backZ + 0.006, m.cabinet))
  parts.push(box(boardT, carcH, carcD, baseX0 + boardT / 2, toeH + carcH / 2, carcCz, m.cabinet))
  parts.push(box(boardT, carcH, carcD, baseX1 - boardT / 2, toeH + carcH / 2, carcCz, m.cabinet))
  parts.push(box(baseLen - 2 * boardT, 0.08, 0.06, runCx, counterY0 - 0.04, carcFrontZ - 0.03, m.cabinet)) // front top rail
  const toeFrontZ = frontZ - 0.06
  parts.push(box(baseLen, toeH, toeFrontZ - backZ, runCx, toeH / 2, (backZ + toeFrontZ) / 2, m.blackMetal))

  // fronts: one bay per ~600 mm; the bay beside the range becomes a three-drawer stack
  const nMod = Math.max(1, Math.round(baseLen / 0.6))
  const mw = baseLen / nMod
  const fy0 = toeH + 0.003, fy1 = counterY0 - 0.003
  const rangeIdx = hasRange ? clamp(Math.floor((rangeX - baseX0) / mw), 0, nMod - 1) : -1
  let stackIdx = -1
  if (hasRange) {
    const away = rangeX < sinkX ? 1 : -1
    stackIdx = rangeIdx - away
    if (stackIdx < 0 || stackIdx > nMod - 1) stackIdx = rangeIdx + away
    if (stackIdx < 0 || stackIdx > nMod - 1) stackIdx = -1
  }
  for (let i = 0; i < nMod; i++) {
    const mx0 = baseX0 + i * mw + gap / 2
    const fw = mw - gap, fcx = mx0 + fw / 2
    if (i === stackIdx) {
      const inner = fy1 - fy0 - 2 * gap
      let yTop = fy1
      for (const f of [0.32, 0.33, 0.35]) {
        const yBot = yTop - inner * f
        parts.push(rbox(fw, inner * f, panelT, 0.0025, fcx, (yTop + yBot) / 2, frontZ - panelT / 2, m.cabinet))
        parts.push(...barPull(fcx, yTop - 0.045, frontZ, Math.min(0.3, fw - 0.1), m.brass))
        yTop = yBot - gap
      }
    } else {
      const leaves = fw > 0.45 ? 2 : 1
      for (let k = 0; k < leaves; k++) {
        const lw = fw / leaves, lx = mx0 + (k + 0.5) * lw
        parts.push(rbox(lw - gap, fy1 - fy0, panelT, 0.0025, lx, (fy0 + fy1) / 2, frontZ - panelT / 2, m.cabinet))
        parts.push(...barPull(lx, fy1 - 0.055, frontZ, Math.min(0.26, lw - 0.09), m.brass))
      }
    }
  }

  // countertop with sink + cooktop cut-outs, undermount basin, gooseneck tap behind the sink
  const holes: Rect[] = [{ x0: sinkX - sinkW / 2, x1: sinkX + sinkW / 2, z0: -sinkD / 2, z1: sinkD / 2 }]
  if (hasRange) holes.push({ x0: rangeX - cookW / 2, x1: rangeX + cookW / 2, z0: cookZ - cookD / 2, z1: cookZ + cookD / 2 })
  parts.push(...slabWithHoles(baseX0, baseX1, backZ, depth / 2, counterY0, counterTop, holes, m.counter))
  parts.push(...basin(sinkX, 0, sinkW, sinkD, counterY0, 0.2, m.chrome, m.blackMetal))
  parts.push(...faucet(sinkX, -sinkD / 2 - 0.055, counterTop, m, 0.27, 1))

  if (hasRange) {
    // cooktop slab + four burner rings
    const slabTop = counterTop + 0.0008
    parts.push(box(cookW - 0.002, 0.045, cookD - 0.002, rangeX, 0.8825, cookZ, m.blackMetal))
    parts.push(box(cookW - 0.004, 0.006, cookD - 0.004, rangeX, slabTop - 0.003, cookZ, m.blackMetal))
    const burners: Array<[number, number, number]> = [[-0.14, -0.11, 0.075], [0.14, -0.11, 0.065], [-0.14, 0.11, 0.065], [0.14, 0.11, 0.085]]
    for (const [bx, bz, r] of burners) parts.push(burnerRing(rangeX + bx, slabTop + 0.0008, cookZ + bz, r, m.chrome))
    // plaster box hood, bottom at 1.55
    const hoodD = Math.min(0.5, depth - 0.06), hz = backZ + hoodD / 2
    parts.push(rbox(0.9, 0.05, hoodD, 0.006, rangeX, 1.575, hz, m.cabinet))
    parts.push(frustum(0.888, hoodD - 0.012, 0.46, Math.max(0.24, hoodD - 0.18), 1.594, 2.3, rangeX, hz, m.cabinet))
  }

  if (backsplashH > 0.02) parts.push(box(baseLen, backsplashH, 0.012, runCx, counterTop + backsplashH / 2, backZ + 0.006, m.tile))

  // uppers split around the hood, each side only when wide enough
  const segs: Seg[] = []
  if (hasRange) {
    const cand: Seg[] = [
      { x0: baseX0 + 0.02, x1: Math.min(rangeX - 0.47, baseX1 - 0.02) },
      { x0: Math.max(rangeX + 0.47, baseX0 + 0.02), x1: baseX1 - 0.02 },
    ]
    for (const s of cand) if (s.x1 - s.x0 >= 0.3) segs.push(s)
  } else if (baseX1 - 0.02 - (baseX0 + 0.02) >= 0.3) {
    segs.push({ x0: baseX0 + 0.02, x1: baseX1 - 0.02 })
  }

  if (uppers === 'shelves') {
    // open shelves with a run of ceramics: bowls on the lower, jars on the upper
    for (const sy of [1.45, 1.85]) {
      for (const s of segs) {
        const w = s.x1 - s.x0
        parts.push(rbox(w, 0.04, 0.26, 0.004, (s.x0 + s.x1) / 2, sy, backZ + 0.13, m.wood))
        const cnt = Math.max(1, Math.min(3, Math.floor(w / 0.36)))
        for (let i = 0; i < cnt; i++) {
          const kind = (i + (sy > 1.6 ? 1 : 0)) % 2
          parts.push(lathe(kind === 0 ? BOWL_PROFILE : JAR_PROFILE, s.x0 + (i + 0.5) * (w / cnt), sy + 0.02, backZ + 0.14, m.ceramic, 24))
        }
      }
    }
  } else if (uppers === 'cabinets') {
    const upH = 0.85, upCy = 1.45 + upH / 2
    for (const s of segs) {
      const w = s.x1 - s.x0
      parts.push(box(w, upH, 0.33, (s.x0 + s.x1) / 2, upCy, backZ + 0.165, m.cabinet))
      const nd = Math.max(1, Math.round(w / 0.5))
      for (let i = 0; i < nd; i++) {
        const dw = w / nd, dx = s.x0 + (i + 0.5) * dw
        parts.push(rbox(dw - gap, upH - 2 * gap, panelT, 0.0025, dx, upCy, backZ + 0.33 + panelT / 2, m.cabinet))
        parts.push(...barPull(dx, 1.5, backZ + 0.35, Math.min(0.22, dw - 0.1), m.brass))
      }
    }
  }

  // fridge / pantry column at the +X end: panel-ready doors, vertical bar pulls
  if (hasFridge) {
    const fw = len / 2 - baseX1, fcx = baseX1 + fw / 2
    parts.push(box(fw, toeH, toeFrontZ - backZ, fcx, toeH / 2, (backZ + toeFrontZ) / 2, m.blackMetal))
    parts.push(box(fw, 2.3 - toeH, carcD, fcx, (toeH + 2.3) / 2, carcCz, m.cabinet))
    const doorZ = frontZ - panelT / 2
    for (const [a, b] of [[0.103, 0.7], [0.706, 2.2], [2.206, 2.294]] as Array<[number, number]>) {
      parts.push(rbox(fw - gap, b - a, panelT, 0.0025, fcx, (a + b) / 2, doorZ, m.cabinet))
    }
    parts.push(...barPull(baseX1 + 0.09, 1.2, frontZ, 0.7, m.brass, true))
    parts.push(...barPull(baseX1 + 0.09, 0.42, frontZ, 0.42, m.brass, true))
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

  const H = 0.91, counterT = 0.04, counterY0 = H - counterT
  const toeH = 0.1, panelT = 0.02, gap = 0.003, wfT = 0.04, boardT = 0.018
  const zFace = -depth / 2 + 0.02 // drawer faces, 20 mm counter overhang
  const zBody = depth / 2 - 0.3 - 0.02 // body face under the seating overhang (0.3 knee)
  const bodyX0 = -len / 2 + (waterfall ? wfT : 0)
  const bodyX1 = len / 2 - (waterfall ? wfT : 0)
  const bodyW = bodyX1 - bodyX0
  const bodyCx = (bodyX0 + bodyX1) / 2
  const bodyZ0 = zFace + panelT
  const bodyZ1 = zBody
  const bodyD = bodyZ1 - bodyZ0
  const bodyCz = (bodyZ0 + bodyZ1) / 2

  // carcass (open on the drawer side) + toe kick recessed 60 mm on the working side
  parts.push(box(bodyW, boardT, bodyD, bodyCx, toeH + boardT / 2, bodyCz, m.cabinet))
  parts.push(box(bodyW, counterY0 - toeH, 0.012, bodyCx, (toeH + counterY0) / 2, bodyZ1 - 0.006, m.cabinet))
  parts.push(box(boardT, counterY0 - toeH, bodyD, bodyX0 + boardT / 2, (toeH + counterY0) / 2, bodyCz, m.cabinet))
  parts.push(box(boardT, counterY0 - toeH, bodyD, bodyX1 - boardT / 2, (toeH + counterY0) / 2, bodyCz, m.cabinet))
  parts.push(box(bodyW - 2 * boardT, 0.08, 0.06, bodyCx, counterY0 - 0.04, bodyZ0 + 0.03, m.cabinet))
  const toeZ = zFace + 0.06
  parts.push(box(bodyW, toeH, bodyZ1 - toeZ, bodyCx, toeH / 2, (toeZ + bodyZ1) / 2, m.blackMetal))

  // drawer banks on -Z: a shallow drawer over a deep one per bay
  const bays = Math.max(2, Math.min(4, seats))
  const bayW = bodyW / bays
  const fy0 = toeH + 0.003, fy1 = counterY0 - 0.003
  const inner = fy1 - fy0 - gap
  for (let i = 0; i < bays; i++) {
    const bw = bayW - gap
    const bcx = bodyX0 + i * bayW + gap / 2 + bw / 2
    const yBot0 = fy1 - inner * 0.36
    const yBot1 = yBot0 - gap - inner * 0.64
    parts.push(rbox(bw, inner * 0.36, panelT, 0.0025, bcx, (fy1 + yBot0) / 2, zFace + panelT / 2, m.cabinet))
    parts.push(rbox(bw, inner * 0.64, panelT, 0.0025, bcx, (yBot0 - gap + yBot1) / 2, zFace + panelT / 2, m.cabinet))
    const pl = Math.min(0.32, bw - 0.1)
    parts.push(...barPull(bcx, fy1 - 0.05, zFace, pl, m.brass, false, -1))
    parts.push(...barPull(bcx, yBot0 - gap - 0.05, zFace, pl, m.brass, false, -1))
  }

  // fluted battens closing the seating side
  const nb = Math.max(2, Math.round(bodyW / 0.05))
  const pitch = bodyW / nb
  for (let i = 0; i < nb; i++) {
    parts.push(rbox(0.026, 0.765, 0.02, 0.003, bodyX0 + (i + 0.5) * pitch, toeH + 0.765 / 2, zBody + 0.01, m.cabinet))
  }

  // countertop (with optional prep-sink cut-out), basin + tap reaching toward +Z
  const skW = Math.min(0.46, len * 0.22), skD = 0.34, skZ = -0.12
  const holes: Rect[] = hasSink ? [{ x0: -skW / 2, x1: skW / 2, z0: skZ - skD / 2, z1: skZ + skD / 2 }] : []
  parts.push(...slabWithHoles(-len / 2, len / 2, -depth / 2, depth / 2, counterY0, H, holes, m.counter))
  if (hasSink) {
    parts.push(...basin(0, skZ, skW, skD, counterY0, 0.18, m.chrome, m.blackMetal))
    parts.push(...faucet(0, skZ + skD / 2 + 0.06, H, m, Math.min(0.26, skD * 0.7), -1))
  }

  // waterfall ends dropping to the floor
  if (waterfall) {
    for (const s of [-1, 1]) parts.push(box(wfT, counterY0, depth, s * (len / 2 - wfT / 2), counterY0 / 2, 0, m.counter))
  }

  return mergeByMaterial(parts, 'kitchen-island')
}

=== END FILE ===

=== FILE: src/furniture/procedural/bath.ts ===
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { type FurnMats, type Params, type Part, bool, box, cyl, mergeByMaterial, metreUV, num, rbox, tube } from '../kit'

// Bathroom furniture: wall-hung vanity, rimless toilet, soaking tub, walk-in shower.
// Origin = footprint centre on the floor, item faces +Z, wall side is -Z where relevant.

/** vanity drawer fronts: vertical spans [bottom, top], two stacked per sink bay */
const VANITY_FRONTS: Array<[number, number]> = [[0.4, 0.6115], [0.6145, 0.826]]

/** closed tub profile: outer wall up, thin rounded rim over, inner wall down to the basin floor */
const TUB_PROFILE: [number, number][] = [
  [0, 0], [0.3, 0], [0.355, 0.012], [0.385, 0.16], [0.398, 0.34],
  [0.4, 0.5], [0.4, 0.552], [0.396, 0.572], [0.382, 0.58], [0.362, 0.572],
  [0.352, 0.545], [0.345, 0.42], [0.318, 0.22], [0.235, 0.145], [0.12, 0.125], [0, 0.122],
]

/** Floating wall-hung vanity: cabinet + undermount basins + wall faucets + mirrors + sconces. */
export function makeVanity(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 1.2)
  const depth = num(p, 'depth', 0.52)
  const n = num(p, 'sinks', 1) >= 2 ? 2 : 1
  const parts: Part[] = []

  const yBot = 0.38 // cabinet underside, floats above floor (wall-hung)
  const yCab = 0.83 // top of cabinet sides
  const ct = 0.03 // counter thickness
  const yTop = yCab + ct
  const cabBack = -depth / 2
  const cabD = depth - 0.05 // cabinet depth (counter overhangs the front)
  const cabFront = cabBack + cabD
  const cabCz = cabBack + cabD / 2

  // carcass: bottom, sides, back
  parts.push(box(len, 0.018, cabD, 0, yBot + 0.009, cabCz, m.cabinet))
  const sideH = yCab - 0.001 - yBot
  const sideY = (yBot + yCab - 0.001) / 2
  for (const s of [-1, 1]) parts.push(box(0.018, sideH, cabD, s * (len / 2 - 0.009), sideY, cabCz, m.cabinet))
  parts.push(box(len - 0.036, sideH, 0.01, 0, sideY, cabBack + 0.005, m.cabinet))

  // drawers: two per sink bay, 3 mm shadow gaps, recessed dark strip under the top edge = finger pull
  const bw = len / n
  const zf = cabFront + 0.002 // drawer front face, 2 mm proud of the sides
  const zc = zf - 0.009
  const centers = Array.from({ length: n }, (_, i) => -len / 2 + bw * (i + 0.5))
  for (const cx of centers) {
    for (const [yb, yt] of VANITY_FRONTS) {
      const dh = yt - yb
      parts.push(box(bw - 0.006, dh - 0.024, 0.018, cx, yb + (dh - 0.024) / 2, zc, m.cabinet))
      parts.push(box(bw - 0.006, 0.012, 0.018, cx, yt - 0.006, zc, m.cabinet))
      parts.push(box(bw - 0.046, 0.012, 0.012, cx, yt - 0.018, zf - 0.012, m.blackMetal))
    }
  }

  // counter with real cut-outs around the undermount basins: full-depth strips fore and aft of
  // the basin row, then a strip between each pair of hole x-edges
  const hw = Math.min(0.46, bw - 0.12), hd = 0.32
  const hzc = depth / 2 - 0.05 - hd / 2
  const cy = yTop - ct / 2
  parts.push(box(len, ct, hzc - hd / 2 + depth / 2, 0, cy, (-depth / 2 + hzc - hd / 2) / 2, m.counter))
  parts.push(box(len, ct, depth / 2 - (hzc + hd / 2), 0, cy, (hzc + hd / 2 + depth / 2) / 2, m.counter))
  const edges = [-len / 2, ...centers.flatMap(cx => [cx - hw / 2, cx + hw / 2]), len / 2]
  for (let j = 0; j < edges.length - 1; j += 2) {
    const a = edges[j], b = edges[j + 1]
    if (b - a > 0.004) parts.push(box(b - a, ct, hd, (a + b) / 2, cy, hzc, m.counter))
  }

  // undermount porcelain basin shells (6 mm reveal below the counter surface)
  const bd = 0.15, tw = 0.012
  for (const cx of centers) {
    const yT = yTop - 0.006
    const ow = hw - 0.004, od = hd - 0.004
    const yB = yT - bd
    const ym = (yB + yT) / 2
    parts.push(box(ow, tw, od, cx, yB + tw / 2, hzc, m.porcelain))
    for (const s of [-1, 1]) parts.push(box(ow, bd, tw, cx, ym, hzc + s * (od / 2 - tw / 2), m.porcelain))
    for (const s of [-1, 1]) parts.push(box(tw, bd, od - 2 * tw, cx + s * (ow / 2 - tw / 2), ym, hzc, m.porcelain))
  }

  parts.push(box(len, 0.25, 0.014, 0, yTop + 0.001 + 0.125, cabBack + 0.007, m.tile)) // backsplash

  // wall-mounted faucets above the backsplash, one lever each
  for (let i = 0; i < n; i++) {
    const cx = centers[i]
    parts.push(cyl(new THREE.Vector3(cx, 1.24, cabBack + 0.004), new THREE.Vector3(cx, 1.24, cabBack + 0.012), 0.03, 0.03, m.brass, 20))
    parts.push(tube([
      new THREE.Vector3(cx, 1.26, cabBack - 0.012),
      new THREE.Vector3(cx, 1.27, cabBack + 0.2),
      new THREE.Vector3(cx, 1.25, hzc + 0.02),
      new THREE.Vector3(cx, 1.2, hzc + 0.03),
    ], 0.012, m.brass, 24))
    const hx = n === 1 ? cx + 0.17 : cx + (i === 0 ? -0.17 : 0.17)
    parts.push(cyl(new THREE.Vector3(hx, 1.15, cabBack + 0.003), new THREE.Vector3(hx, 1.15, cabBack + 0.01), 0.018, 0.018, m.brass, 14))
    parts.push(cyl(new THREE.Vector3(hx, 1.15, cabBack + 0.008), new THREE.Vector3(hx, 1.22, cabBack + 0.026), 0.007, 0.007, m.brass, 10))
    parts.push(cyl(new THREE.Vector3(hx, 1.21, cabBack + 0.026), new THREE.Vector3(hx, 1.228, cabBack + 0.026), 0.011, 0.008, m.brass, 10))
  }

  // mirrors with slim brass frames (mirror: false for a vanity under a window)
  const withMirror = bool(p, 'mirror', true)
  const mw = Math.min(0.6, bw - 0.1), mh = 0.85
  const my = 1.15 + mh / 2
  const mz = cabBack + 0.012
  for (const cx of withMirror ? centers : []) {
    parts.push(rbox(mw, mh, 0.012, 0.025, cx, my, cabBack + 0.006, m.mirror))
    parts.push(box(mw + 0.028, 0.014, 0.02, cx, my + mh / 2 + 0.007, mz, m.brass))
    parts.push(box(mw + 0.028, 0.014, 0.02, cx, my - mh / 2 - 0.007, mz, m.brass))
    for (const s of [-1, 1]) parts.push(box(0.014, mh + 0.028, 0.02, cx + s * (mw / 2 + 0.007), my, mz, m.brass))
  }

  // slim vertical sconces beside the mirrors (centred at 1.55)
  const sconceX = n === 1
    ? [centers[0] - (mw / 2 + 0.1), centers[0] + (mw / 2 + 0.1)]
    : [centers[0] - (bw / 2 + 0.1), centers[n - 1] + (bw / 2 + 0.1)]
  for (const sx of withMirror ? sconceX : []) {
    parts.push(rbox(0.02, 0.34, 0.012, 0.004, sx, 1.55, cabBack + 0.007, m.brass))
    for (const hy of [1.42, 1.68]) parts.push(cyl(new THREE.Vector3(sx, hy, cabBack + 0.012), new THREE.Vector3(sx, hy, cabBack + 0.03), 0.005, 0.005, m.brass, 8))
    parts.push(cyl(new THREE.Vector3(sx, 1.4, cabBack + 0.038), new THREE.Vector3(sx, 1.7, cabBack + 0.038), 0.018, 0.018, m.glow, 14))
    parts.push(cyl(new THREE.Vector3(sx, 1.388, cabBack + 0.038), new THREE.Vector3(sx, 1.402, cabBack + 0.038), 0.021, 0.021, m.brass, 14))
    parts.push(cyl(new THREE.Vector3(sx, 1.698, cabBack + 0.038), new THREE.Vector3(sx, 1.712, cabBack + 0.038), 0.021, 0.021, m.brass, 14))
  }

  return mergeByMaterial(parts, 'vanity')
}

/** Modern one-piece rimless toilet: tank at -Z, bowl, closed soft seat + lid, chrome flush button. */
export function makeToilet(p: Params, m: FurnMats): THREE.Group {
  const sh = num(p, 'seatH', 0.42)
  const k = sh / 0.42
  const parts: Part[] = []
  const zC = 0.06 // bowl centre offset (tank sits behind at -Z)
  const sZ = 1.35 // depth stretch of the elliptical bowl
  const elliptic = (prof: Array<[number, number]>): Part => {
    const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 48)
    g.scale(1, 1, sZ)
    g.translate(0, 0, zC)
    return { geo: metreUV(g), mat: m.porcelain }
  }
  // bowl outer shell (pedestal flaring into the bowl) + recessed rimless channel floor
  parts.push(elliptic([
    [0.1, 0], [0.115, 0.1 * k], [0.14, 0.29 * k], [0.165, 0.52 * k], [0.18, 0.76 * k], [0.185, 0.95 * k], [0.185, sh],
  ]))
  parts.push(elliptic([[0, 0.833 * sh], [0.1, 0.893 * sh], [0.15, 0.952 * sh], [0.184, sh]]))
  parts.push(rbox(0.24, 0.02, 0.36, 0.006, 0, 0.01, zC, m.porcelain)) // pedestal foot
  // tank against the wall + one-piece bridge shroud, flush button on the tank top
  parts.push(rbox(0.37, 0.5, 0.17, 0.015, 0, 0.49, -0.265, m.porcelain))
  parts.push(rbox(0.22, 0.2, 0.18, 0.02, 0, 0.36, -0.1, m.porcelain))
  parts.push(rbox(0.1, 0.009, 0.045, 0.003, 0, 0.7455, -0.265, m.chrome))
  // seat ring resting on the rim + soft-closed lid + hinges reaching back to the tank
  const seat = new THREE.TorusGeometry(0.172, 0.013, 10, 48)
  seat.rotateX(Math.PI / 2)
  seat.scale(1, 1, sZ)
  seat.translate(0, sh + 0.014, zC)
  parts.push({ geo: metreUV(seat), mat: m.porcelain })
  const lid = new RoundedBoxGeometry(0.375, 0.032, 0.335, 3, 0.014)
  lid.scale(1, 1, 1.5)
  lid.translate(0, sh + 0.044, zC)
  parts.push({ geo: metreUV(lid), mat: m.porcelain })
  for (const s of [-1, 1]) parts.push(box(0.05, 0.018, 0.06, s * 0.09, sh + 0.03, -0.185, m.chrome))

  return mergeByMaterial(parts, 'toilet')
}

/** Freestanding oval soaking tub with a real wall thickness + floor-mounted brass tub filler at +X. */
export function makeTub(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 1.7)
  const wid = num(p, 'wid', 0.8)
  const rimH = num(p, 'rimH', 0.58)
  const parts: Part[] = []
  const shell = new THREE.LatheGeometry(TUB_PROFILE.map(([r, h]) => new THREE.Vector2(r, h)), 64)
  shell.scale(len / 2 / 0.4, rimH / 0.58, wid / 2 / 0.4)
  parts.push({ geo: metreUV(shell), mat: m.porcelain })

  // floor-mounted tub filler at the +X end + cross lever handle
  const fx = len / 2 + 0.03
  parts.push(cyl(new THREE.Vector3(fx, 0, 0), new THREE.Vector3(fx, 0.03, 0), 0.07, 0.055, m.brass, 24))
  parts.push(cyl(new THREE.Vector3(fx, 0.02, 0), new THREE.Vector3(fx, 0.92, 0), 0.024, 0.024, m.brass, 14))
  parts.push(tube([
    new THREE.Vector3(fx, 0.9, 0), new THREE.Vector3(fx, 1.02, 0), new THREE.Vector3(fx - 0.1, 1.06, 0),
    new THREE.Vector3(fx - 0.18, 1.01, 0), new THREE.Vector3(fx - 0.22, 0.9, 0),
  ], 0.02, m.brass, 32))
  parts.push(cyl(new THREE.Vector3(fx, 0.86, -0.06), new THREE.Vector3(fx, 0.86, 0.06), 0.009, 0.009, m.brass, 10))

  return mergeByMaterial(parts, 'tub')
}

/** Walk-in corner shower (walls at -X and -Z): tray, linear drain, fixed glass, rain head, valve. */
export function makeShower(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 1.2)
  const d = num(p, 'd', 0.9)
  const parts: Part[] = []
  const back = -d / 2
  const left = -w / 2

  // low tray with a slight bevel + linear drain strip near the back wall
  parts.push(rbox(w, 0.03, d, 0.004, 0, 0.015, 0, m.tile))
  parts.push(box(Math.min(0.7, w - 0.3), 0.005, 0.05, 0, 0.0335, back + 0.15, m.chrome))

  // fixed glass on the +Z side, walk-in gap at the +X end; bottom rail seats into the tray
  const gw = Math.min(0.9, w - 0.28)
  const gx0 = left + 0.01
  const gx1 = gx0 + gw
  const gz = d / 2 - 0.005
  parts.push(box(gw, 2.0, 0.01, (gx0 + gx1) / 2, 1.05, gz, m.glass))
  parts.push(box(gw, 0.024, 0.016, (gx0 + gx1) / 2, 0.04, gz, m.blackMetal))
  // top support bar running to the wall corner at -X
  parts.push(box(gx1 + 0.01 - left, 0.014, 0.02, (left + gx1 + 0.01) / 2, 2.055, gz, m.blackMetal))

  // wall-mounted rain head on the -Z wall at 2.1
  parts.push(cyl(new THREE.Vector3(0, 2.1, back + 0.004), new THREE.Vector3(0, 2.1, back + 0.012), 0.03, 0.03, m.brass, 16))
  parts.push(cyl(new THREE.Vector3(0, 2.1, back), new THREE.Vector3(0, 2.1, back + 0.29), 0.014, 0.012, m.brass, 12))
  parts.push(cyl(new THREE.Vector3(0, 2.1, back + 0.27), new THREE.Vector3(0, 2.085, back + 0.33), 0.014, 0.014, m.brass, 10))
  parts.push(cyl(new THREE.Vector3(0, 2.09, back + 0.34), new THREE.Vector3(0, 2.065, back + 0.34), 0.125, 0.125, m.brass, 28))

  // valve trim plate + lever handle at 1.1
  const vx = left + 0.32
  parts.push(box(0.16, 0.24, 0.008, vx, 1.1, back + 0.004, m.brass))
  parts.push(cyl(new THREE.Vector3(vx, 1.1, back + 0.008), new THREE.Vector3(vx, 1.1, back + 0.045), 0.02, 0.02, m.chrome, 12))
  parts.push(box(0.012, 0.012, 0.1, vx, 1.1, back + 0.09, m.chrome))

  return mergeByMaterial(parts, 'shower')
}

=== END FILE ===

=== FILE: src/furniture/procedural/dining.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  cushion,
  cyl,
  lathe,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  str,
  tinted,
} from '../kit'

/** Square tapered leg built from a 4-sided cylinder (flats aligned to x/z), metre UVs. */
function taperedSquareLeg(top: THREE.Vector3, bottom: THREE.Vector3, wTop: number, wBot: number, mat: THREE.Material): Part {
  const dir = new THREE.Vector3().subVectors(top, bottom)
  const len = dir.length()
  const g = new THREE.CylinderGeometry(wTop / Math.SQRT2, wBot / Math.SQRT2, len, 4, 1)
  g.rotateY(Math.PI / 4)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()))
  g.translate((top.x + bottom.x) / 2, (top.y + bottom.y) / 2, (top.z + bottom.z) / 2)
  return { geo: metreUV(g), mat }
}

/**
 * Bent back rail: a horizontal arc of short bevelled boards, concave toward the sitter (+z).
 * Ends sit at x = ±spanX/2, z = zEnd; the rail centre is `sag` further forward.
 */
function curvedRail(spanX: number, y: number, zEnd: number, sag: number, railH: number, railT: number, mat: THREE.Material, segs = 11): Part[] {
  const h = spanX / 2
  const R = (h * h + sag * sag) / (2 * sag)
  const zc = zEnd - (h * h - sag * sag) / (2 * sag)
  const theta = Math.asin(h / R)
  const dA = (2 * theta) / segs
  const parts: Part[] = []
  for (let i = 0; i < segs; i++) {
    const a = -theta + (i + 0.5) * dA
    parts.push(rbox(R * dA * 1.25, railH, railT, 0.004, R * Math.sin(a), y, zc + R * Math.cos(a), mat, a))
  }
  return parts
}

/**
 * Dining table. Params: len (2.2), wid (0.95), h (0.75), legs 'four' | 'trestle' (four),
 * wood 'light' | 'dark' (light). Solid 45 mm top with eased edges; four = splayed square
 * legs set in 80 mm; trestle = two slab legs + stretcher.
 */
export function makeDiningTable(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.2)
  const wid = num(p, 'wid', 0.95)
  const h = num(p, 'h', 0.75)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const topT = 0.045
  const parts: Part[] = []
  parts.push(rbox(len, topT, wid, 0.012, 0, h - topT / 2, 0, wood))
  if (str(p, 'legs', 'four') === 'trestle') {
    const slabX = Math.max(0.32, len / 2 - 0.32)
    for (const sx of [-1, 1]) {
      // slab top overlaps 6 mm into the tabletop so no coplanar seam
      parts.push(rbox(0.055, h - topT + 0.006, wid - 0.12, 0.006, sx * slabX, (h - topT + 0.006) / 2, 0, wood))
    }
    // stretcher ends buried 25 mm inside each slab
    parts.push(rbox(2 * (slabX - 0.0275) + 0.05, 0.07, 0.1, 0.006, 0, 0.16, 0, wood))
  } else {
    const inset = 0.08
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.push(taperedSquareLeg(
        new THREE.Vector3(sx * (len / 2 - inset), h - topT + 0.008, sz * (wid / 2 - inset)),
        new THREE.Vector3(sx * (len / 2 - inset + 0.03), 0, sz * (wid / 2 - inset + 0.03)),
        0.062, 0.075, wood))
    }
  }
  return mergeByMaterial(parts, 'diningTable')
}

/**
 * Scandinavian dining chair, faces +z. Params: fabric 'accent' | 'main' (accent),
 * wood 'light' | 'dark' (light). Seat frame ~0.45, padded seat, total ~0.80.
 */
export function makeDiningChair(p: Params, m: FurnMats): THREE.Group {
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const seatMat = str(p, 'fabric', 'accent') === 'main' ? m.fabric : m.fabricAccent
  const parts: Part[] = []
  // seat platform (rear posts pass through its back edge) + upholstered pad, front edge at z = +0.17
  parts.push(rbox(0.42, 0.026, 0.44, 0.007, 0, 0.421, -0.01, wood))
  parts.push(cushion(0.4, 0.038, 0.365, 0, 0.451, -0.012, seatMat, 0.3))
  for (const sx of [-1, 1]) {
    // tapered round front legs, slightly splayed; rear posts lean back and carry the back rails
    parts.push(cyl(new THREE.Vector3(sx * 0.185, 0.43, 0.155), new THREE.Vector3(sx * 0.205, 0, 0.185), 0.022, 0.017, wood, 12))
    parts.push(cyl(new THREE.Vector3(sx * 0.185, 0, -0.2), new THREE.Vector3(sx * 0.185, 0.78, -0.265), 0.024, 0.019, wood, 12))
  }
  // bent crest + mid rails (ends land exactly on the post centre-line at that height)
  parts.push(...curvedRail(0.43, 0.735, -0.2613, 0.022, 0.085, 0.02, wood))
  parts.push(...curvedRail(0.43, 0.6, -0.25, 0.02, 0.07, 0.018, wood))
  return mergeByMaterial(parts, 'diningChair')
}

/**
 * Table + chairs. Params: len, wid, h, legs (table), chairs (6), ends (true: head chairs
 * when chairs >= 6), fabric/wood (chairs). Chairs are tucked so the seat front sits 80 mm
 * under the tabletop edge.
 */
export function makeDiningSet(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.2)
  const wid = num(p, 'wid', 0.95)
  const chairs = Math.max(2, Math.round(num(p, 'chairs', 6)))
  const endCount = bool(p, 'ends', true) && chairs >= 6 ? 2 : 0
  const sideA = Math.ceil((chairs - endCount) / 2)
  const sideB = chairs - endCount - sideA
  const tuck = 0.09 // seat front (0.17) ends up 80 mm under the edge
  const spacing = Math.min(0.68, (len - 0.7) / Math.max(1, Math.max(sideA, sideB) - 1))

  const group = new THREE.Group()
  group.name = 'diningSet'
  group.add(makeDiningTable(p, m))
  const place = (x: number, z: number, rot: number): void => {
    const chair = makeDiningChair(p, m)
    chair.position.set(x, 0, z)
    chair.rotation.y = rot
    group.add(chair)
  }
  // long sides: sideA faces -z (toward the table), sideB faces +z
  for (const [n, sz, rot] of [[sideA, 1, Math.PI], [sideB, -1, 0]] as Array<[number, number, number]>) {
    for (let i = 0; i < n; i++) place((i - (n - 1) / 2) * spacing, sz * (wid / 2 + tuck), rot)
  }
  // heads when requested
  for (const sx of endCount === 2 ? [-1, 1] : []) {
    place(sx * (len / 2 + tuck), 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2)
  }
  return group
}

/**
 * Pendant light. ORIGIN IS THE CEILING (y = 0 at ceiling, everything hangs at negative y).
 * Params: style 'dome' | 'globe' | 'cone' (dome), dia (0.40), drop (0.9) — shade top at
 * y = -drop. Brass canopy + 3 mm black cord; dome/cone are brass shells with a white inner
 * liner and a glowing bulb peeking below the rim; globe is an opal sphere.
 */
export function makePendant(p: Params, m: FurnMats): THREE.Group {
  const style = str(p, 'style', 'dome')
  const R = Math.max(0.12, num(p, 'dia', 0.4)) / 2
  const topY = -num(p, 'drop', 0.9)
  const parts: Part[] = []
  // brass canopy (top face 1 mm below the ceiling plane)
  parts.push(cyl(new THREE.Vector3(0, -0.001, 0), new THREE.Vector3(0, -0.02, 0), 0.05, 0.042, m.brass, 24))

  if (style === 'globe') {
    parts.push(cyl(new THREE.Vector3(0, topY + 0.014, 0), new THREE.Vector3(0, topY - 0.035, 0), 0.026, 0.026, m.brass, 20))
    parts.push(cyl(new THREE.Vector3(0, -0.018, 0), new THREE.Vector3(0, topY + 0.018, 0), 0.003, 0.003, m.blackMetal, 8))
    const g = new THREE.SphereGeometry(R, 40, 24)
    g.translate(0, topY - R, 0)
    parts.push({ geo: metreUV(g), mat: m.lampShade })
    return mergeByMaterial(parts, 'pendant')
  }

  const H = style === 'cone' ? R * 0.95 : R * 0.62
  // brass cord fitter at the shade apex + cord up to the canopy
  parts.push(cyl(new THREE.Vector3(0, topY + 0.006, 0), new THREE.Vector3(0, topY - 0.03, 0), 0.016, 0.016, m.brass, 14))
  parts.push(cyl(new THREE.Vector3(0, -0.018, 0), new THREE.Vector3(0, topY + 0.01, 0), 0.003, 0.003, m.blackMetal, 8))
  // outer brass shell (rim -> apex); the dome is built from a quarter-circle profile
  const outer: [number, number][] = []
  if (style === 'cone') {
    outer.push([R, -0.006], [R, 0.002], [R * 0.5, H * 0.55], [0.024, H])
  } else {
    outer.push([R - 0.002, -0.009], [R, -0.002])
    for (let k = 1; k <= 9; k++) {
      const u = k / 9
      outer.push([R * Math.sqrt(Math.max(0, 1 - u * u)), H * u])
    }
  }
  parts.push(lathe(outer, 0, topY - H, 0, m.brass, 48))
  // white inner liner, profile reversed so it faces down into the bowl (>= 2 mm off the brass)
  const liner: [number, number][] = []
  if (style === 'cone') {
    liner.push([0.028, H - 0.004], [R * 0.5 - 0.004, H * 0.55 - 0.004], [R - 0.004, -0.012])
  } else {
    liner.push([0.005, H - 0.002])
    for (let k = 8; k >= 1; k--) {
      const u = k / 9
      liner.push([Math.max(0.006, R * Math.sqrt(1 - u * u) - 0.002), H * u - 0.002])
    }
    liner.push([R - 0.005, -0.012])
  }
  parts.push(lathe(liner, 0, topY - H, 0, tinted(m.lampShade, '#f6f1e6'), 48))
  // bulb hanging just below the rim, held by a small black socket
  const bulbR = Math.min(0.032, R * 0.32)
  const bulbY = topY - H - bulbR * 0.35
  const bg = new THREE.SphereGeometry(bulbR, 24, 16)
  bg.translate(0, bulbY, 0)
  parts.push({ geo: metreUV(bg), mat: m.glow })
  parts.push(cyl(new THREE.Vector3(0, topY - 0.02, 0), new THREE.Vector3(0, bulbY + bulbR - 0.004, 0), 0.011, 0.011, m.blackMetal, 10))
  return mergeByMaterial(parts, 'pendant')
}

/**
 * Counter bar stool. Params: seatH (0.65), dia (0.35), seat 'fabric' | 'leather' (fabric).
 * Round padded seat on a black metal pan, four splayed black legs and a foot ring the legs
 * pierce at ankle height.
 */
export function makeBarStool(p: Params, m: FurnMats): THREE.Group {
  const seatH = num(p, 'seatH', 0.65)
  const R = Math.max(0.12, num(p, 'dia', 0.35)) / 2
  const seatMat = str(p, 'seat', 'fabric') === 'leather' ? m.leather : m.fabric
  const parts: Part[] = []
  // padded seat: flat bottom, rounded dome top
  parts.push(lathe([
    [0.008, 0], [R - 0.02, 0], [R, 0.012], [R - 0.004, 0.034], [R * 0.8, 0.05], [R * 0.45, 0.062], [0.0005, 0.062],
  ], 0, seatH - 0.062, 0, seatMat, 48))
  // metal pan the cushion sits in and the legs enter
  parts.push(cyl(new THREE.Vector3(0, seatH - 0.075, 0), new THREE.Vector3(0, seatH - 0.058, 0), R - 0.01, R - 0.01, m.blackMetal, 28))
  // four splayed legs
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * (Math.PI / 2)
    parts.push(cyl(new THREE.Vector3(Math.cos(a) * 0.1, seatH - 0.072, Math.sin(a) * 0.1), new THREE.Vector3(Math.cos(a) * 0.165, 0, Math.sin(a) * 0.165), 0.016, 0.0125, m.blackMetal, 12))
  }
  // foot ring, centred on the leg axes at that height so the legs weld into it
  const ring = new THREE.TorusGeometry(0.148, 0.0085, 12, 56)
  ring.rotateX(Math.PI / 2)
  ring.translate(0, 0.15, 0)
  parts.push({ geo: metreUV(ring), mat: m.blackMetal })
  return mergeByMaterial(parts, 'barStool')
}

=== END FILE ===