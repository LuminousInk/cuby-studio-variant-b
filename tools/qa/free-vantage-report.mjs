import { mkdir, writeFile } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import harness from '../view-harness.cjs'
import { freeViewports, ownerReference } from './free-vantage.mjs'

const phoneWidth = freeViewports[0][0]
const percent = n => (n * 100).toFixed(1) + '%'
const rowKey = ({ home, style, level, room, width, height }) => JSON.stringify([home, style, level, room, width, height])
const galleryKey = ({ home, style, id, width }) => JSON.stringify([home, style, id, width])
const compareName = ({ id, width }) => id + '-' + width + '.png'
function poseLabel({ pos, yaw, pitch, target }) {
  if (target) {
    const [x, y, z] = target.map((n, i) => n - pos[i])
    yaw = Math.atan2(-x, -z) * 180 / Math.PI
    pitch = Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI
  }
  return `(${pos.map(n => n.toFixed(2)).join(', ')}) · ${yaw.toFixed(1)}° yaw · ${pitch.toFixed(1)}° pitch`
}

const materialPassPath = '/__empty-view/empty-view-browser.mjs'
const three = new URL('../../live/node_modules/three/build/', import.meta.url)
const modules = new Map([
  ['empty-view-browser.mjs', new URL('./empty-view-browser.mjs', import.meta.url)],
  ...['three.module.js', 'three.core.js'].map(name => [name, new URL(name, three)]),
])

export async function routeMaterialPass(viewer) {
  await viewer.context.route(viewer.origin + '/__empty-view/*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    const file = modules.get(name)
    if (!file) return route.abort()
    return route.fulfill({ path: fileURLToPath(file), contentType: 'text/javascript' })
  })
}

export function freeVantageTable(report, before, out) {
  const prior = new Map(before?.results.map(row => [rowKey(row), row]))
  const captures = new Map(report.captures?.map(capture => [galleryKey(capture), capture]))
  const value = row => row.poses ? percent(row.over / row.poses) : 'No standing points'
  return [
    '# Bare floor from free walk positions', '',
    'A 0.75 m grid samples floor outside furniture footprints and wall clearance. Each point is tested at 1.60 m eye height, eight yaw angles, and pitches of −15°, −2.5° and +10°.',
    'Zero yaw faces along −Z. The phone sheets use one pose per standing position.',
    'The 32×32 visibility pass uses the app’s low-detail shell and furniture, and measures the lower 18 rows. The fixed owner pose uses a 48×48 pass. Captures use the built viewer.',
    'Per-room thumbnails retain the measured camera projection and use a 288 px long edge. Phone sheet pairs use 412×915.',
    'Each share is the proportion of poses with more than 45% bare floor. The room target is 15% or fewer.', '',
    '## Fixed owner reference', '',
    '| Viewport | Bare lower frame (CPU) | Largest connected patch (CPU) | Browser lower frame | Dominant bare zone |', '| --- | ---: | ---: | ---: | --- |',
    ...report.references.map(pose => {
      const old = before?.references.find(p => p.width === pose.width)
      const browser = captures.get(galleryKey(pose))
      return `| ${pose.width}×${pose.height} | ${old ? percent(old.lowerBare) + ' → ' : ''}${percent(pose.lowerBare)} | ${percent(pose.largestBlob)} | ${Number.isFinite(browser?.lowerBare) ? percent(browser.lowerBare) : '—'} | ${pose.zone} |`
    }),
    '', '## Room coverage', '',
    '| Home | Package | Level | Room | Viewport | Poses | Over 45% | Target |',
    '| --- | --- | --- | --- | --- | ---: | ---: | --- |',
    ...report.results.map(row => {
      const old = prior.get(rowKey(row))
      return `| ${row.home} | ${row.style} | ${row.level} | ${row.name} | ${row.width}×${row.height} | ${row.poses} | ${old ? value(old) + ' → ' : ''}${value(row)} | ${row.poses && row.over / row.poses <= 0.15 ? 'Pass' : 'Review'} |`
    }),
    '', '## Five highest poses per room and viewport', '',
    '| Home | Package | Level | Room | Viewport | Position (m), yaw, pitch | Bare lower frame | Dominant bare zone | Capture |',
    '| --- | --- | --- | --- | --- | --- | ---: | --- | --- |',
    ...report.results.flatMap(row => row.worst.map(pose => {
      const capture = captures.get(galleryKey({ ...row, ...pose }))
      return `| ${row.home} | ${row.style} | ${row.level} | ${row.name} | ${row.width}×${row.height} | ${poseLabel(pose)} | ${percent(pose.lowerBare)} | ${pose.zone} | ${capture ? `[Screenshot](${relative(out, capture.file)})` : '—'} |`
    })), '',
  ].join('\n')
}

function candidates(report, byPosition = false) {
  return report.results.flatMap(({ worst, worstPositions, home, style, name, room, level }) =>
    (byPosition ? worstPositions ?? worst : worst).map(pose => ({ ...pose, home, style, name, room, level })))
}

export function galleryPoses(report) {
  const byHome = Map.groupBy(candidates(report, true).filter(pose => pose.width === phoneWidth), pose => pose.home)
  for (const pose of report.references) if (!byHome.has(pose.home)) byHome.set(pose.home, [])
  return [...byHome].flatMap(([home, poses]) => {
    const reference = report.references.find(pose => pose.home === home && pose.width === phoneWidth)
    const worst = [...poses].sort((a, b) => b.lowerBare - a.lowerBare)
    // Repeated pitch variants at one position contribute just one gallery pair.
    return (reference ? [reference] : []).concat([...Map.groupBy(worst,
      pose => JSON.stringify([pose.level, pose.room, pose.pos])).values()].map(group => group[0]).slice(0, 10))
  })
}

export async function captureFreeVantages(report, { dist, out, compare, graphics, allWorst, gallery = true, resume = [] }) {
  const matched = gallery ? galleryPoses(compare ?? report) : []
  const fullSize = new Set(matched.map(galleryKey))
  const captureList = [...new Map([...matched, ...(allWorst ? [...report.references, ...candidates(report)] : [])]
    .map(p => [galleryKey(p), p])).values()]
  const captures = resume.filter(p => !fullSize.has(galleryKey(p)) || p.size?.[0] === p.width && p.size?.[1] === p.height)
  const done = new Set(captures.map(galleryKey))
  // Keep the shell and decoded scans in memory across a home's package switches.
  const homes = Map.groupBy(captureList.filter(p => !done.has(galleryKey(p))), p => p.home)
  for (const [home, homePoses] of homes) {
    const { style } = homePoses[0]
    const qs = new URLSearchParams({ finishes: JSON.stringify({ interior: style }), skip: 'veg,trees,forest,beds' })
    const viewer = await harness.openViewer({ dist, home, view: '_', q: 'low', graphics, freezeOpening: true,
      width: 412, height: 915, phone: true, deviceScaleFactor: 1, qs: qs.toString() })
    try {
      await routeMaterialPass(viewer)
      await viewer.navigate()
      if (!viewer.page.frames().some(frame => frame.url().startsWith(viewer.origin))) {
        await viewer.page.waitForEvent('framenavigated', { predicate: frame => frame.url().startsWith(viewer.origin), timeout: 30000 })
      }
      const frame = await viewer.app()
      await frame.waitForFunction(({ home, style }) => window.engine?.spec?.id === home &&
        window.engine.spec.finishes.interior === style && !!window.engine.furnitureRoot && document.body.dataset.ready === '1',
      { home, style }, { polling: 200, timeout: 120000 })
      await frame.evaluate(() => {
        window.engine.renderPaused = true
        // Keep requested output dimensions stable on software rasterizers.
        window.engine.adaptResolution = () => {}
        window.engine.setTime('day', true)
      })
      for (const [packageId, group] of Map.groupBy(homePoses, p => p.style)) {
        await frame.evaluate(async (interior) => {
          const engine = window.engine
          if (engine.spec.finishes.interior === interior) return
          window.qaFreeVantagePass?.dispose()
          delete window.qaFreeVantagePass
          await engine.setFinishes({ ...engine.spec.finishes, interior }, undefined, false)
          if (engine.spec.finishes.interior !== interior) throw new Error('Package switch did not settle')
        }, packageId)
        const dir = resolve(out, 'poses', home, packageId)
        await mkdir(dir, { recursive: true })
        let viewport
        for (const pose of group.sort((a, b) => a.width - b.width)) {
          const { width, height } = pose
          const firstFrame = viewport !== width
          if (firstFrame) {
            await viewer.page.setViewportSize({ width, height })
            viewport = width
          }
          const full = fullSize.has(galleryKey(pose)) || pose.id === ownerReference.id
          const scale = full ? 1 : 288 / Math.max(width, height)
          const measured = await frame.evaluate(async ({ width, height, fov, pos, target, yaw, pitch, scale, full, materialPassPath }) => {
            const engine = window.engine
            engine.dprScale = scale
            engine.resize()
            if (window.innerWidth !== width || window.innerHeight !== height) throw new Error('Unexpected audit viewport')
            const { nav, camera } = engine
            // Set the held camera directly. Jump-to would clear furniture around
            // the pose and could quietly move the camera between the two captures.
            const eye = camera.position.clone().fromArray(pos)
            if (target) {
              const direction = eye.clone().fromArray(target).sub(eye).normalize()
              yaw = Math.atan2(-direction.x, -direction.z) * 180 / Math.PI
              pitch = Math.asin(direction.y) * 180 / Math.PI
            }
            nav.enterWalk(eye, yaw * Math.PI / 180, pitch * Math.PI / 180, fov, 1.6, 0, true)
            if (!full) return {}
            const { materialPass } = await import(materialPassPath)
            window.qaFreeVantagePass ??= materialPass(engine)
          const floor = eye.y - 1.6
          const local = eye.clone()
          const occupied = engine.tourObstacles.some(({ bounds, baseY, inverse }) => {
            if (baseY + bounds.max.y <= floor + 0.06 || baseY + bounds.min.y >= eye.y) return false
            local.copy(eye).applyMatrix4(inverse)
            return local.x >= bounds.min.x && local.x <= bounds.max.x && local.z >= bounds.min.z && local.z <= bounds.max.z
          })
          return { ...window.qaFreeVantagePass.measure(), occupied }
          }, { ...pose, scale, full, materialPassPath })
          const { png, ...profile } = await harness.settleViewer(frame, {
            frames: 0, maxSettleFrames: firstFrame ? 2 : 0, alreadySettled: !firstFrame, profile: full, captureCanvas: true,
          })
          if (full && (profile.size[0] !== width || profile.size[1] !== height)) {
            throw new Error(`Captured ${profile.size.join('×')} for ${pose.id}. Expected ${width}×${height}.`)
          }
          const file = resolve(dir, compareName(pose))
          await writeFile(file, Buffer.from(png.split(',')[1], 'base64'))
          captures.push({ home, style: packageId, id: pose.id, width, height, file, ...measured, ...profile })
          if (pose.id === ownerReference.id) console.log(`Fixed owner pose ${width}×${height} / ${percent(measured.lowerBare)} bare`)
        }
        console.log(`Captured ${group.length} poses for ${home} / ${packageId}`)
        await writeFile(resolve(out, 'free-vantage-captures.partial.json'), JSON.stringify(captures))
      }
      const errors = viewer.log.filter(line => /^\[(error|pageerror)\]/.test(line))
      if (errors.length) throw new Error(errors.join('\n'))
    } finally { await viewer.close() }
  }
  return captures
}

export async function writeGalleries(before, after, out) {
  const first = new Map(before.captures?.map(c => [galleryKey(c), c]))
  const second = new Map(after.captures?.map(c => [galleryKey(c), c]))
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
  const homes = Map.groupBy(galleryPoses(before), pose => pose.home)
  const gallery = (home, poses) => `<!doctype html><meta charset="utf-8"><title>${escape(home)} · Free walk comparisons</title>
<style>body{margin:2rem auto;max-width:75rem;padding:0 1rem;font:1rem system-ui;background:#20201e;color:#f2eee8} a{color:#dfcba9} main{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:1.5rem} section{break-inside:avoid} h2{font-size:1rem} figure{display:grid;grid-template-columns:1fr 1fr;gap:.4rem;margin:0} img{width:100%;height:auto} figcaption{grid-column:1/-1} p{color:#ddd1c2}</style>
<h1>${escape(home)} · Free walk comparisons</h1><p>Original build on the left, staged build on the right. Both images use the same phone camera.</p>
<main>${poses.map(pose => {
    const shot = data => data ? `<a href="${escape(relative(out, data.file))}"><img src="${escape(relative(out, data.file))}" alt="${data === first.get(galleryKey(pose)) ? 'Before' : 'After'}"></a>` : '<span>Capture unavailable</span>'
    const label = pose.id === ownerReference.id ? 'Owner reference' : pose.name
    const prior = first.get(galleryKey(pose)), next = second.get(galleryKey(pose))
    const fractions = Number.isFinite(prior?.lowerBare) && Number.isFinite(next?.lowerBare)
      ? `${percent(prior.lowerBare)} → ${percent(next.lowerBare)} bare lower frame` : `${percent(pose.lowerBare)} before (CPU)`
    return `<section><h2>${escape(label)} · ${fractions}</h2><figure>${shot(prior)}${shot(next)}<figcaption>${escape(pose.style)}<br>${escape(poseLabel(pose))}<br>${escape(pose.zone)}${next?.occupied ? '<br>Furniture now occupies this standing point.' : ''}</figcaption></figure></section>`
  }).join('')}</main>`
  await Promise.all([...homes].map(([home, poses]) => writeFile(resolve(out, home + '-worst-poses.html'), gallery(home, poses))))
  await writeFile(resolve(out, 'phone-comparisons.html'), `<!doctype html><meta charset="utf-8"><title>Free walk comparisons</title><h1>Free walk comparisons</h1><ul>${[...homes.keys()].map(home => `<li><a href="${escape(home)}-worst-poses.html">${escape(home)}</a></li>`).join('')}</ul>`)
}
