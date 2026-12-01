import { ShapeUtils, Vector2 } from 'three'
import type { V2, V3 } from '../model/spec'
import type { ExportLevel, ExportModel, ExportWall } from './geometry'
import { add, bounds, clamp, cross, dot, EPS, length, mix, stairRun, sub, wallPoint } from './geometry'

type Face = { points: V3[]; material: string; kind: 'wall' | 'roof' | 'glass' | 'door' | 'base' }
interface Edge { a: V3; b: V3 }
const point = ([x, z]: V2, y: number): V3 => [x, y, z]
const edges = (points: V3[]): Edge[] => points.map((a, i) => ({ a, b: points[(i + 1) % points.length] }))

function shell(model: ExportModel) {
  const faces: Face[] = [], lines: Edge[] = []
  const face = (points: V3[], material: string, kind: Face['kind'], outline = true) => {
    faces.push({ points, material, kind })
    if (outline) lines.push(...edges(points))
  }
  const prism = (bottom: V3[], depth: number, material: string, kind: Face['kind']) => {
    const top = bottom.map(([x, y, z]): V3 => [x, y + depth, z])
    face(top, material, kind)
    face([...bottom].reverse(), material, kind)
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length
      face([bottom[i], bottom[j], top[j], top[i]], material, kind)
    }
  }
  const wall = (level: ExportLevel, { frame: f, openings, material }: ExportWall) => {
    const floor = level.spec.elevation
    for (const side of [1, -1]) {
      const isOut = f.wall.outside === (side === 1 ? 'left' : 'right')
      const low = floor - (isOut ? 0.14 : 0)
      const ends = side === 1 ? f.left : f.right
      const s0 = dot(sub(ends[0], f.a), f.dir), s1 = dot(sub(ends[1], f.a), f.dir)
      const top = (s: number) => Math.max(low, f.topAt(clamp(s, 0, f.len)))
      const p = (s: number, y: number) => point(wallPoint(f, s, side * f.t / 2), y)
      const split = isOut ? f.wall.claddingFrom : undefined
      const cuts = [...new Set([s0, s1, ...f.kinks, ...openings.flatMap((op) => [op.start, op.end])]
        .filter((s) => s >= s0 && s <= s1))].sort((a, b) => a - b)
      for (let i = 1; i < cuts.length; i++) {
        const a = cuts[i - 1], b = cuts[i], middle = (a + b) / 2
        const op = openings.find(({ start, end }) => start < middle && middle < end)
        const bands = op
          ? [[low, op.spec.sill <= EPS ? low : floor + op.spec.sill], [floor + op.spec.head, Infinity]]
          : [[low, Infinity]]
        for (const [bottom, upper] of bands) {
          const sections = split === undefined ? [[bottom, upper]] : [[bottom, Math.min(upper, split)], [Math.max(bottom, split), upper]]
          for (const [lo, hi] of sections) {
            if (hi - lo < EPS) continue
            const ya = Math.min(top(a), hi), yb = Math.min(top(b), hi)
            if (Math.max(ya, yb) - lo < EPS) continue
            face([p(a, Math.min(lo, ya)), p(b, Math.min(lo, yb)), p(b, yb), p(a, ya)],
              isOut && (split === undefined || lo >= split) ? material : 'Interior wall', 'wall', false)
          }
        }
        lines.push({ a: p(a, top(a)), b: p(b, top(b)) })
        if (!op || op.spec.sill > EPS) lines.push({ a: p(a, low), b: p(b, low) })
        if (split !== undefined && split > low && split < Math.min(top(a), top(b)) &&
          (!op || split < floor + op.spec.sill || split > floor + op.spec.head)) lines.push({ a: p(a, split), b: p(b, split) })
      }
      for (const s of [s0, s1]) lines.push({ a: p(s, low), b: p(s, top(s)) })
      if (isOut && model.levels[0] === level) {
        const outward = f.nOut!
        const a = add(ends[0], outward, 0.012), b = add(ends[1], outward, 0.012)
        const y0 = Math.min(low, Math.max(Math.min(-0.35, floor - 0.35), model.ground(...add(a, outward, 0.10))))
        const y1 = Math.min(low, Math.max(Math.min(-0.35, floor - 0.35), model.ground(...add(b, outward, 0.10))))
        if (Math.min(y0, y1) < low - 0.01) face([point(a, y0), point(b, y1), point(b, low), point(a, low)], 'Foundation', 'base')
      }
    }
    for (const { start, end, spec } of openings) {
      const lo = floor + spec.sill, hi = floor + spec.head
      const shape = (depth: number) => [
        point(wallPoint(f, start, depth), lo), point(wallPoint(f, end, depth), lo),
        point(wallPoint(f, end, depth), hi), point(wallPoint(f, start, depth), hi),
      ]
      for (const side of [-1, 1]) lines.push(...edges(shape(f.t / 2 * side)))
      if (spec.kind === 'opening') continue
      const glazed = spec.kind === 'window' || spec.kind === 'slider' || !!spec.glazed
      const outward = f.wall.outside === 'right' ? -1 : 1
      const depth = outward * Math.max(0, f.t / 2 - 0.055)
      const rim = shape(depth)
      face(rim, glazed ? 'Glazing' : spec.kind === 'garage' ? 'Garage door' : 'Door panel', glazed ? 'glass' : 'door')
      const panels = Math.min(30, spec.panes ?? (spec.kind === 'slider' ? 2 : 1))
      for (let i = 1; i < panels; i++) {
        const at = wallPoint(f, start + (end - start) * i / panels, depth)
        lines.push({ a: point(at, lo), b: point(at, hi) })
      }
      if (spec.transom && spec.transom < hi - lo) {
        lines.push({ a: point(wallPoint(f, start, depth), lo + spec.transom), b: point(wallPoint(f, end, depth), lo + spec.transom) })
      }
    }
  }
  for (const level of model.levels) {
    level.walls.forEach((w) => wall(level, w))
    for (const p of level.platforms) {
      const depth = p.thickness ?? 0.16
      prism(p.poly.map((v) => point(v, p.top - depth)), depth, p.deckFinish === 'ipe' ? 'Ipe deck' : p.material, 'base')
    }
    for (const stair of level.stairs.filter(({ exterior }) => exterior)) {
      const { risers, at } = stairRun(stair)
      const rise = (stair.top - stair.bottom) / risers
      for (let i = 0; i < risers; i++) {
        const top = stair.bottom + rise * (i + 1)
        prism([at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1)].map((p) => point(p, top - rise)), rise, 'Outdoor stairs', 'base')
      }
    }
  }
  for (const { spec, parts, material } of model.roofs) {
    const fascia = spec.fascia ?? 0.16
    for (const { bottom, depth } of parts) {
      const lower = bottom.map(([x, y, z]): V3 => [x, y - fascia, z])
      prism(lower, depth + fascia, material, 'roof')
    }
    for (const p of spec.posts ?? []) {
      const h = (spec.postSize ?? 0.18) / 2, y = model.ground(...p)
      const top = parts.find(({ bottom }) => {
        const { min, max } = bounds(bottom.map(([x, , z]) => [x, z]))
        return p[0] >= min[0] && p[0] <= max[0] && p[1] >= min[1] && p[1] <= max[1]
      })?.bottom
      if (!top) continue
      // All four underside points are coplanar, including on a shed roof.
      const [a, b, , d] = top
      const u: V2 = [b[0] - a[0], b[2] - a[2]], v: V2 = [d[0] - a[0], d[2] - a[2]], r: V2 = [p[0] - a[0], p[1] - a[2]]
      const height = a[1] + (b[1] - a[1]) * cross(r, v) / cross(u, v) + (d[1] - a[1]) * cross(u, r) / cross(u, v)
      if (height > y) prism([[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => [p[0] + x, y, p[1] + z]), height - y, 'Roof posts', 'base')
    }
  }
  return { faces, lines }
}

interface Projected { p: V2; depth: number }
interface Triangle {
  points: [Projected, Projected, Projected]
  box: ReturnType<typeof bounds>
  depth(p: V2): number
}

/** Clip one feature segment against a triangle's projected outline and depth plane. */
function hiddenInterval(a: Projected, b: Projected, triangle: Triangle): V2 | undefined {
  const { points, box } = triangle
  if ([0, 1].some((i) => Math.max(a.p[i], b.p[i]) < box.min[i] || Math.min(a.p[i], b.p[i]) > box.max[i])) return
  let min = 0, max = 1
  const keepPositive = (start: number, end: number) => {
    if (start < 0 && end < 0) return false
    if (start < 0) min = Math.max(min, start / (start - end))
    if (end < 0) max = Math.min(max, start / (start - end))
    return max - min > EPS
  }
  for (let i = 0; i < 3; i++) {
    const p = points[i].p, ab = sub(points[(i + 1) % 3].p, p)
    if (!keepPositive(cross(ab, sub(a.p, p)) + EPS, cross(ab, sub(b.p, p)) + EPS)) return
  }
  if (keepPositive(triangle.depth(a.p) - a.depth - 0.001, triangle.depth(b.p) - b.depth - 0.001)) return [min, max]
}

const orientations: { name: string; right: V2; toward: V2 }[] = [
  { name: 'North', right: [-1, 0], toward: [0, -1] },
  { name: 'East', right: [0, -1], toward: [1, 0] },
  { name: 'South', right: [1, 0], toward: [0, 1] },
  { name: 'West', right: [0, 1], toward: [-1, 0] },
]

export function elevations(model: ExportModel) {
  const { faces, lines } = shell(model)
  return orientations.map(({ name, right, toward }) => {
    const project = ([x, y, z]: V3): Projected => ({ p: [dot([x, z], right), -y], depth: dot([x, z], toward) })
    const surfaces = faces.flatMap((face) => {
      // Triangulate the projected face so sloped roofs and concave platforms can hide edges.
      const projected = face.points.map(project)
      const outline = projected.map(({ p }) => new Vector2(...p))
      return ShapeUtils.triangulateShape(outline, []).flatMap(([i, j, k]) => {
        const a = projected[i], b = projected[j], c = projected[k]
        const u = sub(b.p, a.p), v = sub(c.p, a.p), determinant = cross(u, v)
        if (Math.abs(determinant) < EPS) return []
        const triangle: Triangle = {
          points: determinant > 0 ? [a, b, c] : [a, c, b],
          box: bounds([a.p, b.p, c.p]),
          depth(p) {
            const w = sub(p, a.p)
            return a.depth + (cross(w, v) * (b.depth - a.depth) + cross(u, w) * (c.depth - a.depth)) / determinant
          },
        }
        return [{ triangle, material: face.material, kind: face.kind, depth: (a.depth + b.depth + c.depth) / 3 }]
      })
    })
    const seen = new Set<string>()
    const segments = lines.flatMap((line): [V2, V2][] => {
      const a = project(line.a), b = project(line.b)
      if (length(sub(a.p, b.p)) < EPS) return []
      const key = [a, b].map(({ p, depth }) => [...p, depth].map((v) => Math.round(v * 10000)).join(',')).sort().join('/')
      if (seen.has(key)) return []
      seen.add(key)
      const occlusions = surfaces.flatMap(({ triangle }) => {
        const interval = hiddenInterval(a, b, triangle)
        return interval ? [interval] : []
      }).sort((u, v) => u[0] - v[0])
      let start = 0
      const visible: [V2, V2][] = []
      for (const [lo, hi] of occlusions) {
        if (lo - start > EPS) visible.push([mix(a.p, b.p, start), mix(a.p, b.p, lo)])
        start = Math.max(start, hi)
      }
      if (1 - start > EPS) visible.push([mix(a.p, b.p, start), b.p])
      return visible
    })
    const drawingBounds = bounds(lines.flatMap(({ a, b }) => [project(a).p, project(b).p]))
    return { name, segments, bounds: drawingBounds, surfaces: surfaces.sort((a, b) => a.depth - b.depth) }
  })
}
