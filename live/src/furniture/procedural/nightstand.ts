import * as THREE from 'three'
import { type FurnMats, type Params, type Part, box, cyl, lathe, mergeByMaterial, num, rbox, str } from '../kit'

/**
 * Reference generator: a modern nightstand with one drawer and an open shelf.
 * Params: w (0.5), d (0.4), h (0.52), wood: 'light' | 'dark'
 */
export function makeNightstand(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 0.5), d = num(p, 'd', 0.4), h = num(p, 'h', 0.52)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  if (p.style === 'stone') {
    const r = Math.min(w, d) / 2
    return mergeByMaterial([lathe([
      [0, 0], [r * 0.78, 0], [r * 0.86, 0.012], [r * 0.78, h * 0.69],
      [r * 0.87, h * 0.83], [r, h - 0.023], [r, h - 0.008], [r * 0.89, h], [0, h],
    ], 0, 0, 0, m.counter, 32)], 'nightstand')
  }
  if (p.style === 'cane' || p.style === 'slab' || p.style === 'credenza' || p.style === 'shaker') {
    const raised = p.style === 'credenza'
    const base = raised ? 0.15 : p.style === 'slab' ? 0.045 : 0.065
    const body = p.style === 'shaker' ? m.cabinet : wood
    const parts: Part[] = [rbox(w, h - base, d, p.looseEdgeFinish ? 0.004 : 0.014, 0, (h + base) / 2, 0, body)]
    const rows = p.style === 'cane' || raised ? 1 : 2
    const frontH = (h - base - 0.024) / rows
    for (let i = 0; i < rows; i++) {
      const y = base + 0.012 + frontH * (i + 0.5)
      parts.push(rbox(w - 0.022, frontH - 0.008, 0.016, 0.004, 0, y, d / 2 + 0.004, body))
      if (p.style === 'cane' || p.style === 'shaker') {
        const inset = p.style === 'cane' ? m.cane ?? body : m.linen
        parts.push(rbox(w - 0.066, frontH - 0.057, 0.006, 0.002, 0, y, d / 2 + 0.014, inset))
      }
      if (p.style !== 'slab') parts.push(rbox(0.073, 0.009, 0.016, 0.003, 0, y + frontH * 0.32, d / 2 + 0.02, m.brass))
    }
    if (raised) {
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        parts.push(cyl(new THREE.Vector3(x * w * 0.33, base + 0.01, z * d * 0.32),
          new THREE.Vector3(x * w * 0.43, 0, z * d * 0.39), 0.022, 0.012, wood, 12))
      }
    } else parts.push(rbox(w - 0.055, base + 0.005, d - 0.045, 0.005, 0, base / 2, 0, wood))
    return mergeByMaterial(parts, 'nightstand')
  }
  const t = 0.022 // board thickness
  const legH = 0.12
  const bodyH = h - legH - t
  const bodyY = legH + bodyH / 2
  const parts: Part[] = [
    // carcass: top, shelf, sides, back
    rbox(w, t, d, 0.004, 0, h - t / 2, 0, wood),
    box(w - 0.01, t, d - 0.02, 0, legH + t / 2, -0.005, wood),
    box(t, bodyH, d - 0.01, -w / 2 + t / 2, bodyY, -0.005, wood),
    box(t, bodyH, d - 0.01, w / 2 - t / 2, bodyY, -0.005, wood),
    box(w - 2 * t, bodyH, 0.008, 0, bodyY, -d / 2 + 0.006, wood),
  ]

  // drawer front with a recessed finger pull (two blocks leave a groove)
  const dh = bodyH * 0.48
  const dy = h - t - dh / 2 - 0.004
  parts.push(rbox(w - 2 * t - 0.006, dh - 0.006, 0.02, 0.002, 0, dy - 0.012, d / 2 - 0.012, wood))
  parts.push(box(w - 2 * t - 0.06, 0.014, 0.012, 0, dy + dh / 2 - 0.016, d / 2 - 0.016, m.blackMetal))

  // tapered legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(rbox(0.035, legH, 0.035, 0.006, sx * (w / 2 - 0.04), legH / 2, sz * (d / 2 - 0.04), wood))
    }
  }
  return mergeByMaterial(parts, 'nightstand')
}
