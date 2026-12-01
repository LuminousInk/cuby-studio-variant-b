// Run the same-origin marketing host and the built app under headed Chromium.
// xvfb-run -a node tools/qa/embed-protocol.cjs --dist /tmp/cuby-dist/studio-app-hooks-1-public
// Add --shots /tmp/cuby-shots/studio-app-hooks-1 for the editor and close-button captures.
// For the gated build, pass its dist directory and --home la-rebuild.
// Use --profile desktop or --profile iphone-13 to run one profile at a time.
// Pass --angle-backend vulkan to use a locally configured Vulkan driver.
// Pass --headless 1 and --viewport 960x600 for a lower-cost protocol run.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { chromium, devices } = require('playwright')

const option = (name, fallback) => {
  const index = process.argv.indexOf('--' + name)
  return index < 0 ? fallback : process.argv[index + 1]
}
const dist = path.resolve(option('dist', 'live/dist'))
const home = option('home', 'woodland-modern')
const shots = option('shots')
const timeout = 240_000
const appPath = home === 'la-rebuild' ? '/studio/private/' : '/studio/app/'
const csp = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:"
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' }

function host(search) {
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      body { margin: 24px; font: 18px system-ui; }
      iframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; }
      iframe[aria-hidden="true"] { visibility: hidden; pointer-events: none; }
    </style>
    <h1>Cuby Studio</h1><label>Gallery slider <input type="range"></label>
    <iframe title="Cuby Studio app" sandbox="allow-scripts allow-same-origin" aria-hidden="true"></iframe>
    <script>
      const iframe = document.querySelector('iframe')
      window.messages = []
      window.addEventListener('message', (event) => {
        if (event.origin === location.origin && event.source === iframe.contentWindow) messages.push(event.data)
      })
      window.send = (type, fields) => iframe.contentWindow.postMessage({ source: 'cuby-site', type, ...fields }, location.origin)
      window.show = () => {
        iframe.setAttribute('aria-hidden', 'false')
        iframe.contentWindow.firstRevealFrame = null
        window.revealedAt = performance.timeOrigin + performance.now()
        send('reveal')
      }
      window.hide = () => {
        iframe.setAttribute('aria-hidden', 'true')
        send('hide')
      }
      iframe.src = ${JSON.stringify(appPath + '?' + search)}
    </script>`
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/favicon.ico') return response.writeHead(204).end()
  if (url.pathname === '/studio/') {
    return response.writeHead(200, { 'content-type': 'text/html' }).end(host(url.searchParams.toString()))
  }
  if (!url.pathname.startsWith(appPath)) return response.writeHead(404).end()
  const file = path.resolve(dist, decodeURIComponent(url.pathname.slice(appPath.length) || 'index.html'))
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return response.writeHead(404).end()
  const extension = path.extname(file)
  const headers = { 'content-type': types[extension] || 'application/octet-stream', 'cache-control': 'public, max-age=3600' }
  if (extension === '.html') headers['content-security-policy'] = csp
  response.writeHead(200, headers)
  fs.createReadStream(file).pipe(response)
})

async function drawRoom(page, editor, phone) {
  const tap = async (points) => {
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const plan = editor.getByRole('region', { name: '2D floor plan' })
    for (const [dx, dy] of points) {
      const grid = await plan.boundingBox()
      assert(grid && grid.width > 136 && grid.height > 100, 'The room corners fit on the plan grid')
      const position = { x: grid.width / 2 + dx, y: grid.height / 2 + dy }
      if (phone) await plan.tap({ position })
      else await plan.click({ position })
    }
  }
  const corners = [[-62, -42], [62, -42], [62, 42], [-62, 42]]
  await editor.getByRole('button', { name: 'Wall', exact: true }).click()
  await tap([...corners, corners[0]])
}

async function check(browser, origin, profile) {
  const phone = profile === 'iphone-13'
  const [width, height] = option('viewport', '1280x760').split('x').map(Number)
  const device = phone ? devices['iPhone 13'] : { viewport: { width, height }, deviceScaleFactor: 1 }
  const context = await browser.newContext({
    ...device,
    deviceScaleFactor: Number(option('dpr', device.deviceScaleFactor)),
    reducedMotion: 'reduce',
  })
  const errors = []
  const log = (page) => {
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push([message.text(), message.location().url].filter(Boolean).join(' '))
    })
  }
  const shot = async (page, name) => {
    if (shots) await page.screenshot({ path: path.join(shots, profile + '-' + name + '.png'), timeout })
  }
  try {
    await context.addInitScript(() => {
      if (window === window.parent) return
      let engine
      Object.defineProperty(window, 'engine', {
        get: () => engine,
        set(value) {
          engine = value
          const render = engine.post.render
          engine.post.render = function (...args) {
            const previous = engine.renderer.info.render.frame
            const result = render.apply(this, args)
            const frame = engine.renderer.info.render.frame
            if (window.firstRevealFrame === null && frame > previous) {
              window.firstRevealFrame = { frame, time: performance.timeOrigin + performance.now() }
            }
            return result
          }
        },
      })
    })
    const page = await context.newPage()
    log(page)
    page.setDefaultTimeout(timeout)
    const params = new URLSearchParams({ home, preload: '1' })
    if (option('q')) params.set('q', option('q'))
    await page.goto(origin + '/studio/?' + params, { waitUntil: 'domcontentloaded' })
    const frame = page.frameLocator('iframe')
    const ready = async (id, count = 1) => {
      await page.waitForFunction(({ id, count }) => window.messages.some((m) => m.type === 'error') ||
        window.messages.filter((m) => m.type === 'ready' && m.home === id).length >= count, { id, count }, { timeout })
      assert.deepEqual(await page.evaluate(() => messages.filter((m) => m.type === 'error')), [])
    }
    const app = async () => page.frames().find((child) => child.url().startsWith(origin + appPath))
    const slider = page.getByRole('slider', { name: 'Gallery slider' })
    await slider.press('ArrowRight')
    assert.equal(await slider.inputValue(), '51')
    await ready(home)
    const iframe = await app()
    assert(iframe)
    const historyLength = await iframe.evaluate(() => history.length)
    const progress = await page.evaluate(() => messages.filter((message) => message.type === 'progress'))
    assert(progress.length >= 8, 'Progress reports at least eight real milestones')
    assert.equal(progress.at(-1).pct, 100)
    assert.deepEqual(new Set(progress.map(({ phase }) => phase)), new Set(['data', 'assets', 'scene', 'shaders']))
    assert(progress.every(({ pct }, index) => Number.isFinite(pct) && pct >= 0 && pct <= 100 &&
      (!index || pct >= progress[index - 1].pct)), 'Overall progress is monotonic')
    const frames = () => iframe.evaluate(() => window.engine.renderer.info.render.frame)
    const idle = async () => {
      const before = await frames()
      await page.waitForTimeout(1000)
      return (await frames()) - before
    }
    // A same-origin sender other than the host cannot reveal the frame.
    await iframe.evaluate(() => window.postMessage({ source: 'cuby-site', type: 'reveal' }, location.origin))
    const hiddenFrames = await idle()
    assert.equal(hiddenFrames, 0)
    const preReveal = await frames()
    await page.evaluate(() => window.show())
    await page.waitForFunction(() => document.querySelector('iframe').contentWindow.firstRevealFrame, null, { timeout })
    const reveal = await page.evaluate(() => {
      const { frame, time } = document.querySelector('iframe').contentWindow.firstRevealFrame
      return { frame, ms: Math.round((time - window.revealedAt) * 10) / 10 }
    })
    assert(reveal.frame > preReveal && reveal.ms >= 0 && reveal.ms <= 250, `Reveal took ${reveal.ms} ms`)
    await shot(page, 'embed-close')
    await page.evaluate(() => window.hide())
    await iframe.waitForFunction(() => window.engine.renderPaused, null, { timeout })
    const pausedFrames = await idle()
    assert.equal(pausedFrames, 0)

    const switched = 'aspen'
    await page.evaluate((id) => window.send('switch-home', { home: id }), switched)
    await ready(switched)
    assert.equal(await iframe.evaluate(() => window.engine.spec.id), switched)
    const switchedHiddenFrames = await idle()
    assert.equal(switchedHiddenFrames, 0)
    await page.evaluate(() => window.send('start-new'))
    await ready('my-home-draft')
    await iframe.waitForFunction(() => {
      const { canvas, renderer } = window.engine
      return !canvas.clientWidth || Math.abs(canvas.width - canvas.clientWidth * renderer.getPixelRatio()) < 1
    }, null, { timeout })
    const draftHiddenFrames = await idle()
    assert.equal(draftHiddenFrames, 0)
    await page.evaluate(() => window.show())
    const editor = frame.getByRole('dialog', { name: 'Floor plan editor' })
    await editor.getByRole('region', { name: 'Start your new home' }).waitFor()
    assert.equal(await editor.getByRole('button', { name: 'layout' }).getAttribute('aria-pressed'), 'true')
    assert.equal(await iframe.evaluate(() => engine.spec.levels[0].rooms.length), 0)
    assert.equal(await iframe.evaluate(() => history.length), historyLength)
    assert.equal(await iframe.locator('.landing').count(), 0)

    const close = frame.getByRole('button', { name: 'Back to Cuby Studio' })
    const target = await close.boundingBox()
    assert(target && target.height >= 44 && target.width >= 44)
    await close.click()
    await page.waitForFunction(() => messages.filter((m) => m.type === 'close').length === 1, null, { timeout })
    await close.press('Escape')
    await page.waitForFunction(() => messages.filter((m) => m.type === 'close').length === 2, null, { timeout })

    // Release the embedded draft renderer before opening the independent editor page.
    await page.close()
    const direct = await context.newPage()
    log(direct)
    direct.setDefaultTimeout(timeout)
    await direct.goto(origin + appPath + '?start=new&q=low', { waitUntil: 'domcontentloaded' })
    const blank = direct.getByRole('dialog', { name: 'Floor plan editor' })
    const coach = blank.getByRole('region', { name: 'Start your new home' })
    await coach.waitFor()
    await coach.getByText('Choose Wall and close a loop to create a room.', { exact: true }).waitFor()
    assert.equal(await direct.evaluate(() => engine.spec.levels[0].rooms.length), 0)
    const tier = await direct.evaluate(() => engine.quality.tier)
    await shot(direct, 'new-build')
    await drawRoom(direct, blank, phone)
    await direct.waitForFunction(() => engine.home.rooms.length === 1 && engine.spec.levels[0].walls.length === 4, null, { timeout })
    await blank.getByRole('button', { name: 'Select', exact: true }).click()
    await coach.getByRole('button', { name: 'Dismiss new home guide' }).click()
    assert.equal(await coach.count(), 0)
    await blank.getByRole('button', { name: '3D view' }).click()
    await direct.waitForFunction(() => engine.nav.mode === 'plan' && engine.home.rooms.length === 1, null, { timeout })
    await direct.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await shot(direct, 'room-3d')
    await blank.getByRole('button', { name: '2D plan' }).click()
    await blank.getByRole('button', { name: 'Save as new home' }).click()
    await blank.getByRole('textbox', { name: 'New home name' }).fill('Protocol QA home')
    await blank.getByRole('button', { name: 'Save as new home' }).click()
    await direct.waitForFunction(() => engine.spec.name === 'Protocol QA home' && document.body.dataset.ready === '1', null, { timeout })
    assert.deepEqual(errors, [])
    return { profile, home, progress: progress.length, hiddenFrames, revealMs: reveal.ms, pausedFrames, switched,
      switchedHiddenFrames, draftHiddenFrames, startNew: true, blankTier: tier, previewRooms: 1, saved: true, closeEvents: 2 }
  } finally { await context.close() }
}

;(async () => {
  assert(fs.existsSync(path.join(dist, 'index.html')), `Build the app first: ${dist}`)
  if (shots) fs.mkdirSync(shots, { recursive: true })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  let browser
  try {
    browser = await chromium.launch({ headless: option('headless') === '1', args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
      '--use-angle=' + option('angle-backend', 'swiftshader'), '--disable-gpu-watchdog', '--disable-gpu-compositing'] })
    const profiles = option('profile') ? [option('profile')] : ['desktop', 'iphone-13']
    const results = []
    for (const profile of profiles) {
      assert(['desktop', 'iphone-13'].includes(profile), 'Use desktop or iphone-13')
      results.push(await check(browser, origin, profile))
    }
    console.log(JSON.stringify(results, null, 2))
  } finally {
    await browser?.close()
    server.close()
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
