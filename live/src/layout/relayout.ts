// Re-lays-out the furniture of one room with the floor-object solver (./solver.ts, ported from Holodeck) and the
// room-kind templates (./templates.ts), keeping the room's inventory: the same item types and counts, an item that
// cannot be placed sensibly reported as missing. Fixed and plumbing items stay where they are and act as obstacles. Attached items follow their furniture: table lamps ride on their nightstand / dresser / desk, art
// re-hangs above the bed or sofa, a dining pendant re-centres over the table, rugs are laid under their group.
// Wall snapping (furniture/snap.ts) is applied to the result, so what is returned is exactly what gets built.
//
// Pure layout logic: the caller supplies item bounds (the real furniture generators) and floor heights, and ranks
// the returned candidates with the layout lint (see src/test/relayout.test.ts and tools/relayout.mjs).
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import { inPoly, inWallHits, overlap, NON_BLOCKING, SURFACE_ITEMS, type ItemBounds, type P } from '../model/lint'
import { snapAll, WALL_HUNG } from '../furniture/snap'
import type { LocalBox, SolverObject } from './constraints'
import { faceBehind, faceDist, faceParam, facePoint, roomGeom, roomOfPoint, solidRuns, type Face, type RoomGeom } from './room'
import { boundsOf, FloorSolver, footprint, normRot, placementOf, solveFloorLocally, zonePlacement, type Placement, type Solution } from './solver'
import type { FloorSolveRequest, FloorSolveResult } from './solver'
import { roomTemplate, type InvItem } from './templates'

export interface LayoutContext {
  /** the normalized spec (walls as built) */
  spec: HomeSpec
  bounds(it: FurnitureItem): ItemBounds | null
  floorAt(levelId: string, x: number, z: number): number
}
export interface Candidate {
  /** the whole home's furniture with this room re-laid-out */
  furniture: FurnitureItem[]
  score: number
  originalScore: number
  notes: string[]
}

/** stay where they are: plumbing, built-ins, kitchen, things fixed to walls or ceilings */
export const FIXED = new Set(['kitchenRun', 'fridge', 'island', 'vanity', 'toilet', 'shower', 'tub', 'fireplace', 'wardrobe', 'curtain', 'downlight', 'model:aircon'])
const ATTACHED = new Set([...FIXED, 'barStool'])
const SURFACE_TOPS = new Set(['nightstand', 'dresser', 'desk', 'mediaConsole', 'coffeeTable', 'diningTable', 'shelving', 'bench'])
const isSurface = (it: FurnitureItem) => SURFACE_ITEMS.has(it.type) || (it.type === 'plantPot' && typeof it.y === 'number')
const levelOf = (spec: HomeSpec, it: FurnitureItem) => it.level ?? spec.levels[0].id
const r3 = (v: number) => Math.round(v * 1000) / 1000
const facingRot = (n: P) => normRot((Math.atan2(n[0], n[1]) * 180) / Math.PI)

interface RelayoutOptions {
  seeds?: number[]; maxMs?: number; additions?: ReadonlySet<string>; locked?: ReadonlySet<string>; allowFreestanding?: boolean; reserved?: (FurnitureItem & { w: number; d: number })[]
}

export function relayoutRoom(ctx: LayoutContext, furniture: FurnitureItem[], levelId: string, roomId: string, opt?: RelayoutOptions): Candidate[] {
  return solveFloorLocally(relayoutRoomSteps(ctx, furniture, levelId, roomId, opt))
}

export function* relayoutRoomSteps(ctx: LayoutContext, furniture: FurnitureItem[], levelId: string, roomId: string, opt: RelayoutOptions = {}):
Generator<FloorSolveRequest, Candidate[], FloorSolveResult> {
  const spec = ctx.spec
  const level = spec.levels.find((l) => l.id === levelId)
  const room = level?.rooms.find((r) => r.id === roomId)
  if (!level || !room) throw new Error(`no room ${roomId} on level ${levelId}`)
  const G = roomGeom(level, room)
  const boxOf = (it: FurnitureItem): { box: LocalBox; height: number } | null => {
    const b = ctx.bounds(it)
    return b ? { box: { minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] }, height: b.max[1] } : null
  }
  // a tabletop item belongs to the room of the furniture it stands on
  const roomIdOf = (it: FurnitureItem) => {
    let q = it
    if (isSurface(it)) q = furniture.find((s) => s !== it && SURFACE_TOPS.has(s.type) && levelOf(spec, s) === levelOf(spec, it) && covers(s, it.x, it.z, boxOf)) ?? it
    return roomOfPoint(level, q.x, q.z, q.type)?.id
  }
  const inRoom = (it: FurnitureItem) => levelOf(spec, it) === levelId && (opt.additions?.has(it.id) || roomIdOf(it) === roomId)
  const mine: FurnitureItem[] = furniture.filter(inRoom).map((it) => (it.p ? { ...it, p: { ...it.p } } : { ...it }))

  // ---- classify -----------------------------------------------------------------------------------------
  const hung = mine.filter((it) => WALL_HUNG.has(it.type))
  const surface = mine.filter(isSurface)
  const ceiling = mine.filter((it) => it.y === 'ceiling')
  const fixed = mine.filter((it) => opt.additions ? !opt.additions.has(it.id) :
    (ATTACHED.has(it.type) || it.p?.builtIn === true || opt.locked?.has(it.id)) && it.y !== 'ceiling')
  const movable = mine.filter((it) => !hung.includes(it) && !surface.includes(it) && !ceiling.includes(it) && !fixed.includes(it))

  const beds = movable.filter((it) => it.type === 'bed')
  const chairs = movable.filter((it) => it.type === 'diningChair')
  const table = movable.find((it) => it.type === 'diningTable' || it.type === 'diningSet')
  const tableChairs = table?.type === 'diningTable' ? chairs : []
  const diningPendants = table ? ceiling.filter((p) => p.type === 'pendant' && Math.hypot(p.x - table.x, p.z - table.z) < 1.6
    && !fixed.some((f) => (f.type === 'island' || f.type === 'kitchenRun') && covers(f, p.x, p.z, boxOf))) : []

  // ---- solver inputs ------------------------------------------------------------------------------------------
  const inv: InvItem[] = []
  const initial: Placement[] = []
  const snapped = snapAll(furniture.filter((it) => levelOf(spec, it) === levelId), () => level, (it) => boxOf(it)?.box ?? null)
  for (const item of opt.reserved ?? []) {
    const box = { minX: -item.w / 2, maxX: item.w / 2, minZ: -item.d / 2, maxZ: item.d / 2 }
    initial.push(placementOf({ ...item, id: `reserved:${item.id}` }, box, 2))
  }
  const originally = new Map(snapped.map((it) => [it.id, it]))
  const movableIds = new Set(movable.map((it) => it.id))
  const [x0, z0, x1, z1] = G.bbox
  const vicinity: P[] = [[x0 - 0.5, z0 - 0.5], [x1 + 0.5, z0 - 0.5], [x1 + 0.5, z1 + 0.5], [x0 - 0.5, z1 + 0.5]]
  for (const it of snapped) {
    if (movableIds.has(it.id) || it.y === 'ceiling' || NON_BLOCKING.has(it.type) || WALL_HUNG.has(it.type) || isSurface(it)) continue
    const bb = boxOf(it)
    if (!bb) continue
    const p = placementOf(it, bb.box, bb.height)
    if (it.type === 'barStool') p.access = footprint(p.x, p.z, p.rot, {
      ...bb.box, minZ: bb.box.minZ - 0.45, maxZ: bb.box.minZ,
    })
    if (overlap(p.fp, vicinity)) initial.push(p)
  }
  G.windows.forEach((Z) => initial.push(zonePlacement(`window:${Z.o.id}`, 'window', Z)))
  G.doors.forEach((Z) => initial.push(zonePlacement(`door:${Z.o.id}`, 'door', Z)))
  const fire = fixed.find((it) => it.type === 'fireplace')
  const media = [...fixed, ...movable].find((it) => it.type === 'mediaConsole')
  // the view: the wall with the most glass (windows and sliders), its largest pane as the target
  const glazing = [...G.windows, ...G.doors.filter((Z) => Z.o.kind === 'slider')]
  const exterior = glazing.filter((Z) => Z.X.w.outside)
  const glass = exterior.length ? exterior : glazing
  const glassOf = (X: typeof glass[number]['X']) => glass.filter((Z) => Z.X === X).reduce((t, Z) => t + Z.o.width * (Z.o.head - Z.o.sill), 0)
  const view = [...glass].sort((a, b) => glassOf(b.X) - glassOf(a.X) || b.o.width * (b.o.head - b.o.sill) - a.o.width * (a.o.head - a.o.sill))[0]
  const focal = fire ? fire.id : media ? media.id : view ? `${view.kind === 'window' ? 'window' : 'door'}:${view.o.id}` : null
  const kitchen = fixed.find((it) => it.type === 'island') ?? fixed.find((it) => it.type === 'kitchenRun')

  // ---- solve (Holodeck's DFS over a few seeds); every candidate must place the room's anchor ---------------------
  for (const it of movable) { const bb = boxOf(it); if (bb) inv.push({ it, ...bb }) }
  const pendant = diningPendants[0]
  if (pendant) initial.push(placementOf(pendant, { minX: -0.01, maxX: 0.01, minZ: -0.01, maxZ: 0.01 }, 0, { virtual: true }))
  const tableBox = table?.type === 'diningSet' ? boxOf({ ...table, type: 'diningTable' })?.box : undefined
  const objects = roomTemplate({
    kind: room.kind, inv: inv.filter((q) => q.it.type !== 'rug' && !tableChairs.includes(q.it)),
    focal, kitchen: kitchen?.id, pendant: pendant?.id, tableBox,
  })
  if (opt.allowFreestanding && !G.faces.length) {
    for (const object of objects) {
      object.constraints = object.constraints.flatMap((constraint): typeof object.constraints => {
        if (constraint.type === 'global') return [{ ...constraint, constraint: 'middle' }]
        if (constraint.type === 'design' && constraint.constraint === 'solid-back') return []
        return [constraint]
      })
    }
  }
  for (const object of objects) if (!opt.additions?.has(object.name)) object.preferred = originally.get(object.name)
  const originalPlacements = new Map(initial.map((p) => [p.name, p]))
  for (const { it, box, height } of inv) {
    const authored = originally.get(it.id) ?? it
    const face = faceBehind(G, authored.x, authored.z, authored.rot ?? 0, box.minZ)
    originalPlacements.set(it.id, placementOf(authored, box, height, { face }))
  }
  const anchor = objects[0]?.name
  const solved = yield { G, initial, objects, seeds: opt.seeds ?? [1, 2, 3], maxMs: opt.maxMs ?? 3000 }
  const sols = solved.flatMap(({ solutions, doorKeep }) => solutions.map((sol) => ({ sol, doorKeep })))
    .filter(({ sol }) => !anchor || sol.placed.has(anchor))
  const originalScore = new FloorSolver(G).layoutScore(objects, originalPlacements)
  const seen = new Set<string>()
  const ranked = sols.sort((a, b) => a.sol.missing.length - b.sol.missing.length || b.sol.score - a.sol.score).filter(({ sol }) => {
    const k = objects.map((o) => { const p = sol.placed.get(o.name); return p ? `${Math.round(p.x * 10)},${Math.round(p.z * 10)},${p.rot}` : '-' }).join('|')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).slice(0, 24)

  // ---- build each candidate -------------------------------------------------------------------------------------
  const out: Candidate[] = []
  for (const { sol, doorKeep } of ranked) {
    const cn: string[] = []
    const placedItems = new Map<string, FurnitureItem>()
    const pose = (it: FurnitureItem, p: Placement): FurnitureItem => ({ ...it, x: r3(p.x), z: r3(p.z), rot: p.rot })
    for (const it of movable) {
      if (it.type === 'rug' || tableChairs.includes(it)) continue
      const p = sol.placed.get(it.id)
      if (p) placedItems.set(it.id, pose(it, p))
      else if (inv.some((q) => q.it === it)) cn.push(`dropped ${it.id} (${it.type}): no sensible place`)
      else placedItems.set(it.id, it)
    }
    const obstacles = [...sol.placed.values()].filter((p) => !p.virtual)
    // dining chairs all round the table
    const tbl = table ? sol.placed.get(table.id) : undefined
    if (table && tableChairs.length) {
      if (!tbl) cn.push(`dropped ${tableChairs.map((c) => c.id).join(', ')}: no table`)
      else {
        const solver = new FloorSolver(G)
        solver.doorKeep = doorKeep
        const seats = chairsAround(solver, tbl, tableChairs, boxOf, obstacles)
        for (const c of tableChairs) { const s = seats.get(c.id); if (s) placedItems.set(c.id, s); else cn.push(`dropped ${c.id} (diningChair): no room at the table`) }
      }
    }
    // rugs under their group
    const rugs = movable.filter((it) => it.type === 'rug')
    const bedP = beds[0] ? sol.placed.get(beds[0].id) : undefined
    const sofaP = [...sol.placed.values()].find((p) => p.type === 'sofa')
    const laid: P[][] = []
    rugs.forEach((rug, i) => {
      const group = i === 0 ? bedP ?? sofaP ?? tbl : i === 1 ? (bedP ? sofaP ?? tbl : tbl) : undefined
      const r = (group ? layRug(G, rug, group, sol, boxOf, laid) : null) ?? rug
      placedItems.set(rug.id, r)
      const bb = boxOf(r)
      if (bb) laid.push(footprint(r.x, r.z, r.rot ?? 0, bb.box))
    })
    // pendants over the table
    for (const p of diningPendants) placedItems.set(p.id, tbl ? { ...p, x: r3(tbl.fp.reduce((s, q) => s + q[0], 0) / 4), z: r3(tbl.fp.reduce((s, q) => s + q[1], 0) / 4) } : p)
    for (const p of ceiling) if (!placedItems.has(p.id)) placedItems.set(p.id, p)
    for (const it of fixed) placedItems.set(it.id, it)
    // tabletop items ride on their support
    const before = [...movable, ...fixed]
    const taken = new Set<string>()
    for (const s of surface) {
      const sup = supportOf(s, before, boxOf) ?? before.find((q) => q.x === s.x && q.z === s.z && SURFACE_TOPS.has(q.type))
      let target = sup && placedItems.has(sup.id) && !taken.has(sup.id + s.type) ? placedItems.get(sup.id) as FurnitureItem : undefined
      let local: P = [0, 0]
      if (target && sup) { const t = ((sup.rot ?? 0) * Math.PI) / 180, dx = s.x - sup.x, dz = s.z - sup.z; local = [dx * Math.cos(t) - dz * Math.sin(t), dx * Math.sin(t) + dz * Math.cos(t)] }
      if (!target) {
        target = [...placedItems.values()].filter((q) => SURFACE_TOPS.has(q.type) && q.type !== 'coffeeTable' && !taken.has(q.id + s.type)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]
        local = [0, 0]
      }
      if (!target) { cn.push(`dropped ${s.id} (${s.type}): nothing to stand on`); continue }
      taken.add(target.id + s.type)
      const tb = boxOf(target)
      const t = ((target.rot ?? 0) * Math.PI) / 180
      const lx = Math.max((tb?.box.minX ?? -0.1) + 0.12, Math.min((tb?.box.maxX ?? 0.1) - 0.12, local[0])), lz = Math.max((tb?.box.minZ ?? -0.1) + 0.12, Math.min((tb?.box.maxZ ?? 0.1) - 0.12, local[1]))
      const x = target.x + lx * Math.cos(t) + lz * Math.sin(t), z = target.z - lx * Math.sin(t) + lz * Math.cos(t)
      placedItems.set(s.id, { ...s, x: r3(x), z: r3(z), y: r3(ctx.floorAt(levelId, x, z) + (tb?.height ?? 0.5)) })
    }
    // art above the bed / sofa / a low piece, else the longest bare wall
    const usedSpans: { F: Face; a: number; b: number }[] = []
    for (const a of hung) {
      const h = hangArt(G, level, a, [...placedItems.values()], boxOf, (x, z) => ctx.floorAt(levelId, x, z), usedSpans, bedP, sofaP)
      if (h) placedItems.set(a.id, h)
      else { cn.push(`kept ${a.id} (${a.type}) where it was: no better wall`); placedItems.set(a.id, a) }
    }
    const roomNew = mine.flatMap((it) => placedItems.get(it.id) ?? [])
    const snappedRoom = snapAll(roomNew, () => level, (it) => boxOf(it)?.box ?? null)
    const byId = new Map(snappedRoom.map((it) => [it.id, it]))
    const fixedIds = new Set(fixed.map((it) => it.id))
    const merged = furniture.flatMap((it) => {
      if (!inRoom(it) || fixedIds.has(it.id)) return [it]
      const next = byId.get(it.id)
      return next ? [tidy(next)] : []
    })
    out.push({ furniture: merged, score: sol.score, originalScore, notes: cn })
  }
  return out
}

const tidy = (it: FurnitureItem): FurnitureItem => {
  const o: FurnitureItem = { ...it, x: r3(it.x), z: r3(it.z) }
  if (o.rot !== undefined) o.rot = Math.round(o.rot * 10) / 10
  if (o.p && !Object.keys(o.p).length) delete o.p
  return o
}
function covers(q: FurnitureItem, x: number, z: number, boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null): boolean {
  const b = boxOf(q)
  return !!b && inPoly(x, z, footprint(q.x, q.z, q.rot ?? 0, b.box, 0.02))
}
/** the floor item a tabletop item stands on */
function supportOf(s: FurnitureItem, items: FurnitureItem[], boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null): FurnitureItem | undefined {
  return items.find((q) => q !== s && SURFACE_TOPS.has(q.type) && covers(q, s.x, s.z, boxOf))
}

/** Fit symmetrical chair arrangements first. Each chair uses its own measured bounds. */
function chairsAround(solver: FloorSolver, tbl: Placement, chairs: FurnitureItem[], boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null, obstacles: Placement[]): Map<string, FurnitureItem> {
  const b = tbl.box, len = b.maxX - b.minX
  const maxPerSide = Math.max(1, Math.floor((len + 0.05) / 0.62))
  const t = (tbl.rot * Math.PI) / 180
  const tuck = 0.1
  let best = new Map<string, FurnitureItem>()
  const endsFirst = chairs.length >= 4 || chairs.length % 2 !== 0
  for (const ends of endsFirst ? [chairs.length % 2 === 0 ? 2 : 1, 0] : [0, 2]) {
    const perSide = Math.min(maxPerSide, Math.max(0, Math.floor((chairs.length - ends) / 2)))
    const slots: { x: number; z: number; rot: number }[] = []
    const cz = (b.minZ + b.maxZ) / 2
    if (ends > 0) slots.push({ x: b.maxX, z: cz, rot: -90 })
    if (ends > 1) slots.push({ x: b.minX, z: cz, rot: 90 })
    for (let i = 0; i < perSide; i++) {
      const x = b.minX + len * (i + 0.5) / perSide
      slots.push({ x, z: b.minZ, rot: 0 }, { x, z: b.maxZ, rot: 180 })
    }
    const taken: Placement[] = []
    const result = new Map<string, FurnitureItem>()
    for (const slot of slots) {
      const chair = chairs[result.size]
      if (!chair) break
      const cb = boxOf(chair)
      if (!cb) break
      const rot = normRot(tbl.rot + slot.rot), angle = rot * Math.PI / 180
      const d = cb.box.maxZ - tuck
      const x = tbl.x + slot.x * Math.cos(t) + slot.z * Math.sin(t) - Math.sin(angle) * d
      const z = tbl.z - slot.x * Math.sin(t) + slot.z * Math.cos(t) - Math.cos(angle) * d
      const item = { ...chair, x: r3(x), z: r3(z), rot }
      const p = placementOf(item, cb.box, cb.height)
      const object: SolverObject = { name: chair.id, type: chair.type, box: cb.box, height: cb.height, constraints: [] }
      const candidate = { ...p, face: null }
      if (!solver.staticOk(object, candidate) || !solver.freeOf(object, candidate, [...obstacles, ...taken])) continue
      taken.push(p)
      result.set(chair.id, item)
    }
    if (result.size === chairs.length) return result
    if (result.size > best.size) best = result
  }
  return best
}

/** a rug under its group: under the lower two thirds of a bed, or under the front legs of a sofa and its table */
function layRug(G: RoomGeom, rug: FurnitureItem, group: Placement, sol: Solution, boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null, laid: P[][]): FurnitureItem | null {
  const p = { ...(rug.p ?? {}) } as Record<string, number | string | boolean>
  let L = typeof p.len === 'number' ? p.len : 2.8, W = typeof p.wid === 'number' ? p.wid : 2.0
  if (W > L) [L, W] = [W, L]
  const b = group.box, gw = b.maxX - b.minX, gl = b.maxZ - b.minZ
  let cz: number
  if (group.type === 'bed') {
    L = Math.max(L, Math.min(gw + 0.9, 3.0))
    const start = b.minZ + gl / 3
    W = Math.min(W, gl * (2 / 3) + 0.75)
    cz = start + W / 2
  } else if (group.type === 'sofa') {
    L = Math.max(L, Math.min(gw + 0.4, 3.2))
    const ct = [...sol.placed.values()].find((q) => q.type === 'coffeeTable')
    const reach = ct ? Math.max(...ct.fp.map(([x, z]) => { const dx = x - group.x, dz = z - group.z, t = (group.rot * Math.PI) / 180; return dx * Math.sin(t) + dz * Math.cos(t) })) : b.maxZ + 1.2
    W = Math.max(W, Math.min(reach - (b.maxZ - 0.3) + 0.5, 2.6))
    cz = b.maxZ - 0.3 + W / 2
  } else {
    // dining table: the rug reaches 0.6 m past the edge so pulled-out chairs stay on it
    L = Math.max(L, gw + 1.2); W = Math.max(W, gl + 1.2)
    cz = (b.minZ + b.maxZ) / 2
  }
  const cx = (b.minX + b.maxX) / 2
  const t = (group.rot * Math.PI) / 180
  // the largest rug (up to the wanted size) that fits, as close to the wanted position as possible
  let best: { it: FurnitureItem; key: number } | null = null
  for (let l = L; l >= 1.6 - 1e-9; l -= 0.1) for (let w = W; w >= 1.2 - 1e-9; w -= 0.1) {
    if (best && l * w < best.key - 1e-9) continue
    for (const dx of [0, -0.1, 0.1, -0.2, 0.2, -0.35, 0.35]) for (const dz of [0, -0.1, 0.1, -0.2, 0.2]) {
      const lx = cx + dx, lz = cz + dz + (group.type === 'bed' ? (w - W) / 2 : 0)
      const x = group.x + lx * Math.cos(t) + lz * Math.sin(t), z = group.z - lx * Math.sin(t) + lz * Math.cos(t)
      const it: FurnitureItem = { ...rug, x: r3(x), z: r3(z), rot: group.rot, p: { ...p, len: Math.round(l * 20) / 20, wid: Math.round(w * 20) / 20 } }
      const bb = boxOf(it)
      if (!bb) return null
      const fp = footprint(it.x, it.z, group.rot, bb.box)
      if (!fp.every(([px, pz]) => inPoly(px, pz, G.poly) && G.usable(px, pz)) || inWallHits(it, boundsOf(bb.box, bb.height), G.W).length) continue
      if (laid.some((q) => overlap(q, fp))) continue
      const key = l * w - (Math.abs(dx) + Math.abs(dz)) * 0.01
      if (!best || key > best.key) best = { it, key }
      break
    }
  }
  return best?.it ?? null
}

/** art centred above the bed headboard / the sofa back / a low piece, else on the longest bare wall */
function hangArt(G: RoomGeom, level: LevelSpec, art: FurnitureItem, items: FurnitureItem[], boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null, floorAt: (x: number, z: number) => number, used: { F: Face; a: number; b: number }[], bedP?: Placement, sofaP?: Placement): FurnitureItem | null {
  const ab = boxOf(art)
  if (!ab) return null
  const w = ab.box.maxX - ab.box.minX, h = ab.height
  const ceilingH = G.room.ceiling === 'vault' ? 99 : G.room.ceilingHeight ?? level.ceiling
  const floorPieces = items.filter((q) => !WALL_HUNG.has(q.type) && q.y !== 'ceiling' && !isSurface(q) && q.type !== 'rug' && q.type !== 'curtain')
  const tryAt = (F: Face, s: number): FurnitureItem | null => {
    const a = s - w / 2, b = s + w / 2
    if (a < F.s0 + 0.1 || b > F.s1 - 0.1) return null
    if (F.openings.some((q) => q.s1 + 0.1 > a && q.s0 - 0.1 < b)) return null
    if (used.some((u) => u.F === F && u.b + 0.3 > a && u.a - 0.3 < b)) return null
    // furniture standing in front of this stretch: the art clears its top
    let top = 0
    for (const q of floorPieces) {
      const qb = boxOf(q)
      if (!qb) continue
      const fp = footprint(q.x, q.z, q.rot ?? 0, qb.box)
      const ss = fp.map(([x, z]) => faceParam(F, x, z)), dd = fp.map(([x, z]) => faceDist(F, x, z))
      if (Math.min(...dd) > 0.65 || Math.max(...ss) < a - 0.05 || Math.min(...ss) > b + 0.05) continue
      top = Math.max(top, qb.height)
    }
    const bottom = Math.max(0.95, top + 0.2, 1.5 - h / 2)
    if (top > 1.6 || bottom + h > ceilingH - 0.12) return null
    const [x, z] = facePoint(F, s, 0.005)
    used.push({ F, a, b })
    return { ...art, x: r3(x), z: r3(z), y: r3(floorAt(x, z) + bottom), rot: facingRot(F.n) }
  }
  const centreOn = (P?: Placement) => {
    if (!P?.face) return null
    const s = P.fp.map(([x, z]) => faceParam(P.face as Face, x, z))
    return tryAt(P.face, (Math.min(...s) + Math.max(...s)) / 2)
  }
  const low = items.filter((q) => ['dresser', 'mediaConsole', 'desk', 'bench', 'nightstand'].includes(q.type))
  const viaLow = () => {
    for (const q of low) {
      const qb = boxOf(q)
      if (!qb) continue
      for (const F of G.faces) {
        const fp = footprint(q.x, q.z, q.rot ?? 0, qb.box)
        if (Math.min(...fp.map(([x, z]) => faceDist(F, x, z))) > 0.05) continue
        const ss = fp.map(([x, z]) => faceParam(F, x, z))
        const r = tryAt(F, (Math.min(...ss) + Math.max(...ss)) / 2)
        if (r) return r
      }
    }
    return null
  }
  const bare = () => { for (const run of solidRuns(G)) { const r = tryAt(run.F, (run.s0 + run.s1) / 2); if (r) return r } return null }
  return centreOn(bedP) ?? centreOn(sofaP) ?? viaLow() ?? bare()
}
