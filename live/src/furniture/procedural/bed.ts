import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  box,
  cushion,
  cyl,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  str,
  tinted,
} from '../kit'
import { boucleFabric } from './living'
import { clothOverBox, pillow } from '../cloth'

interface SizeSpec {
  w: number
  l: number
}

const SIZES: Record<string, SizeSpec> = {
  queen: { w: 1.6, l: 2.03 },
  king: { w: 1.93, l: 2.03 },
  twin: { w: 0.99, l: 1.91 },
  full: { w: 1.37, l: 1.91 },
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
  const left: { x: number; y: number }[] = []
  for (let i = 0; i < SKIRT_SEGS; i++) {
    const t = i / SKIRT_SEGS
    left.push({ x: -halfW - skirtFlare * (1 - t), y: topY - THREE.MathUtils.lerp(skirtDepth, FOLD_R, t) })
  }
  for (let i = 0; i <= FOLD_SEGS; i++) {
    const a = (i / FOLD_SEGS) * (Math.PI / 2)
    left.push({ x: -halfW + FOLD_R * (1 - Math.cos(a)), y: topY - FOLD_R * (1 - Math.sin(a)) })
  }
  const flat = halfW - FOLD_R
  const out = [...left]
  for (let i = 1; i < topSegs; i++) out.push({ x: THREE.MathUtils.lerp(-flat, flat, i / topSegs), y: topY })
  for (let i = left.length - 1; i >= 0; i--) {
    out.push({ x: -left[i].x, y: left[i].y })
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
  folds = 0,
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
      const skirt = THREE.MathUtils.smoothstep(topY - p.y, 0, FOLD_R * 2)
      const crease = Math.sin(v * Math.PI * 4.5 + u * 1.35) * Math.sin(Math.PI * v)
      const w = wave(u, v) + folds * crease
      const flare = (topY - p.y) / skirtDepth
      const o = (r * nc + c) * 3
      grid[o] = p.x + Math.sign(p.x || 1) * flare * 0.018 * Math.sin(v * 9.1 + u * 4.3)
      grid[o + 1] = p.y + bandLift + lip + w * (1 - skirt)
      grid[o + 2] = z + skirt * w + (v > 0.985 ? -0.01 : 0)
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
  const shared = mergeVertices(g)
  shared.computeVertexNormals()
  return metreUV(shared)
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
  folds = 0,
): THREE.BufferGeometry {
  const outer = drapeLayer(frameW, zStart, zEnd, topY, skirtDepth, skirtFlare, segU, segV, false, folds)
  const inner = drapeLayer(frameW, zStart, zEnd, topY - thickness, skirtDepth - thickness, skirtFlare, segU, segV, true, folds)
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
  const lowProfile = bool(p, 'lowProfile', false)
  const isTwin = sizeKey === 'twin'
  const compactTwin = isTwin && bool(p, 'compactBedding', false)
  const timber = style === 'wood' || style === 'slatted' || style === 'cane' || style === 'platform'
  const upholstery = p.upholstery === 'boucle' ? boucleFabric(m.fabric) : m.fabric
  const matFrame = timber ? m.wood : upholstery

  const mattressW = spec.w
  const mattressL = spec.l
  const frameW = mattressW + 0.16
  const frameL = mattressL + 0.12
  const platformH = num(p, 'platform', 0.3)
  const mattressH = 0.24
  const parts: Part[] = []

  // ---- legs (short, inset, plus a centre support) -----------------------------------------
  const raised = p.base === 'tapered'
  const legH = raised ? 0.145 : 0.055
  const legR = 0.026
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (frameW / 2 - 0.09), z = sz * (frameL / 2 - 0.09)
      parts.push(raised
        ? cyl(new THREE.Vector3(x, legH + 0.018, z), new THREE.Vector3(x + sx * 0.025, 0, z + sz * 0.018), legR, 0.014, matFrame, 12)
        : rbox(legR * 2, legH, legR * 2, 0.006, x, legH / 2, z, matFrame))
    }
  }
  parts.push(rbox(legR * 2, legH, legR * 2, 0.006, 0, legH / 2, 0, m.wood))

  // ---- platform: recessed lower body under a flush upper slab (5 cm shadow reveal) -------
  const reveal = 0.05
  const lowerH = platformH - legH - reveal
  const softBase = style === 'slipcover' || p.crown === 'arch'
  const plinthInset = style === 'platform' ? 0.13 : 0.024
  const lowerEdge = softBase ? 0.045 : p.looseEdgeFinish ? 0.004 : 0.012
  const rimEdge = softBase ? 0.023 : p.looseEdgeFinish ? 0.004 : 0.010
  parts.push(rbox(frameW - plinthInset, lowerH, frameL - plinthInset, lowerEdge, 0, legH + lowerH / 2, 0, matFrame))
  parts.push(rbox(frameW, reveal, frameL, rimEdge, 0, platformH - reveal / 2, 0, matFrame))
  // clean surface for the mattress, 1 mm proud of the slab to avoid z-fighting
  parts.push(box(frameW - 0.004, 0.004, frameL - 0.004, 0, platformH + 0.002, 0, matFrame))

  // ---- headboard --------------------------------------------------------------------------
  const headT = 0.09
  const headZ = -frameL / 2 - headT / 2 + 0.002 // just behind the frame, tiny overlap
  const headBottom = Math.max(0, legH - 0.02)
  const headHeight = Math.max(headH, platformH + 0.35) - headBottom

  if (style === 'cane') {
    const rail = 0.045, y = headBottom + headHeight / 2
    parts.push(rbox(frameW - rail * 1.6, headHeight - rail * 1.6, 0.028, 0.013, 0, y, headZ, m.cane ?? m.rattan ?? m.wood))
    for (const sign of [-1, 1]) {
      parts.push(rbox(rail, headHeight, 0.062, 0.016, sign * (frameW - rail) / 2, y, headZ, m.wood))
      parts.push(rbox(frameW - 2 * rail + 0.005, rail, 0.062, 0.013, 0, y + sign * (headHeight - rail) / 2, headZ, m.wood))
    }
  } else if (style === 'slatted') {
    const slats = Math.floor(frameW / 0.077)
    const pitch = frameW / slats
    for (let i = 0; i < slats; i++) {
      parts.push(rbox(pitch * 0.72, headHeight, 0.045, 0.008, (i + 0.5) * pitch - frameW / 2, headBottom + headHeight / 2, headZ, m.wood))
    }
    for (const railY of [headBottom + 0.18, headBottom + headHeight - 0.064]) {
      parts.push(rbox(frameW, 0.042, 0.045, 0.006, 0, railY, headZ - 0.021, m.wood))
    }
  } else if (style === 'platform') {
    parts.push(rbox(frameW, headHeight * 0.39, 0.065, 0.017, 0, headBottom + headHeight * 0.805, headZ, m.wood))
    for (const sign of [-1, 1]) {
      parts.push(rbox(0.046, headHeight * 0.72, 0.055, 0.008, sign * (frameW / 2 - 0.13), headBottom + headHeight * 0.36, headZ, m.wood))
    }
  } else if (style === 'wood') {
    parts.push(rbox(frameW, headHeight, headT, 0.012, 0, headBottom + headHeight / 2, headZ, m.wood))
    // shadow gap where the slab meets the frame
    parts.push(box(frameW - 0.02, 0.006, 0.004, 0, headBottom + 0.004, headZ + headT / 2 + 0.001, m.woodDark))
  } else if (style === 'slipcover') {
    parts.push(rbox(frameW, headHeight, headT, 0.042, 0, headBottom + headHeight / 2, headZ, m.linen))
    parts.push(rbox(frameW - 0.03, headHeight - 0.05, 0.026, 0.011, 0, headBottom + headHeight / 2, headZ + 0.036, m.linen))
  } else if (p.crown === 'arch') {
    const side = frameW / 2
    const round = Math.min(0.18, headHeight * 0.38)
    const shape = new THREE.Shape()
    shape.moveTo(-side, 0).lineTo(side, 0).lineTo(side, headHeight - round)
    shape.quadraticCurveTo(side, headHeight, side - round, headHeight).lineTo(-side + round, headHeight)
    shape.quadraticCurveTo(-side, headHeight, -side, headHeight - round).closePath()
    const geo = new THREE.ExtrudeGeometry(shape, { depth: headT - 0.016, bevelSegments: 2,
      bevelThickness: 0.008, bevelSize: 0.008, curveSegments: 12 })
    geo.translate(0, headBottom - 0.008, headZ - headT / 2 + 0.008)
    parts.push({ geo: metreUV(geo), mat: upholstery })
  } else {
    const backT = 0.045
    const cushionT = headT - backT
    parts.push(rbox(frameW, headHeight, backT, 0.008, 0, headBottom + headHeight / 2, headZ - headT / 2 + backT / 2, m.fabric))
    const channels = Math.max(1, num(p, 'channels', 3))
    const gap = 0.004
    const chW = (frameW - gap * (channels - 1)) / channels
    const chH = headHeight - 0.06
    const chY = headBottom + chH / 2 + 0.03
    const chZ = headZ - headT / 2 + backT + cushionT / 2 + 0.001
    for (let i = 0; i < channels; i++) {
      const panel = cushion(chW, cushionT, chH, 0, 0, 0, m.fabric, 0.12)
      panel.geo.rotateX(Math.PI / 2).translate(-frameW / 2 + chW / 2 + i * (chW + gap), chY, chZ)
      parts.push(panel)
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
  const skirtDepth = num(p, 'duvetDrop', 0.22)
  const duvetW = mattressW + num(p, 'duvetWidth', 0.02)
  if (p.dressing) {
    const dressing = str(p, 'dressing', 'hotel')
    const low = dressing === 'low', tailored = dressing === 'tailored', layered = dressing === 'layered'
    const quilt = dressing === 'quilt'
    const duvetMat = tinted(tailored ? m.fabric : quilt ? m.mattress : m.linen, str(p, 'duvet', '#ece4d7'))
    const side = low ? 0.09 : tailored ? 0.13 : 0.18
    const foot = low ? 0.08 : tailored ? 0.12 : 0.19
    const start = -mattressL / 2 + (layered ? 0.48 : 0.39)
    const end = mattressL / 2 - 0.027
    const width = mattressW - 0.056
    const top = mattTop + 0.031
    const base = { width, start, end, top, side, foot, radius: tailored ? 0.04 : 0.065,
      thickness: 0.027, loft: low ? 0.019 : 0.037, wrinkles: tailored ? 0.003 : layered ? 0.013 : 0.009, quilt }
    parts.push({ geo: clothOverBox(base), mat: duvetMat })
    if (!low && !tailored && !layered) {
      parts.push({ geo: clothOverBox({ ...base, end: start + 0.28, top: top + 0.028, foot: 0, thickness: 0.018 }),
        mat: m.linen })
    }
    const count = isTwin ? 1 : 2
    const pillowW = isTwin ? 0.56 : mattressW / 2 - 0.04
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * (pillowW + 0.055)
      if (layered) {
        const euro = pillow(pillowW + 0.025, 0.54, 0.15, duvetMat, i + 2, 0.03)
        euro.geo.rotateX(lowProfile ? -0.94 : -0.22)
          .translate(x, mattTop + (lowProfile ? 0.163 : 0.245), -mattressL / 2 + (lowProfile ? 0.253 : 0.15))
        parts.push(euro)
      }
      const sleep = pillow(pillowW, low ? 0.39 : layered ? 0.34 : 0.44, 0.125, m.mattress, i + 3, low ? 0 : 0.02)
      const lean = low ? -1.40 : lowProfile ? (layered ? -0.77 : -0.94) : layered ? -0.44 : -0.31
      const raise = low ? 0.064 : lowProfile ? 0.15 : layered ? 0.152 : 0.197
      const inset = low || layered || lowProfile ? 0.29 : 0.15
      sleep.geo.rotateZ(i ? 0.03 : -0.045).rotateX(lean).translate(x, mattTop + raise, -mattressL / 2 + inset)
      parts.push(sleep)
    }
    if (!low) {
      const faceMat = tinted(layered ? boucleFabric(m.fabric) : m.fabricAccent, str(p, 'lumbar', '#78755a'))
      const lumbar = pillow(isTwin ? 0.46 : layered ? 0.72 : 0.55, layered ? 0.24 : 0.20, 0.132, faceMat, 5, layered ? 0.028 : 0)
      lumbar.geo.rotateX(-0.28).translate(0.02, mattTop + 0.115, -mattressL / 2 + (layered ? 0.48 : 0.36))
      parts.push(lumbar)
    }
    if (withThrow) {
      const runner = low || tailored
      const throwEnd = end - (runner ? 0.16 : layered ? 0.075 : -0.025)
      const throwTop = top + (layered ? 0.057 : 0.051)
      const throwMat = tinted(layered ? boucleFabric(m.fabric) : m.fabricAccent, str(p, 'throwColor', '#83634b'))
      const band = { width: width + (runner ? 0.035 : 0.10), start: throwEnd - (low ? 0.29 : 0.40), end: throwEnd,
        top: throwTop, side: runner ? 0.061 : 0.145, foot: runner || layered ? 0 : 0.11, radius: runner ? 0.047 : 0.06,
        thickness: layered ? 0.021 : 0.011, wrinkles: runner ? 0.004 : 0.011, quilt, angle: layered ? 0.16 : 0 }
      parts.push({ geo: clothOverBox(band), mat: throwMat })
      if (!runner && !layered) {
        // A narrow turnback stays on top of the coverlet. The skirt is one continuous piece.
        parts.push({ geo: clothOverBox({ ...band, width: width * 0.9, end: band.start + 0.056,
          top: throwTop + 0.008, side: 0, foot: 0, loft: 0, thickness: 0.009 }), mat: throwMat })
      }
    }
    return mergeByMaterial(parts, 'bed')
  }

  const extraMeshes: THREE.Mesh[] = []
  const duvetColor = str(p, 'duvet', '')
  const duvetMat = duvetColor ? tinted(m.linen, duvetColor) : m.linen

  const duvet = new THREE.Mesh(drapedShell(duvetW, duvetStartZ, duvetEndZ, duvetTop, skirtDepth, 0.028, 30, 48, 0.02), duvetMat)
  duvet.name = 'duvet'
  extraMeshes.push(duvet)

  const footFlap = new THREE.Mesh(drapeGeo(drapeLayer(duvetW - 0.02, duvetEndZ - 0.006, duvetEndZ + 0.02, duvetTop, skirtDepth, 0.02, 20, 8, false)), duvetMat)
  extraMeshes.push(footFlap)

  // ---- pillows ----------------------------------------------------------------------------
  const headFrontZ = headZ + headT / 2
  const shamSize = compactTwin ? Math.min(0.31, Math.max(0.24, headH - mattTop + 0.055)) : lowProfile ? 0.26 : 0.65
  const shamT = 0.14
  const shamCount = isTwin ? 1 : 2
  const shamY = mattTop + shamSize / 2 - 0.06
  const shamZ = headFrontZ + shamT / 2 - 0.02
  for (let i = 0; i < shamCount; i++) {
    const x = shamCount === 1 ? 0 : (i === 0 ? -1 : 1) * (mattressW / 4 - 0.01)
    parts.push(cushion(compactTwin ? 0.50 : lowProfile ? 0.55 : shamSize, shamSize, shamT, x, shamY, shamZ, m.linen, 0.14, 0))
  }

  const pillowW = compactTwin ? 0.50 : isTwin ? 0.62 : mattressW > 1.75 ? 0.72 : 0.66
  const pillowH = 0.17
  const pillowD = compactTwin ? 0.35 : 0.46
  const sleepCount = isTwin ? 1 : 2
  for (let i = 0; i < sleepCount; i++) {
    const x = sleepCount === 1 ? 0 : (i === 0 ? -1 : 1) * (mattressW / 4 - 0.005)
    const c = cushion(pillowW, pillowH, pillowD, 0, 0, 0, m.linen, 0.2)
    c.geo.rotateX(THREE.MathUtils.degToRad(-15))
    c.geo.translate(x, mattTop + pillowH / 2 + 0.012, shamZ + shamT / 2 + pillowD / 2 - 0.02)
    parts.push(c)
  }

  // lumbar pillow in accent fabric, front and centre
  const lumH = lowProfile ? 0.20 : 0.24
  const lum = cushion(isTwin ? 0.4 : 0.5, lumH, 0.16, 0, 0, 0, m.fabricAccent, 0.16)
  lum.geo.rotateX(THREE.MathUtils.degToRad(-8))
  lum.geo.translate(0, mattTop + lumH / 2 + 0.02, shamZ + shamT / 2 + pillowD - 0.05)
  parts.push(lum)

  // ---- throw ------------------------------------------------------------------------------
  if (withThrow) {
    const throwDepth = num(p, 'throwDepth', 0.55)
    const throwColor = str(p, 'throwColor', '')
    const throwZ = duvetEndZ - throwDepth / 2 - num(p, 'throwInset', 0.01)
    const throwTop = duvetTop + num(p, 'throwLift', 0.034)
    const throwDrop = num(p, 'throwDrop', 0.26)
    const throwMesh = new THREE.Mesh(
      drapedShell(duvetW + 0.05, throwZ - throwDepth / 2, throwZ + throwDepth / 2, throwTop, throwDrop, 0.026, 22, 20, 0.022, 0.026),
      throwColor ? tinted(m.fabricAccent, throwColor) : m.fabricAccent,
    )
    throwMesh.name = 'throw'
    extraMeshes.push(throwMesh)

  }

  const group = mergeByMaterial(parts, 'bed')
  for (const mesh of extraMeshes) {
    mesh.castShadow = true
    mesh.receiveShadow = mesh.name !== 'throw' || !bool(p, 'softThrow', false)
    group.add(mesh)
  }
  return group
}
