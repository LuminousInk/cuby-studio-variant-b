# living iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":4184,"output_tokens":48000,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0588552,"allowance":0.03531312,"tokens":{"input":4184,"output":48000,"reasoning":43696,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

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
// helpers
// ---------------------------------------------------------------------------------------------

/** rotate a part around the X axis through a pivot (lean cushions / pillows back) */
function tiltX(part: Part, rad: number, px: number, py: number, pz: number): Part {
  const g = part.geo
  g.translate(-px, -py, -pz)
  g.rotateX(rad)
  g.translate(px, py, pz)
  return part
}

/** thin-walled open drum (lamp shade) – a closed shell so no double-sided material is needed */
function drum(rOut: number, height: number, x: number, yBottom: number, z: number, mat: THREE.Material, wall = 0.006, seg = 48): Part {
  const rIn = Math.max(0.004, rOut - wall)
  const profile: [number, number][] = [[rIn, 0], [rOut, 0], [rOut, height], [rIn, height], [rIn, 0]]
  return lathe(profile, x, yBottom, z, mat, seg)
}

/** sphere built from a lathe profile, centred on (x,y,z) */
function ball(r: number, x: number, y: number, z: number, mat: THREE.Material, seg = 18): Part {
  const pts: [number, number][] = []
  const N = 8
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI
    pts.push([Math.sin(a) * r, r - Math.cos(a) * r])
  }
  return lathe(pts, x, y - r, z, mat, seg)
}

/** bevelled disc (table tops / plinth feet), optionally squashed on Z to make an ellipse */
function disc(
  r: number,
  t: number,
  e: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sz: number,
  mat: THREE.Material,
  seg = 64
): Part {
  const N = 4
  const prof: [number, number][] = [[0, 0]]
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 0.5
    prof.push([r - e + e * Math.sin(a), e - e * Math.cos(a)])
  }
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 0.5
    prof.push([r - e + e * Math.cos(a), t - e + e * Math.sin(a)])
  }
  prof.push([0, t])
  const g = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg)
  if (sx !== 1 || sz !== 1) g.scale(sx, 1, sz)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** rounded rectangle shape used by the rug */
function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3)
  s.moveTo(x + rr, y)
  s.lineTo(x + w - rr, y)
  s.quadraticCurveTo(x + w, y, x + w, y + rr)
  s.lineTo(x + w, y + h - rr)
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  s.lineTo(x + rr, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - rr)
  s.lineTo(x, y + rr)
  s.quadraticCurveTo(x, y, x + rr, y)
  return s
}

// ---------------------------------------------------------------------------------------------
// 1 + 2) sofa / armchair (shared builder)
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
  const plinthH = 0.04 // recessed wood base height
  const plinthIn = 0.045
  const bodyTop = 0.27 // top of the upholstered deck (under the seat cushions)
  const backD = 0.16
  const backTop = cfg.backTop
  const zBack = -depth / 2
  const zFront = depth / 2
  const zBackFront = zBack + backD

  const parts: Part[] = []

  // recessed wood plinth (continues 20 mm into the carcass so no faces are coplanar)
  parts.push(rbox(len - 2 * plinthIn, plinthH + 0.02, depth - 2 * plinthIn, 0.004, 0, (plinthH + 0.02) / 2, 0, m.wood))

  // back panel (2 mm narrower than the arms so nothing shares a plane with them)
  const bpY = plinthH + (backTop - plinthH) / 2
  parts.push(rbox(len - 0.004, backTop - plinthH, backD, 0.03, 0, bpY, zBack + backD / 2, m.fabric))

  // seat deck that spans between the arms
  const deckW = len - 2 * AW - 0.002
  const deckD = zFront - zBackFront + 0.004
  const deckZ = (zFront + zBackFront) / 2 - 0.002
  parts.push(rbox(deckW, bodyTop - plinthH, deckD, 0.018, 0, plinthH + (bodyTop - plinthH) / 2, deckZ, m.fabric))

  // arms – square 'track' or soft bull-nose 'slope'
  const armH = 0.6 - plinthH
  const armR = armStyle === 'slope' ? 0.07 : 0.02
  for (const s of [-1, 1]) {
    parts.push(rbox(AW, armH, deckD, armR, s * (len / 2 - AW / 2), plinthH + armH / 2, deckZ, m.fabric))
  }

  // seat cushions
  const innerW = len - 2 * AW
  const gap = 0.008
  const cw = (innerW - 0.008 - (seats - 1) * gap) / seats
  const seatD = zFront - zBackFront - 0.012
  const seatZ = (zFront + zBackFront) / 2 + 0.002
  for (let i = 0; i < seats; i++) {
    const cx = -innerW / 2 + 0.004 + cw / 2 + i * (cw + gap)
    parts.push(cushion(cw - 0.006, 0.14, seatD, cx, bodyTop + 0.07, seatZ, m.fabric, 0.2))
  }

  // back cushions, leaning back 12°
  for (let i = 0; i < seats; i++) {
    const cx = -innerW / 2 + 0.004 + cw / 2 + i * (cw + gap)
    const bc = cushion(cw - 0.016, 0.38, 0.2, cx, 0.53, -0.26, m.fabric, 0.14)
    parts.push(tiltX(bc, -0.21, cx, 0.35, -0.3))
  }

  // throw pillows resting in the corners
  const pillowXs: number[] = innerW > 0.75 ? [-(innerW / 2 - 0.26), innerW / 2 - 0.26] : [-innerW * 0.12]
  const pillowW = pillowXs.length === 2 ? 0.44 : 0.4
  for (let i = 0; i < pillowXs.length; i++) {
    const px = pillowXs[i]
    const py = 0.615
    const pz = -0.12
    const pil = cushion(pillowW, 0.42, 0.15, px, py, pz, m.fabricAccent, 0.3, i % 2 === 0 ? 0.32 : -0.28)
    parts.push(tiltX(pil, -0.3, px, py, pz))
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

  const t = 0.06 // solid top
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

  // styling: two books + a ceramic bowl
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

  // carcass (front face 15 mm behind the door fronts)
  const bodyD = d - 0.03
  const bodyZ = -0.015
  parts.push(rbox(len, h - plinthH, bodyD, 0.008, 0, plinthH + (h - plinthH) / 2, bodyZ, m.wood))

  // fluted doors
  const doorGap = 0.003
  const margin = 0.02
  const doorW = (len - 2 * margin - (doors - 1) * doorGap) / doors
  const doorH = h - plinthH - 0.06
  const doorY = plinthH + 0.03 + doorH / 2
  const doorT = 0.022
  const doorFrontZ = 0.196
  const battR = 0.0115
  const step = 0.023

  for (let i = 0; i < doors; i++) {
    const cx = -len / 2 + margin + doorW / 2 + i * (doorW + doorGap)
    parts.push(rbox(doorW, doorH, doorT, 0.004, cx, doorY, doorFrontZ - doorT / 2, m.wood))
    const half = doorW / 2 - 0.015
    const n = Math.max(1, Math.floor((half * 2) / step))
    for (let j = 0; j <= n; j++) {
      const bx = cx - half + j * step
      parts.push(
        cyl(
          new THREE.Vector3(bx, doorY - doorH / 2 + 0.01, doorFrontZ),
          new THREE.Vector3(bx, doorY + doorH / 2 - 0.01, doorFrontZ),
          battR,
          battR,
          m.wood,
          10
        )
      )
    }
  }

  // wall mounted TV
  if (withTv) {
    const wall = -d / 2
    parts.push(rbox(1.45, 0.83, 0.03, 0.006, 0, 1.25, wall + 0.016, m.blackMetal))
    parts.push(box(1.41, 0.79, 0.004, 0, 1.25, wall + 0.0315, tinted(m.blackMetal, '#05070b')))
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
      [[0, 0], [0.13, 0], [0.155, 0.006], [0.16, 0.02], [0.15, 0.03], [0.06, 0.036], [0.028, 0.04], [0, 0.04]],
      0,
      0,
      0,
      m.blackMetal,
      40
    )
  )

  const shadeX = arc ? 0.55 : 0
  const shadeTop = arc ? hL - 0.13 : hL
  const shadeBot = shadeTop - 0.3
  const stemTop = arc ? shadeTop - 0.17 : shadeBot + 0.04

  parts.push(cyl(new THREE.Vector3(0, 0.025, 0), new THREE.Vector3(0, stemTop, 0), 0.013, 0.011, m.blackMetal, 20))

  if (arc) {
    parts.push(
      tube(
        [
          new THREE.Vector3(0, stemTop, 0),
          new THREE.Vector3(0.004, stemTop + 0.17, 0),
          new THREE.Vector3(0.07, stemTop + 0.26, 0),
          new THREE.Vector3(0.22, shadeTop + 0.08, 0),
          new THREE.Vector3(0.42, shadeTop + 0.06, 0),
          new THREE.Vector3(shadeX, shadeTop, 0)
        ],
        0.012,
        m.blackMetal,
        40
      )
    )
  }

  parts.push(drum(0.19, 0.3, shadeX, shadeBot, 0, m.lampShade, 0.006, 56))
