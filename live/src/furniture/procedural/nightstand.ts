import type * as THREE from 'three'
import { type FurnMats, type Params, type Part, box, mergeByMaterial, num, rbox, str } from '../kit'

/**
 * Reference generator: a modern nightstand with one drawer and an open shelf.
 * Params: w (0.5), d (0.4), h (0.52), wood: 'light' | 'dark'
 */
export function makeNightstand(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 0.5), d = num(p, 'd', 0.4), h = num(p, 'h', 0.52)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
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
