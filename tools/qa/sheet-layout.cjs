// node tools/qa/sheet-layout.cjs --dist /tmp/build --out /tmp/captures
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openViewer } = require('../view-harness.cjs');

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes('--' + name) ? args[args.indexOf('--' + name) + 1] : fallback;
const dist = path.resolve(option('dist', 'live/dist'));
const out = path.resolve(option('out', '/tmp/cuby-shots/ui-sheet-fix-2/after'));
const tabs = ['Exterior', 'Packages', 'View', 'Walls', 'Compare', 'Review', 'Interior', 'Style'];
const viewports = [[360, 640], [390, 844], [412, 915], [844, 390], [1440, 900]];
const report = { layouts: [], interactions: [], failures: [] };
const save = () => fs.writeFileSync(path.join(out, 'sheet-layout.json'), JSON.stringify(report, null, 2) + '\n');

function measure() {
  const sheet = document.querySelector('#design-panel');
  const body = sheet.querySelector('.config-body');
  const stage = document.querySelector('canvas.stage');
  const panel = sheet.getBoundingClientRect();
  const picker = body.getBoundingClientRect();
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const intersect = (a, b) => ({
    left: Math.max(a.left, b.left), top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom),
  });
  const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
  const canvas = intersect(stage.getBoundingClientRect(), viewport);
  const covered = intersect(canvas, panel);
  const clipped = [];
  const overlapping = [];
  const clippedByScroll = [];
  const controls = [];
  const describe = (el) => el.getAttribute('aria-label') || el.textContent.trim() || el.tagName.toLowerCase();

  for (const el of sheet.querySelectorAll('button, select, input, summary, [role=slider]')) {
    if (getComputedStyle(el).visibility !== 'visible') continue;
    const rect = el.getBoundingClientRect();
    if (!area(rect)) continue;
    const horizontal = el.closest('.config-tabs, .exterior-slots, .style-card-list, .paint-collections, .paint-chips');
    const vertical = el.closest('.config-body');
    const clip = (horizontal || vertical)?.getBoundingClientRect() ?? panel;
    const visible = intersect(rect, intersect(clip, intersect(panel, viewport)));
    if (!area(visible)) {
      if (!horizontal && !vertical) clipped.push(describe(el));
      continue;
    }
    const horizontalCut = visible.right - visible.left < rect.width - 1;
    const verticalCut = visible.bottom - visible.top < rect.height - 1;
    if ((horizontalCut && !horizontal) || (verticalCut && !vertical)) clipped.push(describe(el));
    else if (horizontalCut || verticalCut) clippedByScroll.push(describe(el));
    controls.push({ el, visible });
  }
  for (const [index, { el, visible }] of controls.entries()) {
    for (const other of controls.slice(index + 1)) {
      if (!el.contains(other.el) && !other.el.contains(el) && area(intersect(visible, other.visible)) > 2) {
        overlapping.push([describe(el), describe(other.el)]);
      }
    }
  }

  const wheel = sheet.querySelector('.paint-wheel')?.getBoundingClientRect();
  const ballRows = new Set([...sheet.querySelectorAll('.exterior-materials button')]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.top >= picker.top && r.bottom <= picker.bottom + 0.5)
    .map((r) => r.top));
  const side = getComputedStyle(sheet).getPropertyValue('--design-dock').trim() === 'side';
  const finish = sheet.querySelector('.exterior-finish-name');
  return {
    side, sheetHeight: panel.height, sheetWidth: panel.width, pickerHeight: picker.height,
    pickerFraction: picker.height / panel.height,
    canvasVisibleFraction: (area(canvas) - area(covered)) / (innerWidth * innerHeight),
    canvasVisibleHeight: side ? canvas.bottom - canvas.top : Math.max(0, covered.top - canvas.top),
    tabHeight: Math.min(...[...sheet.querySelectorAll('.config-tabs button')].map((button) => button.offsetHeight)),
    fullBallRows: ballRows.size, wheelWidth: wheel?.width, wheelVisibleHeight: wheel && area(intersect(wheel, picker)) / wheel.width,
    finishNameClamped: !!finish && finish.scrollHeight > finish.clientHeight + 1,
    clipped, overlapping, clippedByScroll,
  };
}

function guard(row) {
  const [width, height] = row.viewport;
  const expectSide = width > height;
  const label = row.viewport.join('x') + ' ' + row.snap + ' ' + row.tab;
  const check = (condition, error) => { if (!condition) report.failures.push(label + ' ' + error); };
  check(expectSide === row.side, 'wrong panel edge');
  if (row.side) {
    check(Math.abs(row.sheetHeight - height) < 2, 'side panel does not fill the viewport height');
    if (width === 844) check(Math.abs(row.sheetWidth / width - .46) < .025, 'landscape panel is not about 46% wide');
    else check(row.sheetWidth >= 380 && row.sheetWidth <= Math.min(420, width / 3), 'desktop panel width is out of range');
  } else {
    const expected = { peek: .28, half: .56, full: .90 }[row.snap];
    check(Math.abs(row.sheetHeight / height - expected) < .015, 'height does not match the snap');
  }
  check(row.tabHeight >= 44, 'Design tabs are shorter than 44 px');
  if (row.snap !== 'peek') {
    check(row.pickerHeight >= (width === 360 ? 140 : 180), 'picker is below its minimum height');
    if (row.tab === 'Exterior') check(row.fullBallRows >= 2, 'fewer than two full material rows');
    if (row.tab === 'Colour wheel' || row.tab === 'Interior') check(row.wheelWidth >= 240, 'wheel is narrower than 240 px');
  }
  if (row.snap === 'half') {
    check(row.pickerFraction >= .55, 'picker occupies less than 55% of the sheet');
    check(row.canvasVisibleHeight >= .4 * height && row.canvasVisibleFraction >= .4, 'less than 40% of the canvas is exposed');
  }
  check(!row.clipped.length, 'clipped controls: ' + row.clipped.join(', '));
  check(!row.overlapping.length, 'overlapping controls: ' + JSON.stringify(row.overlapping));
}

async function capture(phone, sizes) {
  const viewer = await openViewer({ dist, view: 'hero', qs: 'projection=top', q: 'low', phone, offline: true,
    collectFrames: true, renderGapMs: 300, deviceScaleFactor: 1, width: sizes[0][0], height: sizes[0][1] });
  const { page, context } = viewer;
  const cdp = await context.newCDPSession(page);
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await viewer.navigate();
    const app = await viewer.app();
    await app.waitForFunction(() => document.body.dataset.ready === '1' && window.qaFrame, null, { timeout: 180000, polling: 250 });
    await app.locator('.loading').waitFor({ state: 'hidden', timeout: 90000 });
    await app.evaluate(() => { window.engine.renderPaused = true; window.unthrottleQa(); });
    const sheet = app.locator('#design-panel');
    const grip = sheet.getByRole('slider', { name: 'Design sheet height' });
    const button = (name, scope = app) => scope.getByRole('button', { name, exact: true });
    const wake = async () => {
      if (phone) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 2, y: 80 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      } else {
        await page.mouse.move(2, 80);
        await page.mouse.move(3, 80);
      }
      await app.locator('.app[data-chrome-idle]').waitFor({ state: 'detached' });
    };
    const click = async (control) => {
      const hit = (timeout) => phone ? control.tap({ timeout }) : control.click({ timeout });
      await wake();
      try { await hit(8000); }
      catch (error) {
        if (!await app.locator('.app[data-chrome-idle]').count()) throw error;
        await wake();
        await hit(8000);
      }
    };
    const open = () => click(button('Design'));
    const press = (name) => button(name, sheet).evaluate((el) => {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      el.click();
    });
    const frame = () => app.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      window.engine.renderFrame(1 / 30);
    });
    const shot = (file) => page.screenshot({ path: path.join(out, file + '.png'), scale: 'css', timeout: 45000 });

    assert.equal(await app.evaluate(() => window.engine.nav.mode), 'orbit', 'legacy query still opens the hero');
    await open();
    if (sizes[0][0] < sizes[0][1]) assert.equal(await grip.getAttribute('aria-valuetext'), 'Half');
    for (const viewport of sizes) {
      const [width, height] = viewport;
      await page.setViewportSize({ width, height });
      const portrait = width < height;
      const label = viewport.join('x');
      for (const snap of portrait ? ['half', 'full'] : ['side']) {
        await press('Packages');
        if (portrait) {
          await grip.press(snap === 'half' ? 'Home' : 'End');
          if (snap === 'half') await grip.press('ArrowUp');
        }
        const captureImages = !args.includes('--no-shots') && (width === 390 || !portrait);
        if (captureImages) await frame();
        if (snap !== 'full') {
          const hasWall = await app.evaluate(() => {
            const { engine } = window;
            const bounds = engine.canvas.getBoundingClientRect();
            for (let y = bounds.top + 18; y < bounds.bottom; y += 18) {
              for (let x = bounds.left + 18; x < bounds.right; x += 18) {
                if (document.elementFromPoint(x, y) === engine.canvas && engine.pickExteriorWall(x, y)) return true;
              }
            }
            return false;
          });
          if (!hasWall) report.failures.push(label + ' no paintable exterior wall in the exposed canvas');
        }
        for (const tab of [...tabs, 'Colour wheel']) {
          if (tab === 'Colour wheel') {
            await press('Exterior');
            await press('Surface colours');
          } else await press(tab);
          // Reset the tab rail to its leading edge for the initial Exterior view.
          if (tab === 'Exterior') await sheet.locator('.config-tabs').evaluate((el) => { el.scrollLeft = 0; });
          const row = { viewport, snap, tab, ...await app.evaluate(measure) };
          report.layouts.push(row);
          guard(row);
          save();
          console.log(label, snap, tab, row.pickerHeight + 'px', (row.canvasVisibleFraction * 100).toFixed(1) + '% canvas');
          if (captureImages) {
            await shot(label + '-' + tab.toLowerCase().replaceAll(' ', '-') + '-' + snap);
          }
        }
      }
    }

    if (sizes.some(([width, height]) => width === 390 && height === 844)) {
      await page.setViewportSize({ width: 390, height: 844 });
      await press('Packages');
      await press('Exterior');
      await grip.press('Home');
      await grip.press('ArrowUp');
      await frame();
      const touch = (type, points = [], timestamp = Date.now() / 1000) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points, timestamp });
      const atSnap = (name) => app.waitForFunction((name) =>
        document.querySelector('.design-grip')?.getAttribute('aria-valuetext') === name, name);
      const canvasPoint = { x: 195, y: 180 };
      assert.equal(await app.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, canvasPoint), 'CANVAS', 'model tap lands on canvas');
      const tapStart = Date.now() / 1000;
      await touch('touchStart', [canvasPoint], tapStart);
      await touch('touchEnd', [], tapStart + .075);
      await atSnap('Peek');
      report.interactions.push('Tap on the model collapses half to peek');
      const peek = { viewport: [390, 844], snap: 'peek', tab: 'Exterior', ...await app.evaluate(measure) };
      report.layouts.push(peek);
      guard(peek);
      const box = await grip.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      if (!args.includes('--no-shots')) { await frame(); await shot('drag-1-peek'); }
      await touch('touchStart', [{ x, y }]);
      await touch('touchMove', [{ x, y: y - 170 }]);
      if (!args.includes('--no-shots')) { await frame(); await shot('drag-2-between-snaps'); }
      await page.waitForTimeout(120);
      await touch('touchEnd');
      await atSnap('Half');
      if (!args.includes('--no-shots')) { await frame(); await shot('drag-3-half'); }
      const half = await grip.boundingBox();
      const yy = half.y + half.height / 2;
      const flickStart = Date.now() / 1000;
      await touch('touchStart', [{ x, y: yy }], flickStart);
      await touch('touchMove', [{ x, y: yy - 15 }], flickStart + .025);
      await touch('touchMove', [{ x, y: yy - 55 }], flickStart + .045);
      await touch('touchEnd', [], flickStart + .06);
      await atSnap('Full');
      if (!args.includes('--no-shots')) { await frame(); await shot('drag-4-full'); }
      report.interactions.push('Touch drag snaps to half and a short flick advances to full');
      await press('Surface colours');
      const wheel = await sheet.getByRole('slider', { name: 'Hue and chroma' }).boundingBox();
      const wheelPoint = (dx, dy) => ({ x: wheel.x + dx * wheel.width, y: wheel.y + dy * wheel.height });
      const colour = () => app.evaluate(() => window.engine.surfaceColors.siding?.hex);
      const original = await colour();
      await touch('touchStart', [wheelPoint(.5, .1)]);
      await touch('touchMove', [wheelPoint(.8, .7)]);
      await touch('touchEnd');
      await app.waitForFunction((before) => window.engine.surfaceColors.siding?.hex !== before, original);
      const applied = await colour();
      assert.notEqual(applied, original);
      await button('Undo colour', sheet).click();
      assert.equal(await colour(), original);
      await button('Redo colour', sheet).click();
      assert.equal(await colour(), applied);
      await button('Undo colour', sheet).click();
      report.interactions.push('Touch drag on the wheel commits a colour and Undo and Redo restore both states');
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
      assert.equal(await app.evaluate(() => Boolean(window.engine.camera.view?.enabled)), false, 'closing restores the exterior framing');
      await open();
      assert.equal(await grip.getAttribute('aria-valuetext'), 'Full');
      await press('Close design');
      await sheet.waitFor({ state: 'hidden' });
      report.interactions.push('Escape closes the sheet and reopening restores the previous height');
    } else {
      await press('Close design');
      await sheet.waitFor({ state: 'hidden' });
    }

    if (!phone) {
      const aspen = new URL(app.url());
      aspen.hash = '';
      aspen.searchParams.set('home', 'aspen');
      aspen.searchParams.set('view', '_');
      await app.goto(aspen.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await app.waitForFunction(() => document.body.dataset.ready === '1' && window.qaFrame?.home === 'aspen', null, { timeout: 180000, polling: 250 });
      await app.locator('.loading').waitFor({ state: 'hidden', timeout: 90000 });
      await app.evaluate(() => { window.engine.renderPaused = true; });
      await click(app.getByRole('radio', { name: 'Plan', exact: true }));
      await app.waitForFunction(() => window.engine.nav.mode === 'plan');
      await frame();
      await click(button('More home tools'));
      assert.equal(await app.getByLabel('Orthographic views').count(), 0);
      const levels = app.getByLabel('Live plan level');
      const levelIds = await levels.locator('option').evaluateAll((options) => options.map((option) => option.value));
      assert.ok(levelIds.length > 1, 'Aspen exposes multiple live Plan levels');
      for (const level of levelIds) {
        if (!await levels.isVisible()) await click(button('More home tools'));
        await levels.selectOption(level);
        assert.equal(await app.evaluate(() => window.engine.planLevelId), level);
        await button('Room labels').click();
        await frame();
        const labels = await app.locator('.plan-label:visible b').allTextContents();
        assert.ok(labels.length, 'Plan should show room labels on ' + level);
        if (!args.includes('--no-shots')) await shot('plan-' + level);
        report.interactions.push({ planLevel: level, roomLabels: labels });
      }
    }
    assert.deepEqual(viewer.missing, [], 'offline build is missing assets');
    assert.deepEqual(viewer.log.filter((line) => /^\[(?:page)?error]/.test(line)), [], 'browser reported errors');
  } finally { await viewer.close(); }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  try {
    const filter = option('viewport', '');
    const sizes = filter ? viewports.filter((size) => size.join('x') === filter) : viewports;
    assert.ok(sizes.length, 'Unknown viewport ' + filter);
    for (const group of [sizes.filter(([w, h]) => w < h), sizes.filter(([w, h]) => w > h && w < 1000), sizes.filter(([w]) => w >= 1000)]) {
      if (group.length) await capture(group[0][0] < 1000, group);
    }
    assert.deepEqual(report.failures, []);
  } catch (error) {
    report.failures.push(error.message);
    process.exitCode = 1;
    console.error(error);
  } finally { save(); }
})();
