import * as THREE from 'three'
import { canvasTex, texSet } from '../../engine/materials'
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
  tube,
} from '../kit'
import { clothShell, pillow } from '../cloth'
import { wovenRug } from './rugPattern'
import { abstractArt } from './decor'
import { tvScreenMaterial } from '../screens'

// ---------------------------------------------------------------------------------------------
// Living-room generators: sofa / armchair (shared carcass), coffee table, media console,
// floor + table lamps, rug. Kit contract: metres, Y up, origin = footprint centre on the floor,
// item faces +Z, only FurnMats materials (plus tinted accents).
// ---------------------------------------------------------------------------------------------

/** rotate a part about the X axis through a pivot (lean cushions / pillows back) */
function tiltX(part: Part, rad: number, px: number, py: number, pz: number): Part {
  part.geo.translate(-px, -py, -pz).rotateX(rad).translate(px, py, pz)
  return part
}

/** lamp shade shell: outer wall + top ring + partial inner wall, open at the bottom */
function shadeShell(rOut: number, h: number, x: number, yBottom: number, z: number, mat: THREE.Material, wall = 0.006, seg = 56): Part {
  const rIn = Math.max(0.005, rOut - wall)
  return lathe([[rOut, 0], [rOut, h], [rIn, h], [rIn, Math.min(0.012, h * 0.1)]], x, yBottom, z, mat, seg)
}

/** sphere centred on (x,y,z), revolved from a 9-arc profile */
function ball(r: number, x: number, y: number, z: number, mat: THREE.Material, seg = 24): Part {
  const pts: [number, number][] = []
  for (let i = 0; i <= 9; i++) {
    const a = (i / 9) * Math.PI
    pts.push([Math.sin(a) * r, r - Math.cos(a) * r])
  }
  return lathe(pts, x, y - r, z, mat, seg)
}

/** bevelled solid disc; sx/sz squash it into an ellipse (table tops) */
function disc(r: number, t: number, e: number, x: number, y: number, z: number, sx: number, sz: number, mat: THREE.Material, seg = 64): Part {
  const ee = Math.min(e, r - 0.002, t / 2 - 0.001)
  const prof: [number, number][] = [[0, 0]]
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * Math.PI * 0.5
    prof.push([r - ee + ee * Math.sin(a), ee - ee * Math.cos(a)])
  }
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * Math.PI * 0.5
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
  const style = str(p, 'style', '')
  const modern = style === 'track'
  const platform = style === 'platform'
  const midcentury = style === 'midcentury'
  const cloud = style === 'cloud'
  const tailored = bool(p, 'tailored', false)
  const boucle = p.upholstery === 'boucle' ? boucleFabric(m.fabric) : undefined
  const upholstery = boucle ? (typeof p.boucleTone === 'string' ? tinted(boucle, p.boucleTone) : boucle)
    : str(p, 'material', 'fabric') === 'leather' ? m.leather : modern ? (m.sofaFabric ?? m.fabric) : m.fabric

  const AW = cloud ? Math.min(0.25, len * 0.16) : platform || midcentury ? 0.12 : 0.16 // arm width
  const plinthH = midcentury ? 0.17 : platform ? 0.105 : modern ? 0.065 : 0.04 // recessed wood base
  const plinthIn = 0.045
  const bodyTop = platform ? 0.21 : 0.27 // top of the upholstered deck (under the seat cushions)
  const seatH = 0.16 // gives a 0.43 seat top
  const backD = 0.16
  const backTop = platform ? 0.6 : cloud ? 0.72 : modern ? 0.70 : cfg.backTop
  const zFront = depth / 2
  const zBackFront = -depth / 2 + backD
  const parts: Part[] = []

  // recessed wood plinth (runs 20 mm up into the carcass, never coplanar)
  if (platform && tailored) {
    parts.push(rbox(len - 0.10, 0.125, depth - 0.10, 0.012, 0, 0.0625, 0, m.woodDark))
  } else if (midcentury || platform) {
    const wood = midcentury ? m.woodDark : m.wood
    const top = plinthH + 0.025
    parts.push(rbox(len - 0.055, 0.055, depth - 0.036, 0.014, 0, plinthH, 0, wood))
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      parts.push(cyl(new THREE.Vector3(x * (len / 2 - 0.10), top, z * (depth / 2 - 0.10)),
        new THREE.Vector3(x * (len / 2 - 0.06), 0, z * (depth / 2 - 0.07)), 0.028, 0.015, wood, 12))
    }
  } else if (modern && bool(p, 'legs', false)) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      parts.push(rbox(0.073, plinthH + 0.02, 0.073, 0.008, x * (len / 2 - 0.12), (plinthH + 0.02) / 2, z * (depth / 2 - 0.12), m.woodDark))
    }
  } else {
    parts.push(rbox(len - 2 * plinthIn, plinthH + 0.02, depth - 2 * plinthIn, 0.004, 0, (plinthH + 0.02) / 2, 0, modern ? m.woodDark : m.wood))
  }

  // back panel (2 mm narrower than the arms so nothing shares a plane)
  parts.push(rbox(len - 0.004, backTop - plinthH, backD, cloud ? 0.077 : 0.03, 0, plinthH + (backTop - plinthH) / 2, -depth / 2 + backD / 2, upholstery))

  // seat deck, tucked 10 mm into each arm
  const deckD = zFront - zBackFront + 0.004
  const deckZ = (zFront + zBackFront) / 2 - 0.002
  parts.push(rbox(len - 2 * AW + 0.02, bodyTop - plinthH, deckD, 0.018, 0, plinthH + (bodyTop - plinthH) / 2, deckZ, upholstery))

  // arms: square 'track' or soft bull-nose 'slope'
  const armH = (platform ? 0.44 : midcentury ? 0.51 : modern ? 0.56 : 0.60) - plinthH
  const armR = cloud ? Math.min(0.119, AW * 0.48) : armStyle === 'slope' ? 0.07 : 0.02
  for (const s of [-1, 1]) parts.push(rbox(AW, armH, deckD, armR, s * (len / 2 - AW / 2), plinthH + armH / 2, deckZ, platform ? m.wood : upholstery))

  // seat cushions (4 mm shadow gap to the arms, 8 mm between seats)
  const innerW = len - 2 * AW
  const gap = 0.008
  const cw = (innerW - 0.008 - (seats - 1) * gap) / seats
  const seatD = zFront - zBackFront - 0.012
  const seatZ = (zFront + zBackFront) / 2 + 0.002
  for (let i = 0; i < seats; i++) {
    const cx = -innerW / 2 + 0.004 + cw / 2 + i * (cw + gap)
    parts.push(cushion(cw - 0.006, seatH, seatD, cx, bodyTop + seatH / 2, seatZ, upholstery, tailored ? 0.09 : 0.2, 0,
      tailored ? { sag: 0.012, bulge: 0.006, welt: 0.003, seed: i } : undefined))
  }

  // back cushions, leaning back 12 degrees
  for (let i = 0; i < seats; i++) {
    const cx = -innerW / 2 + 0.004 + cw / 2 + i * (cw + gap)
    parts.push(tiltX(cushion(cw - 0.016, 0.38, 0.2, cx, platform && tailored ? 0.47 : 0.52, -0.26, upholstery, 0.14, 0,
      tailored ? { sag: 0.008, bulge: 0.006, welt: 0.003, seed: i + 3, channels: midcentury ? 2 : 0 } : undefined), -0.21, cx, 0.34, -0.3))
  }

  // throw pillows tucked into the corners
  const pillowXs = innerW > 0.75 ? [-(innerW / 2 - 0.28), innerW / 2 - 0.28] : [-innerW * 0.1]
  const unscaledPillow = pillowXs.length === 2 ? 0.44 : 0.4
  const pillowW = cloud ? Math.min(unscaledPillow, innerW - 0.06) : unscaledPillow
  for (let i = 0; i < pillowXs.length; i++) {
    const px = pillowXs[i]!
    const py = 0.6
    const pz = -0.12
    const pil = tailored ? pillow(pillowW, platform ? 0.28 : 0.38, 0.15, m.fabricAccent, 4 + i, 0.026)
      : cushion(pillowW, 0.38, 0.15, px, py, pz, m.fabricAccent, 0.3, i % 2 === 0 ? 0.3 : -0.26)
    if (tailored) pil.geo.rotateZ(i ? 0.18 : -0.18).translate(px, platform ? py - 0.084 : py, pz)
    parts.push(tiltX(pil, -0.28, px, py - 0.19, pz))
  }

  return mergeByMaterial(parts, 'sofa')
}

export function makeSofa(p: Params, m: FurnMats): THREE.Group {
  return buildSofa(p, m, { len: 2.4, depth: 0.98, seats: 3, backTop: 0.74 })
}

const boucleMaterials = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>()

export function boucleFabric(fabric: THREE.Material): THREE.Material {
  if (!(fabric instanceof THREE.MeshStandardMaterial)) return fabric
  const existing = boucleMaterials.get(fabric)
  if (existing) return existing
  const { map, normalMap, arm } = texSet('boucle_detail')
  const material = fabric.clone()
  material.color.set('#e7ddcc')
  material.map = map
  material.normalMap = normalMap
  material.roughnessMap = material.aoMap = arm
  material.normalScale.setScalar(0.82)
  material.roughness = 1
  if (material instanceof THREE.MeshPhysicalMaterial) {
    material.sheen = 0.22
    material.sheenRoughness = 0.88
    material.sheenColor.set('#e1cfb9')
  }
  boucleMaterials.set(fabric, material)
  return material
}

export function makeArmchair(p: Params, m: FurnMats): THREE.Group {
  if (p.style === 'oak-lounge' || p.style === 'sling') {
    const w = num(p, 'len', 0.72), d = num(p, 'depth', 0.76)
    const seat = num(p, 'seatH', 0.40)
    const sling = p.style === 'sling'
    const wood = m.wood, fabric = p.upholstery === 'linen' ? m.linen : boucleFabric(m.fabric)
    const parts: Part[] = []
    if (sling) {
      const surface = clothShell(16, 25, (u, v) => {
        const x = (u - 0.5) * (w - 0.12)
        const z = d * (-0.46 + v * 0.79)
        const rise = Math.max(0, (-z / d - 0.035) / 0.425)
        const sag = 0.053 * Math.sin(Math.PI * u) * (1 - rise)
        const roll = Math.max(0, (v - 0.93) / 0.07)
        return [x, seat + 0.33 * rise ** 1.44 - sag - 0.021 * roll ** 2, z]
      }, 0.011)
      parts.push({ geo: metreUV(surface), mat: m.leather })
      surface.dispose()
      parts.push(rbox(w - 0.10, 0.038, 0.038, 0.012, 0, seat + 0.33, -d * 0.43, wood))
    } else {
      const fitted = p.upholstery === 'linen'
      parts.push(cushion(w - 0.12, 0.125, d * 0.66, 0, seat, d * 0.06, fabric, 0.23, 0,
        fitted ? { sag: 0.012, bulge: 0.006, welt: 0.003, seed: 5 } : undefined))
      if (!fitted) {
        const seam = new THREE.Path()
        roundedInto(seam, w - 0.123, d * 0.657, 0.038)
        parts.push(tube(seam.getPoints(3).map(({ x, y }) => new THREE.Vector3(x, 0.402, y + d * 0.06)), 0.0035, fabric, 32))
      }
      parts.push(tiltX(cushion(w - 0.136, 0.32, 0.105, 0, seat + 0.20, -d * 0.28, fabric, 0.26),
        -0.23, 0, seat + 0.08, -d * 0.25))
    }
    for (const x of [-1, 1]) {
      const rail = x * (w / 2 - 0.05)
      parts.push(rbox(0.071, 0.04, d * 0.78, 0.018, rail, 0.555, -d * 0.06, wood))
      parts.push(rbox(0.045, 0.039, d * 0.70, 0.01, rail, seat - 0.065, -d * 0.035, wood))
      parts.push(cyl(new THREE.Vector3(rail, 0.55, d * 0.26), new THREE.Vector3(rail * 1.08, 0, d * 0.39), 0.026, 0.016, wood, 12))
      parts.push(cyl(new THREE.Vector3(rail, 0.74, -d * 0.43), new THREE.Vector3(rail * 1.08, 0, -d * 0.36), 0.025, 0.017, wood, 12))
    }
    parts.push(rbox(w - 0.10, 0.044, 0.049, 0.012, 0, seat - 0.067, d * 0.29, wood))
    return mergeByMaterial(parts, 'oak lounge chair')
  }
  if (p.style === 'tub') {
    const w = num(p, 'len', 0.79), d = num(p, 'depth', 0.77)
    const fabric = tinted(boucleFabric(m.fabric), str(p, 'boucleTone', '#b39278'))
    const parts: Part[] = [
      rbox(w * 0.82, 0.16, d * 0.75, 0.078, 0, 0.107, 0, fabric),
      cushion(w * 0.72, 0.15, d * 0.65, 0, 0.355, 0.066, fabric, 0.17, 0,
        { sag: 0.012, bulge: 0.007, welt: 0.003, seed: 2 }),
    ]
    // An upholstered tub wraps continuously around the seat. The arms fall toward the opening.
    const arch: [number, number][] = [[0.32, 0.09], [0.37, 0.13], [0.41, 0.33], [0.405, 0.63],
      [0.38, 0.70], [0.35, 0.72], [0.32, 0.69], [0.30, 0.60], [0.31, 0.37], [0.29, 0.16], [0.32, 0.09]]
    const start = Math.PI * 0.34, sweep = Math.PI * 1.32
    const scaleX = w / 0.83, scaleZ = d / 0.83
    const shape = new THREE.LatheGeometry(arch.map(([r, y]) => new THREE.Vector2(r, y)), 36, start, sweep)
    const fit = (g: THREE.BufferGeometry) => {
      const pos = g.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const r = Math.hypot(pos.getX(i), pos.getZ(i)), h = pos.getY(i)
        const forward = r ? Math.max(0, (pos.getZ(i) / r + 0.24) / 0.73) : 0
        pos.setXYZ(i, pos.getX(i) * scaleX, h - forward * 0.21 * (h / 0.72) ** 2, pos.getZ(i) * scaleZ)
      }
      g.computeVertexNormals()
      parts.push({ geo: metreUV(g), mat: fabric })
    }
    fit(shape)
    const cap = new THREE.Shape(arch.map(([r, y]) => new THREE.Vector2(r, y)))
    fit(new THREE.ShapeGeometry(cap).rotateY(start - Math.PI / 2))
    const far = new THREE.ShapeGeometry(cap).rotateY(start + sweep - Math.PI / 2)
    const index = far.index!
    for (let i = 0; i < index.count; i += 3) {
      const first = index.getX(i)
      index.setX(i, index.getX(i + 1)).setX(i + 1, first)
    }
    fit(far)
    return mergeByMaterial(parts, 'bouclé tub chair')
  }
  if (p.style === 'rattan') {
    const w = num(p, 'len', 0.78), d = num(p, 'depth', 0.80)
    const parts = [cushion(w * 0.79, 0.105, d * 0.71, 0, 0.41, 0.025, m.fabric, 0.27)]
    const shell = new THREE.LatheGeometry([
      new THREE.Vector2(0.39, 0), new THREE.Vector2(0.43, 0.34),
      new THREE.Vector2(0.415, 0.36), new THREE.Vector2(0.38, 0.354),
      new THREE.Vector2(0.36, 0.05), new THREE.Vector2(0.39, 0),
    ], 30, Math.PI * 0.43, Math.PI * 1.14)
    shell.scale(w / 0.86, 1, d / 0.86).translate(0, 0.34, 0)
    parts.push({ geo: metreUV(shell), mat: (m.rattan ?? m.wood) })
    parts.push(cushion(w * 0.70, 0.21, 0.095, 0, 0.565, -d * 0.32, m.fabric, 0.24))
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      parts.push(cyl(new THREE.Vector3(x * w * 0.27, 0.38, z * d * 0.25),
        new THREE.Vector3(x * w * 0.39, 0, z * d * 0.34), 0.024, 0.017, m.wood, 10))
    }
    return mergeByMaterial(parts, 'rattan armchair')
  }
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
  const finish = str(p, 'material', 'wood')
  const topMat = finish === 'stone' ? m.counter : finish === 'walnut' ? m.woodDark : m.wood

  const legged = bool(p, 'legged', false)
  const t = legged ? 0.034 : 0.06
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
    if (legged) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2 * Math.PI / 3 + Math.PI / 2
        const x = Math.cos(a) * R, z = Math.sin(a) * R * sz
        parts.push(cyl(new THREE.Vector3(x * 0.63, h - t + 0.005, z * 0.63),
          new THREE.Vector3(x * 0.82, 0, z * 0.82), 0.025, 0.015, topMat, 14))
      }
    } else parts.push(disc(R - inset, plinthH, 0.01, 0, 0, 0, 1, sz, topMat, 48))
    if (shape === 'organic') {
      for (const { geo } of parts) {
        const positions = geo.getAttribute('position')
        for (let i = 0; i < positions.count; i++) {
          const x = positions.getX(i), z = positions.getZ(i)
          const angle = Math.atan2(z / sz, x)
          const radius = 0.96 + 0.048 * Math.sin(3 * angle + 0.8) + 0.028 * Math.cos(2 * angle)
          positions.setX(i, x * radius)
          positions.setZ(i, z * radius)
        }
        geo.computeVertexNormals()
      }
    }
  }

  return mergeByMaterial(parts, 'coffeeTable')
}

const litPrints = new Map<THREE.Material, THREE.MeshStandardMaterial>()

function screenParts(p: Params, m: FurnMats, centerY: number, back: number): Part[] {
  const width = num(p, 'modelWidth', 1.45)
  const height = num(p, 'modelHeight', 0.83)
  const depth = num(p, 'modelDepth', 0.038)
  const artwork = str(p, 'tvArt', '')
  const framed = !!artwork || bool(p, 'tvFrame', false)
  const bezel = framed ? 0.018 : 0.009
  let screen = tvScreenMaterial(m.mirror)
  if (artwork) {
    const print = abstractArt(artwork, (width - 2 * bezel) / (height - 2 * bezel))
    let lit = litPrints.get(print)
    if (!lit) {
      lit = print.clone()
      lit.name = 'TV ambient art'
      lit.color.set('#c5b7a0')
      lit.emissive.set('#f4e3d0')
      lit.emissiveMap = print.map
      lit.emissiveIntensity = 0.17
      lit.bumpMap = null
      lit.roughness = 0.81
      litPrints.set(print, lit)
    }
    screen = lit
  }
  return [
    rbox(width, height, depth, 0.004, 0, centerY, back + depth / 2, framed ? m.wood : m.blackMetal),
    { geo: new THREE.PlaneGeometry(width - 2 * bezel, height - 2 * bezel)
      .translate(0, centerY, back + depth + 0.001), mat: screen },
  ]
}

/** Wall-mounted 65-inch display. The origin is its lower back edge. */
export function makeTv(p: Params, m: FurnMats): THREE.Group {
  const height = num(p, 'modelHeight', 0.83)
  return mergeByMaterial(screenParts(p, m, height / 2, 0), 'tv')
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

  // fluted doors: slab + half-round battens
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

  if (withTv) parts.push(...screenParts(p, m, 1.25, -d / 2 + 0.001))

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
      0, 0, 0, p.base === 'stone' ? m.counter : p.base === 'wood' ? m.woodDark : m.blackMetal, 48,
    ),
  )

  const shadeH = p.shade === 'washi' ? 0.55 : p.shade === 'paper' ? 0.39 : 0.3
  const shadeTop = arc ? hL - 0.22 : hL
  const shadeBot = shadeTop - shadeH
  const shadeX = arc ? 0.55 : 0
  const stemTop = arc ? 1.05 : shadeBot + 0.06

  parts.push(cyl(new THREE.Vector3(0, 0.024, 0), new THREE.Vector3(0, stemTop, 0), 0.013, 0.011, p.stem === 'brass' ? m.brass : p.stem === 'wood' ? m.woodDark : m.blackMetal, 20))

  if (arc) {
    // arm sweeping over to the shade, then a short drop, socket and bulb
    parts.push(
      tube(
        [
          new THREE.Vector3(0, stemTop - 0.03, 0),
          new THREE.Vector3(0, stemTop + 0.25, 0),
          new THREE.Vector3(0.1, shadeTop + 0.12, 0),
          new THREE.Vector3(0.3, shadeTop + 0.06, 0),
          new THREE.Vector3(shadeX, shadeTop + 0.03, 0),
        ],
        0.012,
        m.blackMetal,
        40,
      ),
    )
    parts.push(cyl(new THREE.Vector3(shadeX, shadeTop + 0.04, 0), new THREE.Vector3(shadeX, shadeTop - 0.02, 0), 0.012, 0.012, m.blackMetal, 16))
    parts.push(cyl(new THREE.Vector3(shadeX, shadeTop - 0.01, 0), new THREE.Vector3(shadeX, shadeTop - 0.07, 0), 0.017, 0.015, m.brass, 20))
    parts.push(ball(0.032, shadeX, shadeTop - 0.1, 0, m.glow, 24))
  } else {
    // upright socket + bulb at the top of the stem
    parts.push(cyl(new THREE.Vector3(0, shadeBot + 0.005, 0), new THREE.Vector3(0, shadeBot + 0.075, 0), 0.017, 0.015, m.brass, 20))
    parts.push(ball(0.032, 0, shadeBot + 0.105, 0, m.glow, 24))
  }

  if (p.shade === 'paper' || p.shade === 'washi') {
    const profile = Array.from({ length: 25 }, (_, i): [number, number] => {
      const u = i / 24
      const radius = p.shade === 'washi' ? 0.125 + 0.008 * Math.sin(Math.PI * u) : 0.19 * Math.sin(Math.PI * (0.17 + 0.66 * u))
      return [radius * (i % 2 ? 0.94 : 1), shadeH * u]
    })
    parts.push(lathe(profile, shadeX, shadeBot, 0, m.paper ?? m.lampShade, 32))
  } else parts.push(shadeShell(0.19, shadeH, shadeX, shadeBot, 0, m.lampShade, 0.006, 56))
  if (bool(p, 'boundShade', false)) {
    const trim: [number, number][] = [[0.184, 0], [0.191, 0], [0.191, 0.006], [0.184, 0.006]]
    parts.push(lathe(trim, shadeX, shadeBot, 0, m.woodDark, 44))
    parts.push(lathe(trim, shadeX, shadeBot + shadeH - 0.006, 0, m.woodDark, 44))
  }

  const lamp = mergeByMaterial(parts, 'floorLamp')
  lamp.userData.lightSource = [shadeX, arc ? shadeTop - 0.1 : shadeBot + 0.105, 0]
  return lamp
}

// ---------------------------------------------------------------------------------------------
// 6) table lamp
// ---------------------------------------------------------------------------------------------
export function makeTableLamp(p: Params, m: FurnMats): THREE.Group {
  const hL = num(p, 'h', 0.55)
  const parts: Part[] = []
  const style = str(p, 'style', 'ceramic')
  function assemble(sourceY: number): THREE.Group {
    const lamp = mergeByMaterial(parts, 'tableLamp')
    lamp.userData.lightSource = [0, sourceY, 0]
    return lamp
  }
  if (style === 'terracotta' || style === 'woven' || style === 'plaster') {
    const woven = style === 'woven'
    const shade = woven ? m.rattan ?? m.lampShade : m.lampShade
    const body = style === 'terracotta' ? tinted(m.ceramic, '#ad6648') : style === 'plaster' ? m.plaster ?? m.ceramic : m.wood
    const r = style === 'terracotta' ? 0.116 : style === 'plaster' ? 0.15 : 0.139
    const base = style === 'terracotta'
      ? [[0, 0], [0.077, 0], [0.094, 0.072], [0.079, 0.164], [0.03, 0.208], [0.029, 0.26]]
      : [[0, 0], [0.079, 0], [0.089, 0.011], [0.065, 0.053], [0.046, 0.114], [0.04, 0.26]]
    parts.push(lathe(base as [number, number][], 0, 0, 0, body, 28))
    parts.push(lathe([[r - 0.006, 0.25], [r, 0.25], [r - 0.002, 0.259],
      [woven ? r * 0.58 : r * 0.79, hL], [woven ? r * 0.54 : r * 0.75, hL], [r - 0.006, 0.25]],
    0, 0, 0, shade, 32))
    const sourceY = (hL + 0.25) / 2
    parts.push(ball(0.021, 0, sourceY, 0, m.glow, 16))
    return assemble(sourceY)
  }
  if (style === 'paper' || style === 'mushroom') {
    const h = num(p, 'h', 0.46)
    const paper = style === 'paper'
    const stem = paper ? m.woodDark : m.brass
    parts.push(lathe([[0, 0], [0.085, 0], [0.087, 0.016], [0.043, 0.032], [0.023, 0.052], [0.021, h * 0.64]],
      0, 0, 0, stem, 28))
    const shade = Array.from({ length: paper ? 37 : 15 }, (_, i, points = paper ? 36 : 14): [number, number] => {
      const u = i / points
      const radius = (paper ? 0.139 * Math.sin(Math.PI * (0.17 + 0.66 * u)) : 0.155 * Math.sqrt(1 - u * u))
      return [Math.max(0.006, radius * (paper && i % 2 ? 0.92 : 1)), h * (0.43 + 0.57 * u)]
    })
    parts.push(lathe(shade, 0, 0, 0, paper ? (m.paper ?? m.lampShade) : m.lampShade, 32))
    parts.push(ball(0.021, 0, h * 0.66, 0, m.glow, 16))
    return assemble(h * 0.66)
  }

  // ceramic body
  parts.push(
    lathe(
      [
        [0, 0], [0.07, 0], [0.078, 0.01], [0.09, 0.05], [0.098, 0.12], [0.09, 0.19],
        [0.062, 0.235], [0.032, 0.256], [0.022, 0.265], [0, 0.265],
      ],
      0, 0, 0, m.ceramic, 40,
    ),
  )

  const shadeBot = 0.34
  const shadeH = Math.max(0.16, hL - shadeBot)

  // brass neck + socket
  parts.push(cyl(new THREE.Vector3(0, 0.255, 0), new THREE.Vector3(0, 0.35, 0), 0.007, 0.007, m.brass, 16))
  parts.push(cyl(new THREE.Vector3(0, 0.34, 0), new THREE.Vector3(0, 0.41, 0), 0.017, 0.015, m.brass, 20))
  parts.push(ball(0.028, 0, 0.436, 0, m.glow, 24))

  parts.push(shadeShell(0.1, shadeH, 0, shadeBot, 0, m.lampShade, 0.005, 48))

  return assemble(0.436)
}

// ---------------------------------------------------------------------------------------------
// 7) Rug: a 10 mm woven edge and a thin binding inset into the pile.
export const RUG_HEIGHT = 0.01

export function makeRug(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.8)
  const wid = num(p, 'wid', 2.0)
  const pattern = str(p, 'pattern', 'plain')
  const field = str(p, 'field', '')
  const material = p.kind === 'mat' ? m.linen : field ? tinted(m.rug, field) : m.rug
  const edgeRadius = 0.04
  const bevel = 0.003
  const shape = new THREE.Shape()
  if (pattern === 'carved') {
    const x = len / 2 - bevel, z = wid / 2 - bevel
    shape.moveTo(-x * 0.81, -z).bezierCurveTo(-x * 0.18, -z, -x * 0.07, -z * 0.80, x * 0.60, -z * 0.91)
    shape.bezierCurveTo(x * 1.10, -z, x, -z * 0.56, x, z * 0.44)
      .quadraticCurveTo(x, z, x * 0.56, z).bezierCurveTo(x * 0.16, z, -x * 0.4, z * 0.81, -x * 0.70, z * 0.86)
      .quadraticCurveTo(-x, z * 0.88, -x, z * 0.30).quadraticCurveTo(-x * 1.03, -z, -x * 0.81, -z).closePath()
  } else roundedInto(shape, len - 2 * bevel, wid - 2 * bevel, edgeRadius)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: RUG_HEIGHT - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  })
  geo.rotateX(-Math.PI / 2).translate(0, bevel, 0)
  const outline = shape.getPoints(6)
  if (outline[0].equals(outline[outline.length - 1])) outline.pop()
  const withOutline = (group: THREE.Group) => {
    group.userData.rugOutline = outline.map(({ x, y }) => [x, -y])
    return group
  }
  const painted = p.woven === true
  if (pattern === 'diamond' || painted) {
    const rug = new THREE.Mesh(metreUV(geo), painted ? wovenRug(material, p, wid) : diamondRug(material))
    const positions = geo.getAttribute('position')
    const uvs = new Float32Array(positions.count * 2)
    for (let i = 0; i < positions.count; i++) {
      uvs[i * 2] = positions.getX(i) / len + 0.5
      uvs[i * 2 + 1] = positions.getZ(i) / wid + 0.5
    }
    geo.setAttribute('uv3', new THREE.BufferAttribute(uvs, 2))
    rug.receiveShadow = true
    const group = new THREE.Group()
    group.name = painted ? 'woven rug' : 'diamond rug'
    group.add(rug)
    return withOutline(group)
  }
  if (p.kind === 'mat' || pattern === 'jute') return withOutline(mergeByMaterial([{ geo: metreUV(geo), mat: material }], 'rug'))
  // A flush stitched binding, lifted 0.4 mm to keep the two surfaces from fighting.
  const band = new THREE.Shape()
  roundedInto(band, len - 0.028, wid - 0.028, edgeRadius - 0.008)
  const hole = new THREE.Path()
  const border = num(p, 'border', 0.022)
  roundedInto(hole, len - 0.028 - 2 * border, wid - 0.028 - 2 * border, edgeRadius - 0.02)
  band.holes.push(hole)
  const binding = new THREE.ShapeGeometry(band, 6)
  binding.rotateX(-Math.PI / 2).translate(0, RUG_HEIGHT + (Boolean(p.field ?? p.border ?? p.lineW) ? 0.0012 : 0.0004), 0)
  const line = str(p, 'line', '')
  const bindingMat = line ? tinted(m.fabricAccent, line) : pattern === 'border' ? m.fabricAccent : m.fabric
  const parts: Part[] = [{ geo: metreUV(geo), mat: material }, { geo: metreUV(binding), mat: bindingMat }]
  if (pattern === 'stripe' || pattern === 'grid') {
    const mark = line ? bindingMat : m.fabricAccent
    const width = num(p, 'lineW', 0.009)
    const offsets = width > 0.025 ? [0.15, 0.15 + width * 1.5, 0.15 + width * 3] : [0.14, 0.18, 0.24]
    for (const end of [-1, 1]) for (const offset of offsets) {
      parts.push(box(len - 0.12, 0.0003, width, 0, RUG_HEIGHT + 0.0017, end * (wid / 2 - offset), mark))
    }
    if (pattern === 'grid') {
      for (const spacing of [-0.31, -0.16, 0.16, 0.31]) {
        parts.push(box(0.012, 0.0003, wid - 0.14, len * spacing, RUG_HEIGHT + 0.0009, 0, mark))
      }
    }
  }
  return withOutline(mergeByMaterial(parts, 'rug'))
}

const diamondMaterials = new WeakMap<THREE.Material, THREE.Material>()

function diamondRug(source: THREE.Material): THREE.Material {
  const cached = diamondMaterials.get(source)
  if (cached || !(source instanceof THREE.MeshStandardMaterial)) return cached ?? source
  const map = canvasTex(512, 320, (ctx) => {
    ctx.fillStyle = '#d0ab76'
    ctx.fillRect(0, 0, 512, 320)
    for (const x of [104, 256, 408]) {
      for (const [width, height, color] of [[138, 172, '#72402c'], [109, 136, '#cf9850'],
        [82, 105, '#355c55'], [55, 68, '#e9d8a9'], [27, 36, '#955034']] as const) {
        ctx.fillStyle = color
        ctx.save()
        ctx.translate(x, 160)
        ctx.scale(width / Math.SQRT2, height / Math.SQRT2)
        ctx.rotate(Math.PI / 4)
        ctx.fillRect(-0.5, -0.5, 1, 1)
        ctx.restore()
      }
    }
    ctx.fillStyle = '#935838'
    for (const y of [8, 294]) ctx.fillRect(9, y, 494, 18)
  })
  map.channel = 3
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  const material = source.clone()
  material.map = map
  material.color.set('#ffffff')
  diamondMaterials.set(source, material)
  return material
}
