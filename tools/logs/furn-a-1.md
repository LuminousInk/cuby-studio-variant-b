# furn-a iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":25564,"output_tokens":36797,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0259128,"allowance":0.01554768,"tokens":{"input":25564,"output":36797,"reasoning":16581,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/decor.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  box,
  cyl,
  lathe,
  mergeByMaterial,
  num,
  rbox,
  str,
  tinted,
  tube,
} from '../kit'

// ---------------------------------------------------------------------------------------------
// Decor generators: framed artwork, ceiling downlight, curtain, book stack, vase w/ branches,
// tall indoor plant.
//
// Contract (see kit.ts): metres, Y up, origin = footprint centre on the floor, item faces +Z,
// only FurnMats materials (plus the artwork canvas material and `tinted` accents).
// ---------------------------------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0)

/** small deterministic PRNG (park–miller) so a given seed always paints the same thing */
function prng(seed: number): () => number {
  let s = Math.floor(Math.abs(seed) * 9973) % 2147483647
  if (s <= 1) s += 12345
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// ---------------------------------------------------------------------------------------------
// Painted canvas: abstract layered landscape in muted sage / sand / clay.
// ---------------------------------------------------------------------------------------------
function makeArtTexture(seed: number, aspect: number): THREE.CanvasTexture {
  const cw = 512
  const ch = Math.max(160, Math.min(1024, Math.round(512 / Math.max(0.05, aspect))))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const rand = prng(seed)
    const horizon = ch * 0.62

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, '#adbec4')
    sky.addColorStop(0.45, '#ccd7d2')
    sky.addColorStop(1, '#efe5d3')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, cw, Math.ceil(horizon) + 2)

    // low soft sun
    const sx = cw * (0.55 + rand() * 0.25)
    const sy = horizon * (0.26 + rand() * 0.26)
    const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, ch * 0.24)
    sun.addColorStop(0, 'rgba(255,246,218,0.85)')
    sun.addColorStop(0.4, 'rgba(255,238,205,0.24)')
    sun.addColorStop(1, 'rgba(255,238,205,0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, cw, ch)

    // ground plane
    const ground = ctx.createLinearGradient(0, horizon, 0, ch)
    ground.addColorStop(0, '#d9c8a9')
    ground.addColorStop(1, '#bda684')
    ctx.fillStyle = ground
    ctx.fillRect(0, horizon, cw, ch - horizon)

    // layered hills, far to near
    ctx.globalAlpha = 0.92
    const layers: [number, number, string, number][] = [
      [horizon - ch * 0.01, ch * 0.14, '#b3bfae', 1.2],
      [horizon + ch * 0.03, ch * 0.1, '#9baa91', 1.8],
      [horizon + ch * 0.11, ch * 0.07, '#86967d', 2.6],
      [horizon + ch * 0.22, ch * 0.05, '#c3a98c', 3.4],
      [horizon + ch * 0.34, ch * 0.04, '#ac8971', 4.2],
    ]
    for (const [base, amp, col, freq] of layers) {
      const ph = rand() * 9
      ctx.beginPath()
      ctx.moveTo(0, ch)
      ctx.lineTo(0, base)
      for (let i = 0; i <= 72; i++) {
        const t = i / 72
        const yv =
          base -
          Math.sin(t * Math.PI * freq + ph) * amp -
          Math.sin(t * Math.PI * freq * 2.7 + ph * 1.6) * amp * 0.32
        ctx.lineTo(t * cw, yv)
      }
      ctx.lineTo(cw, ch)
      ctx.closePath()
      ctx.fillStyle = col
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // gentle grain
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(48,44,36,0.05)'
      ctx.fillRect(rand() * cw, rand() * ch, 0.6 + rand() * 1.8, 0.6 + rand() * 1.8)
    }

    // vignette
    const vig = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25, cw / 2, ch / 2, Math.max(cw, ch) * 0.72)
    vig.addColorStop(0, 'rgba(0,0,0,0)')
    vig.addColorStop(1, 'rgba(38,33,26,0.2)')
    ctx.fillStyle = vig
    ctx.fillRect(0, 0, cw, ch)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// ---------------------------------------------------------------------------------------------
// 1) Framed artwork hung flat on the wall at -Z: back touches z = 0, bottom edge at y = 0,
//    painted side faces +Z. The caller positions it at the desired height.
// ---------------------------------------------------------------------------------------------
export function makeArt(p: Params, m: FurnMats): THREE.Group {
  const w = Math.max(0.2, num(p, 'w', 1.2))
  const h = Math.max(0.2, num(p, 'h', 0.8))
  const frame = str(p, 'frame', 'oak')
  const seed = num(p, 'seed', 1)
  const hasFrame = frame !== 'none'
  const frameMat = frame === 'black' ? m.blackMetal : m.wood
  const fw = 0.035 // frame face width
  const fd = 0.03 // frame depth
  const backT = 0.008
  const innerW = Math.max(0.08, w - 2 * fw)
  const innerH = Math.max(0.08, h - 2 * fw)
  const parts: Part[] = []

  // backing board, 1 mm inside the frame's rear face so nothing is coplanar
  const backZ0 = hasFrame ? 0.001 : 0
  parts.push(box(Math.min(w, innerW + 0.008), Math.min(h, innerH + 0.008), backT, 0, h / 2, backZ0 + backT / 2, m.linen))

  let artW = w
  let artH = h
  if (hasFrame) {
    // white mat with a rectangular window
    const mb = Math.max(0.008, Math.min(Math.min(innerW, innerH) * 0.11, (Math.min(innerW, innerH) - 0.06) / 2))
    artW = Math.max(0.04, innerW - 2 * mb)
    artH = Math.max(0.04, innerH - 2 * mb)

    const matW = innerW + 0.004
    const matH = innerH + 0.004
    const shape = new THREE.Shape()
    shape.moveTo(-matW / 2, -matH / 2)
    shape.lineTo(matW / 2, -matH / 2)
    shape.lineTo(matW / 2, matH / 2)
    shape.lineTo(-matW / 2, matH / 2)
    shape.closePath()
    const hole = new THREE.Path()
    hole.moveTo(-artW / 2, -artH / 2)
    hole.lineTo(-artW / 2, artH / 2)
    hole.lineTo(artW / 2, artH / 2)
    hole.lineTo(artW / 2, -artH / 2)
    hole.closePath()
    shape.holes.push(hole)
    parts.push({
      geo: new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false, curveSegments: 1, steps: 1 }).translate(0, h / 2, 0.012),
      mat: m.linen,
    })

    // frame bars: horizontals 1 mm shorter so no faces are coplanar with the verticals
    const sideH = h - 2 * fw + 0.002
    parts.push(rbox(w - 0.002, fw, fd, 0.004, 0, fw / 2, fd / 2, frameMat))
    parts.push(rbox(w - 0.002, fw, fd, 0.004, 0, h - fw / 2, fd / 2, frameMat))
    parts.push(rbox(fw, sideH, fd, 0.004, -(w / 2 - fw / 2), h / 2, fd / 2, frameMat))
    parts.push(rbox(fw, sideH, fd, 0.004, w / 2 - fw / 2, h / 2, fd / 2, frameMat))
  }

  // the painted surface (UV 0..1 by design — this one texture is intentionally not metre-mapped)
  parts.push({
    geo: new THREE.PlaneGeometry(artW + 0.002, artH + 0.002).translate(0, h / 2, 0.0105),
    mat: new THREE.MeshStandardMaterial({ map: makeArtTexture(seed, artW / artH), roughness: 0.9, metalness: 0 }),
  })

  return mergeByMaterial(parts, 'art')
}

// ---------------------------------------------------------------------------------------------
// 2) Recessed ceiling downlight. Origin on the ceiling plane, everything at y <= 0.
// ---------------------------------------------------------------------------------------------
export function makeDownlight(p: Params, m: FurnMats): THREE.Group {
  const rIn = Math.max(0.04, num(p, 'd', 0.09)) / 2
  const rOut = rIn + Math.max(0.004, num(p, 'trim', 0.012))
  const glowR = rIn + 0.001

  // porcelain bezel: closed revolved profile (bottom annulus, outer wall, top, inner wall)
  const prof: [number, number][] = [[rIn, -0.0032], [rOut, -0.0032], [rOut, -0.0006], [rIn, -0.0006], [rIn, -0.0032]]
  return mergeByMaterial([
    lathe(prof, 0, 0, 0, m.porcelain, 32),
    // glow disc: 2 mm below the ceiling, tucked 1 mm into the bezel
    cyl(new THREE.Vector3(0, -0.0007, 0), new THREE.Vector3(0, -0.002, 0), glowR, glowR, m.glow, 32),
  ], 'downlight')
}

// ---------------------------------------------------------------------------------------------
// 3) Pleated linen curtain on a slim black rod. Hem floats 1 cm above the floor, `open` gathers
//    the two panels toward the sides.
// ---------------------------------------------------------------------------------------------
export function makeCurtain(p: Params, m: FurnMats): THREE.Group {
  const w = Math.max(0.4, num(p, 'w', 2.4))
  const h = Math.max(0.8, num(p, 'h', 2.6))
  const open = Math.min(0.95, Math.max(0, num(p, 'open', 0.3)))
  const seed = num(p, 'seed', 1)
  const parts: Part[] = []

  // rod, finials, wall brackets
  const rodLen = w + 0.14
  parts.push(cyl(new THREE.Vector3(-rodLen / 2, h, 0), new THREE.Vector3(rodLen / 2, h, 0), 0.012, 0.012, m.blackMetal, 18))
  for (const s of [-1, 1]) {
    parts.push(cyl(new THREE.Vector3((s * rodLen) / 2, h, 0), new THREE.Vector3(s * (rodLen / 2 + 0.03), h, 0), 0.014, 0.004, m.blackMetal, 12))
    const bx = s * (rodLen / 2 - 0.07)
    parts.push(cyl(new THREE.Vector3(bx, h, -0.002), new THREE.Vector3(bx, h, -0.09), 0.006, 0.006, m.blackMetal, 10))
    parts.push(box(0.04, 0.06, 0.008, bx, h, -0.0895, m.blackMetal))
  }

  // two gathered panels, hung from the rod down to 1 cm above the floor
  const panelW = Math.max(0.08, (w / 2) * (1 - 0.85 * open))
  const amp = 0.025 + 0.035 * (1 - open)
  const period = 0.14
  const yTop = h - 0.009
  const yBot = 0.01
  const spans: [number, number][] = [[-w / 2, panelW], [w / 2 - panelW, panelW]]

  for (let pi = 0; pi < spans.length; pi++) {
    const [x0, pw] = spans[pi]!
    const cols = Math.max(10, Math.min(110, Math.round(pw / 0.014)))
    const rows = 16
    const verts: number[] = []
    const idx: number[] = []
    for (let j = 0; j <= rows; j++) {
      const v = j / rows
      const folds = 0.12 + 0.88 * smoothstep(0, 0.16, v) // pleats fade into the header
      for (let i = 0; i <= cols; i++) {
        const u = i / cols
        const phase = ((u * pw) / period) * Math.PI * 2
        const sway = (Math.sin(u * 4.7 + pi * 2.1 + seed) * 0.014 + Math.sin(u * 9.3 + 1.7) * 0.006) * v * v
        verts.push(x0 + u * pw, yTop + (yBot - yTop) * v, amp * folds * Math.sin(phase) + sway)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i
        const c = a + cols + 1
        idx.push(a, c, a + 1, a + 1, c, c + 1)
      }
    }

    const grid = new THREE.BufferGeometry()
    grid.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    grid.setIndex(idx)
    grid.computeVertexNormals()
    const g = grid.toNonIndexed()

    const pa = g.getAttribute('position')
    const uv = new Float32Array(pa.count * 2)
    for (let i = 0; i < pa.count; i++) {
      uv[i * 2] = pa.getX(i)
      uv[i * 2 + 1] = pa.getY(i)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    parts.push({ geo: g, mat: m.linen })
  }

  return mergeByMaterial(parts, 'curtain')
}

// ---------------------------------------------------------------------------------------------
// 4) Small stack of coffee-table books (thin rounded slabs, muted linen tints).
// ---------------------------------------------------------------------------------------------
const BOOK_COLS = ['#8b9a89', '#c2a488', '#9d6f61', '#6f7f86', '#d6cbb4', '#7b6f62']

export function makeBooks(p: Params, m: FurnMats): THREE.Group {
  const count = Math.max(1, Math.min(6, Math.round(num(p, 'count', 4))))
  const w0 = Math.max(0.12, num(p, 'w', 0.28))
  const d0 = Math.max(0.1, num(p, 'd', 0.22))
  const seed = num(p, 'seed', 1)
  const rand = prng(seed)
  const off = Math.floor(Math.abs(seed)) % BOOK_COLS.length
  const parts: Part[] = []
  let y = 0
  for (let i = 0; i < count; i++) {
    const t = 0.018 + rand() * 0.026
    const bw = w0 * (0.88 + rand() * 0.18)
    const bd = d0 * (0.88 + rand() * 0.18)
    const rot = (rand() - 0.5) * 0.22
    parts.push(
      rbox(bw, t, bd, 0.0025, (rand() - 0.5) * 0.016, y + t / 2, (rand() - 0.5) * 0.016, tinted(m.linen, BOOK_COLS[(i + off) % BOOK_COLS.length]!), rot),
    )
    y += t
  }
  return mergeByMaterial(parts, 'books')
}

// ---------------------------------------------------------------------------------------------
// Leaf blade geometry: closed, slightly curved, extruded so it renders with any material side.
// Local space: base at origin, length along +Y, blade in XY, thickness along Z.
// ---------------------------------------------------------------------------------------------
function leafGeometry(len: number, wid: number, curl: number): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(wid * 0.55, len * 0.14, wid * 0.5, len * 0.62, 0, len)
  shape.bezierCurveTo(-wid * 0.5, len * 0.62, -wid * 0.55, len * 0.14, 0, 0)

  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0008, len * 0.02), bevelEnabled: false, curveSegments: 5, steps: 1 })
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const k = len > 0 ? pos.getY(i) / len : 0
    pos.setZ(i, pos.getZ(i) + curl * k * k)
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
  return g
}

function leafPart(pos: THREE.Vector3, dir: THREE.Vector3, roll: number, len: number, wid: number, curl: number, mat: THREE.Material): Part {
  const g = leafGeometry(len, wid, curl)
  const m4 = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  m4.multiply(new THREE.Matrix4().makeRotationY(roll))
  m4.setPosition(pos)
  g.applyMatrix4(m4)
  return { geo: g, mat }
}

// ---------------------------------------------------------------------------------------------
// 5) Ceramic vase with dried branches and a few small leaf blades.
// ---------------------------------------------------------------------------------------------
export function makeVase(p: Params, m: FurnMats): THREE.Group {
  const h = Math.max(0.12, num(p, 'h', 0.45))
  const seed = num(p, 'seed', 1)
  const branchCount = Math.round(Math.min(7, Math.max(0, num(p, 'branches', 4))))
  const rand = prng(seed)
  const parts: Part[] = []

  // hollow vessel: outer wall → rim → inner wall → inner floor
  const prof: [number, number][] = [
    [0, 0.004], [0.14, 0], [0.19, 0.03], [0.235, 0.16], [0.25, 0.35], [0.24, 0.52],
    [0.2, 0.7], [0.145, 0.86], [0.115, 0.95], [0.115, 1], [0.095, 1], [0.093, 0.94],
    [0.12, 0.82], [0.165, 0.62], [0.19, 0.4], [0.16, 0.16], [0.1, 0.09], [0, 0.085],
  ]
  parts.push(lathe(prof.map(([r, y]) => [r * h, y * h] as [number, number]), 0, 0, 0, m.ceramic, 36))

  const mouthY = 0.93 * h
  const mouthR = 0.09 * h

  for (let i = 0; i < branchCount; i++) {
    const a = (i / Math.max(1, branchCount)) * Math.PI * 2 + rand() * 0.7
    const sx = Math.cos(a) * mouthR * 0.5
    const sz = Math.sin(a) * mouthR * 0.5
    const start = new THREE.Vector3(sx, mouthY - 0.06 * h, sz)
    const len = h * (0.55 + rand() * 0.45)
    const lean = 0.18 + rand() * 0.3

    const p1 = new THREE.Vector3(sx + Math.cos(a) * len * lean * 0.35, start.y + len * 0.42, sz + Math.sin(a) * len * lean * 0.35)
    const p2 = new THREE.Vector3(
      sx + Math.cos(a) * len * lean + (rand() - 0.5) * 0.04,
      start.y + len * 0.78,
      sz + Math.sin(a) * len * lean + (rand() - 0.5) * 0.04,
    )
    const p3 = new THREE.Vector3(
      sx + Math.cos(a) * len * lean * 1.3 + (rand() - 0.5) * 0.06,
      start.y + len,
      sz + Math.sin(a) * len * lean * 1.3 + (rand() - 0.5) * 0.06,
    )

    const pts = [start, p1, p2, p3]
    parts.push(tube(pts, 0.0022, m.woodDark, 14))
    const curve = new THREE.CatmullRomCurve3(pts.map((v) => v.clone()))

    const nl = 2 + Math.floor(rand() * 3)
    for (let k = 0; k < nl; k++) {
      const t = Math.min(0.98, 0.3 + 0.65 * ((k + 0.5) / nl))
      const pt = curve.getPointAt(t)
      const dir = new THREE.Vector3(
        Math.cos(a) * 0.9 + (rand() - 0.5) * 0.7,
        0.5 + rand() * 0.6,
        Math.sin(a) * 0.9 + (rand() - 0.5) * 0.7,
      ).normalize()
      const len2 = 0.03 + rand() * 0.025
      parts.push(leafPart(pt.clone().addScaledVector(dir, -0.003), dir, rand() * Math.PI, len2, len2 * 0.36, len2 * 0.16, m.leaf))
    }
  }

  return mergeByMaterial(parts, 'vase')
}

// ---------------------------------------------------------------------------------------------
// 6) Tall indoor plant in a ceramic pot: trunk, a few stems, 80–120 leaves.
// ---------------------------------------------------------------------------------------------
export function makePlantPot(p: Params, m: FurnMats): THREE.Group {
  const h = Math.max(0.6, num(p, 'h', 1.6))
  const seed = num(p, 'seed', 1)
  const leafCount = Math.round(Math.min(140, Math.max(30, num(p, 'leaves', 100))))
  const rand = prng(seed)
  const parts: Part[] = []

  // hollow ceramic pot: outer wall, rim, inner wall, inner floor
  const potH = Math.max(0.18, Math.min(0.44, h * 0.22))
  const R = potH * 0.46
  const rimT = 0.014
  const potProf: [number, number][] = [
    [0, 0], [R * 0.8, 0], [R * 0.84, 0.012], [R * 0.96, potH - rimT], [R, potH],
    [R * 0.9, potH], [R * 0.88, potH - rimT], [R * 0.8, potH * 0.25], [0, potH * 0.2],
  ]
  parts.push(lathe(potProf, 0, 0, 0, m.ceramic, 32))

  // soil disc resting on the inner floor
  const soilR = R * 0.82
  const soilTop = potH * 0.9
  parts.push(cyl(new THREE.Vector3(0, potH * 0.2, 0), new THREE.Vector3(0, soilTop, 0), soilR, soilR, m.soil, 24))

  // trunk rising out of the soil
  const base = new THREE.Vector3(0.01, soilTop - 0.03, 0.005)
  const top = new THREE.Vector3((rand() - 0.5) * 0.06, h * 0.4, (rand() - 0.5) * 0.06)
  const midP = base.clone().lerp(top, 0.55).add(new THREE.Vector3((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.05))
  parts.push(tube([base, midP, top], 0.017, m.woodDark, 14))

  // stems fanning out of the trunk top
  const stemCount = 3 + Math.floor(rand() * 2)
  const stems: THREE.CatmullRomCurve3[] = []
  for (let i = 0; i < stemCount; i++) {
    const a = (i / stemCount) * Math.PI * 2 + rand() * 0.9
    const reach = h * (0.11 + rand() * 0.09)
    const stemTopY = h * (0.72 + rand() * 0.14)

    const s0 = top.clone().add(new THREE.Vector3(0, -0.03, 0))
    const s1 = new THREE.Vector3(top.x + Math.cos(a) * reach * 0.45, top.y + h * 0.14, top.z + Math.sin(a) * reach * 0.45)
    const s2 = new THREE.Vector3(top.x + Math.cos(a) * reach * 0.8, stemTopY - h * 0.08, top.z + Math.sin(a) * reach * 0.8)
    const s3 = new THREE.Vector3(
      top.x + Math.cos(a) * reach + (rand() - 0.5) * 0.05,
      stemTopY,
      top.z + Math.sin(a) * reach + (rand() - 0.5) * 0.05,
    )

    const pts = [s0, s1, s2, s3]
    parts.push(tube(pts, 0.008, m.woodDark, 12))
    stems.push(new THREE.CatmullRomCurve3(pts.map((v) => v.clone())))
  }

  // leaves, biggest near the trunk, shrinking toward the tips
  for (let i = 0; i < leafCount; i++) {
    const stem = stems[Math.floor(rand() * stems.length)]!
    const t = Math.min(0.98, 0.12 + rand() * 0.86)
    const at = stem.getPointAt(t)

    const a = rand() * Math.PI * 2
    const outward = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    const dir = new THREE.Vector3(
      outward.x * (0.75 + rand() * 0.45),
      0.45 + rand() * 0.65,
      outward.z * (0.75 + rand() * 0.45),
    ).normalize()

    const sizeK = 1.15 - 0.65 * t
    const len = (0.14 + rand() * 0.06) * sizeK
    const wid = len * (0.55 + rand() * 0.15)

    parts.push(
      leafPart(
        at.clone().addScaledVector(outward, 0.006).add(new THREE.Vector3(0, -0.004, 0)),
        dir,
        rand() * Math.PI * 2,
        len,
        wid,
        len * (0.16 + rand() * 0.12),
        m.leaf,
      ),
    )
  }

  return mergeByMaterial(parts, 'plant')
}
=== END FILE ===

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
  tube,
} from '../kit'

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
  const deckD = zFront - zBackFront + 0.004
  const deckZ = (zFront + zBackFront) / 2 - 0.002
  parts.push(rbox(len - 2 * AW + 0.02, bodyTop - plinthH, deckD, 0.018, 0, plinthH + (bodyTop - plinthH) / 2, deckZ, m.fabric))

  // arms: square 'track' or soft bull-nose 'slope'
  const armH = 0.6 - plinthH
  const armR = armStyle === 'slope' ? 0.07 : 0.02
  for (const s of [-1, 1]) parts.push(rbox(AW, armH, deckD, armR, s * (len / 2 - AW / 2), plinthH + armH / 2, deckZ, m.fabric))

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
    parts.push(tiltX(cushion(cw - 0.016, 0.38, 0.2, cx, 0.52, -0.26, m.fabric, 0.14), -0.21, cx, 0.34, -0.3))
  }

  // throw pillows tucked into the corners
  const pillowXs = innerW > 0.75 ? [-(innerW / 2 - 0.28), innerW / 2 - 0.28] : [-innerW * 0.1]
  const pillowW = pillowXs.length === 2 ? 0.44 : 0.4
  for (let i = 0; i < pillowXs.length; i++) {
    const px = pillowXs[i]!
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
        [0.1, 0.058], [0.078, 0.036], [0.048, 0.012], [0, 0.008],
      ],
      0.27 * k,
      h - 0.0005,
      -0.03,
      m.ceramic,
      40,
    ),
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
      0, 0, 0, m.blackMetal, 48,
    ),
  )

  const shadeH = 0.3
  const shadeTop = arc ? hL - 0.22 : hL
  const shadeBot = shadeTop - shadeH
  const shadeX = arc ? 0.55 : 0
  const stemTop = arc ? 1.05 : shadeBot + 0.06

  parts.push(cyl(new THREE.Vector3(0, 0.024, 0), new THREE.Vector3(0, stemTop, 0), 0.013, 0.011, m.blackMetal, 20))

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

  return mergeByMaterial(parts, 'tableLamp')
}

// ---------------------------------------------------------------------------------------------
// 7) rug: 8 mm slab + 2 mm bevels either side, with a slightly proud border band
// ---------------------------------------------------------------------------------------------
export function makeRug(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.8)
  const wid = num(p, 'wid', 2.0)
  const t = 0.012
  const r = 0.04
  const parts: Part[] = []

  const shape = new THREE.Shape()
  roundedInto(shape, len, wid, r)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: t - 0.004,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, 0.002, 0)
  parts.push({ geo: metreUV(geo), mat: m.rug })

  // border band 10 mm inside the edge, 3 mm tall (1 mm proud of the rug)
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

=== FILE: src/furniture/procedural/storage.ts ===
import * as THREE from 'three'
import { box, cushion, cyl, lathe, metreUV, mergeByMaterial, num, rbox, str, tinted, tube } from '../kit'
import type { FurnMats, Params, Part } from '../kit'

// ---------------------------------------------------------------------------------------------
// Storage & large-case goods: dresser, bench, desk (+ chair + lamp), wardrobe, bookcase,
// fireplace wall. Kit contract: origin = footprint centre on the floor, item faces +Z, metres,
// only FurnMats materials (plus tinted accents).
// ---------------------------------------------------------------------------------------------

/** deterministic RNG so procedural detail is stable across frames/reloads */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = t
    r = Math.imul(r ^ (r >>> 15), r | 1)
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** sphere primitive on the kit contract (metre UVs, position by centre) */
function ball(r: number, x: number, y: number, z: number, mat: THREE.Material, seg = 10): Part {
  const g = metreUV(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))))
  g.translate(x, y, z)
  return { geo: g, mat }
}

/** a book: upright, or leaning by `lean` radians with its bottom back edge on yTop */
function bookPart(cx: number, yTop: number, z: number, w: number, h: number, d: number, mat: THREE.Material, lean: number): Part {
  const b = box(w, h, d, 0, 0, 0, mat)
  if (lean !== 0) {
    b.geo.rotateZ(lean)
    b.geo.translate(cx, yTop + (h / 2) * Math.cos(lean) + (w / 2) * Math.sin(lean), z)
  } else {
    b.geo.translate(cx, yTop + h / 2, z)
  }
  return b
}

/** fill a shelf stretch with runs of upright books, occasional gaps and leaning end books */
function fillBooks(x0: number, x1: number, yTop: number, z: number, dep: number, parts: Part[], mats: THREE.Material[], rng: () => number): void {
  let x = x0
  let guard = 0
  while (x < x1 - 0.05 && guard++ < 220) {
    if (rng() < 0.13 && x > x0 + 0.05) {
      x += 0.05 + rng() * 0.1
      continue
    }
    const run = 2 + Math.floor(rng() * 6)
    for (let i = 0; i < run && x < x1 - 0.07; i++) {
      const bw = 0.02 + rng() * 0.02
      const bh = 0.18 + rng() * 0.1
      parts.push(bookPart(x + bw / 2, yTop, z, bw, bh, dep, mats[Math.floor(rng() * mats.length)]!, 0))
      x += bw + 0.0015
    }
    if (x < x1 - 0.15 && rng() < 0.7) {
      const a = 0.12 + rng() * 0.1
      const bw = 0.024 + rng() * 0.014
      const bh = 0.19 + rng() * 0.08
      const cx = x + (bh / 2) * Math.sin(a) + (bw / 2) * Math.cos(a) - 0.002
      parts.push(bookPart(cx, yTop, z, bw, bh, dep, mats[Math.floor(rng() * mats.length)]!, a))
      x = cx + (bw / 2) * Math.cos(a) + (bh / 2) * Math.sin(a) + 0.03 + rng() * 0.12
    }
  }
}

/** a row of thin flame blades (single triangles, random heights) rising from a burner bed */
function flameRow(cx: number, z: number, y0: number, halfLen: number, count: number, hMin: number, hMax: number, halfW: number, rng: () => number, mat: THREE.Material): Part {
  const pos: number[] = []
  for (let i = 0; i < count; i++) {
    const x = cx - halfLen + (2 * halfLen * i) / Math.max(1, count - 1) + (rng() - 0.5) * 0.03
    const hh = hMin + rng() * (hMax - hMin)
    pos.push(x - halfW, y0, z, x + halfW, y0, z, x + (rng() - 0.5) * 0.008, y0 + hh, z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return { geo: metreUV(g), mat }
}

// ---------------------------------------------------------------------------------------------
// 1) Dresser: 6 slab-front drawers (2 x 3), 3 mm shadow gaps, slim brass pulls, recessed plinth
// ---------------------------------------------------------------------------------------------
export function makeDresser(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 1.5)
  const d = num(p, 'd', 0.48)
  const h = num(p, 'h', 0.78)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const t = 0.022
  const plinthH = 0.07
  const topT = 0.028
  const parts: Part[] = []

  // carcass: top, sides, internal bottom, back, recessed plinth
  parts.push(rbox(w, topT, d, 0.005, 0, h - topT / 2, 0, wood))
  const sideH = h - topT - plinthH
  const sideY = plinthH + sideH / 2
  parts.push(box(t, sideH, d - 0.01, -w / 2 + t / 2, sideY, -0.005, wood))
  parts.push(box(t, sideH, d - 0.01, w / 2 - t / 2, sideY, -0.005, wood))
  parts.push(box(w - 2 * t, t, d - 0.03, 0, plinthH + t / 2, -0.015, wood))
  parts.push(box(w - 2 * t, sideH, 0.008, 0, sideY, -d / 2 + 0.006, wood))
  parts.push(box(w - 0.05, plinthH, d - 0.1, 0, plinthH / 2, -0.015, m.woodDark))

  // 2 x 3 slab drawer fronts with 3 mm shadow gaps
  const gap = 0.003
  const innerW = w - 2 * t
  const cw = (innerW - gap) / 2
  const y0 = plinthH + t + gap
  const rowH = (h - topT - gap - y0 - 2 * gap) / 3
  const frontZ = d / 2 - 0.012
  for (let c = 0; c < 2; c++) {
    const cx = -innerW / 2 + gap / 2 + cw / 2 + c * (cw + gap)
    for (let r = 0; r < 3; r++) {
      const cy = y0 + rowH / 2 + r * (rowH + gap)
      parts.push(rbox(cw, rowH, 0.02, 0.002, cx, cy, frontZ, wood))
      // slim brass pull near the top of each front, standing 5 mm proud on two posts
      const py = cy + rowH / 2 - 0.02
      const zc = frontZ + 0.012
      const px0 = cx - cw / 2 + 0.08
      const px1 = cx + cw / 2 - 0.08
      parts.push(cyl(new THREE.Vector3(px0, py, zc), new THREE.Vector3(px1, py, zc), 0.004, 0.004, m.brass, 10))
      parts.push(cyl(new THREE.Vector3(px0, py, zc - 0.006), new THREE.Vector3(px0, py, zc), 0.003, 0.003, m.brass, 8))
      parts.push(cyl(new THREE.Vector3(px1, py, zc - 0.006), new THREE.Vector3(px1, py, zc), 0.003, 0.003, m.brass, 8))
    }
  }
  return mergeByMaterial(parts, 'dresser')
}

// ---------------------------------------------------------------------------------------------
// 2) End-of-bed bench: upholstered cushion on a slim wood frame
// ---------------------------------------------------------------------------------------------
export function makeBench(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 1.3)
  const d = num(p, 'd', 0.42)
  const h = num(p, 'h', 0.45)
  const parts: Part[] = []
  const cushionH = 0.09
  const frameTop = h - cushionH
  const legT = 0.038

  // four slim legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(legT, frameTop, legT, 0.005, sx * (w / 2 - 0.05), frameTop / 2, sz * (d / 2 - 0.055), m.wood))
    }
  }
  // frame rails near the top of the legs
  const railH = 0.05
  const railY = frameTop - railH / 2
  parts.push(box(w - 0.1, railH, 0.024, 0, railY, d / 2 - 0.068, m.wood))
  parts.push(box(w - 0.1, railH, 0.024, 0, railY, -(d / 2 - 0.068), m.wood))
  parts.push(box(0.024, railH, d - 0.1, -w / 2 + 0.068, railY, 0, m.wood))
  parts.push(box(0.024, railH, d - 0.1, w / 2 - 0.068, railY, 0, m.wood))

  // cushion overhangs the frame slightly; its rounding keeps it off the rail planes
  parts.push(cushion(w - 0.03, cushionH, d - 0.03, 0, frameTop + cushionH / 2, 0, m.fabric, 0.22))
  return mergeByMaterial(parts, 'bench')
}

// ---------------------------------------------------------------------------------------------
// 3) Writing desk 1.3 x 0.6 x 0.75 with one drawer, a tucked-in desk chair and a small lamp
// ---------------------------------------------------------------------------------------------
export function makeDesk(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 1.3)
  const d = num(p, 'd', 0.6)
  const h = num(p, 'h', 0.75)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const parts: Part[] = []
  const topT = 0.03
  const legT = 0.045
  const insetX = 0.075
  const insetZ = 0.06

  // thin top with a small bevel, slim inset legs, low stretcher
  parts.push(rbox(w, topT, d, 0.006, 0, h - topT / 2, 0, wood))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(legT, h - topT, legT, 0.006, sx * (w / 2 - insetX), (h - topT) / 2, sz * (d / 2 - insetZ), wood))
    }
  }
  parts.push(box(w - 2 * insetX - legT, 0.028, 0.03, 0, 0.14, -(d / 2 - insetZ - legT / 2 - 0.045), wood))

  // one drawer in the right half, front inset 3 mm below the top
  const dw = w / 2 - 0.16
  const dx = w / 4 - 0.005
  const dy = h - topT - 0.006 - 0.11
  parts.push(rbox(dw, 0.11, 0.018, 0.002, dx, dy, d / 2 - 0.014, wood))
  parts.push(cyl(new THREE.Vector3(dx + dw / 2 - 0.06, dy + 0.03, d / 2 + 0.004), new THREE.Vector3(dx + dw / 2 - 0.06, dy + 0.03, d / 2 - 0.002), 0.007, 0.007, m.brass, 10))
  // modesty panel behind the drawer
  parts.push(box(w - 2 * insetX - legT, 0.2, 0.016, 0, dy - 0.03, -d / 2 + insetZ + legT / 2 + 0.02, wood))

  // ---- desk chair, tucked in behind the desk (facing +Z like the desk) ----
  const chz = -(d / 2 + 0.24)
  const seatW = 0.46
  const seatD = 0.44
  const seatH = 0.45
  parts.push(cushion(seatW, 0.075, seatD, 0, seatH + 0.037, chz, m.fabric, 0.18))
  parts.push(rbox(seatW, 0.045, seatD, 0.004, 0, seatH - 0.022, chz, m.blackMetal))
  parts.push(cyl(new THREE.Vector3(0, 0.24, chz), new THREE.Vector3(0, seatH - 0.045, chz), 0.025, 0.025, m.chrome, 12))
  // 5-star base with castors
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const ex = Math.cos(a) * 0.26
    const ez = chz + Math.sin(a) * 0.26
    parts.push(cyl(new THREE.Vector3(0, 0.045, chz), new THREE.Vector3(ex, 0.03, ez), 0.016, 0.012, m.blackMetal, 8))
    parts.push(cyl(new THREE.Vector3(ex, 0.028, ez), new THREE.Vector3(ex + Math.cos(a) * 0.05, 0.028, ez + Math.sin(a) * 0.05), 0.028, 0.028, m.blackMetal, 8))
  }
  // back uprights + padded back + support bar
  const backH = 0.42
  for (const sx of [-1, 1]) {
    parts.push(cyl(
      new THREE.Vector3(sx * (seatW / 2 - 0.035), seatH - 0.02, chz - seatD / 2 + 0.03),
      new THREE.Vector3(sx * (seatW / 2 - 0.035), seatH + backH, chz - seatD / 2 + 0.03),
      0.014, 0.014, m.blackMetal, 10,
    ))
  }
  parts.push(cushion(seatW - 0.04, 0.34, 0.075, 0, seatH + 0.28, chz - seatD / 2 + 0.045, m.fabric, 0.2))
  parts.push(cyl(
    new THREE.Vector3(-(seatW / 2 - 0.035), seatH + 0.08, chz - seatD / 2 + 0.045),
    new THREE.Vector3(seatW / 2 - 0.035, seatH + 0.08, chz - seatD / 2 + 0.045),
    0.012, 0.012, m.blackMetal, 8,
  ))

  // ---- desk lamp: black arm + glow bulb, left rear corner of the top ----
  const lx = -w / 2 + 0.22
  const lz = -d / 2 + 0.14
  const topY = h + 0.002
  const elbow = new THREE.Vector3(lx - 0.02, topY + 0.28, lz - 0.01)
  const head = new THREE.Vector3(lx + 0.09, topY + 0.36, lz + 0.04)
  parts.push(cyl(new THREE.Vector3(lx, topY + 0.004, lz), new THREE.Vector3(lx, topY, lz), 0.05, 0.05, m.blackMetal, 12))
  parts.push(tube([new THREE.Vector3(lx, topY, lz), elbow, head], 0.008, m.blackMetal, 24))
  parts.push(cyl(head, new THREE.Vector3(head.x + 0.05, head.y - 0.09, head.z + 0.035), 0.035, 0.05, m.blackMetal, 16))
  parts.push(ball(0.018, head.x + 0.045, head.y - 0.075, head.z + 0.032, m.glow, 10))

  return mergeByMaterial(parts, 'desk')
}

// ---------------------------------------------------------------------------------------------
// 4) Wardrobe: 4 tall slab doors, long vertical brass pulls, header panel and toe kick
// ---------------------------------------------------------------------------------------------
export function makeWardrobe(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 2.4)
  const h = num(p, 'h', 2.4)
  const d = num(p, 'd', 0.62)
  const parts: Part[] = []
  const headerH = 0.12
  const kickH = 0.08
  const kickSet = 0.05
  const t = 0.022

  parts.push(rbox(w, headerH, d, 0.006, 0, h - headerH / 2, 0, m.cabinet))
  // toe kick recessed from the front; carcass sides, back and body panels
  parts.push(box(w, kickH, d - kickSet, 0, kickH / 2, -kickSet / 2, m.blackMetal))
  const bodyH = h - headerH - kickH
  const bodyY = kickH + bodyH / 2
  parts.push(box(t, bodyH, d, -w / 2 + t / 2, bodyY, 0, m.cabinet))
  parts.push(box(t, bodyH, d, w / 2 - t / 2, bodyY, 0, m.cabinet))
  parts.push(box(w, bodyH, t, 0, bodyY, -d / 2 + t / 2, m.cabinet))

  // 4 tall slab doors with 3 mm shadow gaps, fronts flush at +z
  const gap = 0.003
  const dw = (w - 5 * gap) / 4
  const frontZ = d / 2 - 0.013
  const doorH = bodyH - 0.006
  for (let i = 0; i < 4; i++) {
    const dx = -w / 2 + gap + dw / 2 + i * (dw + gap)
    parts.push(rbox(dw, doorH, 0.02, 0.003, dx, kickH + 0.003 + doorH / 2, frontZ, m.cabinet))
    // long vertical brass pull near the closing edge of each door
    const px = i < 2 ? dx + dw / 2 - 0.045 : dx - dw / 2 + 0.045
    const zc = frontZ + 0.013
    const py0 = kickH + doorH * 0.22
    const py1 = kickH + doorH * 0.78
    parts.push(cyl(new THREE.Vector3(px, py0, zc), new THREE.Vector3(px, py1, zc), 0.006, 0.006, m.brass, 10))
    parts.push(cyl(new THREE.Vector3(px, py0, zc - 0.007), new THREE.Vector3(px, py0, zc), 0.004, 0.004, m.brass, 8))
    parts.push(cyl(new THREE.Vector3(px, py1, zc - 0.007), new THREE.Vector3(px, py1, zc), 0.004, 0.004, m.brass, 8))
  }
  return mergeByMaterial(parts, 'wardrobe')
}

// ---------------------------------------------------------------------------------------------
// 5) Open bookcase with 5 shelves, books, vases and a small plant
// ---------------------------------------------------------------------------------------------
export function makeShelving(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 1.6)
  const h = num(p, 'h', 2.0)
  const d = num(p, 'd', 0.35)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const rng = mulberry32(1337)
  const parts: Part[] = []
  const t = 0.022
  const shelfT = 0.02
  const nShelves = 5
  const innerW = w - 2 * t
  const bookZ = 0
  const bookDep = 0.15
  const bookMats = [
    m.linen, m.fabricAccent, m.woodDark, m.fabric,
    tinted(m.linen, '#8a6f4d'), tinted(m.fabric, '#3f5a54'), tinted(m.fabricAccent, '#5a4368'), tinted(m.linen, '#6e2f2a'),
  ]

  // sides, back, top, bottom
  parts.push(rbox(w, t, d, 0.003, 0, h - t / 2, 0, wood))
  parts.push(box(t, h, d, -w / 2 + t / 2, h / 2, 0, wood))
  parts.push(box(t, h, d, w / 2 - t / 2, h / 2, 0, wood))
  parts.push(box(w, h, 0.006, 0, h / 2, -d / 2 + 0.005, wood))
  parts.push(box(w, t, d, 0, t / 2, 0, wood))

  // shelves evenly spaced from 0.05 up to just under the top
  const shelfYs: number[] = []
  for (let i = 0; i < nShelves; i++) {
    const sy = 0.05 + ((h - t - 0.05 - shelfT) * i) / (nShelves - 1)
    shelfYs.push(sy)
    parts.push(box(innerW, shelfT, d - 0.01, 0, sy + shelfT / 2, -0.005, wood))
  }

  // books on every shelf except the top one (keep the top clear for decor)
  for (let i = 0; i < nShelves - 1; i++) {
    const gapL = 0.03 + rng() * 0.25
    fillBooks(-innerW / 2 + 0.01 + gapL, innerW / 2 - 0.02, shelfYs[i]! + shelfT, bookZ, bookDep, parts, bookMats, rng)
  }

  // decor on the top shelf: two vases + a small plant
  const topY = h - t + 0.001
  const vaseX0 = -innerW / 4
  parts.push(lathe([[0, 0], [0.055, 0], [0.07, 0.05], [0.075, 0.12], [0.05, 0.2], [0.028, 0.24], [0.032, 0.26]], vaseX0, topY, bookZ, m.ceramic, 24))
  parts.push(lathe([[0, 0], [0.04, 0], [0.05, 0.04], [0.045, 0.09], [0.06, 0.15], [0.055, 0.17]], -vaseX0 - 0.05, topY, bookZ + 0.02, tinted(m.ceramic, '#4a4a48'), 24))
  const px = innerW / 4
  parts.push(lathe([[0, 0], [0.05, 0], [0.055, 0.07], [0.06, 0.08]], px, topY, bookZ, m.ceramic, 20))
  const plantMats = [m.leaf, tinted(m.leaf, '#4c6b3c')]
  for (let i = 0; i < 7; i++) {
    const bx = px + (rng() - 0.5) * 0.09
    const bz = bookZ + (rng() - 0.5) * 0.07
    parts.push(ball(0.028 + rng() * 0.018, bx, topY + 0.095 + rng() * 0.035, bz, plantMats[i % 2]!, 8))
  }
  return mergeByMaterial(parts, 'bookcase')
}

// ---------------------------------------------------------------------------------------------
// 6) Linear modern fireplace wall: stone surround, recessed firebox with pebbles and a
//    two-row flame strip, thin hearth ledge
// ---------------------------------------------------------------------------------------------
export function makeFireplace(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 2.4)
  const h = num(p, 'h', 2.6)
  const stone = m.counter
  const wallD = num(p, 'd', 0.35)
  const parts: Part[] = []
  const rng = mulberry32(9021)

  // stone surround built from 4 blocks around the firebox opening (shared planes of a hollow)
  const fw = 1.4
  const fh = 0.45
  const fy = 0.45
  const inset = 0.09
  parts.push(rbox(w, fy, wallD, 0.004, 0, fy / 2, 0, stone))
  parts.push(rbox(w, h - fy - fh, wallD, 0.004, 0, fy + fh + (h - fy - fh) / 2, 0, stone))
  const pw = (w - fw) / 2
  parts.push(rbox(pw, fh, wallD, 0.004, -w / 2 + pw / 2, fy + fh / 2, 0, stone))
  parts.push(rbox(pw, fh, wallD, 0.004, w / 2 - pw / 2, fy + fh / 2, 0, stone))

  // firebox shell: recessed black interior box (all faces but the front opening)
  parts.push(box(fw - 0.004, fh - 0.004, wallD - inset + 0.02, 0, fy + fh / 2, -inset / 2 + 0.001, m.blackMetal))
  // interior floor plate 2 mm above the stone edge
  parts.push(box(fw - 0.006, 0.008, wallD - inset - 0.005, 0, fy + 0.004, -inset / 2 - 0.004, m.blackMetal))
  // dark rim lining the opening edges (1 mm proud in z, so no coplanar overlap)
  const rim = 0.03
  const rimZ = wallD / 2 - inset - 0.006
  parts.push(box(fw + 0.002, rim, 0.012, 0, fy + fh - rim / 2 + 0.002, rimZ, m.blackMetal))
  parts.push(box(rim, fh + 0.002, 0.012, -fw / 2 + rim / 2 - 0.001, fy + fh / 2, rimZ, m.blackMetal))
  parts.push(box(rim, fh + 0.002, 0.012, fw / 2 - rim / 2 + 0.001, fy + fh / 2, rimZ, m.blackMetal))

  // thin hearth ledge protruding at the bottom of the firebox
  parts.push(rbox(w - 0.1, 0.03, 0.24, 0.005, 0, fy - 0.014, wallD / 2 + 0.105, stone))

  // bed of small dark pebbles on the firebox floor
  const pebble = tinted(m.ceramic, '#26262a')
  const py = fy + 0.004 + 0.007
  for (let i = 0; i < 46; i++) {
    const bx = (rng() - 0.5) * (fw - 0.12)
    const bz = -inset / 2 - 0.004 + (rng() - 0.5) * (wallD - inset - 0.08)
    parts.push(ball(0.008 + rng() * 0.006, bx, py + (rng() - 0.5) * 0.003, bz, pebble, 6))
  }

  // burner tray plus two rows of flame blades
  const burnerZ = -0.02
  parts.push(rbox(fw - 0.3, 0.014, 0.05, 0.003, 0, fy + 0.012, burnerZ, m.blackMetal))
  parts.push(flameRow(0, burnerZ + 0.012, fy + 0.018, (fw - 0.34) / 2, 34, 0.06, 0.14, 0.012, rng, m.glow))
  parts.push(flameRow(0, burnerZ - 0.006, fy + 0.018, (fw - 0.36) / 2, 26, 0.04, 0.1, 0.01, rng, m.glow))

  return mergeByMaterial(parts, 'fireplace')
}
=== END FILE ===