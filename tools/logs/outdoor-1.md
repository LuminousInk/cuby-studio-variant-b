# outdoor iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":4110,"output_tokens":42002,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0516354,"allowance":0.03098124,"tokens":{"input":4110,"output":42002,"reasoning":35993,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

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
  const railD = 0.05

  const halfLen = len / 2
  const halfD = depth / 2
  const innerLen = len - 2 * armW
  const railZ = halfD - 0.055

  // --- legs (chunky square section, slightly tapered look via small radius) ---
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(0.06, legH, 0.06, 0.006, sx * (halfLen - 0.055), legH / 2, sz * (halfD - 0.055), teak))
    }
  }

  // --- square arms: full depth slab from the leg top to 0.62 ---
  for (const sx of [-1, 1]) {
    parts.push(rbox(armW, armTop - legH, depth, 0.01, sx * (halfLen - armW / 2), (armTop + legH) / 2, 0, teak))
  }

  // --- apron rails carrying the slat deck (run 15 mm into the arms so no coplanar faces) ---
  const railTop = deckTop - slatT + 0.002
  for (const sz of [-1, 1]) {
    parts.push(box(innerLen + 0.03, 0.06, railD, 0, railTop - 0.03, sz * railZ, teak))
  }

  // --- slatted seat deck (slats run front to back, 8 mm shadow gaps) ---
  const slatW = 0.07
  const gap = 0.008
  const nSlat = Math.max(1, Math.floor((innerLen + gap) / (slatW + gap)))
  const total = nSlat * slatW + (nSlat - 1) * gap
  const startX = -total / 2 + slatW / 2
  for (let i = 0; i < nSlat; i++) {
    const x = startX + i * (slatW + gap)
    parts.push(box(slatW, slatT, depth - 0.10, x, deckTop - slatT / 2, 0, teak))
  }

  // --- back panel between the arms ---
  parts.push(rbox(innerLen + 0.03, 0.36, 0.05, 0.008, 0, 0.44, -(halfD - 0.025), teak))

  // --- seat cushions ---
  const cushH = 0.13
  const cushY = deckTop + cushH / 2
  const cushDepth = depth - 0.14
  const gapC = 0.012
  const cw = (innerLen - (seatCount - 1) * gapC) / seatCount
  for (let i = 0; i < seatCount; i++) {
    const x = -innerLen / 2 + cw / 2 + i * (cw + gapC)
    parts.push(cushion(cw - 0.008, cushH, cushDepth, x, cushY, 0.01, m.linen, 0.18))
  }

  // --- back cushions, stood upright (thickness along Y before rotating) and leaning 15 deg ---
  const tilt = 0.262
  const bh = 0.36
  const bth = 0.13
  const bw = (innerLen - (backCount - 1) * gapC) / backCount - 0.01
  const byc = 0.40 + (bh / 2) * Math.cos(tilt)
  const bzc = -(halfD - 0.118)
  for (let i = 0; i < backCount; i++) {
    const x = -innerLen / 2 + (innerLen / backCount) * (i + 0.5)
    const c = cushion(bw, bth, bh, 0, 0, 0, m.linen, 0.22)
    c.geo.rotateX(-Math.PI / 2 - tilt)
    c.geo.translate(x, byc, bzc)
    parts.push(c)
  }

  // --- throw pillows tucked into the corners ---
  for (let i = 0; i < pillowCount; i++) {
    const s = pillowCount === 1 ? 1 : i === 0 ? -1 : 1
    const px = s * (halfLen - armW - 0.21 - 0.02)
    const c = cushion(0.42, 0.13, 0.42, 0, 0, 0, m.fabricAccent, 0.3)
    c.geo.rotateX(-Math.PI / 2 - 0.22)
    c.geo.rotateZ(s * 0.3)
    c.geo.translate(px, 0.63, -0.20)
    parts.push(c)
  }

  return mergeByMaterial(parts, name)
}

/** Modern teak patio sofa. Params: len (2.1), depth (0.86) */
export function makeOutdoorSofa(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.1)
  const depth = num(p, 'depth', 0.86)
  return buildLounge(len, depth, 2, 2, 2, m, 'outdoorSofa')
}

/** Matching teak lounge chair, 0.86 wide. Params: len (0.86), depth (0.86) */
export function makeOutdoorChair(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 0.86)
  const depth = num(p, 'depth', 0.86)
  return buildLounge(len, depth, 1, 1, 1, m, 'outdoorChair')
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

  const legT = 0.06
  const topT = 0.026
  const slatBot = h - topT
  const frameTop = slatBot + 0.001 // frame sits 1 mm into the slats: never coplanar
  const legX = w / 2 - 0.05
  const legZ = d / 2 - 0.05

  // --- legs ---
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(legT, frameTop, legT, 0.006, sx * legX, frameTop / 2, sz * legZ, teak))
    }
  }

  // --- aprons ---
  const apronH = 0.05
  const apronY = frameTop - apronH / 2
  for (const sz of [-1, 1]) {
    parts.push(box(w - 0.10, apronH, 0.045, 0, apronY, sz * legZ, teak))
  }
  for (const sx of [-1, 1]) {
    parts.push(box(0.045, apronH, d - 0.10, sx * legX, apronY, 0, teak))
  }

  // --- slatted top ---
  const slatW = 0.06
  const gap = 0.008
  const nSlat = Math.max(1, Math.floor((w + gap) / (slatW + gap)))
  const total = nSlat * slatW + (nSlat - 1) * gap
  const startX = -total / 2 + slatW / 2

  // --- lower shelf rails ---
  const shelfTop = 0.12
  const shelfRailH = 0.035
  for (const sz of [-1, 1]) {
    parts.push(box(w - 0.12, shelfRailH, 0.035, 0, shelfTop + 0.001 - shelfRailH / 2, sz * legZ, teak))
  }

  for (let i = 0; i < nSlat; i++) {
    const x = startX + i * (slatW + gap)
    parts.push(box(slatW, topT, d - 0.04, x, h - topT / 2, 0, teak))
    parts.push(box(slatW, 0.02, d - 0.06, x, shelfTop + 0.01, 0, teak))
  }

  // --- lantern ---
  if (bool(p, 'lantern', true)) {
    const lx = w * 0.22
    const base = h
    const plateT = 0.014
    const bodyBot = base + plateT
    const bodyTop = bodyBot + 0.28
    const capT = 0.014
    const postXZ = 0.072

    // base plate
    parts.push(rbox(0.16, plateT, 0.16, 0.003, lx, base + plateT / 2, 0, m.blackMetal))
    // corner posts (2 mm into the plates so no coplanar caps)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push(box(0.012, 0.284, 0.012, lx + sx * postXZ, bodyBot + 0.142 - 0.002, sz * postXZ, m.blackMetal))
      }
    }
    // glass panes, sunk 2 mm into both plates
    for (const sz of [-1, 1]) {
      parts.push(box(0.13, 0.284, 0.002, lx, bodyBot - 0.002 + 0.142, sz * 0.07, m.glass))
    }
    for (const sx of [-1, 1]) {
      parts.push(box(0.002, 0.284, 0.13, lx + sx * 0.07, bodyBot - 0.002 + 0.142, 0, m.glass))
    }
    // cap
    parts.push(rbox(0.16, capT, 0.16, 0.003, lx, bodyTop + capT / 2, 0, m.blackMetal))
    // handle
    parts.push(
      tube(
        [
          new THREE.Vector3(lx - 0.05, bodyTop + capT - 0.003, 0),
          new THREE.Vector3(lx - 0.05, bodyTop + 0.045, 0),
          new THREE.Vector3(lx, bodyTop + 0.058, 0),
          new THREE.Vector3(lx + 0.05, bodyTop + 0.045, 0),
          new THREE.Vector3(lx + 0.05, bodyTop + capT - 0.003, 0),
        ],
        0.005,
        m.blackMetal,
        24,
      ),
    )
    // candle
    parts.push(cyl(new THREE.Vector3(lx, bodyBot, 0), new THREE.Vector3(lx, bodyBot + 0.10, 0), 0.042, 0.042, m.glow, 16))
    parts.push(
      cyl(
        new THREE.Vector3(lx, bodyBot + 0.098, 0),
        new THREE.Vector3(lx, bodyBot + 0.112, 0),
        0.0016,
        0.0012,
        m.blackMetal,
        5,
      ),
    )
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
      const y = baseY + hgt * Math.pow(t, 0.85)
      const r = arch * Math.pow(t, 1.9)
      pts.push(new THREE.Vector3(bx + radDir.x * r, y, bz + radDir.z * r))
    }

    const a: THREE.Vector3[] = []
    const b: THREE.Vector3[] = []
    const c: THREE.Vector3[] = []
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG
      const p = pts[s]
      const wdt = w0 * Math.pow(1 - t, 0.7) + 0.0007
      const tw = twist * t
      const wDir = tanDir.clone().multiplyScalar(Math.cos(tw)).addScaledVector(radDir, Math.sin(tw)).normalize()
      const tan = s < SEG ? new THREE.Vector3().subVectors(pts[s + 1], p) : new THREE.Vector3().subVectors(p, pts[s - 1])
      tan.normalize()
      const nDir = new THREE.Vector3().crossVectors(wDir, tan).normalize()
      a.push(p.clone().addScaledVector(wDir, -wdt / 2))
      b.push(p.clone().addScaledVector(nDir, wdt * 0.45))
      c.push(p.clone().addScaledVector(wDir, wdt / 2))
    }

    // base cap
    tri(a[0], c[0], b[0])
    for (let s = 0; s < SEG; s++) {
      // top-left face
      tri(a[s], b[s + 1], a[s + 1])
      tri(a[s], b[s], b[s + 1])
      // top-right face
      tri(c[s], c[s + 1], b[s + 1])
      tri(c[s], b[s + 1], b[s])
      // underside
      tri(a[s], a[s + 1], c[s + 1])
      tri(a[s], c[s + 1], c[s])
    }
    // tip cap
    tri(a[SEG], b[SEG], c[SEG])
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
      const px = bx + (tx - bx) * t + (rnd() - 0.5) * 0.008
      const py = baseY + hgt * t
      const pz = bz + (tz - bz) * t + (rnd() - 0.5) * 0.008
      const g = new THREE.SphereGeometry(1, 5, 3)
      g.scale(0.0055, 0.016, 0.0055)
      g.rotateX((rnd() - 0.5) * 1.2)
      g.rotateZ((rnd() - 0.5) * 1.2)
      g.translate(px, py, pz)
      parts.push({ geo: metreUV(g), mat })
    }
  }
}

/** Tall ceramic urn with an ornamental grass clump. Params: h (0.75), seed (1) */
export function makePlanterUrn(p: Params, m: FurnMats): THREE.Group {
  const h = num(p, 'h', 0.75)
  const seed = num(p, 'seed', 1)
  const rnd = mulberry32(seedOf(seed, 0x1f3a))
  const ceramic = tinted(m.ceramic, '#d9d2c4')
  const bladeMat = tinted(m.leaf, '#7d8a52')
  const plumeMat = tinted(m.leaf, '#d8c8a0')
  const parts: Part[] = []

  const ys = h / 0.75
  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.115, 0.0],
    [0.135, 0.03],
    [0.17, 0.09],
    [0.205, 0.2],
    [0.228, 0.33],
    [0.24, 0.45],
    [0.238, 0.55],
    [0.226, 0.64],
    [0.222, 0.7],
    [0.228, 0.73],
    [0.222, 0.75],
    [0.208, 0.752],
    [0.202, 0.735],
    [0.196, 0.66],
    [0.18, 0.52],
    [0.15, 0.38],
    [0.105, 0.26],
    [0.0, 0.215],
  ]
  parts.push(lathe(profile.map(([r, y]) => [r, y * ys] as [number, number]), 0, 0, 0, ceramic, 48))

  // soil plug, domed slightly and 3 cm below the rim
  const soil: [number, number][] = [
    [0.196, 0.64],
    [0.202, 0.7],
    [0.19, 0.715],
    [0.1, 0.725],
    [0.0, 0.728],
  ]
  parts.push(lathe(soil.map(([r, y]) => [r, y * ys] as [number, number]), 0, 0, 0, m.soil, 40))

  const soilY = 0.715 * ys
  parts.push({ geo: buildGrassBlades(160, rnd, soilY, 0.165), mat: bladeMat })
  addPlumes(parts, 25, rnd, soilY, 0.14, plumeMat)

  return mergeByMaterial(parts, 'planterUrn')
}

/** Wide low bowl planter with a mounded boxwood shrub. Params: seed (1) */
export function makeLowPlanter(p: Params, m: FurnMats): THREE.Group {
  const seed = num(p, 'seed', 1)
  const rnd = mulberry32(seedOf(seed, 0x51c7))
  const potMat = tinted(m.ceramic, '#cfc7b8')
  const parts: Part[] = []

  const profile: [number, number][] = [
    [0.0, 0.0],
    [0.155, 0.0],
    [0.185, 0.02],
    [0.245, 0.09],
    [0.285, 0.18],
    [0.3, 0.26],
    [0.298, 0.315],
    [0.292, 0.345],
    [0.278, 0.35],
    [0.272, 0.335],
    [0.262, 0.25],
    [0.23, 0.17],
    [0.15, 0.11],
    [0.0, 0.095],
  ]
  parts.push(lathe(profile, 0, 0, 0, potMat, 40))

  const soil: [number, number][] = [
    [0.246, 0.22],
    [0.262, 0.3],
    [0.19, 0.315],
    [0.09, 0.322],
    [0.0, 0.324],
  ]
  parts.push(lathe(soil, 0, 0, 0, m.soil, 36))

  const shrubLeafA = m.leaf
  const shrubLeafB = tinted(m.leaf, '#5c7038')
  const clusters = 60
  for (let i = 0; i < clusters; i++) {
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
    parts.push({ geo: metreUV(g), mat: i % 3 === 0 ? shrubLeafB : shrubLeafA })
  }

  return mergeByMaterial(parts, 'lowPlanter')
}
=== END FILE ===