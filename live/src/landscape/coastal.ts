import * as THREE from 'three'
import { mulberry } from '../builder/geo'

// Procedural coastal-Southern-California planting (palms, Italian stone pine, eucalyptus, agave / aloe, bird of paradise,
// lavender / rosemary mounds, chaparral clumps). No textures: every shape is a handful of vertex-coloured triangles, seeded and
// deterministic, so a whole planting is a few instanced draws and adds nothing to the download.

type V3 = THREE.Vector3
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = v3(0, 1, 0)
type RGB = [number, number, number]
const hex = (h: string): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b] }
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k]

class GB {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; idx: number[] = []
  vert(p: V3, n: V3, c: RGB): number {
    this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.col.push(c[0], c[1], c[2])
    return this.pos.length / 3 - 1
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c) }
  /** tapered, pointed blade: 3 stations, `droop` bends the tip down (quadratic), flat double-sided card */
  blade(base: V3, dir: V3, side: V3, len: number, wid: number, droop: number, c0: RGB, c1: RGB, n: V3, tipLift = 0) {
    const ids: number[] = []
    for (let i = 0; i <= 2; i++) {
      const t = i / 2
      const c = base.clone().addScaledVector(dir, len * t)
      c.y += -droop * len * t * t + tipLift * len * t * t
      const w = wid * (i === 0 ? 0.6 : 1) * 0.5
      const col = mix(c0, c1, t)
      ids.push(this.vert(c.clone().addScaledVector(side, -w), n, col), this.vert(c.clone().addScaledVector(side, w), n, col))
    }
    const tip = base.clone().addScaledVector(dir, len * 1.18); tip.y += -droop * len * 1.4 + tipLift * len * 1.4
    const tp = this.vert(tip, n, c1)
    this.tri(ids[0], ids[1], ids[3]); this.tri(ids[0], ids[3], ids[2])
    this.tri(ids[2], ids[3], ids[5]); this.tri(ids[2], ids[5], ids[4])
    this.tri(ids[4], ids[5], tp)
  }
  /** tapered tube through points; radii per point; open ends */
  tube(pts: V3[], radii: number[], sides: number, colorAt: (t: number, k: number) => RGB) {
    const rings: number[][] = []
    for (let i = 0; i < pts.length; i++) {
      const tan = (pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)])).normalize()
      const a = Math.abs(tan.y) > 0.95 ? v3(1, 0, 0) : UP
      const s = new THREE.Vector3().crossVectors(tan, a).normalize(), u = new THREE.Vector3().crossVectors(s, tan).normalize()
      const ring: number[] = []
      for (let k = 0; k <= sides; k++) {
        const ang = (k / sides) * Math.PI * 2
        const n = s.clone().multiplyScalar(Math.cos(ang)).addScaledVector(u, Math.sin(ang))
        ring.push(this.vert(pts[i].clone().addScaledVector(n, radii[i]), n, colorAt(i / (pts.length - 1), k / sides)))
      }
      rings.push(ring)
    }
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][k + 1], c = rings[i + 1][k], d = rings[i + 1][k + 1]
      this.tri(a, c, b); this.tri(b, c, d)
    }
  }
  /** lumpy ellipsoid pad with outward normals */
  blob(c: V3, rx: number, ry: number, rz: number, rnd: () => number, cLow: RGB, cHigh: RGB, jitter = 0.18, segs = 9, rings = 6) {
    const grid: number[][] = []
    for (let j = 0; j <= rings; j++) {
      const phi = (j / rings) * Math.PI
      const row: number[] = []
      for (let k = 0; k < segs; k++) {
        const th = (k / segs) * Math.PI * 2
        const jx = 1 + (rnd() - 0.5) * jitter * 2
        const d = v3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th))
        const p = v3(c.x + d.x * rx * jx, c.y + d.y * ry * jx, c.z + d.z * rz * jx)
        const n = v3(d.x / rx, d.y / ry * 1.1, d.z / rz).normalize()
        row.push(this.vert(p, n, mix(cLow, cHigh, (d.y + 1) / 2 * (0.8 + rnd() * 0.3))))
      }
      grid.push(row)
    }
    for (let j = 0; j < rings; j++) for (let k = 0; k < segs; k++) {
      const a = grid[j][k], b = grid[j][(k + 1) % segs], c2 = grid[j + 1][k], d = grid[j + 1][(k + 1) % segs]
      this.tri(a, c2, b); this.tri(b, c2, d)
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeBoundingSphere(); g.computeBoundingBox()
    return g
  }
}

const rad = (c: V3, p: V3) => p.clone().sub(c).normalize()
const jit = (r: () => number, k: number) => 1 + (r() - 0.5) * 2 * k

// --------------------------------------------------------------------------------------------- palms

const BARK_PALM = hex('#8b8478'), BARK_PALM_D = hex('#5d574d'), FROND = hex('#34592a'), FROND_T = hex('#5f8a3a'), DEAD = hex('#7a6340')

function fanFrond(g: GB, base: V3, ang: number, elev: number, len: number, blades: number, c0: RGB, c1: RGB, r: () => number) {
  const dir = v3(Math.cos(ang) * Math.cos(elev), Math.sin(elev), Math.sin(ang) * Math.cos(elev)).normalize()
  const side = v3(-Math.sin(ang), 0, Math.cos(ang))
  const petLen = len * 0.55
  const tipP = base.clone().addScaledVector(dir, petLen)
  tipP.y -= 0.12 * petLen * (1 - elev)
  const fanUp = new THREE.Vector3().crossVectors(side, dir).normalize()
  if (fanUp.y < 0) fanUp.negate()
  // petiole: a thin blade
  g.blade(base, dir, side, petLen, 0.05, 0.05, shade(c0, 0.8), shade(c0, 0.9), UP)
  for (let j = 0; j < blades; j++) {
    const u = (j / (blades - 1)) * 2 - 1 // -1..1
    const bd = dir.clone().multiplyScalar(Math.cos(u * 1.15)).addScaledVector(side, Math.sin(u * 1.15)).normalize()
    bd.y -= 0.12 + Math.abs(u) * 0.28 + (elev < 0 ? 0.3 : 0)
    bd.normalize()
    const bl = len * 0.5 * (1 - Math.abs(u) * 0.28) * jit(r, 0.1)
    g.blade(tipP, bd, new THREE.Vector3().crossVectors(bd, fanUp).normalize(), bl, 0.11, 0.22 + (elev < 0 ? 0.25 : 0), c0, c1, fanUp.clone().multiplyScalar(0.6).add(UP.clone().multiplyScalar(0.5)).normalize())
  }
}

/** Mexican fan palm (Washingtonia): very tall slim trunk, small round crown of fan fronds, skirt of dead fronds */
export function fanPalm(seed: number, H = 12, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 7919 + 3), g = new GB()
  const lean = (r() - 0.5) * 0.9, curve = (r() - 0.5) * 0.7
  const trunkH = H * 0.9
  const pts: V3[] = [], rs: number[] = []
  const N = 9
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(v3(Math.sin(t * Math.PI * 0.5) * lean * t + Math.sin(t * 5) * 0.03, t * trunkH, Math.sin(t * Math.PI * 0.5) * curve * t))
    rs.push(0.2 * (1 - t * 0.45) + (t < 0.08 ? (0.08 - t) * 1.2 : 0))
  }
  g.tube(pts, rs, 7, (t, k) => mix(BARK_PALM, BARK_PALM_D, 0.5 + 0.5 * Math.sin(t * 90 + k * 3)))
  const top = pts[N].clone()
  const s = H / 12
  const fronds = Math.round(15 * detail) + 3
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.399 + r() * 0.3, e = (i / fronds) * 1.2 - 0.45 // old fronds low and drooping, young ones upright
    fanFrond(g, top.clone().add(v3(0, 0.1 * s, 0)), a, e, 2.1 * s * jit(r, 0.12), Math.round(22 * Math.sqrt(detail)) + 4, mix(FROND, shade(FROND, 0.8), r() * 0.5), mix(FROND_T, FROND, r() * 0.3), r)
  }
  const skirt = Math.round(10 * detail) + 2
  for (let i = 0; i < skirt; i++) fanFrond(g, top.clone().add(v3(0, -0.5 * s - r() * 0.35 * s, 0)), i * 2.399 + r(), -1.2 + r() * 0.15, 1.7 * s, 9, DEAD, shade(DEAD, 1.1), r)
  return g.geometry()
}

/** King palm (Archontophoenix): shorter, pale trunk, green crownshaft, arching pinnate fronds */
export function kingPalm(seed: number, H = 8, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 6007 + 11), g = new GB()
  const lean = (r() - 0.5) * 0.6
  const pts: V3[] = [], rs: number[] = []
  const N = 8, trunkH = H * 0.86
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(v3(lean * t * t, t * trunkH, 0)); rs.push(0.15 * (1 - t * 0.3)) }
  g.tube(pts, rs, 7, (t, k) => mix(hex('#a89f8e'), hex('#7d7567'), 0.5 + 0.5 * Math.sin(t * 60 + k * 2)))
  const top = pts[N].clone()
  g.tube([top.clone(), top.clone().add(v3(0, 0.4, 0)), top.clone().add(v3(0, 0.9, 0))], [0.13, 0.12, 0.1], 7, (t) => mix(hex('#6f9a4a'), hex('#8dad5c'), t))
  const crown = top.clone().add(v3(0, 0.85, 0))
  const s = H / 8
  const fronds = Math.round(9 * detail) + 2
  for (let i = 0; i < fronds; i++) {
    const a = i * 2.399 + r() * 0.3, e = 0.75 - (i / fronds) * 1.15
    const dir = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize()
    const side = v3(-Math.sin(a), 0, Math.cos(a))
    const L = 2.7 * s * jit(r, 0.1), droop = 0.45 + (0.8 - e) * 0.5
    const stations = Math.round(15 * Math.sqrt(detail)) + 4
    const col0 = mix(hex('#4a7a35'), hex('#3c6a2c'), r()), col1 = hex('#79a54a')
    for (let k = 1; k <= stations; k++) {
      const t = k / stations
      const p = crown.clone().addScaledVector(dir, L * t); p.y -= droop * L * t * t
      for (const sg of [-1, 1]) {
        const ld = side.clone().multiplyScalar(sg).addScaledVector(dir, 0.35).add(v3(0, -0.55 - t * 0.4, 0)).normalize()
        g.blade(p, ld, new THREE.Vector3().crossVectors(ld, dir).normalize(), 0.75 * s * (Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * 0.75 + 0.3), 0.1, 0.1, col0, col1, UP)
      }
    }
    g.blade(crown, dir, side, L, 0.05, droop, hex('#5a7a3a'), hex('#8aa05a'), UP)
  }
  return g.geometry()
}

// --------------------------------------------------------------------------------------------- trees

/** Italian stone pine: clear bent trunk, flat-topped umbrella of dense dark pads on spreading limbs */
export function stonePine(seed: number, H = 11, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 4001 + 5), g = new GB()
  const bark = hex('#6e5a48'), barkD = hex('#4a3b30')
  const trunkH = H * 0.42, lean = (r() - 0.5) * 1.1, lz = (r() - 0.5) * 1.1
  const tpts: V3[] = [], trs: number[] = []
  for (let i = 0; i <= 6; i++) { const t = i / 6; tpts.push(v3(lean * t * t, t * trunkH, lz * t * t)); trs.push(0.34 * (1 - t * 0.5) + (t < 0.1 ? 0.1 : 0)) }
  g.tube(tpts, trs, 7, (t, k) => mix(bark, barkD, 0.5 + 0.5 * Math.sin(k * 9 + t * 20)))
  const top = tpts[6]
  const limbs = 4 + (detail >= 0.8 ? 1 : 0)
  const padCol0 = hex('#14291a'), padCol1 = hex('#33512a'), needle = hex('#456a30')
  const pad = (c: V3, rx: number, ry: number) => {
    g.blob(c, rx, ry, rx * (0.85 + r() * 0.3), r, padCol0, padCol1, 0.2, 10, 5)
    g.blob(c.clone().add(v3(0, -ry * 0.55, 0)), rx * 0.78, ry * 0.8, rx * 0.74, r, padCol0, padCol0, 0.2, 9, 4)
    const tufts = Math.round(80 * detail * (rx / 2))
    for (let i = 0; i < tufts; i++) {
      const th = r() * Math.PI * 2, ph = Math.acos(1 - r() * 0.95) // upper hemisphere + sides
      const d = v3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.6, Math.sin(ph) * Math.sin(th)).normalize()
      const p = v3(c.x + d.x * rx * 0.92, c.y + d.y * ry * 1.0, c.z + d.z * rx * 0.92)
      for (let q = 0; q < 3; q++) {
        const dd = d.clone().add(v3((r() - 0.5) * 0.9, (r() - 0.4) * 0.6, (r() - 0.5) * 0.9)).normalize()
        const sd = new THREE.Vector3().crossVectors(dd, UP).normalize()
        g.blade(p, dd, sd.lengthSq() ? sd : v3(1, 0, 0), 0.7 + r() * 0.4, 0.3, -0.12, mix(padCol1, needle, r()), mix(needle, hex('#7c9a48'), r()), d)
      }
    }
  }
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + r() * 0.8
    const out = H * (0.1 + r() * 0.07), up = H * (0.16 + r() * 0.1)
    const end = top.clone().add(v3(Math.cos(a) * out, up, Math.sin(a) * out))
    const mid = top.clone().lerp(end, 0.5).add(v3(0, -0.1, 0))
    g.tube([top.clone().add(v3(0, -0.3, 0)), mid, end], [0.2, 0.14, 0.09], 6, (t) => mix(bark, barkD, t))
    pad(end.clone().add(v3(0, 0.55, 0)), H * (0.17 + r() * 0.05), H * 0.1)
  }
  const crownEnd = top.clone().add(v3(0, H * 0.34, 0))
  g.tube([top.clone(), top.clone().lerp(crownEnd, 0.5), crownEnd], [0.2, 0.14, 0.09], 6, (t) => mix(bark, barkD, t))
  pad(crownEnd.clone().add(v3(0, 0.5, 0)), H * 0.2, H * 0.1)
  return g.geometry()
}

/** Eucalyptus (blue gum): tall, pale leaning trunk, open crown of drooping blue-grey leaf strands */
export function eucalyptus(seed: number, H = 16, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 5003 + 13), g = new GB()
  const bark = hex('#b7ab98'), barkD = hex('#8a7d6a')
  const lean = (r() - 0.5) * 2.2, lz = (r() - 0.5) * 2.2
  const trunkH = H * 0.55
  const tp: V3[] = [], tr: number[] = []
  for (let i = 0; i <= 8; i++) { const t = i / 8; tp.push(v3(lean * t * t, t * trunkH, lz * t * t + Math.sin(t * 4) * 0.2)); tr.push(0.3 * (1 - t * 0.55) + (t < 0.08 ? 0.08 : 0)) }
  g.tube(tp, tr, 7, (t, k) => mix(bark, barkD, 0.5 + 0.5 * Math.sin(k * 11 + t * 30) * (0.4 + t * 0.4)))
  const top = tp[8]
  const leaf0 = hex('#47665a'), leaf1 = hex('#7f9c8a'), blobC = hex('#34503f')
  const clusters = Math.round(5 * (detail >= 0.8 ? 1 : 0.8)) + 1
  for (let i = 0; i < clusters; i++) {
    const a = (i / clusters) * Math.PI * 2 + r() * 0.9
    const out = H * (0.12 + r() * 0.12), up = H * (0.15 + r() * 0.3)
    const c = top.clone().add(v3(Math.cos(a) * out, up, Math.sin(a) * out))
    g.tube([top.clone().add(v3(0, -0.5, 0)), top.clone().lerp(c, 0.5), c], [0.16, 0.11, 0.06], 5, (t) => mix(bark, barkD, t))
    const R = H * (0.1 + r() * 0.04)
    g.blob(c, R, R * 0.7, R, r, blobC, mix(blobC, leaf0, 0.6), 0.25, 7, 4)
    const strands = Math.round(110 * detail)
    for (let s = 0; s < strands; s++) {
      const th = r() * Math.PI * 2, ph = Math.acos(1 - r() * 1.9)
      const d = v3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th))
      const p = v3(c.x + d.x * R * 0.9, c.y + d.y * R * 0.65, c.z + d.z * R * 0.9)
      const dd = d.clone().add(v3(0, -0.5, 0)).normalize()
      const sd = new THREE.Vector3().crossVectors(dd, UP).normalize()
      g.blade(p, dd, sd.lengthSq() ? sd : v3(1, 0, 0), 0.9 + r() * 0.7, 0.22, 0.8 + r() * 0.5, leaf0, mix(leaf1, leaf0, r() * 0.4), rad(c, p))
    }
  }
  return g.geometry()
}

/** dark-green chaparral clump (scrub oak / toyon / sage): lumpy mound with leaf spikes, for the hillside */
export function chaparral(seed: number, H = 1.5, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 3571 + 29), g = new GB()
  const c0 = hex('#243a25'), c1 = hex('#4a5f33'), c2 = hex('#6d7a45')
  const lobes = 3 + Math.floor(r() * 2)
  for (let l = 0; l < lobes; l++) {
    const a = r() * Math.PI * 2, d = r() * H * 0.45
    const c = v3(Math.cos(a) * d, H * (0.35 + r() * 0.15), Math.sin(a) * d)
    const R = H * (0.42 + r() * 0.22)
    g.blob(c, R, R * 0.8, R, r, c0, c1, 0.22, 8, 4)
    const sp = Math.round(16 * detail)
    for (let s = 0; s < sp; s++) {
      const th = r() * Math.PI * 2, ph = Math.acos(1 - r() * 1.4)
      const dd = v3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th))
      const p = v3(c.x + dd.x * R * 0.92, c.y + dd.y * R * 0.74, c.z + dd.z * R * 0.92)
      const sd = new THREE.Vector3().crossVectors(dd, UP).normalize()
      g.blade(p, dd, sd.lengthSq() ? sd : v3(1, 0, 0), H * 0.3, H * 0.16, 0.1, c1, mix(c1, c2, r()), dd)
    }
  }
  return g.geometry()
}

// --------------------------------------------------------------------------------------------- under-planting

function rosette(g: GB, r: () => number, n: number, len: number, wid: number, c0: RGB, c1: RGB, lift: number, droop: number, flat = 0.25) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + r() * 0.2
    const ring = i / n
    const el = lift * (1 - ring * 0.85) + flat * ring + (r() - 0.5) * 0.1
    const dir = v3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).normalize()
    const side = v3(-Math.sin(a), 0, Math.cos(a))
    const L = len * (0.55 + 0.45 * ring + 0.1 * r())
    g.blade(v3(0, 0.02, 0), dir, side, L, wid * (0.7 + 0.3 * ring), droop * ring, shade(c0, 0.75 + 0.25 * ring), c1, v3(dir.x * 0.4, 0.8, dir.z * 0.4).normalize())
  }
}

/** agave (blue-grey rosette) and aloe (green, red flower spike) */
export function agave(seed: number, H = 0.9, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 1117 + 7), g = new GB()
  rosette(g, r, Math.round(26 * detail) + 6, H * 0.95, H * 0.2, hex('#5d7d78'), hex('#9bb5aa'), 1.2, 0.35)
  return g.geometry()
}
export function aloe(seed: number, H = 0.7, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 1231 + 9), g = new GB()
  rosette(g, r, Math.round(16 * detail) + 5, H * 0.9, H * 0.17, hex('#4e7a4a'), hex('#86a870'), 1.0, 0.5, 0.15)
  if (r() < 0.8) {
    const stalk: V3[] = [v3(0, 0.1, 0), v3(0.05, H * 0.6, 0.02), v3(0.1, H * 1.15, 0.03)]
    g.tube(stalk, [0.02, 0.015, 0.012], 5, () => hex('#8a5a3a'))
    for (let i = 0; i < 5; i++) { const p = v3(0.1, H * (0.95 + i * 0.07), 0.03); g.blob(p, 0.045, 0.06, 0.045, r, hex('#c8421f'), hex('#f08a2a'), 0.1, 5, 3) }
  }
  return g.geometry()
}

/** bird of paradise: clump of long-stalked paddle leaves with a few orange crane flowers */
export function birdOfParadise(seed: number, H = 1.5, detail = 1): THREE.BufferGeometry {
  const r = mulberry(seed * 1451 + 21), g = new GB()
  const n = Math.round(9 * detail) + 3
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, tilt = 0.15 + r() * 0.35, h = H * (0.7 + r() * 0.35)
    const dir = v3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).normalize()
    const side = v3(-Math.sin(a), 0, Math.cos(a))
    const tip = v3(0, 0, 0).addScaledVector(dir, h * 0.62)
    g.tube([v3(0, 0, 0), tip.clone().multiplyScalar(0.5), tip], [0.018, 0.014, 0.012], 4, () => hex('#5a7a3a'))
    const ld = dir.clone().add(v3(Math.cos(a) * 0.5, -0.1, Math.sin(a) * 0.5)).normalize()
    g.blade(tip, ld, side, h * 0.55, h * 0.3, 0.25, hex('#3f6a34'), hex('#7ba35a'), UP)
  }
  const flowers = 2 + Math.floor(r() * 3)
  for (let i = 0; i < flowers; i++) {
    const a = r() * Math.PI * 2, d = 0.1 + r() * 0.15
    const base = v3(Math.cos(a) * d, 0, Math.sin(a) * d), top = base.clone().add(v3(0, H * (0.9 + r() * 0.3), 0))
    g.tube([base, base.clone().lerp(top, 0.5), top], [0.012, 0.01, 0.01], 4, () => hex('#5a7a3a'))
    const dir = v3(Math.cos(a), 0.45, Math.sin(a)).normalize(), side = v3(-Math.sin(a), 0, Math.cos(a))
    g.blade(top, dir, side, 0.2, 0.07, -0.1, hex('#e0701f'), hex('#f2a02a'), UP, 0.1)
    g.blade(top, dir.clone().add(v3(0, 0.4, 0)).normalize(), side, 0.14, 0.05, 0, hex('#3a5ec0'), hex('#5a7ad8'), UP)
  }
  return g.geometry()
}

/** low mound of fine grey-green stems, lavender (purple spikes) or rosemary (blue-grey, pale flecks) */
function stemMound(seed: number, H: number, detail: number, leaf0: RGB, leaf1: RGB, bloom: RGB | null): THREE.BufferGeometry {
  const r = mulberry(seed * 977 + 31), g = new GB()
  const n = Math.round(46 * detail) + 10
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, e = 0.75 + r() * 0.65, spread = r() ** 0.5
    const dir = v3(Math.cos(a) * Math.cos(e) * (0.4 + spread), Math.sin(e), Math.sin(a) * Math.cos(e) * (0.4 + spread)).normalize()
    const side = v3(-Math.sin(a), 0, Math.cos(a))
    const L = H * (0.55 + 0.5 * r())
    g.blade(v3(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04), dir, side, L, H * 0.07, 0.35, leaf0, mix(leaf1, leaf0, r() * 0.5), UP)
    if (bloom && r() < 0.5) {
      const p = v3(0, 0, 0).addScaledVector(dir, L * 1.1); p.y -= 0.35 * L * 1.4
      g.blade(p.clone().add(v3(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04)), v3(dir.x * 0.3, 1, dir.z * 0.3).normalize(), side, H * 0.28, H * 0.06, 0, bloom, shade(bloom, 1.2), UP)
    }
  }
  return g.geometry()
}
export const lavender = (seed: number, H = 0.6, detail = 1) => stemMound(seed, H, detail, hex('#6d8470'), hex('#9fb09a'), hex('#7a58b0'))
export const rosemary = (seed: number, H = 0.8, detail = 1) => stemMound(seed, H, detail, hex('#4d6a50'), hex('#7b9680'), hex('#8fa6d0'))

// --------------------------------------------------------------------------------------------- registry

export interface ProcDef { make: (seed: number, H: number, detail: number) => THREE.BufferGeometry; height: number; variants: number; tint?: [number, number] }

export const PROC_SPECIES: Record<string, ProcDef> = {
  palm: { make: fanPalm, height: 12, variants: 4 },
  kingPalm: { make: kingPalm, height: 8, variants: 3 },
  stonePine: { make: stonePine, height: 11, variants: 4 },
  eucalyptus: { make: eucalyptus, height: 16, variants: 4 },
  chaparral: { make: chaparral, height: 1.5, variants: 4 },
  agave: { make: agave, height: 0.9, variants: 3 },
  aloe: { make: aloe, height: 0.7, variants: 3 },
  birdOfParadise: { make: birdOfParadise, height: 1.5, variants: 3 },
  lavender: { make: lavender, height: 0.6, variants: 3 },
  rosemary: { make: rosemary, height: 0.8, variants: 3 },
}

let procMat: THREE.MeshStandardMaterial | null = null
export function procMaterial(): THREE.MeshStandardMaterial {
  if (!procMat) {
    procMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide })
    // normals are authored (soft, outward): light both faces of a card like its front
    procMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;') }
    procMat.customProgramCacheKey = () => 'coastal-proc'
  }
  return procMat
}

const procCache = new Map<string, THREE.BufferGeometry[]>()
export function procVariants(sp: string, far: boolean): THREE.BufferGeometry[] {
  const def = PROC_SPECIES[sp]
  const key = `${sp}${far ? '-far' : ''}`
  let v = procCache.get(key)
  if (!v) { v = Array.from({ length: def.variants }, (_, i) => def.make(i + 1, def.height, far ? 0.55 : 1)); procCache.set(key, v) }
  return v
}
