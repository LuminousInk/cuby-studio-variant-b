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
  let chimney: { x: number; z: number; width: number; depth: number; bottom: number } | undefined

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
    const capDepth = Math.max(0.24, hoodD - 0.18)
    parts.push(rbox(0.9, 0.05, hoodD, 0.006, rangeX, 1.575, hz, m.cabinet))
    parts.push(frustum(0.888, hoodD - 0.012, 0.46, capDepth, 1.594, 2.3, rangeX, hz, m.cabinet))
    if (uppers !== 'cabinets') chimney = { x: rangeX, z: hz, width: 0.46, depth: capDepth, bottom: 2.299 }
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
    // Dark recessed gaskets sit behind the 6 mm door reveals.
    for (const y of [0.703, 2.203]) {
      parts.push(box(fw - gap, 0.008, 0.004, fcx, y, carcFrontZ + 0.003, m.blackMetal))
    }
    const pullX = baseX1 + Math.min(0.15, fw * 0.24)
    parts.push(...barPull(pullX, 1.33, frontZ + 0.006, 0.58, m.brass, true))
    parts.push(...barPull(pullX, 0.42, frontZ + 0.006, 0.32, m.brass, true))
  }

  const run = mergeByMaterial(parts, 'kitchen-run')
  run.userData.chimney = chimney
  return run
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
