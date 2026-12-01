import { pointInPoly } from '../builder/geo'
import type { V2 } from '../model/spec'
import { add, bounds, cleanText, length, mm, sub, wallFootprint, wallPoint } from './geometry'
import type { ExportModel } from './geometry'
import { arcAngle, dimensionShapes, layers, overallDimensions, planGeometry } from './plan'
import type { Layer, Primitive } from './plan'

type Value = string | number
const numeric = (n: number) => Number(n.toFixed(4))
const dxfText = (value: string) => cleanText(value).replace(/[^\x20-\x7e]/g, (ch) =>
  '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'))

function segmentHitsLabel(a: V2, b: V2, [x, z]: V2, halfWidth: number) {
  const low = [x - halfWidth, z - 0.29], high = [x + halfWidth, z + 0.37]
  let entry = 0, exit = 1
  for (const axis of [0, 1]) {
    const span = b[axis] - a[axis]
    if (Math.abs(span) < 1e-7) {
      if (a[axis] < low[axis] || a[axis] > high[axis]) return false
      continue
    }
    const first = (low[axis] - a[axis]) / span, last = (high[axis] - a[axis]) / span
    entry = Math.max(entry, Math.min(first, last))
    exit = Math.min(exit, Math.max(first, last))
    if (entry > exit) return false
  }
  return true
}

function annotationEdges(shapes: Primitive[]) {
  return shapes.flatMap((shape): [V2, V2][] => {
    if (shape.kind === 'text') return []
    if (shape.kind === 'arc') {
      const radius = length(sub(shape.start, shape.center)), angle = arcAngle(shape.start, shape.end, shape.center)
      const [x, z] = sub(shape.start, shape.center), start = Math.atan2(z, x)
      const point = (i: number): V2 => {
        const a = start + i * angle / 12
        return add(shape.center, [Math.cos(a), Math.sin(a)], radius)
      }
      return Array.from({ length: 12 }, (_, i) => [point(i), point(i + 1)])
    }
    const p = shape.closed ? [...shape.points, shape.points[0]] : shape.points
    return p.slice(1).map((b, i) => [p[i], b])
  })
}

/** ASCII AutoCAD 2010 model space. Draw at 1:1 in millimetres, with +Y north. */
export function writeDxf(model: ExportModel) {
  const lines: Value[] = []
  const put = (...pairs: Value[]) => lines.push(...pairs)
  const section = (name: string) => put(0, 'SECTION', 2, name)
  const xyz = (p: V2, code = 10) => put(code, numeric(p[0]), code + 10, numeric(p[1]), code + 20, 0)
  let handle = 32
  const nextHandle = () => (handle++).toString(16).toUpperCase()
  const owner = '1F'
  const entity = (name: string, layer: Layer, subclass: string) =>
    put(0, name, 5, nextHandle(), 330, owner, 100, 'AcDbEntity', 8, layer, 100, subclass)

  section('HEADER')
  put(9, '$ACADVER', 1, 'AC1024', 9, '$INSUNITS', 70, 4, 9, '$MEASUREMENT', 70, 1,
    9, '$LUNITS', 70, 2, 9, '$LUPREC', 70, 0, 9, '$DWGCODEPAGE', 3, 'ANSI_1252',
    9, '$HANDSEED', 5, '')
  const handseed = lines.length - 1
  put(0, 'ENDSEC')
  section('TABLES')
  put(0, 'TABLE', 2, 'LTYPE', 5, '10', 100, 'AcDbSymbolTable', 70, 1,
    0, 'LTYPE', 5, '11', 330, '10', 100, 'AcDbSymbolTableRecord', 100, 'AcDbLinetypeTableRecord',
    2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB')
  put(0, 'TABLE', 2, 'LAYER', 5, '12', 100, 'AcDbSymbolTable', 70, Object.keys(layers).length + 1)
  const layerRow = (name: string, color: number, width: number) =>
    put(0, 'LAYER', 5, nextHandle(), 330, '12', 100, 'AcDbSymbolTableRecord', 100, 'AcDbLayerTableRecord',
      2, name, 70, 0, 62, color, 6, 'CONTINUOUS', 370, width)
  layerRow('0', 7, -3)
  for (const [name, { aci, width }] of Object.entries(layers)) layerRow(name, aci, Math.round(width * 100))
  put(0, 'ENDTAB', 0, 'TABLE', 2, 'STYLE', 5, '13', 100, 'AcDbSymbolTable', 70, 1,
    0, 'STYLE', 5, '14', 330, '13', 100, 'AcDbSymbolTableRecord', 100, 'AcDbTextStyleTableRecord',
    2, 'Standard', 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 2.5, 3, 'txt', 4, '', 0, 'ENDTAB')
  put(0, 'TABLE', 2, 'BLOCK_RECORD', 5, '15', 100, 'AcDbSymbolTable', 70, 2)
  const modelSpace = '*Model_Space', paperSpace = '*Paper_Space'
  for (const [name, id] of [[modelSpace, owner], [paperSpace, '1E']]) {
    put(0, 'BLOCK_RECORD', 5, id, 330, '15', 100, 'AcDbSymbolTableRecord', 100, 'AcDbBlockTableRecord',
      2, name, 70, 0, 280, 1, 281, 0)
  }
  put(0, 'ENDTAB', 0, 'ENDSEC')

  section('BLOCKS')
  for (const [name, id] of [[modelSpace, owner], [paperSpace, '1E']]) {
    put(0, 'BLOCK', 5, nextHandle(), 330, id, 100, 'AcDbEntity', 8, '0', 100, 'AcDbBlockBegin', 2, name, 70, 0)
    xyz([0, 0])
    put(3, name, 1, '', 0, 'ENDBLK', 5, nextHandle(), 330, id, 100, 'AcDbEntity', 8, '0', 100, 'AcDbBlockEnd')
  }
  put(0, 'ENDSEC')
  section('ENTITIES')

  let cursor = 0
  for (const [index, level] of model.levels.entries()) {
    const { extents, annotatedExtents: { min, max }, dimensions, shapes, roomEdges } = planGeometry(model, level)
    const offset = cursor - min[0]
    const cad = ([x, z]: V2): V2 => [(x + offset) * 1000, -z * 1000]
    const write = (shape: Primitive) => {
      switch (shape.kind) {
        case 'path': {
          if (shape.points.length === 2 && !shape.closed) {
            entity('LINE', shape.layer, 'AcDbLine')
            xyz(cad(shape.points[0]))
            xyz(cad(shape.points[1]), 11)
          } else {
            entity('LWPOLYLINE', shape.layer, 'AcDbPolyline')
            put(90, shape.points.length, 70, shape.closed ? 1 : 0)
            for (const p of shape.points) {
              const [x, y] = cad(p)
              put(10, numeric(x), 20, numeric(y))
            }
          }
          break
        }
        case 'arc': {
          const { center, start, end } = shape
          const ccw = arcAngle(start, end, center) < 0
          const angle = (p: V2) => (Math.atan2(center[1] - p[1], p[0] - center[0]) * 180 / Math.PI + 360) % 360
          entity('ARC', shape.layer, 'AcDbCircle')
          xyz(cad(center))
          put(40, numeric(length(sub(start, center)) * 1000), 100, 'AcDbArc', 50, numeric(angle(ccw ? start : end)), 51, numeric(angle(ccw ? end : start)))
          break
        }
        case 'text': {
          const at = cad(shape.at)
          entity('TEXT', shape.layer, 'AcDbText')
          xyz(at)
          put(40, shape.size * 1000, 1, dxfText(shape.text), 50, numeric(-(shape.angle ?? 0) * 180 / Math.PI),
            7, 'Standard', 72, shape.anchor === 'middle' ? 1 : 0)
          if (shape.anchor === 'middle') xyz(at, 11)
          put(100, 'AcDbText', 73, 0)
          break
        }
      }
    }
    const text = (at: V2, text: string, size: number, anchor: 'start' | 'middle' = 'start', layer: Layer = 'A-ANNO-TEXT') =>
      write({ kind: 'text', layer, at, text, size, anchor })
    const path = (points: V2[], layer: Layer = 'A-ANNO-TEXT', closed = false) => write({ kind: 'path', layer, points, closed })
    const dims = (a: V2, b: V2, gap: number, size: number) => {
      for (const shape of dimensionShapes({ a, b, offset: gap }, size, size * 0.5)) write(shape)
    }
    roomEdges.forEach(write)
    shapes.forEach(write)
    const wallExtents = bounds(level.walls.flatMap(({ frame }) => wallFootprint(frame)))
    const envelope = overallDimensions(wallExtents, 0.47)
    overallDimensions(extents, 0.94).forEach(({ a, b, offset }, axis) => {
      const wall = envelope[axis]
      if (level.walls.length && Math.abs(length(sub(a, b)) - length(sub(wall.a, wall.b))) > 0.025) {
        dims(wall.a, wall.b, wall.offset + (axis === 0 ? wall.a[1] - a[1] : a[0] - wall.a[0]), 0.15)
      }
      dims(a, b, offset, 0.176)
    })
    const dimensionLines = dimensions.flatMap((dim) => dimensionShapes(dim, 0.15, 0.075))
    dimensionLines.forEach(write)
    const linework = annotationEdges([...shapes, ...dimensionLines])
    for (const { frame, openings } of level.walls) for (const op of openings) {
      const location = wallPoint(frame, (op.start + op.end) / 2, (frame.t / 2 + 0.18) * (frame.wall.outside === 'right' ? -1 : 1))
      text(location, op.tag, 0.1, 'middle')
      linework.push([add(location, [-0.21, -0.04]), add(location, [0.21, -0.04])])
    }
    for (const room of level.rooms) {
      const sizes = room.dimensions.map(([a, b]) => mm(length(sub(b, a)))).join(' x ')
      const halfWidth = Math.max(room.spec.name.length * 0.048, sizes.length * 0.034) + 0.07
      const candidates = room.positions.filter(([x, z]) =>
        [-halfWidth, halfWidth].every((dx) => [-0.29, 0.37].every((dz) => pointInPoly(x + dx, z + dz, room.poly))))
      const at = candidates.find((p) => !linework.some(([a, b]) => segmentHitsLabel(a, b, p, halfWidth)))
        ?? candidates[0] ?? room.center
      text(add(at, [0, -0.09]), room.spec.name, 0.17, 'middle')
      text(add(at, [0, 0.14]), room.area.toFixed(1) + ' sq m', 0.13, 'middle', 'A-AREA')
      text(add(at, [0, 0.35]), sizes, 0.12, 'middle', 'A-ANNO-DIMS')
    }
    const captionY = max[1] + 1.20
    const panelWidth = Math.max(8, max[0] - min[0])
    path([[min[0], captionY - 0.26], [min[0] + panelWidth, captionY - 0.26], [min[0] + panelWidth, captionY + 0.93], [min[0], captionY + 0.93]], 'A-ANNO-TEXT', true)
    text([min[0] + 0.19, captionY + 0.19], model.home.name + ' / ' + level.spec.name, 0.26)
    text([min[0] + 0.19, captionY + 0.66], 'CUBY STUDIO  |  A' + (101 + index) + '  |  mm 1:1  |  ' + model.date, 0.16)
    path([[min[0] + panelWidth - 0.48, captionY + 0.69], [min[0] + panelWidth - 0.48, captionY + 0.15]])
    path([[min[0] + panelWidth - 0.63, captionY + 0.32], [min[0] + panelWidth - 0.48, captionY + 0.15], [min[0] + panelWidth - 0.33, captionY + 0.32]])
    text([min[0] + panelWidth - 0.48, captionY + 0.08], 'N', 0.14, 'middle')
    cursor += panelWidth + 5
  }
  lines[handseed] = nextHandle()
  put(0, 'ENDSEC', 0, 'EOF')
  return lines.join('\n') + '\n'
}
