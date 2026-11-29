// Capture stills from a production build, or export scenes for render-panoramas.py.
// xvfb-run -a node tools/render-presentation.cjs /tmp/cuby-dist/gallery-tour [--cycles-export] [home-id ...]
const { chromium } = require('playwright')
const { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } = require('node:fs')
const { createServer } = require('node:http')
const { tmpdir } = require('node:os')
const { extname, resolve } = require('node:path')
const { pipeline } = require('node:stream/promises')
const catalog = require('../live/src/ui/presentationCatalog.json')

const dist = resolve(process.argv[2] || 'live/dist')
const args = process.argv.slice(3)
const exportScenes = args.includes('--cycles-export')
const requested = args.filter((arg) => !arg.startsWith('--'))
const homes = requested.length ? requested : Object.keys(catalog)
const defaultOutput = exportScenes ? resolve(tmpdir(), 'cuby-presentation-scenes') : resolve(__dirname, '../live/public/assets/presentation')
const output = resolve(process.env.CUBY_CAPTURE_OUTPUT || defaultOutput)
const stillSize = Number(process.env.CUBY_CAPTURE_STILL_SIZE || 2100)
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' }
let sceneOutput
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  if (req.method === 'PUT' && pathname === '/__scene__' && sceneOutput) {
    const target = sceneOutput
    try {
      await pipeline(req, createWriteStream(target + '.partial'))
      renameSync(target + '.partial', target)
      res.writeHead(204).end()
    } catch { res.writeHead(500).end() }
    return
  }
  const name = resolve(dist, '.' + pathname)
  if (!name.startsWith(dist + '/') || !existsSync(name) || !statSync(name).isFile()) {
    res.writeHead(404).end()
    return
  }
  res.setHeader('Content-Type', mime[extname(name)] || 'application/octet-stream')
  res.end(readFileSync(name))
})

async function exportScene(page, home, stops) {
  console.log(`Exporting ${home}`)
  sceneOutput = resolve(output, `${home}.glb`)
  const { poses, sun } = await page.evaluate(async (stops) => {
    const poses = Object.fromEntries(stops.map((id) => {
      const view = engine.spec.views.find((view) => view.id === id)
      if (!view) throw new Error(`Missing panorama viewpoint ${id}`)
      engine.nav.jumpTo(view, { immediate: true, fit: false })
      return [id, engine.camera.position.toArray()]
    }))
    const scene = await engine.exportGLB({ includeSite: true })
    const upload = await fetch('/__scene__', { method: 'PUT', body: scene })
    if (!upload.ok) throw new Error(`Scene export failed (${upload.status})`)
    return { poses,
      sun: { direction: engine.atmosphere.sunDirection.toArray(), color: engine.sun.color.toArray(), intensity: engine.sun.intensity } }
  }, stops)
  sceneOutput = undefined
  writeFileSync(resolve(output, `${home}.json`), JSON.stringify({ poses, sun }))
}

async function captureStill(page, home, id, file) {
  console.log(`Capturing ${home} / ${id}`)
  const dataUrl = await page.evaluate(async ({ id, stillSize }) => {
    const view = engine.spec.views.find((view) => view.id === id)
    if (!view) throw new Error(`Missing render viewpoint ${id}`)
    const source = await engine.captureView(view, stillSize, Math.round(stillSize / 1.5), { frames: 2, timeout: 30000 })
    const image = new Image()
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    const gamma = view.mode === 'walk' ? 0.81 : 0.91
    const lift = Uint8ClampedArray.from({ length: 256 }, (_, value) => 255 * (value / 255) ** gamma)
    const { data } = pixels
    for (let p = 0; p < data.length; p += 4) {
      data[p] = lift[data[p]]
      data[p + 1] = lift[data[p + 1]]
      data[p + 2] = lift[data[p + 2]]
    }
    context.putImageData(pixels, 0, 0)
    return canvas.toDataURL('image/webp', 0.91)
  }, { id, stillSize })
  writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
}

async function run() {
  if (homes.some((id) => !Object.hasOwn(catalog, id))) throw new Error('Unknown home ID')
  mkdirSync(output, { recursive: true })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  let browser
  try {
    browser = await chromium.launch({
      headless: false,
      args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl', '--disable-gpu-watchdog'],
    })
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
    // Keep scene streaming and captureView active while suppressing the ordinary preview frames.
    await page.addInitScript(() => {
      let instance
      Object.defineProperty(window, 'engine', {
        get: () => instance,
        set: (engine) => {
          instance = engine
          Object.defineProperty(engine, 'renderPaused', { get: () => true, set: () => {} })
        },
      })
    })
    page.on('pageerror', (error) => console.error(error.message))
    for (const home of homes) {
      const { exterior, interior, stops } = catalog[home]
      const views = [exterior, ...(interior ? [interior] : [])]
        .map((id) => ({ id, file: resolve(output, `${home}-still-${id}.webp`) }))
        .filter(({ file }) => !existsSync(file))
      if (exportScenes ? existsSync(resolve(output, `${home}.json`)) : !views.length) continue
      const query = new URLSearchParams({ home, view: exterior, q: 'low', ui: '0' })
      const skip = process.env.CUBY_CAPTURE_SKIP ?? (exportScenes ? 'vegforest' : '')
      if (skip) query.set('skip', skip)
      await page.goto(`http://127.0.0.1:${server.address().port}/index.html?${query}`)
      await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 180000 })
      await page.evaluate(() => engine.whenSettled())
      if (exportScenes) await exportScene(page, home, stops)
      else for (const { id, file } of views) await captureStill(page, home, id, file)
    }
  } finally {
    await browser?.close()
    server.close()
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1 })
