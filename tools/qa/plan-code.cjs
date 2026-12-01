// xvfb-run -a node tools/qa/plan-code.cjs [dist] [desktop|phone]
const assert = require('node:assert/strict')
const { mkdir, writeFile } = require('node:fs/promises')
const path = require('node:path')
const { openViewer, settleViewer } = require('../view-harness.cjs')

const root = path.resolve(__dirname, '../..')
const dist = path.resolve(process.argv[2] ?? path.join(root, 'live/dist'))
const profiles = process.argv[3] ? [process.argv[3]] : ['desktop', 'phone']
const shots = '/tmp/cuby-shots/borg-plan-code-1'

async function check(profile, examples, homeToArch) {
  assert.ok(['desktop', 'phone'].includes(profile), 'Use desktop or phone')
  const phone = profile === 'phone'
  const tester = await openViewer({ dist, q: 'low', qs: 'start=new', phone, deviceScaleFactor: 1, renderGapMs: 140 })
  try {
    tester.page.setDefaultTimeout(60000)
    await tester.navigate()
    await tester.page.frameLocator('#a').locator('#editor-panel').waitFor({ state: 'visible', timeout: 90000 })
    const frame = await tester.app()
    await frame.evaluate(() => { window.engine.renderPaused = true })
    const editor = frame.locator('#editor-panel')
    const source = examples[0].source
    const fields = editor.locator('.ed-arch')
    const summary = fields.getByText('Describe your home', { exact: true })
    const input = fields.getByRole('textbox', { name: 'Home plan text (.arch)' })
    const load = fields.getByRole('button', { name: 'Load plan' })
    const snap = (name) => tester.takeScreenshot(frame, path.join(shots, `${profile}-${name}.png`))
    const show = async () => {
      if (!await input.isVisible()) await summary.click()
      await input.waitFor({ state: 'visible' })
    }
    const status = () => frame.evaluate(() => ({
      name: window.engine?.spec?.name,
      rooms: window.engine?.spec?.levels.flatMap((L) => L.rooms).length,
      pieces: window.engine?.spec?.furniture?.length ?? 0,
    }))
    const waitForHome = (name, pieces = null) => frame.waitForFunction(({ name, pieces }) => {
      const engine = window.engine
      return engine?.spec?.name === name && (pieces === null || (engine.spec.furniture?.length ?? 0) === pieces)
    }, { name, pieces }, { timeout: 45000 })

    await editor.waitFor({ state: 'visible', timeout: 120000 })
    await show()
    await snap('describe')
    await input.fill(source)
    await load.click()
    await waitForHome('Garden Cottage', 0)
    await editor.getByRole('option', { name: 'Bedroom', exact: true }).waitFor({ state: 'attached' })
    await editor.locator('.ed-canvas canvas').waitFor({ state: 'visible' })
    assert.equal((await status()).rooms, 4)
    await snap('plan')

    const capture3d = async (name) => {
      await editor.getByRole('button', { name: '3D view', exact: true }).click()
      await frame.locator('.edit-model canvas.stage').waitFor({ state: 'visible' })
      await frame.waitForFunction(() => window.engine?.nav?.mode === 'plan')
      await frame.evaluate(() => {
        window.engine.renderPaused = true
        window.engine.resize()
        window.unthrottleQa?.()
      })
      const stats = await settleViewer(frame, { frames: 0, maxSettleFrames: 2 })
      assert.ok(stats.calls > 0 && stats.triangles > 0, 'the model should draw geometry')
      await snap(name)
      await editor.getByRole('button', { name: '2D plan', exact: true }).evaluate((button) => button.click())
      return stats
    }
    const frame3d = await capture3d('model')

    await show()
    const invalid = source.replace('door id=entry on south', 'door id=entry on missing_wall')
    await input.fill(invalid)
    await load.click()
    const alert = fields.getByRole('alert')
    await alert.waitFor()
    assert.match(await alert.innerText(), /Line 17.*needs a wall named “missing_wall”/s)
    assert.match(await alert.innerText(), /door id=entry on missing_wall/)
    assert.equal((await status()).name, 'Garden Cottage')
    await alert.scrollIntoViewIfNeeded()
    await snap('error')
    await summary.click()

    await editor.getByRole('button', { name: 'Furnish rooms', exact: true }).click()
    await editor.locator('.ed-furnish-status').waitFor({ timeout: 45000 })
    await frame.waitForFunction(() => (window.engine?.spec?.furniture?.length ?? 0) >= 10)
    const furnished = await status()
    await snap('furnished')
    const furnished3d = await capture3d('furnished-model')
    await editor.getByRole('button', { name: 'Undo', exact: true }).click()
    await waitForHome('Garden Cottage', 0)
    assert.equal((await status()).rooms, 4)
    await snap('undo')

    await show()
    await fields.getByRole('button', { name: '2-story courtyard', exact: true }).click()
    await waitForHome('Courtyard House', 0)
    const levels = editor.getByRole('combobox', { name: 'Plan level' })
    await levels.selectOption({ label: 'Upper floor' })
    assert.equal(await levels.inputValue(), 'level-2')
    await editor.getByRole('button', { name: 'file', exact: true }).click()
    const raw = await frame.evaluate(() => window.engine.spec)
    await editor.locator('input[type=file][accept*=".json"]').setInputFiles({
      name: 'mcp-home.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...raw, name: 'From terminal' })),
    })
    await waitForHome('From terminal', 0)
    assert.match(homeToArch(raw).arch, /level 2 "Upper floor"/)

    assert.deepEqual(tester.missing, [])
    assert.deepEqual(tester.log.filter((line) => /\[pageerror\]|\[error\]|Content Security Policy/.test(line)), [])
    const report = { profile, rooms: furnished.rooms, furniturePieces: furnished.pieces, frame3d, furnished3d, warnings: tester.log }
    await writeFile(path.join(shots, `${profile}.json`), JSON.stringify(report, null, 2))
    console.log(JSON.stringify(report))
  } finally {
    await tester.close()
  }
}

;(async () => {
  await mkdir(shots, { recursive: true })
  const { studio } = await import('../cuby-mcp/studio.mjs')
  const { archExamples } = await studio('model/archExamples.ts')
  const { homeToArch } = await studio('model/arch.ts')
  for (const profile of profiles) await check(profile, archExamples, homeToArch)
})().catch((error) => { console.error(error); process.exitCode = 1 })
