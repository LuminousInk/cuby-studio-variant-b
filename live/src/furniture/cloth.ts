import * as THREE from 'three'
import { furnitureDetail, metreUV } from './kit'
import type { Part } from './kit'

/** Close an oriented fabric grid along its perimeter, with an inset underside and a sewn edge. */
export function clothShell(cols: number, rows: number, sample: (u: number, v: number) => [number, number, number],
  thickness: number): THREE.BufferGeometry {
  const positions: number[] = [], faces: number[] = []
  const stride = cols + 1
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) positions.push(...sample(i / cols, j / rows))
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * stride + i, b = a + stride
    faces.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const normals = geo.getAttribute('normal').array
  const count = positions.length / 3
  for (let i = 0; i < count * 3; i++) positions.push(positions[i] - thickness * normals[i])
  const indices = [...faces]
  for (let i = 0; i < faces.length; i += 3) indices.push(count + faces[i], count + faces[i + 2], count + faces[i + 1])
  const perimeter = [
    ...Array.from({ length: cols }, (_, i) => i),
    ...Array.from({ length: rows }, (_, j) => j * stride + cols),
    ...Array.from({ length: cols }, (_, i) => rows * stride + cols - i),
    ...Array.from({ length: rows }, (_, j) => (rows - j) * stride),
  ]
  for (let i = 0; i < perimeter.length; i++) {
    const a = perimeter[i], b = perimeter[(i + 1) % perimeter.length]
    indices.push(a, b, a + count, b, b + count, a + count)
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

interface Drape {
  width: number; start: number; end: number; top: number
  side: number; foot: number; radius: number; thickness: number
  loft?: number; wrinkles?: number; quilt?: boolean; angle?: number
}

/** Map a flat sheet around the side and foot of a cushioned rectangular support. */
export function clothOverBox(d: Drape): THREE.BufferGeometry {
  const { width, start, end, top, side, foot, radius, thickness, loft = 0, wrinkles = 0, angle = 0 } = d
  const arc = radius * Math.PI / 2, hw = width / 2
  const across = hw + (side ? arc + side : 0)
  const length = end - start + (foot ? arc + foot : 0)
  const midZ = (start + end) / 2
  const cols = furnitureDetail() === 'high' ? 36 : 22
  const rows = furnitureDetail() === 'high' ? 42 : 26
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const closed = clothShell(cols, rows, (u, v) => {
    const x = (2 * u - 1) * across, z = start + length * v
    const dx = side ? Math.max(0, Math.abs(x) - hw) : 0
    const dz = foot ? Math.max(0, z - end) : 0
    const fold = Math.hypot(dx, dz)
    const phase = Math.min(Math.PI / 2, fold / radius)
    const flute = fold && dx && dz ? 0.014 * Math.sin(11 * Math.atan2(dz, dx)) * Math.min(1, fold / (arc + 0.06)) : 0
    const offset = fold ? (radius * Math.sin(phase) + flute) / fold : 0
    const px = x - Math.sign(x) * dx * (1 - offset)
    const pz = z - dz * (1 - offset)
    const drift = z * 2.1 + 0.46 * Math.sin(x * 4 + z * 2)
    const ripple = (Math.sin(x * 11.2 + drift) + 0.42 * Math.sin(x * 22 - z * 9.3))
    const w = wrinkles * ripple * (0.45 + 0.55 * v)
    const crown = loft * Math.sqrt(Math.max(0, 1 - (x / hw) ** 2)) * Math.sin(Math.PI * Math.min(1, v / 0.84)) ** 2
    const quilt = d.quilt ? 0.004 * (1 - Math.exp(-38 * Math.sin(z * Math.PI / 0.22) ** 2)) : 0
    const y = top - radius * (1 - Math.cos(phase)) - Math.max(0, fold - arc)
      + crown + w + quilt
    return [px * cos + (pz - midZ) * sin, y, midZ + (pz - midZ) * cos - px * sin]
  }, thickness)
  const geo = metreUV(closed)
  closed.dispose()
  return geo
}

/** Two puffed faces meet on a piped, concave-sided pillow perimeter. The face points toward +Z. */
export function pillow(w: number, h: number, depth: number, mat: THREE.Material, seed = 0, chop = 0): Part {
  const n = furnitureDetail() === 'high' ? 16 : 10
  const positions: number[] = [], indices: number[] = []
  for (const side of [1, -1]) {
    const start = positions.length / 3
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = 2 * i / n - 1, v = 2 * j / n - 1
      const x = u * (w / 2 - 0.016 * (1 - v * v)) + 0.007 * v * Math.sin(seed)
      const y = v * (h / 2 - 0.009 * (1 - u * u)) - chop * (1 - Math.abs(u)) ** 2 * Math.max(0, v) ** 2
      const loft = Math.sqrt((1 - Math.abs(u) ** 3) * (1 - Math.abs(v) ** 3))
      positions.push(x, y, side * (0.0025 + depth / 2 * loft * (1 + 0.08 * Math.sin(seed + u * 4 + v * 2))))
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = start + j * (n + 1) + i, b = a + n + 1
      indices.push(...(side === 1 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]))
    }
  }
  const count = (n + 1) ** 2
  const edge = [
    ...Array.from({ length: n }, (_, i) => i),
    ...Array.from({ length: n }, (_, i) => i * (n + 1) + n),
    ...Array.from({ length: n }, (_, i) => count - 1 - i),
    ...Array.from({ length: n }, (_, i) => (n - i) * (n + 1)),
  ]
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length]
    indices.push(a, a + count, b, b, a + count, b + count)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const geo = metreUV(g)
  g.dispose()
  return { geo, mat }
}
