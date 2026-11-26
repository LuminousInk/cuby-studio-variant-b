# furn-c iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":17281,"output_tokens":38576,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.02573775,"allowance":0.01544265,"tokens":{"input":17281,"output":38576,"reasoning":28197,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/bed.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  box,
  cushion,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  str,
} from '../kit'

interface SizeSpec {
  w: number
  l: number
}

const SIZES: Record<string, SizeSpec> = {
  queen: { w: 1.6, l: 2.03 },
  king: { w: 1.93, l: 2.03 },
  twin: { w: 0.99, l: 1.91 },
}

const FOLD_R = 0.035 // radius of the roll where the cloth turns down over the mattress edge
const SKIRT_SEGS = 8
const FOLD_SEGS = 6
const TURNED = 0.3 // length of the folded-back band at the head end

/** deterministic cheap 2D value-ish noise from sin/cos, amplitude in metres */
function wave(u: number, v: number): number {
  return (
    0.006 * Math.sin(u * 6.1 + 0.7) * Math.cos(v * 3.7 - 0.4) +
    0.004 * Math.sin(u * 13.3 - v * 5.1) +
    0.003 * Math.cos(u * 3.1 + v * 9.4 + 1.3)
  )
}

/**
 * U-shaped cross-section of a draped sheet: hanging skirt, rounded fold, flat top, then
 * mirrored down the other side. Sampled across the bed (x); `drapeLayer` sweeps it along z.
 */
function drapeOutline(
  halfW: number,
  topY: number,
  skirtDepth: number,
  skirtFlare: number,
  topSegs: number,
): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < SKIRT_SEGS; i++) {
    const t = i / SKIRT_SEGS
    out.push({ x: -halfW - skirtFlare * t, y: topY - skirtDepth * (1 - t) })
  }
  const fold = (side: number): void => {
    for (let i = 0; i <= FOLD_SEGS; i++) {
      const a = (i / FOLD_SEGS) * (Math.PI / 2)
      out.push({ x: side * (halfW - Math.sin(a) * FOLD_R), y: topY - FOLD_R + Math.cos(a) * FOLD_R })
    }
  }
  fold(-1)
  for (let i = 1; i < topSegs; i++) out.push({ x: -halfW + (i / topSegs) * halfW * 2, y: topY })
  fold(1)
  for (let i = 0; i < SKIRT_SEGS; i++) {
    const t = 1 - i / SKIRT_SEGS
    out.push({ x: halfW + skirtFlare * t, y: topY - skirtDepth * (1 - t) })
  }
  return out
}

/**
 * One draped sheet as a triangle soup. The band under the head end is folded back (a lowered
 * surface with a rolled lip); the hanging skirt sways twice as hard as the flat top.
 */
function drapeLayer(
  frameW: number,
  zStart: number,
  zEnd: number,
  topY: number,
  skirtDepth: number,
  skirtFlare: number,
  segU: number,
  segV: number,
  flip: boolean,
): Float32Array {
  const halfW = frameW / 2
  const outline = drapeOutline(halfW, topY, skirtDepth, skirtFlare, Math.max(6, Math.floor(segU / 4)))
  const nc = outline.length
  const rows = segV + 1
  const spanZ = zEnd - zStart
  const lipZ = zStart + TURNED
  const grid = new Float32Array(nc * rows * 3)

  for (let r = 0; r < rows; r++) {
    const v = r / segV
    const z = zStart + v * spanZ
    const bandLift = (1 - THREE.MathUtils.clamp((z - zStart) / TURNED, 0, 1)) * 0.012
    const lip = Math.exp(-Math.pow((z - lipZ) / 0.03, 2)) * 0.018
    for (let c = 0; c < nc; c++) {
      const p = outline[c]
      const u = (p.x + halfW) / frameW
      const skirt = p.y < topY - 0.001
      const w = wave(u, v) * (skirt ? 1.6 : 1)
      const flare = skirt ? (topY - p.y) / Math.max(0.001, skirtDepth) : 0
      const o = (r * nc + c) * 3
      grid[o] = p.x + Math.sign(p.x || 1) * flare * 0.018 * Math.sin(v * 9.1 + u * 4.3)
      grid[o + 1] = p.y + bandLift + lip + (skirt ? 0 : w)
      grid[o + 2] = z + (skirt ? w * 0.6 : 0) + (v > 0.985 ? -0.01 : 0)
    }
  }

  const tris = new Float32Array((rows - 1) * (nc - 1) * 18)
  let o = 0
  const emit = (i: number): void => {
    tris[o++] = grid[i * 3]
    tris[o++] = grid[i * 3 + 1]
    tris[o++] = grid[i * 3 + 2]
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c
      const b = a + 1
      const d = a + nc
      const e = d + 1
      // flip reverses the winding so the lining of a shell faces into the blanket
      const order = flip ? [a, b, d, b, e, d] : [a, d, b, b, d, e]
      for (const i of order) emit(i)
    }
  }
  return tris
}

function drapeGeo(positions: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return metreUV(g)
}

/** closed (doubled) shell so a draped surface reads as a thick blanket */
function drapedShell(
  frameW: number,
  zStart: number,
  zEnd: number,
  topY: number,
  skirtDepth: number,
  skirtFlare: number,
  segU: number,
  segV: number,
  thickness: number,
): THREE.BufferGeometry {
  const outer = drapeLayer(frameW, zStart, zEnd, topY, skirtDepth, skirtFlare, segU, segV, false)
  const inner = drapeLayer(frameW, zStart, zEnd, topY - thickness, skirtDepth - thickness, skirtFlare, segU, segV, true)
  const pos = new Float32Array(outer.length + inner.length)
  pos.set(outer)
  pos.set(inner, outer.length)
  return drapeGeo(pos)
}

/**
 * Bed: platform frame, headboard at -Z, mattress, draped duvet, pillows and throw.
 *
 * Params:
 *   size:  'queen' | 'king' | 'twin'  (default 'queen')
 *   style: 'upholstered' | 'wood'     (default 'upholstered')
 *   headH: total headboard height above the floor (default 1.15)
 *   throw: include a folded throw across the foot (default true)
 */
export function makeBed(p: Params, m: FurnMats): THREE.Group {
  const sizeKey = str(p, 'size', 'queen')
  const spec = SIZES[sizeKey] ?? SIZES.queen
  const style = str(p, 'style', 'upholstered')
  const headH = num(p, 'headH', 1.15)
  const withThrow = bool(p, 'throw', true)
  const isTwin = sizeKey === 'twin'
  const matFrame = style === 'wood' ? m.wood : m.fabric

  const mattressW = spec.w
  const mattressL = spec.l
  const frameW = mattressW + 0.16
  const frameL = mattressL + 0.12
  const platformH = 0.3
  const mattressH = 0.24
  const parts: Part[] = []

  // ---- legs (short, inset, plus a centre support) -----------------------------------------
  const legH = 0.055
  const legR = 0.026
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(legR * 2, legH, legR * 2, 0.006, sx * (frameW / 2 - 0.09), legH / 2, sz * (frameL / 2 - 0.09), matFrame))
    }
  }
  parts.push(rbox(legR * 2, legH, legR * 2, 0.006, 0, legH / 2, 0, m.wood))

  // ---- platform: recessed lower body under a flush upper slab (5 cm shadow reveal) -------
  const reveal = 0.05
  const lowerH = platformH - legH - reveal
  parts.push(rbox(frameW - 0.024, lowerH, frameL - 0.024, 0.012, 0, legH + lowerH / 2, 0, matFrame))
  parts.push(rbox(frameW, reveal, frameL, 0.01, 0, platformH - reveal / 2, 0, matFrame))
  // clean surface for the mattress, 1 mm proud of the slab to avoid z-fighting
  parts.push(box(frameW - 0.004, 0.004, frameL - 0.004, 0, platformH + 0.002, 0, matFrame))

  // ---- headboard --------------------------------------------------------------------------
  const headT = 0.09
  const headZ = -frameL / 2 - headT / 2 + 0.002 // just behind the frame, tiny overlap
  const headBottom = Math.max(0, legH - 0.02)
  const headHeight = Math.max(headH, platformH + 0.35) - headBottom

  if (style === 'wood') {
    parts.push(rbox(frameW, headHeight, headT, 0.012, 0, headBottom + headHeight / 2, headZ, m.wood))
    // shadow gap where the slab meets the frame
    parts.push(box(frameW - 0.02, 0.006, 0.004, 0, headBottom + 0.004, headZ + headT / 2 + 0.001, m.woodDark))
  } else {
    const backT = 0.045
    const cushionT = headT - backT
    parts.push(rbox(frameW, headHeight, backT, 0.008, 0, headBottom + headHeight / 2, headZ - headT / 2 + backT / 2, m.fabric))
    const channels = 3
    const gap = 0.004
    const chW = (frameW - gap * (channels - 1)) / channels
    const chH = headHeight - 0.06
    const chY = headBottom + chH / 2 + 0.03
    const chZ = headZ - headT / 2 + backT + cushionT / 2 + 0.001
    for (let i = 0; i < channels; i++) {
      parts.push(cushion(chW, cushionT, chH, -frameW / 2 + chW / 2 + i * (chW + gap), chY, chZ, m.fabric, 0.12))
    }
    // rail under the channels so they don't float above the frame
    parts.push(rbox(frameW, 0.03, cushionT + backT, 0.006, 0, headBottom + 0.015, chZ - cushionT / 2 - backT / 2 + 0.002, m.fabric))
  }

  // ---- mattress ---------------------------------------------------------------------------
  const mattTop = platformH + mattressH
  parts.push(cushion(mattressW, mattressH, mattressL, 0, platformH + mattressH / 2, 0, m.mattress, 0.08))

  // ---- duvet: covers the mattress from 0.35 m below the headboard to the foot -------------
  const duvetStartZ = -frameL / 2 + 0.35
  const duvetEndZ = frameL / 2 - 0.012
  const duvetTop = mattTop + 0.022
  const skirtDepth = 0.22
  const duvetW = mattressW + 0.02
  const extraMeshes: THREE.Mesh[] = []

  const duvet = new THREE.Mesh(drapedShell(duvetW, duvetStartZ, duvetEndZ, duvetTop, skirtDepth, 0.028, 30, 48, 0.02), m.linen)
  duvet.name = 'duvet'
  extraMeshes.push(duvet)

  const footFlap = new THREE.Mesh(drapeGeo(drapeLayer(duvetW - 0.02, duvetEndZ - 0.006, duvetEndZ + 0.02, duvetTop, skirtDepth, 0.02, 20, 8, false)), m.linen)
  extraMeshes.push(footFlap)

  // ---- pillows ----------------------------------------------------------------------------
  const headFrontZ = headZ + headT / 2
  const shamSize = 0.65
  const shamT = 0.14
  const shamCount = isTwin ? 1 : 2
  const shamY = mattTop + shamSize / 2 - 0.06
  const shamZ = headFrontZ + shamT / 2 - 0.02
  for (let i = 0; i < shamCount; i++) {
    const x = shamCount === 1 ? 0 : (i === 0 ? -1 : 1) * (mattressW / 4 - 0.01)
    parts.push(cushion(shamSize, shamSize, shamT, x, shamY, shamZ, m.linen, 0.14, 0))
  }

  const pillowW = isTwin ? 0.62 : mattressW > 1.75 ? 0.72 : 0.66
  const pillowH = 0.17
  const pillowD = 0.46
  const sleepCount = isTwin ? 1 : 2
  for (let i = 0; i < sleepCount; i++) {
    const x = sleepCount === 1 ? 0 : (i === 0 ? -1 : 1) * (mattressW / 4 - 0.005)
    const c = cushion(pillowW, pillowH, pillowD, 0, 0, 0, m.linen, 0.2)
    c.geo.rotateX(THREE.MathUtils.degToRad(-15))
    c.geo.translate(x, mattTop + pillowH / 2 + 0.012, shamZ + shamT / 2 + pillowD / 2 - 0.02)
    parts.push(c)
  }

  // lumbar pillow in accent fabric, front and centre
  const lumH = 0.24
  const lum = cushion(isTwin ? 0.4 : 0.5, lumH, 0.16, 0, 0, 0, m.fabricAccent, 0.16)
  lum.geo.rotateX(THREE.MathUtils.degToRad(-8))
  lum.geo.translate(0, mattTop + lumH / 2 + 0.02, shamZ + shamT / 2 + pillowD - 0.05)
  parts.push(lum)

  // ---- throw ------------------------------------------------------------------------------
  if (withThrow) {
    const throwDepth = 0.55
    const throwZ = duvetEndZ - throwDepth / 2 - 0.01
    const throwTop = duvetTop + 0.034
    const throwMesh = new THREE.Mesh(
      drapedShell(duvetW + 0.05, throwZ - throwDepth / 2, throwZ + throwDepth / 2, throwTop, 0.26, 0.026, 22, 20, 0.022),
      m.fabricAccent,
    )
    throwMesh.name = 'throw'
    extraMeshes.push(throwMesh)
    // two soft fold ridges across the throw
    for (let i = 0; i < 2; i++) {
      parts.push(rbox(duvetW - 0.02, 0.02, 0.05, 0.01, 0, throwTop + 0.006, throwZ - throwDepth / 4 + i * (throwDepth / 3), m.fabricAccent))
    }
  }

  const group = mergeByMaterial(parts, 'bed')
  for (const mesh of extraMeshes) {
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}
=== END FILE ===

=== FILE: src/furniture/procedural/outdoor.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  box,
  cushion,
  cyl,
  lathe,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  tinted,
  tube,
} from '../kit'

/** deterministic PRNG (mulberry32) so plants are stable across reloads */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedOf(seed: number, salt: number): number {
  return (Math.floor(seed) * 0x9e3779b1 + salt) >>> 0
}

const TEAK_COLOR = '#c89b6d'

/** evenly spaced slat centres filling `total` with fixed-width slats and shadow gaps */
function slatCentres(total: number, slatW: number, gap: number): number[] {
  const n = Math.max(1, Math.floor((total + gap) / (slatW + gap)))
  const span = n * slatW + (n - 1) * gap
  return Array.from({ length: n }, (_, i) => -span / 2 + slatW / 2 + i * (slatW + gap))
}

// -------------------------------------------------------------------------------------------
// Shared teak lounge frame: arms, slatted deck, back panel, cushions and throw pillows.
// Used by both the sofa and the matching chair so the set reads as one family.
// -------------------------------------------------------------------------------------------
function buildLounge(
  len: number,
  depth: number,
  seatCount: number,
  backCount: number,
  pillowCount: number,
  m: FurnMats,
  name: string,
): THREE.Group {
  const teak = tinted(m.wood, TEAK_COLOR)
  const parts: Part[] = []

  const armW = 0.08
  const legH = 0.22
  const armTop = 0.62
  const deckTop = 0.30
  const slatT = 0.026
  const halfLen = len / 2
  const halfD = depth / 2
  const innerLen = len - 2 * armW
  const gapC = 0.012

  // --- legs (chunky square section) ---
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(0.06, legH, 0.06, 0.006, sx * (halfLen - 0.055), legH / 2, sz * (halfD - 0.055), teak))
    }
  }

  // --- square arms, full depth ---
  for (const sx of [-1, 1]) {
    parts.push(rbox(armW, armTop - legH, depth, 0.01, sx * (halfLen - armW / 2), (armTop + legH) / 2, 0, teak))
  }

  // --- apron rails carrying the slat deck (run 15 mm into the arms: no coplanar faces) ---
  const railTop = deckTop - slatT + 0.002
  for (const sz of [-1, 1]) {
    parts.push(box(innerLen + 0.03, 0.06, 0.05, 0, railTop - 0.03, sz * (halfD - 0.055), teak))
  }

  // --- slatted seat deck (slats run front to back, 8 mm shadow gaps) ---
  for (const x of slatCentres(innerLen, 0.07, 0.008)) {
    parts.push(box(0.07, slatT, depth - 0.10, x, deckTop - slatT / 2, 0, teak))
  }

  // --- back panel between the arms ---
  parts.push(rbox(innerLen + 0.03, 0.36, 0.05, 0.008, 0, 0.44, -(halfD - 0.025), teak))

  // --- seat cushions ---
  const cushH = 0.13
  const cw = (innerLen - (seatCount - 1) * gapC) / seatCount
  for (let i = 0; i < seatCount; i++) {
    const x = -innerLen / 2 + cw / 2 + i * (cw + gapC)
    parts.push(cushion(cw - 0.008, cushH, depth - 0.14, x, deckTop + cushH / 2, 0.01, m.linen, 0.18))
  }

  // --- back cushions, stood upright (thickness along Y before rotating) and leaning 15 deg ---
  const tilt = 0.262
  const bh = 0.36
  const bw = (innerLen - (backCount - 1) * gapC) / backCount - 0.01
  const byc = 0.40 + (bh / 2) * Math.cos(tilt)
  for (let i = 0; i < backCount; i++) {
    const c = cushion(bw, 0.13, bh, 0, 0, 0, m.linen, 0.22)
    c.geo.rotateX(-Math.PI / 2 - tilt)
    c.geo.translate(-innerLen / 2 + (innerLen / backCount) * (i + 0.5), byc, -(halfD - 0.118))
    parts.push(c)
  }

  // --- throw pillows tucked into the corners ---
  for (let i = 0; i < pillowCount; i++) {
    const s = pillowCount === 1 ? 1 : i === 0 ? -1 : 1
    const c = cushion(0.42, 0.13, 0.42, 0, 0, 0, m.fabricAccent, 0.3)
    c.geo.rotateX(-Math.PI / 2 - 0.22)
    c.geo.rotateZ(s * 0.3)
    c.geo.translate(s * (halfLen - armW - 0.21 - 0.02), 0.63, -0.20)
    parts.push(c)
  }

  return mergeByMaterial(parts, name)
}

/** Modern teak patio sofa. Params: len (2.1), depth (0.86) */
export function makeOutdoorSofa(p: Params, m: FurnMats): THREE.Group {
  return buildLounge(num(p, 'len', 2.1), num(p, 'depth', 0.86), 2, 2, 2, m, 'outdoorSofa')
}

/** Matching teak lounge chair, 0.86 wide. Params: len (0.86), depth (0.86) */
export function makeOutdoorChair(p: Params, m: FurnMats): THREE.Group {
  return buildLounge(num(p, 'len', 0.86), num(p, 'depth', 0.86), 1, 1, 1, m, 'outdoorChair')
}

// -------------------------------------------------------------------------------------------
// Coffee table with slatted top, slatted shelf and a hurricane lantern on top.
// -------------------------------------------------------------------------------------------
export function makeOutdoorCoffeeTable(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 1.1)
  const d = num(p, 'd', 0.6)
  const h = num(p, 'h', 0.36)
  const teak = tinted(m.wood, TEAK_COLOR)
  const parts: Part[] = []

  const topT = 0.026
  const frameTop = h - topT + 0.001 // frame sits 1 mm into the slats: never coplanar
  const legX = w / 2 - 0.05
  const legZ = d / 2 - 0.05

  // --- legs + aprons ---
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(0.06, frameTop, 0.06, 0.006, sx * legX, frameTop / 2, sz * legZ, teak))
    }
  }
  const apronY = frameTop - 0.025
  for (const sz of [-1, 1]) parts.push(box(w - 0.10, 0.05, 0.045, 0, apronY, sz * legZ, teak))
  for (const sx of [-1, 1]) parts.push(box(0.045, 0.05, d - 0.10, sx * legX, apronY, 0, teak))

  // --- slatted top over a matching slatted shelf ---
  const shelfTop = 0.12
  for (const sz of [-1, 1]) {
    parts.push(box(w - 0.12, 0.035, 0.035, 0, shelfTop + 0.001 - 0.0175, sz * legZ, teak))
  }
  for (const x of slatCentres(w, 0.06, 0.008)) {
    parts.push(box(0.06, topT, d - 0.04, x, h - topT / 2, 0, teak))
    parts.push(box(0.06, 0.02, d - 0.06, x, shelfTop + 0.01, 0, teak))
  }

  // --- hurricane lantern ---
  if (bool(p, 'lantern', true)) {
    const lx = w * 0.22
    const plateT = 0.014
    const bodyBot = h + plateT
    const bodyTop = bodyBot + 0.28
    const postXZ = 0.072

    parts.push(rbox(0.16, plateT, 0.16, 0.003, lx, h + plateT / 2, 0, m.blackMetal))
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push(box(0.012, 0.284, 0.012, lx + sx * postXZ, bodyBot + 0.14, sz * postXZ, m.blackMetal))
      }
    }
    for (const sz of [-1, 1]) parts.push(box(0.13, 0.284, 0.002, lx, bodyBot + 0.14, sz * 0.07, m.glass))
    for (const sx of [-1, 1]) parts.push(box(0.002, 0.284, 0.13, lx + sx * 0.07, bodyBot + 0.14, 0, m.glass))
    parts.push(rbox(0.16, plateT, 0.16, 0.003, lx, bodyTop + plateT / 2, 0, m.blackMetal))
    parts.push(
      tube(
        [
          new THREE.Vector3(lx - 0.05, bodyTop + plateT - 0.003, 0),
          new THREE.Vector3(lx - 0.05, bodyTop + 0.045, 0),
          new THREE.Vector3(lx, bodyTop + 0.058, 0),
          new THREE.Vector3(lx + 0.05, bodyTop + 0.045, 0),
          new THREE.Vector3(lx + 0.05, bodyTop + plateT - 0.003, 0),
        ],
        0.005,
        m.blackMetal,
        24,
      ),
    )
    parts.push(cyl(new THREE.Vector3(lx, bodyBot, 0), new THREE.Vector3(lx, bodyBot + 0.10, 0), 0.042, 0.042, m.glow, 16))
    parts.push(cyl(new THREE.Vector3(lx, bodyBot + 0.098, 0), new THREE.Vector3(lx, bodyBot + 0.112, 0), 0.0016, 0.0012, m.blackMetal, 5))
  }

  return mergeByMaterial(parts, 'outdoorCoffeeTable')
}

// -------------------------------------------------------------------------------------------
// Ornamental grass: closed tapered triangular-section blades in one merged geometry.
// -------------------------------------------------------------------------------------------
function buildGrassBlades(count: number, rnd: () => number, baseY: number, spread: number): THREE.BufferGeometry {
  const SEG = 5
  const pos: number[] = []
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }

  for (let i = 0; i < count; i++) {
    const ang = rnd() * Math.PI * 2
    const rad = Math.sqrt(rnd()) * spread
    const radDir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang))
    const tanDir = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang))
    const bx = radDir.x * rad
    const bz = radDir.z * rad
    const hgt = 0.40 + rnd() * 0.50
    const arch = hgt * (0.22 + rnd() * 0.42)
    const w0 = 0.0055 + rnd() * 0.0035
    const twist = (rnd() - 0.5) * 0.8

    const pts: THREE.Vector3[] = []
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG
      const r = arch * Math.pow(t, 1.9)
      pts.push(new THREE.Vector3(bx + radDir.x * r, baseY + hgt * Math.pow(t, 0.85), bz + radDir.z * r))
    }

    const a: THREE.Vector3[] = []
    const b: THREE.Vector3[] = []
    const c: THREE.Vector3[] = []
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG
      const pt = pts[s]
      const wdt = w0 * Math.pow(1 - t, 0.7) + 0.0007
      const tw = twist * t
      const wDir = tanDir.clone().multiplyScalar(Math.cos(tw)).addScaledVector(radDir, Math.sin(tw)).normalize()
      const tan = s < SEG ? new THREE.Vector3().subVectors(pts[s + 1], pt) : new THREE.Vector3().subVectors(pt, pts[s - 1])
      tan.normalize()
      const nDir = new THREE.Vector3().crossVectors(wDir, tan).normalize()
      a.push(pt.clone().addScaledVector(wDir, -wdt / 2))
      b.push(pt.clone().addScaledVector(nDir, wdt * 0.45))
      c.push(pt.clone().addScaledVector(wDir, wdt / 2))
    }

    tri(a[0], c[0], b[0]) // base cap
    for (let s = 0; s < SEG; s++) {
      tri(a[s], b[s + 1], a[s + 1])
      tri(a[s], b[s], b[s + 1])
      tri(c[s], c[s + 1], b[s + 1])
      tri(c[s], b[s + 1], b[s])
      tri(a[s], a[s + 1], c[s + 1])
      tri(a[s], c[s + 1], c[s])
    }
    tri(a[SEG], b[SEG], c[SEG]) // tip cap
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return metreUV(g)
}

/** slender flower plumes with a fuzzy tip */
function addPlumes(parts: Part[], count: number, rnd: () => number, baseY: number, spread: number, mat: THREE.Material): void {
  for (let i = 0; i < count; i++) {
    const ang = rnd() * Math.PI * 2
    const rad = Math.sqrt(rnd()) * spread
    const dx = Math.cos(ang)
    const dz = Math.sin(ang)
    const bx = dx * rad
    const bz = dz * rad
    const hgt = 0.55 + rnd() * 0.42
    const lean = 0.05 + rnd() * 0.10
    const tx = bx + dx * lean * 2
    const tz = bz + dz * lean * 2
    parts.push(cyl(new THREE.Vector3(bx, baseY, bz), new THREE.Vector3(tx, baseY + hgt, tz), 0.0018, 0.0012, mat, 5))

    const bits = 5
    for (let k = 0; k < bits; k++) {
      const t = 0.70 + (k / (bits - 1)) * 0.32
      const g = new THREE.SphereGeometry(1, 5, 3)
      g.scale(0.0055, 0.016, 0.0055)
      g.rotateX((rnd() - 0.5) * 1.2)
      g.rotateZ((rnd() - 0.5) * 1.2)
      g.translate(
        bx + (tx - bx) * t + (rnd() - 0.5) * 0.008,
        baseY + hgt * t,
        bz + (tz - bz) * t + (rnd() - 0.5) * 0.008,
      )
      parts.push({ geo: metreUV(g), mat })
    }
  }
}

// -------------------------------------------------------------------------------------------
// Planters. Profiles are (radius, height) pairs for `lathe`.
// -------------------------------------------------------------------------------------------
const URN_PROFILE: [number, number][] = [
  [0, 0], [0.115, 0], [0.135, 0.03], [0.17, 0.09], [0.205, 0.2], [0.228, 0.33], [0.24, 0.45],
  [0.238, 0.55], [0.226, 0.64], [0.222, 0.7], [0.228, 0.73], [0.222, 0.75], [0.208, 0.752],
  [0.202, 0.735], [0.196, 0.66], [0.18, 0.52], [0.15, 0.38], [0.105, 0.26], [0, 0.215],
]
const URN_SOIL: [number, number][] = [
  [0.196, 0.64], [0.202, 0.7], [0.19, 0.715], [0.1, 0.725], [0, 0.728],
]
const BOWL_PROFILE: [number, number][] = [
  [0, 0], [0.155, 0], [0.185, 0.02], [0.245, 0.09], [0.285, 0.18], [0.3, 0.26], [0.298, 0.315],
  [0.292, 0.345], [0.278, 0.35], [0.272, 0.335], [0.262, 0.25], [0.23, 0.17], [0.15, 0.11], [0, 0.095],
]
const BOWL_SOIL: [number, number][] = [
  [0.246, 0.22], [0.262, 0.3], [0.19, 0.315], [0.09, 0.322], [0, 0.324],
]

/** Tall ceramic urn with an ornamental grass clump. Params: h (0.75), seed (1) */
export function makePlanterUrn(p: Params, m: FurnMats): THREE.Group {
  const ys = num(p, 'h', 0.75) / 0.75
  const rnd = mulberry32(seedOf(num(p, 'seed', 1), 0x1f3a))
  const scale = ([r, y]: [number, number]): [number, number] => [r, y * ys]
  const parts: Part[] = [
    lathe(URN_PROFILE.map(scale), 0, 0, 0, tinted(m.ceramic, '#d9d2c4'), 48),
    lathe(URN_SOIL.map(scale), 0, 0, 0, m.soil, 40),
  ]

  const soilY = 0.715 * ys
  parts.push({ geo: buildGrassBlades(160, rnd, soilY, 0.165), mat: tinted(m.leaf, '#7d8a52') })
  addPlumes(parts, 25, rnd, soilY, 0.14, tinted(m.leaf, '#d8c8a0'))

  return mergeByMaterial(parts, 'planterUrn')
}

/** Wide low bowl planter with a mounded boxwood shrub. Params: seed (1) */
export function makeLowPlanter(p: Params, m: FurnMats): THREE.Group {
  const rnd = mulberry32(seedOf(num(p, 'seed', 1), 0x51c7))
  const parts: Part[] = [
    lathe(BOWL_PROFILE, 0, 0, 0, tinted(m.ceramic, '#cfc7b8'), 40),
    lathe(BOWL_SOIL, 0, 0, 0, m.soil, 36),
  ]
  const shrubLeafB = tinted(m.leaf, '#5c7038')

  for (let i = 0; i < 60; i++) {
    const theta = rnd() * Math.PI * 2
    const phi = Math.acos(Math.pow(rnd(), 0.6))
    const rr = 0.24 * Math.cbrt(rnd())
    const px = Math.cos(theta) * Math.sin(phi) * rr
    const pz = Math.sin(theta) * Math.sin(phi) * rr
    const py = 0.30 + Math.cos(phi) * rr * 0.95

    const g = new THREE.IcosahedronGeometry(1, 0)
    const s = 0.05 + rnd() * 0.026
    g.scale(s * (0.9 + rnd() * 0.35), s * (0.8 + rnd() * 0.35), s * (0.9 + rnd() * 0.35))
    g.rotateX(rnd() * Math.PI * 2)
    g.rotateY(rnd() * Math.PI * 2)
    g.rotateZ(rnd() * Math.PI * 2)
    g.translate(px, py, pz)
    parts.push({ geo: metreUV(g), mat: i % 3 === 0 ? shrubLeafB : m.leaf })
  }

  return mergeByMaterial(parts, 'lowPlanter')
}
=== END FILE ===

=== FILE: src/furniture/procedural/nightstand.ts ===
import type * as THREE from 'three'
import { type FurnMats, type Params, type Part, box, mergeByMaterial, num, rbox, str } from '../kit'

/**
 * Reference generator: a modern nightstand with one drawer and an open shelf.
 * Params: w (0.5), d (0.4), h (0.52), wood: 'light' | 'dark'
 */
export function makeNightstand(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 0.5), d = num(p, 'd', 0.4), h = num(p, 'h', 0.52)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const t = 0.022 // board thickness
  const legH = 0.12
  const bodyH = h - legH - t
  const bodyY = legH + bodyH / 2
  const parts: Part[] = [
    // carcass: top, shelf, sides, back
    rbox(w, t, d, 0.004, 0, h - t / 2, 0, wood),
    box(w - 0.01, t, d - 0.02, 0, legH + t / 2, -0.005, wood),
    box(t, bodyH, d - 0.01, -w / 2 + t / 2, bodyY, -0.005, wood),
    box(t, bodyH, d - 0.01, w / 2 - t / 2, bodyY, -0.005, wood),
    box(w - 2 * t, bodyH, 0.008, 0, bodyY, -d / 2 + 0.006, wood),
  ]

  // drawer front with a recessed finger pull (two blocks leave a groove)
  const dh = bodyH * 0.48
  const dy = h - t - dh / 2 - 0.004
  parts.push(rbox(w - 2 * t - 0.006, dh - 0.006, 0.02, 0.002, 0, dy - 0.012, d / 2 - 0.012, wood))
  parts.push(box(w - 2 * t - 0.06, 0.014, 0.012, 0, dy + dh / 2 - 0.016, d / 2 - 0.016, m.blackMetal))

  // tapered legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(0.035, legH, 0.035, 0.006, sx * (w / 2 - 0.04), legH / 2, sz * (d / 2 - 0.04), wood))
    }
  }
  return mergeByMaterial(parts, 'nightstand')
}
=== END FILE ===