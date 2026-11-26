import './domStub'
import { it } from 'vitest'
import { HOMES } from '../model/homes'
import { lintContext } from './lintHarness'
import { roomGeom } from '../layout/room'
import { FloorSolver, boundsOf } from '../layout/solver'
import { inWallHits, overlap, rect, blocksWindow, inPoly } from '../model/lint'
it('dbg2', () => {
  const h = HOMES.find((x) => x.id === 'woodland-modern')!
  const L = lintContext(h)
  const level = L.spec.levels[0]
  const G = roomGeom(level, level.rooms.find((r) => r.id === 'primary')!)
  console.log('faces', G.faces.map((F) => `${F.X.w.id} n=${F.n.map((v) => v.toFixed(2))} s=${F.s0.toFixed(2)}..${F.s1.toFixed(2)} solid=${JSON.stringify(F.solid.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]))}`).join('\n'))
  const b = L.bounds({ id: 'x', type: 'bed', x: 0, z: 0, p: { size: 'king' } })!
  const box = { minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] }
  const S = new FloorSolver(G, { seed: 1 })
  S.solve([], [])
  console.log('doorKeep', S.doorKeep.map((p) => p.map((q) => q.map((v) => v.toFixed(2)).join(',')).join(' ')))
  const F = G.faces.find((f) => f.n[1] > 0.9)!
  console.log('north face', F.X.w.id)
  for (let s = F.s0 + 1.1; s < F.s1 - 1; s += 0.2) {
    const c = S.edgePose(F, s, box)
    const it = { id: 'b', type: 'bed', x: c.x, z: c.z, rot: c.rot }
    const bb = boundsOf(box, 1.16)
    const why = [] as string[]
    if (!c.fp.every(([x, z]) => inPoly(x, z, G.poly))) why.push('poly')
    if (!c.fp.every(([x, z]) => G.usable(x, z))) why.push('usable')
    if (inWallHits(it as never, bb, G.W).length) why.push('wall ' + inWallHits(it as never, bb, G.W).map((w) => w.w.id))
    const fp = rect(it as never, bb, 0.02)
    if (S.doorKeep.some((z) => overlap(fp, z))) why.push('door')
    if (G.windows.some((Z) => blocksWindow(it as never, bb, 1.16, Z))) why.push('window')
    console.log(s.toFixed(2), c.x.toFixed(3), c.z.toFixed(3), c.rot, S.staticOk({ name: 'b', type: 'bed', box, height: 1.16, constraints: [], front: 0.6 }, c), why.join(' '))
  }
})
