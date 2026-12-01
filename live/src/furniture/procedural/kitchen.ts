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
  tinted,
} from '../kit'
import { drawer, sinkBowl, stoneTop } from './fittings'

// ---------------------------------------------------------------------------------------------
// Kitchen: a straight base/upper run with sink, cooktop + hood, fridge column, and an island.
// All units metres, origin = footprint centre on the floor, item faces +Z.
// ---------------------------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi)

interface Segment { x0: number; x1: number }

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

/** Screen-printed cooking zones sit flat against the black glass. */
function burnerRing(x: number, y: number, z: number, r: number, mat: THREE.Material): Part {
  const g = new THREE.RingGeometry(r - 0.0014, r, 24)
  g.rotateX(-Math.PI / 2)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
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

// The compact wall hood retains the original coverage above a narrower induction surface.
function compactHoodCenter(p: Params, left: number, right: number, len: number): number {
  const base = right - left
  const sink = Math.min(0.7, base * 0.45), cook = Math.min(0.6, base * 0.4)
  const x = clamp(num(p, 'sinkAt', 0), left + sink / 2 + 0.05, right - sink / 2 - 0.05)
  const lo = left + cook / 2 + 0.05, hi = right - cook / 2 - 0.05
  const requested = clamp(num(p, 'rangeAt', len / 2 - 0.6), lo, hi)
  const clearance = (cook + sink) / 2 + 0.08
  if (Math.abs(x - requested) >= clearance) return requested
  const a = x - clearance, b = x + clearance
  if (a >= lo && (b > hi || Math.abs(a - requested) <= Math.abs(b - requested))) return a
  return b <= hi ? b : requested
}

function lightStrip(width: number, x: number, underside: number, z: number, m: FurnMats): Part[] {
  return [
    box(width - 0.08, 0.012, 0.022, x, underside - 0.004, z, m.stainless),
    box(width - 0.094, 0.003, 0.014, x, underside - 0.01, z, m.glow),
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

/** Project a narrow shaker frame in front of the cabinet's recessed center panel. */
function shakerFrame(parts: Part[], w: number, h: number, x: number, y: number, z: number, mat: THREE.Material): void {
  const rail = 0.043
  for (const side of [-1, 1]) {
    parts.push(box(w, rail, 0.009, x, y + side * (h - rail) / 2, z, mat))
    parts.push(box(rail, h - rail * 2, 0.009, x + side * (w - rail) / 2, y, z, mat))
  }
}

export function makeKitchenRun(p: Params, m: FurnMats): THREE.Group {
  const len = Math.max(1.2, num(p, 'len', 3.6))
  const depth = Math.max(0.5, num(p, 'depth', 0.64))
  const backsplashH = Math.max(0, num(p, 'backsplashH', 0.55))
  const uppers = str(p, 'uppers', 'shelves')
  const hasFridge = bool(p, 'fridge', true)
  const hasRange = bool(p, 'range', true)
  const hasHood = hasRange && bool(p, 'hood', true)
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

  // Keep a usable landing strip between the sink and cooking zone even in a kitchenette.
  const sinkD = Math.min(0.42, depth - 0.2)
  const sinkW = Math.min(0.64, baseLen * (hasRange ? 0.38 : 0.55))
  const cookW = Math.min(0.6, baseLen * 0.43), cookD = Math.min(0.49, depth - 0.13), cookZ = 0.025
  const separation = (sinkW + cookW) / 2 + 0.045
  const edge = Math.min(0.045, baseLen * 0.05)
  const sinkFirst = num(p, 'sinkAt', 0) < num(p, 'rangeAt', len / 2 - 0.6)
  const sinkLo = baseX0 + sinkW / 2 + edge, sinkHi = baseX1 - sinkW / 2 - edge
  const cookLo = baseX0 + cookW / 2 + edge, cookHi = baseX1 - cookW / 2 - edge
  const sinkX = clamp(num(p, 'sinkAt', 0), hasRange && !sinkFirst ? cookLo + separation : sinkLo,
    hasRange && sinkFirst ? cookHi - separation : sinkHi)
  const rangeX = clamp(num(p, 'rangeAt', len / 2 - 0.6),
    sinkFirst ? sinkX + separation : cookLo, sinkFirst ? cookHi : sinkX - separation)

  // base cabinet carcass (open topped: the counter closes it) + recessed toe kick
  const carcD = carcFrontZ - backZ, carcCz = (backZ + carcFrontZ) / 2, carcH = counterY0 - toeH
  parts.push(box(baseLen, boardT, carcD, runCx, toeH + boardT / 2, carcCz, m.cabinet))
  parts.push(box(baseLen, carcH, 0.012, runCx, toeH + carcH / 2, backZ + 0.006, m.cabinet))
  parts.push(box(boardT, carcH, carcD, baseX0 + boardT / 2, toeH + carcH / 2, carcCz, m.cabinet))
  parts.push(box(boardT, carcH, carcD, baseX1 - boardT / 2, toeH + carcH / 2, carcCz, m.cabinet))
  parts.push(box(baseLen - 2 * boardT, 0.08, 0.06, runCx, counterY0 - 0.04, carcFrontZ - 0.03, m.cabinet)) // front top rail
  const toeFrontZ = frontZ - 0.06
  parts.push(box(baseLen, toeH, toeFrontZ - backZ, runCx, toeH / 2, (backZ + toeFrontZ) / 2, m.blackMetal))

  const fy0 = toeH + 0.004, fy1 = counterY0 - 0.004
  const ovenW = cookW
  const ovenLeft = rangeX - ovenW / 2, ovenRight = rangeX + ovenW / 2
  const bays: Segment[] = hasRange ? [{ x0: baseX0, x1: ovenLeft }, { x0: ovenRight, x1: baseX1 }] : [{ x0: baseX0, x1: baseX1 }]
  // A panel-ready dishwasher needs a full adjacent bay clear of the sink trap and oven housing.
  const dw = 0.6
  const dishwasher = hasRange && [sinkX + sinkW / 2 + 0.015 + dw / 2, sinkX - sinkW / 2 - 0.015 - dw / 2]
    .find(x => bays.some(bay => x - dw / 2 >= bay.x0 + 0.16 && x + dw / 2 <= bay.x1 - 0.16))
  if (typeof dishwasher === 'number') {
    const bay = bays.findIndex(({ x0, x1 }) => dishwasher > x0 && dishwasher < x1)
    const { x0, x1 } = bays[bay]
    bays.splice(bay, 1, { x0, x1: dishwasher - dw / 2 }, { x0: dishwasher + dw / 2, x1 })
    parts.push(rbox(dw - 0.007, fy1 - fy0 - 0.024, panelT, 0.0025, dishwasher, (fy0 + fy1 - 0.024) / 2, frontZ - panelT / 2, m.cabinet))
    parts.push(box(dw - 0.01, 0.021, 0.012, dishwasher, fy1 - 0.012, frontZ - 0.012, m.blackMetal))
    parts.push(rbox(dw - 0.028, 0.005, 0.012, 0.0015, dishwasher, fy1 - 0.003, frontZ - 0.006, m.stainless))
  }
  for (const { x0, x1 } of bays) {
    const count = Math.max(1, Math.round((x1 - x0) / 0.54))
    const pitch = (x1 - x0) / count
    for (let i = 0; i < count; i++) {
      const width = pitch - gap
      const x = x0 + (i + 0.5) * pitch
      if (width < 0.17) {
        parts.push(p.easedEdges
          ? rbox(width, fy1 - fy0, panelT, 0.0025, x, (fy0 + fy1) / 2, frontZ - panelT / 2, m.cabinet)
          : box(width, fy1 - fy0, panelT, x, (fy0 + fy1) / 2, frontZ - panelT / 2, m.cabinet))
      } else if (Math.abs(x - sinkX) < (width + sinkW) / 2) {
        parts.push(rbox(width, fy1 - fy0, panelT, 0.0025, x, (fy0 + fy1) / 2, frontZ - panelT / 2, m.cabinet))
        if (p.doors === 'shaker') shakerFrame(parts, width, fy1 - fy0, x, (fy0 + fy1) / 2, frontZ + 0.003, m.cabinet)
        parts.push(...barPull(x, fy1 - 0.048, frontZ, Math.min(0.24, width - 0.07), m.brass))
      } else {
        const line = fy1 - 0.24
        drawer(parts, width, line, fy1, x, frontZ, m.cabinet, m.brass, m.blackMetal)
        drawer(parts, width, fy0, line - gap, x, frontZ, m.cabinet, m.brass, m.blackMetal)
        if (p.doors === 'shaker') {
          shakerFrame(parts, width, fy1 - line, x, (fy1 + line) / 2, frontZ + 0.003, m.cabinet)
          shakerFrame(parts, width, line - gap - fy0, x, (line - gap + fy0) / 2, frontZ + 0.003, m.cabinet)
        }
      }
    }
  }

  const sink = { x: sinkX, z: 0, width: sinkW, depth: sinkD, radius: 0.04 }
  parts.push(stoneTop({ x: runCx, z: 0, width: baseLen, depth, radius: 0.007 }, counterTop, counterT, [sink], m.counter, p.easedEdges ? 0.0045 : undefined))
  parts.push(...sinkBowl(sink, counterY0, 0.195, m.stainless, m.chrome, m.blackMetal))
  parts.push(...faucet(sinkX, -sinkD / 2 - 0.055, counterTop, m, 0.27, 1))

  const hoodMat = p.hood === 'coastal' ? tinted(m.plaster ?? m.ceramic, '#f6f0e3')
    : p.hood === 'curved' ? tinted(m.plaster ?? m.ceramic, '#dfcbb3')
      : p.hood === 'plaster' ? tinted(m.plaster ?? m.ceramic, '#e3dbce') : m.cabinet
  const hoodX = baseLen < 1.65 ? compactHoodCenter(p, baseX0, baseX1, len)
    : clamp(rangeX, baseX0 + 0.45, baseX1 - 0.45)
  if (hasRange) {
    const glass = tinted(m.porcelain, '#161819')
    const controls = tinted(m.porcelain, '#282a2b')
    const markings = tinted(m.porcelain, '#8d8980')
    const cookY = counterTop + 0.0035
    parts.push(rbox(cookW, 0.005, cookD, 0.002, rangeX, cookY - 0.0025, cookZ, glass))
    const pairs = cookW >= 0.48 ? [-1, 1] : [0]
    for (const x of pairs) {
      for (const z of [-1, 1]) {
        const r = Math.min(cookW * 0.16, 0.087) * (x === z ? 1 : 0.84)
        parts.push(burnerRing(rangeX + x * cookW * 0.23, cookY + 0.0002, cookZ + z * cookD * 0.22, r, markings))
      }
    }
    for (let i = -2; i <= 2; i++) {
      parts.push(box(0.012, 0.0003, 0.0025, rangeX + i * 0.022, cookY + 0.0002, cookZ + cookD / 2 - 0.025, markings))
    }

    // Flush built-in wall oven, mounted under the induction surface.
    const ovenFace = frontZ - 0.002
    parts.push(rbox(ovenW - 0.005, 0.65, 0.032, 0.003, rangeX, fy1 - 0.346, ovenFace - 0.016, m.blackMetal))
    parts.push(rbox(ovenW - 0.022, 0.45, 0.009, 0.003, rangeX, fy1 - 0.366, ovenFace + 0.004, glass))
    parts.push(rbox(ovenW - 0.10, 0.31, 0.001, 0.0004, rangeX, fy1 - 0.373, ovenFace + 0.009, controls))
    parts.push(rbox(ovenW - 0.037, 0.069, 0.012, 0.002, rangeX, fy1 - 0.068, ovenFace + 0.004, glass))
    parts.push(box(0.042, 0.007, 0.001, rangeX, fy1 - 0.068, ovenFace + 0.0102, markings))
    for (const side of [-1, 1]) {
      const x = rangeX + side * ovenW * 0.35
      parts.push(cyl(new THREE.Vector3(x, fy1 - 0.068, ovenFace + 0.01),
        new THREE.Vector3(x, fy1 - 0.068, ovenFace + 0.024), 0.014, 0.014, m.stainless, 14))
    }
    parts.push(...barPull(rangeX, fy1 - 0.159, ovenFace + 0.001, ovenW - 0.075, m.stainless))
  }

  if (hasHood) {
    // Tapered millwork hood with a real inset liner, baffles and task light.
    const hoodD = Math.min(0.5, depth - 0.06), hz = backZ + hoodD / 2
    const hoodW = 0.9
    const boxed = p.hood === 'ash-box'
    const stepped = p.hood === 'walnut-step' || p.hood === 'coastal'
    const curved = p.hood === 'curved'
    const capDepth = boxed ? hoodD - 0.055 : Math.max(0.24, hoodD - 0.18)
    const capW = boxed ? hoodW - 0.085 : Math.min(0.46, hoodW - 0.1)
    parts.push(rbox(hoodW, 0.05, hoodD, 0.0035, hoodX, 1.575, hz, hoodMat))
    if (boxed) {
      parts.push(rbox(capW, 0.72, capDepth, 0.012, hoodX, 1.94, hz, hoodMat))
    } else if (stepped) {
      parts.push(rbox(hoodW - 0.025, 0.205, hoodD - 0.026, 0.015, hoodX, 1.70, hz, hoodMat))
      parts.push(rbox(capW, 0.52, capDepth, 0.014, hoodX, 2.04, hz - 0.002, hoodMat))
      const lip = p.hood === 'walnut-step' ? m.brass : hoodMat
      parts.push(rbox(hoodW - 0.014, 0.021, hoodD - 0.014, 0.004, hoodX, 1.80, hz, lip))
    } else if (curved) {
      parts.push(rbox(hoodW - 0.012, 0.40, hoodD - 0.012, 0.105, hoodX, 1.78, hz, hoodMat))
      parts.push(frustum(hoodW - 0.077, hoodD - 0.076, capW, capDepth, 1.865, 2.3, hoodX, hz, hoodMat))
    } else parts.push(frustum(hoodW - 0.012, hoodD - 0.012, capW, capDepth, 1.594, 2.3, hoodX, hz, hoodMat))
    parts.push(box(hoodW - 0.11, 0.007, hoodD - 0.085, hoodX, 1.547, hz, m.stainless))
    const filterW = (hoodW - 0.16) / 2
    for (const side of [-1, 1]) {
      const x = hoodX + side * (filterW + 0.012) / 2
      parts.push(box(filterW, 0.004, hoodD - 0.16, x, 1.542, hz - 0.025, m.blackMetal))
      for (let row = -4; row <= 4; row++) {
        parts.push(box(filterW - 0.014, 0.002, 0.003, x, 1.54, hz + row * (hoodD - 0.17) / 10 - 0.025, m.stainless))
      }
    }
    parts.push(box(hoodW - 0.18, 0.006, 0.014, hoodX, 1.543, hz + hoodD / 2 - 0.063, m.glow))
    chimney = { x: hoodX, z: hz, width: capW, depth: capDepth, bottom: 2.299 }
  }

  if (backsplashH > 0.02) parts.push(box(baseLen, backsplashH, 0.014, runCx, counterTop + backsplashH / 2,
    backZ + 0.007, p.backsplash === 'limestone' ? m.counter : m.tile))

  // Uppers split around the hood, each side only when wide enough.
  const segs: Segment[] = []
  if (hasHood) {
    const cand: Segment[] = [
      { x0: baseX0 + 0.02, x1: Math.min(hoodX - 0.47, baseX1 - 0.02) },
      { x0: Math.max(hoodX + 0.47, baseX0 + 0.02), x1: baseX1 - 0.02 },
    ]
    for (const s of cand) if (s.x1 - s.x0 >= 0.3) segs.push(s)
  } else if (baseX1 - 0.02 - (baseX0 + 0.02) >= 0.3) {
    segs.push({ x0: baseX0 + 0.02, x1: baseX1 - 0.02 })
  }
  if (uppers === 'cabinets' && segs.length) chimney = undefined

  if (uppers === 'shelves') {
    // open shelves with a run of ceramics: bowls on the lower, jars on the upper
    for (const sy of [1.45, 1.85]) {
      for (const s of segs) {
        const w = s.x1 - s.x0
        parts.push(rbox(w, 0.04, 0.26, 0.004, (s.x0 + s.x1) / 2, sy, backZ + 0.13, m.wood))
        if (sy < 1.6) parts.push(...lightStrip(w, (s.x0 + s.x1) / 2, sy - 0.02, backZ + 0.18, m))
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
      parts.push(...lightStrip(w, (s.x0 + s.x1) / 2, 1.45, backZ + 0.25, m))
      const nd = Math.max(1, Math.round(w / 0.5))
      for (let i = 0; i < nd; i++) {
        const dw = w / nd, dx = s.x0 + (i + 0.5) * dw
        const door = rbox(dw - gap, upH - 2 * gap, panelT, 0.0025, dx, upCy, backZ + 0.33 + panelT / 2, m.cabinet)
        parts.push(p.veneer ? cutVeneer(door, i + Math.round(s.x0 * 31), 0.60) : door)
        parts.push(...barPull(dx, 1.5, backZ + 0.35, Math.min(0.22, dw - 0.1), m.brass))
      }
    }
  }

  if (hasFridge) parts.push(...fridgeParts(baseX1, len / 2, depth, m, p.veneer === true))

  const run = mergeByMaterial(parts, 'kitchen-run')
  run.userData.chimney = chimney && { ...chimney, material: hoodMat }
  run.userData.counterHeight = counterTop
  run.userData.sinkFixture = {
    center: [sinkX, 0], width: sinkW, depth: sinkD,
    mount: [sinkX, counterTop, -sinkD / 2 - 0.055], spout: [sinkX, -sinkD / 2 + 0.215],
  }
  if (chimney) run.userData.rangeHood = { rangeX, rangeZ: cookZ, hoodX, hoodZ: chimney.z,
    width: 0.9, depth: Math.min(0.5, depth - 0.06), clearance: 1.55 - counterTop }
  return run
}

/** Vary veneer cuts per panel and stretch the tall grain across a single sheet. */
function cutVeneer(part: Part, seed: number, verticalScale: number): Part {
  const uv = part.geo.getAttribute('uv')
  const flip = seed % 2 ? -1 : 1
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * flip + Math.sin(seed * 17.7) * 0.33,
      uv.getY(i) * verticalScale + Math.cos(seed * 11.3) * 0.36)
  }
  return part
}

/** Panel-ready fridge used at the end of a run or as a separate tall cabinet. */
function fridgeParts(x0: number, x1: number, depth: number, m: FurnMats, veneer = false): Part[] {
  const parts: Part[] = []
  const fw = x1 - x0, fcx = (x0 + x1) / 2
  const toeH = 0.1, backZ = -depth / 2, frontZ = depth / 2 - 0.02, panelT = 0.02, gap = 0.003
  const carcFrontZ = frontZ - panelT, carcD = carcFrontZ - backZ, carcCz = (backZ + carcFrontZ) / 2
  const toeFrontZ = frontZ - 0.06
  parts.push(box(fw, toeH, toeFrontZ - backZ, fcx, toeH / 2, (backZ + toeFrontZ) / 2, m.blackMetal))
  parts.push(box(fw, 2.3 - toeH, carcD, fcx, (toeH + 2.3) / 2, carcCz, m.cabinet))
  const doorZ = frontZ - panelT / 2
  for (const [a, b] of [[0.103, 0.7], [0.706, 2.2], [2.206, 2.294]] as Array<[number, number]>) {
    const door = rbox(fw - gap, b - a, panelT, 0.0025, fcx, (a + b) / 2, doorZ, m.cabinet)
    parts.push(veneer ? cutVeneer(door, 11, 0.35) : door)
  }
  // Dark recessed gaskets sit behind the 6 mm door reveals.
  for (const y of [0.703, 2.203]) {
    parts.push(box(fw - gap, 0.008, 0.004, fcx, y, carcFrontZ + 0.003, m.blackMetal))
  }
  const pullX = x0 + Math.min(0.15, fw * 0.24)
  parts.push(...barPull(pullX, 1.33, frontZ + 0.006, 0.58, m.brass, true))
  parts.push(...barPull(pullX, 0.42, frontZ + 0.006, 0.32, m.brass, true))
  return parts
}

export function makeFridge(p: Params, m: FurnMats): THREE.Group {
  const w = Math.max(0.58, num(p, 'w', 0.92))
  return mergeByMaterial(fridgeParts(-w / 2, w / 2, Math.max(0.5, num(p, 'depth', 0.64)), m), 'fridge')
}

/** Mill a continuous profile so the grooves and their faces unwrap together. */
function milledFascia(w: number, h: number, x: number, y: number, z: number, mat: THREE.Material, horizontal: boolean): Part {
  const span = horizontal ? h : w
  const height = horizontal ? w : h
  const count = horizontal ? 6 : Math.max(2, Math.round(span / 0.039))
  const pitch = span / count
  const offsets = horizontal ? [0, 0.012, 0.06, 0.94, 0.988] : [0, 0.10, 0.29, 0.71, 0.90]
  const depths = horizontal ? [0.016, 0.016, 0.022, 0.022, 0.016] : [0.001, 0.001, 0.011, 0.011, 0.001]
  const positions: number[] = [], indices: number[] = []
  const section = (u: number, depth: number) => {
    const i = positions.length / 3
    positions.push(u, -height / 2, depth, u, height / 2, depth)
    if (i) indices.push(i - 2, i, i - 1, i, i + 1, i - 1)
  }
  for (let course = 0; course < count; course++) {
    offsets.forEach((offset, i) => section((course + offset) * pitch - span / 2, depths[i]))
  }
  section(span / 2, depths[0])
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  if (horizontal) geo.rotateZ(Math.PI / 2)
  geo.translate(x, y, z)
  return { geo: metreUV(geo), mat }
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
  const toeH = 0.1, panelT = 0.02, wfT = 0.04, boardT = 0.018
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

  // Deep slab drawers and a narrow top bank with a projecting edge pull.
  const bays = Math.max(2, Math.min(4, seats))
  const bayW = bodyW / bays
  const fy0 = toeH + 0.003, fy1 = counterY0 - 0.003
  const split = fy1 - (fy1 - fy0) * 0.35
  for (let i = 0; i < bays; i++) {
    const bw = bayW - 0.005
    const x = bodyX0 + (i + 0.5) * bayW
    parts.push(rbox(bw, fy1 - split, panelT, 0.0025, x, (fy1 + split) / 2, zFace + panelT / 2, m.cabinet))
    parts.push(...barPull(x, fy1 - 0.04, zFace, Math.min(0.28, bw - 0.08), m.brass, false, -1))
    drawer(parts, bw, fy0, split - 0.005, x, zFace, m.cabinet, m.brass, m.blackMetal, -1)
  }

  const face = str(p, 'fascia', 'reeded')
  const timber = p.woodBase ? m.wood : m.cabinet
  const faceH = counterY0 - toeH, faceY = (counterY0 + toeH) / 2
  if (face === 'slab' || face === 'walnut') {
    for (let i = 0; i < bays; i++) {
      const x = bodyX0 + (i + 0.5) * bayW
      parts.push(cutVeneer(rbox(bayW - 0.004, faceH, 0.027, 0.004, x, faceY, zBody + 0.013, timber), i + 2, 0.72))
      if (face === 'walnut') parts.push(...barPull(x, counterY0 - 0.087, zBody + 0.023, 0.37, m.brass))
    }
  } else if (p.easedEdges && waterfall && (face === 'reeded' || face === 'shiplap')) {
    parts.push(milledFascia(bodyW, faceH, bodyCx, faceY, zBody, timber, face === 'shiplap'))
  } else if (face === 'shiplap') {
    const courses = 6
    for (let i = 0; i < courses; i++) parts.push(rbox(bodyW - 0.004, faceH / courses - 0.004, 0.023, 0.002,
      bodyCx, toeH + (i + 0.5) * faceH / courses, zBody + 0.011, timber))
  } else if (face === 'plaster') {
    parts.push(rbox(bodyW, faceH, 0.14, 0.055, bodyCx, faceY, zBody - 0.015, m.plaster ?? m.ceramic))
  } else {
    const nb = Math.max(2, Math.round(bodyW / 0.039))
    const pitch = bodyW / nb
    for (let i = 0; i < nb; i++) {
      const x = bodyX0 + (i + 0.5) * pitch
      parts.push(box(pitch * 0.65, faceH, 0.012, x, faceY, zBody + 0.006, timber))
    }
  }

  const sink = { x: 0, z: -0.085, width: Math.min(0.46, len * 0.22), depth: 0.34, radius: 0.042 }
  parts.push(stoneTop({ x: 0, z: 0, width: len, depth, radius: 0.007 }, H, counterT, hasSink ? [sink] : [], m.counter, p.easedEdges ? 0.0045 : undefined))
  if (hasSink) {
    parts.push(...sinkBowl(sink, counterY0, 0.18, m.stainless, m.chrome, m.blackMetal))
    parts.push(...faucet(0, sink.z + sink.depth / 2 + 0.06, H, m, 0.23, -1))
  }

  // Unfold the stone UV from the top onto each end so the veins carry across the miter.
  if (waterfall) {
    for (const side of [-1, 1]) {
      const end = rbox(wfT, counterY0, depth, 0.003, side * (len / 2 - wfT / 2), counterY0 / 2, 0, m.counter)
      const pos = end.geo.getAttribute('position'), normal = end.geo.getAttribute('normal'), uv = end.geo.getAttribute('uv')
      for (let i = 0; i < pos.count; i += 3) {
        if (side * (normal.getX(i) + normal.getX(i + 1) + normal.getX(i + 2)) < 1.5) continue
        for (let k = i; k < i + 3; k++) uv.setXY(k, side * (len / 2 + H - pos.getY(k)), pos.getZ(k))
      }
      parts.push(end)
    }
  }

  const island = mergeByMaterial(parts, 'kitchen-island')
  island.userData.counterHeight = H
  island.userData.baseFootprint = { minX: bodyX0, maxX: bodyX1, minZ: bodyZ0, maxZ: zBody + 0.026 }
  if (hasSink) island.userData.sinkFixture = {
    center: [sink.x, sink.z], width: sink.width, depth: sink.depth,
    mount: [0, H, sink.z + sink.depth / 2 + 0.06], spout: [0, sink.z + sink.depth / 2 - 0.17],
  }
  return island
}
