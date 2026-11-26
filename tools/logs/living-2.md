# living iter 2 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":8522,"output_tokens":22120,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0291006,"allowance":0.01746036,"tokens":{"input":8522,"output":22120,"reasoning":16560,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/living.ts ===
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
  str,
  tinted,
  tube
} from '../kit'

// ---------------------------------------------------------------------------------------------
// local helpers
// ---------------------------------------------------------------------------------------------

/** rotate a part about the X axis through a pivot (lean cushions / pillows back) */
function tiltX(part: Part, rad: number, px: number, py: number, pz: number): Part {
  const g = part.geo
  g.translate(-px, -py, -pz)
  g.rotateX(rad)
  g.translate(px, py, pz)
  return part
}

/** lamp shade shell: outer wall + top ring + partial inner wall, open at the bottom */
function shadeShell(rOut: number, h: number, x: number, yBottom: number, z: number, mat: THREE.Material, wall = 0.006, seg = 56): Part {
  const rIn = Math.max(0.005, rOut - wall)
  const profile: [number, number][] = [[rOut, 0], [rOut, h], [rIn, h], [rIn, Math.min(0.012, h * 0.1)]]
  return lathe(profile, x, yBottom, z, mat, seg)
}

/** sphere centred on (x,y,z) */
function ball(r: number, x: number, y: number, z: number, mat: THREE.Material, seg = 24): Part {
  const pts: [number, number][] = []
  const N = 9
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI
    pts.push([Math.sin(a) * r, r - Math.cos(a) * r])
  }
  return lathe(pts, x, y - r, z, mat, seg)
}

/** bevelled solid disc; sx/sz squash it into an ellipse (table tops, plinth feet) */
function disc(r: number, t: number, e: number, x: number, y: number, z: number, sx: number, sz: number, mat: THREE.Material, seg = 64): Part {
  const N = 4
  const ee = Math.min(e, r - 0.002, t / 2 - 0.001)
  const prof: [number, number][] = [[0, 0]]
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 0.5
    prof.push([r - ee + ee * Math.sin(a), ee - ee * Math.cos(a)])
  }
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 0.5
    prof.push([r - ee + ee * Math.cos(a), t - ee + ee * Math.sin(a)])
  }
  prof.push([0, t])
  const g = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg)
  if (sx !== 1 || sz !== 1) g.scale(sx, 1, sz)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** draw a rounded rectangle into a Shape or Path (both live in metres, centred on 0,0) */
function roundedInto(target: THREE.Path, w: number, h: number, r: number): void {
  const x = -w / 2
  const y = -h / 2
  const rr = Math.max(0.001, Math.min(r, w / 2 - 0.002, h / 2 - 0.002))
  target.moveTo(x + rr, y)
  target.lineTo(x + w - rr, y)
  target.quadraticCurveTo(x + w, y, x + w, y + rr)
  target.lineTo(x + w, y + h - rr)
  target.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  target.lineTo(x + rr, y + h)
  target.quadraticCurveTo(x, y + h, x, y + h - rr)
  target.lineTo(x, y + rr)
  target.quadraticCurveTo(x, y, x + rr, y)
}

// ---------------------------------------------------------------------------------------------
// 1 + 2) sofa / armchair (shared carcass builder)
// ---------------------------------------------------------------------------------------------

interface SofaCfg {
  len: number
  depth: number
  seats: number
  backTop: number
}

function buildSofa(p: Params, m: FurnMats, cfg: SofaCfg): THREE.Group {
  const len = num(p, 'len', cfg.len)
  const depth = num(p, 'depth', cfg.depth)
  const seats = Math.max(1, Math.round(num(p, 'seats', cfg.seats)))
  const armStyle = str(p, 'arm', 'track')

  const AW = 0.16 // arm width
  const plinthH = 0.04 // recessed wood base
  const plinthIn = 0.045
  const bodyTop = 0.27 // top of the upholstered deck (under the seat cushions)
  const seatH = 0.16 // gives a 0.43 seat top
  const backD = 0.16
  const backTop = cfg.backTop
  const zFront = depth / 2
  const zBackFront = -depth / 2 + backD

  const parts: Part[] = []

  // recessed wood plinth (runs 20 mm up into the carcass, never coplanar)
  parts.push(rbox(len - 2 * plinthIn, plinthH + 0.02, depth - 2 * plinthIn, 0.004, 0, (plinthH + 0.02) / 2, 0, m.wood))

  // back panel (2 mm narrower than the arms so nothing shares a plane)
  parts.push(rbox(len - 0.004, backTop - plinthH, backD, 0.03, 0, plinthH + (backTop - plinthH) / 2, -depth / 2 + backD / 2, m.fabric))

  // seat deck, tucked 10 mm into each arm
  const deckW = len - 2 * AW + 0.02
  const deckD = zFront - zBackFront + 0.004
  const deckZ = (zFront + zBackFront) / 2 - 0.002
  parts.push(rbox(deckW, bodyTop - plinthH, deckD, 0.018, 0, plinthH + (bodyTop - plinthH) / 2, deckZ, m.fabric))

  // arms: square 'track' or soft bull-nose 'slope'
  const armH = 0.6 - plinthH
  const armR = armStyle === 'slope' ? 0.07 : 0.02
  for (const s of [-1, 1]) {
    parts.push(rbox(AW, armH, deckD, armR, s * (len / 2 - AW / 2), plinthH + armH / 2, deckZ, m.fabric))
  }

  // seat cushions (4 mm shadow gap to the arms, 8 mm between seats)
  const innerW = len - 2 * AW
  const gap = 0.008
  const cw = (innerW - 0.008 - (seats - 1) * gap) / seats
  const seatD = zFront - zBackFront - 0.012
  const seatZ = (zFront + zBackFront) / 2 + 0.002
  for (let i = 0; i < seats; i++) {
    const cx = -innerW / 2 + 0.004 + cw / 2 + i * (cw + gap)
    parts.push(cushion(cw - 0.006, seatH, seatD, cx, bodyTop + seatH / 2, seatZ, m.fabric, 0.2))
  }

  // back cushions, leaning back 12 degrees
  for (let i = 0; i < seats; i++) {
    const cx = -innerW / 2 + 0.004 + cw / 2 + i * (cw + gap)
    const bc = cushion(cw - 0.016, 0.38, 0.2, cx, 0.52, -0.26, m.fabric, 0.14)
    parts.push(tiltX(bc, -0.21, cx, 0.34, -0.3))
  }

  // throw pillows tucked into the corners
  const pillowXs: number[] = innerW > 0.75 ? [-(innerW / 2 - 0.28), innerW / 2 - 0.28] : [-innerW * 0.1]
  const pillowW = pillowXs.length === 2 ? 0.44 : 0.4
  for (let i = 0; i < pillowXs.length; i++) {
    const px = pillowXs[i]
    const py = 0.6
    const pz = -0.12
    const pil = cushion(pillowW, 0.38, 0.15, px, py, pz, m.fabricAccent, 0.3, i % 2 === 0 ? 0.3 : -0.26)
    parts.push(tiltX(pil, -0.28, px, py - 0.19, pz))
  }

  return mergeByMaterial(parts, 'sofa')
}

export function makeSofa(p: Params, m: FurnMats): THREE.Group {
  return buildSofa(p, m, { len: 2.4, depth: 0.98, seats: 3, backTop: 0.74 })
}

export function makeArmchair(p: Params, m: FurnMats): THREE.Group {
  return buildSofa(p, m, { len: 0.85, depth: 0.95, seats: 1, backTop: 0.72 })
}

// ---------------------------------------------------------------------------------------------
// 3) coffee table
// ---------------------------------------------------------------------------------------------

export function makeCoffeeTable(p: Params, m: FurnMats): THREE.Group {
  const shape = str(p, 'shape', 'oval')
  const len = num(p, 'len', 1.25)
  const wid = num(p, 'wid', 0.7)
  const h = num(p, 'h', 0.36)
  const topMat = str(p, 'material', 'wood') === 'stone' ? m.counter : m.wood

  const t = 0.06 // solid thick top
  const edge = 0.022
  const inset = 0.1
  const plinthH = h - t + 0.004 // 4 mm into the top, never coplanar
  const parts: Part[] = []

  if (shape === 'rect') {
    parts.push(rbox(len, t, wid, edge, 0, h - t / 2, 0, topMat))
    parts.push(rbox(len - 2 * inset, plinthH, wid - 2 * inset, 0.012, 0, plinthH / 2, 0, topMat))
  } else {
    const R = shape === 'round' ? Math.min(len, wid) / 2 : len / 2
    const sz = shape === 'round' ? 1 : wid / len
    parts.push(disc(R, t, edge, 0, h - t, 0, 1, sz, topMat, 64))
    parts.push(disc(R - inset, plinthH, 0.01, 0, 0, 0, 1, sz, topMat, 48))
  }

  // styling: two stacked books + a ceramic bowl
  const k = shape === 'round' ? Math.min(len, wid) / len : 1
  parts.push(rbox(0.3, 0.026, 0.22, 0.003, -0.17 * k, h + 0.0125, 0.05, m.fabricAccent, 0.14))
  parts.push(rbox(0.26, 0.022, 0.19, 0.003, -0.155 * k, h + 0.036, 0.045, m.linen, -0.09))
  parts.push(
    lathe(
      [
        [0, 0], [0.045, 0], [0.075, 0.012], [0.1, 0.038], [0.112, 0.058], [0.112, 0.064],
        [0.1, 0.058], [0.078, 0.036], [0.048, 0.012], [0, 0.008]
      ],
      0.27 * k,
      h - 0.0005,
      -0.03,
      m.ceramic,
      40
    )
  )

  return mergeByMaterial(parts, 'coffeeTable')
}

// ---------------------------------------------------------------------------------------------
// 4) media console (+ optional wall TV)
// ---------------------------------------------------------------------------------------------

export function makeMediaConsole(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.0)
  const h = num(p, 'h', 0.5)
  const d = num(p, 'd', 0.42)
  const withTv = bool(p, 'tv', false)
  const doors = Math.max(1, Math.round(num(p, 'doors', 2)))

  const plinthH = 0.05
  const inset = 0.05
  const parts: Part[] = []

  // recessed plinth
  parts.push(rbox(len - 2 * inset, plinthH + 0.02, d - 2 * inset, 0.005, 0, (plinthH + 0.02) / 2, 0, m.woodDark))

  // carcass, front face 6 mm behind the door backs
  parts.push(rbox(len, h - plinthH, d - 0.03, 0.008, 0, plinthH + (h - plinthH) / 2, -0.015, m.wood))

  // fluted doors
  const doorGap = 0.003
  const margin = 0.02
  const doorW = (len - 2 * margin - (doors - 1) * doorGap) / doors
  const doorH = h - plinthH - 0.06
  const doorY = plinthH + 0.03 + doorH / 2
  const doorT = 0.022
  const doorFrontZ = d / 2 - 0.014
  const battR = 0.0115
  const step = 0.022

  for (let i = 0; i < doors; i++) {
    const cx = -len / 2 + margin + doorW / 2 + i * (doorW + doorGap)
    parts.push(rbox(doorW, doorH, doorT, 0.004, cx, doorY, doorFrontZ - doorT / 2, m.wood))
    const half = doorW / 2 - 0.015
    const n = Math.max(1, Math.floor((half * 2) / step))
    const yA = doorY - doorH / 2 + 0.012
    const yB = doorY + doorH / 2 - 0.012
    for (let j = 0; j <= n; j++) {
      const bx = cx - half + j * step
      parts.push(cyl(new THREE.Vector3(bx, yA, doorFrontZ), new THREE.Vector3(bx, yB, doorFrontZ), battR, battR, m.wood, 10))
    }
  }

  // wall mounted TV, 1 mm off the wall plane
  if (withTv) {
    const wall = -d / 2
    parts.push(rbox(1.45, 0.83, 0.03, 0.006, 0, 1.25, wall + 0.016, m.blackMetal))
    parts.push(box(1.41, 0.79, 0.004, 0, 1.25, wall + 0.031, tinted(m.blackMetal, '#05070b')))
  }

  return mergeByMaterial(parts, 'mediaConsole')
}

// ---------------------------------------------------------------------------------------------
// 5) floor lamp (straight or arc)
// ---------------------------------------------------------------------------------------------

export function makeFloorLamp(p: Params, m: FurnMats): THREE.Group {
  const hL = num(p, 'h', 1.6)
  const arc = bool(p, 'arc', false)
  const parts: Part[] = []

  // weighted round base
  parts.push(
    lathe(
      [[0, 0], [0.13, 0], [0.155, 0.006], [0.16, 0.022], [0.15, 0.032], [0.07, 0.038], [0.03, 0.042], [0, 0.042]],
      0,
      0,
      0,
      m.blackMetal,
      48
    )
  )

  const shadeH = 0.3
  const shadeTop = arc ? hL - 0.22 : hL
  const shadeBot = shadeTop - shadeH
  const shadeX = arc ? 0.55 : 0
  const stemTop = arc ? 1.05 : shadeBot + 0.06

  parts.push(cyl(new THREE.Vector3(0, 0.024, 0), new THREE.Vector3(0, stemTop, 0), 0.013, 0.011, m.blackMetal, 20))

  if (arc) {
    // arc arm sweeping over to the shade
    parts.push(
      tube(
        [
          new THREE.Vector3(0, stemTop - 0.03, 0),
          new THREE.Vector3(0, stemTop + 0.25, 0),
          new THREE.Vector3(0.1, shadeTop + 0.12, 0),
          new THREE.Vector3(0.3, shadeTop + 0.06, 0),
          new THREE.Vector3(shadeX, shadeTop + 0.03, 0)
        ],
        0.012,
        m.blackMetal,
        40
      )
    )
    // drop from the arm onto the shade
    parts.push(cyl(new THREE.Vector3(shadeX, shadeTop + 0.04, 0), new THREE.Vector3(shadeX, shadeTop - 0.02, 0), 0.012, 0.012, m.blackMetal, 16))
    // pendant socket + bulb
    parts.push(cyl(new THREE.Vector3(shadeX, shadeTop - 0.01, 0), new THREE.Vector3(shadeX, shadeTop - 0.07, 0), 0.017, 0.015, m.brass, 20))
    parts.push(ball(0.032, shadeX, shadeTop - 0.1, 0, m.glow, 24))
  } else {
    // upright socket + bulb at the top of the stem
    parts.push(cyl(new THREE.Vector3(0, shadeBot + 0.005, 0), new THREE.Vector3(0, shadeBot + 0.075, 0), 0.017, 0.015, m.brass, 20))
    parts.push(ball(0.032, 0, shadeBot + 0.105, 0, m.glow, 24))
  }

  parts.push(shadeShell(0.19, shadeH, shadeX, shadeBot, 0, m.lampShade, 0.006, 56))

  return mergeByMaterial(parts, 'floorLamp')
}

// ---------------------------------------------------------------------------------------------
// 6) table lamp
// ---------------------------------------------------------------------------------------------

export function makeTableLamp(p: Params, m: FurnMats): THREE.Group {
  const hL = num(p, 'h', 0.55)
  const parts: Part[] = []

  // ceramic body
  parts.push(
    lathe(
      [
        [0, 0], [0.07, 0], [0.078, 0.01], [0.09, 0.05], [0.098, 0.12], [0.09, 0.19],
        [0.062, 0.235], [0.032, 0.256], [0.022, 0.265], [0, 0.265]
      ],
      0,
      0,
      0,
      m.ceramic,
      40
    )
  )

  const shadeBot = 0.34
  const shadeH = Math.max(0.16, hL - shadeBot)
  const shadeR = 0.1

  // brass neck + socket
  parts.push(cyl(new THREE.Vector3(0, 0.255, 0), new THREE.Vector3(0, 0.35, 0), 0.007, 0.007, m.brass, 16))
  parts.push(cyl(new THREE.Vector3(0, 0.34, 0), new THREE.Vector3(0, 0.41, 0), 0.017, 0.015, m.brass, 20))
  parts.push(ball(0.028, 0, 0.436, 0, m.glow, 24))

  parts.push(shadeShell(shadeR, shadeH, 0, shadeBot, 0, m.lampShade, 0.005, 48))

  return mergeByMaterial(parts, 'tableLamp')
}

// ---------------------------------------------------------------------------------------------
// 7) rug
// ---------------------------------------------------------------------------------------------

export function makeRug(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.8)
  const wid = num(p, 'wid', 2.0)
  const t = 0.012
  const r = 0.04
  const parts: Part[] = []

  // main slab: 8 mm extrusion + 2 mm bevel top and bottom = 12 mm total
  const shape = new THREE.Shape()
  roundedInto(shape, len, wid, r)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: t - 0.004,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 10
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, 0.002, 0)
  parts.push({ geo: metreUV(geo), mat: m.rug })

  // subtle border band, 10 mm inside the edge, 3 mm tall (1 mm proud of the rug)
  const bandW = 0.06
  const band = new THREE.Shape()
  roundedInto(band, len - 0.02, wid - 0.02, r - 0.01)
  const hole = new THREE.Path()
  roundedInto(hole, len - 0.02 - 2 * bandW, wid - 0.02 - 2 * bandW, Math.max(0.004, r - 0.01 - bandW))
  band.holes.push(hole)
  const bandGeo = new THREE.ExtrudeGeometry(band, { depth: 0.003, bevelEnabled: false, curveSegments: 12 })
  bandGeo.rotateX(-Math.PI / 2)
  bandGeo.translate(0, 0.01, 0)
  parts.push({ geo: metreUV(bandGeo), mat: m.fabric })

  return mergeByMaterial(parts, 'rug')
}
=== END FILE ===