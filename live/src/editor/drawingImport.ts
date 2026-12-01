import { pointInPoly, signedArea } from '../builder/geo'
import type { HomeSpec, LevelSpec, V2 } from '../model/spec'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import { CUSTOM_HOME_PREFIX } from '../model/homes/overrides'
import { updatePlanGeometry } from '../model/planHome'
import { clone, nearestCorner, uid } from './ops'
import { distance, feetInches, lerp, project, roomGeometry } from './planGeometry'
import { syncDetectedRooms } from './roomDetection'

export interface DrawingUnderlay {
  image: HTMLCanvasElement
  name: string
  centre: V2
  metresPerPixel: number
  rotation: number
  opacity: number
  snap: boolean
  ink: { width: number; height: number; data: Uint8Array }
}

export async function openDrawing(file: File): Promise<DrawingUnderlay> {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    throw new Error('Export the PDF page as a PNG or JPG, then import that image.')
  }
  if (!/\.(png|jpe?g)$/i.test(file.name) || file.size > 32 * 1024 * 1024) {
    throw new Error('Choose a PNG or JPG up to 32 MB.')
  }
  const url = URL.createObjectURL(file)
  try {
    const original = new Image()
    original.src = url
    await original.decode()
    const image = document.createElement('canvas')
    const ratio = Math.min(1, 2560 / Math.max(original.naturalWidth, original.naturalHeight))
    image.width = Math.max(1, Math.round(original.naturalWidth * ratio))
    image.height = Math.max(1, Math.round(original.naturalHeight * ratio))
    image.getContext('2d')!.drawImage(original, 0, 0, image.width, image.height)
    const samples = document.createElement('canvas')
    const sampleRatio = Math.min(1, 640 / Math.max(image.width, image.height))
    const width = samples.width = Math.max(1, Math.round(image.width * sampleRatio))
    const height = samples.height = Math.max(1, Math.round(image.height * sampleRatio))
    const ctx = samples.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)
    const rgba = ctx.getImageData(0, 0, width, height).data
    const data = new Uint8Array(width * height)
    for (let i = 0; i < data.length; i++) {
      const j = i * 4
      data[i] = 255 - Math.round(rgba[j] * 0.299 + rgba[j + 1] * 0.587 + rgba[j + 2] * 0.114)
    }
    return { image, name: file.name, centre: [0, 0], metresPerPixel: 24 / Math.max(image.width, image.height),
      rotation: 0, opacity: 0.55, snap: true, ink: { width, height, data } }
  } finally {
    URL.revokeObjectURL(url)
  }
}

function rotate([x, z]: V2, degrees: number): V2 {
  const a = degrees * Math.PI / 180
  return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]
}

const add = ([x, z]: V2, [dx, dz]: V2): V2 => [x + dx, z + dz]
const minus = ([x, z]: V2, [dx, dz]: V2): V2 => [x - dx, z - dz]
const times = ([x, z]: V2, n: number): V2 => [x * n, z * n]

export function calibrateDrawing(drawing: DrawingUnderlay, a: V2, b: V2, feet: number, inches: number): DrawingUnderlay | null {
  const metres = (feet * 12 + inches) * 0.0254
  const span = distance(a, b)
  if (!Number.isFinite(metres) || feet < 0 || inches < 0 || inches >= 12 || metres <= 0 || span < 1e-6) return null
  const factor = metres / span
  const metresPerPixel = drawing.metresPerPixel * factor
  const width = Math.max(drawing.image.width, drawing.image.height) * metresPerPixel
  if (width < 0.1 || width > 2000) return null
  // Keep the first calibration mark registered to the plan.
  return { ...drawing, centre: add(a, times(minus(drawing.centre, a), factor)), metresPerPixel }
}

export function drawingBounds(drawing: DrawingUnderlay): V2[] {
  const x = drawing.image.width * drawing.metresPerPixel / 2
  const z = drawing.image.height * drawing.metresPerPixel / 2
  return ([[-x, -z], [x, -z], [x, z], [-x, z]] as V2[]).map((p) => add(drawing.centre, rotate(p, drawing.rotation)))
}

/** Sample nearby straight-line contrast in the drawing's own axes. */
export function snapToDrawing(drawing: DrawingUnderlay | undefined, p: V2, metres: number): V2 | undefined {
  if (!drawing?.snap || drawing.opacity === 0) return
  const { image, ink, metresPerPixel, centre, rotation } = drawing
  const [x, z] = rotate(minus(p, centre), -rotation)
  const mx = image.width * metresPerPixel / ink.width, mz = image.height * metresPerPixel / ink.height
  const sx = x / mx + ink.width / 2 - 0.5, sz = z / mz + ink.height / 2 - 0.5
  const sample = (i: number, j: number) => i >= 0 && j >= 0 && i < ink.width && j < ink.height ? ink.data[j * ink.width + i] : 0
  const detect = (along: number, across: number, unit: number, vertical: boolean) => {
    const limit = Math.min(metres / unit, 7)
    let best = across, score = 26
    const read = (a: number, b: number) => vertical ? sample(b, a) : sample(a, b)
    for (let line = Math.ceil(across - limit); line <= across + limit; line++) {
      let contrast = 0, supported = 0
      for (let offset = -4; offset <= 4; offset += 2) {
        const at = Math.round(along) + offset
        const value = read(at, line)
        if (value >= 45) supported++
        contrast += value - (read(at, line - 3) + read(at, line + 3)) / 2
      }
      const strength = contrast / 5 - Math.abs(line - across) * 4
      if (supported >= 3 && strength > score) { best = line; score = strength }
    }
    return best
  }
  const guideX = detect(sz, sx, mx, true), guideZ = detect(sx, sz, mz, false)
  if (guideX === sx && guideZ === sz) return
  const snapped = add(centre, rotate([(guideX - sx) * mx + x, (guideZ - sz) * mz + z], rotation))
  return distance(p, snapped) <= metres ? snapped : undefined
}

export function validTrace(points: V2[]) {
  if (points.length < 3 || Math.abs(signedArea(points)) < 0.25) return false
  const turn = (a: V2, b: V2, c: V2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    if (distance(a, b) < 0.1) return false
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue
      const c = points[j], d = points[(j + 1) % points.length]
      if ((turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) ||
        [project(a, b, c), project(a, b, d), project(c, d, a), project(c, d, b)].some(({ dist }) => dist < 0.001)) return false
    }
  }
  return true
}

export function addTracedRoom(spec: HomeSpec, levelId: string, points: V2[]) {
  const source = spec.levels.find((l) => l.id === levelId)!
  const corners = points.map((p) => nearestCorner(source, p, 0.1))
  if (!validTrace(points.map((p, i) => corners[i] ? source.corners[corners[i]!] : p))) return null
  const next = clone(spec)
  const level = next.levels.find((l) => l.id === levelId)!
  const poly = points.map((p, i) => {
    if (corners[i]) return corners[i]!
    const id = uid('c')
    level.corners[id] = p
    return id
  })
  const id = uid('room')
  level.rooms.push({ id, kind: 'living', name: `Room ${level.rooms.length + 1}`, poly })
  syncDetectedRooms(level, () => uid('room'))
  return { spec: next, id }
}

export function blankPlan(source: HomeSpec): HomeSpec {
  const { id, finishes, finishOptions, views } = source
  const { boundary, slope } = source.site
  return {
    id, name: 'New home', collection: 'My homes', tagline: 'Traced plan',
    description: 'A home traced from your own drawing.',
    facts: { beds: 0, baths: 0, sqft: 0, width: '', depth: '', stories: 1 },
    finishes: { ...finishes }, finishOptions: [...finishOptions], views,
    levels: [{ id: 'ground', name: 'Ground floor', elevation: 0.25, ceiling: 2.65, corners: {}, walls: [], rooms: [] }],
    roofs: [], site: {
      climate: 'palisades', ground: 'lawn', sky: 'day', sunAzimuth: 225, sunElevation: 42,
      boundary,
      slope: boundary && slope ? { toward: slope.toward, grade: slope.grade } : undefined,
    },
  }
}

function markPerimeter(level: LevelSpec) {
  const rooms = roomGeometry(level)
  for (const wall of level.walls) {
    if (wall.outside) continue
    const a = level.corners[wall.a], b = level.corners[wall.b]
    const mid = lerp(a, b, 0.5), length = distance(a, b)
    if (length < 0.2) continue
    const normal: V2 = [(b[1] - a[1]) * 0.25 / length, (a[0] - b[0]) * 0.25 / length]
    const left = rooms.some(({ poly }) => pointInPoly(...add(mid, normal), poly))
    const right = rooms.some(({ poly }) => pointInPoly(...minus(mid, normal), poly))
    if (left !== right) wall.outside = left ? 'right' : 'left'
  }
}

export function newCollectionHome(source: HomeSpec, name: string, traced: boolean): HomeSpec {
  const next = clone(source)
  next.id = CUSTOM_HOME_PREFIX + crypto.randomUUID()
  next.name = name
  next.collection = 'My homes'
  if (!traced) {
    if (hasLaInteriors(source)) next.interiorStyles = 'la-rebuild'
    return next
  }
  delete next.interiorStyles
  if (next.levels.length > 1) {
    for (const level of next.levels) markPerimeter(level)
    return updatePlanGeometry(next, next.roofs.length === 0)
  }
  const level = next.levels[0]
  const points = Object.values(level.corners)
  const minX = Math.min(...points.map(([x]) => x)), maxX = Math.max(...points.map(([x]) => x))
  const minZ = Math.min(...points.map(([, z]) => z)), maxZ = Math.max(...points.map(([, z]) => z))
  const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2
  const w = maxX - minX, d = maxZ - minZ
  const span = Math.max(w, d, 5)
  const rooms = roomGeometry(level)
  next.facts = { beds: level.rooms.filter((r) => r.kind === 'bed').length,
    baths: level.rooms.filter((r) => r.kind === 'bath').length, stories: 1,
    sqft: Math.round(rooms.reduce((sum, room) => sum + room.area, 0) * 10.7639),
    width: feetInches(w), depth: feetInches(d) }
  next.views = [
    { id: 'hero', name: 'Exterior', mode: 'orbit', pos: [x + span, span * 0.6, z + span * 1.25], target: [x, 1, z] },
    { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [x + span * 0.65, span * 1.4, z + span * 0.85], target: [x, 0, z] },
  ]
  if (rooms.length) {
    markPerimeter(level)
    const eave = level.elevation + level.ceiling
    if (!next.roofs.length) next.roofs = [{ id: 'roof', kind: 'flat', x, z, w, d, eave, ridge: eave, dir: 's', overhang: { n: 0.3, e: 0.3, s: 0.3, w: 0.3 } }]
  }
  return next
}
