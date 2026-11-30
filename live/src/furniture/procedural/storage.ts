import * as THREE from 'three'
import { canvasTex } from '../../engine/materials'
import { bool, box, cushion, cyl, lathe, metreUV, mergeByMaterial, num, rbox, str, tinted, tube } from '../kit'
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
  if (p.utility) {
    const top = 0.042
    const height = h - top
    const frame = storageSwatches(m.ceramic)
    parts.push(rbox(w, top, d, 0.005, 0, h - top / 2, 0, m.wood))
    parts.push(box(w - 0.12, 0.021, d - 0.07, 0, 0.22, 0, m.wood))
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      parts.push(applyStorageColor(box(0.035, height, 0.035, x * (w / 2 - 0.065), height / 2,
        z * (d / 2 - 0.042), frame), '#262a2b'))
    }
    for (const z of [-1, 1]) {
      parts.push(applyStorageColor(box(w - 0.11, 0.036, 0.024, 0, 0.197, z * (d / 2 - 0.042), frame), '#262a2b'))
    }
    return mergeByMaterial(parts, 'utility bench')
  }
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
  if (bool(p, 'open', false)) return makeOpenWardrobe(w, h, d, p, m)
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

const coloredStorageMaterials = new WeakMap<THREE.Material, THREE.Material>()

function storageSwatches(source: THREE.Material): THREE.Material {
  const existing = coloredStorageMaterials.get(source)
  if (existing) return existing
  const material = tinted(source, '#ffffff').clone()
  material.vertexColors = true
  coloredStorageMaterials.set(source, material)
  return material
}

function applyStorageColor(part: Part, color: string): Part {
  const value = new THREE.Color(color)
  const pixels = new Float32Array(part.geo.getAttribute('position').count * 3)
  for (let i = 0; i < pixels.length; i += 3) value.toArray(pixels, i)
  part.geo.setAttribute('color', new THREE.BufferAttribute(pixels, 3))
  return part
}

/** Open built-in with a hanging bay and shelves, adapted from Variant A's closetParts. */
function makeOpenWardrobe(w: number, h: number, d: number, p: Params, m: FurnMats): THREE.Group {
  const t = 0.025
  const bay = (w - 3 * t) / 2
  const parts = [
    box(w, h - 0.08, t, 0, (h + 0.08) / 2, -d / 2 + t / 2, m.cabinet),
    box(w, 0.08, d - 0.08, 0, 0.04, -0.04, m.woodDark),
  ]
  for (const x of [-w / 2 + t / 2, 0, w / 2 - t / 2]) {
    parts.push(box(t, h - 0.08, d, x, (h + 0.08) / 2, 0, m.cabinet))
  }
  const cx = (bay + t) / 2
  for (const y of [0.11, 0.47, h - 0.4, h - t / 2]) {
    parts.push(box(bay, t, d, -cx, y, 0, m.cabinet))
  }
  const cloth = storageSwatches(m.linen)
  const colors = [str(p, 'garmentMain', '#d9cab1'), str(p, 'garmentLinen', '#f4eee4'), str(p, 'garmentAccent', '#8c8870')]
  for (const [index, y] of [0.11, 0.46, 0.82, 1.18, 1.57, h - t / 2].entries()) {
    parts.push(box(bay, t, d, cx, y, 0, m.cabinet))
    if (index === 5) continue
    for (let i = 0; i < 3; i++) {
      parts.push(applyStorageColor(rbox(bay * 0.47 - i * 0.015, 0.052, d * 0.58, 0.012,
        cx - 0.06 + i * 0.012, y + t / 2 + 0.026 + i * 0.052, 0.04, cloth), colors[(index + i) % colors.length]))
    }
  }
  const rail = h - 0.50
  parts.push(cyl(new THREE.Vector3(-cx - bay / 2, rail, 0.03),
    new THREE.Vector3(-cx + bay / 2, rail, 0.03), 0.012, 0.012, m.brass, 12))
  for (let i = 0; i < 6; i++) {
    const hem = 0.48 + (i % 3) * 0.13
    const shape = new THREE.Shape().moveTo(-0.16, -hem).lineTo(0.16, -hem)
      .lineTo(0.16, -0.29).lineTo(0.205, -0.30).lineTo(0.20, -0.15)
      .lineTo(0.064, -0.065).lineTo(-0.064, -0.065).lineTo(-0.20, -0.15)
      .lineTo(-0.205, -0.30).lineTo(-0.16, -0.29).closePath()
    const x = -cx + (i - 2.5) * bay * 0.14
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.026, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 })
    geo.rotateY(Math.PI / 2 + (i % 3 - 1) * 0.09).scale(1, 1, d / 0.54).translate(x, rail - 0.015, 0.015)
    parts.push(applyStorageColor({ geo: metreUV(geo), mat: cloth }, colors[i % colors.length]))
    parts.push(cyl(new THREE.Vector3(x, rail - 0.006, 0.03), new THREE.Vector3(x, rail - 0.091, d * 0.27),
      0.007, 0.007, m.woodDark, 6))
  }
  return mergeByMaterial(parts, 'open wardrobe')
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

  if (str(p, 'contents', '') === 'bins') {
    const bins = storageSwatches(m.ceramic)
    const colors = ['#434b4c', '#a39d86']
    const width = Math.min(0.36, innerW / 3 - 0.045)
    for (const [row, y] of shelfYs.slice(0, -1).entries()) {
      for (let col = 0; col < 3; col++) {
        const x = (col - 1) * innerW / 3
        const base = y + shelfT
        const color = colors[(row + col) % 2]
        parts.push(applyStorageColor(rbox(width, 0.21, d - 0.065, 0.012, x, base + 0.105, 0, bins), color))
        parts.push(applyStorageColor(box(width + 0.018, 0.025, d - 0.04, x, base + 0.214, 0, bins), color))
        parts.push(applyStorageColor(box(width * 0.21, 0.024, 0.009, x, base + 0.166, d / 2 - 0.03, bins), '#2c2d2c'))
      }
    }
    return mergeByMaterial(parts, 'garage storage')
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
const emberMaterials = new WeakMap<THREE.MeshStandardMaterial, THREE.MeshBasicMaterial>()

function eveningEmbers(glow: THREE.Material): THREE.MeshBasicMaterial | undefined {
  if (!(glow instanceof THREE.MeshStandardMaterial)) return
  let material = emberMaterials.get(glow)
  if (material) return material
  const map = canvasTex(256, 64, (ctx) => {
    const random = mulberry32(409)
    for (let i = 0; i < 22; i++) {
      const x = 8 + i * 11 + random() * 6, y = 35 + random() * 20
      const r = 5 + random() * 12
      const light = ctx.createRadialGradient(x, y, 0, x, y, r)
      light.addColorStop(0, '#ffd4a2c4')
      light.addColorStop(0.35, '#ff90328c')
      light.addColorStop(1, '#df4e1400')
      ctx.fillStyle = light
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
  })
  material = new THREE.MeshBasicMaterial({ map, opacity: 0, blending: THREE.AdditiveBlending,
    transparent: true, depthWrite: false, toneMapped: false, name: 'fireplace embers' })
  const embers = material
  // The other practicals already follow the time-of-day slider through this shared light material.
  embers.onBeforeRender = () => {
    embers.opacity = THREE.MathUtils.smoothstep(glow.emissiveIntensity, 0.125, 0.98) * 0.84
  }
  emberMaterials.set(glow, embers)
  return embers
}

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

  // A recessed lining with a back, two jambs and a lintel. The front remains open.
  const lining = tinted(m.ceramic, '#2a2623') as THREE.MeshStandardMaterial
  lining.roughness = 0.92
  const liningDepth = wallD - inset + 0.02
  const liningZ = -inset / 2 + 0.001
  const liningT = 0.012
  parts.push(box(fw, fh, liningT, 0, fy + fh / 2, liningZ - (liningDepth - liningT) / 2, lining))
  parts.push(box(fw, liningT, liningDepth, 0, fy + fh - liningT / 2, liningZ, lining))
  for (const sign of [-1, 1]) {
    parts.push(box(liningT, fh, liningDepth, sign * (fw - liningT) / 2, fy + fh / 2, liningZ, lining))
  }
  // interior floor plate 2 mm above the stone edge
  parts.push(box(fw - 0.006, 0.008, wallD - inset - 0.005, 0, fy + 0.004, -inset / 2 - 0.004, lining))
  // dark rim lining the opening edges (1 mm proud in z, so no coplanar overlap)
  const rim = 0.03
  const rimZ = wallD / 2 - inset - 0.006
  parts.push(box(fw + 0.002, rim, 0.012, 0, fy + fh - rim / 2 + 0.002, rimZ, m.blackMetal))
  parts.push(box(rim, fh + 0.002, 0.012, -fw / 2 + rim / 2 - 0.001, fy + fh / 2, rimZ, m.blackMetal))
  parts.push(box(rim, fh + 0.002, 0.012, fw / 2 - rim / 2 + 0.001, fy + fh / 2, rimZ, m.blackMetal))

  // thin hearth ledge protruding at the bottom of the firebox
  parts.push(rbox(w - 0.1, 0.03, 0.24, 0.005, 0, fy - 0.014, wallD / 2 + 0.105, stone))

  // bed of small dark pebbles on the firebox floor
  const pebble = lining
  const py = fy + 0.004 + 0.007
  for (let i = 0; i < 46; i++) {
    const bx = (rng() - 0.5) * (fw - 0.12)
    const bz = -inset / 2 - 0.004 + (rng() - 0.5) * (wallD - inset - 0.08)
    parts.push(ball(0.008 + rng() * 0.006, bx, py + (rng() - 0.5) * 0.003, bz, pebble, 6))
  }

  // burner tray plus two rows of flame blades
  const burnerZ = -0.02
  parts.push(rbox(fw - 0.3, 0.014, 0.05, 0.003, 0, fy + 0.012, burnerZ, m.blackMetal))
  const embers = p.enclosedBurner ? eveningEmbers(m.glow) : undefined
  if (embers) {
    const geo = new THREE.PlaneGeometry(fw - 0.25, 0.119).translate(0, fy + 0.074, burnerZ)
    parts.push({ geo, mat: embers })
  } else if (!p.enclosedBurner) {
    parts.push(flameRow(0, burnerZ + 0.012, fy + 0.018, (fw - 0.34) / 2, 34, 0.025, 0.065, 0.012, rng, m.glow))
    parts.push(flameRow(0, burnerZ - 0.006, fy + 0.018, (fw - 0.36) / 2, 26, 0.016, 0.04, 0.01, rng, m.glow))
  }

  const fireplace = mergeByMaterial(parts, 'fireplace')
  if (embers) for (const child of fireplace.children) {
    if (child instanceof THREE.Mesh && child.material === embers) child.castShadow = child.receiveShadow = false
  }
  return fireplace
}
