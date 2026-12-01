import type { PlanDimension, V2 } from '../model/spec'
import type { ExportLevel, ExportModel, Opening } from './geometry'
import type { WallFrame } from '../builder/walls'
import { finitePoint } from './availability'
import { add, bounds, cross, EPS, length, mix, mm, openingLeaf, stairRun, sub, wallFootprint, wallPoint, wallRuns } from './geometry'

export const layers = {
  'A-WALL': { color: '#202c32', aci: 7, width: 0.55 },
  'A-DOOR': { color: '#52616a', aci: 7, width: 0.30 },
  'A-GLAZ': { color: '#296577', aci: 4, width: 0.34 },
  'A-STRS': { color: '#455962', aci: 7, width: 0.32 },
  'A-ANNO-DIMS': { color: '#52616a', aci: 8, width: 0.22 },
  'A-ANNO-TEXT': { color: '#202c32', aci: 7, width: 0.22 },
  'A-AREA': { color: '#747f84', aci: 8, width: 0.19 },
  'A-FURN': { color: '#869397', aci: 8, width: 0.20 },
  'A-ANNO-GRID': { color: '#a5afb1', aci: 9, width: 0.16 },
} as const
export type Layer = keyof typeof layers
export type Primitive =
  | { kind: 'path'; layer: Layer; points: V2[]; closed?: boolean; filled?: boolean }
  | { kind: 'arc'; layer: Layer; center: V2; start: V2; end: V2 }
  | { kind: 'text'; layer: Layer; at: V2; text: string; size: number; anchor?: 'start' | 'middle'; angle?: number }

const path = (layer: Layer, points: V2[], closed = false, filled = false): Primitive => ({ kind: 'path', layer, points, closed, filled })
export const doorType = { window: 'Window', slider: 'Sliding door', door: 'Hinged door', garage: 'Garage door', opening: 'Open passage', pivot: 'Pivot door' }

function openingSymbol(frame: WallFrame, op: Opening): Primitive[] {
  const { start, end, spec } = op, half = frame.t / 2
  const layer = spec.kind === 'window' ? 'A-GLAZ' : 'A-DOOR'
  const line = (s1: number, v1: number, s2: number, v2: number) => path(layer, [wallPoint(frame, s1, v1), wallPoint(frame, s2, v2)])
  const jambs = [line(start, -half, start, half), line(end, -half, end, half)]
  if (spec.kind === 'opening') return jambs
  if (spec.kind === 'window' || spec.kind === 'slider') {
    const space = Math.min(half * 0.55, 0.06)
    const panels = Math.max(1, Math.min(30, spec.panes ?? (spec.kind === 'slider' ? 2 : 1)))
    for (let i = 1; i < panels; i++) {
      const s = start + (end - start) * i / panels
      jambs.push(line(s, -space, s, space))
    }
    return [...jambs, line(start, -space, end, -space), line(start, space, end, space)]
  }
  const leaf = openingLeaf(frame, op)
  if (leaf) return [...jambs, path(layer, [leaf.hinge, leaf.open]), { kind: 'arc', layer, center: leaf.hinge, start: leaf.closed, end: leaf.open }]
  return [...jambs, line(start, 0, end, 0)]
}

/** Close the small void left by the renderer's independent miters at a three-way join. */
function wallJunctions(level: ExportLevel) {
  const junctions = new Map<string, V2[]>()
  for (const { frame, openings } of level.walls) {
    for (const [index, corner] of [frame.wall.a, frame.wall.b].entries()) {
      if (openings.some((op) => index === 0 ? op.start <= EPS : op.end >= frame.len - EPS)) continue
      const points = junctions.get(corner) ?? []
      points.push(frame.left[index], frame.right[index])
      junctions.set(corner, points)
    }
  }
  const patches: Primitive[] = []
  for (const points of junctions.values()) {
    if (points.length < 6) continue
    const distinct = points.filter((p, i) => points.findIndex((q) => length(sub(p, q)) < EPS) === i)
    if (distinct.length !== 3 || Math.abs(cross(sub(distinct[1], distinct[0]), sub(distinct[2], distinct[0]))) < EPS) continue
    patches.push(path('A-WALL', distinct, true, true))
  }
  return patches
}

export function planGeometry(model: ExportModel, level: ExportLevel) {
  const walls = level.walls.flatMap((wall) => wallRuns(wall).map(([start, end]) =>
    path('A-WALL', wallFootprint(wall.frame, start, end), true, true)))
  const openings = level.walls.flatMap(({ frame, openings }) => openings.flatMap((op) => openingSymbol(frame, op)))
  const previous = model.levels.find((candidate) => candidate.stairs.some((stair) => !stair.exterior && stair.top === level.spec.elevation))
  const incoming = previous?.stairs.filter((stair) => !stair.exterior && stair.top === level.spec.elevation) ?? []
  const stairs = [...level.stairs, ...incoming].flatMap((stair) => {
    const down = incoming.includes(stair)
    const { at, risers } = stairRun(stair)
    const shapes = Array.from({ length: risers + 1 }, (_, i) => path('A-STRS', [at(i, -1), at(i, 1)]))
    const a = mix(stair.from, stair.to, down ? 0.87 : 0.13), b = mix(stair.from, stair.to, down ? 0.13 : 0.87)
    const axis = sub(b, a), direction = add([0, 0], axis, 1 / length(axis))
    const wing: V2 = [direction[1], -direction[0]]
    const size = Math.min(stair.width * 0.23, length(axis) * 0.18)
    const tail = add(b, direction, -size)
    return [...shapes, path('A-STRS', [at(0, 1), at(risers, 1), at(risers, -1), at(0, -1)], true),
      path('A-STRS', [a, b]), path('A-STRS', [add(tail, wing, size / 2), b, add(tail, wing, -size / 2)])]
  })
  const furniture = model.furniture.filter((item) => level.spec.id === item.level && !item.overhead)
    .map(({ poly }) => path('A-FURN', poly, true))
  const platforms = level.platforms.map(({ poly }) => path('A-AREA', poly, true))
  const roomEdges = level.rooms.map(({ poly }) => path('A-AREA', poly, true))
  const extents = bounds([
    ...level.walls.flatMap(({ frame }) => wallFootprint(frame)),
    ...level.rooms.flatMap(({ poly }) => poly),
    ...level.platforms.flatMap(({ poly }) => poly),
    ...stairs.flatMap((p) => p.kind === 'path' ? p.points : []),
  ])
  const dimensions = (level.spec.dimensions ?? []).filter(({ a, b, offset }) =>
    finitePoint(a) && finitePoint(b) && Number.isFinite(offset) && length(sub(b, a)) >= 0.001)
  const annotatedExtents = dimensions.length ? bounds([extents.min, extents.max, ...dimensions.flatMap(({ a, b, offset }) => {
    const axis = sub(b, a)
    const n: V2 = [axis[1], -axis[0]]
    return [a, b, add(a, n, offset / length(axis)), add(b, n, offset / length(axis))]
  })]) : extents
  return { extents, annotatedExtents, dimensions,
    shapes: [...platforms, ...furniture, ...stairs, ...walls, ...wallJunctions(level), ...openings], roomEdges }
}

// Projection onto the dimension axis keeps extension lines perpendicular and matches the displayed measure.
export function dimensionShapes({ a, b, offset, text }: PlanDimension, textSize: number, ticks: number): Primitive[] {
  const vector = sub(b, a), span = length(vector)
  if (span < 0.001) return []
  const u = add([0, 0], vector, 1 / span), n: V2 = [u[1], -u[0]]
  const p = add(a, n, offset), q = add(b, n, offset)
  const sign = Math.sign(offset) || 1
  const layer = 'A-ANNO-DIMS'
  const shapes = [path(layer, [add(p, u, -ticks), add(q, u, ticks)])]
  for (const [end, at] of [[a, p], [b, q]]) {
    if (offset) shapes.push(path(layer, [add(end, n, sign * ticks / 2), add(at, n, sign * ticks)]))
    shapes.push(path(layer, [add(add(at, u, -ticks / 2), n, ticks / 2), add(add(at, u, ticks / 2), n, -ticks / 2)]))
  }
  let angle = Math.atan2(u[1], u[0])
  if (angle < -Math.PI / 2 - 1e-6) angle += Math.PI
  if (angle >= Math.PI / 2 - 1e-6) angle -= Math.PI
  const up: V2 = [Math.sin(angle), -Math.cos(angle)]
  shapes.push({ kind: 'text', layer, at: add(mix(p, q, 0.5), up, textSize * 0.55), text: text ?? mm(span), size: textSize, anchor: 'middle', angle })
  return shapes
}

export function overallDimensions({ min, max }: ReturnType<typeof bounds>, gap: number): PlanDimension[] {
  return [
    { a: min, b: [max[0], min[1]], offset: gap },
    { a: min, b: [min[0], max[1]], offset: -gap },
  ]
}

export function arcAngle(start: V2, end: V2, center: V2) {
  const a = sub(start, center), b = sub(end, center)
  return Math.atan2(cross(a, b), a[0] * b[0] + a[1] * b[1])
}
