import { strFromU8, unzipSync } from 'fflate'
import { signedArea } from '../builder/geo'
import { CATALOG, furnitureTypes } from '../furniture/catalog'
import { objTexturePaths } from '../furniture/importedObj'
import { CUSTOM_HOME_PREFIX } from '../model/homes/overrides'
import type { FurnitureItem, HomeSpec, ImportedObj, LevelSpec, OpeningSpec, RoomKind, V2, V3 } from '../model/spec'
import { feetInches, lerp, roomGeometry } from './planGeometry'

interface XmlElement {
  tagName: string
  children: ArrayLike<XmlElement>
  getAttribute(name: string): string | null
}

const MB = 1024 * 1024
const TAU = 2 * Math.PI
const children = (element: XmlElement, tag?: string) => Array.from(element.children).filter((child) => !tag || child.tagName === tag)
const attr = (element: XmlElement, name: string) => element.getAttribute(name) ?? ''
const num = (element: XmlElement, name: string, fallback = NaN) => {
  const raw = attr(element, name).trim()
  const value = Number(raw)
  return raw && Number.isFinite(value) ? value : fallback
}
const metres = (el: XmlElement, name: string, fallback = NaN) => num(el, name, fallback * 100) / 100
const positive = (value: number, fallback: number) => value > 0 ? value : fallback
const planPoint = (element: XmlElement, suffix = ''): V2 => [metres(element, 'x' + suffix), metres(element, 'y' + suffix)]
const validPoint = (point: V2) => point.every(Number.isFinite)
const wrap = (angle: number) => (angle % TAU + TAU) % TAU
const clean = (name: string) => name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')

function parseHome(xml: string): XmlElement {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) throw new Error('Sweet Home 3D’s Home.xml is invalid.')
  return document.documentElement
}

function readArchive(bytes: Uint8Array) {
  if (bytes.length > 128 * MB) throw new Error('Choose a Sweet Home 3D file up to 128 MB.')
  let expanded = 0
  try {
    return unzipSync(bytes, { filter: ({ name, originalSize }) => {
      // The Java serialization, digest list and directory entries are never needed.
      if (name === 'Home' || name === 'ContentDigests' || name.endsWith('/')) return false
      expanded += originalSize
      if (expanded > 256 * MB || (name === 'Home.xml' && originalSize > 16 * MB)) throw new RangeError()
      return true
    } })
  } catch (error) {
    if (error instanceof RangeError) throw new Error('This Sweet Home 3D archive is too large to open.')
    throw new Error('This file is not a readable Sweet Home 3D archive.')
  }
}

function archivePath(reference: string, relativeTo = ''): string {
  const name = reference.trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/')
  if (!name || /^(?:[a-z]+:|\/)/i.test(name) || name.includes('\0')) return ''
  const pieces = relativeTo.split('/').slice(0, -1)
  for (const part of name.split('/')) {
    if (part === '..') {
      if (!pieces.length) return ''
      pieces.pop()
    } else if (part && part !== '.') pieces.push(part)
  }
  return pieces.join('/')
}

function readObj(reference: string, entries: Record<string, Uint8Array>): ImportedObj | undefined {
  // Desktop archives use both numbered entries and paths such as 12/chair.obj.
  const name = archivePath(reference.replace(/^jar:[^!]*!\//i, '').replace(/^\//, ''))
  const decoded = (() => { try { return decodeURIComponent(name) } catch { return name } })()
  const path = Object.hasOwn(entries, name) ? name : decoded
  const bytes = Object.hasOwn(entries, path) ? entries[path] : undefined
  if (!bytes || /\.(dae|3ds|lws|zip)$/i.test(path)) return
  const source = assetText(bytes)
  if (!/^\s*v[ \t]/m.test(source) || !/^\s*f[ \t]/m.test(source)) return
  const materials = Array.from(new Set(Array.from(source.matchAll(/^\s*mtllib[ \t]+([^\r\n]+)$/gm), (match) => match[1].trim())))
    .flatMap((reference) => {
      const mtl = archivePath(reference, path)
      if (!Object.hasOwn(entries, mtl)) return []
      const source = assetText(entries[mtl])
      const images = Object.fromEntries(objTexturePaths(source).flatMap((url) => {
        const image = archivePath(url, mtl)
        if (!Object.hasOwn(entries, image)) return []
        const data = entries[image]
        const mime = data[0] === 0x89 && data[1] === 0x50 ? 'image/png'
          : data[0] === 0xff && data[1] === 0xd8 ? 'image/jpeg'
          : data[0] === 0x52 && data[8] === 0x57 ? 'image/webp'
          : data[0] === 0x47 && data[1] === 0x49 ? 'image/gif' : ''
        return mime ? [[url, { mime, base64: btoa(strFromU8(data, true)) }] as const] : []
      }))
      return [{ source, images }]
    })
  return { source, materials }
}

function assetText(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return strFromU8(bytes, true) }
}

const types = new Map(furnitureTypes().map((type) => [clean(type), type]))
const labels = new Map(CATALOG.filter(({ type }) => !type.startsWith('model:')).map(({ label, type }) => [clean(label), type]))
const furnitureAliases: [RegExp, string][] = [
  [/^(nightstand|bedside|tabledechevet|nachttisch)/, 'nightstand'],
  [/^(bed|bunkbed|litdouble|litsimple|bett)/, 'bed'],
  [/^(sofa|couch|canap|loveseat)/, 'sofa'],
  [/^(armchair|loungechair|fauteuil|sessel)/, 'armchair'],
  [/^(tablelamp|desklamp|lampedesalon)/, 'tableLamp'],
  [/^(floorlamp|lampadaire)/, 'floorLamp'],
  [/^(desk|writingdesk|bureau|schreibtisch)/, 'desk'],
  [/^(coffeetable|lowtable|tablebasse|couchtisch)/, 'coffeeTable'],
  [/^(diningtable|table|esstisch)/, 'diningTable'],
  [/^(diningchair|chair|chaise|stuhl)/, 'diningChair'],
  [/^(wardrobe|closet|armoire)/, 'wardrobe'],
  [/^(dresser|chestofdrawers|commode)/, 'dresser'],
  [/^(bookshelf|bookcase|etagere|bibliotheque)/, 'shelving'],
  [/^(refrigerator|fridge|refrigerateur)/, 'fridge'],
  [/^(toilet|wc|watercloset)/, 'toilet'],
  [/^(bathtub|tub|baignoire)/, 'tub'],
  [/^(showertub|shower|douche)/, 'shower'],
  [/^(bathroomcabinet|washbasin|vanity)/, 'vanity'],
  [/^(carpet|rug|tapis)/, 'rug'],
]

function furnitureType(element: XmlElement): string | undefined {
  const keys = [attr(element, 'catalogId').split('#').at(-1) ?? '', attr(element, 'name')].map(clean)
  for (const key of keys) {
    const match = types.get(key) ?? labels.get(key) ?? furnitureAliases.find(([pattern]) => pattern.test(key))?.[1]
    if (match) return match
  }
}

function roomKind(name: string): RoomKind {
  const titles: [RegExp, RoomKind][] = [
    [/bedroom|\bbed\b|chambre|schlafzimmer/i, 'bed'],
    [/bath|toilet|\bwc\b|salle de bain|badezimmer/i, 'bath'],
    [/kitchen|cuisine|küche/i, 'kitchen'],
    [/dining|salle à manger/i, 'dining'],
    [/hall|corridor/i, 'hall'], [/closet|wardrobe/i, 'closet'], [/garage/i, 'garage'],
    [/office|bureau/i, 'office'], [/laundry|buanderie/i, 'laundry'], [/gym/i, 'gym'], [/entry|entrée/i, 'entry'],
  ]
  return titles.find(([pattern]) => pattern.test(name))?.[1] ?? 'living'
}

function wallCurve(a: V2, b: V2, extent: number) {
  const dx = b[0] - a[0], dz = b[1] - a[1], chord = Math.hypot(dx, dz)
  const angle = Math.atan2(dz, dx)
  if (Math.abs(extent) < 0.001 || Math.abs(extent) >= TAU - 0.001) {
    return {
      length: chord, extent: 0, at: (t: number) => lerp(a, b, t),
      tangent: () => angle,
      project: (p: V2) => ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / chord ** 2,
    }
  }
  const offset = 0.5 / Math.tan(extent / 2)
  const cx = (a[0] + b[0]) / 2 - dz * offset, cz = (a[1] + b[1]) / 2 + dx * offset
  const start = Math.atan2(a[1] - cz, a[0] - cx), radius = Math.hypot(a[0] - cx, a[1] - cz)
  return {
    length: radius * Math.abs(extent), extent,
    at: (t: number): V2 => t === 0 ? a : t === 1 ? b : [cx + radius * Math.cos(start + extent * t), cz + radius * Math.sin(start + extent * t)],
    tangent: (t: number) => start + extent * t + Math.sign(extent) * Math.PI / 2,
    project: ([x, z]: V2) => {
      const middle = start + extent / 2
      return 0.5 + (wrap(Math.atan2(z - cz, x - cx) - middle + Math.PI) - Math.PI) / extent
    },
  }
}

interface ImportWall {
  id: string
  curve: ReturnType<typeof wallCurve>
  thickness: number
  height: number
  heightEnd: number
  openings: { t: number; opening: OpeningSpec }[]
}

function matchOpening(el: XmlElement, walls: ImportWall[], center: V2, [w, h, d]: V3, index: number): boolean {
  const angle = num(el, 'angle', 0)
  const width = positive(w * num(el, 'wallWidth', 1), w)
  const cutHeight = positive(h * num(el, 'wallHeight', 1), h)
  const pieceElevation = metres(el, 'elevation', 0)
  const head = pieceElevation + h * (1 - num(el, 'wallTop', 0))
  const sill = head - cutHeight
  const dx = -w / 2 + w * num(el, 'wallLeft', 0) + width / 2
  const depth = d * (num(el, 'wallDistance', 0) + num(el, 'wallThickness', 1) / 2 - 0.5)
  const mirrored = attr(el, 'modelMirrored') === 'true'
  const p: V2 = [
    center[0] + (mirrored ? -dx : dx) * Math.cos(angle) - depth * Math.sin(angle),
    center[1] + (mirrored ? -dx : dx) * Math.sin(angle) + depth * Math.cos(angle),
  ]
  let best: { wall: ImportWall; t: number; forward: boolean; score: number } | undefined
  for (const wall of walls) {
    const t = wall.curve.project(p)
    if (t < 0 || t > 1 || !Number.isFinite(t)) continue
    const alignment = Math.cos(angle - wall.curve.tangent(t))
    if (Math.abs(alignment) < Math.SQRT1_2) continue
    const [x, z] = wall.curve.at(t)
    const distance = Math.hypot(p[0] - x, p[1] - z)
    const score = distance + (1 - Math.abs(alignment)) * 0.3
    if (distance > (d + wall.thickness) / 2 + 0.1 || (best && score >= best.score)) continue
    if (sill >= wall.height + (wall.heightEnd - wall.height) * t || sill + cutHeight <= 0) continue
    best = { wall, t, forward: alignment >= 0, score }
  }
  if (!best) return false
  const name = clean(attr(el, 'catalogId') + ' ' + attr(el, 'name'))
  const explicit = attr(el, 'catalogId').match(/^Cuby#(window|door|slider|garage|opening|pivot)$/)?.[1] as OpeningSpec['kind'] | undefined
  const kind = explicit ?? (/slider|sliding|coulissant/.test(name) ? 'slider' : /garage/.test(name) ? 'garage'
    : /door|porte|tuer/.test(name) ? 'door' : /window|fenetre|fenster/.test(name) || sill > 0.15 ? 'window' : 'door')
  const sashes = children(el, 'sash')
  const first = sashes[0]
  const hingeOnLeft = !first || num(first, 'xAxis', 0) < 0.5
  const hinge = (hingeOnLeft !== mirrored) === best.forward ? 'start' : 'end'
  best.wall.openings.push({ t: best.t, opening: {
    id: 'opening-' + index, kind, at: 0, width, sill: Math.max(0, sill), head,
    ...(kind === 'door' || kind === 'pivot' ? { hinge } : {}),
    ...(kind === 'window' && sashes.length > 1 ? { panes: sashes.length } : {}),
  } })
  return true
}

function cornerWriter(level: LevelSpec) {
  const ids = new Map<string, string>()
  return ([x, z]: V2) => {
    const key = Math.round(x * 10000) + ',' + Math.round(z * 10000)
    const existing = ids.get(key)
    if (existing) return existing
    const id = 'corner-' + ids.size
    ids.set(key, id)
    level.corners[id] = [x, z]
    return id
  }
}

function addWalls(level: LevelSpec, source: ImportWall[], corner: ReturnType<typeof cornerWriter>) {
  for (const { id, curve, thickness, height, heightEnd, openings } of source) {
    const count = curve.extent ? Math.min(128, Math.ceil(Math.max(Math.abs(curve.extent) / (Math.PI / 24), curve.length / 0.5))) : 1
    // Keep each opening within one chord so the editor can treat it as one jamb/frame assembly.
    const jambs = openings.map(({ t, opening }) => {
      const radius = curve.length / Math.abs(curve.extent)
      const half = curve.extent ? Math.asin(Math.min(1, (opening.width / 2 + 0.025) / radius)) / Math.abs(curve.extent) : 0
      return [t - half, t + half]
    })
    const cuts = [0, ...Array.from({ length: count - 1 }, (_, i) => (i + 1) / count)
      .filter((t) => !jambs.some(([a, b]) => t > a && t < b)), 1]
    const top = (t: number) => level.elevation + height + (heightEnd - height) * t
    for (let i = 1; i < cuts.length; i++) {
      const start = cuts[i - 1], end = cuts[i], a = curve.at(start), b = curve.at(end)
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [ca, cb] = [corner(a), corner(b)]
      if (ca === cb) continue
      const attached = openings.filter(({ t }) => t >= start && (t < end || end === 1)).map(({ t, opening }) => {
        const [x, z] = curve.at(t)
        return { ...opening, at: ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / length }
      })
      level.walls.push({ id: cuts.length === 2 ? id : id + '-' + i, a: ca, b: cb, thickness, top: top(start),
        ...(height !== heightEnd ? { topEnd: top(end) } : {}), ...(attached.length ? { openings: attached } : {}) })
    }
  }
}

function readRoom(el: XmlElement, index: number, level: LevelSpec, corner: ReturnType<typeof cornerWriter>) {
  const points = children(el, 'point').map((point) => planPoint(point))
  if (points.length < 3 || !points.every(validPoint) || Math.abs(signedArea(points)) < 0.0001) return
  const name = attr(el, 'name').trim()
  const floor = children(el, 'texture').find((texture) => attr(texture, 'attribute') === 'floorTexture')
  const floorName = floor ? attr(floor, 'name') : ''
  level.rooms.push({
    id: 'room-' + index, name, kind: roomKind(name), poly: points.map(corner),
    ...(attr(el, 'floorVisible') === 'false' ? { floorVisible: false } : {}),
    ...(attr(el, 'ceilingVisible') === 'false' ? { ceiling: 'open' } : {}),
    ...(/tile|carrelage|fliesen/i.test(floorName) ? { floor: 'tile' } :
      /concrete|béton/i.test(floorName) ? { floor: 'concrete' } :
      /carpet|moquette/i.test(floorName) ? { floor: 'carpet' } :
      /stone|pierre|marble|marbre/i.test(floorName) ? { floor: 'stone' } : {}),
  })
}

/** Read the documented Home.xml ZIP format. The XML parser can be supplied by non-browser callers. */
export function importSweetHome(bytes: Uint8Array, fileName: string, template: HomeSpec, parse = parseHome): HomeSpec {
  const entries = readArchive(bytes)
  if (!Object.hasOwn(entries, 'Home.xml')) throw new Error('Home.xml is missing. Open and resave the project in Sweet Home 3D 5.3 or later.')
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(entries['Home.xml'])
  if (/<!ENTITY\s/i.test(xml)) throw new Error('Sweet Home 3D’s Home.xml contains unsupported entity declarations.')
  const root = parse(xml)
  if (root.tagName !== 'home') throw new Error('Home.xml does not describe a Sweet Home 3D home.')
  const wallHeight = positive(metres(root, 'wallHeight'), 2.5)
  const levelEntries = children(root, 'level').map((el, index) => ({
    sourceId: attr(el, 'id'), order: num(el, 'elevationIndex', index),
    id: 'level-' + index, name: attr(el, 'name').trim() || 'Level ' + (index + 1),
    elevation: metres(el, 'elevation', 0), ceiling: positive(metres(el, 'height'), wallHeight),
    floorThickness: Math.max(0.01, metres(el, 'floorThickness', 0.25)), preserveWallThickness: true,
    corners: {}, walls: [], rooms: [],
  })).sort((a, b) => a.elevation - b.elevation || a.order - b.order)
  const levels: LevelSpec[] = levelEntries.length
    ? levelEntries.map(({ sourceId: _id, order: _order, ...level }) => level)
    : [{ id: 'level-0', name: 'Ground floor', elevation: 0, ceiling: wallHeight, preserveWallThickness: true, corners: {}, walls: [], rooms: [] }]
  const byLevel = new Map(levelEntries.map(({ sourceId }, i) => [sourceId, levels[i]]))
  const unassigned = levels.find((level) => level.elevation === 0) ?? levels[0]
  const levelOf = (el: XmlElement, inherited?: LevelSpec) => byLevel.get(attr(el, 'level')) ?? inherited ?? unassigned
  const graph = new Map(levels.map((level) => [level, { walls: [] as ImportWall[], corner: cornerWriter(level) }]))
  for (const [i, el] of children(root, 'wall').entries()) {
    const a = planPoint(el, 'Start'), b = planPoint(el, 'End')
    if (!validPoint(a) || !validPoint(b) || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.001) continue
    const level = levelOf(el)
    const height = positive(metres(el, 'height'), wallHeight)
    graph.get(level)!.walls.push({
      id: 'wall-' + i, curve: wallCurve(a, b, num(el, 'arcExtent', 0)),
      height, heightEnd: positive(metres(el, 'heightAtEnd'), height),
      thickness: positive(metres(el, 'thickness'), 0.12), openings: [],
    })
  }
  for (const [i, el] of children(root, 'room').entries()) {
    const level = levelOf(el)
    readRoom(el, i, level, graph.get(level)!.corner)
  }
  const assets = new Map<string, ImportedObj | undefined>()
  const furniture: FurnitureItem[] = []
  let index = 0
  const readFurniture = (parent: XmlElement, inherited?: LevelSpec) => {
    for (const el of children(parent)) {
      if (attr(el, 'visible') === 'false') continue
      const level = levelOf(el, inherited)
      if (el.tagName === 'furnitureGroup') { readFurniture(el, level); continue }
      if (!['pieceOfFurniture', 'doorOrWindow', 'light', 'shelfUnit'].includes(el.tagName)) continue
      const id = index++
      const p = planPoint(el), size: V3 = [metres(el, 'width'), metres(el, 'height'), metres(el, 'depth')]
      if (!validPoint(p) || !size.every((d) => d > 0)) continue
      const opening = el.tagName === 'doorOrWindow' || attr(el, 'doorOrWindow') === 'true'
      if (opening && matchOpening(el, graph.get(level)!.walls, p, size, id)) continue
      const type = opening ? undefined : furnitureType(el)
      const path = attr(el, 'model')
      if (!type && path && !assets.has(path)) assets.set(path, readObj(path, entries))
      const mesh = type ? undefined : assets.get(path)
      const rotation = attr(el, 'modelRotation').trim().split(/\s+/).map(Number)
      const color = attr(el, 'color')
      furniture.push({
        id: 'furniture-' + id, type: type ?? (mesh ? 'imported OBJ' : 'furniture box'), level: level.id,
        x: p[0], z: p[1], y: level.elevation + metres(el, 'elevation', 0),
        rot: -num(el, 'angle', 0) * 180 / Math.PI,
        imported: { name: attr(el, 'name') || 'Furniture', size, mesh,
          rotation: rotation.length === 9 && rotation.every(Number.isFinite) ? rotation : undefined,
          mirrored: attr(el, 'modelMirrored') === 'true',
          color: /^(?:[0-9a-f]{2})?[0-9a-f]{6}$/i.test(color) ? '#' + color.slice(-6) : undefined,
        },
      })
    }
  }
  readFurniture(root)
  for (const [level, { walls, corner }] of graph) addWalls(level, walls, corner)

  const points = levels.flatMap((level) => Object.values(level.corners))
  for (const { x, z, imported } of furniture) {
    const radius = Math.hypot(imported!.size[0], imported!.size[2]) / 2
    points.push([x - radius, z - radius], [x + radius, z + radius])
  }
  if (!points.length) throw new Error('This Sweet Home 3D file has no walls, rooms or furniture to import.')
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  for (const [x, z] of points) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
  }
  const centerX = (minX + maxX) / 2, centerZ = (minZ + maxZ) / 2
  for (const level of levels) for (const point of Object.values(level.corners)) { point[0] -= centerX; point[1] -= centerZ }
  for (const item of furniture) { item.x -= centerX; item.z -= centerZ }
  const width = maxX - minX, depth = maxZ - minZ
  const rooms = levels.flatMap((level) => roomGeometry(level).map((geometry) => ({ ...geometry, level })))
  const y = levels[0].elevation
  let top = y
  for (const level of levels) {
    top = Math.max(top, level.elevation + level.ceiling)
    for (const wall of level.walls) top = Math.max(top, wall.top ?? y, wall.topEnd ?? y)
  }
  for (const item of furniture) top = Math.max(top, (item.y as number) + item.imported!.size[1])
  const target = (y + top) / 2
  const span = Math.max(width, depth, top - y, 4)
  const bounds: V2[] = [[-width / 2 - 1, -depth / 2 - 1], [width / 2 + 1, -depth / 2 - 1],
    [width / 2 + 1, depth / 2 + 1], [-width / 2 - 1, depth / 2 + 1]]
  const main = rooms.find(({ level, room }) => level === unassigned && room.floorVisible !== false)
  const [walkX, walkZ] = main?.center ?? [0, 0]
  const name = (attr(root, 'name').trim() || fileName).replace(/\.sh3[dx]$/i, '') || 'Imported home'
  return {
    id: CUSTOM_HOME_PREFIX + crypto.randomUUID(), name, collection: 'My homes', tagline: 'Sweet Home 3D import',
    description: 'Imported from Sweet Home 3D.',
    facts: {
      beds: rooms.filter(({ room }) => room.kind === 'bed').length,
      baths: rooms.filter(({ room }) => room.kind === 'bath').length,
      sqft: Math.round(rooms.reduce((sum, { room, area }) => sum + (room.floorVisible === false ? 0 : area), 0) * 10.7639),
      stories: levels.length, width: feetInches(width), depth: feetInches(depth),
    },
    finishes: { ...template.finishes }, finishOptions: [...template.finishOptions], levels, roofs: [], furniture,
    site: { climate: 'urban', ground: 'gravel', sky: 'day', sunElevation: 45, sunAzimuth: 220,
      slope: { toward: 0, grade: 0, grading: [{ poly: bounds, y: y - 0.14 }] } },
    views: [
      { id: 'hero', name: 'Overview', mode: 'orbit', pos: [span * 0.92, target + span * 0.92, span * 1.05], target: [0, target, 0], fitHouseInPortrait: true },
      { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [span * 0.35, target + span * 1.7, span * 0.6], target: [0, target, 0] },
      { id: 'interior', name: 'Interior', mode: 'walk', pos: [walkX, unassigned.elevation + 1.6, walkZ],
        target: [walkX - 1, unassigned.elevation + 1.55, walkZ - 1] },
    ],
  }
}
