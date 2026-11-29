import type { FurnitureItem, HomeSpec, LevelSpec, OpeningSpec, RoofSpec, RoomSpec, V2, WallSpec } from '../model/spec'
import { wallSplitTop } from '../builder/normalize'

// Pure spec operations for the editor. Every op returns a NEW spec (deep copy) so undo is trivial.

export function clone<T>(v: T): T { return structuredClone(v) }

let seq = 0
export function uid(prefix: string): string { seq++; return `${prefix}-${Date.now().toString(36)}${seq.toString(36)}` }

export function level(spec: HomeSpec, levelId: string): LevelSpec {
  return spec.levels.find((l) => l.id === levelId) ?? spec.levels[0]
}

function edit(spec: HomeSpec, fn: (s: HomeSpec) => void): HomeSpec {
  const s = clone(spec)
  fn(s)
  return s
}

export const snap = (v: number, step = 0.05) => Math.round(v / step) * step

// ---------------------------------------------------------------------------------------------
// corners & walls
// ---------------------------------------------------------------------------------------------

export function moveCorner(spec: HomeSpec, levelId: string, cornerId: string, p: V2): HomeSpec {
  return moveCorners(spec, levelId, { [cornerId]: p })
}

export function moveCorners(spec: HomeSpec, levelId: string, corners: Record<string, V2>): HomeSpec {
  return edit(spec, (s) => {
    const L = level(s, levelId)
    for (const [id, p] of Object.entries(corners)) {
      if (L.corners[id]) L.corners[id] = [p[0], p[1]]
    }
  })
}

export function wallLength(L: LevelSpec, w: WallSpec): number {
  const a = L.corners[w.a], b = L.corners[w.b]
  return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0
}

/** split a wall at fraction t (0..1); openings stay where they were; rooms get the new corner inserted */
export function splitWall(spec: HomeSpec, levelId: string, wallId: string, t: number, existingCorner?: string): { spec: HomeSpec; corner: string | null } {
  let corner: string | null = null
  const next = edit(spec, (s) => {
    const L = level(s, levelId)
    const i = L.walls.findIndex((w) => w.id === wallId)
    if (i < 0) return
    const w = L.walls[i]
    const a = L.corners[w.a], b = L.corners[w.b]
    if (!a || !b) return
    const len = wallLength(L, w)
    if (len < 0.2) return
    const cut = Math.max(0.1, Math.min(len - 0.1, len * t))
    const id = existingCorner ?? uid('c')
    corner = id
    L.corners[id] ??= [a[0] + (b[0] - a[0]) * (cut / len), a[1] + (b[1] - a[1]) * (cut / len)]
    const top = wallSplitTop(w, cut / len)
    const w1: WallSpec = { ...clone(w), ...top?.first, id: uid('w'), b: id, openings: (w.openings ?? []).filter((o) => o.at < cut) }
    const w2: WallSpec = { ...clone(w), ...top?.second, id: uid('w'), a: id, openings: (w.openings ?? []).filter((o) => o.at >= cut).map((o) => ({ ...o, at: o.at - cut })) }
    L.walls.splice(i, 1, w1, w2)
    for (const r of L.rooms) {
      for (let k = 0; k < r.poly.length; k++) {
        const p = r.poly[k], q = r.poly[(k + 1) % r.poly.length]
        if (!r.poly.includes(id) && ((p === w.a && q === w.b) || (p === w.b && q === w.a))) { r.poly.splice(k + 1, 0, id); break }
      }
    }
  })
  return { spec: next, corner }
}

export function addWall(spec: HomeSpec, levelId: string, a: V2 | string, b: V2 | string, props: Partial<WallSpec> = {}): HomeSpec {
  return edit(spec, (s) => {
    const L = level(s, levelId)
    const cid = (p: V2 | string) => {
      if (typeof p === 'string') return p
      // reuse a corner within 10 cm
      for (const [id, c] of Object.entries(L.corners)) if (Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.1) return id
      const id = uid('c'); L.corners[id] = [p[0], p[1]]; return id
    }
    const ia = cid(a), ib = cid(b)
    if (ia === ib) return
    L.walls.push({ id: uid('w'), a: ia, b: ib, ...props })
  })
}

export function deleteWall(spec: HomeSpec, levelId: string, wallId: string): HomeSpec {
  return edit(spec, (s) => {
    const L = level(s, levelId)
    L.walls = L.walls.filter((w) => w.id !== wallId)
    pruneCorners(L)
  })
}

function pruneCorners(L: LevelSpec): void {
  const used = new Set<string>()
  for (const w of L.walls) { used.add(w.a); used.add(w.b) }
  for (const r of L.rooms) for (const c of r.poly) used.add(c)
  for (const id of Object.keys(L.corners)) if (!used.has(id)) delete L.corners[id]
}

export function updateWall(spec: HomeSpec, levelId: string, wallId: string, patch: Partial<WallSpec>): HomeSpec {
  return edit(spec, (s) => {
    const w = level(s, levelId).walls.find((x) => x.id === wallId)
    if (w) Object.assign(w, patch)
  })
}

// ---------------------------------------------------------------------------------------------
// openings
// ---------------------------------------------------------------------------------------------

export const OPENING_DEFAULTS: Record<OpeningSpec['kind'], Omit<OpeningSpec, 'id' | 'at'>> = {
  window: { kind: 'window', width: 1.4, sill: 0.85, head: 2.25, panes: 2 },
  slider: { kind: 'slider', width: 2.4, sill: 0, head: 2.4, panes: 2 },
  door: { kind: 'door', width: 0.9, sill: 0, head: 2.1 },
  pivot: { kind: 'pivot', width: 1.1, sill: 0, head: 2.4 },
  garage: { kind: 'garage', width: 2.7, sill: 0, head: 2.2 },
  opening: { kind: 'opening', width: 1.2, sill: 0, head: 2.2 },
}

/** clamp an opening inside its wall and away from neighbours */
export function fitOpening(L: LevelSpec, w: WallSpec, o: OpeningSpec): OpeningSpec {
  const len = wallLength(L, w)
  const width = Math.min(o.width, Math.max(0.4, len - 0.3))
  const at = Math.max(width / 2 + 0.12, Math.min(len - width / 2 - 0.12, o.at))
  return { ...o, width, at }
}

export function addOpening(spec: HomeSpec, levelId: string, wallId: string, at: number, kind: OpeningSpec['kind']): { spec: HomeSpec; id: string } {
  const id = uid('o')
  const next = edit(spec, (s) => {
    const L = level(s, levelId)
    const w = L.walls.find((x) => x.id === wallId)
    if (!w) return
    const o = fitOpening(L, w, { id, at, ...OPENING_DEFAULTS[kind] })
    w.openings = [...(w.openings ?? []), o]
  })
  return { spec: next, id }
}

export function updateOpening(spec: HomeSpec, levelId: string, wallId: string, openingId: string, patch: Partial<OpeningSpec>): HomeSpec {
  return edit(spec, (s) => {
    const L = level(s, levelId)
    const w = L.walls.find((x) => x.id === wallId)
    if (!w?.openings) return
    w.openings = w.openings.map((o) => (o.id === openingId ? fitOpening(L, w, { ...o, ...patch }) : o))
  })
}

export function deleteOpening(spec: HomeSpec, levelId: string, wallId: string, openingId: string): HomeSpec {
  return edit(spec, (s) => {
    const w = level(s, levelId).walls.find((x) => x.id === wallId)
    if (w?.openings) w.openings = w.openings.filter((o) => o.id !== openingId)
  })
}

// ---------------------------------------------------------------------------------------------
// rooms, roofs, furniture
// ---------------------------------------------------------------------------------------------

export function updateRoom(spec: HomeSpec, levelId: string, roomId: string, patch: Partial<RoomSpec>): HomeSpec {
  return edit(spec, (s) => {
    const r = level(s, levelId).rooms.find((x) => x.id === roomId)
    if (r) Object.assign(r, patch)
  })
}

export function updateRoof(spec: HomeSpec, roofId: string, patch: Partial<RoofSpec>): HomeSpec {
  return edit(spec, (s) => {
    const r = s.roofs.find((x) => x.id === roofId)
    if (r) Object.assign(r, patch)
  })
}

export function addFurniture(spec: HomeSpec, item: Omit<FurnitureItem, 'id'>): { spec: HomeSpec; id: string } {
  const id = uid('f')
  return { spec: edit(spec, (s) => { s.furniture = [...(s.furniture ?? []), { ...item, id }] }), id }
}

export function updateFurniture(spec: HomeSpec, id: string, patch: Partial<FurnitureItem>): HomeSpec {
  return edit(spec, (s) => {
    s.furniture = (s.furniture ?? []).map((f) => (f.id === id ? { ...f, ...patch, p: patch.p ? { ...f.p, ...patch.p } : f.p } : f))
  })
}

export function deleteFurniture(spec: HomeSpec, id: string): HomeSpec {
  return edit(spec, (s) => { s.furniture = (s.furniture ?? []).filter((f) => f.id !== id) })
}

// ---------------------------------------------------------------------------------------------
// history
// ---------------------------------------------------------------------------------------------

export class History {
  private past: HomeSpec[] = []
  private future: HomeSpec[] = []
  constructor(public current: HomeSpec, private limit = 80) {}
  push(next: HomeSpec): HomeSpec {
    if (next === this.current) return next
    this.past.push(this.current)
    if (this.past.length > this.limit) this.past.shift()
    this.future = []
    this.current = next
    return next
  }
  /** replace without a new undo step (continuous drags) */
  replace(next: HomeSpec): HomeSpec { this.current = next; return next }
  undo(): HomeSpec | null { const p = this.past.pop(); if (!p) return null; this.future.push(this.current); this.current = p; return p }
  redo(): HomeSpec | null { const f = this.future.pop(); if (!f) return null; this.past.push(this.current); this.current = f; return f }
  get canUndo(): boolean { return this.past.length > 0 }
  get canRedo(): boolean { return this.future.length > 0 }
}

// ---------------------------------------------------------------------------------------------
// geometry helpers for hit testing in plan space
// ---------------------------------------------------------------------------------------------

export function nearestWall(L: LevelSpec, p: V2): { wall: WallSpec; t: number; dist: number; at: number } | null {
  let best: { wall: WallSpec; t: number; dist: number; at: number } | null = null
  for (const w of L.walls) {
    const a = L.corners[w.a], b = L.corners[w.b]
    if (!a || !b) continue
    const dx = b[0] - a[0], dz = b[1] - a[1]
    const L2 = dx * dx + dz * dz
    if (L2 < 1e-6) continue
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2))
    const d = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t)
    if (!best || d < best.dist) best = { wall: w, t, dist: d, at: t * Math.sqrt(L2) }
  }
  return best
}

export function nearestCorner(L: LevelSpec, p: V2, max = 0.4): string | null {
  let best: string | null = null, bd = max
  for (const [id, c] of Object.entries(L.corners)) {
    const d = Math.hypot(c[0] - p[0], c[1] - p[1])
    if (d < bd) { bd = d; best = id }
  }
  return best
}
