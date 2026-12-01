import { strToU8, zipSync } from 'fflate'
import { pointInPoly } from '../builder/geo'
import { normalizeLevel } from '../builder/normalize'
import { roomCeilingAt, roomPoly } from '../builder/rooms'
import { wallFrames } from '../builder/walls'
import { worldPoint } from '../furniture/snap'
import type { ItemBounds } from '../model/lint'
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import { footprintOf } from './footprints'
import { catalogName } from './furnitureEditing'

type Attributes = Record<string, string | number | boolean | undefined>
const xml = (text: string) => text.replace(/[&<>"'\t\n\r]/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;', '\t': '&#9;', '\n': '&#10;', '\r': '&#13;' })[char]!)
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
const cm = (metres: number) => Math.round(metres * 100000) / 1000
const element = (name: string, attributes: Attributes, children: string[] = []) => {
  const attrs = Object.entries(attributes).flatMap(([key, value]) =>
    value === undefined ? [] : [' ' + key + '="' + xml(String(value)) + '"']).join('')
  return '<' + name + attrs + (children.length ? '>\n' + children.join('\n') + '\n</' + name + '>' : '/>')
}

// Unit-sized proxies are scaled by the width, depth and height attributes of the furniture.
function proxyObj(boxes: [number, number, number, number, number, number][]) {
  return boxes.map(([x0, x1, y0, y1, z0, z1], i) => {
    const vertices = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]
    const faces = [[4, 3, 2, 1], [5, 6, 7, 8], [1, 2, 6, 5], [4, 8, 7, 3], [1, 5, 8, 4], [2, 3, 7, 6]]
    return [...vertices.map((v) => 'v ' + v.join(' ')),
      ...faces.map((face) => 'f ' + face.map((j) => j + i * 8).join(' '))].join('\n')
  }).join('\n') + '\n'
}

const BOX = proxyObj([[-0.5, 0.5, 0, 1, -0.5, 0.5]])
const JAMBS: [number, number, number, number, number, number][] = [
  [-0.5, -0.45, 0, 1, -0.5, 0.5], [0.45, 0.5, 0, 1, -0.5, 0.5], [-0.45, 0.45, 0.95, 1, -0.5, 0.5],
]
const FRAME = proxyObj(JAMBS)
const WINDOW = proxyObj([...JAMBS, [-0.45, 0.45, 0, 0.05, -0.5, 0.5]])

function fallbackBounds(item: FurnitureItem): ItemBounds {
  const size = item.imported?.size
  const [w, d] = size ? [size[0], size[2]] : footprintOf(item.type, item.p)
  return { min: [-w / 2, 0, -d / 2], max: [w / 2, size?.[1] ?? 0.8, d / 2] }
}

function itemElevation(spec: HomeSpec, level: LevelSpec, item: FurnitureItem, ground: (x: number, z: number) => number) {
  const room = level.rooms.find((r) => pointInPoly(item.x, item.z, roomPoly(level, r)))
  if (typeof item.y === 'number') return item.y
  if (item.y === 'ceiling') return room ? roomCeilingAt(level, room, spec.roofs, item.x, item.z) : level.elevation + level.ceiling
  if (room) return level.elevation
  const platforms = spec.platforms?.filter((p) => (!p.level || p.level === level.id) && pointInPoly(item.x, item.z, p.poly)) ?? []
  return platforms.length ? Math.max(...platforms.map((p) => p.top)) : ground(item.x, item.z)
}

export function exportSweetHome(spec: HomeSpec, bounds = fallbackBounds, ground: (x: number, z: number) => number = () => spec.levels[0].elevation): Uint8Array {
  const levels = spec.levels.map((level, i) => ({ level, id: 'level-' + i }))
  const levelId = (id?: string) => levels.find((entry) => entry.level.id === id) ?? levels[0]
  const furniture = (spec.furniture ?? []).map((item, i) => {
    const { level, id } = levelId(item.level)
    const { min, max } = bounds(item)
    const [x, z] = worldPoint(item, (min[0] + max[0]) / 2, (min[2] + max[2]) / 2)
    return element('pieceOfFurniture', {
      id: 'furniture-' + i, level: id, catalogId: 'Cuby#' + item.type,
      name: item.imported?.name ?? catalogName(item.type), model: '0', icon: '3',
      x: cm(x), y: cm(z), elevation: cm(itemElevation(spec, level, item, ground) + min[1] - level.elevation),
      width: cm(Math.max(max[0] - min[0], 0.01)), height: cm(Math.max(max[1] - min[1], 0.01)),
      depth: cm(Math.max(max[2] - min[2], 0.01)), angle: -(item.rot ?? 0) * Math.PI / 180,
      color: item.imported?.color ? 'FF' + item.imported.color.slice(1).toUpperCase() : undefined,
    })
  })
  const walls: string[] = [], rooms: string[] = []
  let openingIndex = 0
  for (const [{ id, level }, above] of levels.map((entry, i) => [entry, levels[i + 1]?.level] as const)) {
    const frames = wallFrames(normalizeLevel(level), spec.roofs, above)
    const segments = frames.flatMap((frame, i) => {
      const { wall, len, kinks } = frame
      const cuts = [0, ...kinks.filter((at) => !wall.openings?.some((o) => Math.abs(o.at - at) < o.width / 2)), len]
      return cuts.slice(1).map((end, j) => ({
        frame, start: cuts[j], end,
        a: j === 0 ? wall.a : 'roof-kink:' + i + ':' + j,
        b: end === len ? wall.b : 'roof-kink:' + i + ':' + (j + 1),
      }))
    })
    const ends = new Map<string, string[]>()
    const wallId = (i: number) => id + '-wall-' + i
    segments.forEach(({ a, b }, i) => {
      for (const corner of [a, b]) {
        const list = ends.get(corner) ?? []
        list.push(wallId(i))
        ends.set(corner, list)
      }
    })
    segments.forEach(({ frame, start, end, a, b }, i) => {
      const { a: origin, dir, t, topAt } = frame
      const wallAt = (key: string) => {
        const ids = ends.get(key)
        return ids?.length === 2 ? ids.find((other) => other !== wallId(i)) : undefined
      }
      const height = cm(topAt(start) - level.elevation), heightAtEnd = cm(topAt(end) - level.elevation)
      walls.push(element('wall', { id: wallId(i), level: id,
        xStart: cm(origin[0] + start * dir[0]), yStart: cm(origin[1] + start * dir[1]),
        xEnd: cm(origin[0] + end * dir[0]), yEnd: cm(origin[1] + end * dir[1]),
        thickness: cm(t), height, heightAtEnd: heightAtEnd === height ? undefined : heightAtEnd,
        wallAtStart: wallAt(a), wallAtEnd: wallAt(b),
      }))
    })
    for (const { wall, a, dir, t } of frames) {
      for (const opening of wall.openings ?? []) {
        const { kind, at, width, sill, head, hinge, panes } = opening
        // A straight wall and a bound rectangular door/window share the same plan centreline.
        const name = kind.charAt(0).toUpperCase() + kind.slice(1)
        const isHinged = kind === 'door' || kind === 'pivot'
        const swing = opening.swing === 'out' ? 1 : -1
        const left = hinge !== 'end'
        const sashStart = left ? 0 : Math.PI
        const sashes = isHinged ? [element('sash', { xAxis: left ? 0 : 1, yAxis: 0.5, width: 1,
          startAngle: sashStart, endAngle: sashStart + swing * (left ? 1 : -1) * Math.PI / 2 })]
          : kind === 'window' && panes && panes > 1 ? Array.from({ length: panes }, (_, j) =>
            element('sash', { xAxis: j / panes, yAxis: 0.5, width: 1 / panes, startAngle: 0, endAngle: 0 })) : []
        furniture.push(element('doorOrWindow', {
          id: 'opening-' + openingIndex++, level: id, name, catalogId: 'Cuby#' + kind, icon: '3',
          model: kind === 'opening' ? '1' : kind === 'window' || kind === 'slider' ? '2' : '0',
          x: cm(a[0] + at * dir[0]), y: cm(a[1] + at * dir[1]), angle: Math.atan2(dir[1], dir[0]),
          width: cm(width), depth: cm(t), height: cm(head - sill), elevation: cm(sill),
          boundToWall: true, wallCutOutOnBothSides: true, cutOutShape: 'M0,0 v1 h1 v-1 z',
        }, sashes))
      }
    }
    for (const [i, room] of level.rooms.entries()) {
      const poly = roomPoly(level, room)
      if (poly.length < 3) continue
      rooms.push(element('room', { id: id + '-room-' + i, level: id, name: room.name,
        floorVisible: room.floorVisible, ceilingVisible: room.ceiling !== 'open', areaVisible: true,
      }, poly.map(([x, z]) => element('point', { x: cm(x), y: cm(z) }))))
    }
  }
  const levelNodes = levels.map(({ id, level }) => element('level', {
    id, name: level.name, elevation: cm(level.elevation), floorThickness: cm(level.floorThickness ?? 0.25),
    height: cm(level.ceiling),
  }))
  const labels = (spec.hotspots ?? []).flatMap((hotspot, index) => {
    const entry = levels.find(({ level }) => level.id === hotspot.level)
    if (!entry) return []
    const [x, y, z] = hotspot.position
    const text = [hotspot.title, hotspot.body, hotspot.link].filter(Boolean).join('\n')
    return [element('label', { id: 'hotspot-' + index, level: entry.id, x: cm(x), y: cm(z),
      elevation: cm(y - entry.level.elevation) }, ['<text>' + xml(text) + '</text>'])]
  })
  const home = element('home', { version: 7500, name: spec.name, selectedLevel: levels[0].id, wallHeight: cm(levels[0].level.ceiling) },
    [...levelNodes, ...furniture, ...walls, ...rooms, ...labels])
  const icon = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAJ0lEQVR4nGNgGD7gwfGV/0nBg9CAXbNK/+PDRTFuKHjUgEFpwNAFAO2TTQBmTph1AAAAAElFTkSuQmCC'), (char) => char.charCodeAt(0))
  return zipSync({
    'Home.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n' + home + '\n'),
    '0': strToU8(BOX), '1': strToU8(FRAME), '2': strToU8(WINDOW), '3': icon,
  }, { level: 6 })
}
