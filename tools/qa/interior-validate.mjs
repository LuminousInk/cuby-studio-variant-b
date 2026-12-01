#!/usr/bin/env node
/**
 * Geometry audit of the shipped home inventory and every selectable interior package.
 * node tools/qa/interior-validate.mjs [--out DIRECTORY] [--public] [--tier low|high] [--home ID]
 * Use --view-dist DIRECTORY to run the browser audit, or --view-report PATH to use its JSON.
 * Use --free to run the population audit, or --free-report PATH to reuse its JSON.
 * Writes interior-validation.json and interior-validation.md with --out. Exit 1 on errors.
 * Uses local packed glTF geometry, normal procedural generators and the production staging pipeline.
 * Warnings identify candidates that require visual review (bounds, design intent and proximate clearance).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { createServer } from '../../live/node_modules/vite/dist/node/index.js'

export async function collectInteriors({ tier = 'low', publicOnly = false, home } = {}) {
  if (!['low', 'high'].includes(tier)) throw new Error('Use --tier low or --tier high')
  const root = fileURLToPath(new URL('../../live/', import.meta.url))
  const server = await createServer({
    root, configFile: resolve(root, 'vite.config.ts'),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  })
  try {
    const { withInteriorAssets } = await server.ssrLoadModule('/src/test/interiorAssets.ts')
    const { auditCollection } = await server.ssrLoadModule('/src/furniture/interiorAudit.ts')
    const results = await withInteriorAssets(() => auditCollection(tier, publicOnly, home))
    if (!results.length) throw new Error('No shipped layouts match the requested home and build.')
    return results
  } finally { await server.close() }
}

async function main() {
  const { values } = parseArgs({ options: {
    out: { type: 'string' }, public: { type: 'boolean' }, tier: { type: 'string', default: 'low' }, home: { type: 'string' },
    'view-report': { type: 'string' }, 'view-dist': { type: 'string' },
    free: { type: 'boolean' }, 'free-report': { type: 'string' },
  } })
  const started = performance.now()
  const results = await collectInteriors({ tier: values.tier, publicOnly: values.public, home: values.home })
  const seconds = (performance.now() - started) / 1000
  const categories = ['FLOATING', 'INTERPENETRATION', 'SCALE', 'ORIENTATION', 'FIXTURES', 'EMPTY FLOOR', 'EMPTY VIEW', 'FREE VANTAGE']
  const viewReport = values['view-report']
  const viewDist = values['view-dist']
  if (viewReport && viewDist) throw new Error('Choose either --view-report or --view-dist')
  if (viewReport || viewDist) {
    const audit = viewReport ? JSON.parse(await readFile(viewReport, 'utf8')) :
      await (await import('./empty-view.mjs')).collectViews({ dist: resolve(viewDist), home: values.home, publicOnly: values.public })
    const views = audit.results
    const packages = Map.groupBy(views, ({ home, style }) => JSON.stringify([home, style]))
    for (const row of results) {
      const stations = packages.get(JSON.stringify([row.home, row.style]))
      if (!stations) throw new Error(`View report has no measurements for ${row.home} / ${row.style}`)
      for (const { station, width, height, lowerBare, largestBlob, empty } of stations) {
        if (empty) row.issues.push({
          category: 'EMPTY VIEW', severity: 'warning', level: 'camera', item: station,
          detail: `${width}×${height}, ${(lowerBare * 100).toFixed(1)}% bare lower frame, ${(largestBlob * 100).toFixed(1)}% largest blob.`,
        })
      }
    }
  }
  const freeAudit = values.free || values['free-report'] || viewDist
  if (freeAudit) {
    const free = values['free-report'] ? JSON.parse(await readFile(values['free-report'], 'utf8')) :
      await (await import('./free-vantage.mjs')).collectFreeVantages({ home: values.home, publicOnly: values.public })
    const freePackages = Map.groupBy(free.results, ({ home, style }) => JSON.stringify([home, style]))
    for (const row of results) {
      const samples = freePackages.get(JSON.stringify([row.home, row.style]))
      if (!samples) throw new Error(`Free-vantage report has no measurements for ${row.home} / ${row.style}`)
      for (const { level, name, width, height, over, poses, worst } of samples) {
        if (poses && over / poses <= 0.15) continue
        row.issues.push({ category: 'FREE VANTAGE', severity: 'warning', level, item: name,
          detail: poses ? `${width}×${height}, ${(100 * over / poses).toFixed(1)}% of ${poses} poses exceed 45% bare floor. Worst bare zone is ${worst[0].zone}.`
            : `${width}×${height}, no eligible standing points.` })
      }
      for (const pose of free.references.filter(p => p.home === row.home && p.style === row.style && p.lowerBare > 0.30)) {
        row.issues.push({ category: 'FREE VANTAGE', severity: 'warning', level: 'camera', item: pose.id,
          detail: `${pose.width}×${pose.height}, ${(pose.lowerBare * 100).toFixed(1)}% bare lower frame against a 30% target.` })
      }
    }
  }
  const groups = Map.groupBy(results, (row) => row.home)
  const issues = results.flatMap((row) => row.issues)
  const errors = issues.filter(({ severity }) => severity === 'error').length
  const warnings = issues.length - errors
  const homes = [...groups].map(([home, cases]) => {
    const issues = cases.flatMap((row) => row.issues)
    const errors = issues.filter(({ severity }) => severity === 'error').length
    const counts = Object.fromEntries(categories.map((category) => [category, issues.filter((issue) => issue.category === category).length]))
    return { home, packages: cases.length, errors, warnings: issues.length - errors, counts }
  })
  const markdown = [
    '# Interior validation',
    '',
    `${results.length} packages at ${values.tier} detail in ${seconds.toFixed(2)} s. ${errors} errors, ${warnings} warnings.`,
    viewReport || viewDist ? 'Includes the authored-station browser audit.' : 'Use --view-report or --view-dist to include authored stations.',
    freeAudit ? 'Includes the free-vantage sample.' : 'Use --free or --free-report to include the free-vantage sample.',
    '',
    `| Home | Packages | Errors | Warnings | ${categories.join(' | ')} |`,
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...homes.map(({ home, packages, errors, warnings, counts }) =>
      `| ${[home, packages, errors, warnings, ...categories.map((category) => counts[category])].join(' | ')} |`),
    '',
    ...[...groups].flatMap(([home, cases]) => {
      const distinct = Map.groupBy(cases.flatMap((row) => row.issues.map((issue) => ({ ...issue, style: row.style }))),
        ({ level, item, category, severity, detail }) => JSON.stringify([level, item, category, severity, detail]))
      return [`## ${home}`, '', '| Package | Level | Item | Severity | Check | Finding |', '| --- | --- | --- | --- | --- | --- |',
        ...[...distinct.values()].map((issues) => {
          const { level, item, category, severity, detail } = issues[0]
          return `| ${[[...new Set(issues.map(({ style }) => style))].join(', '), level, item, severity, category, detail].map((text) => text.replaceAll('|', '\\|')).join(' | ')} |`
        }), '']
    }),
  ].join('\n')
  if (values.out) {
    await mkdir(values.out, { recursive: true })
    await Promise.all([
      writeFile(resolve(values.out, 'interior-validation.json'), JSON.stringify({ seconds, errors, warnings, homes, results }, null, 2) + '\n'),
      writeFile(resolve(values.out, 'interior-validation.md'), markdown),
    ])
    console.log(markdown.split('\n## ')[0].trim())
  } else console.log(markdown)
  if (errors || seconds >= 60) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
