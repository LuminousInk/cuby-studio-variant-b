#!/usr/bin/env node
// xvfb-run -a node tools/qa/empty-view.mjs --dist live/dist --out /tmp/empty-view
// Use --shots to save phone views, and --compare BEFORE/empty-view.json to
// recapture the same views after changes. --resume restores a partial report.
// Use --free to sample walkable rooms, with --shots for paired phone sheets or
// --worst-shots for the full per-room image set. Private builds are audited locally.
// The free sweep uses this checkout's geometry. --dist supplies a built viewer
// for photographs. --free-report reuses measurements from an earlier checkout.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { createServer } from '../../live/node_modules/vite/dist/node/index.js'
import harness from '../view-harness.cjs'
import { collectFreeVantages, ownerFov, ownerReference } from './free-vantage.mjs'
import { captureFreeVantages, freeVantageTable, routeMaterialPass, writeGalleries } from './free-vantage-report.mjs'

const viewports = [[412, 915], [390, 844], [1440, 900]]
const owner = 'walk-in'
// A room-menu fallback can become a named walk view once it has been composed.
const key = ({ home, style, station, name }) => JSON.stringify([home, style, station.split('/').at(-1), name])
const percent = value => (100 * value).toFixed(1) + '%'

async function inventory({ home, publicOnly }) {
  const root = fileURLToPath(new URL('../../live/', import.meta.url))
  const vite = await createServer({
    root, optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  })
  try {
    const { HOMES } = await vite.ssrLoadModule('/src/model/homes/index.ts')
    const { interiorPackages } = await vite.ssrLoadModule('/src/furniture/interiorPackages.ts')
    return HOMES.filter(spec => (!home || spec.id === home) && (!publicOnly || spec.id !== 'la-rebuild'))
      .map(spec => [spec.id, spec.views.find(view => view.mode === 'walk').id, interiorPackages(spec).map(({ id }) => id)])
  } finally { await vite.close() }
}

async function measureViewport(frame, viewer, width, height, capture, shotsDir) {
  await viewer.page.setViewportSize({ width, height })
  const rows = await frame.evaluate(async ({ width, height, capture, reference }) => {
    const engine = window.engine
    // Export the full CSS viewport even if the viewer lowered its canvas scale.
    if (capture) engine.dprScale = 1
    engine.resize()
    if (window.innerWidth !== width || window.innerHeight !== height) throw new Error('Unexpected audit viewport')
    const { spec, nav, camera } = engine
    const views = spec.views.filter(view => view.mode === 'walk')
    const rooms = engine.home.rooms.filter(room => room.area > 2.5 && !views.some(view =>
      view.id === room.id || view.name === room.name))
    const stations = [
      ['walk-in', views[0]?.name, () => {
        // Reproduce first entry even after a previous package or viewport.
        engine.setMode('orbit', true)
        engine.navigationPoses.clear()
        engine.setMode('walk', true)
      }],
      ...views.map(view => [view.id, view.name, () => engine.flyTo(view, true)]),
      ...rooms.map(room => [room.level + '/' + room.id, room.name, () => engine.flyToRoom(room, true)]),
    ]
    if (spec.id === reference.home && spec.finishes.interior === reference.style) {
      // interior-fill-1's reconstruction of the owner photo. Keep this reference
      // camera fixed to distinguish layout changes from the new Walk in framing.
      stations.push([reference.id, 'Owner photo reference', () => {
        const eye = camera.position.clone().fromArray(reference.pos)
        const dir = eye.clone().fromArray(reference.target).sub(eye).normalize()
        nav.enterWalk(eye, Math.atan2(-dir.x, -dir.z), Math.asin(dir.y), reference.fov, 1.6, 0, true)
      }])
    }
    if (capture) {
      const station = stations.find(([id]) => id === capture)
      if (!station) throw new Error('Missing capture station ' + capture)
      station[2]()
      return null
    }
    const { materialPass } = await import('/__empty-view/empty-view-browser.mjs')
    const pass = materialPass(engine)
    try {
      return stations.map(([station, name, jump]) => {
        jump()
        if (nav.mode !== 'walk') throw new Error('No walk camera for ' + station)
        return { station, name, pos: camera.position.toArray(), aim: camera.getWorldDirection(camera.position.clone()).toArray(),
          fov: camera.fov, ...pass.measure() }
      })
    } finally { pass.dispose() }
  }, { width, height, capture, reference: { ...ownerReference, fov: ownerFov(width, height) } })
  if (!capture) return rows
  const { png, ...lighting } = await harness.settleViewer(frame, { frames: 0, maxSettleFrames: 2, profile: true, captureCanvas: true })
  if (lighting.size[0] !== width || lighting.size[1] !== height) throw new Error('Unexpected phone capture size')
  const file = resolve(shotsDir, capture.replaceAll('/', '--') + '-' + width + 'x' + height + '.png')
  await writeFile(file, Buffer.from(png.split(',')[1], 'base64'))
  return { file, ...lighting }
}

export async function collectViews({ dist, home, style: onlyStyle, publicOnly = false, shots, compare = [], resume,
  graphics = 'swiftshader', onProgress = () => {} }) {
  const cases = await inventory({ home, publicOnly })
  if (!cases.length) throw new Error('No homes match the audit selection')
  const results = resume?.results ?? []
  const captures = resume?.captures ?? []
  const before = new Set(compare.filter(row => row.empty).map(key))
  const finished = new Set(results.map(row => JSON.stringify([row.home, row.style])))
  const search = style => new URLSearchParams({
    finishes: JSON.stringify({ interior: style }), skip: 'veg,trees,forest,beds',
  })

  for (const [home, firstWalk, styles] of cases) {
    for (const style of styles) {
      if (onlyStyle && style !== onlyStyle || finished.has(JSON.stringify([home, style]))) continue
      const viewer = await harness.openViewer({
        dist, home, view: firstWalk, q: 'low', graphics, freezeOpening: true,
        width: 412, height: 915, phone: true, deviceScaleFactor: 1, qs: search(style).toString(),
      })
      try {
        await routeMaterialPass(viewer)
        await viewer.navigate()
        if (!viewer.page.frames().some(frame => frame.url().startsWith(viewer.origin))) {
          await viewer.page.waitForEvent('framenavigated', {
            predicate: frame => frame.url().startsWith(viewer.origin), timeout: 30000,
          })
        }
        const frame = await viewer.app()
        await frame.waitForFunction(({ home, style }) => window.engine?.spec?.id === home &&
          window.engine?.spec.finishes.interior === style && !!window.engine.furnitureRoot &&
          document.body.dataset.ready === '1',
        { home, style }, { polling: 200, timeout: 120000 }).catch(async error => {
          const state = await frame.evaluate(() => ({
            home: window.engine?.spec?.id, style: window.engine?.spec?.finishes.interior,
            ready: document.body?.dataset.ready, stage: document.querySelector('.loading-label')?.textContent,
          })).catch(() => null)
          throw new Error('Opening ' + home + ' / ' + style + ' failed: ' + JSON.stringify(state), { cause: error })
        })
        const group = []
        for (const [width, height] of viewports) {
          const rows = await measureViewport(frame, viewer, width, height)
          group.push(...rows.map(row => ({ home, style, width, height, ...row })))
        }
        results.push(...group)
        if (shots) {
          const dir = resolve(shots, home, style)
          await mkdir(dir, { recursive: true })
          const flagged = new Set(group.filter(row => row.empty || before.has(key(row)) ||
            home === 'woodland-modern' && style === styles[0] && [owner, 'owner-reference', 'dining'].includes(row.station)).map(row => row.station))
          await frame.evaluate(() => window.engine.setTime('day', true))
          for (const [width, height] of viewports.slice(0, 2)) {
            for (const station of flagged) {
              captures.push({ home, style, station, width, height,
                ...await measureViewport(frame, viewer, width, height, station, dir) })
            }
          }
        }
        const errors = viewer.log.filter(line => /^\[(error|pageerror)\]/.test(line))
        if (errors.length) throw new Error(errors.join('\n'))
        await onProgress(home, style, group, { results, captures })
      } finally { await viewer.close() }
    }
  }
  if (!results.length) throw new Error('No packages match the audit selection')
  return { results, captures }
}

function table(rows, before) {
  const baseline = new Map(before.map(row => [JSON.stringify([key(row), row.width, row.height]), row]))
  const ownerFirst = row => row.home === 'woodland-modern' && row.style === 'design-california-modern' ? row.station === owner ? 0
    : row.station === 'owner-reference' ? 1 : 2 : 2
  return [
    '# Bare floor in walk views', '',
    `${rows.length} views measured. ${rows.filter(row => row.empty).length} over threshold. The lower 26 of 48 rows represent the lower 55% of the camera frame.`,
    'A view is flagged above 45% bare floor in those rows or above 30% of the full frame in one connected floor patch.',
    '', '| Home | Package | Station | Viewport | Lower bare | Largest blob | Empty |', '| --- | --- | --- | --- | ---: | ---: | --- |',
    ...[...rows].sort((a, b) => ownerFirst(a) - ownerFirst(b)).map(row => {
      const prior = baseline.get(JSON.stringify([key(row), row.width, row.height]))
      const value = name => (prior ? percent(prior[name]) + ' → ' : '') + percent(row[name])
      return `| ${row.home} | ${row.style} | ${row.station} | ${row.width}×${row.height} | ${value('lowerBare')} | ${value('largestBlob')} | ${row.empty ? 'YES' : ''} |`
    }), '',
  ].join('\n')
}

async function main() {
  const { values } = parseArgs({ options: {
    dist: { type: 'string', default: 'live/dist' }, out: { type: 'string', default: '/tmp/cuby-shots/empty-view' },
    home: { type: 'string' }, style: { type: 'string' }, public: { type: 'boolean' }, shots: { type: 'boolean' },
    compare: { type: 'string' }, resume: { type: 'string' }, graphics: { type: 'string', default: 'swiftshader' },
    free: { type: 'boolean' }, 'free-report': { type: 'string' }, 'worst-shots': { type: 'boolean' },
  } })
  const compare = values.compare ? JSON.parse(await readFile(values.compare, 'utf8')) : undefined
  const resume = values.resume ? JSON.parse(await readFile(values.resume, 'utf8')) : undefined
  await mkdir(values.out, { recursive: true })
  if (values.free) {
    const out = resolve(values.out)
    const included = ({ home, style }) => (!values.public || home !== 'la-rebuild') &&
      (!values.home || home === values.home) && (!values.style || style === values.style)
    const subset = ({ results, references, captures }) => ({
      results: results.filter(included), references: references.filter(included), captures: captures?.filter(included),
    })
    const report = values['free-report'] ? subset(JSON.parse(await readFile(values['free-report'], 'utf8'))) :
      await collectFreeVantages({ ...values, publicOnly: values.public,
        onProgress: async (home, style, partial) => {
          await writeFile(resolve(out, 'free-vantage.partial.json'), JSON.stringify(partial))
          console.log(`Sampled ${home} / ${style}`)
        },
      })
    if (!report.results.length && !report.references.length) throw new Error('No room samples match the audit selection')
    const baseline = compare && subset(compare)
    if (values.shots || values['worst-shots']) report.captures = await captureFreeVantages(report, {
      dist: resolve(values.dist), out, compare: baseline, graphics: values.graphics, gallery: !!values.shots,
      allWorst: values['worst-shots'], resume: (resume?.captures ?? resume ?? report.captures)?.filter(included),
    })
    await Promise.all([
      writeFile(resolve(out, 'free-vantage.json'), JSON.stringify(report, null, 2) + '\n'),
      writeFile(resolve(out, 'free-vantage.md'), freeVantageTable(report, baseline, out)),
      ...(baseline && values.shots ? [writeGalleries(baseline, report, out)] : []),
    ])
    return
  }
  const report = await collectViews({ ...values, dist: resolve(values.dist), publicOnly: values.public,
    shots: values.shots && resolve(values.out, 'phones'), compare: compare?.results, resume,
    onProgress: async (home, style, rows, partial) => {
      await writeFile(resolve(values.out, 'empty-view.partial.json'), JSON.stringify(partial))
      console.log(`${home} / ${style} / ${rows.filter(row => row.empty).length} of ${rows.length} empty`)
    },
  })
  await Promise.all([
    writeFile(resolve(values.out, 'empty-view.json'), JSON.stringify(report, null, 2) + '\n'),
    writeFile(resolve(values.out, 'empty-view.md'), table(report.results, compare?.results ?? [])),
  ])
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
