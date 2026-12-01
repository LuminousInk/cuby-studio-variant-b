import { COLOR_TARGETS, PAINT_FINISHES, type SurfaceColors } from '../model/surfaceColor'
import { DESIGNER_CHIPS } from './luxuryColorMath'
import { hasLaInteriors, LA_REBUILD_STYLES, laInteriorStyle } from '../model/homes/laRebuildStyles'
import { assetUrl } from '../engine/materials'
import { packageGroups } from '../model/configuration'
import type { Upgrades } from '../model/configuration'
import type { Engine } from '../engine/Engine'
import type { Finishes, HomeSpec, LevelSpec, OpeningSpec, RoomSpec, V2, ViewSpec, WallSpec } from '../model/spec'
import { normalizeLevel } from '../builder/normalize'
import { wallFrames, type WallFrame } from '../builder/walls'
import { pointInPoly, signedArea } from '../builder/geo'
import { saveFile } from './save'
import { FINISH_TITLES, finishLabel, finishSwatch } from './state'
import { authoredStyle, EXTERIOR_SLOT_LABELS, exteriorStyle, exteriorZones } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import { stereographic, sunDiagram } from '../sun/diagram'
import { SEASONS } from '../sun/solar'
import { comparisonDates, compass, DEFAULT_STUDY, roomKey, runSunStudy } from '../sun/study'
import type { StudySettings } from '../sun/study'
import type { DaySun, WindowSun } from '../sun/sunHours'

declare global {
  interface Window { __lastBrochure?: Uint8Array }
}

type Doc = import('jspdf').jsPDF
type Pt = [number, number]
interface Box { x: number; y: number; w: number; h: number }

const PW = 297
const M = 18
const RIGHT = PW - M
const INK = '#17181a'
const MUTED = '#6b6b6b'
const HAIR = '#d8d5cf'
const WALL = '#1b1d1f'
const WALL_LOW = '#a8a39b'
const ROOM = '#f4f2ec'
const SOFT = '#efebe3'
const GLASS = '#8a97a4'

// jsPDF sizes fonts in points regardless of the document unit
const pt = (n: number) => n
const mm2sf = (m2: number) => m2 * 10.7639
const sf = (n: number) => Math.round(n).toLocaleString('en-US')

// --------------------------------------------------------------------------------------------
// low-level drawing
// --------------------------------------------------------------------------------------------

function text(doc: Doc, str: string, x: number, y: number, o: { size?: number; style?: string; color?: string; space?: number; align?: 'left' | 'right' | 'center' } = {}): void {
  const { size = pt(8), style = 'normal', color = INK, space = 0, align = 'left' } = o
  doc.setFont('helvetica', style)
  doc.setFontSize(size)
  doc.setCharSpace(space)
  const w = doc.getTextWidth(str) + space * Math.max(0, str.length - 1)
  const px = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  doc.setTextColor(color)
  doc.text(str, px, y)
  doc.setCharSpace(0)
}

function poly(doc: Doc, pts: Pt[], close = true): void {
  if (!pts.length) return
  doc.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) doc.lineTo(pts[i][0], pts[i][1])
  if (close) doc.close()
}

function fillPoly(doc: Doc, pts: Pt[], color: string): void {
  doc.setFillColor(color)
  poly(doc, pts)
  doc.fill()
}

function line(doc: Doc, a: Pt, b: Pt, color: string, width: number, dash: number[] = []): void {
  doc.setDrawColor(color)
  doc.setLineWidth(width)
  doc.setLineDashPattern(dash, 0)
  doc.line(a[0], a[1], b[0], b[1])
  doc.setLineDashPattern([], 0)
}

function hairline(doc: Doc, x0: number, y0: number, x1: number, y1: number): void {
  line(doc, [x0, y0], [x1, y1], HAIR, 0.25)
}

// --------------------------------------------------------------------------------------------
// page furniture
// --------------------------------------------------------------------------------------------

function footer(doc: Doc, home: HomeSpec, page: number, total: number): void {
  hairline(doc, M, 201.5, RIGHT, 201.5)
  text(doc, `CUBY STUDIO · ${home.collection.toUpperCase()} COLLECTION`, M, 205.6, { size: pt(6), color: MUTED, space: 0.4 })
  text(doc, `${String(page).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, RIGHT, 205.6, { size: pt(6), color: MUTED, space: 0.4, align: 'right' })
}

function header(doc: Doc, home: HomeSpec, title: string, meta: string): void {
  text(doc, `CUBY STUDIO · ${home.collection.toUpperCase()} COLLECTION`, M, 19, { size: pt(6.4), color: MUTED, space: 0.55 })
  text(doc, title, M, 30.6, { size: pt(22), style: 'bold', color: INK, space: 0.15 })
  text(doc, meta, RIGHT, 30, { size: pt(7.2), color: MUTED, space: 0.35, align: 'right' })
}

// --------------------------------------------------------------------------------------------
// page 1 — cover
// --------------------------------------------------------------------------------------------

function drawCover(doc: Doc, home: HomeSpec, cover: string): void {
  const band = 140
  if (cover) {
    try { doc.addImage(cover, 'JPEG', 0, 0, PW, band) } catch { /* leave the band off if the capture is unusable */ }
  } else {
    doc.setFillColor(SOFT)
    doc.rect(0, 0, PW, band, 'F')
  }

  // brand chip over the hero
  const chip = 'CUBY STUDIO'
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(pt(6.2))
  doc.setCharSpace(0.9)
  const chipW = doc.getTextWidth(chip) + 0.9 * (chip.length - 1) + 10
  doc.setCharSpace(0)
  doc.setFillColor('#ffffff')
  doc.roundedRect(M - 4, 11, chipW, 8.4, 1, 1, 'F')
  text(doc, chip, M + 1, 16.4, { size: pt(6.2), style: 'bold', color: INK, space: 0.9 })

  const left = M
  const colW = 156

  text(doc, `CUBY STUDIO · ${home.collection.toUpperCase()} COLLECTION`, left, 152, { size: pt(6.6), color: MUTED, space: 0.5 })

  let nameSize = pt(24)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(nameSize)
  while (nameSize > pt(14) && doc.getTextWidth(home.name.toUpperCase()) > colW) {
    nameSize -= pt(0.6)
    doc.setFontSize(nameSize)
  }
  text(doc, home.name.toUpperCase(), left, 166, { size: nameSize, style: 'bold', color: INK, space: 0.2 })
  text(doc, home.tagline, left, 174, { size: pt(9.6), color: MUTED })

  hairline(doc, left, 179, left + 140, 179)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(pt(8.4))
  const desc = doc.splitTextToSize(home.description, colW) as string[]
  desc.slice(0, 2).forEach((ln, i) => text(doc, ln, left, 185 + i * 4.5, { size: pt(8.4), color: INK }))

  const extras = (home.facts.extra ?? []).join('   ·   ')
  if (extras) text(doc, extras.toUpperCase(), left, 196.5, { size: pt(6.2), color: MUTED, space: 0.28 })

  // facts, two columns
  const f = home.facts
  const facts: [string, string][] = [
    ['Bedrooms', String(f.beds)],
    ['Bathrooms', String(f.baths)],
    ['Living area', `${sf(f.sqft)} SF`],
    ['Stories', String(f.stories)],
    ['Dimensions', `${f.width} × ${f.depth}`],
    ['Collection', home.collection],
  ]
  const colX = [182, 233]
  facts.forEach(([label, value], i) => {
    const x = colX[i % 2]
    const y = 150 + Math.floor(i / 2) * 16
    text(doc, label.toUpperCase(), x, y, { size: pt(6), color: MUTED, space: 0.4 })
    text(doc, value, x, y + 8, { size: pt(11), style: 'bold', color: INK, space: 0.05 })
  })

}

// --------------------------------------------------------------------------------------------
// page 2 — floor plans
// --------------------------------------------------------------------------------------------

function roomPoly(level: LevelSpec, room: RoomSpec): V2[] {
  return room.poly.map((id) => level.corners[id]).filter(Boolean)
}

function levelArea(level: LevelSpec): number {
  let a = 0
  for (const r of level.rooms) a += Math.abs(signedArea(roomPoly(level, r)))
  return mm2sf(a)
}

function lerp2(a: V2, b: V2, k: number): V2 {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
}

function swatchHexes(k: keyof Finishes, v: string): string[] {
  return finishSwatch(k, v).match(/#[0-9a-fA-F]{6}/g) ?? []
}

function roomProbe(level: LevelSpec, x: number, z: number): RoomSpec | undefined {
  return level.rooms.find((r) => pointInPoly(x, z, roomPoly(level, r)))
}

function segDist(px: number, pz: number, a: V2, b: V2): number {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz
  if (l2 < 1e-9) return Math.hypot(px - a[0], pz - a[1])
  let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / l2
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t))
}

/** a spot inside `poly` where a w x h rectangle (in polygon units) fits with the most clearance */
function labelPoint(poly: V2[], w: number, h: number): V2 | null {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
  const inside = (x: number, z: number): boolean =>
    pointInPoly(x, z, poly) &&
    pointInPoly(x - w / 2, z - h / 2, poly) && pointInPoly(x + w / 2, z - h / 2, poly) &&
    pointInPoly(x - w / 2, z + h / 2, poly) && pointInPoly(x + w / 2, z + h / 2, poly)
  const clearance = (x: number, z: number): number => {
    let d = Infinity
    for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(x, z, poly[i], poly[(i + 1) % poly.length]))
    return d
  }
  let best: V2 | null = null, bestScore = -Infinity
  const N = 18
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = x0 + ((x1 - x0) * i) / N, z = z0 + ((z1 - z0) * j) / N
    if (!inside(x, z)) continue
    const score = clearance(x, z)
    if (score > bestScore) { bestScore = score; best = [x, z] }
  }
  return best
}

function drawOpening(doc: Doc, level: LevelSpec, fr: WallFrame, op: OpeningSpec, P: (x: number, z: number) => Pt): void {
  const a = fr.a, d = fr.dir, nl = fr.nl, t = fr.t
  const c = (s: number): V2 => [a[0] + d[0] * s, a[1] + d[1] * s]
  const s0 = op.at - op.width / 2
  const s1 = op.at + op.width / 2
  const mid = c(op.at)

  if (op.kind === 'window' || op.kind === 'slider') {
    const offs = op.kind === 'slider' ? [-0.075, 0.075] : [0]
    for (const o of offs) {
      const p0: V2 = [c(s0)[0] + nl[0] * o, c(s0)[1] + nl[1] * o]
      const p1: V2 = [c(s1)[0] + nl[0] * o, c(s1)[1] + nl[1] * o]
      line(doc, P(p0[0], p0[1]), P(p1[0], p1[1]), GLASS, 0.3)
    }
    // jamb ticks across the wall thickness
    for (const s of [s0, s1]) {
      const p = c(s)
      const q0: V2 = [p[0] - nl[0] * (t / 2 + 0.05), p[1] - nl[1] * (t / 2 + 0.05)]
      const q1: V2 = [p[0] + nl[0] * (t / 2 + 0.05), p[1] + nl[1] * (t / 2 + 0.05)]
      line(doc, P(q0[0], q0[1]), P(q1[0], q1[1]), WALL, 0.28)
    }
    return
  }
  if (op.kind !== 'door' && op.kind !== 'pivot') return

  // swing toward the inside of the house
  let nIn: V2
  if (fr.nOut) nIn = [-fr.nOut[0], -fr.nOut[1]]
  else {
    const far = t / 2 + 0.5
    const l = roomProbe(level, mid[0] + nl[0] * far, mid[1] + nl[1] * far)
    const r = roomProbe(level, mid[0] - nl[0] * far, mid[1] - nl[1] * far)
    const good = (x?: RoomSpec) => !!x && x.kind !== 'hall' && x.kind !== 'closet'
    nIn = good(r) && !good(l) ? [-nl[0], -nl[1]] : nl
  }
  const hand = op.hinge === 'end' ? -1 : 1
  if (op.hinge && (!fr.nOut || op.interior)) nIn = fr.nOut ?? nl
  if (op.swing === 'out') nIn = [-nIn[0], -nIn[1]]
  const hinge = c(hand === 1 ? s0 : s1)
  const leaf: V2 = [hinge[0] + nIn[0] * op.width, hinge[1] + nIn[1] * op.width]
  line(doc, P(hinge[0], hinge[1]), P(leaf[0], leaf[1]), MUTED, 0.35)

  const a0 = Math.atan2(hand * d[1], hand * d[0])
  const a1 = Math.atan2(nIn[1], nIn[0])
  let delta = a1 - a0
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  const arc: Pt[] = []
  for (let i = 0; i <= 8; i++) {
    const ang = a0 + (delta * i) / 8
    arc.push(P(hinge[0] + Math.cos(ang) * op.width, hinge[1] + Math.sin(ang) * op.width))
  }
  doc.setDrawColor(MUTED)
  doc.setLineWidth(0.28)
  doc.setLineDashPattern([0.7, 0.5], 0)
  poly(doc, arc, false)
  doc.stroke()
  doc.setLineDashPattern([], 0)
}

function drawStairs(doc: Doc, stairs: NonNullable<LevelSpec['stairs']>, P: (x: number, z: number) => Pt): void {
  for (const st of stairs) {
    const dx = st.to[0] - st.from[0], dz = st.to[1] - st.from[1]
    const len = Math.hypot(dx, dz)
    if (len < 1e-3) continue
    const d: V2 = [dx / len, dz / len]
    const n: V2 = [-d[1], d[0]]
    const h = st.width / 2
    const corner = (s: number, side: number): Pt => P(st.from[0] + d[0] * s + n[0] * side, st.from[1] + d[1] * s + n[1] * side)
    fillPoly(doc, [corner(0, -h), corner(len, -h), corner(len, h), corner(0, h)], SOFT)
    const steps = 8
    for (let i = 1; i < steps; i++) {
      const s = (len * i) / steps
      line(doc, corner(s, -h), corner(s, h), '#c3bdb2', 0.22)
    }
    // UP arrow along the run
    const p0 = corner(len * 0.22, 0)
    const p1 = corner(len * 0.8, 0)
    line(doc, p0, p1, MUTED, 0.28)
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1]
    const ul = Math.hypot(ux, uy) || 1
    const bx = p1[0] - (ux / ul) * 1.8, by = p1[1] - (uy / ul) * 1.8
    const px = -(uy / ul) * 1.1, py = (ux / ul) * 1.1
    doc.setFillColor(MUTED)
    doc.triangle(p1[0], p1[1], bx + px, by + py, bx - px, by - py, 'F')
  }
}

function drawLevel(doc: Doc, home: HomeSpec, level: LevelSpec, box: Box): void {
  const L = normalizeLevel(level)
  const frames = wallFrames(L, home.roofs)

  const used = new Set<string>()
  for (const w of L.walls) { used.add(w.a); used.add(w.b) }
  for (const r of L.rooms) for (const id of r.poly) used.add(id)
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity
  const grow = (x: number, z: number) => {
    minx = Math.min(minx, x); maxx = Math.max(maxx, x)
    minz = Math.min(minz, z); maxz = Math.max(maxz, z)
  }
  for (const id of used) {
    const c = L.corners[id]
    if (c) grow(c[0], c[1])
  }
  // platforms and their stairs belong to the level they sit on, and need to fit inside the box too
  const platforms = (home.platforms ?? []).filter((pl) => Math.abs((pl.top ?? 0) - level.elevation) <= 0.7)
  for (const pl of platforms) {
    for (const [x, z] of pl.poly) grow(x, z)
    for (const st of pl.stairs ?? []) { grow(st.from[0], st.from[1]); grow(st.to[0], st.to[1]) }
  }
  if (!Number.isFinite(minx)) return

  const ax = box.x + 7, ay = box.y + 11, aw = box.w - 14, ah = box.h - 26
  const spanX = Math.max(0.5, maxx - minx), spanZ = Math.max(0.5, maxz - minz)
  const s = Math.min(aw / spanX, ah / spanZ)
  const cx = ax + aw / 2, cy = ay + ah / 2
  const midx = (minx + maxx) / 2, midz = (minz + maxz) / 2
  const P = (x: number, z: number): Pt => [cx + (x - midx) * s, cy + (z - midz) * s]

  // platforms / decks belonging to this floor
  for (const pl of platforms) {
    const pts = pl.poly.map(([x, z]) => P(x, z))
    if (pts.length < 3) continue
    fillPoly(doc, pts, '#f1ede6')
    doc.setDrawColor('#bdb6aa')
    doc.setLineWidth(0.3)
    doc.setLineDashPattern([1.3, 1.0], 0)
    poly(doc, pts)
    doc.stroke()
    doc.setLineDashPattern([], 0)
    for (const st of pl.stairs ?? []) {
      const dx = st.to[0] - st.from[0], dz = st.to[1] - st.from[1]
      const len = Math.hypot(dx, dz)
      if (len < 0.3) continue
      const d: V2 = [dx / len, dz / len]
      const n: V2 = [-d[1], d[0]]
      const h = st.width / 2
      const corner = (sv: number, side: number): Pt => P(st.from[0] + d[0] * sv + n[0] * side, st.from[1] + d[1] * sv + n[1] * side)
      fillPoly(doc, [corner(0, -h), corner(len, -h), corner(len, h), corner(0, h)], '#f1ede6')
      doc.setDrawColor('#bdb6aa')
      doc.setLineWidth(0.25)
      for (let i = 1; i < 5; i++) {
        const sv = (len * i) / 5
        const q0 = corner(sv, -h), q1 = corner(sv, h)
        doc.line(q0[0], q0[1], q1[0], q1[1])
      }
      const e0 = corner(0, -h), e1 = corner(len, -h), e2 = corner(len, h), e3 = corner(0, h)
      doc.setLineDashPattern([], 0)
      poly(doc, [e0, e1, e2, e3])
      doc.stroke()
    }
  }

  // room floors
  for (const r of L.rooms) {
    const p = roomPoly(L, r)
    if (p.length < 3) continue
    const pts = p.map(([x, z]) => P(x, z))
    fillPoly(doc, pts, ROOM)
  }

  if (L.stairs) drawStairs(doc, L.stairs, P)

  // walls, with openings cut out
  for (const fr of frames) {
    const w = fr.wall as WallSpec
    const len = fr.len
    const color = w.low ? WALL_LOW : WALL
    const quad = (s0: number, s1: number): void => {
      const k0 = s0 / len, k1 = s1 / len
      const l0 = lerp2(fr.left[0], fr.left[1], k0), l1 = lerp2(fr.left[0], fr.left[1], k1)
      const r0 = lerp2(fr.right[0], fr.right[1], k0), r1 = lerp2(fr.right[0], fr.right[1], k1)
      fillPoly(doc, [P(l0[0], l0[1]), P(l1[0], l1[1]), P(r1[0], r1[1]), P(r0[0], r0[1])], color)
    }
    const ops = [...(w.openings ?? [])].sort((a, b) => a.at - b.at)
    let cursor = 0
    for (const op of ops) {
      const s0 = Math.max(0, op.at - op.width / 2)
      const s1 = Math.min(len, op.at + op.width / 2)
      if (s0 > cursor) quad(cursor, s0)
      cursor = Math.max(cursor, s1)
    }
    if (cursor < len) quad(cursor, len)
  }

  // glazing + door leaves on top of the wall mass
  for (const fr of frames) for (const op of fr.wall.openings ?? []) drawOpening(doc, L, fr, op, P)

  // room names + areas
  for (const r of L.rooms) {
    const p = roomPoly(L, r)
    if (p.length < 3) continue
    const pts = p.map(([x, z]) => P(x, z))
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity
    for (const [x, y] of pts) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y) }
    const bw = bx1 - bx0, bh = by1 - by0
    if (bw < 9 || bh < 6.5) continue

    const name = r.name.toUpperCase()
    const measure = (str: string, size: number): number => {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(pt(size))
      doc.setCharSpace(0.16)
      const w = doc.getTextWidth(str) + 0.16 * Math.max(0, str.length - 1)
      doc.setCharSpace(0)
      return w
    }
    const maxW = bw - 3
    const noStops = name.replace(/[^A-Z0-9 ]/g, '')
    const crops = noStops.split(' ')
    const fit = (size: number): string[] | null => {
      if (measure(name, size) <= maxW) return [name]
      // wrap first so the full name survives ("PRIMARY BATH" over two lines)
      if (crops.length > 1) {
        let cut = 1, best = Infinity
        for (let i = 1; i < crops.length; i++) {
          const a = crops.slice(0, i).join(' '), b = crops.slice(i).join(' ')
          const err = Math.max(measure(a, size), measure(b, size))
          if (err < best) { best = err; cut = i }
        }
        const lines = [crops.slice(0, cut).join(' '), crops.slice(cut).join(' ')]
        if (Math.max(...lines.map((l) => measure(l, size))) <= maxW) return lines
      }
      // otherwise drop leading qualifiers, e.g. "ADU BEDROOM" -> "BEDROOM"
      for (let i = 1; i < crops.length; i++) {
        const cand = crops.slice(i).join(' ')
        if (measure(cand, size) <= maxW) return [cand]
      }
      return null
    }

    let lines: string[] | null = null
    let nameSize = 6.6
    let spot: V2 | null = null
    let blockH = 0
    for (; nameSize >= 4.6; nameSize -= 0.2) {
      const cand = fit(nameSize)
      if (!cand) continue
      const lh = nameSize * 0.3528 * 1.15
      const asc = nameSize * 0.3528 * 0.72
      const h = asc + (cand.length - 1) * lh + 3.4 + 1.2
      if (h > bh - 1.2) continue
      const widest = Math.max(...cand.map((l) => measure(l, nameSize)))
      const found = labelPoint(p, (widest + 1) / s, h / s)
      if (!found) continue
      lines = cand
      spot = found
      blockH = h
      break
    }
    if (!lines || !spot) continue
    const lh = nameSize * 0.3528 * 1.15
    const asc = nameSize * 0.3528 * 0.72
    const pc = P(spot[0], spot[1])
    const firstBase = pc[1] - blockH / 2 + asc
    lines.forEach((l, i) => {
      text(doc, l, pc[0], firstBase + i * lh, { size: pt(nameSize), style: 'bold', color: INK, space: 0.16, align: 'center' })
    })
    text(doc, `${sf(mm2sf(Math.abs(signedArea(p))))} SF`, pc[0], firstBase + (lines.length - 1) * lh + 3.4, { size: pt(6), color: MUTED, space: 0.12, align: 'center' })
  }

  // north arrow
  const nx = box.x + box.w - 11, ny = box.y + box.h - 9
  line(doc, [nx, ny + 4], [nx, ny], INK, 0.3)
  doc.setFillColor(INK)
  doc.triangle(nx, ny - 1.4, nx - 1.3, ny + 1.8, nx + 1.3, ny + 1.8, 'F')
  text(doc, 'N', nx, ny - 3, { size: pt(5.6), style: 'bold', color: INK, align: 'center' })

  drawScale(doc, box.x + 7, box.y + box.h - 6, s)
}

function drawScale(doc: Doc, x: number, y: number, mmPerM: number): void {
  const mmPerFt = mmPerM * 0.3048
  const candidates = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100]
  let best = 20, bestErr = Infinity
  for (const f of candidates) {
    const len = mmPerFt * f
    if (len < 16 || len > 40) continue
    const err = Math.abs(len - 27)
    if (err < bestErr) { bestErr = err; best = f }
  }
  const total = mmPerFt * best
  const h = 1.3
  const seg = 4
  for (let i = 0; i < seg; i++) {
    const x0 = x + (total * i) / seg
    doc.setFillColor(i % 2 === 0 ? WALL : '#ffffff')
    doc.rect(x0, y - h, total / seg, h, 'F')
  }
  doc.setDrawColor(WALL)
  doc.setLineWidth(0.2)
  doc.rect(x, y - h, total, h, 'S')
  text(doc, '0', x, y + 2.6, { size: pt(5.4), color: MUTED })
  text(doc, `${best}'`, x + total, y + 2.6, { size: pt(5.4), color: MUTED, align: 'right' })
}

function drawPlans(doc: Doc, home: HomeSpec): void {
  const totalSF = home.facts.sqft
  header(doc, home, 'Floor Plan', `${home.levels.length} LEVEL${home.levels.length > 1 ? 'S' : ''} · ${sf(totalSF)} SF`)

  const top = 40, bottom = 190, h = bottom - top
  const n = home.levels.length
  if (n <= 1) {
    drawLevel(doc, home, home.levels[0], { x: M, y: top, w: RIGHT - M, h })
  } else {
    const gap = 10
    const w = (RIGHT - M - gap) / n
    home.levels.forEach((lv, i) => {
      const x = M + i * (w + gap)
      drawLevel(doc, home, lv, { x, y: top, w, h })
    })
  }

  // level labels sit above each plan box
  const label = (x: number, y: number, w: number, textStr: string, sub: string) => {
    text(doc, textStr, x, y, { size: pt(7), style: 'bold', color: INK, space: 0.35 })
    text(doc, sub, x + w, y, { size: pt(6.6), color: MUTED, space: 0.25, align: 'right' })
  }
  if (n <= 1) {
    label(M + 6, top + 6, RIGHT - M - 12, home.levels[0].name.toUpperCase(), `${sf(totalSF)} SF`)
  } else {
    const gap = 10
    const w = (RIGHT - M - gap) / n
    home.levels.forEach((lv, i) => label(M + i * (w + gap) + 6, top + 6, w - 12, lv.name.toUpperCase(), `${sf(levelArea(lv))} SF`))
  }

}

// --------------------------------------------------------------------------------------------
// page 3 — finishes
// --------------------------------------------------------------------------------------------

function drawSwatch(doc: Doc, hexes: string[], x: number, y: number, size: number): void {
  if (hexes.length === 3) {
    const band = size / 3
    hexes.forEach((hex, i) => {
      doc.setFillColor(hex)
      doc.rect(x, y + band * i, size, band, 'F')
    })
  } else {
    doc.setFillColor(hexes[0] ?? HAIR)
    doc.rect(x, y, size, size, 'F')
  }
  doc.setDrawColor(HAIR)
  doc.setLineWidth(0.25)
  doc.rect(x, y, size, size, 'S')
}

function drawFinishes(doc: Doc, home: HomeSpec, finishes: Finishes, exterior: ExteriorDesign, stills: { view: ViewSpec; img: string }[], colours: SurfaceColors): void {
  header(doc, home, 'Finishes & Materials', 'AS SELECTED')

  const zones = exteriorZones(home)
  const styles = (['primary', 'secondary'] as const).map((slot, index) => {
    const value = exteriorStyle(exterior[slot] ?? authoredStyle(zones[index], finishes))
    const id = value?.style.id
    const coating = id === 'stucco' || id === 'limewash' ? colours.stucco
      : id && ['cedar', 'charred', 'oak', 'ipe', 'batten', 'shiplap', 'standing-seam', 'galvalume'].includes(id) ? colours.siding : undefined
    return { title: EXTERIOR_SLOT_LABELS[slot],
      label: coating && value ? value.style.name + ' · ' + PAINT_FINISHES[coating.finish] : value ? `${value.style.name} · ${value.tone.name}` : 'Original',
      colors: coating ? [coating.hex] : value ? [value.tone.swatch] : [] }
  })
  const rows = [
    ...styles,
    ...(['roof', 'trim', 'frames', 'door', 'interior'] as const).map((key) => {
      const coating = key === 'door' ? colours.doors : key === 'roof' || key === 'trim' ? colours[key] : undefined
      return {
        title: key === 'interior' && hasLaInteriors(home) ? 'Interior style' : FINISH_TITLES[key],
        label: coating ? PAINT_FINISHES[coating.finish] + ' · ' + coating.hex.toUpperCase() : finishLabel(key, finishes[key]),
        colors: coating ? [coating.hex] : swatchHexes(key, finishes[key]),
      }
    }),
  ]
  const painted = Object.keys(exterior.walls ?? {}).length
  if (painted) rows.push({ title: 'Wall paint', label: `${painted} individual ${painted === 1 ? 'wall' : 'walls'}`, colors: [] })

  const leftX = M

  if (stills.length) {
    const top = 48, bottom = 184
    const step = rows.length > 1 ? (bottom - top) / (rows.length - 1) : 0
    rows.forEach((row, i) => {
      const cy = top + i * step
      drawSwatch(doc, row.colors, leftX, cy - 6.5, 13)
      text(doc, row.title.toUpperCase(), leftX + 18, cy - 1.8, { size: pt(6.2), color: MUTED, space: 0.35 })
      text(doc, row.label, leftX + 18, cy + 4.4, { size: pt(9.4), style: 'bold', color: INK })
    })

    const rx = 163, rw = RIGHT - rx
    stills.slice(0, 2).forEach((st, i) => {
      const y = 44 + i * 70
      try { doc.addImage(st.img, 'JPEG', rx, y, rw, rw / 2) } catch { /* skip a broken still */ }
      text(doc, st.view.name.toUpperCase(), rx, y + rw / 2 + 4.6, { size: pt(6.2), color: MUTED, space: 0.4 })
      text(doc, `INTERIOR ${String(i + 1).padStart(2, '0')}`, rx + rw, y + rw / 2 + 4.6, { size: pt(5.8), color: MUTED, space: 0.3, align: 'right' })
    })
  } else {
    const perCol = Math.ceil(rows.length / 2)
    const top = 48, bottom = 184
    const step = perCol > 1 ? (bottom - top) / (perCol - 1) : 0
    rows.forEach((row, i) => {
      const col = i < perCol ? 0 : 1
      const rowIndex = i < perCol ? i : i - perCol
      const x = M + col * 135
      const cy = top + rowIndex * step
      drawSwatch(doc, row.colors, x, cy - 6.5, 13)
      text(doc, row.title.toUpperCase(), x + 18, cy - 1.8, { size: pt(6.2), color: MUTED, space: 0.35 })
      text(doc, row.label, x + 18, cy + 4.4, { size: pt(9.4), style: 'bold', color: INK })
    })
  }

}

function drawInteriorStyle(doc: Doc, home: HomeSpec, finishes: Finishes, upgrades: Upgrades,
  stills: { view: ViewSpec; img: string }[]): void {
  const { palette, description, materials, details } = laInteriorStyle(finishes.interior)
  header(doc, home, palette.label, 'SELECTED INTERIOR')
  text(doc, description, M, 39, { size: pt(9), color: MUTED })
  stills.forEach(({ view, img }, i) => {
    const big = i === 0
    const x = big ? M : 166 + ((i - 1) % 2) * 58
    const y = big ? 46 : 46 + Math.floor((i - 1) / 2) * 48
    const w = big ? 142 : 54, h = big ? 90 : 39
    doc.setFillColor(SOFT)
    doc.rect(x, y, w, h, 'F')
    if (img) doc.addImage(img, 'JPEG', x, y, w, h)
    text(doc, view.name.toUpperCase(), x, y + h + 4, { size: pt(6.4), color: MUTED, space: 0.35 })
  })
  hairline(doc, M, 148, RIGHT, 148)
  const selected = packageGroups(home, finishes, upgrades)
  const flooring = selected.find(({ key }) => key === 'flooring')?.selected.name
  const kitchen = selected.find(({ key }) => key === 'kitchen')?.selected.name
  const finishNames = [materials[0], upgrades.flooring ? flooring : materials[1],
    upgrades.kitchen ? kitchen : materials[2], upgrades.kitchen ? (upgrades.kitchen === 'dark' ? 'Charcoal mineral' : 'Natural stone') : materials[3]]
  const colors = [palette.wall,
    upgrades.flooring ? (upgrades.flooring === 'honey' ? '#a77e56' : '#655046') : palette.floorAlbedo?.color ?? palette.wall,
    upgrades.kitchen ? (upgrades.kitchen === 'dark' ? '#897e72' : '#bd9d7b') : palette.cabinetTint,
    upgrades.kitchen ? (upgrades.kitchen === 'dark' ? '#57534e' : '#e2e0dc') : palette.counterTint]
  const labels = ['Walls', 'Flooring', 'Cabinetry', 'Worktop']
  finishNames.forEach((finish, i) => {
    const x = M + i * 66
    drawSwatch(doc, [colors[i]], x, 157, 12)
    text(doc, labels[i].toUpperCase(), x + 16, 160, { size: pt(6.3), color: MUTED, space: 0.35 })
    text(doc, finish ?? materials[i], x + 16, 166, { size: pt(8.1), style: 'bold' })
  })
  text(doc, details, M, 182, { size: pt(8.1), color: MUTED })
}

async function drawOtherInteriors(doc: Doc, home: HomeSpec, selected: string): Promise<void> {
  header(doc, home, 'Other interior styles', 'INTERIOR DESIGN')
  const atlas = new Image()
  atlas.src = assetUrl('la-styles.webp')
  const loaded = await atlas.decode().then(() => true, () => false)
  let position = 0
  for (const [index, style] of LA_REBUILD_STYLES.entries()) {
    if (style.id === selected) continue
    const x = M + position % 2 * 132
    const y = 42 + Math.floor(position / 2) * 72
    if (loaded) {
      const canvas = document.createElement('canvas')
      canvas.width = atlas.width / LA_REBUILD_STYLES.length
      canvas.height = atlas.height
      canvas.getContext('2d')?.drawImage(atlas, index * canvas.width, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
      doc.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', x, y, 88, 55)
    }
    text(doc, style.palette.label, x, y + 61, { size: pt(10), style: 'bold' })
    position++
  }
}

// --------------------------------------------------------------------------------------------
// orchestration
// --------------------------------------------------------------------------------------------

// A walk view can clip through a wall or look into a dark corner; score thumbnails on brightness and reject the duds.
async function scoreStill(url: string): Promise<number> {
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 56
    c.height = 28
    const g = c.getContext('2d')
    if (!g) return 0
    g.drawImage(img, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height).data
    let sum = 0, dark = 0
    const n = d.length / 4
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      sum += l
      if (l < 42) dark++
    }
    return sum / n - (dark / n) * 110
  } catch {
    return 0
  }
}

const sunInk = ['#355d9f', '#057b69', '#a65d11', '#915086']

function sunlightReading(days: DaySun[]): string {
  const [winter, spring, summer] = days
  const rows = winter.rooms.map(({ room, mean }) => {
    const key = roomKey(room)
    return { room, dec: mean, mar: spring.rooms.find((item) => roomKey(item.room) === key)?.mean ?? 0,
      jun: summer.rooms.find((item) => roomKey(item.room) === key)?.mean ?? 0 }
  })
  const highlights = rows.filter(({ room }) => room.kind === 'living')
  const row = (highlights.length ? highlights : rows).sort((a, b) => Math.max(b.dec, b.mar, b.jun) - Math.max(a.dec, a.mar, a.jun))[0]
  if (!row) return 'The current plan has no rooms to sample.'
  const { room, dec, mar, jun } = row
  const summary = `The ${room.name.toLowerCase()} averages ${dec.toFixed(1)} h of direct sun on Dec 21, ${mar.toFixed(1)} h on Mar 20 and ${jun.toFixed(1)} h on Jun 21.`
  const windowKey = (window: WindowSun) => JSON.stringify([window.level, window.id])
  const winterWindows = new Map(winter.windows.map((window) => [windowKey(window), window]))
  const shade = summer.windows.filter((window) => window.room === room.id && window.level === room.level)
    .map((window) => ({ window, added: window.roofShade - (winterWindows.get(windowKey(window))?.roofShade ?? 0) }))
    .sort((a, b) => b.added - a.added)[0]
  if (shade && shade.added >= 0.25) {
    return `${summary} The roof shades its ${compass(shade.window.bearing, true)}-facing glazing for ${shade.added.toFixed(1)} more hours in June than in December, weighted by glass area.`
  }
  if (Math.abs(dec - jun) < 0.15) return summary + ' December and June have similar exposure at the sampled points.'
  return summary + `On these dates, ${jun > dec ? 'June' : 'December'} has more direct sunlight across the room.`
}

function drawSunlight(doc: Doc, home: HomeSpec, settings: StudySettings, days: DaySun[]): void {
  const { site, year } = settings
  const lines = sunDiagram(days[1].date, site)
  const rows = days[0].rooms
  const pageSize = 22
  for (let offset = 0; offset < Math.max(1, rows.length); offset += pageSize) {
    doc.addPage('a4', 'landscape')
    header(doc, home, offset ? 'Sunlight study, continued' : 'Sunlight study', `${year}  |  ${site.latitude.toFixed(3)}°, ${site.longitude.toFixed(3)}°`)
    hairline(doc, M, 37, RIGHT, 37)
    const cx = M + 59, cy = 105, radius = 45
    text(doc, 'SUN PATH', M, 46, { style: 'bold', size: 8.5, space: 0.25 })
    text(doc, 'Stereographic projection · local civil time', M, 51, { color: MUTED, size: 7.4 })
    doc.setDrawColor(HAIR)
    doc.setLineWidth(0.2)
    for (const altitude of [30, 60]) doc.circle(cx, cy, radius * Math.tan((90 - altitude) * Math.PI / 360))
    let season = 0
    const hourLabels: { hour: number; x: number; y: number }[] = []
    for (const [index, path] of lines.entries()) {
      if (path.points.length < 2) continue
      const slot = SEASONS.findIndex(({ color }) => color === path.color)
      doc.setDrawColor(slot >= 0 ? sunInk[slot] : index === 0 ? '#8f9aa6' : '#9c8f7c')
      doc.setLineWidth(path.dashed || index === 0 ? 0.25 : 0.64)
      doc.setLineDashPattern(path.dashed ? [1, 1.2] : [], 0)
      poly(doc, path.points.map((point): Pt => {
        const [x, y] = stereographic(point)
        return [cx + radius * x, cy + radius * y]
      }), false)
      doc.stroke()
      if (slot >= 0) season++
      if (path.hour !== undefined) {
        const [x, y] = stereographic(path.points[path.points.length - 1])
        hourLabels.push({ hour: path.hour, x: cx + radius * x, y: cy + radius * y })
      }
    }
    doc.setLineDashPattern([], 0)
    for (const { hour, x, y } of hourLabels) {
      text(doc, `${hour % 12 || 12}${hour < 12 ? 'am' : 'pm'}`, x, y - 1.5, { align: 'center', size: 6, color: MUTED })
    }
    for (const [direction, x, y] of [['N', cx, cy - radius - 3], ['E', cx + radius + 5, cy + 1],
      ['S', cx, cy + radius + 5], ['W', cx - radius - 5, cy + 1]] as const) {
      text(doc, direction, x, y, { align: 'center', style: 'bold', size: 8, color: MUTED })
    }
    if (!season) text(doc, 'Seasonal paths are below the horizon.', cx, cy + 2, { align: 'center', size: 8, color: MUTED })
    for (const [index, { label }] of SEASONS.entries()) {
      const x = M + 12 + index * 25
      line(doc, [x, 163], [x + 5, 163], sunInk[index], 0.65)
      text(doc, label, x + 6.7, 164, { size: 7.5, color: MUTED })
    }

    const x0 = M + 123
    const columns = [RIGHT - 42, RIGHT - 22, RIGHT - 2]
    text(doc, 'ROOM EXPOSURE (HOURS)', x0, 46, { style: 'bold', size: 8.5, space: 0.25 })
    text(doc, 'Average across room samples at 0.9 m above the floor', x0, 51, { color: MUTED, size: 7.4 })
    hairline(doc, x0, 61, RIGHT, 61)
    text(doc, 'Room', x0 + 2, 58, { size: 8, style: 'bold' })
    for (const [i, x] of columns.entries()) text(doc, SEASONS[i].label, x, 58, { align: 'right', style: 'bold', size: 8, color: sunInk[i] })
    for (const [i, { room }] of rows.slice(offset, offset + pageSize).entries()) {
      const y = 65 + i * 4.85
      if (i % 2 === 0) { doc.setFillColor('#f5f4f0'); doc.rect(x0, y - 3.6, RIGHT - x0, 4.85, 'F') }
      const level = home.levels.find(({ id }) => room.level === id)?.name
      const name = level && home.levels.length > 1 ? `${level} · ${room.name}` : room.name
      text(doc, name, x0 + 2, y, { size: 7.9 })
      for (const [j, x] of columns.entries()) {
        const roomResult = days[j].rooms.find((result) => roomKey(result.room) === roomKey(room))
        text(doc, roomResult?.mean.toFixed(1) ?? '—', x, y, { align: 'right', size: 7.9 })
      }
    }
    hairline(doc, M, 174, RIGHT, 174)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    const reading: string[] = doc.splitTextToSize(sunlightReading(days), RIGHT - M)
    reading.forEach((value, i) => text(doc, value, M, 181 + i * 4, { size: 9 }))
    text(doc, 'Clear-sky geometry · 10-minute intervals · glass treated as open', M, 195, { size: 7.4, color: MUTED })
  }
}

function drawSurfaceColours(doc: Doc, home: HomeSpec, colours: SurfaceColors) {
  const entries = Object.entries(colours)
  const pageSize = 9
  for (let offset = 0; offset < entries.length; offset += pageSize) {
    doc.addPage('a4', 'landscape')
    header(doc, home, 'Surface Colours', 'AS SELECTED')
    for (const [index, [key, finish]] of entries.slice(offset, offset + pageSize).entries()) {
      if (!finish) continue
      const y = 48 + index * 16
      const palette = DESIGNER_CHIPS.find(({ hex }) => hex === finish.hex)
      drawSwatch(doc, [finish.hex], M, y - 5, 12)
      text(doc, COLOR_TARGETS[key as keyof typeof COLOR_TARGETS] ?? 'Feature wall', M + 18, y, { size: pt(10), style: 'bold', color: INK })
      text(doc, [palette?.name, PAINT_FINISHES[finish.finish], finish.hex.toUpperCase()].filter(Boolean).join(' · '),
        M + 18, y + 5, { size: pt(8.5), color: MUTED })
    }
  }
}

export async function exportBrochure(engine: Engine, home: HomeSpec, finishes: Finishes, exterior: ExteriorDesign, onStage?: (s: string) => void, upgrades: Upgrades = {}, study: StudySettings = DEFAULT_STUDY, colours: SurfaceColors = {}): Promise<string> {
  const originalScene = engine.home
  const activeHome = () => engine.home === originalScene && engine.spec?.id === home.id
  const checkHome = () => {
    if (!activeHome()) throw new DOMException('Home changed during brochure capture', 'AbortError')
  }
  const capture = async (view: ViewSpec, width: number, height: number): Promise<string> => {
    checkHome()
    try {
      const image = await engine.captureView(view, width, height)
      checkHome()
      return image
    } catch (error) {
      checkHome()
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      console.warn('brochure capture failed', error)
      return ''
    }
  }
  const { days } = await runSunStudy(engine, study.site, comparisonDates(study.year), new AbortController().signal, (progress, stage) => {
    checkHome()
    onStage?.(`Sunlight study · ${stage} · ${Math.round(progress * 100)}%`)
  })
  checkHome()
  const { jsPDF } = await import('jspdf')

  const hero = home.views.find((v) => v.id === 'hero') ?? home.views.find((v) => v.mode === 'orbit') ?? home.views[0]
  onStage?.('Capturing the cover…')
  const cover = hero ? await capture(hero, 1600, 754) : ''

  const walks = home.views.filter((v) => v.mode === 'walk').slice(0, 4)
  const shots: { view: ViewSpec; img: string; score: number }[] = []
  if (walks.length) {
    const prevHour = engine.hour
    onStage?.('Capturing interiors…')
    checkHome()
    try {
      await engine.setHour(engine.presetHour('day'))
      for (const v of walks) {
        const img = await capture(v, 1120, 560)
        if (!img) continue
        const score = await scoreStill(img)
        shots.push({ view: v, img, score })
        const good = shots.filter((s) => s.score >= 46)
        if (good.length >= 2) break
      }
    } finally {
      if (activeHome()) await engine.setHour(prevHour)
    }
  }
  const stills = [...shots]
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .sort((a, b) => walks.indexOf(a.view) - walks.indexOf(b.view))

  onStage?.('Typesetting the brochure…')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  doc.setLineJoin('round')
  doc.setLineCap('round')

  drawCover(doc, home, cover)
  doc.addPage('a4', 'landscape')
  drawPlans(doc, home)
  doc.addPage('a4', 'landscape')
  drawFinishes(doc, home, finishes, exterior, stills, colours)
  drawSurfaceColours(doc, home, colours)

  if (hasLaInteriors(home)) {
    const views = ['great', 'kitchen', 'dining', 'master', 'bath'].flatMap((id) => home.views.find((view) => view.id === id) ?? [])
    const previousHour = engine.hour
    const styleStills: { view: ViewSpec; img: string }[] = []
    checkHome()
    try {
      await engine.setHour(engine.presetHour('day'))
      for (const [index, view] of views.entries()) {
        onStage?.(`Capturing ${view.name}…`)
        const img = await capture(view, index === 0 ? 1100 : 600, index === 0 ? 697 : 433)
        styleStills.push({ view, img })
      }
    } finally {
      if (activeHome()) await engine.setHour(previousHour)
    }
    doc.addPage('a4', 'landscape')
    drawInteriorStyle(doc, home, finishes, upgrades, styleStills)
    doc.addPage('a4', 'landscape')
    await drawOtherInteriors(doc, home, laInteriorStyle(finishes.interior).id)
  }

  checkHome()
  drawSunlight(doc, home, study, days)
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page++) {
    doc.setPage(page)
    footer(doc, home, page, total)
  }
  const bytes = new Uint8Array(doc.output('arraybuffer'))
  window.__lastBrochure = bytes
  onStage?.('Saving the brochure…')
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' })
  return saveFile(`${home.id}-brochure.pdf`, blob)
}
