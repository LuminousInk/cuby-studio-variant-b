// Run with a static server rooted at site/demo/public or the assembled public
// directory. The browser substitutes the local stub only for app navigations.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium, devices } = require('playwright')

const root = new URL(process.argv[2] ?? 'http://127.0.0.1:8091/studio/')
const shots = process.argv[3] ?? '/tmp/cuby-shots/studio-site-1'
const stub = fs.readFileSync(path.join(__dirname, '../../site/demo/public/studio/_test/fake-app.html'), 'utf8')
fs.mkdirSync(shots, { recursive: true })

async function session(browser, options = {}, { fail = false, device = {} } = {}) {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  const errors = []
  const external = []
  await context.addInitScript(({ device }) => {
    for (const [name, value] of Object.entries(device)) {
      if (name === 'visibilityState') Object.defineProperty(document, name, { value })
      else Object.defineProperty(navigator, name, { value })
    }
    if (window.top !== window) return
    const measures = window.studioMeasures = { lcp: 0, cls: 0, blocking: 0, frameStart: null, events: [] }
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) measures.lcp = entry.startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) measures.cls += entry.value
    }).observe({ type: 'layout-shift', buffered: true })
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) measures.blocking += Math.max(0, entry.duration - 50)
    }).observe({ type: 'longtask', buffered: true })
    const observer = new MutationObserver(() => {
      if (!document.querySelector('#studio-layer iframe')) return
      measures.frameStart = performance.now()
      observer.disconnect()
    })
    observer.observe(document, { childList: true, subtree: true })
    window.addEventListener('message', event => {
      const frame = document.querySelector('#studio-layer iframe')
      if (event.origin === location.origin && event.source === frame?.contentWindow && event.data?.source === 'cuby-studio') {
        measures.events.push([event.data.type, event.data.pct])
      }
    })
  }, { device })
  await page.route(url => url.pathname === new URL('app/', root).pathname, async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.has('preload')) {
      const body = fail ? stub.replace("query.has('fail')", 'true') : stub
      await route.fulfill({ status: 200, contentType: 'text/html', body })
    } else {
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Standalone Studio navigation</h1>' })
    }
  })
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => { if (new URL(request.url()).origin !== root.origin) external.push(request.url()) })
  const check = () => {
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
  }
  return { context, page, check }
}

async function waitText(locator, text) {
  await locator.getByText(text, { exact: true }).waitFor()
}

async function prepareImages(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.querySelectorAll('img[src]')].map(img => {
      img.loading = 'eager'
      return img.decode()
    }))
  })
}

async function metrics(page) {
  const result = await page.evaluate(() => {
    const { lcp, cls, blocking, frameStart, events } = window.studioMeasures
    const nav = performance.getEntriesByType('navigation')[0]
    const weight = performance.getEntriesByType('resource')
      .filter(entry => entry.startTime < frameStart && !entry.name.includes('preload=1'))
      .reduce((bytes, entry) => bytes + entry.transferSize, nav.transferSize)
    return {
      LCP_ms: Math.round(lcp), CLS: Number(cls.toFixed(4)), TBT_ms: Math.round(blocking), initial_bytes: weight,
      load_ms: Math.round(nav.loadEventEnd), preload_ms: Math.round(frameStart),
      progress: events.filter(([type]) => type === 'progress').map(([, value]) => value),
    }
  })
  assert(result.LCP_ms > 0)
  assert(result.preload_ms >= result.load_ms)
  assert(result.initial_bytes < 2_500_000)
  assert(result.CLS < .1)
  assert(result.progress.length >= 8)
  assert.deepEqual(result.progress, [...result.progress].sort((a, b) => a - b))
  return result
}

async function gesture(page, locator, horizontal = true, snapshot) {
  await locator.scrollIntoViewIfNeeded()
  const box = await locator.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const end = horizontal ? [x + Math.min(120, box.width * .30), y] : [x, y - 110]
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: x + (end[0] - x) * i / 8, y: y + (end[1] - y) * i / 8 }],
    })
  }
  if (snapshot) await snapshot()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

async function collection(page, phone) {
  const name = phone ? 'iphone13' : 'desktop'
  const material = page.locator('#material-demo input')
  const time = page.getByRole('slider', { name: 'Change time of day' })
  await material.waitFor()
  await prepareImages(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForFunction(() => scrollY === 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), phone ? 390 : 1440)
  await page.screenshot({ path: path.join(shots, name + '-top.png'), scale: 'css' })
  await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true, scale: 'css' })

  await material.scrollIntoViewIfNeeded()
  const box = await material.boundingBox()
  const visual = path.join(shots, name + '-mid-drag.png')
  const capture = () => page.screenshot({ path: visual, scale: 'css' })
  if (phone) {
    await gesture(page, material, true, capture)
  } else {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * .71, box.y + box.height / 2, { steps: 6 })
    await capture()
    await page.mouse.up()
  }
  assert(Number(await material.inputValue()) > 64)
  if (phone) {
    const before = await page.evaluate(() => scrollY)
    await gesture(page, material, false)
    assert(await page.evaluate(() => scrollY) > before + 25)
  }
  await material.press('Home')
  assert.equal(await material.inputValue(), '0')
  await page.locator('#time-demo').evaluate(node => node.scrollIntoView({ block: 'center' }))
  const timeCapture = () => page.screenshot({ path: path.join(shots, name + '-time-mid-drag.png'), scale: 'css' })
  if (phone) await gesture(page, time, true, timeCapture)
  else {
    await time.scrollIntoViewIfNeeded()
    const bar = await time.boundingBox()
    await page.mouse.move(bar.x + 10, bar.y + bar.height / 2)
    await page.mouse.down()
    await page.mouse.move(bar.x + bar.width * .73, bar.y + bar.height / 2, { steps: 7 })
    await timeCapture()
    await page.mouse.up()
  }
  assert(Number(await time.inputValue()) > 110)
  await time.press('End')
  assert.equal(await time.getAttribute('aria-valuetext'), 'Dusk')
  await time.press('Home')
  assert.equal(await time.getAttribute('aria-valuetext'), 'Golden hour')
  const exterior = await material.getAttribute('aria-label')
  await page.getByRole('group', { name: 'Finish preview' }).getByRole('button', { name: 'Interior' }).click()
  await page.getByRole('heading', { name: 'Swap the interior finish' }).waitFor()
  assert.notEqual(await material.getAttribute('aria-label'), exterior)
  await material.press('ArrowRight')
  assert(Number(await material.inputValue()) > 50)

  const homes = ['Canyon Modern', 'Modern Farmhouse', 'Aspen', 'Palisades 694', 'Palisades 1118']
  for (const home of homes) {
    await page.locator('#compare-filters').getByRole('button', { name: home, exact: true }).click()
    assert.equal(await page.locator('#compare-preview input').count(), 1, home + ' comparison')
  }
  await page.getByRole('button', { name: 'Interiors', exact: true }).click()
  const cards = page.locator('.gallery-card')
  assert(await cards.count() >= 5)
  await cards.first().click()
  await page.locator('#lightbox[open]').waitFor()
  const first = new URL(page.url()).hash
  if (phone) await gesture(page, page.locator('#lightbox-stage'))
  else await page.keyboard.press('ArrowRight')
  assert.notEqual(new URL(page.url()).hash, first)
  await page.screenshot({ path: path.join(shots, name + '-lightbox.png'), scale: 'css' })
  const shared = page.url()
  await page.keyboard.press('Escape')
  await page.locator('#lightbox[open]').waitFor({ state: 'hidden' })
  await page.goto(shared)
  await page.locator('#lightbox[open]').waitFor()
  await page.getByRole('button', { name: 'Close gallery photo' }).click()
  await page.locator('#lightbox[open]').waitFor({ state: 'hidden' })

  await page.getByRole('link', { name: 'Explore Aspen', exact: true }).click()
  await page.getByRole('heading', { name: 'Aspen', exact: true }).waitFor()
  const levels = page.getByRole('group', { name: 'Floor plan levels' })
  assert.equal(await levels.getByRole('button').count(), 2)
  await levels.getByRole('button').last().click()
  const room = page.locator('#home-page .plan-room').first()
  await room.press('Enter')
  assert.match(await page.locator('.room-controls p').textContent(), /×.+sq ft/)
  const picker = page.getByLabel('Room', { exact: true })
  await picker.selectOption({ index: 2 })
  assert.match(await page.locator('.room-controls p').textContent(), /×.+sq ft/)
  await prepareImages(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: path.join(shots, name + '-home.png'), fullPage: true, scale: 'css' })
  await page.getByRole('link', { name: 'All homes' }).click()
  await page.locator('#homes-grid').waitFor()
  for (const home of homes.filter(home => home !== 'Aspen')) {
    await page.getByRole('link', { name: 'Explore ' + home, exact: true }).click()
    assert(await page.locator('#home-page .plan-room').count() > 0)
    await page.getByRole('link', { name: 'All homes' }).click()
  }
  const locked = page.getByRole('link', { name: /Private client preview/ })
  assert.equal(await locked.getAttribute('href'), 'private/?home=la-rebuild')
  assert.equal(await page.getByText('LA Rebuild', { exact: true }).count(), 0)
}

async function protocol(browser, phone) {
  const options = phone ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } }
  const { context, page, check } = await session(browser, options)
  try {
    await page.goto(root.href)
    await page.locator('#studio-status[data-state="loading"]').waitFor()
    assert.equal(await page.locator('#studio-layer iframe').count(), 1)
    assert.equal(await page.locator('#studio-layer iframe').evaluate(el => getComputedStyle(el).visibility), 'hidden')
    await page.waitForFunction(() => /\b[1-9]\d%/.test(document.getElementById('status-text').textContent))
    const open = page.getByRole('link', { name: 'Open Cuby Studio', exact: true })
    await open.click()
    await page.locator('#studio-wait[open]').waitFor()
    await page.screenshot({ path: path.join(shots, (phone ? 'iphone13' : 'desktop') + '-loading.png'), scale: 'css' })
    const app = page.frameLocator('#studio-layer iframe')
    await waitText(app.locator('main'), 'Visible')
    assert.equal(new URL(page.url()).hash, '#studio')
    const measurements = await metrics(page)
    await page.keyboard.press('Escape')
    await page.waitForURL(root.href)
    await waitText(app.locator('main'), 'Paused')

    await open.evaluate(link => {
      link.addEventListener('click', () => {
        const start = performance.now()
        const status = document.querySelector('#studio-layer iframe').contentDocument.getElementById('state')
        const observer = new MutationObserver(() => {
          if (status.textContent === 'Visible') {
            window.revealMs = performance.now() - start
            observer.disconnect()
          }
        })
        observer.observe(status, { childList: true })
      }, { capture: true, once: true })
    })
    await open.click()
    await waitText(app.locator('main'), 'Visible')
    const reveal = Math.round(await page.evaluate(() => window.revealMs))
    assert(reveal < 250, 'Ready iframe should reveal within 250 ms')
    await page.goBack()
    await waitText(app.locator('main'), 'Paused')
    await page.locator('.hero').getByRole('link', { name: 'Start from scratch' }).click()
    await waitText(app.locator('main'), 'Blank build')
    await app.getByRole('button', { name: 'Back to Cuby Studio' }).click()
    await page.waitForURL(root.href)
    await page.getByRole('link', { name: 'Customize Aspen in 3D' }).click()
    await waitText(app.locator('main'), 'aspen')
    await app.getByRole('button', { name: 'Back to Cuby Studio' }).click()
    await page.waitForURL(root.href)
    await open.click()
    await waitText(app.locator('main'), 'aspen')
    await waitText(app.locator('main'), 'Visible')
    await app.getByRole('button', { name: 'Back to Cuby Studio' }).click()
    await page.waitForURL(root.href)
    check()
    console.log(phone ? 'iphone13' : 'desktop', { ...measurements, ready_click_to_stub_visible_ms: reveal })
    await page.goto(root.href)
    await page.locator('#studio-status[data-state="ready"]').waitFor()
    await collection(page, phone)
    check()
  } finally {
    await context.close()
  }
}

async function fallback(browser) {
  const errorCase = await session(browser, {}, { fail: true })
  try {
    const { page } = errorCase
    await page.goto(root.href)
    await page.locator('#studio-status[data-state="loading"]').waitFor()
    await page.getByRole('link', { name: 'Open Cuby Studio', exact: true }).click()
    await page.waitForURL(new URL('app/', root).href)
    await page.getByRole('heading', { name: 'Standalone Studio navigation' }).waitFor()
    errorCase.check()
  } finally { await errorCase.context.close() }

  const cases = [
    [{}, '?nopreload'], [{ connection: { saveData: true } }, ''],
    [{ connection: { effectiveType: 'slow-2g' } }, ''], [{ connection: { effectiveType: '3g' } }, ''],
    [{ deviceMemory: 2 }, ''], [{ hardwareConcurrency: 2 }, ''], [{ visibilityState: 'hidden' }, ''],
  ]
  for (const [device, query] of cases) {
    const { context, page, check } = await session(browser, {}, { device })
    try {
      await page.goto(new URL(query, root).href)
      await page.locator('#studio-status[data-state="fallback"]').waitFor()
      assert.equal(await page.locator('#studio-layer iframe').count(), 0)
      const chunks = page.locator('meta[name="cuby-app-chunks"]')
      if (await chunks.count()) assert.equal(await page.locator('link[rel="prefetch"][fetchpriority="low"]').count(), (await chunks.getAttribute('content')).split(' ').length)
      await page.locator('.hero').getByRole('link', { name: 'Start from scratch' }).click()
      await page.waitForURL(new URL('app/?start=new', root).href)
      check()
    } finally { await context.close() }
  }
  console.log('Boot-error navigation and all seven qualification fallbacks passed')
}

;(async () => {
  const browser = await chromium.launch()
  try {
    await protocol(browser, false)
    await protocol(browser, true)
    await fallback(browser)
  } finally {
    await browser.close()
  }
})().catch(error => { console.error(error); process.exitCode = 1 })
