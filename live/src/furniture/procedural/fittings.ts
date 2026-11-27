import * as THREE from 'three'
import type { Part } from '../kit'
import { box, cyl, metreUV, rbox } from '../kit'

export interface Opening {
  x: number
  z: number
  width: number
  depth: number
  radius: number
}

function outline({ x, z, width, depth, radius }: Opening, inset = 0): THREE.Vector2[] {
  const points: THREE.Vector2[] = []
  const r = Math.max(0.001, radius - inset)
  for (let corner = 0; corner < 4; corner++) {
    const a = corner * Math.PI / 2
    const cx = x + (width / 2 - inset - r) * (corner === 0 || corner === 3 ? 1 : -1)
    const cz = z + (depth / 2 - inset - r) * (corner < 2 ? 1 : -1)
    for (let step = 0; step <= 3; step++) {
      const angle = a + step * Math.PI / 6
      points.push(new THREE.Vector2(cx + r * Math.cos(angle), cz + r * Math.sin(angle)))
    }
  }
  return points
}

function cap(vertices: number[], boundary: THREE.Vector2[], holes: THREE.Vector2[][], y: number, top: boolean): void {
  const points = boundary.concat(...holes)
  for (const triangle of THREE.ShapeUtils.triangulateShape(boundary, holes)) {
    const [a, b, c] = triangle.map(i => points[i])
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    for (const p of (cross < 0) === top ? [a, b, c] : [a, c, b]) vertices.push(p.x, y, p.y)
  }
}

function connect(vertices: number[], upper: THREE.Vector2[], y0: number, lower: THREE.Vector2[], y1: number, inside = false): void {
  for (let i = 0; i < upper.length; i++) {
    const j = (i + 1) % upper.length
    const a = [upper[i].x, y0, upper[i].y], b = [upper[j].x, y0, upper[j].y]
    const c = [lower[j].x, y1, lower[j].y], d = [lower[i].x, y1, lower[i].y]
    if (inside) vertices.push(...a, ...c, ...b, ...a, ...d, ...c)
    else vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
}

function surface(vertices: number[], mat: THREE.Material): Part {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  return { geo: metreUV(geo), mat }
}

/** One eased slab with continuous UVs and actual undermount cutouts. */
export function stoneTop(area: Opening, top: number, thickness: number, holes: Opening[], mat: THREE.Material): Part {
  const vertices: number[] = []
  const easing = 0.0025
  const edge = outline(area), flat = outline(area, easing)
  const openings = holes.map(hole => outline(hole))
  const mouths = holes.map(hole => outline(hole, -easing))
  const bottom = top - thickness
  cap(vertices, flat, mouths, top, true)
  cap(vertices, flat, openings, bottom, false)
  connect(vertices, flat, top, edge, top - easing)
  connect(vertices, edge, top - easing, edge, bottom + easing)
  connect(vertices, edge, bottom + easing, flat, bottom)
  for (let i = 0; i < openings.length; i++) {
    connect(vertices, mouths[i], top, openings[i], top - easing, true)
    connect(vertices, openings[i], top - easing, openings[i], bottom, true)
  }
  return surface(vertices, mat)
}

/** The polished inside of an undermount bowl is drawn down from its flange to a recessed drain. */
export function sinkBowl(hole: Opening, top: number, drop: number, mat: THREE.Material, metal: THREE.Material, dark: THREE.Material): Part[] {
  const vertices: number[] = []
  const lip = outline(hole, -0.004)
  const shoulder = outline(hole, 0.008)
  const heel = outline(hole, 0.022)
  const floor = outline(hole, 0.041)
  const bottom = top - drop
  connect(vertices, lip, top, shoulder, top - 0.014, true)
  connect(vertices, shoulder, top - 0.014, heel, bottom + 0.025, true)
  connect(vertices, heel, bottom + 0.025, floor, bottom, true)
  cap(vertices, floor, [], bottom, true)
  const drainZ = hole.z - hole.depth * 0.12
  const drain = (y0: number, y1: number, r: number, material: THREE.Material) =>
    cyl(new THREE.Vector3(hole.x, bottom + y0, drainZ), new THREE.Vector3(hole.x, bottom + y1, drainZ), r, r, material, 18)
  return [surface(vertices, mat), drain(0, 0.003, 0.032, dark), drain(0.003, 0.005, 0.023, metal)]
}

/** A short recessed grip between an eased drawer edge and a slim folded metal lip. */
export function drawer(parts: Part[], w: number, bot: number, top: number, x: number, face: number, cabinet: THREE.Material, metal: THREE.Material, dark: THREE.Material, dir = 1): void {
  const slot = 0.017
  parts.push(rbox(w, top - bot - slot, 0.02, 0.0025, x, (top + bot - slot) / 2, face - dir * 0.01, cabinet))
  parts.push(box(w - 0.004, slot, 0.006, x, top - slot / 2, face - dir * 0.016, dark))
  parts.push(rbox(w - 0.006, 0.005, 0.014, 0.0015, x, top - 0.0025, face - dir * 0.005, metal))
}
