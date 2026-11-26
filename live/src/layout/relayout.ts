// Re-lays-out the furniture of one room with the floor-object solver (./solver.ts, ported from Holodeck) and the
// room-kind templates (./templates.ts), keeping the room's inventory: the same item types and counts, an item that
// cannot be placed sensibly dropped, an obviously missing companion added (a second nightstand, a dining table for
// orphaned dining chairs). Fixed and plumbing items stay where they are and act as obstacles; one that is plainly
// mis-set (a fireplace facing the wall it should stand against, a fixture poking into a wall) is settled onto its
// wall first. Attached items follow their furniture: table lamps ride on their nightstand / dresser / desk, art
// re-hangs above the bed or sofa, a dining pendant re-centres over the table, rugs are laid under their group.
// Wall snapping (furniture/snap.ts) is applied to the result, so what is returned is exactly what gets built.
//
// Pure layout logic: the caller supplies item bounds (the real furniture generators) and floor heights, and ranks
// the returned candidates with the layout lint (see src/test/relayout.test.ts and tools/relayout.mjs).
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import { inPoly, inWallHits, overlap, rect, SURFACE_ITEMS, type ItemBounds, type P } from '../model/lint'
import { BACK_TO_WALL, snapAll, snapToWall, WALL_HUNG } from '../furniture/snap'
import type { LocalBox, SolverObject } from './constraints'
import { faceDist, faceParam, facePoint, roomGeom, roomOfPoint, solidRuns, type Face, type RoomGeom } from './room'
import { boundsOf, FloorSolver, footprint, normRot, placementOf, zonePlacement, type Placement, type Solution } from './solver'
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
  notes: string[]
}

/** stay where they are: plumbing, built-ins, kitchen, things fixed to walls or ceilings */
export const FIXED = new Set(['kitchenRun', 'island', 'vanity', 'toilet', 'shower', 'tub', 'fireplace', 'wardrobe', 'barStool', 'curtain', 'downlight', 'model:aircon'])
const SURFACE_TOPS = new Set(['nightstand', 'dresser', 'desk', 'mediaConsole', 'coffeeTable', 'diningTable', 'shelving', 'bench'])
const isSurface = (it: FurnitureItem) => SURFACE_ITEMS.has(it.type) || (it.type === 'plantPot' && typeof it.y === 'number')
const levelOf = (spec: HomeSpec, it: FurnitureItem) => it.level ?? spec.levels[0].id
const r3 = (v: number) => Math.round(v * 1000) / 1000
const facingRot = (n: P) => normRot((Math.atan2(n[0], n[1]) * 180) / Math.PI)

export function relayoutRoom(ctx: LayoutContext, furniture: FurnitureItem[], levelId: string, roomId: string, opt: { seeds?: number[]; maxMs?: number } = {}): Candidate[] {
  const spec = ctx.spec
  const level = spec.levels.find((l) => l.id === levelId) as LevelSpec
  const room = level.rooms.find((r) => r.id === roomId)
  if (!room) throw new Error(`no room ${roomId} on level ${levelId}`)
  const G = roomGeom(level, room)
  const notes: string[] = []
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
  const inRoom = (it: FurnitureItem) => levelOf(spec, it) === levelId && roomIdOf(it) === roomId
  const floorY = ctx.floorAt(levelId, (G.bbox[0] + G.bbox[2]) / 2, (G.bbox[1] + G.bbox[3]) / 2)
  const mine: FurnitureItem[] = furniture.filter(inRoom).map((it) => (it.p ? { ...it, p: { ...it.p } } : { ...it }))

  // ---- classify -----------------------------------------------------------------------------------------
  const hung = mine.filter((it) => WALL_HUNG.has(it.type))
  const surface = mine.filter(isSurface)
  const ceiling = mine.filter((it) => it.y === 'ceiling')
  const fixed = mine.filter((it) => FIXED.has(it.type) && it.y !== 'ceiling')
  const movable = mine.filter((it) => !hung.includes(it) && !surface.includes(it) && !ceiling.includes(it) && !fixed.includes(it))

  // ---- settle mis-set fixed items onto their walls ----------------------------------------------------------
  for (const it of fixed) {
    const bb = boxOf(it)
    if (!bb) continue
    const settled = settleFixed(G, level, it, bb.box, bb.height)
    if (settled) { notes.push(`settled fixed ${it.id} (${it.type}): ${settled}`) }
  }

  // ---- companions ---------------------------------------------------------------------------------------------
  const ids = new Set(furniture.map((it) => it.id))
  const fresh = (base: string) => { let k = 2, id = `${base}${k}`; while (ids.has(id)) id = `${base}${++k}`; ids.add(id); return id }
  const beds = movable.filter((it) => it.type === 'bed')
  const stands = movable.filter((it) => it.type === 'nightstand')
  if (beds.length === 1 && stands.length === 1) {
    const ns = stands[0]
    const twin: FurnitureItem = { ...ns, id: fresh(ns.id.replace(/\d+$/, '')), p: ns.p ? { ...ns.p } : undefined }
    movable.push(twin)
    notes.push(`added ${twin.id}: second nightstand`)
    const lamp = surface.find((l) => supportOf(l, [ns], boxOf))
    if (lamp) { const l2: FurnitureItem = { ...lamp, id: fresh(lamp.id.replace(/\d+$/, '')), x: twin.x, z: twin.z }; surface.push(l2); notes.push(`added ${l2.id}: its lamp`) }
  }
  const chairs = movable.filter((it) => it.type === 'diningChair')
  const desk = movable.find((it) => it.type === 'desk')
  const deskChair = desk ? chairs.filter((c) => Math.hypot(c.x - desk.x, c.z - desk.z) < 1.6).sort((a, b) => Math.hypot(a.x - desk.x, a.z - desk.z) - Math.hypot(b.x - desk.x, b.z - desk.z))[0] ?? null : null
  const tableChairs = chairs.filter((c) => c !== deskChair)
  let table = movable.find((it) => it.type === 'diningTable' || it.type === 'diningSet')
  if (!table && tableChairs.length >= 2) {
    const n = tableChairs.length
    const cx = tableChairs.reduce((s, c) => s + c.x, 0) / n, cz = tableChairs.reduce((s, c) => s + c.z, 0) / n
    table = { id: fresh('dtable'), type: 'diningTable', x: cx, z: cz, p: { len: n > 4 ? 1.8 : 1.4, wid: 0.9 } }
    movable.push(table)
    notes.push(`added ${table.id}: a dining table for the ${n} dining chairs`)
  }
  const diningPendants = table ? ceiling.filter((p) => p.type === 'pendant' && Math.hypot(p.x - (table as FurnitureItem).x, p.z - (table as FurnitureItem).z) < 1.6 && !fixed.some((f) => (f.type === 'island' || f.type === 'kitchenRun') && covers(f, p.x, p.z, boxOf))) : []

  // ---- solver inputs ------------------------------------------------------------------------------------------
  const inv: InvItem[] = []
  const initial: Placement[] = []
  for (const it of fixed) {
    const bb = boxOf(it)
    if (!bb || NON_OBSTACLE.has(it.type)) continue
    initial.push(placementOf(it, bb.box, bb.height))
    // counter stools keep 0.45 m behind them to slide out and sit down
    if (it.type === 'barStool') initial.push(placementOf({ ...it, id: `${it.id}:pullout` }, { ...bb.box, minZ: bb.box.minZ - 0.45, maxZ: bb.box.minZ }, 0, { type: 'clearance' }))
  }
  G.windows.forEach((Z) => initial.push(zonePlacement(`window:${Z.o.id}`, 'window', Z)))
  G.doors.forEach((Z) => initial.push(zonePlacement(`door:${Z.o.id}`, 'door', Z)))
  const fire = fixed.find((it) => it.type === 'fireplace')
  const console_ = movable.find((it) => it.type === 'mediaConsole')
  // the view: the wall with the most glass (windows and sliders), its largest pane as the target
  const glass = [...G.windows, ...G.doors.filter((Z) => Z.o.kind === 'slider')]
  const glassOf = (X: unknown) => glass.filter((Z) => Z.X === X).reduce((t, Z) => t + Z.o.width * (Z.o.head - Z.o.sill), 0)
  const view = [...glass].sort((a, b) => glassOf(b.X) - glassOf(a.X) || b.o.width * (b.o.head - b.o.sill) - a.o.width * (a.o.head - a.o.sill))[0]
  const focal = fire ? fire.id : console_ ? console_.id : view ? `${view.kind === 'window' ? 'window' : 'door'}:${view.o.id}` : null
  const kitchen = fixed.find((it) => it.type === 'island') ?? fixed.find((it) => it.type === 'kitchenRun')

  // ---- solve (Holodeck's DFS over a few seeds); every candidate must place the room's anchor ---------------------
  let objects: SolverObject[] = []
  let solver: FloorSolver | null = null
  const solveAll = (): Solution[] => {
    inv.length = 0
    for (const it of movable) { const bb = boxOf(it); if (bb) inv.push({ it, ...bb }) }
    const slim = (q: InvItem) => [0.4, 0.36, 0.34].filter((w) => w < q.box.maxX - q.box.minX - 0.01).map((w) => {
      const pp = { w }
      const bb = boxOf({ ...q.it, p: { ...(q.it.p ?? {}), ...pp } })
      return bb ? { box: bb.box, height: bb.height, p: pp } : null
    }).filter((x): x is NonNullable<typeof x> => !!x)
    objects = roomTemplate({ kind: room.kind, inv: inv.filter((q) => q.it.type !== 'rug' && !tableChairs.includes(q.it)), focal, kitchen: kitchen?.id ?? null, deskChair: deskChair?.id ?? null, slim })
    const sols: Solution[] = []
    for (const seed of opt.seeds ?? [1, 2, 3]) {
      solver = new FloorSolver(G, { seed, maxMs: opt.maxMs ?? 3000 })
      sols.push(...solver.solve(objects, initial))
    }
    const anchor = objects[0]?.name
    return anchor ? sols.filter((x) => x.placed.has(anchor)) : sols
  }
  let sols = solveAll()
  // a king bed that cannot keep the doors and windows clear anywhere in the room becomes a queen
  const bigBed = beds[0]
  if (!sols.length && bigBed && bigBed.p?.size === 'king') {
    bigBed.p = { ...bigBed.p, size: 'queen' }
    notes.push(`${bigBed.id}: king → queen, a king bed cannot keep the doors and windows clear anywhere in this room`)
    sols = solveAll()
  }
  if (!solver || !sols.length) return []
  const seen = new Set<string>()
  const ranked = sols.sort((a, b) => b.score - a.score).filter((x) => {
    const k = objects.map((o) => { const p = x.placed.get(o.name); return p ? `${Math.round(p.x * 10)},${Math.round(p.z * 10)},${p.rot}` : '-' }).join('|')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  }).slice(0, 24)
  const S = solver as FloorSolver

  // ---- build each candidate -------------------------------------------------------------------------------------
  const out: Candidate[] = []
  for (const sol of ranked) {
    const cn = [...notes]
    // a pair of nightstands at one bed get the same width: re-place the wider one in the narrower one's size
    const pair = objects.filter((o) => o.type === 'nightstand' && sol.placed.has(o.name))
    if (pair.length === 2) {
      const [A, B] = pair.map((o) => ({ o, p: sol.placed.get(o.name) as Placement }))
      const wOf = (q: { o: SolverObject; p: Placement }) => (q.p.alt !== undefined ? (q.o.alts as NonNullable<SolverObject['alts']>)[q.p.alt].box : q.o.box)
      const [wide, slim] = wOf(A).maxX - wOf(A).minX > wOf(B).maxX - wOf(B).minX + 0.005 ? [A, B] : wOf(B).maxX - wOf(B).minX > wOf(A).maxX - wOf(A).minX + 0.005 ? [B, A] : [null, null]
      if (wide && slim) {
        const k = slim.p.alt as number
        const alt = (slim.o.alts ?? [])[k]
        const others = new Map(sol.placed); others.delete(wide.o.name)
        const cand = alt ? S.possiblePlacements({ ...wide.o, box: alt.box, height: alt.height, alts: undefined }, others)
          .filter((q) => Math.hypot(q.x - wide.p.x, q.z - wide.p.z) < 0.3)[0] : undefined
        if (cand) sol.placed.set(wide.o.name, { ...cand, alt: (wide.o.alts ?? []).findIndex((x) => x.p.w === alt.p.w) })
      }
    }
    const placedItems = new Map<string, FurnitureItem>()
    const pose = (it: FurnitureItem, p: Placement): FurnitureItem => ({ ...it, x: r3(p.x), z: r3(p.z), rot: p.rot })
    for (const it of movable) {
      if (it.type === 'rug' || tableChairs.includes(it)) continue
      const p = sol.placed.get(it.id)
      const O = objects.find((o) => o.name === it.id)
      const alt = p?.alt !== undefined ? O?.alts?.[p.alt] : undefined
      if (alt) cn.push(`${it.id}: narrowed to ${alt.p.w} m to fit beside the bed`)
      if (p) placedItems.set(it.id, pose(alt ? { ...it, p: { ...(it.p ?? {}), ...alt.p } } : it, p))
      else if (inv.some((q) => q.it === it)) cn.push(`dropped ${it.id} (${it.type}): no sensible place`)
      else placedItems.set(it.id, it)
    }
    const obstacles = [...sol.placed.values()].filter((p) => !p.virtual)
    // dining chairs all round the table
    const tbl = table ? sol.placed.get(table.id) : undefined
    if (table && tableChairs.length) {
      if (!tbl) cn.push(`dropped ${tableChairs.map((c) => c.id).join(', ')}: no table`)
      else {
        const seats = chairsAround(S, tbl, tableChairs, boxOf, obstacles)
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
      const r = group ? layRug(G, rug, group, sol, boxOf, laid) : null
      if (r) { placedItems.set(rug.id, r); laid.push(footprint(r.x, r.z, r.rot ?? 0, boxOf(r)?.box ?? { minX: 0, maxX: 0, minZ: 0, maxZ: 0 })) }
      else cn.push(`dropped ${rug.id} (rug): no group to anchor`)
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
      const h = hangArt(G, level, a, [...placedItems.values()], boxOf, floorY, usedSpans, bedP, sofaP)
      if (h) placedItems.set(a.id, h)
      else { cn.push(`kept ${a.id} (${a.type}) where it was: no better wall`); placedItems.set(a.id, a) }
    }
    const roomNew = [...mine.map((it) => placedItems.get(it.id)).filter((x): x is FurnitureItem => !!x), ...[...placedItems.values()].filter((it) => !mine.some((m) => m.id === it.id))]
    // wall snapping exactly as placeFurniture applies it
    const snapped = snapAll(roomNew, () => level, (it) => boxOf(it)?.box ?? null)
    // keep the home's item order: this room's items where they were, new ones right after them
    const byId = new Map(snapped.map((it) => [it.id, it]))
    const merged: FurnitureItem[] = []
    let last = -1
    for (const it of furniture) {
      if (!inRoom(it)) { merged.push(it); continue }
      const n = byId.get(it.id)
      if (n) { merged.push(tidy(n)); byId.delete(it.id); last = merged.length - 1 }
    }
    merged.splice(last < 0 ? merged.length : last + 1, 0, ...[...byId.values()].map(tidy))
    for (const n of cn.filter((x) => x.startsWith('dropped '))) {
      const id = n.split(' ')[1]
      const k = cn.findIndex((x) => x.startsWith(`added ${id}:`))
      if (k >= 0) { cn.splice(k, 1); cn.splice(cn.indexOf(n), 1, `no room for an added ${id}`) }
    }
    out.push({ furniture: merged, score: sol.score, notes: cn })
  }
  return out
}

const NON_OBSTACLE = new Set(['curtain', 'downlight'])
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

/** move a fixed item that faces the wall it belongs against onto that wall, and out of walls it pokes into */
function settleFixed(G: RoomGeom, level: LevelSpec, it: FurnitureItem, box: LocalBox, height: number): string | null {
  const notes: string[] = []
  if (BACK_TO_WALL.has(it.type) && it.type !== 'curtain' && !snapToWall(level, it, box.minZ, (box.maxX - box.minX) / 2)) {
    // nothing behind it: is it facing a wall within reach? then it was set the wrong way round
    const t = ((it.rot ?? 0) * Math.PI) / 180, f: P = [Math.sin(t), Math.cos(t)]
    const front = facePointOf(it, box.maxZ)
    const F = G.faces.find((q) => q.n[0] * f[0] + q.n[1] * f[1] < -0.99 && faceDist(q, front[0], front[1]) < 1.3 && faceDist(q, front[0], front[1]) > -0.4 && within(q, it))
    if (F) {
      const r = normRot((it.rot ?? 0) + 180)
      const back = facePointOf({ ...it, rot: r }, box.minZ)
      const d = faceDist(F, back[0], back[1]) - 0.005
      it.x = r3(it.x - F.n[0] * d); it.z = r3(it.z - F.n[1] * d); it.rot = r
      notes.push(`turned to face the room, back on wall '${F.X.w.id}'`)
    }
  }
  for (let k = 0; k < 3 && it.type !== 'curtain'; k++) {
    const hits = inWallHits(it, boundsOf(box, height), G.W)
    if (!hits.length) break
    const X = hits[0]
    const fp = rect(it, boundsOf(box, height))
    // push along the wall normal toward the side the item's centre is on
    const side = Math.sign((it.x - X.a[0]) * X.n[0] + (it.z - X.a[1]) * X.n[1]) || 1
    const depth = Math.max(...fp.map(([x, z]) => X.t / 2 - side * ((x - X.a[0]) * X.n[0] + (z - X.a[1]) * X.n[1])))
    if (depth <= 0 || depth > 0.45) break
    it.x = r3(it.x + X.n[0] * side * (depth + 0.006)); it.z = r3(it.z + X.n[1] * side * (depth + 0.006))
    notes.push(`pushed ${(depth + 0.006).toFixed(2)} m out of wall '${X.w.id}'`)
  }
  return notes.length ? notes.join('; ') : null
}
const facePointOf = (it: FurnitureItem, lz: number): P => { const t = ((it.rot ?? 0) * Math.PI) / 180; return [it.x + Math.sin(t) * lz, it.z + Math.cos(t) * lz] }
const within = (F: Face, it: FurnitureItem) => { const s = faceParam(F, it.x, it.z); return s > F.s0 - 0.05 && s < F.s1 + 0.05 }

/** dining chairs around a placed table: long sides first, then the ends, each tucked 10 cm under the edge */
function chairsAround(solver: FloorSolver, tbl: Placement, chairs: FurnitureItem[], boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null, obstacles: Placement[]): Map<string, FurnitureItem> {
  const out = new Map<string, FurnitureItem>()
  const cb = boxOf(chairs[0])
  if (!cb || tbl.type === 'diningSet') return out
  const b = tbl.box, len = b.maxX - b.minX
  const perSide = Math.max(1, Math.min(3, Math.floor((len + 0.05) / 0.62)))
  const tuck = 0.1
  const spots: { lx: number; lz: number; r: number }[] = []
  const xs = Array.from({ length: perSide }, (_, i) => b.minX + (len * (i + 0.5)) / perSide)
  const zFront = b.maxZ - tuck + cb.box.maxZ, zBack = b.minZ + tuck - cb.box.maxZ
  for (const x of xs) { spots.push({ lx: x, lz: zBack, r: 0 }); spots.push({ lx: x, lz: zFront, r: 180 }) }
  const cz = (b.minZ + b.maxZ) / 2
  spots.push({ lx: b.maxX - tuck + cb.box.maxZ, lz: cz, r: -90 }, { lx: b.minX + tuck - cb.box.maxZ, lz: cz, r: 90 })
  // a full set evenly: alternate sides so 4 chairs are 2 + 2, then ends
  const taken: Placement[] = []
  const t = (tbl.rot * Math.PI) / 180
  for (const sp of spots) {
    const chair = chairs[out.size]
    if (!chair) break
    const x = tbl.x + sp.lx * Math.cos(t) + sp.lz * Math.sin(t), z = tbl.z - sp.lx * Math.sin(t) + sp.lz * Math.cos(t)
    const r = normRot(tbl.rot + sp.r)
    const O: SolverObject = { name: chair.id, type: 'diningChair', box: cb.box, height: cb.height, constraints: [] }
    const c = { x, z, rot: r, fp: footprint(x, z, r, cb.box), face: null }
    if (!solver.staticOk(O, c) || !solver.freeOf(O, c, [...obstacles, ...taken])) continue
    taken.push({ name: chair.id, type: 'diningChair', x, z, rot: r, box: cb.box, height: cb.height, fp: c.fp, score: 0 })
    out.set(chair.id, { ...chair, x: r3(x), z: r3(z), rot: r })
  }
  return out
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
      if (laid.some((q) => overlap(q, fp)) || G.doors.some((Z) => overlap(Z.full, fp) && !Z.lanes)) continue
      const key = l * w - (Math.abs(dx) + Math.abs(dz)) * 0.01
      if (!best || key > best.key) best = { it, key }
      break
    }
  }
  return best?.it ?? null
}

/** art centred above the bed headboard / the sofa back / a low piece, else on the longest bare wall */
function hangArt(G: RoomGeom, level: LevelSpec, art: FurnitureItem, items: FurnitureItem[], boxOf: (it: FurnitureItem) => { box: LocalBox; height: number } | null, floorY: number, used: { F: Face; a: number; b: number }[], bedP?: Placement, sofaP?: Placement): FurnitureItem | null {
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
    return { ...art, x: r3(x), z: r3(z), y: r3(floorY + bottom), rot: facingRot(F.n) }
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
