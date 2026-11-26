# decor iter 2 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":11133,"output_tokens":15384,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.01090035,"allowance":0.00654021,"tokens":{"input":11133,"output":15384,"reasoning":7791,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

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
// Painted artwork texture: abstract layered landscape in muted sage / sand / clay.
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
    const layers = [
      { base: horizon - ch * 0.01, amp: ch * 0.14, col: '#b3bfae', freq: 1.2, ph: rand() * 9 },
      { base: horizon + ch * 0.03, amp: ch * 0.1, col: '#9baa91', freq: 1.8, ph: rand() * 9 },
      { base: horizon + ch * 0.11, amp: ch * 0.07, col: '#86967d', freq: 2.6, ph: rand() * 9 },
      { base: horizon + ch * 0.22, amp: ch * 0.05, col: '#c3a98c', freq: 3.4, ph: rand() * 9 },
      { base: horizon + ch * 0.34, amp: ch * 0.04, col: '#ac8971', freq: 4.2, ph: rand() * 9 },
    ]
    ctx.globalAlpha = 0.92
    for (const L of layers) {
      ctx.beginPath()
      ctx.moveTo(0, ch)
      ctx.lineTo(0, L.base)
      const steps = 72
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const yv =
          L.base -
          Math.sin(t * Math.PI * L.freq + L.ph) * L.amp -
          Math.sin(t * Math.PI * L.freq * 2.7 + L.ph * 1.6) * L.amp * 0.32
        ctx.lineTo(t * cw, yv)
      }
      ctx.lineTo(cw, ch)
      ctx.closePath()
      ctx.fillStyle = L.col
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // gentle grain
    for (let i = 0; i < 5200; i++) {
      const gx = rand() * cw
      const gy = rand() * ch
      const s = 0.6 + rand() * 1.8
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(48,44,36,0.05)'
      ctx.fillRect(gx, gy, s, s)
    }

    // vignette
    const vig = ctx.createRadialGradient(
      cw / 2,
      ch / 2,
      Math.min(cw, ch) * 0.25,
      cw / 2,
      ch / 2,
      Math.max(cw, ch) * 0.72,
    )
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
// 1) Framed artwork hung flat on the wall at -Z. The back of the piece touches z = 0, the bottom
//    edge is at y = 0, the painted side faces +Z. The caller positions it at the desired height.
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

  // backing board: 1 mm inside the frame's rear face so nothing is coplanar
  const backW = Math.min(w, innerW + 0.008)
  const backH = Math.min(h, innerH + 0.008)
  const backZ0 = hasFrame ? 0.001 : 0
  parts.push(box(backW, backH, backT, 0, h / 2, backZ0 + backT / 2, m.linen))

  let artW = w
  let artH = h

  if (hasFrame) {
    // white mat with a rectangular window
    const mbWanted = Math.min(innerW, innerH) * 0.11
    const mb = Math.max(0.008, Math.min(mbWanted, (Math.min(innerW, innerH) - 0.06) / 2))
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

    const matGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.004,
      bevelEnabled: false,
      curveSegments: 1,
      steps: 1,
    })
    matGeo.translate(0, h / 2, 0.012)
    parts.push({ geo: matGeo, mat: m.linen })

    // frame bars: horizontals 1 mm shorter so no faces are coplanar with the verticals
    parts.push(rbox(w - 0.002, fw, fd, 0.004, 0, fw / 2, fd / 2, frameMat))
    parts.push(rbox(w - 0.002, fw, fd, 0.004, 0, h - fw / 2, fd / 2, frameMat))
    const sideH = h - 2 * fw + 0.002
    parts.push(rbox(fw, sideH, fd, 0.004, -(w / 2 - fw / 2), h / 2, fd / 2, frameMat))
    parts.push(rbox(fw, sideH, fd, 0.004, w / 2 - fw / 2, h / 2, fd / 2, frameMat))
  }

  // the painted surface (UV 0..1 by design — this one texture is intentionally not metre-mapped)
  const artMat = new THREE.MeshStandardMaterial({
    map: makeArtTexture(seed, artW / artH),
    roughness: 0.9,
    metalness: 0,
  })
  const artGeo = new THREE.PlaneGeometry(artW + 0.002, artH + 0.002)
  artGeo.translate(0, h / 2, 0.0105)
  parts.push({ geo: artGeo, mat: artMat })

  return mergeByMaterial(parts, 'art')
}

// ---------------------------------------------------------------------------------------------
// 2) Recessed ceiling downlight. Origin at the ceiling plane, everything hangs at y <= 0.
// ---------------------------------------------------------------------------------------------
export function makeDownlight(p: Params, m: FurnMats): THREE.Group {
  const dia = Math.max(0.04, num(p, 'd', 0.09))
  const trimW = Math.max(0.004, num(p, 'trim', 0.012))
  const rIn = dia / 2
  const rOut = rIn + trimW

  const parts: Part[] = []

  // porcelain bezel: closed revolved profile (bottom annulus, outer wall, top, inner wall)
  const prof: [number, number][] = [
    [rIn, -0.0032],
    [rOut, -0.0032],
    [rOut, -0.0006],
    [rIn, -0.0006],
    [rIn, -0.0032],
  ]
  parts.push(lathe(prof, 0, 0, 0, m.porcelain, 32))

  // glow disc: face flush 2 mm below the ceiling, tucked 1 mm into the bezel
  const glowR = rIn + 0.001
  parts.push(
    cyl(new THREE.Vector3(0, -0.0007, 0), new THREE.Vector3(0, -0.002, 0), glowR, glowR, m.glow, 32),
  )

  return mergeByMaterial(parts, 'downlight')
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

  // rod + end finials
  const rodR = 0.012
  const rodLen = w + 0.14
  parts.push(
    cyl(
      new THREE.Vector3(-rodLen / 2, h, 0),
      new THREE.Vector3(rodLen / 2, h, 0),
      rodR,
      rodR,
      m.blackMetal,
      18,
    ),
  )

  for (const s of [-1, 1]) {
    parts.push(
      cyl(
        new THREE.Vector3((s * rodLen) / 2, h, 0),
        new THREE.Vector3(s * (rodLen / 2 + 0.03), h, 0),
        0.014,
        0.004,
        m.blackMetal,
        12,
      ),
    )
    // wall bracket: arm buried into a small plate
    const bx = s * (rodLen / 2 - 0.07)
    parts.push(
      cyl(
        new THREE.Vector3(bx, h, -0.002),
        new THREE.Vector3(bx, h, -0.09),
        0.006,
        0.006,
        m.blackMetal,
        10,
      ),
    )
    parts.push(box(0.04, 0.06, 0.008, bx, h, -0.0895, m.blackMetal))
  }

  // two gathered panels
  const panelW = Math.max(0.08, (w / 2) * (1 - 0.85 * open))
  const amp = 0.025 + 0.035 * (1 - open)
  const period = 0.14
  const yTop = h - 0.009 // tucked into the rod
  const yBot = 0.01 // hem floats 1 cm above the floor

  const spans: Array<[number, number]> = [
    [-w / 2, panelW],
    [w / 2 - panelW, panelW],
  ]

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
        const x = x0 + u * pw
        const y = yTop + (yBot - yTop) * v
        const phase = ((u * pw) / period) * Math.PI * 2
        const sway =
          (Math.sin(u * 4.7 + pi * 2.1 + seed) * 0.014 + Math.sin(u * 9.3 + 1.7) * 0.006) * v * v
        const z = amp * folds * Math.sin(phase) + sway
        verts.push(x, y, z)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i
        const b = a + 1
        const c = a + cols + 1
        const d = c + 1
        idx.push(a, c, b, b, c, d)
      }
    }

    const grid = new THREE.BufferGeometry()
    grid.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    grid.setIndex(idx)
    grid.computeVertexNormals()
    const g = grid.toNonIndexed()
    grid.dispose()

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
export function makeBooks(p: Params, m: FurnMats): THREE.Group {
  const count = Math.max(1, Math.min(6, Math.round(num(p, 'count', 4))))
  const w0 = Math.max(0.12, num(p, 'w', 0.28))
  const d0 = Math.max(0.1, num(p, 'd', 0.22))
  const seed = num(p, 'seed', 1)

  const rand = prng(seed)
  const cols = ['#8b9a89', '#c2a488', '#9d6f61', '#6f7f86', '#d6cbb4', '#7b6f62']
  const off = Math.floor(Math.abs(seed)) % cols.length

  const parts: Part[] = []
  let y = 0
  for (let i = 0; i < count; i++) {
    const t = 0.018 + rand() * 0.026
    const bw = w0 * (0.88 + rand() * 0.18)
    const bd = d0 * (0.88 + rand() * 0.18)
    const rot = (rand() - 0.5) * 0.22
    const col = cols[(i + off) % cols.length]!
    parts.push(
      rbox(
        bw,
        t,
        bd,
        0.0025,
        (rand() - 0.5) * 0.016,
        y + t / 2,
        (rand() - 0.5) * 0.016,
        tinted(m.linen, col),
        rot,
      ),
    )
    y += t
  }

  return mergeByMaterial(parts, 'books')
}

// ---------------------------------------------------------------------------------------------
// Leaf blade geometry: closed, slightly curved, extruded so it renders correctly with any
// material side. Local space: base at origin, length along +Y, blade in XY, thickness along Z.
// ---------------------------------------------------------------------------------------------
function leafGeometry(len: number, wid: number, curl: number): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(wid * 0.55, len * 0.14, wid * 0.5, len * 0.62, 0, len)
  shape.bezierCurveTo(-wid * 0.5, len * 0.62, -wid * 0.55, len * 0.14, 0, 0)

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0008, len * 0.02),
    bevelEnabled: false,
    curveSegments: 5,
    steps: 1,
  })

  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const k = len > 0 ? pos.getY(i) / len : 0
    pos.setZ(i, pos.getZ(i) + curl * k * k)
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
  return g
}

function leafPart(
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  roll: number,
  len: number,
  wid: number,
  curl: number,
  mat: THREE.Material,
): Part {
  const g = leafGeometry(len, wid, curl)
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())
  const m4 = new THREE.Matrix4().makeRotationFromQuaternion(q)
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
    [0.0, 0.004],
    [0.14, 0.0],
    [0.19, 0.03],
    [0.235, 0.16],
    [0.25, 0.35],
    [0.24, 0.52],
    [0.2, 0.7],
    [0.145, 0.86],
    [0.115, 0.95],
    [0.115, 1.0],
    [0.095, 1.0],
    [0.093, 0.94],
    [0.12, 0.82],
    [0.165, 0.62],
    [0.19, 0.4],
    [0.16, 0.16],
    [0.1, 0.09],
    [0.0, 0.085],
  ]
  parts.push(
    lathe(
      prof.map(([r, y]) => [r * h, y * h] as [number, number]),
      0,
      0,
      0,
      m.ceramic,
      36,
    ),
  )

  const mouthY = 0.93 * h
  const mouthR = 0.09 * h

  for (let i = 0; i < branchCount; i++) {
    const a = (i / Math.max(1, branchCount)) * Math.PI * 2 + rand() * 0.7
    const sx = Math.cos(a) * mouthR * 0.5
    const sz = Math.sin(a) * mouthR * 0.5
    const start = new THREE.Vector3(sx, mouthY - 0.06 * h, sz)
    const len = h * (0.55 + rand() * 0.45)
    const lean = 0.18 + rand() * 0.3

    const p1 = new THREE.Vector3(
      sx + Math.cos(a) * len * lean * 0.35,
      start.y + len * 0.42,
      sz + Math.sin(a) * len * lean * 0.35,
    )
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
      parts.push(
        leafPart(
          pt.clone().addScaledVector(dir, -0.003),
          dir,
          rand() * Math.PI,
          len2,
          len2 * 0.36,
          len2 * 0.16,
          m.leaf,
        ),
      )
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

  // --- ceramic pot (hollow: outer wall, rim, inner wall, inner floor) ---
  const potH = Math.max(0.18, Math.min(0.44, h * 0.22))
  const R = potH * 0.46
  const rimT = 0.014
  const potProf: [number, number][] = [
    [0, 0],
    [R * 0.8, 0],
    [R * 0.84, 0.012],
    [R * 0.96, potH - rimT],
    [R, potH],
    [R * 0.9, potH],
    [R * 0.88, potH - rimT],
    [R * 0.8, potH * 0.25],
    [0, potH * 0.2],
  ]
  parts.push(lathe(potProf, 0, 0, 0, m.ceramic, 32))

  // --- soil disc resting on the inner floor ---
  const soilR = R * 0.82
  const soilTop = potH * 0.9
  parts.push(
    cyl(
      new THREE.Vector3(0, potH * 0.2, 0),
      new THREE.Vector3(0, soilTop, 0),
      soilR,
      soilR,
      m.soil,
      24,
    ),
  )

  // --- trunk rising out of the soil ---
  const trunkTopY = h * 0.4
  const base = new THREE.Vector3(0.01, soilTop - 0.03, 0.005)
  const top = new THREE.Vector3((rand() - 0.5) * 0.06, trunkTopY, (rand() - 0.5) * 0.06)
  const midP = base
    .clone()
    .lerp(top, 0.55)
    .add(new THREE.Vector3((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.05))
  parts.push(tube([base, midP, top], 0.017, m.woodDark, 14))

  // --- stems ---
  const stemCount = 3 + Math.floor(rand() * 2)
  const stems: THREE.CatmullRomCurve3[] = []
  for (let i = 0; i < stemCount; i++) {
    const a = (i / stemCount) * Math.PI * 2 + rand() * 0.9
    const reach = h * (0.11 + rand() * 0.09)
    const stemTopY = h * (0.72 + rand() * 0.14)

    const s0 = top.clone().add(new THREE.Vector3(0, -0.03, 0))
    const s1 = new THREE.Vector3(
      top.x + Math.cos(a) * reach * 0.45,
      top.y + h * 0.14,
      top.z + Math.sin(a) * reach * 0.45,
    )
    const s2 = new THREE.Vector3(
      top.x + Math.cos(a) * reach * 0.8,
      stemTopY - h * 0.08,
      top.z + Math.sin(a) * reach * 0.8,
    )
    const s3 = new THREE.Vector3(
      top.x + Math.cos(a) * reach + (rand() - 0.5) * 0.05,
      stemTopY,
      top.z + Math.sin(a) * reach + (rand() - 0.5) * 0.05,
    )

    const pts = [s0, s1, s2, s3]
    parts.push(tube(pts, 0.008, m.woodDark, 12))
    stems.push(new THREE.CatmullRomCurve3(pts.map((v) => v.clone())))
  }

  // --- leaves ---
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