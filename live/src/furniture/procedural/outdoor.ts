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

export function makeSunLounger(_: Params, m: FurnMats): THREE.Group {
  const teak = tinted(m.wood, TEAK_COLOR)
  const parts: Part[] = [
    box(0.72, 0.09, 1.98, 0, 0.27, 0, teak),
    rbox(0.67, 0.09, 1.24, 0.004, 0, 0.35, 0.34, m.linen),
  ]
  for (const x of [-0.29, 0.29]) {
    for (const z of [-0.8, 0.8]) parts.push(box(0.06, 0.24, 0.06, x, 0.12, z, teak))
  }
  const backrest = (w: number, h: number, offset: number, mat: THREE.Material) => {
    const part = box(w, h, 0.76, 0, 0, 0, mat)
    part.geo.rotateX(0.55).translate(0, 0.54 + offset, -0.61)
    parts.push(part)
  }
  backrest(0.72, 0.055, 0, teak)
  backrest(0.67, 0.09, 0.06, m.linen)
  return mergeByMaterial(parts, 'sunLounger')
}

export function hotTubWater(porcelain: THREE.Material): THREE.MeshStandardMaterial {
  return tinted(porcelain, '#67a8a4') as THREE.MeshStandardMaterial
}

export function makeHotTub(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 2.2), d = num(p, 'd', 2.1)
  const h = 0.82
  const acrylic = tinted(m.porcelain, '#d5d8d2')
  const water = hotTubWater(m.porcelain)
  const outline = new THREE.Shape([
    new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2),
    new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2),
  ])
  const x = w / 2 - 0.14, z = d / 2 - 0.14, r = 0.24
  const basin = new THREE.Path()
  basin.moveTo(x - r, -z)
  basin.lineTo(-x + r, -z)
  basin.quadraticCurveTo(-x, -z, -x, -z + r)
  basin.lineTo(-x, z - r)
  basin.quadraticCurveTo(-x, z, -x + r, z)
  basin.lineTo(x - r, z)
  basin.quadraticCurveTo(x, z, x, z - r)
  basin.lineTo(x, -z + r)
  basin.quadraticCurveTo(x, -z, x - r, -z)
  outline.holes.push(basin)
  const shell = new THREE.ExtrudeGeometry(outline, { depth: 0.14, bevelEnabled: false, curveSegments: 8 })
  shell.rotateX(-Math.PI / 2).translate(0, h - 0.14, 0)
  const surface = new THREE.ShapeGeometry(new THREE.Shape(basin.getPoints(8)))
  surface.rotateX(-Math.PI / 2).translate(0, h - 0.095, 0)
  return mergeByMaterial([
    box(w - 0.018, h - 0.145, d - 0.018, 0, (h - 0.145) / 2, 0, m.woodDark),
    { geo: metreUV(shell), mat: acrylic },
    { geo: metreUV(surface), mat: water },
  ], 'hotTub')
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
