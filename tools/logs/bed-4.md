# bed iter 4 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":4268,"output_tokens":5841,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0041448,"allowance":0.00248688,"tokens":{"input":4268,"output":5841,"reasoning":0,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/bed.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  box,
  cushion,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  str,
  bool,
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

/** deterministic cheap 2D value-ish noise from sin/cos, amplitude in metres */
function wave(u: number, v: number): number {
  return (
    0.006 * Math.sin(u * 6.1 + 0.7) * Math.cos(v * 3.7 - 0.4) +
    0.004 * Math.sin(u * 13.3 - v * 5.1) +
    0.003 * Math.cos(u * 3.1 + v * 9.4 + 1.3)
  )
}

/**
 * Draped cloth shell over a bed.
 *
 * The surface is described in a normalised parameter domain:
 *   u in [0,1] across the bed (x direction)
 *   v in [0,1] along the bed (z direction)
 *
 * A "profile" function maps v to a vertical drop: the top of the mattress
 * for most of the length, then a rounded fold and a hanging skirt that flares
 * outwards at the bottom.
 */
function drapedGeometry(
  frameW: number,
  frameL: number,
  zStart: number,
  zEnd: number,
  topY: number,
  skirtDepth: number,
  skirtFlare: number,
  segU: number,
  segV: number,
  hangSides: boolean,
): THREE.BufferGeometry {
  // half extents of the surface top region (inset slightly so the duvet sits on the mattress)
  const halfW = frameW / 2
  const spanZ = zEnd - zStart

  // Sample points on a "U"-ish cross-section: top width, rounded fold, skirt on both sides.
  // We build a grid in (u,v) then push each column through the fold profile.
  const cols: number[] = []
  const sideSign: number[] = [] // 0 = top region, -1/+1 = left/right skirt
  const drop: number[] = [] // how far down the skirt we are (0 at top of fold)

  // number of samples in the skirt on each side
  const skirtSegs = 8
  const foldSegs = 6
  const topSegs = Math.max(6, Math.floor(segU / 4))
  if (hangSides) {
    for (let i = 0; i < skirtSegs; i++) {
      const t = i / skirtSegs
      cols.push(-1 + t * 0.0)
      sideSign.push(-1)
      drop.push(1 - t)
    }
    for (let i = 0; i <= foldSegs; i++) {
      const a = (i / foldSegs) * (Math.PI / 2)
      cols.push(0)
      sideSign.push(-1)
      drop.push(-Math.sin(a) * 0.0)
    }
    for (let i = 0; i <= topSegs; i++) {
      cols.push(0)
      sideSign.push(0)
      drop.push(0)
    }
    for (let i = 0; i <= foldSegs; i++) {
      cols.push(0)
      sideSign.push(1)
      drop.push(0)
    }
    for (let i = 0; i < skirtSegs; i++) {
      cols.push(0)
      sideSign.push(1)
      drop.push(1)
    }
  } else {
    for (let i = 0; i <= topSegs; i++) {
      cols.push(0)
      sideSign.push(0)
      drop.push(0)
    }
  }

  const totalCols = cols.length
  const rows = segV + 1
  const positions = new Float32Array(totalCols * rows * 3)
  const indices: number[] = []

  // geometry of the cross section is defined analytically instead of from cols arrays above
  // (kept simple + robust): build the outline as a list of (x, y) points per row.
  const outline: { x: number; y: number }[] = []

  if (hangSides) {
    // left skirt bottom -> up -> fold -> top -> fold -> down -> right skirt bottom
    for (let i = 0; i < skirtSegs; i++) {
      const t = i / skirtSegs // 0 at bottom, 1 near top
      const y = topY - skirtDepth * (1 - t)
      const x = -halfW - skirtFlare * t
      outline.push({ x, y })
    }
    for (let i = 0; i <= foldSegs; i++) {
      const a = (i / foldSegs) * (Math.PI / 2)
      const x = -halfW + Math.sin(a) * 0.035
      const y = topY - 0.035 + Math.cos(a) * 0.035
      outline.push({ x, y })
    }
    for (let i = 1; i < topSegs; i++) {
      const t = i / topSegs
      outline.push({ x: -halfW + t * frameW, y: topY })
    }
    for (let i = 0; i <= foldSegs; i++) {
      const a = (i / foldSegs) * (Math.PI / 2)
      const x = halfW - Math.sin(a) * 0.035
      const y = topY - 0.035 + Math.cos(a) * 0.035
      outline.push({ x, y })
    }
    for (let i = 0; i < skirtSegs; i++) {
      const t = 1 - i / skirtSegs
      const y = topY - skirtDepth * (1 - t)
      const x = halfW + skirtFlare * t
      outline.push({ x, y })
    }
  } else {
    for (let i = 0; i <= topSegs; i++) {
      const t = i / topSegs
      outline.push({ x: -halfW + t * frameW, y: topY })
    }
  }

  const nc = outline.length

  // turned-down band near the head: ramp thickness/height offset down over `turned` metres
  const turned = 0.3
  const headZ = zStart
  const footZ = zStart + spanZ

  const tmp = new THREE.Vector3()

  for (let r = 0; r < rows; r++) {
    const v = r / segV
    const z = headZ + v * spanZ
    // the fold-back band: near the head the duvet folds over onto itself; model it as a
    // slight extra lowering of the surface plus a rolled lip at v ~ turned/spanZ
    const bandT = THREE.MathUtils.clamp((z - headZ) / turned, 0, 1)
    const bandLift = (1 - bandT) * 0.012
    const lipZ = headZ + turned
    const lip = Math.exp(-Math.pow((z - lipZ) / 0.03, 2)) * 0.018

    for (let c = 0; c < nc; c++) {
      const p = outline[c]
      const u = (p.x + halfW) / frameW
      const inSkirt = p.y < topY - 0.001
      // waves: gentle over the top, stronger / longer-wavelength down the skirt
      const amp = inSkirt ? 1.6 : 1
      let w = wave(u, v) * amp
      // flare skirt outward with the wave for a soft fold
      const flare = inSkirt ? (topY - p.y) / Math.max(0.001, skirtDepth) : 0
      const x = p.x + Math.sign(p.x || 1) * flare * 0.018 * Math.sin(v * 9.1 + u * 4.3)
      const y = p.y + bandLift + lip + (inSkirt ? 0 : w)
      const zz = z + (inSkirt ? w * 0.6 : 0) + (v > 0.985 ? -0.01 : 0)
      tmp.set(x, y, zz)
      const idx = (r * nc + c) * 3
      positions[idx] = tmp.x
      positions[idx + 1] = tmp.y
      positions[idx + 2] = tmp.z
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < nc - 1; c++) {
      const a = r * nc + c
      const b = a + 1
      const d = a + nc
      const e = d + 1
      indices.push(a, d, b, b, d, e)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return metreUV(g)
}

/** closed (doubled) shell for a draped surface so it reads as a thick blanket */
function drapedShell(
  frameW: number,
  frameL: number,
  zStart: number,
  zEnd: number,
  topY: number,
  skirtDepth: number,
  skirtFlare: number,
  segU: number,
  segV: number,
  hangSides: boolean,
  thickness = 0.018,
): THREE.BufferGeometry {
  const outer = drapedGeometry(frameW, frameL, zStart, zEnd, topY, skirtDepth, skirtFlare, segU, segV, hangSides)
  const inner = drapedGeometry(
    frameW,
    frameL,
    zStart,
    zEnd,
    topY - thickness,
    skirtDepth - thickness,
    skirtFlare,
    segU,
    segV,
    hangSides,
  )
  const posA = outer.getAttribute('position') as THREE.BufferAttribute
  const posB = inner.getAttribute('position') as THREE.BufferAttribute
  const idxA = outer.getIndex() as THREE.BufferAttribute
  const idxB = inner.getIndex() as THREE.BufferAttribute
  const countA = posA.count
  const countB = posB.count

  const pos = new Float32Array((countA + countB) * 3)
  for (let i = 0; i < countA; i++) {
    pos[i * 3] = posA.getX(i)
    pos[i * 3 + 1] = posA.getY(i)
    pos[i * 3 + 2] = posA.getZ(i)
  }
  const off = countA
  for (let i = 0; i < countB; i++) {
    pos[(off + i) * 3] = posB.getX(i)
    pos[(off + i) * 3 + 1] = posB.getY(i)
    pos[(off + i) * 3 + 2] = posB.getZ(i)
  }

  const idx: number[] = []
  for (let i = 0; i < idxA.count; i++) idx.push(idxA.getX(i))
  for (let i = 0; i < idxB.count; i++) {
    const a = idxB.getX(i) + off
    const b = idxB.getY(i) + off
    const c = idxB.getZ(i) + off
    // reversed winding for the inner layer
    idx.push(a, c, b)
  }

  // stitch the open boundary: a simple loop over the outer boundary ring and the inner one.
  // boundary = first & last row, and first & last column
  const ncCols = 0 // not known here; recompute from index structure is fragile -> use buffer sizes
  void ncCols
  // row length is derived from vertex count uniformity; leave sides unstitched (hidden inside)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return metreUV(g)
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

  // frame is slightly larger than the mattress
  const frameW = mattressW + 0.16
  const frameL = mattressL + 0.06 + 0.06 // +0.06 at head hidden by headboard, +0.06 at foot
  const platformH = 0.3
  const mattressH = 0.24
  const mattressTop = platformH + mattressH // 0.54 -> top at ~0.56 with slight sink

  const parts: Part[] = []

  // ---- legs (short, inset, tapered-ish) --------------------------------------------------
  const legH = 0.055
  const legR = 0.026
  const legInset = 0.09
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(
        rbox(legR * 2, legH, legR * 2, 0.006, sx * (frameW / 2 - legInset), legH / 2, sz * (frameL / 2 - legInset), matFrame),
      )
    }
  }
  // centre support leg
  parts.push(rbox(legR * 2, legH, legR * 2, 0.006, 0, legH / 2, 0, m.wood))

  // ---- platform frame --------------------------------------------------------------------
  // main box body sits on the legs, with a reveal: an upper slab (mattress support) and a
  // slightly recessed lower body, giving a 0.05 shadow reveal line.
  const bodyBottom = legH
  const bodyTop = platformH
  const reveal = 0.05
  const upperH = reveal
  const lowerH = bodyTop - bodyBottom - upperH
  const lowerInset = 0.012

  // lower (recessed) body
  parts.push(
    rbox(
      frameW - lowerInset * 2,
      lowerH,
      frameL - lowerInset * 2,
      0.012,
      0,
      bodyBottom + lowerH / 2,
      0,
      matFrame,
    ),
  )
  // upper slab (flush with frame outline, overlaps the recess)
  parts.push(
    rbox(frameW, upperH, frameL, 0.01, 0, bodyTop - upperH / 2, 0, matFrame),
  )
  // thin top cap so the mattress sits on a clean surface (1 mm proud to avoid z-fighting)
  parts.push(
    box(frameW - 0.004, 0.004, frameL - 0.004, 0, bodyTop + 0.002, 0, style === 'wood' ? m.wood : m.fabric),
  )

  // ---- headboard -------------------------------------------------------------------------
  const headT = 0.09
  const headZ = -frameL / 2 - headT / 2 + 0.002 // just behind the frame, tiny overlap
  const headTop = Math.max(headH, platformH + 0.35)
  const headBottom = Math.max(0.0, bodyBottom - 0.02)
  const headHActual = headTop - headBottom

  if (style === 'wood') {
    // solid slab with a small chamfer and a top rail
    parts.push(
      rbox(frameW, headHActual, headT, 0.012, 0, headBottom + headHActual / 2, headZ, m.wood),
    )
    // visible shadow gap where the slab meets the frame
    parts.push(
      box(frameW - 0.02, 0.006, 0.004, 0, headBottom + 0.004, headZ + headT / 2 + 0.001, m.woodDark),
    )
  } else {
    // upholstered: a back slab plus 3 vertical channel tufts with 4 mm gaps
    const backT = 0.045
    const cushionT = headT - backT
    parts.push(
      rbox(frameW, headHActual, backT, 0.008, 0, headBottom + headHActual / 2, headZ - headT / 2 + backT / 2, m.fabric),
    )
    const channels = 3
    const gap = 0.004
    const totalGap = gap * (channels - 1)
    const chW = (frameW - totalGap) / channels
    const chH = headHActual - 0.06
    const chY = headBottom + chH / 2 + 0.03
    const chZ = headZ - headT / 2 + backT + cushionT / 2 + 0.001
    for (let i = 0; i < channels; i++) {
      const x = -frameW / 2 + chW / 2 + i * (chW + gap)
      parts.push(cushion(chW, cushionT, chH, x, chY, chZ, m.fabric, 0.12))
    }
    // small rail under the channels so they don't float above the frame
    parts.push(
      rbox(frameW, 0.03, cushionT + backT, 0.006, 0, headBottom + 0.015, chZ - cushionT / 2 - backT / 2 + 0.002, m.fabric),
    )
  }

  // ---- mattress --------------------------------------------------------------------------
  const mattTop = platformH + mattressH
  parts.push(cushion(mattressW, mattressH, mattressL, 0, platformH + mattressH / 2, 0.0, m.mattress, 0.08))

  // ---- duvet -----------------------------------------------------------------------------
  // covers mattress from 0.35 m below the headboard to the foot
  const duvetStartZ = -frameL / 2 + 0.35
  const duvetEndZ = frameL / 2 - 0.012
  const duvetTop = mattTop + 0.022
  const skirtDepth = 0.22
  const duvetW = mattressW + 0.02

  // the duvet hangs over the sides and foot:
  // top region width = mattress width, plus a fold of 3.5 cm, then skirt down 0.22
  const duvetGeo = drapedShell(
    duvetW,
    frameL,
    duvetStartZ,
    duvetEndZ,
    duvetTop,
    skirtDepth,
    0.028,
    30,
    48,
    true,
    0.02,
  )
  const duvetMesh = new THREE.Mesh(duvetGeo, m.linen)
  duvetMesh.castShadow = true
  duvetMesh.receiveShadow = true
  duvetMesh.name = 'duvet'
  // convert from part list flow: add directly, then convert group later
  const extraMeshes: THREE.Mesh[] = [duvetMesh]

  // ---- foot drape of the duvet ------------------------------------------------------------
  // simple draped flap at the foot (accounts for the foot hanging skirt)
  const footFlapGeo = drapedGeometry(
    duvetW - 0.02,
    frameL,
    duvetEndZ - 0.006,
    duvetEndZ + 0.02,
    duvetTop,
    skirtDepth,
    0.02,
    20,
    8,
    true,
  )
  const footFlap = new THREE.Mesh(footFlapGeo, m.linen)
  footFlap.castShadow = true
  footFlap.receiveShadow = true
  extraMeshes.push(footFlap)

  // ---- pillows ---------------------------------------------------------------------------
  const pillowW = isTwin ? 0.62 : (mattressW > 1.75 ? 0.72 : 0.66)
  const pillowH = 0.17
  const pillowD = 0.46
  const lean = THREE.MathUtils.degToRad(-15)

  // headboard front face z (upholstered cushions / wood slab)
  const headFrontZ = style === 'wood' ? headZ + headT / 2 : headZ - headT / 2 + headT

  // euro shams: 0.65 square, behind, standing up against the headboard
  const shamSize = 0.65
  const shamT = 0.14
  const shamCount = isTwin ? 1 : 2
  const shamY = mattTop + shamSize / 2 - 0.06
  const shamZ = headFrontZ + shamT / 2 - 0.02
  for (let i = 0; i < shamCount; i++) {
    const x = shamCount === 1 ? 0 : (i === 0 ? -1 : 1) * (mattressW / 4 - 0.01)
    parts.push(
      cushion(shamSize, shamSize, shamT, x, shamY, shamZ, m.linen, 0.14, 0),
    )
  }

  // sleeping pillows: leaning back, resting on the mattress and against the shams
  const sleepCount = isTwin ? 1 : 2
  for (let i = 0; i < sleepCount; i++) {
    const x = sleepCount === 1 ? 0 : (i === 0 ? -1 : 1) * (mattressW / 4 - 0.005)
    const cz = shamZ + shamT / 2 + pillowD / 2 - 0.02
    const cy = mattTop + pillowH / 2 + 0.012
    const c = cushion(pillowW, pillowH, pillowD, 0, 0, 0, m.linen, 0.2)
    c.geo.rotateX(lean)
    c.geo.translate(x, cy, cz)
    parts.push(c)
  }

  // lumbar pillow in accent fabric, front and centre
  const lumW = isTwin ? 0.4 : 0.5
  const lumH = 0.24
  const lumD = 0.16
  const lumZ = shamZ + shamT / 2 + pillowD - 0.05
  const lumC = cushion(lumW, lumH, lumD, 0, 0, 0, m.fabricAccent, 0.16)
  lumC.geo.rotateX(THREE.MathUtils.degToRad(-8))
  lumC.geo.translate(0, mattTop + lumH / 2 + 0.02, lumZ)
  parts.push(lumC)

  // ---- throw -----------------------------------------------------------------------------
  if (withThrow) {
    const throwDepth = 0.55
    const throwZ = duvetEndZ - throwDepth / 2 - 0.01
    const throwTop = duvetTop + 0.034
    const tGeo = drapedShell(
      duvetW + 0.05,
      frameL,
      throwZ - throwDepth / 2,
      throwZ + throwDepth / 2,
      throwTop,
      0.26,
      0.026,
      22,
      20,
      true,
      0.022,
    )
    const tMesh = new THREE.Mesh(tGeo, m.fabricAccent)
    tMesh.castShadow = true
    tMesh.receiveShadow = true
    tMesh.name = 'throw'
    extraMeshes.push(tMesh)

    // 2 soft fold ridges across the throw
    for (let i = 0; i < 2; i++) {
      const fz = throwZ - throwDepth / 4 + i * (throwDepth / 3)
      parts.push(
        rbox(duvetW - 0.02, 0.02, 0.05, 0.01, 0, throwTop + 0.006, fz, m.fabricAccent),
      )
    }
  }

  const group = mergeByMaterial(parts, 'bed')
  for (const mesh of extraMeshes) group.add(mesh)
  return group
}
=== END FILE ===