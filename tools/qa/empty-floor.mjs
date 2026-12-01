#!/usr/bin/env node
/** node tools/qa/empty-floor.mjs [--out report.md] [--json report.json] [--public] [--tier low|high] [--home ID] */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { collectInteriors } from './interior-validate.mjs'

const { values } = parseArgs({ options: {
  out: { type: 'string' }, json: { type: 'string' }, public: { type: 'boolean' }, tier: { type: 'string' }, home: { type: 'string' },
} })
const results = await collectInteriors({ tier: values.tier, publicOnly: values.public, home: values.home })
const rows = results.flatMap((result) => result.floor.map((room) => ({ home: result.home, package: result.style, ...room })))
const point = (x, z) => `(${x.toFixed(2)}, ${z.toFixed(2)})`
const rectangle = (r) => r ? `${r.width.toFixed(2)} × ${r.depth.toFixed(2)} m at ${point(r.x, r.z)}` : '—'
const circle = (c) => c ? `⌀ ${(2 * c.radius).toFixed(2)} m at ${point(c.x, c.z)}` : '—'
const escape = (s) => String(s).replaceAll('|', '\\|')
const report = [
  '# Empty-floor audit',
  '',
  `${results.length} packages, ${rows.length} room and platform measurements, ${rows.filter((r) => r.flags.length).length} flagged.`,
  '',
  'Areas use a 0.25 m raster and 0.15 m furniture padding. Rectangles align with the plan axes and all positions are in plan metres (X, Z). Rugs cover visually free floor and remain walkable. Overhead fixtures clear of head height leave the floor free. The bare-floor measurement excludes verified 0.90 m straight routes, clear approach lanes and door sweeps. “Unlinked” means the analysis found no direct connection and an indirect route may exist.',
  '',
  '| Home | Package | Level / room | Largest free rectangle | Largest free circle | Free fraction | Walkable fraction | Circulation | Largest bare rectangle | Largest bare circle | Bare square | Finding |',
  '| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- | --- | ---: | --- |',
  ...rows.map((r) => `| ${[r.home, r.package, `${r.level} / ${r.name}`, rectangle(r.free.rectangle), circle(r.free.circle),
    `${(r.freeFraction * 100).toFixed(1)}%`, `${(r.walkableFraction * 100).toFixed(1)}%`, `${r.circulationArea.toFixed(2)} m²`, rectangle(r.bare.rectangle), circle(r.bare.circle),
    `${r.bare.square.toFixed(2)} m`, r.flags.join(', ') || '—'].map(escape).join(' | ')} |`),
  '',
  '## Circulation map',
  '',
  ...rows.filter((r) => r.routes.length || r.approaches.length || r.unlinked.length).map((r) => {
    const routes = r.routes.map((p) => `${p.from} ${point(...p.start)} → ${p.to} ${point(...p.end)}`)
    const approaches = r.approaches.map(({ id, polygon }) => {
      const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2)
      return `${id} ${point(...mid(polygon[0], polygon[1]))} → ${point(...mid(polygon[2], polygon[3]))}`
    })
    return `- ${r.home} / ${r.package} / ${r.level} / ${r.name} — ${[
      ...routes, ...(approaches.length ? ['approaches ' + approaches.join(', ')] : []),
      ...(r.unlinked.length ? ['unlinked ' + r.unlinked.join(', ')] : []),
    ].join('; ')}`
  }),
  '',
].join('\n')

await Promise.all([[values.out, report], [values.json, JSON.stringify(rows, null, 2) + '\n']].map(async ([file, body]) => {
  if (!file) return
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, body)
}))
if (!values.out) console.log(report)
