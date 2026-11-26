# plan-canvas iter 2 (opencode-go/glm-5.3)

usage: {"input_tokens":31821,"output_tokens":2309,"cache_read_input_tokens":256,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.05477556,"allowance":0.01643267,"tokens":{"input":31821,"output":2309,"reasoning":320,"cache_read":256,"cache_write_5m":0,"cache_write_1h":0}}}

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
  ctx.font = '600 11px ui-sans-serif, system! , sans-serif'.replace('!', ''), // placeholder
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
}

=== END FILE ===