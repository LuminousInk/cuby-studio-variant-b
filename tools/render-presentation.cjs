// Capture stills from a production build, or export scenes for render-panoramas.py.
// xvfb-run -a node tools/render-presentation.cjs /tmp/cuby-dist/gallery-tour [--cycles-export] [home-id ...]
// For LA QA: CUBY_CAPTURE_OUTPUT=/tmp/la-captures xvfb-run -a node tools/render-presentation.cjs DIST --la-qa high|medium|low
// Use --lighting-metrics for paired direct-sun measurements and --style-sprite on the final high tier.
const { chromium } = require('playwright')
const { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } = require('node:fs')
const { createServer } = require('node:http')
const { tmpdir } = require('node:os')
const { extname, resolve } = require('node:path')
const { pipeline } = require('node:stream/promises')
const { pathToFileURL } = require('node:url')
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

async function laStyles() {
  const root = resolve(__dirname, '../live')
  const { createServer: createVite } = await import(pathToFileURL(resolve(root, 'node_modules/vite/dist/node/index.js')))
  const vite = await createVite({ root, server: { middlewareMode: true, watch: null, hmr: false } })
  try {
    const { LA_REBUILD_STYLES } = await vite.ssrLoadModule('/src/model/homes/laRebuildStyles.ts')
    return LA_REBUILD_STYLES.map(({ id }) => id)
  } finally { await vite.close() }
}

// Paired pre-tonemap luminance for measuring the live sun against the baked and live fill.
async function readSunPair(frame) {
  return frame.evaluate(() => {
    const e = window.engine
    const { renderer, sun } = e
    const gl = renderer.getContext()
    const pass = e.post.effectPass
    const render = pass.render
    const intensity = sun.intensity
    const comparing = e.comparing
    const stride = 4
    const decode = (bits) => {
      const exponent = (bits >> 10) & 31, fraction = (bits & 1023) / 1024
      const magnitude = exponent ? (1 + fraction) * 2 ** (exponent - 15) : fraction * 2 ** -14
      return bits & 0x8000 ? -magnitude : magnitude
    }
    let width, height, halfPixels, floatPixels, pair, offset = 0
    pass.render = function (renderer, target, ...args) {
      width = Math.ceil(target.width / stride)
      height = Math.ceil(target.height / stride)
      pair ??= new Float32Array(width * height * 2)
      const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, renderer.properties.get(target).__webglFramebuffer)
      const float = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.FLOAT
      const length = target.width * target.height * 4
      const pixels = float ? (floatPixels ??= new Float32Array(length)) : (halfPixels ??= new Uint16Array(length))
      try { gl.readPixels(0, 0, target.width, target.height, gl.RGBA, float ? gl.FLOAT : gl.HALF_FLOAT, pixels) }
      finally { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous) }
      const value = float ? (i) => pixels[i] : (i) => decode(pixels[i])
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = ((target.height - 1 - y * stride) * target.width + x * stride) * 4
        pair[(y * width + x) * 2 + offset] =
          0.2126 * value(i) + 0.7152 * value(i + 1) + 0.0722 * value(i + 2)
      }
      return render.call(this, renderer, target, ...args)
    }
    try {
      e.comparing = true
      e.renderFrame(0)
      offset = 1
      sun.intensity = 0
      e.renderFrame(0)
      if (!pair?.some((value) => value > 0)) throw new Error('Missing pre-tonemap buffer')
      const bytes = new Uint8Array(pair.buffer)
      let data = ''
      for (let i = 0; i < bytes.length; i += 16384) data += String.fromCharCode(...bytes.subarray(i, i + 16384))
      return { data: btoa(data), width, height, stride }
    } finally {
      sun.intensity = intensity
      e.comparing = comparing
      pass.render = render
    }
  })
}

async function captureLa() {
  const { openViewer, settleViewer } = require('./view-harness.cjs')
  const tier = args[args.indexOf('--la-qa') + 1]
  if (!['high', 'medium', 'low'].includes(tier)) throw new Error('Choose high, medium or low for --la-qa')
  if (!process.env.CUBY_CAPTURE_OUTPUT) throw new Error('Set CUBY_CAPTURE_OUTPUT to the QA capture directory')
  const baseline = args.includes('--baseline')
  const sprite = args.includes('--style-sprite')
  const measureSun = args.includes('--lighting-metrics')
  if (sprite && (tier !== 'high' || baseline)) throw new Error('The sprite requires final high-tier captures')
  const canonicalStyles = await laStyles()
  const styles = process.env.CUBY_CAPTURE_STYLES?.split(',') ?? canonicalStyles
  if (styles.some((style) => !canonicalStyles.includes(style))) throw new Error('Unknown LA style')
  const dayViews = process.env.CUBY_CAPTURE_VIEWS?.split(',') ?? ['great', 'kitchen', 'dining', 'master', 'bedroom', 'bath']
  const outputDir = resolve(output, tier)
  mkdirSync(outputDir, { recursive: true })
  const phone = tier !== 'high'
  const size = phone ? [390, 664] : [1600, 1000]
  const expected = (metrics, time) => metrics.settled && metrics.size.every((pixels, axis) => pixels === size[axis]) &&
    (baseline || (time === 'night' ? metrics.strength <= 0.01 : metrics.strength >= 0.99))
  const jobs = styles.flatMap((style) => {
    const views = dayViews.map((id) => ({ id, time: 'day' }))
    if (!baseline && !process.env.CUBY_CAPTURE_VIEWS) {
      for (const time of ['golden', 'night']) for (const id of ['great', 'master']) views.push({ id, time })
    }
    const pathFor = ({ id, time }) => resolve(outputDir, `${style}-${id}${time === 'day' ? '' : `-${time}`}`)
    const pending = views.filter((view) => {
      const path = pathFor(view)
      return !existsSync(`${path}.json`) || !existsSync(`${path}.png`) ||
        (measureSun && view.time === 'day' && !existsSync(`${path}.f32`)) ||
        !expected(JSON.parse(readFileSync(`${path}.json`, 'utf8')), view.time)
    })
    return pending.length ? [{ style, pathFor, pending }] : []
  })
  if (jobs.length) {
    // The bath has fewer visible shaders to compile during the opening frame.
    const viewer = await openViewer({ dist, home: 'la-rebuild', view: 'bath', qs: 'ui=0', q: tier,
      width: 960, height: 600, phone, deviceScaleFactor: 1, graphics: process.env.CUBY_CAPTURE_GL })
    const checkBrowser = () => {
      if (viewer.missing.length || viewer.log.some((line) => /pageerror|\[error\]/.test(line))) {
        throw new Error(JSON.stringify({ missing: viewer.missing, log: viewer.log }))
      }
    }
    try {
      await viewer.navigate()
      console.log(`Loading ${tier} / LA Rebuild`)
      const deadline = Date.now() + 240_000
      let frame
      while (true) {
        frame = await viewer.app()
        if (await frame.evaluate(() => document.body?.dataset.ready === '1').catch(() => false)) break
        if (Date.now() >= deadline) throw new Error(`Timed out loading LA Rebuild (${viewer.log.join('; ')})`)
        await viewer.page.waitForTimeout(250)
      }
      await frame.evaluate(async ([w, h]) => {
        const e = window.engine
        e.renderPaused = true
        await e.whenSettled()
        // Use native display pixels for matching captures across desktop and the two phone tiers.
        e.setStillResolution(false)
        e.setStillResolution = () => {}
        e.adaptResolution = () => {}
        e.renderer.setPixelRatio(1)
        e.renderer.setSize(w, h, false)
        e.post.setSize(w, h)
      }, size)
      for (const { style, pathFor, pending } of jobs) {
        await frame.evaluate(async (id) => {
          const e = window.engine
          if (e.lib.finishes.interior !== id) await e.setFinishes({ ...e.lib.finishes, interior: id }, undefined, false)
          await e.whenSettled()
        }, style)
        console.log(`Ready ${tier} / ${style}`)
        for (const view of pending) {
          const { id, time } = view
          await frame.evaluate(({ id, time, size: [w, h] }) => {
            const e = window.engine
            const shot = e.spec.views.find((view) => view.id === id)
            if (!shot) throw new Error(`Missing LA viewpoint ${id}`)
            e.camera.aspect = w / h
            if (e.hour !== e.presetHour(time)) e.setTime(time)
            e.nav.jumpTo(shot, { immediate: true })
            e.nav.marker.visible = false
            if (e.hourChangedAt) e.updateSkyEnvironment()
            // Draw the shadow refresh once. Further probe slices can run without recompositing the still.
            const render = e.post.render
            const shadowsPending = () => e.shadowsDirty || e.renderer.shadowMap.needsUpdate
            e.settleExposure()
            try {
              e.post.render = (...args) => {
                if (e.renderer.shadowMap.needsUpdate) return render.apply(e.post, args)
              }
              for (let i = 0; i < 12; i++) {
                e.renderFrame(0.1)
                if (!shadowsPending() && !e.probes?.currentPending) break
              }
            } finally {
              e.post.render = render
              e.post.accum?.reset()
            }
          }, { id, time, size })
          const metrics = await settleViewer(frame, { frames: tier === 'low' ? 3 : 0, alreadySettled: true })
          const source = await frame.evaluate(() => window.engine.canvas.toDataURL('image/png').split(',')[1])
          const path = pathFor(view)
          if (!expected(metrics, time)) {
            throw new Error(`${style}/${id}/${time} failed to settle at the intended size or lightmap strength (${JSON.stringify(metrics)})`)
          }
          if (measureSun && time === 'day') {
            const { data, ...dimensions } = await readSunPair(frame)
            metrics.sunPair = dimensions
            writeFileSync(`${path}.f32`, Buffer.from(data, 'base64'))
          }
          checkBrowser()
          writeFileSync(`${path}.png`, Buffer.from(source, 'base64'))
          writeFileSync(`${path}.json`, JSON.stringify(metrics))
          console.log(`${style}/${id}/${time} ${JSON.stringify(metrics)}`)
        }
      }
    } finally { await viewer.close() }
  }
  if (sprite) {
    const { execFileSync } = require('node:child_process')
    const program = [
      'import sys', 'from PIL import Image, ImageOps', 'sprite = Image.new("RGB", (3360, 420))',
      'for index, path in enumerate(sys.argv[2:]):', '    with Image.open(path) as image:',
      '        sprite.paste(ImageOps.fit(image.convert("RGB"), (672, 420), Image.Resampling.LANCZOS), (index * 672, 0))',
      'sprite.save(sys.argv[1], "WEBP", quality=88, method=6)',
    ].join('\n')
    const spritePath = resolve(__dirname, '../live/public/assets/la-styles.webp')
    const tiles = canonicalStyles.map((style) => {
      const path = resolve(outputDir, `${style}-great`)
      if (!expected(JSON.parse(readFileSync(`${path}.json`, 'utf8')), 'day')) throw new Error(`Missing a final great-room capture for ${style}`)
      return `${path}.png`
    })
    execFileSync('python3', ['-c', program, spritePath, ...tiles])
    console.log(`Updated ${spritePath}`)
  }
}

(args.includes('--la-qa') ? captureLa() : run()).catch((error) => { console.error(error); process.exitCode = 1 })
