import './domStub'
import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { HOMES } from '../model/homes/all'
import { authoredHome, packageSpec } from '../furniture/interiorPackages'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import { inPoly, NON_BLOCKING, SURFACE_ITEMS, WALL_ITEMS, walkGrid, walls, type P, type Violation } from '../model/lint'
import { relayoutRoom, type Candidate } from '../layout/relayout'
import { lintContext } from './lintHarness'
import { roomMap } from './brief'

// The CLI uses this driver so that it can evaluate the snapped layouts with the production
// geometry and the same full-home lint as the regression tests.
const HOME = process.env.RELAYOUT_HOME
it.skipIf(!HOME)('relayout rooms', () => {
  const entry = HOMES.find((h) => h.id === HOME) as HomeSpec
  if (!entry) throw new Error(`no home ${HOME}`)
  const style = process.env.RELAYOUT_STYLE
  const home = style ? packageSpec(entry, style) : authoredHome(entry)
  const L = lintContext(home)
  const spec = L.spec
  const wanted = (process.env.RELAYOUT_ROOMS ?? 'all').split(',').map((id) => id.trim()).filter(Boolean)
  const seeds = (process.env.RELAYOUT_SEEDS ?? '1,2,3').split(',').map(Number)
  const maxMs = Number(process.env.RELAYOUT_MS ?? 2500)
  const allowDrop = process.env.RELAYOUT_ALLOW_DROP === '1'
  const available = spec.levels.flatMap((level) => level.rooms.flatMap((room) => [room.id, `${level.id}/${room.id}`]))
  const unknown = wanted.filter((id) => id !== 'all' && !available.includes(id))
  if (unknown.length) throw new Error(`Unknown rooms: ${unknown.join(', ')}. Available: ${available.join(', ')}`)
  let furniture: FurnitureItem[] = (home.furniture ?? []).map((x) => ({ ...x }))
  let current = L.lint(furniture)
  const report: Record<string, unknown>[] = []
  const before = current.length
  for (const level of spec.levels) for (const room of level.rooms) {
    if (!wanted.includes('all') && !wanted.includes(room.id) && !wanted.includes(`${level.id}/${room.id}`)) continue
    const poly = room.poly.map((id) => level.corners[id] as P)
    const ids = (f: FurnitureItem[]) => new Set(f.filter((x) => (x.level ?? spec.levels[0].id) === level.id && inPoly(x.x, x.z, poly)).map((x) => x.id))
    const roomV = (v: Violation[], f: FurnitureItem[]) => { const s = ids(f); return v.filter((x) => x.level === level.id && ((x.item && s.has(x.item)) || x.msg.includes(`'${room.name}'`) || x.msg.includes(`the ${room.name} side`))) }
    const walkShare = (f: FurnitureItem[]) => {
      const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id] as P) }))
      const items = L.snap(f).flatMap((it) => {
        if ((it.level ?? spec.levels[0].id) !== level.id || it.y === 'ceiling' || WALL_ITEMS.has(it.type)
          || SURFACE_ITEMS.has(it.type) || (it.type === 'plantPot' && typeof it.y === 'number') || NON_BLOCKING.has(it.type)
          || !rooms.some(({ poly }) => inPoly(it.x, it.z, poly))) return []
        const b = L.bounds(it)
        return b ? [{ it, b }] : []
      })
      const G = walkGrid(spec, level, walls(level), rooms, items)
      const ri = level.rooms.indexOf(room)
      let n = 0, got = 0
      for (let c = 0; c < G.nx * G.nz; c++) if (G.roomOf[c] === ri) { n++; if (G.reach[c]) got++ }
      return n ? got / n : 0
    }
    const t0 = Date.now()
    const cands: Candidate[] = relayoutRoom({ spec, bounds: L.bounds, floorAt: L.floorAt }, furniture, level.id, room.id, { seeds, maxMs })
    const vBefore = roomV(current, furniture)
    const shareBefore = walkShare(furniture)
    const mapOf = (f: FurnitureItem[]) => roomMap({ ...spec, furniture: L.snap(f) }, level, room).join('\n')
    const mapBefore = mapOf(furniture)
    const ranked = cands.map((c) => {
      const v = L.lint(c.furniture)
      const rv = roomV(v, c.furniture)
      const share = walkShare(c.furniture)
      const dropped = furniture.length - c.furniture.length
      const designGain = c.score - c.originalScore
      const map = mapOf(c.furniture)
      const changed = JSON.stringify(c.furniture) !== JSON.stringify(furniture)
      const improves = v.length < current.length || rv.length < vBefore.length
        || (map !== mapBefore && (designGain > 0.05 || share > shareBefore + 0.015))
      return { c, v, rv, share, dropped, designGain, map, eligible: changed && improves && v.length <= current.length && rv.length <= vBefore.length }
    }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.dropped - b.dropped || a.v.length - b.v.length
      || a.rv.length - b.rv.length || (b.designGain + 3 * b.share) - (a.designGain + 3 * a.share))
    const hasComplete = ranked.some((r) => r.dropped === 0 && r.v.length <= current.length && r.rv.length <= vBefore.length)
    const best = ranked.find((r) => r.eligible && (r.dropped === 0 || (allowDrop && !hasComplete))) ?? ranked[0]
    const take = !!best?.eligible && (best.dropped === 0 || (allowDrop && !hasComplete))
    report.push({
      room: room.id, name: room.name, kind: room.kind, candidates: cands.length, ms: Date.now() - t0,
      before: { home: current.length, room: vBefore.map((x) => `[${x.rule}] ${x.msg}`), walk: +shareBefore.toFixed(3) },
      after: best ? { home: best.v.length, room: best.rv.map((x) => `[${x.rule}] ${x.msg}`), walk: +best.share.toFixed(3), designGain: +best.designGain.toFixed(3) } : null,
      accepted: take, notes: best?.c.notes ?? [], mapBefore, mapAfter: best?.map ?? '',
      top: ranked.slice(0, 6).map((r) => ({ home: r.v.length, room: r.rv.length, walk: +r.share.toFixed(3), designGain: +r.designGain.toFixed(3), dropped: r.dropped, v: r.rv.map((x) => `[${x.rule}] ${x.msg.slice(0, 140)}`), fresh: r.v.filter((x) => !current.some((y) => y.msg === x.msg)).map((x) => `[${x.rule}] ${x.msg.slice(0, 160)}`), kept: current.filter((x) => r.v.some((y) => y.msg === x.msg)).map((x) => `[${x.rule}] ${x.msg.slice(0, 100)}`), notes: r.c.notes.filter((n) => n.startsWith('dropped')) })),
    })
    if (take && best) { furniture = best.c.furniture; current = best.v }
  }
  writeFileSync(process.env.RELAYOUT_OUT as string, JSON.stringify({ home: HOME, before, after: current.length, original: home.furniture ?? [], violations: current.map((x) => `[${x.rule}] ${x.msg}`), rooms: report, furniture }, null, 1))
}, 600000)
