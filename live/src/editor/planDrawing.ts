import type { DrawingAction } from './PlanCanvas'
import type { DrawingUnderlay } from './drawingImport'
import type { FurnitureItem, HomeSpec, LevelSpec, OpeningSpec, PlanDimension, V2 } from '../model/spec'
import type { WallFrame } from '../builder/walls'
import { roofPlanes } from '../builder/roofs'
import type { ItemBounds } from '../model/lint'
import { pointInPoly } from '../builder/geo'
import { ITEM_FINISHES } from '../furniture/catalog'
import { authoredWallId, distance, feetInches, lerp, offset, planDimension, roomGeometry, visibleOpenings } from './planGeometry'
import type { AlignmentGuide, facadeDimensions } from './planGeometry'
import type { roofFootprint } from './drafting'

export type Selection = { kind: 'corner' | 'wall' | 'opening' | 'room' | 'furniture' | 'dimension'; id: string; wallId?: string }
export type PlanView = { x: number; y: number; scale: number }
export type PlanItem = { item: FurnitureItem; box: ItemBounds }
export type PlanRoom = ReturnType<typeof roomGeometry>[number]

const paper = '#eef2ed'
const accent = '#f5cf92'
const warning = '#ffc0ab'
const roomFills: Partial<Record<PlanRoom['room']['kind'], string>> = {
  bed: '#b7d9db17', bath: '#a8cbd529', laundry: '#a8cbd524', garage: '#d2d7da0e',
  hall: '#d6ddcb1a', entry: '#d6ddcb1a', closet: '#b7d9db13',
}
const font = '"Chakra Petch", system-ui, sans-serif'

type Ctx = CanvasRenderingContext2D
function path(ctx: Ctx, pts: V2[], close = false) {
  ctx.beginPath()
  ctx.moveTo(...pts[0])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i])
  if (close) ctx.closePath()
}
function line(ctx: Ctx, a: V2, b: V2) { path(ctx, [a, b]); ctx.stroke() }

function drawOpening(ctx: Ctx, f: WallFrame, o: OpeningSpec, s0: number, s1: number, u: number, color: string, rooms: PlanRoom[]) {
  const h = f.t / 2
  const at = (s: number, n = 0) => offset(offset(f.a, f.dir, s), f.nl, n)
  ctx.strokeStyle = color
  ctx.lineWidth = 0.9 * u
  line(ctx, at(s0, -h), at(s0, h))
  line(ctx, at(s1, -h), at(s1, h))
  if (o.kind === 'window') {
    for (const n of f.t < 4 * u ? [-h, h] : [-h, 0, h]) line(ctx, at(s0, n), at(s1, n))
    for (let i = 1; (s1 - s0) > 18 * u && i < (o.panes ?? 1); i++) {
      const s = s0 + (s1 - s0) * i / o.panes!
      line(ctx, at(s, -h), at(s, h))
    }
  } else if (o.kind === 'slider') {
    const mid = (s0 + s1) / 2
    line(ctx, at(s0, h * 0.5), at(mid + 0.05, h * 0.5))
    line(ctx, at(mid - 0.05, -h * 0.5), at(s1, -h * 0.5))
  } else if (o.kind === 'door' || o.kind === 'pivot') {
    const mid = (s0 + s1) / 2
    const interior = f.nOut && !o.interior ? (f.wall.outside === 'left' ? -1 : 1)
      : rooms.some(({ poly }) => pointInPoly(...at(mid, h + 0.2), poly)) ? 1 : -1
    const side = (o.swing === 'out' ? -1 : 1) * interior
    const hand = o.hinge === 'end' ? -1 : 1
    const hinge = at(hand === 1 ? s0 : s1, side * h)
    const width = s1 - s0
    const angle = Math.atan2(hand * f.dir[1], hand * f.dir[0])
    const open = angle - side * hand * Math.PI / 2
    const leaf = offset(hinge, f.nl, side * width)
    ctx.lineWidth = 1.1 * u
    line(ctx, hinge, leaf)
    ctx.globalAlpha = 0.82
    ctx.beginPath()
    ctx.arc(...hinge, width, angle, open, side * hand > 0)
    ctx.stroke()
    ctx.globalAlpha = 1
  } else if (o.kind === 'garage') {
    line(ctx, at(s0, -h * 0.55), at(s1, -h * 0.55))
    line(ctx, at(s0, h * 0.55), at(s1, h * 0.55))
  }
}

function drawFurniture(ctx: Ctx, { item, box }: PlanItem, u: number, selected: boolean, collision: boolean) {
  const w = box.max[0] - box.min[0], d = box.max[2] - box.min[2]
  if (w < 0.003 || d < 0.003) return
  ctx.save()
  ctx.translate(item.x, item.z)
  ctx.rotate(-(item.rot ?? 0) * Math.PI / 180)
  ctx.translate(box.min[0], box.min[2])
  const finish = (['fabric', 'wood', 'metal'] as const).flatMap((kind) => {
    const key = item.p?.[`${kind}Finish`]
    return typeof key === 'string' && Object.hasOwn(ITEM_FINISHES[kind], key) ? [ITEM_FINISHES[kind][key].color] : []
  })[0]
  ctx.fillStyle = collision ? '#ffab852e' : finish ? `${finish}${selected ? '80' : '54'}` : selected ? '#f5cf922c' : '#bccbd319'
  ctx.strokeStyle = collision ? warning : selected ? accent : '#c7d5d9a1'
  ctx.lineWidth = (selected ? 1.5 : 0.78) * u
  const type = item.type.toLowerCase()
  const round = /stool|lamp|plant|vase|pendant|toilet/.test(type)
  ctx.beginPath()
  if (round) ctx.ellipse(w / 2, d / 2, w / 2, d / 2, 0, 0, 2 * Math.PI)
  else ctx.rect(0, 0, w, d)
  if (type === 'rug') ctx.setLineDash([3 * u, 2 * u])
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([])
  if (Math.max(w, d) / u > 21 && Math.min(w, d) / u > 11) {
    const detail = (x: number, z: number, dw: number, dd: number) => ctx.strokeRect(x * w, z * d, dw * w, dd * d)
    ctx.globalAlpha = 0.72
    if (type === 'bed') {
      detail(0.09, 0.06, 0.37, 0.22)
      detail(0.54, 0.06, 0.37, 0.22)
      line(ctx, [0, d * 0.38], [w, d * 0.38])
    } else if (/sofa|armchair|outdoorchair|lounge_chair/.test(type)) {
      detail(0.12, 0.24, 0.76, 0.7)
      if (type.includes('sofa')) for (const x of [0.37, 0.63]) line(ctx, [x * w, d * 0.24], [x * w, d * 0.94])
    } else if (/tub|table|diningset|vanity|island|kitchenrun|shower/.test(type)) {
      detail(0.1, 0.13, 0.8, 0.74)
      if (/vanity|island|kitchen/.test(type)) detail(0.24, 0.28, 0.2, 0.44)
      if (type === 'diningset') for (const x of [0.29, 0.5, 0.71]) {
        detail(x - 0.07, 0.03, 0.14, 0.17)
        detail(x - 0.07, 0.8, 0.14, 0.17)
      }
    } else if (round) {
      line(ctx, [w * 0.25, d / 2], [w * 0.75, d / 2])
      line(ctx, [w / 2, d * 0.25], [w / 2, d * 0.75])
    } else {
      line(ctx, [w * 0.12, d * 0.28], [w * 0.88, d * 0.28])
    }
  }
  ctx.restore()
}

function stair(ctx: Ctx, from: V2, to: V2, width: number, steps: number, u: number, down: boolean) {
  const run = distance(from, to)
  if (run < 0.05) return
  ctx.save()
  ctx.translate(...from)
  ctx.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]))
  ctx.strokeStyle = '#c5d0d0a8'
  ctx.lineWidth = 0.8 * u
  ctx.strokeRect(0, -width / 2, run, width)
  for (let i = 1; i < steps; i++) line(ctx, [run * i / steps, -width / 2], [run * i / steps, width / 2])
  ctx.strokeStyle = paper
  const a = run * 0.12, b = run * 0.88, tip = Math.min(width * 0.25, 6 * u)
  line(ctx, [a, 0], [b, 0])
  path(ctx, [[b - tip, -tip], [b, 0], [b - tip, tip]])
  ctx.stroke()
  if (run / u > 45) {
    ctx.fillStyle = paper
    ctx.font = `600 ${8 * u}px ${font}`
    ctx.textAlign = 'left'
    ctx.fillText(down ? 'DN' : 'UP', a, -width / 2 - 3 * u)
  }
  ctx.restore()
}

function dimension(ctx: Ctx, f: ReturnType<typeof facadeDimensions>[number], u: number, color: string, authored?: PlanDimension) {
  const { a, b, dir, n, halfThickness } = f
  const length = distance(a, b)
  if (!authored && length / u < 26) return
  const shift = authored ? Math.abs(authored.offset) : halfThickness + 15 * u
  const p = offset(a, n, shift), q = offset(b, n, shift)
  ctx.lineWidth = 0.75 * u
  ctx.strokeStyle = color
  for (const [pt, end] of [[a, p], [b, q]]) {
    line(ctx, offset(pt, n, halfThickness + 3 * u), offset(end, n, 4 * u))
    line(ctx, offset(offset(end, n, -2.7 * u), dir, -2.7 * u), offset(offset(end, n, 2.7 * u), dir, 2.7 * u))
  }
  line(ctx, p, q)
  const c = offset(lerp(p, q, 0.5), n, 7 * u)
  ctx.save()
  ctx.translate(...c)
  ctx.rotate(Math.atan2(dir[1], dir[0]) + (dir[0] < -1e-6 || (Math.abs(dir[0]) < 1e-6 && dir[1] > 0) ? Math.PI : 0))
  ctx.font = `600 ${(authored ? 11 : 9) * u}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = '#202b32'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3 * u
  const label = authored?.text ?? feetInches(length)
  ctx.strokeText(label, 0, 0)
  ctx.fillStyle = color
  ctx.fillText(label, 0, 0)
  ctx.restore()
}

function roomLabel(ctx: Ctx, { room, poly, area, center }: PlanRoom, u: number, selected: boolean) {
  const [x, z] = center
  const edges = poly.flatMap(([a, b], i) => {
    const [c, d] = poly[(i + 1) % poly.length]
    return (b > z) === (d > z) ? [] : [a + (c - a) * (z - b) / (d - b)]
  })
  const left = Math.max(...edges.filter((p) => p < x))
  const right = Math.min(...edges.filter((p) => p > x))
  const available = Math.max(0, 2 * Math.min(x - left, right - x) - 5 * u)
  const name = room.name.toUpperCase()
  let size = area / (u * u) > 3500 ? 12 : 10
  const wrap = () => {
    ctx.font = `600 ${size * u}px ${font}`
    const words = name.split(' ')
    const lines = [words.shift() ?? '']
    for (const word of words) {
      const last = lines.at(-1)!
      if (ctx.measureText(last + ' ' + word).width > available) lines.push(word)
      else lines[lines.length - 1] = last + ' ' + word
    }
    return lines
  }
  const fits = (lines: string[]) => lines.length <= 3 && lines.every((s) => ctx.measureText(s).width <= available + 2 * u)
  let lines = wrap()
  while (!fits(lines) && size > 8) { size--; lines = wrap() }
  if (!selected && (area / (u * u) < 370 || !fits(lines))) return
  const nameY = z - (lines.length * (size + 1) / 2) * u
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const label = (text: string, y: number, color: string) => {
    ctx.strokeStyle = '#20292e'
    ctx.lineWidth = 2.6 * u
    ctx.lineJoin = 'round'
    ctx.strokeText(text, x, y)
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
  }
  lines.forEach((s, i) => label(s, nameY + i * (size + 1) * u, selected ? accent : paper))
  ctx.font = `500 ${Math.min(9, size) * u}px ${font}`
  const areaLabel = `${Math.round(area * 10.7639104).toLocaleString('en-US')} sq ft`
  if (ctx.measureText(areaLabel).width <= available) {
    label(areaLabel, nameY + lines.length * (size + 1) * u + u, '#c4d1d4')
  }
}

export interface Drawing {
  highlightGrid?: boolean
  spec: HomeSpec
  level: LevelSpec
  rooms: PlanRoom[]
  items: PlanItem[]
  frames: WallFrame[]
  dimensions: ReturnType<typeof facadeDimensions>
  wallIds: Set<string>
  selection: Selection | null
  hover: Selection | null
  view: PlanView
  width: number
  height: number
  chain: V2 | null
  end: V2 | null
  guides: AlignmentGuide[]
  measured: PlanDimension | null
  draftStart: V2 | null
  roofDraft: ReturnType<typeof roofFootprint> | null
  opening: { wallId: string; at: number; width: number } | null
  collision: boolean
  ghosts: (PlanItem & { warning: boolean })[]
  roof: boolean
  drawing?: DrawingUnderlay
  drawingAction: DrawingAction | null
  drawingPoints: V2[]
  drawingHover: V2 | null
  site: boolean
}

export function drawPlan(ctx: Ctx, data: Drawing) {
  const { spec, level, rooms, items, frames, dimensions, wallIds, selection, hover, view, width, height, chain, end, opening, collision, roof, ghosts } = data
  const { x, y, scale } = view
  const u = 1 / scale
  const selected = (kind: Selection['kind'], id: string) => selection?.kind === kind && selection.id === id
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  if (data.drawing) {
    const { image, centre, rotation, metresPerPixel, opacity } = data.drawing
    const w = image.width * metresPerPixel, h = image.height * metresPerPixel
    ctx.save()
    ctx.translate(...centre)
    ctx.rotate(rotation * Math.PI / 180)
    ctx.globalAlpha = opacity
    ctx.drawImage(image, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
  const gridStep = scale < 15 ? Math.max(2, 2 ** Math.ceil(Math.log2(3 / scale))) : 1
  const x0 = -x * u, x1 = (width - x) * u, y0 = -y * u, y1 = (height - y) * u
  ctx.strokeStyle = data.highlightGrid ? '#d0e5e338' : '#d0e5e309'
  ctx.lineWidth = 0.6 * u
  for (let i = Math.ceil(x0 / gridStep) * gridStep; i < x1; i += gridStep) line(ctx, [i, y0], [i, y1])
  for (let j = Math.ceil(y0 / gridStep) * gridStep; j < y1; j += gridStep) line(ctx, [x0, j], [x1, j])
  const boundary = data.site ? spec.site.boundary : undefined
  if (boundary && data.drawingAction !== 'lot') {
    path(ctx, boundary, true)
    ctx.fillStyle = '#92e9b428'
    ctx.fill()
    ctx.strokeStyle = '#9ce8b8'
    ctx.lineWidth = 2 * u
    ctx.stroke()
    const slope = spec.site.slope
    if (slope?.grade && data.drawingAction !== 'slope') {
      const centre = boundary.reduce<V2>((sum, [x, z]) => [sum[0] + x / boundary.length, sum[1] + z / boundary.length], [0, 0])
      const a = slope.toward * Math.PI / 180
      const dir: V2 = [Math.sin(a), Math.cos(a)]
      const end = offset(centre, dir, 30 * u)
      line(ctx, offset(centre, dir, -25 * u), end)
      path(ctx, [offset(end, [Math.sin(a - 0.5), Math.cos(a - 0.5)], -10 * u), end,
        offset(end, [Math.sin(a + 0.5), Math.cos(a + 0.5)], -10 * u)])
      ctx.stroke()
    }
  }
  const index = spec.levels.indexOf(level)
  if (index === 0) for (const p of spec.platforms ?? []) {
    if (p.poly.length < 3) continue
    path(ctx, p.poly, true)
    ctx.fillStyle = '#a1bdac0d'
    ctx.fill()
    ctx.strokeStyle = '#cbdccc60'
    ctx.lineWidth = 0.85 * u
    ctx.setLineDash([4 * u, 3 * u])
    ctx.stroke()
    ctx.setLineDash([])
    for (const s of p.stairs ?? []) stair(ctx, s.from, s.to, s.width, Math.max(3, Math.round(distance(s.from, s.to) / 0.3)), u, true)
  }
  for (const { room, poly } of rooms) {
    path(ctx, poly, true)
    ctx.fillStyle = selected('room', room.id) ? '#f5cf9233' : roomFills[room.kind] ?? '#f1d3a816'
    ctx.fill()
  }
  for (const f of items) drawFurniture(ctx, f, u, selected('furniture', f.item.id), collision && selected('furniture', f.item.id))
  for (const ghost of ghosts) drawFurniture(ctx, ghost, u, true, ghost.warning)
  for (const s of spec.levels[index - 1]?.stairs ?? []) {
    stair(ctx, s.to, s.from, s.width, Math.max(1, Math.round((level.elevation - spec.levels[index - 1].elevation) / 0.175)), u, true)
  }
  for (const s of level.stairs ?? []) {
    const rise = (spec.levels[index + 1]?.elevation ?? level.elevation + level.ceiling) - level.elevation
    stair(ctx, s.from, s.to, s.width, Math.max(1, Math.round(rise / 0.175)), u, false)
  }

  // The end faces meet around the center of a T-junction, leaving a small
  // polygon between the adjoining wall bands when viewed from above.
  if (level.preserveWallThickness) {
    const ends = new Map<string, V2[]>()
    for (const f of frames) {
      for (const [index, id] of [f.wall.a, f.wall.b].entries()) {
        const points = ends.get(id) ?? []
        points.push(f.left[index], f.right[index])
        ends.set(id, points)
      }
    }
    ctx.fillStyle = '#aabdbc'
    for (const [id, points] of ends) {
      if (points.length < 6) continue
      const [x, z] = level.corners[id]
      path(ctx, points.sort((a, b) => Math.atan2(a[1] - z, a[0] - x) - Math.atan2(b[1] - z, b[0] - x)), true)
      ctx.fill()
    }
  }
  for (const f of frames) {
    const id = authoredWallId(f.wall.id, wallIds)
    const cuts = visibleOpenings(f)
    const side = (s: number, left: boolean): V2 => {
      const face = left ? f.left : f.right
      if (s === 0) return face[0]
      if (s === f.len) return face[1]
      return offset(offset(f.a, f.dir, s), f.nl, f.t / 2 * (left ? 1 : -1))
    }
    ctx.fillStyle = selected('wall', id) ? accent
      : f.exterior ? '#f1f3ed' : f.wall.low ? '#859994' : data.drawing ? '#c4f4d8' : '#aabdbc'
    const solid = (a: number, b: number) => {
      if (b - a < 0.001) return
      path(ctx, [side(a, true), side(b, true), side(b, false), side(a, false)], true)
      ctx.fill()
    }
    let cursor = 0
    for (const cut of cuts) { solid(cursor, cut.start); cursor = Math.max(cursor, cut.end) }
    solid(cursor, f.len)
    for (const { opening: o, start, end: stop } of cuts) drawOpening(ctx, f, o, start, stop, u, selected('opening', o.id) ? accent : o.kind === 'window' || o.kind === 'slider' ? '#bce3ed' : '#edf1ee', rooms)
  }

  const column = ([x, z]: V2, size: number) => ctx.fillRect(x - size / 2, z - size / 2, size, size)
  ctx.fillStyle = '#364b50'
  for (const { at, size } of level.columns ?? []) column(at, size)
  if (index === 0) for (const r of spec.roofs) {
    for (const at of r.posts ?? []) column(at, r.postSize ?? 0.14)
  }
  if (roof) for (const r of spec.roofs) {
    const planes = roofPlanes(r)
    ctx.strokeStyle = '#8ce4e6'
    ctx.lineWidth = 1.15 * u
    for (const [i, p] of planes.entries()) {
      const at = (c: number, t: number) => offset(offset(p.origin, p.c, c), p.t, t)
      const left = p.c0 - p.ohC0, right = p.c1 + p.ohC1
      const high = -p.ohHigh, low = p.span + p.ohLow
      ctx.setLineDash([5 * u, 3 * u])
      path(ctx, [at(left, high), at(left, low), at(right, low), at(right, high)])
      ctx.stroke()
      if (!p.ridgeEdge) line(ctx, at(right, high), at(left, high))
      ctx.setLineDash([])
      if (p.ridgeEdge && i === 0) line(ctx, at(right, 0), at(left, 0))
      if (r.kind !== 'flat' && p.span > 14 * u) {
        const mid = (p.c0 + p.c1) / 2
        const tip = at(mid, p.span * 0.68)
        const tail = p.span * 0.68 - 4 * u
        line(ctx, at(mid, p.span * 0.38), tip)
        path(ctx, [at(mid - 4 * u, tail), tip, at(mid + 4 * u, tail)])
        ctx.stroke()
      }
    }
  }
  for (const r of rooms) roomLabel(ctx, r, u, selected('room', r.room.id))
  for (const f of dimensions) {
    const sameRun = ({ a, b }: PlanDimension) => Math.min(
      distance(a, f.a) + distance(b, f.b), distance(a, f.b) + distance(b, f.a),
    ) < 0.01
    if (!level.dimensions?.some(sameRun) && (!data.measured || !sameRun(data.measured))) dimension(ctx, f, u, '#b4c4c8')
  }
  for (const [i, authored] of (level.dimensions ?? []).entries()) {
    const frame = planDimension(authored.a, authored.b, authored.offset)
    if (frame) dimension(ctx, frame, u, selected('dimension', String(i)) ? accent : '#d9e6e7', authored)
  }
  if (data.measured) {
    const draft = data.measured
    const frame = planDimension(draft.a, draft.b, draft.offset)
    if (frame) dimension(ctx, frame, u, accent, draft)
  }
  const wall = level.walls.find((w) => selected('wall', w.id))
  if (wall && !wall.outside) {
    const a = level.corners[wall.a], b = level.corners[wall.b], len = distance(a, b)
    if (len > 0) {
      const dir: V2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      dimension(ctx, { a, b, dir, n: [-dir[1], dir[0]], halfThickness: (wall.thickness ?? 0.12) / 2 }, u, accent)
    }
  }
  const handles = new Set(wall ? [wall.a, wall.b] : [])
  if (selection?.kind === 'corner') handles.add(selection.id)
  if (hover?.kind === 'corner') handles.add(hover.id)
  const drawDot = (p: V2, radius: number) => {
    ctx.beginPath()
    ctx.arc(...p, radius * u, 0, 2 * Math.PI)
    ctx.fillStyle = '#253034'
    ctx.fill()
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.6 * u
    ctx.stroke()
  }
  for (const id of handles) if (level.corners[id]) drawDot(level.corners[id], 4)
  ctx.strokeStyle = '#8ce4e6'
  ctx.lineWidth = 1.3 * u
  ctx.setLineDash([4 * u, 3 * u])
  for (const guide of data.guides) line(ctx, guide.from, guide.to)
  ctx.setLineDash([])
  for (const guide of data.guides) drawDot(guide.from, 2.5)
  if (data.roofDraft) {
    const { x, z, w, d } = data.roofDraft
    ctx.fillStyle = '#f5cf9226'
    ctx.fillRect(x - w / 2, z - d / 2, w, d)
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.5 * u
    ctx.strokeRect(x - w / 2, z - d / 2, w, d)
  }
  if (data.draftStart) drawDot(data.draftStart, 4)
  if (data.measured) drawDot(data.measured.b, 4)
  if (chain) drawDot(chain, 4)
  if (end) {
    if (chain) {
      ctx.strokeStyle = accent
      ctx.lineWidth = 1.4 * u
      ctx.setLineDash([5 * u, 3 * u])
      line(ctx, chain, end)
      ctx.setLineDash([])
      const ruler = planDimension(chain, end, 17 * u)
      if (ruler) dimension(ctx, ruler, u, accent, { a: chain, b: end, offset: 17 * u })
    }
    drawDot(end, 3)
  }
  if (opening) {
    const w = level.walls.find((w) => w.id === opening.wallId)!
    const a = level.corners[w.a], b = level.corners[w.b], len = distance(a, b)
    ctx.strokeStyle = accent
    ctx.lineWidth = 3 * u
    line(ctx, lerp(a, b, (opening.at - opening.width / 2) / len), lerp(a, b, (opening.at + opening.width / 2) / len))
  }
  if (data.drawingAction && data.drawingPoints.length) {
    const { drawingPoints: points, drawingHover: next, drawingAction: action } = data
    const color = action === 'lot' || action === 'slope' ? '#9ce8b8' : accent
    ctx.strokeStyle = color
    ctx.lineWidth = 2 * u
    path(ctx, points)
    ctx.stroke()
    if (next && (action === 'lot' || action === 'room' || points.length === 1)) {
      ctx.setLineDash([5 * u, 4 * u])
      line(ctx, points.at(-1)!, next)
      ctx.setLineDash([])
    }
    for (const p of points) drawDot(p, 4)
  }
  ctx.restore()

  // The north marker and graphic scale sit in the sheet margin and stay readable during zoom.
  ctx.save()
  ctx.strokeStyle = '#c3d0d1'
  ctx.fillStyle = paper
  ctx.lineWidth = 1
  ctx.font = `600 11px ${font}`
  ctx.textAlign = 'center'
  const nx = 25, ny = 39
  ctx.fillText('N', nx, ny - 17)
  path(ctx, [[nx, ny - 11], [nx + 6, ny + 9], [nx, ny + 5], [nx - 6, ny + 9]], true)
  ctx.stroke()
  path(ctx, [[nx, ny - 11], [nx, ny + 5], [nx - 6, ny + 9]], true)
  ctx.fill()
  const ft = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find((n) => n * 0.3048 * scale >= 42) ?? 2000
  const bar = ft * 0.3048 * scale, sx = 18, sy = height - 22
  ctx.font = `500 10px ${font}`
  for (const [a, text] of [[0, '0'], [bar, `${ft} ft`]] as const) ctx.fillText(text, sx + a, sy - 6)
  ctx.strokeRect(sx, sy, bar, 4)
  ctx.fillRect(sx, sy, bar / 2, 4)
  ctx.restore()
}
