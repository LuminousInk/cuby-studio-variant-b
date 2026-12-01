import { pointInPoly } from '../builder/geo'
import type { V2 } from '../model/spec'
import { elevations } from './elevations'
import { add, areaText, bounds, cleanText, cross, length, mix, mm, sub, wallFootprint, wallPoint } from './geometry'
import type { ExportLevel, ExportModel } from './geometry'
import { arcAngle, dimensionShapes, doorType, layers, overallDimensions, planGeometry } from './plan'
import type { Primitive } from './plan'

export const SHEET_SIZE: V2 = [841, 594]
const ink = '#202c32', quiet = '#4c5c63', accent = '#265d62', rule = '#a5b1b1', pale = '#edf1ef', white = '#ffffff'

type Draw =
  | { kind: 'path'; points: V2[]; stroke?: string; width?: number; fill?: string; dash?: number[]; closed?: boolean }
  | { kind: 'arc'; center: V2; start: V2; end: V2; stroke: string; width: number }
  | { kind: 'text'; at: V2; value: string; size: number; fill: string; bold?: boolean; anchor?: 'start' | 'middle' | 'end'; angle?: number }

export interface Sheet { id: string; title: string; drawing: Draw[] }
type Mapper = (point: V2) => V2

class Canvas {
  drawing: Draw[] = []

  line(a: V2, b: V2, stroke = rule, width = 0.23, dash?: number[]) {
    this.drawing.push({ kind: 'path', points: [a, b], stroke, width, dash })
  }

  poly(points: V2[], fill?: string, stroke?: string, width = 0.23) {
    this.drawing.push({ kind: 'path', points, closed: true, fill, stroke, width })
  }

  box(x: number, y: number, w: number, h: number, fill?: string, stroke?: string) {
    this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, stroke)
  }

  text(at: V2, value: string, size: number, opts: Partial<Extract<Draw, { kind: 'text' }>> = {}) {
    this.drawing.push({ kind: 'text', at, value: cleanText(value), size, fill: ink, ...opts })
  }

  model(shape: Primitive, map: Mapper, paper: number) {
    const style = layers[shape.layer], stroke = style.color, width = style.width
    switch (shape.kind) {
      case 'path':
        this.drawing.push({ kind: 'path', points: shape.points.map(map), stroke, width, closed: shape.closed, fill: shape.filled ? stroke : undefined })
        break
      case 'arc':
        this.drawing.push({ kind: 'arc', center: map(shape.center), start: map(shape.start), end: map(shape.end), stroke, width })
        break
      case 'text':
        this.text(map(shape.at), shape.text, shape.size * paper, { fill: stroke, anchor: shape.anchor, angle: shape.angle })
        break
    }
  }
}

const roundedScales = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000]
const scaleFor = (least: number) => roundedScales.find((s) => s >= least - 1e-8) ?? Math.ceil(least / 1000) * 1000
const fitText = (value: string, max: number) => value.length > max ? value.slice(0, max - 1).trimEnd() + '…' : value
const title = (c: Canvas, model: ExportModel, id: string, name: string, scale: string) => {
  c.box(0, 0, ...SHEET_SIZE, white)
  c.box(12, 12, 817, 570, undefined, ink)
  c.text([24, 30], 'CUBY STUDIO', 5, { bold: true, fill: accent })
  c.text([817, 30], 'ARCHITECTURAL DRAWINGS', 3.5, { anchor: 'end', fill: quiet })
  c.line([24, 37], [817, 37], ink, 0.35)
  c.text([24, 55], fitText(name, 120), 10, { bold: true })
  c.line([12, 544], [829, 544], ink, 0.35)
  for (const x of [478, 620, 726, 780]) c.line([x, 544], [x, 582], rule)
  const fields = [
    [24, 'PROJECT', fitText(model.home.name, 80)],
    [490, 'DRAWING', fitText(name, 39)],
    [632, 'SCALE AT A1', scale],
    [736, 'ISSUED', model.date],
    [790, 'SHEET', id],
  ] as const
  for (const [x, label, value] of fields) {
    c.text([x, 557], label, 3.25, { fill: quiet })
    c.text([x, 572], value, x === 24 ? 6.8 : 5.0, { bold: true })
  }
}

function table(c: Canvas, x: number, y: number, columns: { label: string; w: number }[], rows: string[][], rowHeight = 9.2, font = 3.8) {
  const width = columns.reduce((sum, column) => sum + column.w, 0)
  c.box(x, y, width, rowHeight, accent)
  let left = x
  for (const { label, w } of columns) {
    c.text([left + 3, y + rowHeight * 0.68], label, font, { fill: white, bold: true })
    left += w
  }
  rows.forEach((row, i) => {
    const top = y + rowHeight * (i + 1)
    c.box(x, top, width, rowHeight, i % 2 === 0 ? pale : white)
    c.line([x, top + rowHeight], [x + width, top + rowHeight], rule, 0.14)
    let at = x
    columns.forEach(({ w }, j) => {
      c.text([at + 3, top + rowHeight * 0.68], fitText(row[j] ?? '', Math.floor((w - 6) / (font * 0.55))), font, { fill: ink })
      at += w
    })
  })
}

function bar(c: Canvas, x: number, y: number, paper: number) {
  const step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100].find((m) => m * paper >= 12) ?? Math.ceil(12 / paper)
  const w = paper * step
  for (let i = 0; i < 4; i++) {
    c.box(x + w * i, y, w, 2.3, i % 2 ? white : ink, ink)
    c.text([x + w * i, y + 7], String(step * i), 3.3, { anchor: 'middle', fill: quiet })
  }
  c.text([x + 4 * w, y + 7], String(step * 4) + ' m', 3.3, { anchor: 'middle', fill: quiet })
}

type Box = { left: number; right: number; top: number; bottom: number }
const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const labelBox = ([x, y]: V2, width: number, height: number): Box => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 })
const clear = (box: Box, used: Box[]) => !used.some((obstacle) => overlaps(box, obstacle))

function planSheet(model: ExportModel, level: ExportLevel, i: number): Sheet {
  const c = new Canvas(), id = 'A' + String(101 + i), name = level.spec.name + ' plan'
  const { extents: { min, max }, annotatedExtents, dimensions, shapes } = planGeometry(model, level)
  const structure = bounds(level.walls.flatMap(({ frame }) => wallFootprint(frame)))
  const span = sub(annotatedExtents.max, annotatedExtents.min)
  const scale = scaleFor(Math.max(span[0] * 1000 / 522, span[1] * 1000 / 382))
  const paper = 1000 / scale
  const centre = mix(annotatedExtents.min, annotatedExtents.max, 0.5)
  const drawingAt: V2 = [341 + (min[0] - centre[0]) * paper, 299 + (min[1] - centre[1]) * paper]
  const map: Mapper = ([x, z]) => [drawingAt[0] + (x - min[0]) * paper, drawingAt[1] + (z - min[1]) * paper]
  const unmap: Mapper = ([x, y]) => [min[0] + (x - drawingAt[0]) / paper, min[1] + (y - drawingAt[1]) / paper]
  title(c, model, id, name, '1:' + scale)
  c.text([24, 68], 'LEVEL ' + (level.spec.elevation >= 0 ? '+' : '') + level.spec.elevation.toFixed(2) + ' m  /  DIMENSIONS IN mm', 3.8, { fill: quiet })
  c.line([652, 75], [652, 521])
  c.text([670, 84], 'N', 5, { bold: true, anchor: 'middle' })
  c.poly([[670, 89], [665.5, 105], [670, 101], [674.5, 105]], accent)
  bar(c, 686, 94, paper)
  c.text([670, 130], 'Area summary', 6, { bold: true })
  const measured = level.rooms.filter((room) => room.spec.floorVisible !== false)
  const columns = [{ label: 'ROOM', w: 107 }, { label: 'AREA m²', w: 40 }]
  const grouped = new Map<string, number>()
  for (const room of measured) grouped.set(room.spec.kind, (grouped.get(room.spec.kind) ?? 0) + room.area)
  const rows = measured.length > 23 ? [...grouped].map(([kind, area]) => [doorCase(kind), areaText(area)])
    : measured.map((room) => [room.spec.name, areaText(room.area)])
  rows.push(['Scheduled total', areaText(measured.reduce((sum, room) => sum + room.area, 0))])
  table(c, 670, 138, columns, rows, 8.5, 3.6)
  if (!measured.length) c.text([670, 162], 'No rooms designated on this level.', 3.65, { fill: quiet })
  c.text([670, 365], 'Drawing key', 6, { bold: true })
  const keys = [
    ['Cut wall', layers['A-WALL'].color, 1.6], ['Door / swing', layers['A-DOOR'].color, 0.33],
    ['Window / glazing', layers['A-GLAZ'].color, 0.65], ['Furniture outline', layers['A-FURN'].color, 0.26],
  ] as const
  keys.forEach(([label, color, weight], index) => {
    const y = 378 + 8 * index
    c.line([670, y - 1.2], [683, y - 1.2], color, weight)
    c.text([688, y], label, 3.9, { fill: quiet })
  })
  c.text([670, 420], 'Room labels show clear spans in mm.', 3.8, { fill: quiet })
  c.text([670, 428], 'Areas follow the modeled room boundary.', 3.8, { fill: quiet })
  c.text([670, 436], 'Compact rooms are keyed to the schedule.', 3.8, { fill: quiet })
  c.text([670, 444], 'O tags identify open passages.', 3.8, { fill: quiet })

  const grid = [0.5, 1, 2, 5, 10, 20, 50, 100, 500].find((m) => m * paper >= 45) ?? Math.ceil(45 / paper)
  for (const axis of [0, 1] as const) {
    for (let value = Math.ceil(min[axis] / grid) * grid, mark = 0; value <= max[axis]; value += grid, mark++) {
      const a = map(axis === 0 ? [value, min[1]] : [min[0], value])
      const b = map(axis === 0 ? [value, max[1]] : [max[0], value])
      const at = add(b, axis === 0 ? [0, 1] : [1, 0], 10)
      c.line(a, at, '#b7c2c3', 0.18, [1.5, 1.5])
      c.box(at[0] - 3.3, at[1] - 3.3, 6.6, 6.6, white, rule)
      c.text([at[0], at[1] + 1.15], axis === 0 ? String(mark + 1) : String.fromCharCode(65 + mark), 3.2, { anchor: 'middle', fill: quiet })
    }
  }
  for (const shape of shapes) c.model(shape, map, paper)
  const overall = overallDimensions({ min, max }, 23 / paper)
  const envelope = overallDimensions(structure, 13 / paper)
  for (const [index, dim] of overall.entries()) {
    const wallDim = envelope[index]
    if (level.walls.length && Math.abs(length(sub(dim.a, dim.b)) - length(sub(wallDim.a, wallDim.b))) > 0.025) {
      // Stack the building and deck-to-deck dimensions without running extensions through the plan.
      wallDim.offset = dim.offset - Math.sign(dim.offset) * 10 / paper +
        (index === 0 ? wallDim.a[1] - dim.a[1] : dim.a[0] - wallDim.a[0])
      for (const shape of dimensionShapes(wallDim, 4.2 / paper, 2.3 / paper)) c.model(shape, map, paper)
    }
    for (const shape of dimensionShapes(dim, 4.7 / paper, 2.5 / paper)) c.model(shape, map, paper)
  }
  for (const dim of dimensions) {
    for (const shape of dimensionShapes(dim, 4.2 / paper, 2.3 / paper)) c.model(shape, map, paper)
  }
  const occupied: Box[] = []
  const roomLabel = (at: V2, value: string, size: number, bold = false, fill = ink) =>
    c.text(at, value, size, { bold, anchor: 'middle', fill })
  for (const room of [...level.rooms].sort((a, b) => a.area - b.area)) {
    const dimensions = room.dimensions.map(([a, b]) => mm(length(sub(b, a)))).join(' × ')
    const area = areaText(room.area) + ' m²'
    const name = fitText(room.spec.name, 40)
    const words = name.split(' ')
    const middle = Math.ceil(words.length / 2)
    const names = words.length > 1 && name.length > 12 ? [words.slice(0, middle).join(' '), words.slice(middle).join(' ')] : [name]
    const candidates = room.positions.map(map)
    const place = (width: number, height: number) => candidates.map((p) => ({ p, box: labelBox(p, width, height) })).find(({ box }) =>
      clear(box, occupied) && [[box.left, box.top], [box.left, box.bottom], [box.right, box.top], [box.right, box.bottom]]
        .every((point) => pointInPoly(...unmap(point as V2), room.poly)))
    const layouts = [[name], ...(names.length > 1 ? [names] : [])]
    const label = layouts.flatMap((lines) => {
      const result = place(Math.max(...lines.map((line) => line.length * 2.3), dimensions.length * 1.65) + 4, 10 + 4.5 * lines.length)
      return result ? [{ ...result, lines }] : []
    })[0]
    if (label) {
      const { p, box, lines } = label
      occupied.push(box)
      c.box(box.left, box.top, box.right - box.left, box.bottom - box.top, white)
      lines.forEach((line, i) => roomLabel([p[0], box.top + 4.1 + i * 4.4], line, 4.2, true))
      roomLabel([p[0], box.bottom - 4.7], area, 3.35, false, quiet)
      roomLabel([p[0], box.bottom - 0.9], dimensions, 3.25, false, quiet)
    } else {
      const tag = place(16, 7.5)
      if (tag) {
        occupied.push(tag.box)
        c.box(tag.box.left, tag.box.top, 16, 7.5, white, rule)
        roomLabel(add(tag.p, [0, 1.25]), room.tag, 3.3, true, accent)
      }
    }
  }
  const cutWalls = shapes.flatMap((p) => p.kind === 'path' && p.layer === 'A-WALL' ? [p.points.map(map)] : [])
  for (const { frame, openings } of level.walls) for (const op of openings) {
    const mid = wallPoint(frame, (op.start + op.end) / 2)
    const at = map(mid), preferred = frame.wall.outside === 'right' ? -1 : 1
    const candidates = [preferred, -preferred].flatMap((side) => [4.8, 8.5, 12].flatMap((d) => [0, 5, -5].map((slide) =>
      add(add(at, frame.nl, side * (frame.t * paper / 2 + d)), frame.dir, slide))))
    const place = candidates.find((p) => {
      const box = labelBox(p, 9.5, 5.5)
      return clear(box, occupied) && ![[box.left, box.top], p, [box.right, box.bottom]].some((q) => cutWalls.some((poly) => pointInPoly(q[0], q[1], poly)))
    })
    if (!place) continue
    const box = labelBox(place, 9.5, 5.5)
    occupied.push(box)
    if (length(sub(place, at)) > frame.t * paper / 2 + 7) c.line(mix(at, place, 0.38), place, rule, 0.16)
    c.box(box.left, box.top, 9.5, 5.5, white)
    roomLabel(add(place, [0, 1.05]), op.tag, 3.0, true, accent)
  }
  return { id, title: name, drawing: c.drawing }
}

const doorCase = (value: string) => value[0].toUpperCase() + value.slice(1)

function schedules(model: ExportModel): Sheet[] {
  const rooms = model.levels.flatMap(({ rooms, spec }) => rooms.map((r) => [
    r.tag, r.spec.name, spec.name, r.dimensions.map(([a, b]) => mm(length(sub(b, a)))).join(' × '),
    areaText(r.area), r.floor, r.walls, r.ceiling,
  ]))
  const openings = model.levels.flatMap(({ spec, walls }) => walls.flatMap(({ openings, frame }) => openings.map(({ spec: op, tag }) => ({
    row: [tag, spec.name, doorType[op.kind], mm(op.width), mm(op.head - op.sill), mm(op.sill),
      op.kind === 'opening' ? '—' : doorCase(op.frame ?? model.home.finishes.frames),
      op.kind === 'door' ? (op.hinge === 'end' ? 'End' : 'Start') + ' / ' + (op.swing === 'out' ? 'out' : 'in') : '—',
      (frame.wall.outside && !op.interior ? 'Exterior' : 'Interior') + (op.glazed ? ' / glazed' : ''), frame.wall.id],
    window: op.kind === 'window',
  }))))
  const blocks = [
    { name: 'Doors and passages', rows: openings.filter((o) => !o.window).map((o) => o.row),
      columns: [{ label: 'MARK', w: 51 }, { label: 'LEVEL', w: 130 }, { label: 'TYPE', w: 113 }, { label: 'W mm', w: 54 },
        { label: 'H mm', w: 54 }, { label: 'SILL mm', w: 60 }, { label: 'FRAME', w: 76 }, { label: 'HINGE / SWING', w: 91 },
        { label: 'LOCATION', w: 87 }, { label: 'WALL ID', w: 77 }] },
    { name: 'Windows', rows: openings.filter((o) => o.window).map((o) => o.row.filter((_, i) => i !== 7)),
      columns: [{ label: 'MARK', w: 51 }, { label: 'LEVEL', w: 130 }, { label: 'TYPE', w: 113 }, { label: 'W mm', w: 54 },
        { label: 'H mm', w: 54 }, { label: 'SILL mm', w: 60 }, { label: 'FRAME', w: 76 }, { label: 'LOCATION', w: 105 }, { label: 'WALL ID', w: 150 }] },
    { name: 'Rooms', rows: rooms,
      columns: [{ label: 'MARK', w: 51 }, { label: 'ROOM', w: 142 }, { label: 'LEVEL', w: 120 }, { label: 'CLEAR SPANS mm', w: 103 },
        { label: 'AREA m²', w: 61 }, { label: 'FLOOR', w: 90 }, { label: 'WALL FINISH', w: 124 }, { label: 'CEILING', w: 102 }] },
  ]
  const result: Sheet[] = []
  let c: Canvas, y: number
  const page = () => {
    const id = 'A' + (601 + result.length)
    c = new Canvas()
    y = 79
    title(c, model, id, result.length ? 'Schedules continued' : 'Schedules', 'NTS')
    c.text([24, 67], 'OPENING SIZES ARE NOMINAL. ROOM AREAS FOLLOW MODELED BOUNDARIES.', 3.7, { fill: quiet })
    result.push({ id, title: 'Schedules', drawing: c.drawing })
  }
  page()
  for (const block of blocks) {
    let row = 0
    do {
      if (y! > 490) page()
      const height = 8.4, capacity = Math.floor((524 - y! - 10) / height) - 1
      const next = block.rows.slice(row, row + capacity)
      c!.text([24, y!], block.name + (row ? ' continued' : ''), 6, { bold: true })
      table(c!, 24, y! + 5, block.columns, next.length ? next : [['—', 'None scheduled']], height, 3.8)
      y! += 14 + (Math.max(1, next.length) + 1) * height
      row += next.length
    } while (row < block.rows.length)
  }
  return result
}

const surfaceColors = { wall: '#e8e9e5', roof: '#d8deda', glass: '#deecee', door: '#d7d7ce', base: '#e5e7e3' }
function elevationColor(kind: keyof typeof surfaceColors, material: string) {
  if (kind !== 'wall') return surfaceColors[kind]
  if (/cedar|oak|pine|timber|ipe/i.test(material)) return '#eee6d9'
  if (/metal|steel|seam|galvalume|ribbed/i.test(material)) return '#d9e0e2'
  if (/stucco|plaster|limewash/i.test(material)) return '#f0ede4'
  return surfaceColors.wall
}

function elevationSheet(model: ExportModel): Sheet {
  const c = new Canvas(), id = 'A201', name = 'Exterior elevations', views = elevations(model)
  const top = Math.min(...views.map((v) => v.bounds.min[1]), 0)
  const bottom = Math.max(...views.map((v) => v.bounds.max[1]), 0)
  const width = Math.max(...views.map((v) => v.bounds.max[0] - v.bounds.min[0]))
  const scale = scaleFor(Math.max(width * 1000 / 317, (bottom - top) * 1000 / 131))
  const paper = 1000 / scale
  title(c, model, id, name, '1:' + scale)
  c.text([24, 68], 'ORTHOGRAPHIC VIEWS  /  LEVEL HEIGHTS RELATIVE TO MODEL DATUM', 3.7, { fill: quiet })
  c.line([420.5, 78], [420.5, 511])
  c.line([24, 294], [817, 294])
  views.forEach((view, i) => {
    const x = 24 + (i % 2) * 404, y = 84 + Math.floor(i / 2) * 218
    const center = (view.bounds.min[0] + view.bounds.max[0]) / 2
    const map: Mapper = ([u, v]) => [x + 164 + (u - center) * paper, y + 30 + (v - top) * paper]
    c.text([x, y + 6], view.name + ' elevation', 6, { bold: true })
    const grade = map([0, 0])[1]
    c.line([x + 2, grade], [x + 329, grade], '#657276', 0.34)
    for (const { triangle, kind, material } of view.surfaces) {
      c.poly(triangle.points.map(({ p }) => map(p)), elevationColor(kind, material))
    }
    for (const [a, b] of view.segments) c.line(map(a), map(b), ink, 0.30)
    const occupied: number[] = []
    for (const { spec } of [...model.levels].reverse()) {
      const actual = map([0, -spec.elevation])[1]
      let at = actual
      while (occupied.some((other) => Math.abs(at - other) < 5)) at += 5
      occupied.push(at)
      c.line([x + 329, actual], [x + 341, actual], rule, 0.24, [1, 0.8])
      c.line([x + 341, actual], [x + 347, at], rule)
      c.text([x + 350, at + 1.1], (spec.elevation >= 0 ? '+' : '') + spec.elevation.toFixed(2) + ' m', 3.35, { fill: quiet })
    }
    c.text([x + 2, grade + 5], '0.00 datum', 3.25, { fill: quiet })
    const materials = new Map<string, string>()
    for (const { triangle, kind, material } of view.surfaces) {
      if ((kind !== 'wall' && kind !== 'roof') || material === 'Interior wall') continue
      const [a, b, d] = triangle.points
      const middle: V2 = [(a.p[0] + b.p[0] + d.p[0]) / 3, (a.p[1] + b.p[1] + d.p[1]) / 3]
      const visible = !view.surfaces.some(({ triangle: other }) => {
        if (other === triangle || other.depth(middle) < triangle.depth(middle) + 0.002) return false
        return other.points.every(({ p }, j) => cross(sub(other.points[(j + 1) % 3].p, p), sub(middle, p)) >= 0)
      })
      if (visible) materials.set(material, elevationColor(kind, material))
    }
    const annotationY = Math.max(y + 133, map([0, bottom])[1] + 15)
    const materialLabels = [...materials].slice(0, 12)
    materialLabels.forEach(([label, color], i) => {
      const left = x + 2 + (i % 3) * 125, top = annotationY + Math.floor(i / 3) * 6
      c.box(left, top - 3.4, 4.5, 4.1, color, rule)
      c.text([left + 7, top], fitText(label, 50), 3.7, { fill: quiet })
    })
  })
  bar(c, 31, 524, paper)
  return { id, title: name, drawing: c.drawing }
}

export function drawingSet(model: ExportModel): Sheet[] {
  return [...model.levels.map((level, i) => planSheet(model, level, i)), elevationSheet(model), ...schedules(model)]
}

const number = (n: number) => String(Number(n.toFixed(4)))
const coord = (p: V2) => p.map(number).join(' ')
const xml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!)

export function writeSvg(sheet: Sheet) {
  const [w, h] = SHEET_SIZE
  const data = sheet.drawing.map((draw) => {
    switch (draw.kind) {
      case 'text': {
        const [x, y] = draw.at.map(number)
        const rotation = draw.angle ? ' transform="rotate(' + number(draw.angle * 180 / Math.PI) + ' ' + x + ' ' + y + ')"' : ''
        return '<text x="' + x + '" y="' + y + '" fill="' + draw.fill + '" font-size="' + draw.size +
          '" text-anchor="' + (draw.anchor ?? 'start') + '" font-weight="' + (draw.bold ? '700' : '400') + '"' + rotation + '>' + xml(draw.value) + '</text>'
      }
      case 'arc': {
        const radius = number(length(sub(draw.start, draw.center)))
        const sweep = arcAngle(draw.start, draw.end, draw.center) > 0 ? 1 : 0
        return '<path d="M ' + coord(draw.start) + ' A ' + radius + ' ' + radius + ' 0 0 ' + sweep + ' ' + coord(draw.end) +
          '" fill="none" stroke="' + draw.stroke + '" stroke-width="' + draw.width + '"/>'
      }
      case 'path': {
        const tag = draw.closed ? 'polygon' : 'polyline'
        return '<' + tag + ' points="' + draw.points.map(coord).join(' ') + '" fill="' + (draw.fill ?? 'none') + '" stroke="' +
          (draw.stroke ?? 'none') + '" stroke-width="' + (draw.width ?? 0.23) + '"' + (draw.dash ? ' stroke-dasharray="' + draw.dash.join(' ') + '"' : '') + '/>'
      }
    }
  })
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + 'mm" height="' + h +
    'mm" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-labelledby="title" font-family="Arial, sans-serif" stroke-linejoin="round">',
  '<title id="title">' + xml(sheet.id + ' ' + sheet.title) + '</title>', ...data, '</svg>'].join('\n')
}

export async function writePdf(sheets: Sheet[], name: string, date?: string) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: SHEET_SIZE, compress: true, precision: 4 })
  pdf.setProperties({ title: name + ' – Architectural drawings', author: 'Cuby Studio', creator: 'Cuby Studio' })
  if (date) pdf.setCreationDate(new Date(date + 'T00:00:00Z'))
  pdf.setLineJoin('round')
  pdf.setLineCap('round')
  for (const [i, sheet] of sheets.entries()) {
    if (i) pdf.addPage(SHEET_SIZE, 'landscape')
    for (const draw of sheet.drawing) {
      if (draw.kind === 'text') {
        pdf.setFont('helvetica', draw.bold ? 'bold' : 'normal')
        pdf.setFontSize(draw.size * 72 / 25.4)
        pdf.setTextColor(draw.fill)
        const value = draw.value.replace(/…/g, '...').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\xa0-\xff\u2013\u2014]/gu, '?')
        pdf.text(value, ...draw.at, { align: draw.anchor === 'middle' ? 'center' : draw.anchor === 'end' ? 'right' : 'left',
          angle: draw.angle ? -draw.angle * 180 / Math.PI : 0 })
      } else if (draw.kind === 'arc') {
        const u = sub(draw.start, draw.center), v = sub(draw.end, draw.center)
        const k = 4 / 3 * Math.tan(arcAngle(draw.start, draw.end, draw.center) / 4)
        const a = add(draw.start, [-u[1], u[0]], k), b = add(draw.end, [-v[1], v[0]], -k)
        pdf.setDrawColor(draw.stroke).setLineWidth(draw.width)
        pdf.moveTo(...draw.start).curveTo(...a, ...b, ...draw.end).stroke()
      } else {
        if (draw.stroke) pdf.setDrawColor(draw.stroke).setLineWidth(draw.width ?? 0.23)
        if (draw.fill) pdf.setFillColor(draw.fill)
        if (draw.dash) pdf.setLineDashPattern(draw.dash, 0)
        pdf.moveTo(...draw.points[0])
        for (const p of draw.points.slice(1)) pdf.lineTo(...p)
        if (draw.closed) pdf.close()
        if (draw.fill && draw.stroke) pdf.fillStroke()
        else if (draw.fill) pdf.fill()
        else pdf.stroke()
        if (draw.dash) pdf.setLineDashPattern([], 0)
      }
    }
  }
  return pdf.output('arraybuffer')
}
