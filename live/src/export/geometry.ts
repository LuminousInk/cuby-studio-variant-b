import { centroid, pointInPoly, signedArea } from '../builder/geo'
import { normalizeLevel } from '../builder/normalize'
import { roofPlanes } from '../builder/roofs'
import { roomCeilingAt } from '../builder/rooms'
import { wallFrames } from '../builder/walls'
import type { WallFrame } from '../builder/walls'
import { footprintOf } from '../editor/footprints'
import { authoredRef, authoredStyle, authoredZone, exteriorStyle, exteriorZones, wallKey } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import { doorSwing, rect } from '../model/lint'
import type { ItemBounds } from '../model/lint'
import type { FurnitureItem, HomeSpec, OpeningSpec, RoofSpec, V2, V3 } from '../model/spec'
import { resolveWallFinish, wallFinish, wallRoomKey } from '../model/wallFinish'
import type { WallPaint } from '../model/wallFinish'
import { finitePoint, hasExportWalls, validWall } from './availability'

export interface ExportOptions {
  exterior?: ExteriorDesign
  paint?: WallPaint
  date?: Date
  floorFinishes?: { wood: string; tile: string }
  measure?: (item: FurnitureItem) => ItemBounds
  ground?: (x: number, z: number) => number
}

export const EPS = 1e-5
export const add = (a: V2, b: V2, t = 1): V2 => [a[0] + b[0] * t, a[1] + b[1] * t]
export const sub = (a: V2, b: V2): V2 => add(a, b, -1)
export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1]
export const cross = (a: V2, b: V2) => a[0] * b[1] - a[1] * b[0]
export const length = (v: V2) => Math.hypot(...v)
export const mix = (a: V2, b: V2, t: number) => add(a, sub(b, a), t)
export const clamp = (t: number, low: number, high: number) => Math.max(low, Math.min(t, high))
export const words = (value: string) => value.replace(/^model:/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase())
export const mm = (m: number) => String(Math.round(m * 1000))
export const areaText = (area: number) => area.toFixed(1)
export const cleanText = (value: string) => value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()

export function bounds(points: V2[]) {
  const min: V2 = [Infinity, Infinity], max: V2 = [-Infinity, -Infinity]
  for (const [x, y] of points) {
    min[0] = Math.min(min[0], x)
    min[1] = Math.min(min[1], y)
    max[0] = Math.max(max[0], x)
    max[1] = Math.max(max[1], y)
  }
  return points.length ? { min, max } : { min: [0, 0] as V2, max: [0, 0] as V2 }
}

export function wallPoint(frame: WallFrame, s: number, offset = 0): V2 {
  return add(add(frame.a, frame.dir, s), frame.nl, offset)
}

export function wallFootprint(frame: WallFrame, start = 0, end = frame.len): V2[] {
  const half = frame.t / 2
  return [
    start <= EPS ? frame.left[0] : wallPoint(frame, start, half),
    end >= frame.len - EPS ? frame.left[1] : wallPoint(frame, end, half),
    end >= frame.len - EPS ? frame.right[1] : wallPoint(frame, end, -half),
    start <= EPS ? frame.right[0] : wallPoint(frame, start, -half),
  ]
}

export interface Opening {
  spec: OpeningSpec
  tag: string
  start: number
  end: number
}

export interface ExportWall {
  frame: WallFrame
  material: string
  openings: Opening[]
}

export function openingLeaf(frame: WallFrame, opening: Opening) {
  const { wall: w, a, b, len, dir: u, nl: n, t } = frame
  const o = opening.spec
  const side = (w.outside === 'right' ? 1 : -1) * (o.swing === 'out' ? -1 : 1)
  const sweep = doorSwing({
    X: { w, a, b, len, u, n, t, band: wallFootprint(frame) }, o, side,
    kind: 'door', indoor: false, room: undefined, depth: 0, full: [], lanes: null,
  })
  if (!sweep) return
  const [hinge, closed] = sweep, open = sweep[sweep.length - 1]
  return { hinge, closed, open }
}

export function wallRuns({ frame, openings }: ExportWall) {
  let start = 0
  const runs: [number, number][] = []
  for (const op of openings) {
    if (op.start - start > EPS) runs.push([start, op.start])
    start = Math.max(start, op.end)
  }
  if (frame.len - start > EPS) runs.push([start, frame.len])
  return runs
}

/** Interior point and longitudinal/transverse spans through that point. This also handles concave rooms. */
function roomMeasure(poly: V2[], walls: ExportWall[]) {
  const { min, max } = bounds(poly)
  const span = (p: V2, axis: 0 | 1) => {
    const other = axis === 0 ? 1 : 0
    let lo = -Infinity, hi = Infinity
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      if ((a[other] > p[other]) === (b[other] > p[other])) continue
      const at = mix(a, b, (p[other] - a[other]) / (b[other] - a[other]))[axis]
      if (at <= p[axis]) lo = Math.max(lo, at)
      else hi = Math.min(hi, at)
    }
    return [lo, hi] as const
  }
  const center = centroid(poly)
  const candidates = [center]
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    candidates.push([min[0] + (max[0] - min[0]) * i / 12, min[1] + (max[1] - min[1]) * j / 12])
  }
  const positions = candidates.filter(([x, z]) => pointInPoly(x, z, poly)).map((p) => {
    const x = span(p, 0), z = span(p, 1)
    const margin = Math.min(p[0] - x[0], x[1] - p[0], p[1] - z[0], z[1] - p[1])
    return { p, margin }
  }).sort((a, b) => b.margin - a.margin)
  const p = positions[0]?.p ?? center
  const dimension = (axis: 0 | 1): [V2, V2] => {
    const [lo, hi] = span(p, axis)
    const other = axis === 0 ? 1 : 0
    const endpoint = (at: number, side: number): V2 => {
      const q: V2 = [...p]
      q[axis] = Number.isFinite(at) ? at : p[axis]
      let inset = 0
      for (const { frame: f } of walls) {
        const local = sub(q, f.a), along = dot(local, f.dir)
        if (Math.abs(dot(local, f.nl)) > 0.025 || along < -0.025 || along > f.len + 0.025) continue
        const component = Math.abs(f.nl[axis])
        if (component > 0.25) inset = Math.max(inset, f.t / (2 * component))
      }
      q[axis] += side * Math.min(inset, Math.abs(q[axis] - p[axis]))
      q[other] = p[other]
      return q
    }
    return [endpoint(lo, 1), endpoint(hi, -1)]
  }
  return { center: p, positions: positions.map(({ p }) => p), dimensions: [dimension(0), dimension(1)] as const }
}

/** Find bounded faces of a wall graph when the editor has only wall strokes. */
function enclosedFloors(frames: WallFrame[]): V2[][] {
  const graph = new Map<string, { id: string; angle: number }[]>()
  const corners = new Map<string, V2>()
  const connect = (a: string, b: string, p: V2, q: V2) => {
    corners.set(a, p)
    const links = graph.get(a) ?? []
    if (!links.some(({ id }) => id === b)) links.push({ id: b, angle: Math.atan2(q[1] - p[1], q[0] - p[0]) })
    graph.set(a, links)
  }
  for (const { wall, a, b } of frames) {
    connect(wall.a, wall.b, a, b)
    connect(wall.b, wall.a, b, a)
  }
  for (const links of graph.values()) links.sort((a, b) => a.angle - b.angle)
  const visited = new Set<string>(), floors: V2[][] = []
  const edge = (a: string, b: string) => JSON.stringify([a, b])
  for (const [a, links] of graph) for (const { id: b } of links) {
    const path: string[] = []
    let from = a, to = b
    while (!visited.has(edge(from, to))) {
      visited.add(edge(from, to))
      path.push(from)
      const next = graph.get(to)!
      const previous = next.findIndex(({ id }) => id === from)
      ;[from, to] = [to, next[(previous + next.length - 1) % next.length].id]
    }
    const poly = path.map((id) => corners.get(id)!)
    if (from === a && to === b && new Set(path).size === path.length && signedArea(poly) > EPS) floors.push(poly)
  }
  return floors
}

function roofParts(roof: RoofSpec) {
  return roofPlanes(roof).flatMap((p) => {
    if (p.span < EPS) return []
    const slope = (p.hi - p.lo) / p.span
    const depth = (roof.thickness ?? 0.28) * Math.hypot(1, slope)
    const low = -p.ohHigh, high = p.span + p.ohLow, left = p.c0 - p.ohC0, right = p.c1 + p.ohC1
    const xy: V2[] = [[left, low], [right, low], [right, high], [left, high]]
    const bottom = xy.map(([c, t]): V3 => {
      const [x, z] = add(add(p.origin, p.c, c), p.t, t)
      return [x, p.hi - slope * t, z]
    })
    return [{ bottom, depth }]
  })
}

function fallbackBounds(item: FurnitureItem): ItemBounds {
  const [w, d] = footprintOf(item.type, item.p)
  const [width, height, depth] = item.imported?.size ?? [w, Number(item.p?.h ?? 0.8), d]
  return { min: [-width / 2, 0, -depth / 2], max: [width / 2, height, depth / 2] }
}

export function makeExportModel(home: HomeSpec, options: ExportOptions = {}) {
  if (!hasExportWalls(home)) throw new Error('Add a wall to export this home.')
  const [primary] = exteriorZones(home)
  const source = [...home.levels].sort((a, b) => a.elevation - b.elevation)
  const ground = options.ground ?? (() => 0)
  const counters = { D: 0, W: 0, O: 0 }
  const levels = source.map((authored, index) => {
    const level = normalizeLevel({ ...authored, walls: authored.walls.filter((wall) => validWall(authored, wall)) })
    const above = source.find((other) => other.elevation > level.elevation)
    const walls = wallFrames(level, home.roofs, above).map((frame): ExportWall => {
      const { wall, len } = frame
      const zone = wall.cladding ?? 'siding'
      const design = options.exterior
      const ref = design?.walls?.[wallKey(level.id, wall.id)] ?? design?.[zone === primary ? 'primary' : 'secondary'] ?? authoredRef(zone)
      const resolved = exteriorStyle(authoredZone(ref) ? authoredStyle(authoredZone(ref)!, home.finishes) : ref)
      const material = frame.exterior
        ? resolved ? resolved.style.name + ' / ' + resolved.tone.name : words(zone)
        : 'Interior partition'
      const openings = (wall.openings ?? []).flatMap((spec): Opening[] => {
        if (![spec.at, spec.width, spec.sill, spec.head].every(Number.isFinite) || spec.head - spec.sill < EPS) return []
        const start = Math.max(0, spec.at - spec.width / 2), end = Math.min(len, spec.at + spec.width / 2)
        if (end - start < EPS) return []
        const family = spec.kind === 'window' ? 'W' : spec.kind === 'opening' ? 'O' : 'D'
        return [{ spec, start, end, tag: family + String(++counters[family]).padStart(2, '0') }]
      }).sort((a, b) => a.start - b.start)
      return { frame, openings, material }
    })
    const rooms = level.rooms.flatMap((room, i) => {
      const poly = room.poly.map((id) => level.corners[id])
      if (poly.length < 3 || !poly.every(finitePoint)) return []
      const area = Math.abs(signedArea(poly))
      if (area < EPS) return []
      const key = wallRoomKey(level.id, room.id), paint = options.paint
      const wallFinishes = new Set<number>([paint?.rooms[key] ?? 0])
      if (paint) for (const { frame: f } of walls) for (const face of ['left', 'right'] as const) {
        const side = face === 'left' ? 1 : -1
        if (f.wall.outside === face && f.wall.claddingFrom === undefined) continue
        if ([0.15, 0.5, 0.85].some((u) => pointInPoly(...wallPoint(f, u * f.len, side * (f.t / 2 + 0.035)), poly))) {
          wallFinishes.add(resolveWallFinish(paint, { id: JSON.stringify([level.id, f.wall.id, face]), room: key }))
        }
      }
      const floorZone = room.floor ?? (room.kind === 'bath' ? 'tile' : room.kind === 'garage' ? 'concrete' : 'wood')
      const floor = floorZone === 'wood' || floorZone === 'tile' ? options.floorFinishes?.[floorZone] ?? words(floorZone) : words(floorZone)
      return [{
        spec: room, poly, area, tag: 'R' + (index + 1) + '.' + String(i + 1).padStart(2, '0'), ...roomMeasure(poly, walls),
        floor: room.floorVisible === false ? 'Open to below' : floor,
        walls: [...wallFinishes].map((id) => wallFinish(id).label).join(' / '),
        ceiling: room.ceiling === 'open' ? 'Open' : (room.ceiling === 'vault' ? 'Vaulted' : 'Flat') + (room.ceilingFinish ? ' / wood' : ' / plaster'),
      }]
    })
    const platforms = (home.platforms ?? []).filter((p) => (p.level ?? source[0].id) === level.id
      && p.poly.length > 2 && p.poly.every(finitePoint) && Math.abs(signedArea(p.poly)) > EPS)
    const stairs = (level.stairs ?? []).filter((s) => finitePoint(s.from) && finitePoint(s.to) && length(sub(s.to, s.from)) > EPS
      && s.width > EPS && !!above).map((s) => ({ ...s, bottom: level.elevation, top: above!.elevation, exterior: false }))
    const outsideStairs = platforms.flatMap((p) => (p.stairs ?? []).flatMap((s, i) => {
      const bottom = ground(...s.to)
      return length(sub(s.to, s.from)) > EPS && s.width > EPS && p.top - bottom >= 0.05
        ? [{ ...s, id: p.id + '-stair-' + (i + 1), from: s.to, to: s.from, bottom, top: p.top, exterior: true }]
        : []
    }))
    return { spec: level, walls, rooms, platforms, stairs: [...stairs, ...outsideStairs],
      floors: rooms.length ? rooms.filter((room) => room.spec.floorVisible !== false).map((room) => room.poly)
        : enclosedFloors(walls.map(({ frame }) => frame)),
    }
  })
  const furniture = (home.furniture ?? []).flatMap((item) => {
    if (!finitePoint([item.x, item.z])) return []
    const contains = (poly: V2[]) => pointInPoly(item.x, item.z, poly)
    const level = levels.find(({ spec }) => spec.id === item.level)
      ?? [...levels].reverse().find((l) => l.rooms.some((r) => contains(r.poly)) || l.platforms.some((p) => contains(p.poly))) ?? levels[0]
    const box = options.measure?.(item) ?? fallbackBounds(item)
    if (![...box.min, ...box.max].every(Number.isFinite)) return []
    const room = level.rooms.find((r) => contains(r.poly))
    const platforms = level.platforms.filter((p) => contains(p.poly))
    const base = typeof item.y === 'number' ? item.y : item.y === 'ceiling'
      ? room ? roomCeilingAt(level.spec, room.spec, home.roofs, item.x, item.z) : level.spec.elevation + level.spec.ceiling
      : room ? level.spec.elevation : platforms.length ? Math.max(...platforms.map((p) => p.top))
        : item.level ? level.spec.elevation : options.ground?.(item.x, item.z) ?? level.spec.elevation
    return [{
      level: level.spec.id, name: item.imported?.name ?? words(item.type), id: item.id, poly: rect(item, box),
      bottom: base + box.min[1], height: Math.max(0.01, box.max[1] - box.min[1]),
      overhead: item.y === 'ceiling' || base + box.min[1] > level.spec.elevation + 1.6,
    }]
  })
  const roofs = home.roofs.map((roof) => ({
    spec: roof, parts: roofParts(roof),
    material: roof.kind === 'flat' ? roof.flatSurface === 'gravel' ? 'Gravel roof' : 'Welded membrane' : words(home.finishes.roof) + ' metal roof',
  }))
  return { home, levels, furniture, roofs, date: (options.date ?? new Date()).toISOString().slice(0, 10), ground }
}

export type ExportModel = ReturnType<typeof makeExportModel>
export type ExportLevel = ExportModel['levels'][number]
export type ExportStair = ExportLevel['stairs'][number]

export function stairRun(stair: ExportStair) {
  const direction = sub(stair.to, stair.from)
  const run = length(direction)
  const across: V2 = [direction[1] / run * stair.width / 2, -direction[0] / run * stair.width / 2]
  const risers = Math.max(1, Math.round((stair.top - stair.bottom) / 0.175))
  const at = (step: number, side: number) => add(mix(stair.from, stair.to, step / risers), across, side)
  return { risers, at }
}
