import * as THREE from 'three'
import { clothShell } from '../cloth'
import { assetTexture, canvasTex } from '../../engine/materials'
import artworks from '../artworks.json'
import {
  type FurnMats,
  type Params,
  type Part,
  box,
  cyl,
  lathe,
  furnitureDetail,
  mergeByMaterial,
  metreUV,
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

const printMaterials = new Map<number, THREE.MeshStandardMaterial>()

function artMaterial(id: number): THREE.MeshStandardMaterial {
  let material = printMaterials.get(id)
  if (!material) {
    material = new THREE.MeshStandardMaterial({ map: assetTexture(`art/${id}.webp`), roughness: 0.9 })
    material.name = `AIC ${id}`
    printMaterials.set(id, material)
  }
  return material
}

const abstracts = new Map<string, THREE.MeshStandardMaterial>()

export function abstractArt(motif: string, aspect: number): THREE.MeshStandardMaterial {
  const key = `${motif}:${aspect.toFixed(3)}`
  const existing = abstracts.get(key)
  if (existing) return existing
  const california = motif.startsWith('california-')
  const organic = california || motif.startsWith('clay-')
  const colors = california ? ['#e9dcca', '#b76c4f', '#8b8c5a', '#d1aa83', '#4f5740']
    : organic ? ['#e2d7c8', '#c5b5a2', '#af9781', '#c8b9a8', '#9e8671']
    : ['#e9d8af', '#d2993e', '#a95736', '#38625a', '#34312a']
  const w = 448, h = Math.round(w / aspect)
  const map = canvasTex(w, h, (ctx) => {
    ctx.fillStyle = colors[0]
    ctx.fillRect(0, 0, w, h)
    if (motif === 'enso') {
      ctx.fillStyle = '#efe8da'
      ctx.fillRect(0, 0, w, h)
      const diameter = Math.min(w, h) * 0.64
      for (let i = 0; i < 20; i++) {
        ctx.strokeStyle = i % 3 ? '#28272275' : '#181a17c0'
        ctx.lineWidth = 1 + i % 5
        ctx.beginPath()
        ctx.ellipse(w * 0.50 + Math.sin(i) * 3, h * 0.50, diameter * (0.448 + i * 0.005),
          diameter * (0.44 + i * 0.005), -0.18, -0.36 + i * 0.024, Math.PI * 1.83 - i % 5 * 0.075)
        ctx.stroke()
      }
      ctx.fillStyle = '#9d3729'
      ctx.fillRect(w * 0.735, h * 0.76, h * 0.048, h * 0.048)
      ctx.fillStyle = '#e4d6bf'
      ctx.fillRect(w * 0.748, h * 0.775, 1, h * 0.026)
    } else if (motif === 'california-gesture') {
      ctx.fillStyle = '#ece4d6'
      ctx.fillRect(0, 0, w, h)
      const ink = ['#84442e42', '#b0703440', '#37383332', '#a6784055', '#6c643e39', '#9e5f3d4f']
      const random = prng(437)
      for (let stroke = 0; stroke < ink.length; stroke++) {
        const start = w * (0.1 + random() * 0.38)
        const rise = h * (0.18 + random() * 0.54)
        for (let hair = 0; hair < 32; hair++) {
          const spread = (hair / 31 - 0.5) * h * 0.12
          ctx.strokeStyle = ink[stroke]
          ctx.lineWidth = 0.6 + random() * 3.7
          ctx.beginPath()
          ctx.moveTo(start + random() * 33, rise + spread)
          ctx.bezierCurveTo(start - w * 0.12, rise + h * 0.30 + spread, w * 0.79, h * 0.85 - rise * 0.42 + spread,
            w * (0.77 + random() * 0.13), rise * 0.39 + h * 0.24 + spread)
          ctx.stroke()
        }
      }
    } else if (motif === 'clay-relief' || motif === 'clay-dining') {
      ctx.fillStyle = '#dfd1bf'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 13; i++) {
        ctx.strokeStyle = i % 2 ? '#c3a889' : '#c7af93'
        ctx.lineWidth = 4.2
        ctx.beginPath()
        const x = w * (motif === 'clay-dining' ? 0.44 : 0.13) + i * w * 0.045
        ctx.moveTo(x - w * 0.1, h)
        ctx.bezierCurveTo(x + w * 0.52, h * 0.57, x - w * 0.26, h * 0.30, x + w * 0.09, -4)
        ctx.stroke()
      }
    } else if (motif === 'california-blocks') {
      // The dining print echoes the terracotta vessel and olive foliage in the room.
      ctx.fillStyle = '#dcb698'
      ctx.fillRect(w * 0.13, h * 0.66, w * 0.74, h * 0.19)
      ctx.fillStyle = colors[1]
      ctx.beginPath()
      ctx.moveTo(w * 0.46, h * 0.43)
      ctx.lineTo(w * 0.57, h * 0.43)
      ctx.bezierCurveTo(w * 0.54, h * 0.59, w * 0.72, h * 0.58, w * 0.61, h * 0.79)
      ctx.lineTo(w * 0.41, h * 0.79)
      ctx.bezierCurveTo(w * 0.29, h * 0.58, w * 0.49, h * 0.60, w * 0.46, h * 0.43)
      ctx.fill()
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(w * 0.51, h * 0.46)
        ctx.quadraticCurveTo(w * (0.51 + side * 0.04), h * 0.32, w * (0.51 + side * 0.19), h * (0.15 + side * 0.03))
        ctx.strokeStyle = colors[4]
        ctx.lineWidth = 1.5
        ctx.stroke()
        for (let i = 0; i < 8; i++) {
          const t = 0.16 + i * 0.105
          ctx.fillStyle = colors[i % 3 === 0 ? 4 : 2]
          ctx.beginPath()
          ctx.ellipse(w * (0.51 + side * (0.08 * t + 0.11 * t * t) + (i % 2 ? 0.012 : -0.012)),
            h * (0.46 - (0.31 - side * 0.03) * t), w * 0.034, h * 0.021, side * (i % 2 ? -0.86 : 0.20), 0, Math.PI * 2)
          ctx.fill()
        }
      }
    } else if (california) {
      const offset = motif.endsWith('bands') ? 0.12 : 0
      ctx.fillStyle = colors[1]
      ctx.beginPath()
      ctx.arc(w * (0.72 + offset), h * 0.33, h * 0.19, 0, Math.PI * 2)
      ctx.fill()
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = colors[[3, 2, 4][i]]
        ctx.beginPath()
        ctx.moveTo(0, h * (0.51 + i * 0.17))
        ctx.bezierCurveTo(w * 0.28, h * (0.23 + offset + i * 0.18), w * 0.57, h * (0.85 - i * 0.48),
          w, h * (0.51 + i * 0.21))
        ctx.lineTo(w, h)
        ctx.lineTo(0, h)
        ctx.closePath()
        ctx.fill()
      }
      if (motif.endsWith('arcs') || motif.endsWith('sun')) {
        // A California fan palm in the foreground of the canyon print.
        const x = w * 0.255, y = h * 0.33
        ctx.strokeStyle = '#34382b'
        ctx.lineWidth = h * 0.026
        ctx.beginPath()
        ctx.moveTo(x + h * 0.06, h * 0.93)
        ctx.quadraticCurveTo(x + h * 0.08, h * 0.65, x, y)
        ctx.stroke()
        ctx.fillStyle = '#34382b'
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI + i * Math.PI / 6
          const dx = Math.cos(a) * h * 0.20, dy = Math.sin(a) * h * 0.18
          ctx.beginPath()
          ctx.moveTo(x, y + h * 0.035)
          ctx.quadraticCurveTo(x + dx * 0.48, y + dy * 0.9 - h * 0.04, x + dx, y + dy + h * 0.018)
          ctx.quadraticCurveTo(x + dx * 0.62, y + dy * 0.38 + h * 0.036, x, y + h * 0.035)
          ctx.fill()
        }
      }
    } else if (motif.endsWith('blocks')) {
      for (let i = 1; i <= 4; i++) {
        ctx.fillStyle = colors[i]
        const inset = i * 0.086
        ctx.fillRect(w * inset, h * (inset + i * 0.014), w * (1 - inset * 2), h * (1 - inset * 2))
      }
    } else if (motif.endsWith('bands')) {
      for (let i = 1; i <= 4; i++) {
        ctx.fillStyle = colors[i]
        ctx.save()
        ctx.translate(w * 0.5, h * (0.19 + 0.235 * i))
        ctx.rotate((i - 2) * 0.12)
        ctx.fillRect(-w, -0.08 * h, 2 * w, 0.22 * h)
        ctx.restore()
      }
    } else {
      for (let i = 1; i <= 4; i++) {
        ctx.fillStyle = colors[i]
        ctx.beginPath()
        ctx.ellipse(w * (0.20 + 0.196 * i), h * (0.80 - i * 0.14), w * (0.36 - 0.046 * i),
          h * (0.4 - 0.054 * i), organic ? -0.27 : i % 2 * 0.5, 0, motif.endsWith('sun') ? Math.PI * 2 : Math.PI * 1.55)
        ctx.fill()
      }
    }
    const random = prng(561)
    for (let i = 0; i < 3800; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff18' : '#21180b12'
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1)
    }
  })
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  const material = new THREE.MeshStandardMaterial({ name: `Art · ${motif}`, map, roughness: 0.95 })
  if (motif.startsWith('clay-')) {
    material.bumpMap = map
    material.bumpScale = 0.009
  }
  abstracts.set(key, material)
  return material
}

// ---------------------------------------------------------------------------------------------
// 1) Framed artwork hung flat on the wall at -Z: back touches z = 0, bottom edge at y = 0,
//    painted side faces +Z. The caller positions it at the desired height.
// ---------------------------------------------------------------------------------------------
export function makeArt(p: Params, m: FurnMats): THREE.Group {
  const maxW = Math.max(0.2, num(p, 'w', 1.2))
  const maxH = Math.max(0.2, num(p, 'h', 0.8))
  const seed = Math.abs(Math.trunc(num(p, 'seed', 1)))
  const frame = str(p, 'frame', (seed >>> 5) % 3 === 0 ? 'black' : 'oak')
  const hasFrame = frame !== 'none'
  const frameMat = frame === 'black' ? m.blackMetal : m.wood
  const fw = frame === 'float' ? 0.012 : 0.018
  const fd = frame === 'float' ? 0.032 : 0.024
  const backT = hasFrame ? 0.008 : 0.036
  const parts: Part[] = []

  // Match the format of the print to the frame, then fit it inside the mat at native aspect ratio.
  const aspect = maxW / maxH
  const options = artworks.map((work) => ({ ...work, mismatch: Math.abs(Math.log((work.width / work.height) / aspect)) }))
  const best = Math.min(...options.map((work) => work.mismatch))
  const suitable = options.filter((work) => work.mismatch <= best + 0.24)
  const generated = typeof p.print === 'string' && p.print.startsWith('gen:') ? p.print.slice(4) : undefined
  const motif = generated ?? (p.generatedArt ? ['california-gesture', 'enso', 'clay-relief'][seed % 3] : null)
  const work = artworks.find(({ id }) => id === p.print) ?? suitable[seed % suitable.length]
  const matBorder = frame === 'float' ? 0.007 : hasFrame ? Math.min(maxW, maxH) * 0.065 : 0
  const border = hasFrame ? fw + matBorder : 0
  const artAspect = generated ? aspect : work.width / work.height
  const artW = Math.min(maxW - 2 * border, (maxH - 2 * border) * artAspect)
  const artH = artW / artAspect
  const w = artW + 2 * border, h = artH + 2 * border
  const innerW = artW + 2 * matBorder, innerH = artH + 2 * matBorder
  // A linen surround fills the space between the frame and the undistorted print.
  const backZ0 = hasFrame ? 0.001 : 0
  parts.push(box(hasFrame ? innerW + 0.008 : artW, hasFrame ? innerH + 0.008 : artH, backT, 0, h / 2, backZ0 + backT / 2, m.linen))

  if (hasFrame) {
    const matW = innerW + 0.004
    const matH = innerH + 0.004
    const shape = new THREE.Shape()
    shape.moveTo(-matW / 2, -matH / 2)
    shape.lineTo(matW / 2, -matH / 2)
    shape.lineTo(matW / 2, matH / 2)
    shape.lineTo(-matW / 2, matH / 2)
    shape.closePath()
    const hole = new THREE.Path()
    const hw = artW / 2 - 0.001, hh = artH / 2 - 0.001
    hole.moveTo(-hw, -hh)
    hole.lineTo(-hw, hh)
    hole.lineTo(hw, hh)
    hole.lineTo(hw, -hh)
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
    geo: new THREE.PlaneGeometry(artW, artH).translate(0, h / 2, hasFrame ? 0.0105 : backT + 0.0005),
    mat: motif ? abstractArt(motif, artAspect) : artMaterial(work.id),
  })

  const lean = Math.max(0, Math.min(12, num(p, 'lean', 0))) * Math.PI / 180
  if (lean) {
    // The rear top rests on the wall and the entire bottom edge stays on its support.
    const backOffset = h * Math.sin(lean)
    for (const { geo } of parts) {
      geo.rotateX(-lean)
      geo.translate(0, 0, backOffset)
    }
  }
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
  const downlight = mergeByMaterial([
    lathe(prof, 0, 0, 0, m.porcelain, 32),
    // glow disc: 2 mm below the ceiling, tucked 1 mm into the bezel
    cyl(new THREE.Vector3(0, -0.0007, 0), new THREE.Vector3(0, -0.002, 0), glowR, glowR, m.glow, 32),
  ], 'downlight')
  downlight.userData.lightSource = [0, -0.002, 0]
  return downlight
}

// ---------------------------------------------------------------------------------------------
// 3) Pleated linen curtain on a slim black rod. Hem floats 1 cm above the floor, `open` gathers
//    the two panels toward the sides.
// ---------------------------------------------------------------------------------------------
export function makeCurtain(p: Params, m: FurnMats): THREE.Group {
  const w = Math.max(0.4, num(p, 'w', 2.4))
  const h = Math.max(0.8, num(p, 'h', 2.6))
  const color = str(p, 'color', '')
  const fabric = color ? tinted(m.linen, color) : m.linen
  if (p.kind === 'shade') {
    const height = num(p, 'shadeH', 0.42)
    if (p.sewn) {
      const shade = clothShell(furnitureDetail() === 'high' ? 24 : 12, 36, (u, v) => {
        const roll = (0.5 - 0.5 * Math.cos(v * Math.PI * 8)) ** 1.5
        const sag = Math.sin(Math.PI * u) * v * (0.009 + roll * 0.02)
        return [(u - 0.5) * w, h - v * height - sag, 0.009 + (0.025 + 0.026 * v) * roll]
      }, 0.005)
      const parts = [{ geo: metreUV(shade), mat: fabric },
        rbox(w - 0.018, 0.018, 0.027, 0.006, 0, h - height + 0.005, 0.011, fabric)]
      shade.dispose()
      return mergeByMaterial(parts, 'roman shade')
    }
    const parts: Part[] = [box(w + 0.027, 0.034, 0.045, 0, h, 0, m.wood)]
    parts.push(box(w, height, 0.012, 0, h - height / 2, 0.005, fabric))
    for (let i = 1; i < 5; i++) {
      parts.push(rbox(w, 0.028, 0.03, 0.011, 0, h - height * i / 4, 0.018, fabric))
    }
    return mergeByMaterial(parts, 'roman shade')
  }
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
    const cols = Math.max(10, Math.min(num(p, 'maxCols', 110), Math.round(pw / 0.014)))
    if (p.sewn) {
      const high = furnitureDetail() === 'high'
      const panel = clothShell(high ? cols : Math.min(cols, 25), high ? 26 : 18, (u, v) => {
        const flare = smoothstep(0.025, 0.45, v)
        const phase = (u * pw / 0.123) * Math.PI * 2 + 0.41 * Math.sin(u * 11 + pi) + 0.75 * v
        const pinch = smoothstep(0.0, 0.078, v)
        const pleat = (0.023 + 0.031 * flare) * (Math.sin(phase) + (1 - pinch) * 0.40 * Math.sin(3 * phase))
        const hem = smoothstep(0.98, 1, v)
        const shift = (pi ? -1 : 1) * (u - (pi ? 0 : 1)) * flare * 0.055
        const y = THREE.MathUtils.lerp(yTop, 0.004, v) + hem * (0.005 + 0.005 * Math.cos(phase))
        return [x0 + u * pw + shift, y, pleat + hem * 0.013 + 0.007 * Math.sin(u * 6 + v * 7 + pi)]
      }, 0.006)
      parts.push({ geo: metreUV(panel), mat: fabric })
      panel.dispose()
      continue
    }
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
    parts.push({ geo: g, mat: fabric })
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
  parts.push(lathe(prof.map(([r, y]) => [r * h, y * h] as [number, number]), 0, 0, 0, p.tone ? tinted(m.ceramic, str(p, 'tone', '')) : m.ceramic, 36))

  const mouthY = 0.93 * h
  const mouthR = 0.09 * h

  for (let i = 0; i < branchCount; i++) {
    const a = (i / Math.max(1, branchCount)) * Math.PI * 2 + rand() * 0.7
    const sx = Math.cos(a) * mouthR * 0.5
    const sz = Math.sin(a) * mouthR * 0.5
    const start = new THREE.Vector3(sx, mouthY - 0.06 * h, sz)
    const len = h * (p.tall ? 1.7 : 1) * (0.55 + rand() * 0.45)
    const lean = (p.tall ? 0.50 : 1) * (0.18 + rand() * 0.3)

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
    parts.push(tube(pts, num(p, 'branchRadius', p.tall ? 0.0046 : 0.0022), m.woodDark, 14))
    if (p.dried) {
      const twig = p.tall ? 0.07 : 0.034
      parts.push(tube([p2.clone().lerp(p3, 0.12), p2.clone().add(new THREE.Vector3(Math.sin(a) * twig, twig, Math.cos(a) * twig)),
        p2.clone().add(new THREE.Vector3(Math.sin(a) * 1.4 * twig, twig * 1.5, Math.cos(a) * twig))], 0.0017, m.woodDark, 7))
      continue
    }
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
  if (p.dried) return makeVase(p, m)
  if (p.species === 'bonsai') {
    const wood = m.woodDark
    const bush = tinted(m.leaf, '#38442c')
    const parts: Part[] = [rbox(0.24, 0.052, 0.155, 0.012, 0, 0.026, 0, wood)]
    const trunk = [new THREE.Vector3(-0.035, 0.044, 0), new THREE.Vector3(0.005, 0.12, -0.01),
      new THREE.Vector3(-0.023, 0.21, 0.022), new THREE.Vector3(0.018, 0.32, -0.023)]
    parts.push(tube(trunk, 0.012, wood, 18))
    for (let i = 0; i < 5; i++) {
      const a = i * 2.12, h = 0.139 + i * 0.042
      const branch = new THREE.Vector3(Math.cos(a) * (0.165 - i * 0.025), h, Math.sin(a) * 0.054)
      const from = trunk[i < 2 ? 1 : 2]
      parts.push(tube([from, from.clone().lerp(branch, 0.52).add(new THREE.Vector3(0, -0.017, 0)), branch], 0.005, wood, 8))
      for (let j = 0; j < 7; j++) {
        const angle = j * 2.399, spread = j ? 0.049 : 0
        const foliage = new THREE.IcosahedronGeometry(1, 1)
        foliage.scale(0.063 - i * 0.004, 0.025 + j % 3 * 0.003, 0.055 - i * 0.004)
        foliage.translate(branch.x + Math.cos(angle) * spread, h + 0.016 + Math.sin(j) * 0.011, branch.z + Math.sin(angle) * spread)
        parts.push({ geo: metreUV(foliage), mat: bush })
      }
    }
    return mergeByMaterial(parts, 'bonsai')
  }
  const h = Math.max(0.6, num(p, 'h', 1.6))
  const seed = num(p, 'seed', 1)
  const olive = p.species === 'olive'
  const fiddle = p.species === 'fiddle'
  const leafCount = Math.round(Math.min(olive ? 520 : 140, Math.max(30, num(p, 'leaves', 100))))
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
  const pot = p.pot === 'basket' ? (m.rattan ?? m.ceramic) : p.potTone ? tinted(m.ceramic, str(p, 'potTone', '')) : m.ceramic
  parts.push(lathe(potProf, 0, 0, 0, pot, 32))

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
  const stemCount = (olive ? 7 : 3) + Math.floor(rand() * 2)
  const stems: THREE.CatmullRomCurve3[] = []
  for (let i = 0; i < stemCount; i++) {
    const a = (i / stemCount) * Math.PI * 2 + rand() * 0.9
    const reach = h * num(p, 'crownWidth', 1) * (0.11 + rand() * (olive ? 0.15 : 0.09))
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

  const foliage = olive ? tinted(m.leaf, str(p, 'leafTone', '#9ba681')) : fiddle ? tinted(m.leaf, '#536d42') : m.leaf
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

    const sizeK = (fiddle ? h * 1.25 : 1) * (1.15 - 0.65 * t)
    const len = (olive ? 0.075 + rand() * 0.06 : 0.14 + rand() * 0.06) * sizeK
    const wid = len * ((olive ? (p.crownWidth ? 0.27 : 0.15) : fiddle ? 0.67 : 0.55) + rand() * 0.15)

    parts.push(
      leafPart(
        at.clone().addScaledVector(outward, 0.006).add(new THREE.Vector3(0, -0.004, 0)),
        dir,
        rand() * Math.PI * 2,
        len,
        wid,
        len * (0.16 + rand() * 0.12),
        foliage,
      ),
    )
  }

  return mergeByMaterial(parts, 'plant')
}
