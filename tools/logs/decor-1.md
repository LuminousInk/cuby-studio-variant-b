# decor iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":4187,"output_tokens":48000,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.02942805,"allowance":0.01765683,"tokens":{"input":4187,"output":48000,"reasoning":41088,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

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
// Decor generators: artwork, ceiling downlight, curtain, book stack, vase with branches, plant.
// All follow the kit contract: metres, Y up, origin at the footprint centre on the floor,
// the item faces +Z, only FurnMats materials (+ the artwork canvas material and `tinted`).
// ---------------------------------------------------------------------------------------------

const UP = new THREE.Vector3(0, 1, 0)

/** deterministic tiny PRNG (Lehmer / park-miller) */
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
// Artwork texture: abstract landscape painted into a 512px canvas (deterministic per seed).
// ---------------------------------------------------------------------------------------------
function makeArtTexture(seed: number, w: number, h: number): THREE.CanvasTexture {
  const cw = 512
  const ch = Math.max(128, Math.min(1024, Math.round((512 * h) / Math.max(0.01, w))))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const rand = prng(seed)
    const horizon = ch * 0.62

    // sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, '#aebfc4')
    sky.addColorStop(0.45, '#cdd8d3')
    sky.addColorStop(1, '#f0e6d4')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, cw, Math.ceil(horizon) + 2)

    // soft low sun
    const sx = cw * (0.55 + rand() * 0.25)
    const sy = horizon * (0.28 + rand() * 0.26)
    const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, ch * 0.24)
    sun.addColorStop(0, 'rgba(255,244,214,0.85)')
    sun.addColorStop(0.4, 'rgba(255,238,205,0.26)')
    sun.addColorStop(1, 'rgba(255,238,205,0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, cw, ch)

    // ground plane
    const ground = ctx.createLinearGradient(0, horizon, 0, ch)
    ground.addColorStop(0, '#d9c8a9')
    ground.addColorStop(1, '#bfa885')
    ctx.fillStyle = ground
    ctx.fillRect(0, horizon, cw, ch - horizon)

    // layered hills, back to front
    const layers = [
      { base: horizon - ch * 0.01, amp: ch * 0.14, col: '#b4bfae', freq: 1.2, ph: rand() * 9 },
      { base: horizon + ch * 0.03, amp: ch * 0.1, col: '#9cab92', freq: 1.8, ph: rand() * 9 },
      { base: horizon + ch * 0.11, amp: ch * 0.07, col: '#87977e', freq: 2.6, ph: rand() * 9 },
      { base: horizon + ch * 0.22, amp: ch * 0.05, col: '#c3a98c', freq: 3.4, ph: rand() * 9 },
      { base: horizon + ch * 0.34, amp: ch * 0.04, col: '#ad8a72', freq: 4.2, ph: rand() * 9 },
    ]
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
      ctx.globalAlpha = 0.92
      ctx.fillStyle = L.col
      ctx.fill()
      ctx.globalAlpha = 1
    }

    // gentle grain
    for (let i = 0; i < 5000; i++) {
      const x = rand() * cw
      const y = rand() * ch
      const s = 0.6 + rand() * 1.8
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(48,44,36,0.05)'
      ctx.fillRect(x, y, s, s)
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
// 1) Framed artwork, hung flat on the wall at -Z (back of the piece touches z = 0,
//    bottom edge at y = 0, faces +Z).
// ---------------------------------------------------------------------------------------------
export function makeArt(p: Params, m: FurnMats): THREE.Group {
  const w = Math.max(0.2, num(p, 'w', 1.2))
  const h = Math.max(0.2, num(p, 'h', 0.8))
  const frame = str(p, 'frame', 'oak')
  const seed = num(p, 'seed', 1)

  const hasFrame = frame !== 'none'
  const frameMat = frame === 'black' ? m.blackMetal : m.wood
  const fw = hasFrame ? 0.035 : 0 // frame face width
  const fd = 0.03 // frame depth

  const innerW = Math.max(0.06, w - 2 * fw)
  const innerH = Math.max(0.06, h - 2 * fw)

  const parts: Part[] = []

  // backing board (1 mm off the wall so its rear face never fights the frame's rear face)
  const backT = 0.008
  parts.push(
    box(
      Math.min(w, innerW + 0.008),
      Math.min(h, innerH + 0.008),
      backT,
      0,
      h / 2,
      0.001 + backT / 2,
      m.linen,
    ),
  )

  let artW = w
  let artH = h

  if (hasFrame) {
    const mbWanted = Math.min(innerW, innerH) * 0.11
    const mb = Math.max(0.008, Math.min(mbWanted, (Math.min(innerW, innerH) - 0.06) / 2))
    artW = Math.max(0.03, innerW - 2 * mb)
    artH = Math.max(0.03, innerH - 2 * mb)

    // white mat: one extruded ring, no overlapping coplanar faces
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

    // frame bars (corners covered by the horizontal bars, sides overlap 1 mm)
    parts.push(rbox(w, fw, fd, 0.004, 0, fw / 2, fd / 2, frameMat))
    parts.push(rbox(w, fw, fd, 0.004, 0, h - fw / 2, fd / 2, frameMat))
    const sideFrameH = h - 2 * fw + 0.002
    parts.push(rbox(fw, sideFrameH, fd, 0.004, -(w / 2 - fw / 2), h / 2, fd / 2, frameMat))
    parts.push(rbox(fw, sideFrameH, fd, 0.004, w / 2 - fw / 2, h / 2, fd / 2, frameMat))
  }

  // the painted surface (UV 0..1 — this one texture is intentionally not metre-mapped)
  const artMat = new THREE.MeshStandardMaterial({
    map: makeArtTexture(seed, artW, artH),
    roughness: 0.9,
    metalness: 0,
  })
  const artGeo = new THREE.PlaneGeometry(artW, artH)
  artGeo.translate(0, h / 2, 0.0105)
  parts.push({ geo: artGeo, mat: artMat })

  return mergeByMaterial(parts, 'art')
}

// ---------------------------------------------------------------------------------------------
// 2) Recessed ceiling downlight. Origin at the ceiling plane, everything at y <= 0.
// ---------------------------------------------------------------------------------------------
export function makeDownlight(p: Params, m: FurnMats): THREE.Group {
  const dia = Math.max(0.04, num(p, 'd', 0.09))
  const trimW = Math.max(0.004, num(p, 'trim', 0.012))
  const rIn = dia / 2
  const rOut = rIn + trimW

  const parts: Part[] = []

  // porcelain bezel: closed profile revolved (outer wall, top, inner wall, bottom)
  const prof: [number, number][] = [
    [rIn, -0.0032],
    [rOut, -0.0032],
    [rOut, -0.0006],
    [rIn, -0.0006],
    [rIn, -0.0032],
  ]
  parts.push(lathe(prof, 0, 0, 0, m.porcelain, 32))

  // glow disc, face flush 2 mm below the ceiling, tucked 1 mm into the bezel
  const glowR = rIn + 0.001
  parts.push(
    cyl(
      new THREE.Vector3(0, -0.0007, 0),
      new THREE.Vector3(0, -0.002, 0),
      glowR,
      glowR,
      m.glow,
      32,
    ),
  )

  return mergeByMaterial(parts, 'downlight')
}

// ---------------------------------------------------------------------------------------------
// 3) Pleated linen curtain on a slim black rod. Hem floats 1 cm above the floor.
// ---------------------------------------------------------------------------------------------
export function makeCurtain(p: Params, m: FurnMats): THREE.Group {
  const w = Math.max(0.4, num(p, 'w', 2.4))
  const h = Math.max(0.8, num(p, 'h', 2.6))
  const open = Math.min(0.95, Math.max(0, num(p, 'open', 0.3)))
  const seed = num(p, 'seed', 1)

  const parts: Part[] = []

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
    // finial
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
    // wall bracket: arm + plate (arm buried into the plate)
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

  const panelW = Math.max(0.08, (w / 2) * (1 - 0.85 * open))
  const amp = 0.025 + 0.035 * (1 - open)
  const period = 0.14
  const yTop = h - 0.009 // tucked into the rod
  const yBot = 0.01 // hem floats 1 cm above the floor

  const spans: [number, number][] = [
    [-w / 2, panelW],
    [w / 2 - panelW, panelW],
  ]

  for (let pi = 0; pi < spans.length; pi++) {
    const span = spans[pi]!
    const x0 = span[0]
    const pw = span[1]
    const cols = Math.max(10, Math.min(110, Math.round(pw / 0.014)))
    const rows = 16
    const verts: number[] = []
    const idx: number[] = []

    for (let j = 0; j <= rows; j++) {
      const v = j / rows
      const pf = 0.12 + 0.88 * smoothstep(0, 0.16, v)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols
        const x = x0 + u * pw
        const y = yTop + (yBot - yTop) * v
        const phase = ((u * pw) / period) * Math.PI * 2
        const sway =
          (Math.sin(u * 4.7 + pi * 2.1 + seed) * 0.014 + Math.sin(u * 9.3 + 1.7) * 0.006) * v * v
        const z = amp * pf * Math.sin(phase) + sway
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

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const ng = g.toNonIndexed()
    g.dispose()

    const pa = ng.getAttribute('position')
    const uv = new Float32Array(pa.count * 2)
    for (let i = 0; i < pa.count; i++) {
      uv[i * 2] = pa.getX(i)
      uv[i * 2 + 1] = pa.getY(i)
    }
    ng.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    parts.push({ geo: ng, mat: m.linen })
  }

  return mergeByMaterial(parts, 'curtain')
}

// ---------------------------------------------------------------------------------------------
// 4) Small stack of coffee-table books. Origin at the base of the stack.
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
// Leaf blade helper: closed, slightly curved, extruded leaf (robust for any material side).
// Local space: base at origin, length along +Y, blade in XY, thickness along Z.
// ---------------------------------------------------------------------------------------------
function leafGeometry(len: number, wid: number, curl: number): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(wid * 0.55, len * 0.14, wid * 0.5, len * 0.62, 0, len)
  shape.bezierCurveTo(-wid * 0.5, len * 0.62, -wid * 0.55, len * 0.14, 0, 0)

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.0008, len * 0.02),
    bevelEnabled: false,
    curveSegments: 6,
    steps: 1,
  })

  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i)
    const k = len > 0 ? yy / len : 0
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
// 5) Ceramic vase with dried branches.
// ---------------------------------------------------------------------------------------------
export function makeVase(p: Params, m: FurnMats): THREE.Group {
  const h = Math.max(0.12, num(p, 'h', 0.45))
  const seed = num(p, 'seed', 1)
  const branchCount = Math.round(Math.min(7, Math.max(0, num(p, 'branches', 4))))
  const rand = prng(seed)

  const parts: Part[] = []

  // hollow vessel: outer wall, rim, inner wall, inner base
  const prof: [number, number][] = [
    [0.0, 0.0],
    [0.15, 0.0],
    [0.19, 0.02],
    [0.25, 0.18],
    [0.26, 0.36],
    [0.23, 0.54],
    [0.17, 0.7],
    [0.115, 0.84],
    [0.105, 0.95],
    [0.12, 1.0],
    [0.093, 1.0],
    [0.086, 0.92],
    [0.0, 0.82],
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

  const mouthY = 0.9 * h
  const mouthR = 0.09 * h

  for (let i = 0; i < branchCount; i++) {
    const a = (i / Math.max(1, branchCount)) * Math.PI * 2 + rand() * 0.7
    const sx = Math.cos(a) * mouthR * 0.5
    const sz = Math.sin(a) * mouthR * 0.5
    const start = new THREE.Vector3(sx, mouthY - 0.05 * h, sz)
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
// 6) Tall indoor plant in a ceramic pot (trunk, stems, many leaves).
// ---------------------------------------------------------------------------------------------
export function makePlantPot(p: Params, m: FurnMats): THREE.Group {
  const h = Math.max(0.5, num(p, 'h', 1.6))
  const seed = num(p, 'seed', 1)
  const leafCount = Math.round(Math.min(140, Math.max(30, num(p, 'leaves', 100))))
  const rand = prng(seed)

  const parts: Part[] = []

  const potH = Math.max(0.16, Math.min(0.46, h * 0.22))
  const R = potH * 0.48
  const potProf: [number, number][] = [
    [0, 0],
    [R * 0.78, 0],
    [R * 0.84, potH * 0.02],
    [R, potH],
    [R * 0.93, potH],
    [R * 0.9, potH * 0.12],
    [0, potH * 0.1],
  ]
  parts.push(lathe(potProf, 0, 0, 0, m.ceramic, 32))

  const soilY = potH * 0.9
  parts.push(
    cyl(
      new THREE.Vector3(0, soilY - 0.02, 0),
      new THREE.Vector3(0, soilY, 0),
      R * 0.93,
      R * 0.93,
      m.soil,
      24,
    ),
  )

  // trunk
  const trunkTopY = h * 0.42
  const base = new THREE.Vector3(0.01, soilY - 0.02, 0.005)
  const top = new THREE.Vector3((rand() - 0.5) * 0.06, trunkTopY, (rand() - 0.5) * 0.06)
  const midP = base
    .clone()
    .lerp(top, 0.55)
    .add(new THREE.Vector3((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.05))
  parts.push(tube([base, midP, top], 0.017, m.woodDark, 14))

  // stems
  const stemCount = 3 + Math.floor(rand() * 2)
  const stems: THREE.CatmullRomCurve3[] = []
  for (let i = 0; i < stemCount; i++) {
    const a = (i / stemCount) * Math.PI * 2 + rand() * 0.9
    const reach = h * (0.11 + rand() * 0.1)
    const topY = h * (0.78 + rand() * 0.2)

    const p0 = top.clone().add(new THREE.Vector3(0, -0.03, 0))
    const p1 = new THREE.Vector3(
      top.x + Math.cos(a) * reach * 0.45,
      top.y + h * 0.13,
      top.z + Math.sin(a) * reach * 0.45,
    )
    const p2 = new THREE.Vector3(
      top.x + Math.cos(a) * reach,
      topY - h * 0.07,
      top.z + Math.sin(a) * reach