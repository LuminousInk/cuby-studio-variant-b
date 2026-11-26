# plan-canvas iter 3 (opencode-go/glm-5.3)

usage: {"input_tokens":2108,"output_tokens":11063,"cache_read_input_tokens":32000,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0599484,"allowance":0.01798452,"tokens":{"input":2108,"output":11063,"reasoning":929,"cache_read":32000,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/editor/PlanCanvas.tsx ===
// Cuby Live — interactive 2D floor plan editor on an HTML canvas.
// Reads a HomeSpec, uses only the pure spec ops from ops.ts for every mutation.
// Scratch buffers (wallGeos, polyScratch, worldPt…) are module-level and reused
// across frames/events; that is safe because every consumer reads them synchronously.

import { useCallback, useEffect, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { HomeSpec, LevelSpec, RoomSpec, V2, WallSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'
import {
  addFurniture, addOpening, addWall, level as levelOf, moveCorner, nearestCorner, nearestWall,
  snap, updateFurniture, updateOpening, wallLength,
} from './ops'
import { footprintOf } from './footprints'

// --------------------------------------------------------------------------------------------- types

export type Tool = 'select' | 'wall' | 'window' | 'door' | 'slider' | 'opening' | 'furniture'

export interface Selection {
  kind: 'corner' | 'wall' | 'opening' | 'room' | 'furniture'
  id: string
  wallId?: string
}

export interface PlanCanvasProps {
  spec: HomeSpec
  levelId: string
  tool: Tool
  furnitureType?: string
  selection: Selection | null
  onSelect: (s: Selection | null) => void
  /** commit=false while dragging (live preview), true on pointerup / discrete edits */
  onChange: (spec: HomeSpec, commit: boolean) => void
  onDelete?: () => void
  className?: string
}

interface WallGeo {
  wall: WallSpec
  a: V2
  dx: number
  dz: number
  nx: number
  nz: number
  t: number
  len: number
}

interface PointerPos { mx: number; my: number }

interface WallChain { start: string | V2 }

type Drag =
  | { kind: 'corner'; id: string; base: HomeSpec; last: HomeSpec; moved: boolean }
  | { kind: 'furniture'; id: string; base: HomeSpec; last: HomeSpec; offX: number; offZ: number; moved: boolean }
  | { kind: 'opening'; id: string; wallId: string; base: HomeSpec; last: HomeSpec; moved: boolean }
  | { kind: 'pan'; mx0: number; my0: number; ox0: number; oy0: number }
  | { kind: 'pinch'; d0: number; scale0: number; ax: number; az: number }

interface Centroid { cx: number; cz: number; area: number }

// --------------------------------------------------------------------------------------------- helpers

function thicknessOf(w: WallSpec): number {
  return w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)
}

// shared scratch — never hold references to these past the current call
const worldPt: V2 = [0, 0]
const snapPt: V2 = [0, 0]
const polyScratch: V2[] = []
const centroid: Centroid = { cx: 0, cz: 0, area: 0 }
const wallGeos: WallGeo[] = []
const proj = { t: 0, dist: 0, at: 0, len: 0 }

/** 0.05 m grid snap + alignment to existing corners (within 0.15 m); fills `out` */
function snapPlan(L: LevelSpec, p: V2, out: V2, exclude?: string): V2 {
  let x = snap(p[0])
  let z = snap(p[1])
  for (const id in L.corners) {
    if (id === exclude) continue
    const c = L.corners[id]
    if (Math.abs(p[0] - c[0]) < 0.15) x = c[0]
    if (Math.abs(p[1] - c[1]) < 0.15) z = c[1]
  }
  out[0] = x
  out[1] = z
  return out
}

/** room polygon into the shared scratch (null if a corner is missing or the poly is degenerate) */
function roomPoly(L: LevelSpec, room: RoomSpec): V2[] | null {
  polyScratch.length = 0
  for (const cid of room.poly) {
    const c = L.corners[cid]
    if (!c) return null
    polyScratch.push(c)
  }
  return polyScratch.length >= 3 ? polyScratch : null
}

function pointInPoly(x: number, z: number, pts: V2[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** fills the shared `centroid` result */
function polyCentroid(pts: V2[]): Centroid {
  let a = 0, cx = 0, cz = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const cross = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]
    a += cross
    cx += (pts[j][0] + pts[i][0]) * cross
    cz += (pts[j][1] + pts[i][1]) * cross
  }
  if (Math.abs(a) < 1e-7) {
    let sx = 0, sz = 0
    for (const p of pts) { sx += p[0]; sz += p[1] }
    centroid.cx = sx / pts.length
    centroid.cz = sz / pts.length
    centroid.area = 0
    return centroid
  }
  centroid.cx = cx / (3 * a)
  centroid.cz = cz / (3 * a)
  centroid.area = Math.abs(a) / 2
  return centroid
}

/** project p onto segment a->b; fills the shared `proj` result (t 0..1, dist to the line, at = metres from a) */
function projectPoint(a: V2, b: V2, p: V2): { t: number; dist: number; at: number; len: number } | null {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz
  if (l2 < 1e-9) return null
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2))
  proj.t = t
  proj.len = Math.sqrt(l2)
  proj.dist = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)
  proj.at = t * proj.len
  return proj
}

function fmtLen(m: number): string {
  const totalIn = m / 0.0254
  let ft = Math.floor(totalIn / 12)
  let inch = Math.round(totalIn - ft * 12)
  if (inch === 12) { ft += 1; inch = 0 }
  return `${m.toFixed(2)} m · ${ft}'${inch}"`
}

function drawPill(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string): void {
  ctx.save()
  ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif'
  const w = ctx.measureText(text).width
  ctx.fillStyle = 'rgba(17,20,19,0.9)'
  ctx.fillRect(x - w / 2 - 6, y - 10, w + 12, 20)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y)
  ctx.restore()
}

// --------------------------------------------------------------------------------------------- component

export function PlanCanvas(props: PlanCanvasProps) {
  const propsRef = useRef(props)
  propsRef.current = props

  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewRef = useRef({ scale: 60, ox: 0, oy: 0 })
  const dragRef = useRef<Drag | null>(null)
  const chainRef = useRef<WallChain | null>(null)
  const previewEndRef = useRef<V2 | null>(null)
  const hoverRef = useRef<string | null>(null)
  const pendingFitRef = useRef(true)
  const rafRef = useRef(0)
  const pointersRef = useRef(new Map<number, PointerPos>())

  // ------------------------------------------------------------------ draw (stable; reads refs only)

  const draw = useCallback((): void => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    const W = canvas.width / dpr
    const H = canvas.height / dpr
    if (W < 2 || H < 2) return
    const { spec, levelId, selection, tool } = propsRef.current
    const L = levelOf(spec, levelId)
    const { scale: S, ox, oy } = viewRef.current
    const X = (x: number): number => ox + x * S
    const Y = (z: number): number => oy + z * S

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#111413'
    ctx.fillRect(0, 0, W, H)

    // grid
    const wx0 = -ox / S, wx1 = (W - ox) / S, wz0 = -oy / S, wz1 = (H - oy) / S
    ctx.lineWidth = 1
    const grid = (step: number, color: string, skipMetre: boolean): void => {
      ctx.strokeStyle = color
      ctx.beginPath()
      for (let i = Math.ceil(wx0 / step); i * step <= wx1; i++) {
        if (skipMetre && i % 2 === 0) continue
        const px = Math.round(X(i * step)) + 0.5
        ctx.moveTo(px, 0)
        ctx.lineTo(px, H)
      }
      for (let i = Math.ceil(wz0 / step); i * step <= wz1; i++) {
        if (skipMetre && i % 2 === 0) continue
        const py = Math.round(Y(i * step)) + 0.5
        ctx.moveTo(0, py)
        ctx.lineTo(W, py)
      }
      ctx.stroke()
    }
    if (S >= 18) grid(0.5, 'rgba(255,255,255,0.045)', true)
    grid(1, 'rgba(255,255,255,0.085)', false)

    // platforms
    for (const p of spec.platforms ?? []) {
      if (p.poly.length < 3) continue
      ctx.beginPath()
      ctx.moveTo(X(p.poly[0][0]), Y(p.poly[0][1]))
      for (let i = 1; i < p.poly.length; i++) ctx.lineTo(X(p.poly[i][0]), Y(p.poly[i][1]))
      ctx.closePath()
      ctx.fillStyle = 'rgba(233,211,166,0.05)'
      ctx.fill()
      ctx.setLineDash([6, 5])
      ctx.strokeStyle = 'rgba(233,211,166,0.45)'
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.setLineDash([])
    }

    // roofs
    if (spec.roofs.length > 0) {
      ctx.setLineDash([6, 5])
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'
      ctx.lineWidth = 1
      for (const r of spec.roofs) ctx.strokeRect(X(r.x - r.w / 2), Y(r.z - r.d / 2), r.w * S, r.d * S)
      ctx.setLineDash([])
    }

    // rooms
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const room of L.rooms) {
      const pts = roomPoly(L, room)
      if (!pts) continue
      ctx.beginPath()
      ctx.moveTo(X(pts[0][0]), Y(pts[0][1]))
      for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]))
      ctx.closePath()
      ctx.fillStyle = selection !== null && selection.kind === 'room' && selection.id === room.id ? 'rgba(233,211,166,0.18)' : 'rgba(233,211,166,0.07)'
      ctx.fill()
      if (S >= 12) {
        const c = polyCentroid(pts)
        ctx.fillStyle = 'rgba(244,242,236,0.8)'
        ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif'
        ctx.fillText(room.name.toUpperCase(), X(c.cx), Y(c.cz) - 6)
        ctx.font = '500 10px ui-sans-serif, system-ui, sans-serif'
        ctx.fillText(`${c.area.toFixed(1)} m² · ${Math.round(c.area * 10.7639)} sq ft`, X(c.cx), Y(c.cz) + 8)
      }
    }

    // walls — build the geometry list (reused scratch) and paint each quad
    let nWalls = 0
    for (const w of L.walls) {
      const a = L.corners[w.a]
      const b = L.corners[w.b]
      if (!a || !b) continue
      const len = wallLength(L, w)
      if (len < 1e-6) continue
      const dx = (b[0] - a[0]) / len
      const dz = (b[1] - a[1]) / len
      const t = thicknessOf(w)
      let g = wallGeos[nWalls]
      if (g) {
        g.wall = w; g.a = a; g.dx = dx; g.dz = dz; g.nx = -dz; g.nz = dx; g.t = t; g.len = len
      } else {
        g = { wall: w, a, dx, dz, nx: -dz, nz: dx, t, len }
        wallGeos[nWalls] = g
      }
      nWalls++
      const h = t / 2
      ctx.beginPath()
      ctx.moveTo(X(a[0] + g.nx * h), Y(a[1] + g.nz * h))
      ctx.lineTo(X(b[0] + g.nx * h), Y(b[1] + g.nz * h))
      ctx.lineTo(X(b[0] - g.nx * h), Y(b[1] - g.nz * h))
      ctx.lineTo(X(a[0] - g.nx * h), Y(a[1] - g.nz * h))
      ctx.closePath()
      ctx.fillStyle = selection !== null && selection.kind === 'wall' && selection.id === w.id ? '#e9d3a6' : w.outside ? '#e8e5de' : '#a9a69f'
      ctx.fill()
    }

    // openings: clear the wall band, then overlay symbols
    const mP = (g: WallGeo, s: number, o: number): void => { ctx.moveTo(X(g.a[0] + g.dx * s + g.nx * o), Y(g.a[1] + g.dz * s + g.nz * o)) }
    const lP = (g: WallGeo, s: number, o: number): void => { ctx.lineTo(X(g.a[0] + g.dx * s + g.nx * o), Y(g.a[1] + g.dz * s + g.nz * o)) }
    for (let i = 0; i < nWalls; i++) {
      const g = wallGeos[i]
      const openings = g.wall.openings
      if (!openings || openings.length === 0) continue
      const h = g.t / 2
      const off = Math.max(g.t * 0.25, 2.5 / S)
      for (const o of openings) {
        const s0 = Math.max(0, o.at - o.width / 2)
        const s1 = Math.min(g.len, o.at + o.width / 2)
        if (s1 - s0 < 0.01) continue
        ctx.fillStyle = '#111413'
        ctx.beginPath()
        mP(g, s0, h); lP(g, s1, h); lP(g, s1, -h); lP(g, s0, -h)
        ctx.closePath()
        ctx.fill()
        if (o.kind === 'opening') continue
        const sel = selection !== null && selection.kind === 'opening' && selection.id === o.id && selection.wallId === g.wall.id
        ctx.strokeStyle = sel ? '#e9d3a6' : 'rgba(244,242,236,0.85)'
        ctx.lineWidth = sel ? 1.6 : 1.2
        if (o.kind === 'garage') ctx.setLineDash([5, 4])
        ctx.beginPath()
        if (o.kind === 'window') {
          mP(g, s0, off); lP(g, s1, off)
          mP(g, s0, -off); lP(g, s1, -off)
        } else if (o.kind === 'slider') {
          const span = (s1 - s0) * 0.55
          mP(g, s0, off); lP(g, s0 + span, off)
          mP(g, s1 - span, -off); lP(g, s1, -off)
        } else if (o.kind === 'door' || o.kind === 'pivot') {
          const hx = g.a[0] + g.dx * s0
          const hz = g.a[1] + g.dz * s0
          ctx.moveTo(X(hx), Y(hz))
          ctx.lineTo(X(hx + g.nx * o.width), Y(hz + g.nz * o.width))
          const ang = Math.atan2(g.nz, g.nx)
          ctx.arc(X(hx), Y(hz), o.width * S, ang, ang - Math.PI / 2, true)
        } else {
          mP(g, s0, 0); lP(g, s1, 0)
        }
        ctx.stroke()
        if (o.kind === 'garage') ctx.setLineDash([])
      }
    }

    // selected wall length label
    if (selection !== null && selection.kind === 'wall') {
      for (let i = 0; i < nWalls; i++) {
        const g = wallGeos[i]
        if (g.wall.id !== selection.id) continue
        const lx = g.a[0] + g.dx * (g.len / 2) + g.nx * (g.t / 2 + 14 / S)
        const lz = g.a[1] + g.dz * (g.len / 2) + g.nz * (g.t / 2 + 14 / S)
        drawPill(ctx, X(lx), Y(lz), fmtLen(g.len), '#e9d3a6')
        break
      }
    }

    // corners
    if (tool === 'select' || tool === 'wall') {
      for (const id in L.corners) {
        const c = L.corners[id]
        const hot = (selection !== null && selection.kind === 'corner' && selection.id === id) || hoverRef.current === id
        ctx.fillStyle = hot ? '#e9d3a6' : 'rgba(255,255,255,0.6)'
        ctx.beginPath()
        ctx.arc(X(c[0]), Y(c[1]), hot ? 5 : 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // furniture
    for (const f of spec.furniture ?? []) {
      if (f.level !== undefined && f.level !== levelId) continue
      const [fw, fd] = footprintOf(f.type, f.p ?? {})
      const sel = selection !== null && selection.kind === 'furniture' && selection.id === f.id
      const pw = fw * S
      const pd = fd * S
      ctx.save()
      ctx.translate(X(f.x), Y(f.z))
      ctx.rotate(-(f.rot ?? 0) * (Math.PI / 180))
      ctx.beginPath()
      ctx.rect(-pw / 2, -pd / 2, pw, pd)
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.fill()
      ctx.strokeStyle = sel ? '#e9d3a6' : 'rgba(255,255,255,0.55)'
      ctx.lineWidth = sel ? 1.8 : 1.2
      ctx.stroke()
      const inset = Math.min(1.5, pd * 0.2)
      ctx.beginPath()
      ctx.moveTo(-pw * 0.28, pd / 2 - inset)
      ctx.lineTo(pw * 0.28, pd / 2 - inset)
      ctx.stroke()
      ctx.restore()
      if (sel) drawPill(ctx, X(f.x), Y(f.z) - pd / 2 - 12, f.type, '#e9d3a6')
    }

    // wall tool rubber band
    const chain = chainRef.current
    if (tool === 'wall' && chain) {
      const sp = typeof chain.start === 'string' ? L.corners[chain.start] : chain.start
      if (sp) {
        ctx.fillStyle = '#e9d3a6'
        ctx.beginPath()
        ctx.arc(X(sp[0]), Y(sp[1]), 4, 0, Math.PI * 2)
        ctx.fill()
        const end = previewEndRef.current
        if (end) {
          ctx.strokeStyle = 'rgba(233,211,166,0.9)'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(X(sp[0]), Y(sp[1]))
          ctx.lineTo(X(end[0]), Y(end[1]))
          ctx.stroke()
          const mx = (sp[0] + end[0]) / 2
          const mz = (sp[1] + end[1]) / 2
          drawPill(ctx, X(mx), Y(mz) - 14, fmtLen(Math.hypot(end[0] - sp[0], end[1] - sp[1])), 'rgba(244,242,236,0.95)')
        }
      }
    }
  }, [])

  const scheduleDraw = useCallback((): void => {
    if (rafRef.current === 0) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0
        draw()
      })
    }
  }, [draw])

  // ------------------------------------------------------------------ view management

  const resizeCanvas = useCallback((): void => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.max(1, Math.round(wrap.clientWidth * dpr))
    const h = Math.max(1, Math.round(wrap.clientHeight * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
  }, [])

  const tryFit = useCallback((): void => {
    const wrap = wrapRef.current
    if (!wrap) return
    resizeCanvas()
    const W = wrap.clientWidth
    const H = wrap.clientHeight
    if (W < 20 || H < 20) {
      pendingFitRef.current = true
      return
    }
    pendingFitRef.current = false
    const { spec, levelId } = propsRef.current
    const L = levelOf(spec, levelId)
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
    let any = false
    const add = (x: number, z: number, hx = 0, hz = 0): void => {
      any = true
      if (x - hx < minX) minX = x - hx
      if (x + hx > maxX) maxX = x + hx
      if (z - hz < minZ) minZ = z - hz
      if (z + hz > maxZ) maxZ = z + hz
    }
    for (const c of Object.values(L.corners)) add(c[0], c[1])
    for (const f of spec.furniture ?? []) {
      if (f.level !== undefined && f.level !== levelId) continue
      const [fw, fd] = footprintOf(f.type, f.p ?? {})
      add(f.x, f.z, fw / 2, fd / 2)
    }
    for (const p of spec.platforms ?? []) for (const q of p.poly) add(q[0], q[1])
    const view = viewRef.current
    if (!any) {
      view.scale = 60
      view.ox = W / 2
      view.oy = H / 2
    } else {
      const bw = Math.max(maxX - minX, 0.5)
      const bh = Math.max(maxZ - minZ, 0.5)
      view.scale = Math.max(6, Math.min(400, Math.min(Math.max(W - 48, 20) / bw, Math.max(H - 48, 20) / bh)))
      view.ox = (W - (maxX - minX) * view.scale) / 2 - minX * view.scale
      view.oy = (H - (maxZ - minZ) * view.scale) / 2 - minZ * view.scale
    }
    scheduleDraw()
  }, [resizeCanvas, scheduleDraw])

  const endChain = useCallback((): void => {
    if (chainRef.current !== null) {
      chainRef.current = null
      previewEndRef.current = null
      scheduleDraw()
    }
  }, [scheduleDraw])

  // ------------------------------------------------------------------ hit testing (selection priority:
  // corner > opening > furniture > wall > room > background)

  const hitTest = useCallback((p: V2): Selection | null => {
    const { spec, levelId } = propsRef.current
    const L = levelOf(spec, levelId)
    const view = viewRef.current
    const cid = nearestCorner(L, p, 12 / view.scale)
    if (cid !== null) return { kind: 'corner', id: cid }
    let bestWall: Selection | null = null
    let bestWallDist = Infinity
    let bestOpening: Selection | null = null
    let bestOpeningDist = Infinity
    for (const w of L.walls) {
      const a = L.corners[w.a]
      const b = L.corners[w.b]
      if (!a || !b) continue
      const r = projectPoint(a, b, p)
      if (!r || r.dist > thicknessOf(w) / 2 + 6 / view.scale) continue
      if (r.dist < bestWallDist) {
        bestWallDist = r.dist
        bestWall = { kind: 'wall', id: w.id }
      }
      if (w.openings) {
        for (const o of w.openings) {
          if (Math.abs(r.at - o.at) <= o.width / 2 && r.dist < bestOpeningDist) {
            bestOpeningDist = r.dist
            bestOpening = { kind: 'opening', id: o.id, wallId: w.id }
          }
        }
      }
    }
    if (bestOpening !== null) return bestOpening
    const items = spec.furniture ?? []
    for (let i = items.length - 1; i >= 0; i--) {
      const f = items[i]
      if (f.level !== undefined && f.level !== levelId) continue
      const [fw, fd] = footprintOf(f.type, f.p ?? {})
      const rad = ((f.rot ?? 0) * Math.PI) / 180
      const c = Math.cos(rad)
      const s = Math.sin(rad)
      const dxp = p[0] - f.x
      const dzp = p[1] - f.z
      if (Math.abs(dxp * c - dzp * s) <= fw / 2 && Math.abs(dxp * s + dzp * c) <= fd / 2) return { kind: 'furniture', id: f.id }
    }
    if (bestWall !== null) return bestWall
    for (const r of L.rooms) {
      const pts = roomPoly(L, r)
      if (pts && pointInPoly(p[0], p[1], pts)) return { kind: 'room', id: r.id }
    }
    return null
  }, [])

  // ------------------------------------------------------------------ pointer helpers

  const toLocal = (clientX: number, clientY: number): PointerPos => {
    const canvas = canvasRef.current
    if (!canvas) return { mx: 0, my: 0 }
    const r = canvas.getBoundingClientRect()
    return { mx: clientX - r.left, my: clientY - r.top }
  }

  /** cursor position in plan metres — writes into the shared worldPt scratch */
  const toWorld = (mx: number, my: number): V2 => {
    const view = viewRef.current
    worldPt[0] = (mx - view.ox) / view.scale
    worldPt[1] = (my - view.oy) / view.scale
    return worldPt
  }

  const startPan = (mx: number, my: number): void => {
    const view = viewRef.current
    dragRef.current = { kind: 'pan', mx0: mx, my0: my, ox0: view.ox, oy0: view.oy }
    const canvas = canvasRef.current
    if (canvas) canvas.style.cursor = 'grabbing'
  }

  /** first two active pointers, or null if fewer than two */
  const firstTwo = (): [PointerPos, PointerPos] | null => {
    let p0: PointerPos | null = null
    let p1: PointerPos | null = null
    for (const q of pointersRef.current.values()) {
      if (p0 === null) p0 = q
      else { p1 = q; break }
    }
    return p0 !== null && p1 !== null ? [p0, p1] : null
  }

  const startPinch = useCallback((): void => {
    const pts = firstTwo()
    if (!pts) return
    const [p0, p1] = pts
    const d0 = Math.hypot(p1.mx - p0.mx, p1.my - p0.my)
    if (d0 < 1) return
    const view = viewRef.current
    dragRef.current = {
      kind: 'pinch',
      d0,
      scale0: view.scale,
      ax: ((p0.mx + p1.mx) / 2 - view.ox) / view.scale,
      az: ((p0.my + p1.my) / 2 - view.oy) / view.scale,
    }
  }, [])

  // ------------------------------------------------------------------ pointer handlers

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (e.pointerType !== 'mouse') e.preventDefault()
    const { mx, my } = toLocal(e.clientX, e.clientY)
    const view = viewRef.current
    canvas.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { mx, my })
    const world = toWorld(mx, my)
    const { tool, spec, levelId } = propsRef.current

    if (e.button === 1 || e.button === 2) {
      endChain()
      startPan(mx, my)
      return
    }
    if (pointersRef.current.size >= 2) {
      startPinch()
      return
    }

    switch (tool) {
      case 'select': {
        const hit = hitTest(world)
        if (hit === null) {
          propsRef.current.onSelect(null)
          startPan(mx, my)
          return
        }
        propsRef.current.onSelect(hit)
        if (hit.kind === 'corner') {
          dragRef.current = { kind: 'corner', id: hit.id, base: spec, last: spec, moved: false }
        } else if (hit.kind === 'opening' && hit.wallId !== undefined) {
          dragRef.current = { kind: 'opening', id: hit.id, wallId: hit.wallId, base: spec, last: spec, moved: false }
        } else if (hit.kind === 'furniture') {
          const f = (spec.furniture ?? []).find((it) => it.id === hit.id)
          if (f) dragRef.current = { kind: 'furniture', id: hit.id, base: spec, last: spec, offX: world[0] - f.x, offZ: world[1] - f.z, moved: false }
        }
        return
      }
      case 'wall': {
        const L = levelOf(spec, levelId)
        const cid = nearestCorner(L, world, 12 / view.scale)
        const pt = snapPlan(L, world, snapPt)
        const chain = chainRef.current
        if (!chain) {
          chainRef.current = { start: cid ?? [pt[0], pt[1]] }
          previewEndRef.current = null
          scheduleDraw()
          return
        }
        const sp = typeof chain.start === 'string' ? L.corners[chain.start] : chain.start
        const ep = cid !== null ? L.corners[cid] : pt
        if (!sp || !ep) return
        if (Math.hypot(ep[0] - sp[0], ep[1] - sp[1]) < 0.049) {
          if (cid !== null) chainRef.current = { start: cid }
          previewEndRef.current = null
          scheduleDraw()
          return
        }
        const next = addWall(spec, levelId, chain.start, cid ?? pt)
        propsRef.current.onChange(next, true)
        const endId = nearestCorner(levelOf(next, levelId), ep, 0.05)
        chainRef.current = { start: endId ?? [ep[0], ep[1]] }
        previewEndRef.current = [ep[0], ep[1]]
        scheduleDraw()
        return
      }
      case 'furniture': {
        const type = propsRef.current.furnitureType
        if (!type) return
        const p = snapPlan(levelOf(spec, levelId), world, snapPt)
        const { spec: next, id } = addFurniture(spec, { type, x: p[0], z: p[1], rot: 0, level: levelId })
        propsRef.current.onChange(next, true)
        propsRef.current.onSelect({ kind: 'furniture', id })
        return
      }
      default: {
        // window / door / slider / opening: place on the nearest wall
        const hit = nearestWall(levelOf(spec, levelId), world)
        if (!hit || hit.dist > 0.5) return
        const { spec: next, id } = addOpening(spec, levelId, hit.wall.id, hit.at, tool)
        propsRef.current.onChange(next, true)
        propsRef.current.onSelect({ kind: 'opening', id, wallId: hit.wall.id })
      }
    }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { mx, my } = toLocal(e.clientX, e.clientY)
    const pt = pointersRef.current.get(e.pointerId)
    if (pt) { pt.mx = mx; pt.my = my }
    const view = viewRef.current
    const world = toWorld(mx, my)
    const drag = dragRef.current
    if (drag) {
      switch (drag.kind) {
        case 'pan':
          view.ox = drag.ox0 + (mx - drag.mx0)
          view.oy = drag.oy0 + (my - drag.my0)
          scheduleDraw()
          return
        case 'pinch': {
          const pts = firstTwo()
          if (!pts) return
          const [p0, p1] = pts
          const d = Math.hypot(p1.mx - p0.mx, p1.my - p0.my)
          if (d < 1) return
          const s = Math.max(6, Math.min(400, drag.scale0 * (d / drag.d0)))
          view.scale = s
          view.ox = (p0.mx + p1.mx) / 2 - drag.ax * s
          view.oy = (p0.my + p1.my) / 2 - drag.az * s
          scheduleDraw()
          return
        }
        case 'corner': {
          const L = levelOf(drag.base, propsRef.current.levelId)
          drag.last = moveCorner(drag.base, propsRef.current.levelId, drag.id, snapPlan(L, world, snapPt, drag.id))
          drag.moved = true
          propsRef.current.onChange(drag.last, false)
          return
        }
        case 'furniture': {
          drag.last = updateFurniture(drag.base, drag.id, { x: snap(world[0] - drag.offX), z: snap(world[1] - drag.offZ) })
          drag.moved = true
          propsRef.current.onChange(drag.last, false)
          return
        }
        case 'opening': {
          const L = levelOf(drag.base, propsRef.current.levelId)
          const w = L.walls.find((x) => x.id === drag.wallId)
          const a = w ? L.corners[w.a] : undefined
          const b = w ? L.corners[w.b] : undefined
          if (!w || !a || !b) return
          const r = projectPoint(a, b, world)
          if (!r) return
          drag.last = updateOpening(drag.base, propsRef.current.levelId, drag.wallId, drag.id, { at: r.at })
          drag.moved = true
          propsRef.current.onChange(drag.last, false)
          return
        }
      }
      return
    }
    const { tool, spec, levelId } = propsRef.current
    if (tool === 'wall' && chainRef.current) {
      const L = levelOf(spec, levelId)
      const cid = nearestCorner(L, world, 12 / view.scale)
      const c = cid !== null ? L.corners[cid] : undefined
      if (c) {
        previewEndRef.current = [c[0], c[1]]
      } else {
        const s = snapPlan(L, world, snapPt)
        previewEndRef.current = [s[0], s[1]]
      }
      scheduleDraw()
      return
    }
    if (tool === 'select') {
      const hit = hitTest(world)
      const hov = hit !== null && hit.kind === 'corner' ? hit.id : null
      if (hoverRef.current !== hov) {
        hoverRef.current = hov
        scheduleDraw()
      }
      canvas.style.cursor =
        hit === null ? 'default' : hit.kind === 'wall' ? 'pointer' : hit.kind === 'room' ? 'default' : 'move'
      return
    }
    canvas.style.cursor = 'crosshair'
  }

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current
    pointersRef.current.delete(e.pointerId)
    const drag = dragRef.current
    if (drag !== null && drag.kind === 'pinch') {
      if (pointersRef.current.size < 2) {
        let rest: PointerPos | undefined
        for (const q of pointersRef.current.values()) { rest = q; break }
        dragRef.current = rest ? { kind: 'pan', mx0: rest.mx, my0: rest.my, ox0: viewRef.current.ox, oy0: viewRef.current.oy } : null
      }
      return
    }
    if (drag !== null && drag.kind !== 'pan' && drag.moved) propsRef.current.onChange(drag.last, true)
    dragRef.current = null
    if (canvas) canvas.style.cursor = propsRef.current.tool === 'select' ? 'default' : 'crosshair'
  }

  const handlePointerCancel = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    pointersRef.current.delete(e.pointerId)
    dragRef.current = null
  }

  const handlePointerLeave = (): void => {
    if (hoverRef.current !== null) {
      hoverRef.current = null
      scheduleDraw()
    }
  }

  const handleDoubleClick = (e: ReactMouseEvent<HTMLCanvasElement>): void => {
    e.preventDefault()
    endChain()
  }

  const handleContextMenu = (e: ReactMouseEvent<HTMLCanvasElement>): void => {
    e.preventDefault()
    endChain()
  }

  // ------------------------------------------------------------------ effects

  // listeners + resize observer (created once)
  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ro = new ResizeObserver(() => {
      resizeCanvas()
      if (pendingFitRef.current) tryFit()
      else scheduleDraw()
    })
    ro.observe(wrap)
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const view = viewRef.current
      const wx = (mx - view.ox) / view.scale
      const wz = (my - view.oy) / view.scale
      const factor = Math.exp(-e.deltaY * 0.00125)
      view.scale = Math.max(6, Math.min(400, view.scale * factor))
      view.ox = mx - wx * view.scale
      view.oy = my - wz * view.scale
      scheduleDraw()
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null
      if (t !== null && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        propsRef.current.onDelete?.()
      } else if (e.key === 'Escape') {
        if (chainRef.current !== null) endChain()
        else propsRef.current.onSelect(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      ro.disconnect()
      canvas.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      if (rafRef.current !== 0) cancelAnimationFrame(rafRef.current)
    }
  }, [resizeCanvas, tryFit, scheduleDraw, endChain])

  // redraw whenever anything (props) changes
  useEffect(() => {
    resizeCanvas()
    scheduleDraw()
  })

  // fit on mount / level / home change
  useEffect(() => {
    pendingFitRef.current = true
    tryFit()
  }, [props.levelId, props.spec.id, tryFit])

  // leaving the wall tool cancels any chain
  useEffect(() => {
    if (props.tool !== 'wall') endChain()
  }, [props.tool, endChain])

  // ------------------------------------------------------------------ render

  return (
    <div
      ref={wrapRef}
      className={props.className}
      style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
    >
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
      />
      <button
        type="button"
        onClick={() => {
          pendingFitRef.current = true
          tryFit()
        }}
        style={{
          position: 'absolute',
          top: 10,
          right: 10,
          padding: '4px 10px',
          fontSize: '11px',
          fontWeight: 600,
          color: '#e9d3a6',
          background: 'rgba(233,211,166,0.12)',
          border: '1px solid rgba(233,211,166,0.35)',
          borderRadius: 6,
          cursor: 'pointer',
        }}
      >
        Fit
      </button>
    </div>
  )
}

=== END FILE ===