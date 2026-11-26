import './domStub'
import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { HOMES } from '../model/homes'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import { inPoly, NON_BLOCKING, SURFACE_ITEMS, WALL_ITEMS, walkGrid, walls, type P, type Violation } from '../model/lint'
import { relayoutRoom, type Candidate } from '../layout/relayout'
import { lintContext } from './lintHarness'
import { roomMap } from './brief'

// Driver for tools/relayout.mjs (skipped unless RELAYOUT_HOME is set): re-lays-out the chosen rooms of one home with
// the layout solver, ranks every candidate with the real layout lint (and how much of the room stays walkable),
// accepts a room's new layout only when the home's lint count does not get worse, and writes the resulting furniture
// list plus before/after room maps to RELAYOUT_OUT. The .mjs tool splices the furniture into the spec file.
const HOME = process.env.RELAYOUT_HOME
it.skipIf(!HOME)('relayout rooms', () => {
  const home = HOMES.find((h) => h.id === HOME) as HomeSpec
  if (!home) throw new Error(`no home ${HOME}`)
  const L = lintContext(home)
  const spec = L.spec
  const wanted = (process.env.RELAYOUT_ROOMS ?? 'all').split(',').filter(Boolean)
  const seeds = (process.env.RELAYOUT_SEEDS ?? '1,2,3').split(',').map(Number)
  const maxMs = Number(process.env.RELAYOUT_MS ?? 2500)
  const force = (process.env.RELAYOUT_FORCE ?? '').split(',')
  let furniture: FurnitureItem[] = (home.furniture ?? []).map((x) => ({ ...x }))
  let current = L.lint(furniture)
  const report: Record<string, unknown>[] = []
  const before = current.length
  for (const level of spec.levels) for (const room of level.rooms) {
    if (!wanted.includes('all') && !wanted.includes(room.id)) continue
    const poly = room.poly.map((id) => level.corners[id] as P)
    const ids = (f: FurnitureItem[]) => new Set(f.filter((x) => (x.level ?? spec.levels[0].id) === level.id && inPoly(x.x, x.z, poly)).map((x) => x.id))
    const roomV = (v: Violation[], f: FurnitureItem[]) => { const s = ids(f); return v.filter((x) => (x.item && s.has(x.item)) || x.msg.includes(`'${room.name}'`) || x.msg.includes(`the ${room.name} side`)) }
    const walkShare = (f: FurnitureItem[]) => {
      const items = f.filter((x) => (x.level ?? spec.levels[0].id) === level.id && x.y !== 'ceiling' && !WALL_ITEMS.has(x.type) && !SURFACE_ITEMS.has(x.type) && !(x.type === 'plantPot' && typeof x.y === 'number') && !NON_BLOCKING.has(x.type) && level.rooms.some((r) => inPoly(x.x, x.z, r.poly.map((id) => level.corners[id] as P))))
        .map((x) => ({ it: x, b: L.bounds(x) })).filter((q): q is { it: FurnitureItem; b: NonNullable<typeof q.b> } => !!q.b)
      const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id] as P) }))
      const G = walkGrid(spec, level, walls(level), rooms, items.map((q) => ({ it: L.snap([q.it])[0], b: q.b })))
      const ri = level.rooms.indexOf(room)
      let n = 0, got = 0
      for (let c = 0; c < G.nx * G.nz; c++) if (G.roomOf[c] === ri) { n++; if (G.reach[c]) got++ }
      return n ? got / n : 0
    }
    const t0 = Date.now()
    const cands: Candidate[] = relayoutRoom({ spec, bounds: L.bounds, floorAt: L.floorAt }, furniture, level.id, room.id, { seeds, maxMs })
    const vBefore = roomV(current, furniture)
    const shareBefore = walkShare(furniture)
    // cost: lint violations, plus 0.7 per dropped piece of furniture (tabletop items follow their support)
    const drops = (c: Candidate) => c.notes.filter((n) => n.startsWith('dropped ') && !/\((tableLamp|vase|books)\)/.test(n)).length
    const ranked = cands.map((c) => { const v = L.lint(c.furniture); return { c, v, rv: roomV(v, c.furniture), share: walkShare(c.furniture), cost: v.length + 0.7 * drops(c) } })
      .sort((a, b) => a.cost - b.cost || a.rv.length - b.rv.length || (b.c.score + 3 * b.share) - (a.c.score + 3 * a.share))
      .sort((a, b) => Number(a.v.length > current.length) - Number(b.v.length > current.length))
    const best = ranked[0]
    const ok = !!best && best.v.length <= current.length && best.rv.length <= vBefore.length
    const take = ok || (!!best && force.includes(room.id))
    const mapOf = (f: FurnitureItem[]) => roomMap({ ...spec, furniture: L.snap(f) }, level, room).join('\n')
    report.push({
      room: room.id, name: room.name, kind: room.kind, candidates: cands.length, ms: Date.now() - t0,
      before: { home: current.length, room: vBefore.map((x) => `[${x.rule}] ${x.msg}`), walk: +shareBefore.toFixed(3) },
      after: best ? { home: best.v.length, room: best.rv.map((x) => `[${x.rule}] ${x.msg}`), walk: +best.share.toFixed(3), score: +best.c.score.toFixed(3) } : null,
      accepted: take, notes: best?.c.notes ?? [], mapBefore: mapOf(furniture), mapAfter: best ? mapOf(best.c.furniture) : '',
      top: ranked.slice(0, 6).map((r) => ({ home: r.v.length, room: r.rv.length, walk: +r.share.toFixed(3), score: +r.c.score.toFixed(3), v: r.rv.map((x) => `[${x.rule}] ${x.msg.slice(0, 140)}`), fresh: r.v.filter((x) => !current.some((y) => y.msg === x.msg)).map((x) => `[${x.rule}] ${x.msg.slice(0, 160)}`), kept: current.filter((x) => r.v.some((y) => y.msg === x.msg)).map((x) => `[${x.rule}] ${x.msg.slice(0, 100)}`), notes: r.c.notes.filter((n) => n.startsWith('dropped')) })),
    })
    if (take && best) { furniture = best.c.furniture; current = best.v }
  }
  writeFileSync(process.env.RELAYOUT_OUT as string, JSON.stringify({ home: HOME, before, after: current.length, violations: current.map((x) => `[${x.rule}] ${x.msg}`), rooms: report, furniture }, null, 1))
}, 600000)
