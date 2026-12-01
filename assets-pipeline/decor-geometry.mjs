// Metric model recipes. The packer merges pieces by material and normalizes the bounds.
import * as T from '../live/node_modules/three/build/three.module.js'
import { RoundedBoxGeometry } from '../live/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { printNames } from './decor-textures.mjs'

const PI = Math.PI, TAU = 2 * PI
const V = (x, y, z) => new T.Vector3(x, y, z)
const material = (color, opts = {}) => ({ color, ...opts })
const linen = (color) => material(color, { finish: 'cloth:linen', sheen: 0.29 })
const wood = (color) => material(color, { finish: 'surface:oak', roughness: 0.57 })
const stone = (color) => material(color, { finish: 'surface:stone', roughness: 0.86 })
const clay = (color) => material(color, { finish: 'surface:ceramic', roughness: 0.56 })
const dark = material('302c28', { metal: 0.68, roughness: 0.42 })
const brass = material('b79765', { metal: 0.78, roughness: 0.38 })
const paper = material('e9dfcb', { finish: 'cloth:linen', roughness: 0.83, doubleSided: true })
const ivory = material('eadcc5', { roughness: 0.67 })
const pages = material('ddd0b9', { finish: 'surface:oak', roughness: 0.8 })
const oak = wood('b58c64')
const willow = material('b49267', { finish: 'cloth:rattan', sheen: 0.12, doubleSided: true })
const ink = material('252722', { roughness: 0.77 })

function grid(nx, ny, point) {
  const positions = [], uvs = [], indices = []
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      positions.push(...point(i / nx, j / ny))
      uvs.push(i / nx, j / ny)
      if (i === nx || j === ny) continue
      const a = j * (nx + 1) + i, b = a + nx + 1
      indices.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function model() {
  const parts = []
  const add = (g, mat) => parts.push({ g, mat })
  const box = (x, y, z, w, h, d, m, radius = 0.004, turn = 0) => {
    const g = radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new T.BoxGeometry(w, h, d)
    add(g.rotateY(turn).translate(x, y, z), m)
  }
  const lathe = (x, y, z, profile, m, count = 48, axis = 'y') => {
    const g = new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), count)
    if (axis === 'z') g.rotateX(PI / 2)
    if (axis === 'x') g.rotateZ(-PI / 2)
    add(g.translate(x, y, z), m)
  }
  const rod = (a, b, r, m, n = 12, rTop = r) => {
    const start = V(...a), direction = V(...b).sub(start)
    const g = new T.CylinderGeometry(rTop, r, direction.length(), n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), direction.clone().normalize()))
    add(g.translate(...start.addScaledVector(direction, 0.5).toArray()), m)
  }
  const tube = (pts, r, m, segments = 20, sides = 8, closed = false) => {
    const curve = new T.CatmullRomCurve3(pts.map((p) => V(...p)), closed)
    add(new T.TubeGeometry(curve, segments, r, sides, closed), m)
  }
  const ellipsoid = (x, y, z, w, h, d, m, count = 24) =>
    add(new T.SphereGeometry(1, count, Math.ceil(count * 0.66)).scale(w, h, d).translate(x, y, z), m)
  return { parts, add, box, lathe, rod, tube, ellipsoid, extras: {} }
}

const C = 'california-modern', M = 'mountain-modern', D = 'desert-modern', F = 'modern-farmhouse', P = 'palisades-coastal', U = 'universal'
const living = ['living', 'primary', 'office']
const tabletop = ['living', 'primary', 'bedroom', 'entry']
const walls = ['living', 'primary', 'bedroom', 'office', 'entry']
const pieces = []
function entry(id, type, title, styles, rooms, notes, geometry, extra = {}) {
  const key = 'dc_' + id
  pieces.push({ key, type, styles, rooms, front: '+z', notes, geometry, textureSize: 512, ...extra,
    credit: { title, author: 'Cuby Studio', license: 'CC0',
      source: 'https://github.com/LuminousInk/cuby-studio-variant-b/blob/main/assets-pipeline/' +
        (type === 'art' ? 'decor-textures.mjs' : 'decor-geometry.mjs'), uid: key } })
}

function rug(w, d, kind, fringe) {
  const o = model()
  const thick = kind === 'shag' ? 0.019 : 0.008
  const end = fringe ? d / 2 - fringe : d / 2
  const top = material('ffffff', { finish: 'rug:' + kind, sheen: kind === 'shag' ? 0.36 : 0.16, doubleSided: true })
  const binding = linen(kind === 'persian' ? '836957' : kind === 'sage' ? '8c8b75' : kind === 'jute' ? 'a48256' : 'b6a48a')
  const surface = (u, v) => {
    const x = (u - 0.5) * w
    const z = (0.5 - v) * 2 * end
    const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5))
    const waviness = 0.0011 * Math.sin(u * 41 + v * 11) * Math.sin(v * 19)
    return [x, thick + waviness - 0.0014 * Math.pow(2 * edge, 15), z]
  }
  o.add(grid(42, 36, surface), top)
  const bindings = [(u) => surface(1 - u, 0), (u) => surface(u, 1),
    (u) => surface(0, u), (u) => surface(1, 1 - u)]
  for (const [i, edge] of bindings.entries()) {
    o.add(grid(i < 2 ? 42 : 36, 1, (u, v) => {
      const [x, y, z] = edge(u)
      return [x, y * v, z]
    }), { ...binding, doubleSided: true })
  }
  if (fringe) {
    const yarn = linen(kind === 'persian' ? 'c5a582' : 'c8b79e')
    const threads = (u, v, side) => {
      const lean = 0.006 * Math.sin(u * 647)
      const length = fringe * (0.80 + 0.20 * Math.abs(Math.sin(u * 297.8)))
      return [(u - 0.5) * (w - 0.016) + v * lean, 0.002 + (thick - 0.003) * Math.pow(1 - v, 2),
        side * (end + v * length)]
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 117; i++) {
        const u = (i + 0.5) / 117
        o.add(grid(1, 3, (a, v) => threads(u + (a - 0.5) * 0.0024, v, side)),
          { ...yarn, doubleSided: true })
      }
    }
  }
  return o
}
const rugSizes = [[2.4384, 1.524, '5x8'], [3.048, 2.4384, '8x10'], [3.6576, 2.7432, '9x12']]
for (const [variant, sizeIndex, styles, title, notes, fringe] of [
  ['flat', 1, [C, D], 'Oat flat-weave', 'Quiet weave and bound edge for the dining group or a living-room seating island.', 0],
  ['flat', 2, [C, D], 'Oat flat-weave', 'Oversize version for open-plan living and dining.', 0],
  ['shag', 1, [M, P], 'Ivory wool shag', 'Short dense wool pile, warm ivory rather than white.', 0],
  ['jute', 0, [P, F], 'Undyed jute', 'Small natural-fibre rectangle for secondary bedrooms and entries.', 0.058],
  ['jute', 2, [P, F], 'Undyed jute', 'Broad, warm woven field and knotted end fringe.', 0.058],
  ['persian', 1, [M, F, C], 'Clay medallion wool', 'Faded clay, indigo-gray and camel with an original medallion border.', 0.055],
  ['stripe', 2, [P], 'Fog stripe flat-weave', 'Sand cloth with a slate-blue double stripe toward either end.', 0.043],
  ['sage', 0, [C, F], 'Sage medallion wool', 'Quiet sage border and a small repeating field.', 0.041],
]) {
  const [w, d, size] = rugSizes[sizeIndex]
  entry(`rug_${variant}_${size}`, 'rug', `${title} rug (${size} ft)`, styles,
    ['living', 'dining', 'primary', 'bedroom', 'office', 'entry'], notes,
    () => rug(w, d, variant, fringe), { textureSize: 1024, sample: { yaw: 14, elevation: 65 } })
}

function curtains(sheer) {
  const o = model(), w = sheer ? 2.7 : 2.52, h = sheer ? 2.55 : 2.63
  const fabric = { ...linen(sheer ? 'f2ede0' : 'c6b7a1'), doubleSided: true, sheer }
  o.rod([-w / 2, h, 0], [w / 2, h, 0], 0.013, sheer ? brass : dark)
  for (const side of [-1, 1]) {
    const end = side * w / 2
    o.ellipsoid(end, h, 0, 0.027, 0.022, 0.022, sheer ? brass : dark, 14)
    o.rod([end * 0.91, h, -0.105], [end * 0.91, h, 0], 0.009, sheer ? brass : dark)
    o.box(end * 0.91, h, -0.106, 0.042, 0.057, 0.013, sheer ? brass : dark)
    const panel = (u, v) => {
      const sway = 0.009 * Math.sin(TAU * v + 3 * u + side) * (1 - v)
      const x = side * (w * 0.469 - u * w * (sheer ? 0.31 : 0.225) * (1 + 0.09 * (1 - v))) + sway
      const phase = u * TAU * (sheer ? 9 : 7) + 0.61 * Math.sin(u * 17 + side) + 0.26 * Math.sin(v * 4 + side)
      const spread = 1 + 0.19 * Math.sin(u * 27 + side) * (1 - v)
      const z = (0.017 + 0.038 * (1 - v)) * Math.cos(phase) * spread + Math.sin(u * 20 + v * 4) * 0.006
      const y = 0.01 + v * (h - 0.051) + 0.008 * Math.sin(u * 29) * (1 - v) ** 7
      return [x, y, z]
    }
    o.add(grid(100, 17, panel), fabric)
    for (const v of [0.009, 0.98]) {
      o.tube(Array.from({ length: 90 }, (_, i) => panel(i / 89, v)), 0.0023, linen(sheer ? 'ece6d6' : 'b7a890'), 90, 4)
    }
    for (let i = 0; i < 7; i++) {
      const [x, y, z] = panel((i + 0.4) / 7, 1)
      const hardware = sheer ? brass : dark
      o.lathe(x, h, 0, [[0.018, -0.002], [0.022, -0.002], [0.022, 0.002], [0.018, 0.002], [0.018, -0.002]], hardware, 12, 'x')
      o.rod([x, h - 0.020, 0], [x, y - 0.002, z], 0.0025, hardware, 6)
    }
  }
  return o
}
entry('curtain_flax', 'curtain', 'Flax linen curtains on dark rod', [C, M, D, F], ['living', 'primary', 'bedroom'],
  'Paired open curtains with weighted hems, curtain rings, wall plates and a low sheen.', () => curtains(false), { sample: { yaw: 12, elevation: 9 } })
entry('curtain_sheer', 'curtain', 'Ivory sheers on brass rod', [P, C], ['living', 'primary', 'bedroom'],
  'Paired gathered ivory sheers. Opaque glTF base with light transmission for the open-weave cloth.', () => curtains(true), { sample: { yaw: 12, elevation: 9 } })

function shade(o, x, y, z, r, h, m, taper = 0.72) {
  const top = r * taper, wall = Math.min(r * 0.065, 0.006)
  o.lathe(x, y, z, [[r - wall, 0], [r, 0], [r, 0.005], [top, h - 0.004], [top, h], [top - wall, h],
    [top - wall, h - 0.009], [r - wall, 0.009], [r - wall, 0]], m)
  o.ellipsoid(x, y + h * 0.38, z, r * 0.29, h * 0.23, r * 0.29, ivory, 14)
}
function disk(o, x, y, z, r, h, m) {
  o.lathe(x, y, z, [[0, 0], [r * 0.94, 0], [r, 0.11 * h], [r, 0.83 * h], [r * 0.94, h], [0, h]], m, 40)
}
function floorLamp(kind) {
  const o = model()
  if (kind === 'arc' || kind === 'tubular') {
    const arc = kind === 'arc', metal = arc ? brass : dark
    disk(o, 0, 0, 0, arc ? 0.20 : 0.15, 0.034, arc ? stone('757268') : dark)
    const stem = arc ? [[0, 0.025, 0], [0, 1.06, 0], [0.015, 1.47, 0],
      [0.20, 1.76, 0], [0.49, 1.86, 0], [0.72, 1.78, 0], [0.74, 1.70, 0]] :
      [[0, 0.031, 0], [0, 0.94, 0], [0, 1.34, 0], [0.026, 1.41, 0], [0.20, 1.41, 0]]
    o.tube(stem, arc ? 0.010 : 0.009, metal, 54, 12)
    if (arc) shade(o, 0.74, 1.48, 0, 0.20, 0.23, linen('e0cfb5'), 0.75)
    else {
      o.rod([0.17, 1.41, 0], [0.30, 1.35, 0], 0.044, dark, 24, 0.048)
      o.rod([0.293, 1.353, 0], [0.302, 1.349, 0], 0.041, ivory, 24)
    }
  } else if (kind === 'paper') {
    disk(o, 0, 0, 0, 0.185, 0.027, dark)
    o.rod([0, 0.025, 0], [0, 1.53, 0], 0.012, dark)
    const radius = (v) => 0.125 + 0.101 * Math.pow(Math.sin(PI * v), 0.62)
    const body = grid(64, 64, (u, v) => {
      const r = radius(v) + 0.0019 * Math.cos(TAU * v * 29)
      return [r * Math.sin(TAU * u), 0.15 + 1.35 * v, r * Math.cos(TAU * u)]
    })
    o.add(body, paper)
    for (const h of [0.143, 1.5]) disk(o, 0, h, 0, 0.126, 0.014, dark)
  } else {
    const metal = kind === 'tripod' ? brass : dark
    for (let i = 0; i < 3; i++) {
      const a = TAU * i / 3
      const p = [Math.sin(a) * 0.238, 0.019, Math.cos(a) * 0.238]
      o.ellipsoid(...p, 0.022, 0.019, 0.022, dark, 10)
      o.rod(p, [Math.sin(a) * 0.052, 1.29, Math.cos(a) * 0.052], 0.016, metal, 12, 0.011)
    }
    disk(o, 0, 1.256, 0, 0.087, 0.034, metal)
    o.rod([0, 1.275, 0], [0, 1.43, 0], 0.009, metal)
    shade(o, 0, 1.28, 0, 0.226, 0.326, linen(kind === 'tripod' ? 'e2d4b9' : 'bab0a0'), 0.78)
  }
  return o
}
for (const [kind, style, title, notes] of [
  ['arc', [C, P], 'Arc floor lamp in satin brass', 'Weighted honed stone base, swept arm and linen drum.'],
  ['tripod', [C, F], 'Brass tripod floor lamp', 'Slender splayed legs and tapered flax shade.'],
  ['paper', [P, D], 'Ribbed paper floor lantern', 'Tall curved paper body with horizontal ribbing and dark caps.'],
  ['tubular', [M, D], 'Blackened tubular task floor lamp', 'Slim metal stand and compact angled shade for reading.'],
  ['tripod_dark', [M], 'Dark tripod study', 'Dark legs and heavy gray cloth.'],
]) entry('floor_' + kind, 'floorLamp', title, style, living, notes, () => floorLamp(kind), { textureSize: 512 })

function tableLamp(kind) {
  const o = model()
  if (kind === 'brass') {
    disk(o, 0, 0, 0, 0.116, 0.024, brass)
    o.lathe(0, 0.024, 0, [[0.064, 0], [0.055, 0.016], [0.032, 0.055], [0.019, 0.13], [0.017, 0.29], [0, 0.29]], brass)
    o.lathe(0, 0.266, 0, [[0.196, 0], [0.197, 0.004], [0.192, 0.036], [0.167, 0.097], [0.128, 0.136],
      [0.077, 0.161], [0.03, 0.17], [0, 0.17]], brass)
    o.lathe(0, 0.27, 0, [[0, 0], [0.193, 0], [0.193, 0.005], [0, 0.005]], ivory)
  } else {
    const ceramic = kind !== 'rattan'
    disk(o, 0, 0, 0, 0.105, 0.014, ceramic ? clay('70645a') : brass)
    o.lathe(0, 0.01, 0, [[0, 0], [0.097, 0], [0.108, 0.017], [0.122, 0.064], [0.127, 0.122],
      [0.108, 0.189], [0.078, 0.227], [0.047, 0.247], [0.038, 0.268], [0, 0.268]],
      ceramic ? clay(kind === 'ceramic' ? 'ad9580' : '9f725d') : willow)
    o.rod([0, 0.267, 0], [0, 0.381, 0], 0.012, brass)
    shade(o, 0, 0.298, 0, 0.189, 0.22, ceramic ? linen('eadac0') : willow, ceramic ? 0.72 : 0.81)
  }
  return o
}
for (const [kind, style, title, notes] of [
  ['ceramic', [C, P, F], 'Sand ceramic table lamp', 'Mineral ceramic base and tapered linen shade for a nightstand or side table.'],
  ['brass', [D, M, C], 'Brass mushroom table lamp', 'Brushed metal hemispherical shade with an ivory diffuser.'],
  ['rattan', [P, F], 'Woven rattan table lamp', 'Warm woven base with a finer woven shade and discreet brass foot.'],
  ['terracotta', [D], 'Clay ceramic lamp study', 'Tall terracotta colourway of the linen-shaded table lamp.'],
]) entry('table_' + kind, 'tableLamp', title, style, tabletop, notes, () => tableLamp(kind), { small: true })

function fixture(kind) {
  const o = model()
  if (kind === 'sconce' || kind === 'sconce_dark') {
    const m = kind === 'sconce' ? brass : dark
    o.lathe(0, 0.22, -0.092, [[0, 0], [0.058, 0], [0.061, 0.009], [0.06, 0.021], [0, 0.021]], m, 40, 'z')
    o.tube([[0, 0.22, -0.085], [0, 0.22, 0.018], [0, 0.242, 0.053], [0, 0.297, 0.053]], 0.009, m, 22, 10)
    o.lathe(0, 0.293, 0.053, [[0.038, 0], [0.046, 0.01], [0.052, 0.037], [0.052, 0.18], [0.048, 0.209], [0.027, 0.225], [0, 0.229]],
      kind === 'sconce' ? ivory : paper)
    return o
  }
  const drop = kind === 'chandelier' ? 0.66 : 0.51
  const m = kind === 'chandelier' ? brass : dark
  disk(o, 0, drop - 0.015, 0, 0.074, 0.015, m)
  o.rod([0, 0.18, 0], [0, drop, 0], 0.007, m)
  if (kind === 'chandelier') {
    for (let i = 0; i < 6; i++) {
      const a = TAU * i / 6, x = Math.sin(a), z = Math.cos(a)
      o.tube([[0, 0.27, 0], [x * 0.24, 0.27, z * 0.24], [x * 0.44, 0.31, z * 0.44],
        [x * 0.49, 0.40, z * 0.49]], 0.009, m, 26, 10)
      disk(o, x * 0.49, 0.385, z * 0.49, 0.051, 0.026, m)
      o.ellipsoid(x * 0.49, 0.465, z * 0.49, 0.084, 0.085, 0.084, ivory, 22)
    }
  } else {
    const pendantMaterial = kind === 'plaster' ? stone('e3d6bb') : willow
    const profile = kind === 'plaster' ?
      [[0.27, 0], [0.285, 0.003], [0.283, 0.037], [0.26, 0.09], [0.213, 0.156], [0.145, 0.203],
        [0.067, 0.229], [0.023, 0.231], [0.022, 0.21], [0.12, 0.19], [0.188, 0.15], [0.24, 0.085], [0.27, 0]] :
      [[0.219, 0], [0.23, 0.004], [0.267, 0.046], [0.27, 0.10], [0.25, 0.16], [0.202, 0.212], [0.116, 0.25],
        [0.034, 0.261], [0.03, 0.241], [0.109, 0.23], [0.197, 0.198], [0.246, 0.145], [0.255, 0.09], [0.219, 0]]
    o.lathe(0, 0, 0, profile, pendantMaterial, 64)
    o.ellipsoid(0, 0.108, 0, 0.045, 0.058, 0.045, ivory, 16)
  }
  return o
}
for (const [kind, type, style, title, notes] of [
  ['sconce', 'wallSconce', [C, P, F], 'Opal cylinder brass sconce', 'Aged brass wall plate and curved stem under opal glass.'],
  ['sconce_dark', 'wallSconce', [M, D], 'Blackened steel wall sconce', 'Tall parchment diffuser on dark metal with a shallow projection.'],
  ['chandelier', 'chandelier', [C, F, M], 'Six-arm opal chandelier', 'Open satin brass arms and opal globes for a dining table.'],
  ['plaster', 'pendant', [D, C], 'Honed plaster dining pendant', 'Low bell with a curved rim, intended for the centre of a dining table.'],
  ['woven', 'pendant', [P, F], 'Woven dome dining pendant', 'Soft natural fibre dome with visible weave and a low-profile ceiling mount.'],
]) entry(kind + '_fixture', type, title, style, type === 'wallSconce' ? walls : ['dining', 'entry', 'living'],
  notes + ' Geometry only. Add the room light separately.', () => fixture(kind))

function prng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function pot(o, r, h, m, foot = 0.8) {
  o.lathe(0, 0, 0, [[0, 0], [r * foot * 0.96, 0], [r * foot, 0.012], [r * (foot + 0.07), h * 0.35],
    [r * 0.975, h - 0.028], [r, h - 0.021], [r, h - 0.006], [r * 0.984, h],
    [r * 0.91, h], [r * 0.895, h - 0.009], [r * 0.9, h - 0.047], [0, h - 0.06]], m, 60)
  disk(o, 0, h - 0.059, 0, r * 0.904, 0.021, stone('554131'))
}

const leaves = ['38452e', '566844', '667751', '46583a'].map((color) => material(color, {
  roughness: 0.68, doubleSided: true,
}))
const leafVein = material('6c7751', { roughness: 0.69 })
const trunk = wood('675341')
function leaf(o, start, angle, length, width, rise, bend, m, kind = 'lance') {
  const dx = Math.cos(angle), dz = Math.sin(angle)
  const sections = kind === 'snake' ? 15 : kind === 'fiddle' ? 14 : kind === 'monstera' ? 18 : 6
  const profile = (u, v) => {
    const rib = Math.sin(PI * v)
    const spread = kind === 'snake' ? Math.pow(Math.sin(PI * Math.pow(v, 0.74)), 0.48) :
      kind === 'fiddle' ? Math.pow(rib, 0.66) * (0.80 + 0.16 * Math.sin(v * 12)) :
        Math.pow(rib, kind === 'monstera' ? 0.52 : 0.81)
    const side = (2 * u - 1) * width * spread
    const reach = length * v
    const edgeCrumple = kind === 'fiddle' ? 0.011 * Math.sin(18 * v + 1.5 * u) * rib * Math.abs(2 * u - 1) ** 2 : 0
    const y = rise * v + bend * rib - Math.abs(side) * (kind === 'snake' ? 0.62 : 0.22) + edgeCrumple
    return [start[0] + dx * reach - dz * side, start[1] + y, start[2] + dz * reach + dx * side]
  }
  // Two-sided sections leave the outer edges cut back between monstera lobes.
  const surface = (u, v) => {
    if (kind === 'monstera') {
      const slot = Math.pow(Math.abs(Math.sin(4.4 * PI * v + (u > 0.5 ? 0.15 : 0))), 5)
      u = 0.5 + (u - 0.5) * (1 - 0.74 * slot)
    }
    return profile(u, v)
  }
  o.add(grid(kind === 'lance' ? 2 : 6, sections, surface), m)
  if (kind === 'fiddle' || kind === 'monstera') {
    const vein = Array.from({ length: 9 }, (_, k) => {
      const p = profile(0.5, 0.93 * k / 8)
      p[1] += 0.0018
      return p
    })
    o.tube(vein, kind === 'fiddle' ? 0.0016 : 0.0011, leafVein, 9, 4)
  }
}

function plant(kind) {
  const o = model(), rand = prng({ olive: 1203, fiddle: 91, snake: 232, monstera: 812, pampas: 543 }[kind])
  if (kind === 'olive') {
    pot(o, 0.28, 0.385, clay('ac775a'), 0.76)
    const main = [[0, 0.32, 0], [-0.035, 0.71, 0.012], [0.022, 1.14, -0.024], [-0.02, 1.48, 0.018]]
    o.tube(main, 0.021, trunk, 20, 8)
    for (let i = 0; i < 10; i++) {
      const a = i * 2.39996 + (rand() - 0.5) * 0.5, dx = Math.cos(a), dz = Math.sin(a)
      const start = 0.98 + i * 0.05, r = (0.34 + rand() * 0.10) * (1 - i * 0.051)
      const rise = 0.32 + rand() * 0.14
      const limb = (t) => [dx * r * t, start + rise * t, dz * r * t]
      o.rod(limb(0), limb(1), 0.009, trunk, 7, 0.0025)
      for (let twig = 0; twig < 5; twig++) {
        const base = limb(0.31 + twig * 0.158)
        const d = a + (twig % 2 ? -1 : 1) * (0.4 + rand() * 0.6), span = 0.11 + rand() * 0.08
        const end = [base[0] + span * Math.cos(d), base[1] + span * (0.4 + rand() * 0.5), base[2] + span * Math.sin(d)]
        o.rod(base, end, 0.0032, trunk, 5, 0.0013)
        for (let j = 0; j < 9; j++) {
          const t = (j + 2) / 11
          const p = base.map((v, axis) => v + (end[axis] - v) * t)
          leaf(o, p, d + (j % 2 ? -1 : 1) * (0.73 + rand() * 0.73), 0.042 + rand() * 0.033, 0.0095,
            -0.03 + rand() * 0.064, 0.004, leaves[(i + j) % 4])
        }
      }
    }
  } else if (kind === 'fiddle') {
    pot(o, 0.245, 0.345, clay('a69a81'), 0.78)
    o.tube([[0, 0.302, 0], [0.019, 0.81, 0.013], [-0.04, 1.29, 0], [-0.025, 1.67, 0.025]], 0.013, trunk, 26, 8)
    for (let i = 0; i < 19; i++) {
      const a = i * 2.39996 + rand() * 0.45, y = 0.77 + i * 0.047 + rand() * 0.04
      const base = [-0.02, y, 0.012], r = 0.115 + rand() * 0.063
      const end = [base[0] + r * Math.cos(a), y + 0.047 + rand() * 0.05, base[2] + r * Math.sin(a)]
      o.rod(base, end, 0.0043, leafVein, 7, 0.0026)
      leaf(o, end, a, 0.16 + rand() * 0.106, 0.064 + rand() * 0.035, -0.04 + rand() * 0.23,
        0.029 + rand() * 0.055, { ...leaves[i % 4], finish: 'plant:fiddle' }, kind)
    }
  } else if (kind === 'snake') {
    pot(o, 0.19, 0.257, clay('bd936d'), 0.74)
    const blade = material('526a49', { doubleSided: true, finish: 'plant:snake', roughness: 0.62 })
    for (let i = 0; i < 16; i++) {
      const a = i * 2.39996 + rand() * 0.42
      const r = 0.027 + rand() * 0.083
      const y = 0.30 + rand() * 0.44
      const p = [r * Math.cos(a), 0.216, r * Math.sin(a)]
      leaf(o, p, a, 0.085 + 0.23 * r + rand() * 0.095, 0.033 + rand() * 0.017, y, 0.052, blade, kind)
    }
  } else if (kind === 'monstera') {
    pot(o, 0.245, 0.29, clay('a78973'), 0.76)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996 + rand() * 0.4, dx = Math.cos(a), dz = Math.sin(a)
      const y = 0.56 + rand() * 0.53, r = 0.16 + rand() * 0.22
      const end = [dx * r, y, dz * r]
      o.tube([[0.03 * dx, 0.248, 0.03 * dz], [0.12 * dx, 0.31 + y * 0.33, 0.12 * dz], end],
        0.006, leafVein, 12, 7)
      leaf(o, end, a, 0.18 + rand() * 0.20, 0.12 + rand() * 0.06, -0.05 - rand() * 0.11,
        0.045 + rand() * 0.022, leaves[i % 4], kind)
    }
  } else {
    const vase = clay('ba936c')
    o.lathe(0, 0, 0, [[0, 0], [0.111, 0], [0.124, 0.019], [0.146, 0.079], [0.151, 0.168],
      [0.132, 0.229], [0.086, 0.282], [0.06, 0.33], [0.061, 0.344], [0.051, 0.344], [0.045, 0.308], [0, 0.29]], vase)
    const straw = wood('ad9572')
    const plumes = ['c3a77e', 'ceba96', 'c1ab8b', 'd6c39d'].map(linen)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996, dx = Math.cos(a), dz = Math.sin(a)
      const r = 0.05 + rand() * 0.19, h = 0.71 + rand() * 0.39
      o.tube([[0, 0.299, 0], [dx * r * 0.23, h * 0.73, dz * r * 0.23], [dx * r, h, dz * r]], 0.002, straw, 10, 5)
      const length = 0.14 + rand() * 0.15
      const plume = grid(16, 17, (u, v) => {
        const radius = Math.sin(PI * v) ** 0.72 * (0.042 + 0.009 * Math.cos(u * 137 + v * 413)) * (1 - v * 0.63)
        return [dx * (r + v * length * 0.35) + radius * Math.sin(TAU * u), h + v * length,
          dz * (r + v * length * 0.35) + radius * Math.cos(TAU * u)]
      })
      o.add(plume, plumes[i % 4])
      for (let j = 0; j < 7; j++) {
        const v = 0.14 + rand() * 0.53, p = grid(1, 2, (u, t) => {
          const len = r + v * length * 0.35 + t * (0.025 + (j % 3) * 0.006)
          return [dx * len + (u - 0.5) * 0.003, h + (v + t * 0.21) * length, dz * len]
        })
        o.add(p, { ...plumes[i % 4], doubleSided: true })
      }
    }
  }
  return o
}
for (const [kind, style, title, notes] of [
  ['olive', [C, D, P], 'Indoor olive in raw clay', 'Asymmetric branching and narrow grey-green leaves in a terracotta floor pot.'],
  ['fiddle', [C, P], 'Fiddle-leaf fig in textured stoneware', 'Broad fiddle-shaped leaves with a visible central rib and individually angled stems.'],
  ['snake', [D, M], 'Snake plant in tapered sandstone pot', 'Upright, banded folded leaves with warm margins.'],
  ['monstera', [C, P], 'Monstera in buff stoneware', 'Split-leaf plant with staggered petioles and scalloped leaf lobes.'],
  ['pampas', [D, F, P], 'Dried pampas in wheel-thrown vase', 'Splayed dried stems in a narrow-necked clay vase.'],
]) entry(kind + '_plant', 'plantPot', title, style, ['living', 'entry', 'office', 'primary', 'terrace'], notes,
  () => plant(kind), { textureSize: 512, ...(kind === 'olive' ? { lodPreserve: ['surface:oak'] } : {}) })

entry('planter_limestone', 'planterUrn', 'Large honed limestone planter', [C, D, P], ['living', 'entry', 'terrace', 'garden'],
  'Wide slightly tapered floor planter with soil, sized for a root ball about 0.5 m across.',
  () => { const o = model(); pot(o, 0.347, 0.52, stone('c4b397'), 0.83); return o })

function pillow(color, lumbar = false) {
  const o = model(), w = lumbar ? 0.58 : 0.49, d = lumbar ? 0.34 : 0.48
  const m = linen(color)
  const at = (u, v, side) => {
    const x = (u - 0.5) * 2, z = (v - 0.5) * 2
    const edge = Math.max(Math.abs(x), Math.abs(z))
    const taper = 0.96 - 0.085 * Math.abs(x * z) ** 7
    const high = 0.076 * Math.max(0, (1 - x * x) * (1 - z * z)) ** 0.45
    const wrinkle = (Math.sin(u * 53 + v * 18) + Math.sin(v * 47 - u * 17)) * Math.max(0, edge ** 4 - edge ** 18) * 0.008
    return [x * w * 0.5 * taper, 0.007 * Math.sin(4 * x + 3 * z) + side * (high + wrinkle),
      z * d * 0.5 * taper]
  }
  o.add(grid(31, 30, (u, v) => at(1 - u, v, 1)), m)
  o.add(grid(31, 30, (u, v) => at(u, v, -1)), m)
  const rim = []
  for (let i = 0; i < 18; i++) rim.push(at(i / 18, 0, 0))
  for (let i = 0; i < 18; i++) rim.push(at(1, i / 18, 0))
  for (let i = 0; i < 18; i++) rim.push(at(1 - i / 18, 1, 0))
  for (let i = 0; i < 18; i++) rim.push(at(0, 1 - i / 18, 0))
  o.tube(rim, 0.0027, linen(lumbar ? '98644e' : '9f9277'), 89, 5, true)
  return o
}
entry('pillow_olive', 'pillow', 'Washed olive linen pillow', [C, M, P], tabletop,
  'Square cushion with a stitched piped edge, filled crown and small seam wrinkles.', () => pillow('7e805e'), { small: true })
entry('pillow_clay', 'pillow', 'Clay linen lumbar pillow', [D, F], tabletop,
  'Lower rectangular cushion with soft corners and matching clay piping.', () => pillow('b27762', true), { small: true })

function thrown(color, folded) {
  const o = model(), m = { ...linen(color), doubleSided: true }
  const sheet = (u, v, layer = 0) => {
    const x = (u - 0.5) * (folded ? 0.51 : 0.71) + 0.012 * Math.sin(TAU * v + layer)
    const z = (v - 0.5) * (folded ? 0.40 : 0.94) + layer * 0.016
    const bend = folded ? 0.022 * (Math.sin(PI * v) ** 0.52) :
      0.25 * (1 - Math.exp(-(((v - 0.53) * 5) ** 2)))
    const pleats = Math.sin(u * (folded ? 22 : 23 + 7 * v) - 7 * v + 1.25 * Math.sin(u * 13 - v * 6))
    const crease = 0.35 * Math.cos(v * 24 + u * 15)
    const y = (folded ? layer * 0.024 + bend : 0.26 - bend) +
      (folded ? 0.005 : 0.012 + 0.019 * (1 - v) ** 2) * (pleats + crease)
    return [x, y, z]
  }
  for (let layer = 0; layer < (folded ? 3 : 1); layer++) {
    o.add(grid(27, 19, (u, v) => sheet(u, v, layer)), m)
    if (folded && layer > 0) {
      o.add(grid(27, 3, (u, v) => {
        const a = sheet(u, 1, layer - 1), b = sheet(u, 1, layer)
        return a.map((value, i) => value + v * (b[i] - value) + (i === 2 ? Math.sin(PI * v) * 0.021 : 0))
      }), m)
    }
  }
  for (let i = 0; i < 54; i++) {
    const u = (i + 0.5) / 54
    o.add(grid(1, 3, (a, b) => {
      const p = sheet(u + (a - 0.5) * 0.007, 0, folded ? 2 : 0)
      return [p[0] + b * 0.009 * Math.sin(i), p[1] - 0.02 * b, p[2] - (0.032 + 0.014 * Math.cos(i * 13)) * b]
    }), m)
  }
  return o
}
entry('throw_slate', 'throw', 'Slate-blue fringed wool throw', [P, M], tabletop,
  'Loosely draped over a rounded seat back. Raised centre marks the support line.', () => thrown('768187', false), { small: true })
entry('throw_oat', 'throw', 'Folded oatmeal throw', [F, C, D], tabletop,
  'Three folds with a rolled edge and fine fringe on one end.', () => thrown('c8b59c', true), { small: true })

function frame(w, h, kind, finish, print) {
  const o = model(), border = kind === 'poster' ? 0.011 : 0.026
  const depth = kind === 'poster' ? 0.018 : 0.043
  const offset = depth * 0.39
  if (print) {
    const mat = kind === 'poster' ? 0 : 0.042
    o.box(0, h / 2, 0, w, h, depth * 0.68, ink, 0.002)
    const point = (u, v, gap, z) => [(u - 0.5) * (w - 2 * gap), gap + v * (h - 2 * gap), z]
    if (mat) o.add(grid(16, 12, (u, v) => point(u, v, border, offset - 0.001)), material('eadfc9', { roughness: 0.93 }))
    const iw = w - 2 * (mat + border), ih = h - 2 * (mat + border)
    const map = material('ffffff', { print, aspect: iw / ih, roughness: 0.92 })
    o.add(grid(18, 14, (u, v) => point(u, v, mat + border, offset)), map)
    for (const y of [border / 2, h - border / 2]) o.box(0, y, offset * 0.34, w, border, depth, finish, 0.0025)
    for (const x of [-(w - border) / 2, (w - border) / 2]) o.box(x, h / 2, offset * 0.34, border, h - 2 * border, depth, finish, 0.0025)
    return o
  }
  const face = material('d8dcd5', { metal: 1, roughness: 0.033, mirror: true })
  const outline = kind === 'round' ?
    Array.from({ length: 96 }, (_, i) => [w / 2 * Math.cos(-TAU * i / 96), h / 2 + h / 2 * Math.sin(-TAU * i / 96)]) :
    [[-w / 2, 0.006], [-w / 2, h - w / 2], ...Array.from({ length: 47 }, (_, i) => {
      const a = PI - PI * (i + 1) / 47
      return [w * 0.5 * Math.cos(a), h - w * 0.5 + w * 0.5 * Math.sin(a)]
    }), [w / 2, 0.006], [w / 2 - 0.01, 0], [-w / 2 + 0.01, 0]]
  const center = h / 2
  const inner = outline.map(([x, y]) => [x * (1 - border / w), center + (y - center) * (1 - border / h)])
  const shape = new T.Shape(inner.map(([x, y]) => new T.Vector2(x, y)))
  o.add(new T.ShapeGeometry(shape).translate(0, 0, offset), face)
  o.add(new T.ShapeGeometry(shape).rotateY(PI).translate(0, 0, -offset), ink)
  o.tube(outline.map(([x, y]) => [x * (1 - 0.4 * border / w), center + (y - center) * (1 - 0.4 * border / h), 0]),
    kind === 'round' ? 0.013 : 0.016, finish, kind === 'round' ? 128 : 140, 8, true)
  return o
}
for (const [kind, w, h, style, finish, title] of [
  ['round', 0.83, 0.83, [C, P, F], brass, 'Round satin brass mirror'],
  ['arch', 0.71, 1.03, [C, D, F], oak, 'Arched natural oak wall mirror'],
  ['full', 0.67, 1.75, [M, P, U], dark, 'Full-length charcoal arch mirror'],
]) entry('mirror_' + kind, 'mirror', title, style, ['entry', 'bath', 'primary', 'bedroom'],
  kind === 'full' ? 'Floor-standing arched silhouette. The +Z glass samples the room environment.' :
    'Wall-mounted thin frame. The +Z glass samples the room environment.',
  () => frame(w, h, kind, finish), { sample: { yaw: 18, elevation: 8 } })

for (const [print, w, h, style, finish, kind, notes] of [
  ['tide', 1.46, 0.88, [P], oak, 'frame', 'Blue-gray coastal horizon with a pale solid oak frame.'],
  ['mesa', 0.96, 0.68, [D], wood('806649'), 'frame', 'Ochre mesa layers over a warm sun and a mid-tone walnut frame.'],
  ['ridge', 1.13, 0.75, [M], dark, 'frame', 'Mountain silhouettes with a snow line and a dark frame.'],
  ['earth', 0.71, 0.86, [D, C], oak, 'frame', 'Overlapping clay and umber forms on grained paper.'],
  ['field', 0.85, 0.65, [F, C], wood('806649'), 'frame', 'Muted olive slopes and warm fallow fields in walnut.'],
  ['forms', 0.58, 0.76, [C, P], dark, 'poster', 'Ochre and sage geometric poster in a slim charcoal frame.'],
  ['study', 0.60, 0.67, [D], dark, 'poster', 'A contrasting red block study.'],
]) entry('art_' + print, 'art', printNames[print], style, walls, notes,
  () => frame(w, h, kind, finish, print), { textureSize: 1024, sample: { yaw: 10, elevation: 6, lift: 0.11 } })

function hearth(finish, wide) {
  const o = model(), w = wide ? 2.18 : 1.79, h = wide ? 1.34 : 1.24
  const opening = wide ? 1.21 : 0.88, base = 0.18, openingHeight = 0.58, z = -0.035
  const span = (w - opening) / 2
  const side = finish === 'limestone' ? stone('d7c5aa') : stone('9d8a75')
  const inner = material('3c3831', { finish: 'surface:stone', roughness: 0.89 })
  const firebed = material('282622', { finish: 'surface:stone', roughness: 0.91 })
  o.box(0, 0.08, 0.102, w + 0.09, 0.16, 0.64, side, 0.013)
  for (const sideX of [-1, 1]) {
    o.box(sideX * (opening + span) / 2, (openingHeight + base) / 2, z, span, openingHeight + base, 0.35, side, 0.008)
    o.box(sideX * (opening / 2 - 0.006), base + openingHeight / 2, z - 0.035, 0.012, openingHeight, 0.275, inner, 0.002)
  }
  o.box(0, base + openingHeight + (h - base - openingHeight) / 2 - 0.03, z,
    w, h - base - openingHeight - 0.06, 0.35, side, 0.009)
  o.box(0, h - 0.05, z + 0.035, w + 0.075, 0.10, 0.43, side, 0.009)
  o.box(0, openingHeight / 2 + base, z - 0.164, opening, openingHeight, 0.02, inner)
  o.box(0, base + openingHeight - 0.011, z - 0.035, opening, 0.022, 0.28, inner)
  o.box(0, base - 0.006, z - 0.02, opening, 0.029, 0.28, firebed)
  const rand = prng(39)
  for (let i = 0; i < 16; i++) {
    o.ellipsoid((rand() - 0.5) * opening * 0.82, base + 0.01, z + (rand() - 0.5) * 0.18,
      0.027 + rand() * 0.028, 0.009 + rand() * 0.009, 0.019 + rand() * 0.02, firebed, 10)
  }
  o.extras.fireCard = { center: [0, base + 0.24, z + 0.015], size: [opening * 0.88, 0.45], normal: [0, 0, 1] }
  return o
}
entry('hearth_limestone', 'fireplace', 'Wide honed limestone surround and hearth', [C, P, D], ['living'],
  'Hollow lined firebox, raised hearth slab and dark ember bed. Scene extras specify the fire-card plane.',
  () => hearth('limestone', true))
entry('hearth_smoked_stone', 'fireplace', 'Smoked stone mantel and recessed hearth', [M, F], ['living'],
  'Compact warm-gray surround with a thick mantel and recessed ember bed. Scene extras specify the fire-card plane.',
  () => hearth('smoked', false))

function television() {
  const o = model(), w = 1.46, h = 0.836, d = 0.038
  o.box(0, h / 2, 0, w, h, d, dark, 0.008)
  o.box(0, h / 2 + 0.005, d * 0.51, w - 0.016, h - 0.021, 0.003,
    material('15181d', { metal: 0.32, roughness: 0.13, clearcoat: 0.37 }), 0.002)
  o.box(0, h * 0.38, -d * 0.51, w * 0.52, h * 0.43, 0.018, ink, 0.007)
  o.box(w * 0.43, 0.006, d * 0.54, 0.012, 0.003, 0.002, material('b4b8ad'), 0)
  return o
}
entry('tv_flat_65', 'tv', '65-inch flat panel with dark screen', [U], ['living', 'primary'],
  'Wall-mounted flat panel with near-black glossy glass, narrow bezel and rear electronics housing.', television)

function magazine() {
  const o = model(), colors = [wood('747771'), wood('b79c7d'), material('ffffff', { print: 'magazine', aspect: 0.75, roughness: 0.85 })]
  const dims = [[0.23, 0.31, -0.10], [0.24, 0.29, 0.13], [0.22, 0.29, -0.12]]
  for (const [i, [w, d, a]] of dims.entries()) {
    const y = 0.007 + i * 0.010
    o.box(0, y, 0, w - 0.001, 0.008, d - 0.002, pages, 0.001, a)
    for (const side of [-1, 1]) {
      const cover = grid(12, 16, (u, v) => {
        const x = (u - 0.5) * w, z = (0.5 - v) * d
        return [x, y + side * 0.0045 + 0.0015 * u ** 5 * (1 - v) ** 4, z]
      })
      cover.rotateY(a)
      o.add(cover, { ...colors[i], doubleSided: true })
    }
  }
  return o
}
entry('magazine_field_notes', 'magazine', 'Field Notes magazine stack', [C, D, P, F], ['living', 'office', 'entry'],
  'Three thin offset magazines with page edges and original cover typography and illustration.', magazine,
  { small: true, sample: { yaw: 19, elevation: 62 } })

function books() {
  const o = model()
  const colors = [wood('948b74'), linen('483d36'), linen('5e6f65')]
  for (const [i, m] of colors.entries()) {
    const w = 0.31 - 0.025 * i, d = 0.226 - 0.009 * i, y = 0.017 + 0.031 * i, a = 0.07 - i * 0.12
    o.box(0, y, 0, w - 0.008, 0.025, d - 0.009, pages, 0.002, a)
    for (const off of [-0.013, 0.013]) o.box(0, y + off, 0, w, 0.004, d, m, 0.001, a)
    const z = d / 2 - 0.003
    o.box(z * Math.sin(a), y, z * Math.cos(a), w, 0.028, 0.006, m, 0.002, a)
    for (const x of [-w * 0.39, w * 0.39]) o.box(x * Math.cos(a) + z * Math.sin(a), y,
      z * Math.cos(a) - x * Math.sin(a) + 0.002, 0.003, 0.019, 0.003, brass, 0, a)
  }
  return o
}
entry('books_linen', 'books', 'Cloth-bound book stack', [M, F, C], ['living', 'office', 'entry'],
  'Three slightly offset hardbacks with cloth spines, deckled pages and small foil bands.', books, { small: true })

function candle() {
  const o = model()
  o.lathe(0, 0, 0, [[0, 0], [0.043, 0], [0.047, 0.007], [0.048, 0.056], [0.048, 0.099],
    [0.046, 0.106], [0.042, 0.106], [0.041, 0.093], [0.04, 0.072], [0, 0.069]], clay('74634b'))
  disk(o, 0, 0.072, 0, 0.041, 0.007, material('e2d4b6', { roughness: 0.87 }))
  o.tube([[0, 0.077, 0], [0, 0.083, 0], [0.002, 0.087, 0.001]], 0.0013, ink, 6, 6)
  return o
}
entry('candle_stoneware', 'candle', 'Stoneware candle with unlit wick', [C, D, M], tabletop,
  'Unglazed low jar with an inset wax surface and short wick.', candle, { small: true })

function tray() {
  const o = model(), m = wood('936c4a')
  o.box(0, 0.009, 0, 0.42, 0.018, 0.29, m, 0.007)
  for (const side of [-1, 1]) {
    o.box(0, 0.024, side * 0.14, 0.42, 0.038, 0.014, m, 0.006)
    o.box(side * 0.203, 0.024, 0, 0.014, 0.038, 0.27, m, 0.006)
    const x = side * 0.202
    o.tube([[x, 0.042, -0.052], [x, 0.069, -0.048], [x, 0.074, 0], [x, 0.069, 0.048], [x, 0.042, 0.052]],
      0.004, brass, 24, 8)
  }
  return o
}
entry('tray_walnut', 'tray', 'Walnut catchall tray', [C, M, F], ['living', 'entry', 'office', 'primary'],
  'Low-lipped dark timber tray with aged brass loops.', tray, { small: true })

function sculpture() {
  const o = model()
  const g = new T.TorusGeometry(0.142, 0.043, 21, 96, Math.PI * 1.53)
  g.scale(1.02, 0.86, 0.90).rotateZ(-0.45).rotateY(0.31).translate(0.005, 0.217, 0)
  const positions = g.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
    positions.setXYZ(i, x + 0.005 * Math.cos(31 * y + z * 14), y + 0.004 * Math.sin(42 * x), z)
  }
  g.computeVertexNormals()
  o.add(g, stone('b28a68'))
  for (const a of [0, Math.PI * 1.53]) {
    const p = V(0.142 * Math.cos(a) * 1.02, 0.142 * Math.sin(a) * 0.86, 0)
    const r = new T.Matrix4().makeRotationY(0.31).multiply(new T.Matrix4().makeRotationZ(-0.45))
    p.applyMatrix4(r).add(V(0.005, 0.217, 0))
    o.ellipsoid(...p.toArray(), 0.043, 0.037, 0.036, stone('b28a68'), 22)
  }
  o.box(0, 0.034, 0, 0.26, 0.068, 0.17, stone('61594d'), 0.007)
  return o
}
entry('sculpture_arc', 'sculpture', 'Hand-formed stoneware arc', [D, C, M], ['living', 'entry', 'office'],
  'Imperfect open stoneware loop on a low dark mineral plinth.', sculpture, { small: true })

function ceramicBowl() {
  const o = model()
  const foot = clay('84634e')
  const glaze = clay('bdab8f')
  o.lathe(0, 0, 0, [[0, 0], [0.075, 0], [0.078, 0.004], [0.076, 0.011], [0, 0.013]], foot, 48)
  const profile = [[0, 0.009], [0.077, 0.009], [0.105, 0.018], [0.127, 0.034], [0.147, 0.055], [0.158, 0.065],
    [0.159, 0.070], [0.155, 0.072], [0.150, 0.069], [0.138, 0.056], [0.115, 0.036], [0.090, 0.027], [0, 0.023]]
  const shell = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 84)
  const vertices = shell.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
    const a = Math.atan2(z, x)
    const wobble = 1 + 0.009 * Math.cos(3 * a) + 0.007 * Math.sin(5 * a)
    vertices.setXYZ(i, x * wobble, y + 0.0012 * Math.sin(3 * a) * (y / 0.072) ** 2, z * wobble)
  }
  shell.computeVertexNormals()
  o.add(shell, glaze)
  return o
}
entry('ceramic_bowl', 'ceramic', 'Hand-thrown stoneware catchall', [C, D, P, F], ['entry', 'living', 'dining'],
  'Shallow table bowl with a slightly irregular turned rim and an exposed clay foot.', ceramicBowl, { small: true, sample: { yaw: 25, elevation: 49 } })

export { pieces }
