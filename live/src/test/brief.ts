import * as THREE from 'three'
import type { FurnitureItem, HomeSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'
import { MaterialLibrary } from '../engine/materials'
import { normalizeSpec } from '../builder/normalize'
import { lintSpec, makeItem, modelBox } from './lintHarness'

// Per-home layout brief for the layout workers: rooms / walls / openings / furniture in world coordinates plus the
// current lint violations (walls shown after normalization, exactly as built).
const f = (v: number) => (Math.round(v * 100) / 100).toFixed(2)
const mats = new MaterialLibrary().furn()
const boxCache = new Map<string, THREE.Box3 | null>()
export function box(type: string, p: Record<string, unknown> = {}): THREE.Box3 | null {
  if (type.startsWith('model:')) return modelBox(type, p as FurnitureItem['p'])
  const k = type + JSON.stringify(p)
  if (!boxCache.has(k)) { const o = makeItem(type, p as never, mats); boxCache.set(k, o ? new THREE.Box3().setFromObject(o) : null) }
  return boxCache.get(k) ?? null
}

export function brief(authored: HomeSpec): string {
  const h = normalizeSpec(authored)
  const lines: string[] = [`# Layout brief: ${h.name} (${h.id})`, '', 'World plan coordinates in metres (x → east/right, z → south/front). Heights are absolute unless stated.', '']
  for (const L of h.levels) {
    lines.push(`## Level '${L.id}' (${L.name}), floor at y = ${f(L.elevation)}, flat ceiling ${f(L.ceiling)} m above the floor`, '')
    lines.push('### Rooms')
    for (const r of L.rooms) {
      const poly = r.poly.map((id) => L.corners[id])
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1])
      lines.push(`- ${r.id} "${r.name}" (${r.kind}${r.ceiling === 'vault' ? ', vaulted' : ''}): x ${f(Math.min(...xs))}..${f(Math.max(...xs))}, z ${f(Math.min(...zs))}..${f(Math.max(...zs))}; polygon ${poly.map((p) => `(${f(p[0])}, ${f(p[1])})`).join(' ')}`)
    }
    lines.push('', '### Walls (centre lines; faces are ± thickness/2) and openings')
    for (const w of L.walls) {
      const a = L.corners[w.a], b = L.corners[w.b]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
      const t = w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)
      lines.push(`- ${w.id}: ${w.a} (${f(a[0])}, ${f(a[1])}) → ${w.b} (${f(b[0])}, ${f(b[1])}), length ${f(len)}, thickness ${f(t)}${w.outside ? ', exterior' : ''}`)
      for (const o of w.openings ?? []) {
        const c0 = o.at - o.width / 2, c1 = o.at + o.width / 2
        lines.push(`  - ${o.kind} ${o.id}: centre (${f(a[0] + ux * o.at)}, ${f(a[1] + uz * o.at)}), spans (${f(a[0] + ux * c0)}, ${f(a[1] + uz * c0)})–(${f(a[0] + ux * c1)}, ${f(a[1] + uz * c1)}), sill ${f(o.sill)}, head ${f(o.head)} above floor`)
      }
    }
    if (L.stairs?.length) { lines.push('', '### Stairs'); for (const s of L.stairs) lines.push(`- ${s.id}: from (${f(s.from[0])}, ${f(s.from[1])}) up to (${f(s.to[0])}, ${f(s.to[1])}), width ${f(s.width)}`) }
  }
  if (h.platforms?.length) { lines.push('', '## Platforms (decks / terraces)'); for (const p of h.platforms) lines.push(`- ${p.id}: top y ${f(p.top)}, polygon ${p.poly.map((q) => `(${f(q[0])}, ${f(q[1])})`).join(' ')}`) }
  lines.push('', '## Room maps (20 cm cells; # wall, D door/opening, W window, letters = furniture (see legend), . open floor; x across, z down)')
  for (const L of h.levels) for (const r of L.rooms) lines.push(...roomMap(h, L, r))
  lines.push('', '## Furniture now (world footprint corners and height)')
  for (const it of h.furniture ?? []) lines.push(`- ${describe(it)}`)
  const v = lintSpec(authored)
  lines.push('', `## Lint violations now (${v.length})`, ...v.map((x) => `- [${x.rule}] ${x.msg}`))
  return lines.join('\n') + '\n'
}
export function describe(it: FurnitureItem): string {
  const b = box(it.type, (it.p ?? {}) as Record<string, unknown>)
  const head = `${it.id} ${it.type} at (${f(it.x)}, ${f(it.z)}) rot ${it.rot ?? 0}${it.y !== undefined ? ` y ${typeof it.y === 'number' ? f(it.y) : it.y}` : ''}${it.level ? ` level ${it.level}` : ''}${it.p ? ` p ${JSON.stringify(it.p)}` : ''}`
  if (!b) return head
  const t = ((it.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  const pts = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([x, z]) => `(${f(it.x + x * c + z * s)}, ${f(it.z - x * s + z * c)})`)
  return `${head} → footprint ${pts.join(' ')}, height ${f(b.max.y - b.min.y)}`
}

/** ASCII plan of one room: walls, openings and furniture footprints on a 20 cm grid */
export function roomMap(h: HomeSpec, L: HomeSpec['levels'][number], r: HomeSpec['levels'][number]['rooms'][number]): string[] {
  const C = 0.2
  const poly = r.poly.map((id) => L.corners[id])
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1])
  const x0 = Math.min(...xs) - 0.4, x1 = Math.max(...xs) + 0.4, z0 = Math.min(...zs) - 0.4, z1 = Math.max(...zs) + 0.4
  const nx = Math.ceil((x1 - x0) / C), nz = Math.ceil((z1 - z0) / C)
  if (nx * nz > 9000) return []
  const inPoly = (x: number, z: number, q: [number, number][]) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, zi] = q[i], [xj, zj] = q[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
  const grid: string[][] = Array.from({ length: nz }, () => Array(nx).fill(' '))
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (inPoly(x0 + (i + 0.5) * C, z0 + (k + 0.5) * C, poly as [number, number][])) grid[k][i] = '.'
  // furniture of this level whose footprint touches the map
  const legend: string[] = []
  const letters = 'abcdefghijklmnopqrstuvwxyzABCEFGHIJKLMNOPQRSTUVXYZ'
  let li = 0
  const items = h.furniture ?? []
  for (const it of [...items.filter((it) => it.type === 'rug'), ...items.filter((it) => it.type !== 'rug')]) {
    if ((it.level ?? h.levels[0].id) !== L.id || it.y === 'ceiling') continue
    const b = box(it.type, (it.p ?? {}) as Record<string, unknown>)
    if (!b) continue
    const t = ((it.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), s2 = Math.sin(t)
    let hit = false
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const dx = x0 + (i + 0.5) * C - it.x, dz = z0 + (k + 0.5) * C - it.z
      const lx = dx * c - dz * s2, lz = dx * s2 + dz * c
      if (lx >= b.min.x && lx <= b.max.x && lz >= b.min.z && lz <= b.max.z) { if (!hit) { hit = true } grid[k][i] = letters[li % letters.length] }
    }
    if (hit) { legend.push(`${letters[li % letters.length]}=${it.id}(${it.type}${it.type === 'art' ? ' on wall' : ''})`); li++ }
  }
  // walls and their openings on top
  for (const w of L.walls) {
    const a = L.corners[w.a], bb = L.corners[w.b]
    const len = Math.hypot(bb[0] - a[0], bb[1] - a[1]); if (len < 1e-6) continue
    const ux = (bb[0] - a[0]) / len, uz = (bb[1] - a[1]) / len
    const th = (w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)) / 2 + 0.04
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const px = x0 + (i + 0.5) * C - a[0], pz = z0 + (k + 0.5) * C - a[1]
      const sAlong = px * ux + pz * uz, off = Math.abs(-px * uz + pz * ux)
      if (sAlong < -th || sAlong > len + th || off > th) continue
      const o = (w.openings ?? []).find((q) => sAlong > q.at - q.width / 2 && sAlong < q.at + q.width / 2)
      grid[k][i] = o ? (o.kind === 'window' ? 'W' : 'D') : '#'
    }
  }
  const head = '      ' + Array.from({ length: nx }, (_, i) => { const x = x0 + i * C; return Math.abs(x - Math.round(x)) < C / 2 ? '|' : ' ' }).join('')
  const labels = '      ' + Array.from({ length: nx }, (_, i) => { const x = x0 + i * C; return Math.abs(x - Math.round(x)) < C / 2 ? String(Math.round(x)).slice(-1) : ' ' }).join('')
  return ['', `### ${r.name} (level ${L.id}) — map x ${f(x0)}..${f(x1)}, z ${f(z0)}..${f(z1)}; column ticks at whole metres (last digit of x shown)`, '```', labels.trimEnd(), head.trimEnd(),
    ...grid.map((row, k) => `${(z0 + (k + 0.5) * C).toFixed(1).padStart(5)} ${row.join('').trimEnd()}`.trimEnd()), '```', `legend: ${legend.join(', ') || '(empty)'}`]
}
