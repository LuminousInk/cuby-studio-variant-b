# storage iter 1 (opencode-go/glm-5.3)

usage: {"input_tokens":3944,"output_tokens":48000,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.2167216,"allowance":0.06501648,"tokens":{"input":3944,"output":48000,"reasoning":45408,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/storage.ts ===
import * as THREE from 'three'
import { box, cushion, cyl, lathe, metreUV, mergeByMaterial, num, rbox, str, tinted, tube } from '../kit'
import type { FurnMats, Params, Part } from '../kit'

// ---------------------------------------------------------------------------------------------
// Storage & large-case goods: dresser, bench, desk (with chair + lamp), wardrobe,
// bookcase, fireplace wall. All follow the kit contract: origin = footprint centre on
// the floor, item faces +Z, metres, only FurnMats materials (plus tinted accents).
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

/** a book: upright by default, or leaning by `lean` radians (bottom edge rests on yTop) */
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

/** fill a stretch of shelf with runs of upright books, occasional gaps and leaning end books */
function fillBooks(x0: number, x1: number, yTop: number, z: number, dep: number, parts: Part[], mats: THREE.Material[], rng: () => number): void {
  let x = x0
  let guard = 0
  while (x < x1 - 0.05 && guard++ < 200) {
    if (rng() < 0.14 && x > x0 + 0.05) {
      x += 0.05 + rng() * 0.1
      continue
    }
    const run = 2 + Math.floor(rng() * 6)
    for (let i = 0; i < run && x < x1 - 0.07; i++) {
      const bw = 0.02 + rng() * 0.022
      const bh = 0.18 + rng() * 0.1
      parts.push(bookPart(x + bw / 2, yTop, z, bw, bh, dep, mats[Math.floor(rng() * mats.length)], 0))
      x += bw + 0.0015
    }
    if (x < x1 - 0.15 && rng() < 0.75) {
      const a = 0.12 + rng() * 0.1
      const bw = 0.024 + rng() * 0.014
      const bh = 0.19 + rng() * 0.08
      const cx = x + (bh / 2) * Math.sin(a) + (bw / 2) * Math.cos(a) - 0.002
      parts.push(bookPart(cx, yTop, z, bw, bh, dep, mats[Math.floor(rng() * mats.length)], a))
      x = cx + (bw / 2) * Math.cos(a) + (bh / 2) * Math.sin(a) + 0.03 + rng() * 0.12
    }
  }
}

/** a row of thin flame blades (single triangles, random heights) rising from the burner bed */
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
// 1) Dresser: 6 slab-front drawers (2 x 3) with 3 mm shadow gaps, slim brass pulls,
//    recessed plinth.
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

  // carcass
  parts.push(rbox(w, topT, d, 0.005, 0, h - topT / 2, 0, wood))
  const sideH = h - topT - plinthH
  const sideY = plinthH + sideH / 2
  parts.push(box(t, sideH, d - 0.01, -w / 2 + t / 2, sideY, -0.005, wood))
  parts.push(box(t, sideH, d - 0.01, w / 2 - t / 2, sideY, -0.005, wood))
  parts.push(box(w - 2 * t, t, d - 0.02, 0, plinthH + 0.002 + t / 2, -0.01, wood))
  parts.push(box(w - 2 * t + 0.01, 0.654, 0.008, 0, 0.096 + 0.654 / 2, -d / 2 + 0.01, wood))
  // recessed plinth
  parts.push(box(w - 0.05, plinthH, d - 0.09, 0, plinthH / 2, -0.02, m.woodDark))

  // 2 x 3 slab drawer fronts, 3 mm shadow gaps
  const gap = 0.003
  const innerW = w - 2 * t
  const cw = (innerW - gap) / 2
  const y0 = plinthH + t + gap + 0.002
  const y1 = h - topT - gap
  const rowH = (y1 - y0 - 2 * gap) / 3
  const frontZ = d / 2 - 0.012
  for (let c = 0; c < 2; c++) {
    const cx = -innerW / 2 + gap + cw / 2 + c * (cw + gap)
    for (let r = 0; r < 3; r++) {
      const cy = y0 + rowH / 2 + r * (rowH + gap)
      parts.push(rbox(cw, rowH, 0.02, 0.002, cx, cy, frontZ, wood))
      // slim brass pull near the top of the front
      const py = cy + rowH / 2 - 0.02
      const zc = frontZ + 0.01
      const px0 = cx - cw / 2 + 0.07
      const px1 = cx + cw / 2 - 0.07
      parts.push(cyl(new THREE.Vector3(px0, py, zc), new THREE.Vector3(px1, py, zc), 0.005, 0.005, m.brass, 10))
      parts.push(cyl(new THREE.Vector3(px0, py, zc - 0.005), new THREE.Vector3(px0, py, zc), 0.004, 0.004, m.brass, 8))
      parts.push(cyl(new THREE.Vector3(px1, py, zc - 0.005), new THREE.Vector3(px1, py, zc), 0.004, 0.004, m.brass, 8))
    }
  }
  return mergeByMaterial(parts, 'dresser')
}

// ---------------------------------------------------------------------------------------------
// 2) End-of-bed bench: upholstered cushion on a slim wood frame.
// ---------------------------------------------------------------------------------------------
export function makeBench(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'len', 1.3)
  const d = num(p, 'd', 0.42)
  const h = num(p, 'h', 0.45)
  const parts: Part[] = []
  const cushionH = 0.09
  const frameTop = h - cushionH
  const legT = 0.038

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(rbox(legT, frameTop, legT, 0.005, sx * (w / 2 - 0.045), frameTop / 2, sz * (d / 2 - 0.045), m.wood))
  }
  const railH = 0.045
  const railY = frameTop - railH / 2
  parts.push(box(w - 0.09, railH, 0.025, 0, railY, d / 2 - 0.062, m.wood))
  parts.push(box(w - 0.09, railH, 0.025, 0, railY, -(d / 2 - 0.062), m.wood))
  parts.push(box(0.025, railH, d - 0.09, -w / 2 + 0.062, railY, 0, m.wood))
  parts.push(box(0.025, railH, d - 0.09, w / 2 - 0.062, railY, 0, m.wood))

  // upholstered top, 1.5