import './domStub'
import { it } from 'vitest'
import { HOMES } from '../model/homes'
import { lintContext } from './lintHarness'
import { roomGeom } from '../layout/room'
import { FloorSolver } from '../layout/solver'
import { roomTemplate } from '../layout/templates'
it('dbg', () => {
  const h = HOMES.find((x) => x.id === (process.env.H ?? 'la-rebuild'))!
  const L = lintContext(h)
  const level = L.spec.levels[0]
  const room = level.rooms.find((r) => r.id === (process.env.R ?? 'master'))!
  const G = roomGeom(level, room)
  const poly = room.poly.map((id) => level.corners[id])
  const inside = (x: number, z: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
  const inv = (h.furniture ?? []).filter((it) => inside(it.x, it.z) && ['bed', 'nightstand', 'dresser', 'bench', 'model:lounge_chair', 'plantPot', 'sofa', 'coffeeTable', 'floorLamp', 'armchair'].includes(it.type) && it.y === undefined).map((it) => { const b = L.bounds(it)!; return { it: it.type === 'bed' && process.env.Q ? { ...it, p: { size: 'queen' } } : it, box: { minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] }, height: b.max[1] } })
  for (const q of inv) if (q.it.type === 'bed') { const b = L.bounds(q.it)!; q.box = { minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] } }
  const objs = roomTemplate({ kind: room.kind, inv, focal: null, deskChair: null })
  const S = new FloorSolver(G, { seed: 1, maxMs: 4000 })
  S.profile = []
  const t0 = Date.now()
  const sols = S.solve(objs, [])
  console.log('solutions', sols.length, 'in', Date.now() - t0, 'ms')
  console.log(S.profile.slice(0, 40).join('\n'))
  console.log(sols.slice(0, 3).map((s) => [...s.placed.values()].map((p) => `${p.name}@${p.x.toFixed(2)},${p.z.toFixed(2)},r${p.rot}`).join(' ') + ' missing ' + s.missing.join(',')).join('\n'))
})
