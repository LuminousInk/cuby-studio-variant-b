// xvfb-run -a node tools/qa/borg-editor.cjs [dist] [desktop|phone]
const assert = require('node:assert/strict')
const { mkdir, readFile, writeFile } = require('node:fs/promises')
const path = require('node:path')
const { openViewer, settleViewer } = require('../view-harness.cjs')

const dist = path.resolve(process.argv[2] ?? 'live/dist')
const profiles = process.argv[3] ? [process.argv[3]] : ['desktop', 'phone']
const shots = '/tmp/cuby-shots/borg-editor-1'
const plans = {
  a: [-2.8, -1.65], b: [2.8, -1.65], c: [2.8, 1.65], d: [-2.8, 1.65],
}

async function check(profile) {
  const phone = profile === 'phone'
  assert.ok(phone || profile === 'desktop', 'Use desktop or phone')
  const tester = await openViewer({ dist, q: 'low', qs: 'start=new', phone, width: 1040, height: 760, deviceScaleFactor: 1, renderGapMs: 450 })
  let frame
  let stage = 'opening editor'
  const enter = (name) => { stage = name; console.log(`${profile}: ${name}`) }
  enter(stage)
  try {
    const { page } = tester
    page.setDefaultTimeout(35000)
    await tester.navigate()
    await page.frameLocator('#a').locator('#editor-panel').waitFor({ timeout: 90000 })
    frame = await tester.app()
    await frame.evaluate(() => { window.engine.renderPaused = true })
    const editor = frame.locator('#editor-panel')
    const viewport = editor.getByRole('region', { name: '2D floor plan' })
    const button = (name) => editor.getByRole('button', { name, exact: true })
    const snapshot = () => frame.evaluate(() => window.engine.spec)
    const awaitPlan = (conditions) => frame.waitForFunction(({ level, walls, rooms, floors, roofs, dimensions, name, first }) => {
      const spec = window.engine?.spec
      const L = spec?.levels.find((f) => f.id === (level ?? 'ground'))
      return !!spec && (walls === undefined || L?.walls.length === walls) &&
        (rooms === undefined || L?.rooms.length === rooms) &&
        (floors === undefined || spec.levels.length === floors) &&
        (roofs === undefined || spec.roofs.length === roofs) &&
        (dimensions === undefined || (L?.dimensions?.length ?? 0) === dimensions) &&
        (name === undefined || spec.name === name) && (first === undefined || spec.levels[0].name === first)
    }, conditions)

    let fitted = false
    async function coords(x, z) {
      await frame.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const r = await viewport.boundingBox()
      assert.ok(r && r.width > 250 && r.height > 145, JSON.stringify(r))
      const scale = fitted ? Math.min(72, (r.width - 66) / 5.6, (r.height - (phone ? 128 : 104)) / 3.3) : 45
      return { x: r.x + r.width / 2 + x * scale, y: r.y + r.height / 2 + z * scale }
    }
    async function tap([x, z]) {
      const at = await coords(x, z)
      if (phone) await page.touchscreen.tap(at.x, at.y)
      else await page.mouse.click(at.x, at.y)
    }
    const shot = (label) => tester.takeScreenshot(frame, path.join(shots, `${profile}-${label}.png`))
    async function touchPreview(point, label) {
      const cdp = await tester.context.newCDPSession(page)
      try {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x + 12, y: point.y }] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
        await shot(label)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } finally {
        await cdp.detach()
      }
    }
    async function download(name, extension) {
      const pending = page.waitForEvent('download')
      await button(name).click()
      const file = await pending
      assert.ok(file.suggestedFilename().endsWith(extension))
      const pathname = path.join(shots, `${profile}-house${extension}`)
      await file.saveAs(pathname)
      return readFile(pathname, 'utf8')
    }

    const describe = editor.locator('summary', { hasText: 'Describe your home' })
    if (await editor.locator('.ed-arch[open]').count()) await describe.click()
    if (await button('Dismiss new home guide').isVisible()) await button('Dismiss new home guide').click()

    enter('typed wall')
    await button('Wall').click()
    if (phone) {
      for (const target of [button('Wall'), editor.getByLabel('Plan snapping'), button('Zoom in')]) {
        const box = await target.boundingBox()
        assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box))
      }
    }
    await tap(plans.a)
    const length = editor.getByRole('textbox', { name: 'Wall length' })
    await length.fill('560 cm')
    const aim = await coords(...plans.b)
    if (phone) {
      await touchPreview(aim, 'typed')
    } else {
      await page.mouse.move(aim.x, aim.y)
      await shot('typed')
      await length.press('Enter')
    }
    await awaitPlan({ walls: 1 })
    const one = (await snapshot()).levels[0]
    const [wall] = one.walls
    const a = one.corners[wall.a], b = one.corners[wall.b]
    assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 5.6) < 1e-6)

    enter('enclosure')
    for (const pt of [plans.c, plans.d, [-2.72, -1.57]]) await tap(pt)
    await awaitPlan({ walls: 4, rooms: 1 })
    await button('End chain').click()
    await editor.getByLabel('Plan snapping').selectOption('lines')
    await tap([0, -1.61])
    const alignTo = await coords(0.15, 1.62)
    if (phone) {
      await touchPreview(alignTo, 'alignment')
    } else {
      await page.mouse.move(alignTo.x, alignTo.y)
      await shot('alignment')
      await page.mouse.click(alignTo.x, alignTo.y)
    }
    await awaitPlan({ walls: 7, rooms: 2 })
    const split = (await snapshot()).levels[0]
    const partition = split.walls.find((w) => !w.outside)
    assert.ok(Math.abs(split.corners[partition.a][0] - split.corners[partition.b][0]) < 1e-6)

    enter('undo and redo partition')
    await button('Undo').click()
    await awaitPlan({ walls: 4, rooms: 1 })
    await button('Redo').click()
    await awaitPlan({ walls: 7, rooms: 2 })
    enter('place door and window')
    await button('Door').click()
    await tap([-1.5, 1.65])
    await frame.waitForFunction(() => window.engine.spec.levels[0].walls.some((w) => w.openings?.some((o) => o.kind === 'door')))
    await button('Window').click()
    await tap([1.5, -1.65])
    await frame.waitForFunction(() => window.engine.spec.levels[0].walls.some((w) => w.openings?.some((o) => o.kind === 'window')))

    enter('measure and pin')
    await button('Measure').click()
    await tap(plans.a)
    await tap(plans.b)
    assert.match(await editor.locator('.plan-draft-status').innerText(), /5\.60 m/)
    await shot('measure')
    await button('Pin dimension').click()
    await awaitPlan({ dimensions: 1 })
    await button('Undo').click()
    await awaitPlan({ dimensions: 0 })
    await button('Redo').click()
    await awaitPlan({ dimensions: 1 })

    enter('levels')
    await button('levels').click()
    await button('Add level').click()
    await awaitPlan({ floors: 2 })
    await button('Undo').click()
    await awaitPlan({ floors: 1 })
    await button('Duplicate level').click()
    await awaitPlan({ floors: 2 })
    const levelPicker = editor.getByRole('combobox', { name: 'Plan level' })
    const copy = (await snapshot()).levels[1]
    assert.equal(await levelPicker.inputValue(), copy.id)
    await editor.getByRole('textbox', { name: 'Level name' }).fill('Upper floor')
    await editor.getByRole('textbox', { name: 'Level name' }).press('Enter')
    await button('Move down').click()
    await awaitPlan({ first: 'Upper floor' })
    await button('Undo').click()
    await awaitPlan({ first: 'Ground floor' })
    await button('Redo').click()
    await awaitPlan({ first: 'Upper floor' })
    await button('Move up').click()
    await awaitPlan({ first: 'Ground floor' })
    await shot('levels')

    enter('roof')
    await button('roof').click()
    await button('Draw roof').click()
    await button('Fit plan').click()
    fitted = true
    await tap(plans.a)
    await tap(plans.c)
    await awaitPlan({ roofs: 1 })
    await button('Undo').click()
    await awaitPlan({ roofs: 0 })
    await button('Redo').click()
    await awaitPlan({ roofs: 1 })
    const shape = editor.getByLabel('Roof shape')
    await shape.selectOption('gable')
    const peak = editor.getByRole('spinbutton', { name: 'Roof peak height' })
    await peak.fill('7')
    await peak.press('Enter')
    await frame.waitForFunction(() => window.engine.spec.roofs[0]?.ridge === 7)
    await shot('roof')
    await button('3D view').click()
    await frame.locator('.edit-model canvas.stage').waitFor({ state: 'visible' })
    await frame.waitForFunction(() => window.engine.nav.mode === 'plan')
    await frame.evaluate(() => {
      const engine = window.engine
      engine.resize()
      engine.renderPaused = true
      const limited = engine.post.render
      window.unthrottleQa?.()
      window.restoreQaThrottle = () => { engine.post.render = limited }
    })
    const stats = await settleViewer(frame, { frames: 0, maxSettleFrames: 2 })
    assert.ok(stats.calls > 0 && stats.triangles > 0)
    await shot('model')
    await frame.evaluate(() => window.restoreQaThrottle())
    await button('2D plan').evaluate((control) => control.click())
    await viewport.waitFor({ state: 'visible' })

    enter('export and save')
    await button('file').click()
    const json = JSON.parse(await download('Save plan file (.json)', '.json'))
    const arch = await download('Save text plan (.arch)', '.arch')
    assert.equal(json.levels.length, 2)
    assert.equal(json.levels[0].rooms.length, 2)
    assert.equal(json.levels[0].dimensions.length, 1)
    assert.equal(json.roofs[0].ridge, 7)
    const { studio } = await import('../cuby-mcp/studio.mjs')
    const { archToHome } = await studio('model/arch.ts')
    const parsed = archToHome(arch)
    assert.ok(parsed.home, JSON.stringify(parsed.diagnostics))
    assert.deepEqual(parsed.home.roofs, json.roofs)
    assert.equal(parsed.home.levels[0].dimensions.length, 1)
    assert.ok(parsed.home.levels[0].rooms.every((r) => r.autoFromWalls))

    const name = phone ? 'Touch Draft House' : 'Desktop Draft House'
    await editor.getByRole('textbox', { name: 'New home name' }).fill(name)
    await button('Save as new home').click()
    await frame.waitForURL((url) => !url.searchParams.has('start') && Boolean(url.hash), { timeout: 60000 })

    enter('reload saved home')
    await frame.goto(frame.url(), { waitUntil: 'commit' })
    await frame.waitForFunction((expected) => window.engine?.spec?.name === expected, name,
      { polling: 100, timeout: 45000 })
    const saved = await snapshot()
    assert.equal(saved.name, name)
    assert.equal(saved.facts.stories, 2)
    assert.ok(saved.facts.sqft > 0)
    assert.deepEqual(JSON.parse(JSON.stringify(saved.levels)), json.levels)
    assert.deepEqual(JSON.parse(JSON.stringify(saved.roofs)), json.roofs)
    assert.deepEqual(tester.missing, [])
    assert.deepEqual(tester.log.filter((line) => /\[pageerror\]|\[error\]|Content Security Policy/.test(line)), [])
    if (phone) {
      await frame.locator('body[data-ready="1"]').waitFor({ timeout: 90000 })
      await shot('reloaded')
    }
    const report = { profile, rooms: saved.levels.flatMap((l) => l.rooms).length, roof: saved.roofs[0].kind, stats, warnings: tester.log }
    await writeFile(path.join(shots, `${profile}.json`), JSON.stringify(report, null, 2))
    console.log(JSON.stringify(report))
  } catch (error) {
    if (frame) await tester.takeScreenshot(frame, path.join(shots, `${profile}-failure.png`), 15000).catch(() => {})
    throw new Error(`${profile} failed at ${stage}`, { cause: error })
  } finally {
    await tester.close()
  }
}

;(async () => {
  await mkdir(shots, { recursive: true })
  for (const profile of profiles) await check(profile)
})().catch((error) => { console.error(error); process.exitCode = 1 })
