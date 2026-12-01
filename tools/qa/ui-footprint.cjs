// xvfb-run -a node tools/qa/ui-footprint.cjs --dist /tmp/build --out /tmp/captures --phase before
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openViewer } = require('../view-harness.cjs');
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes('--' + name) ? args[args.indexOf('--' + name) + 1] : fallback;
const phase = option('phase', 'after');
const wheels = args.includes('--wheels') || args.includes('--wheels-only');
const benchmark = args.includes('--benchmark-only');
const chrome = !args.includes('--wheels-only') && !benchmark;
const out = path.resolve(option('out', '/tmp/cuby-shots/ui-luxury-1'), phase);
const dist = path.resolve(option('dist', 'live/dist'));
const rows = [];

function measure(excludeDesign = false) {
  const stage = document.querySelector('.stage').getBoundingClientRect();
  const clip = (a, b) => ({
    left: Math.max(a.left, b.left), right: Math.min(a.right, b.right),
    top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom),
  });
  // Measure visible panels, controls, labels and hints. Layout wrappers and
  // transparent dismiss layers have no footprint of their own.
  const selectors = '.glass, .joystick, .joystick-ghost, .room-label, button, select, input, [data-footprint]';
  const boxes = [];
  for (const node of document.querySelectorAll(selectors)) {
    if (excludeDesign && node.closest('#design-panel')) continue;
    if (getComputedStyle(node).visibility !== 'visible') continue;
    let rect = clip(node.getBoundingClientRect(), clip(stage, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }));
    for (let parent = node; parent && rect.right > rect.left && rect.bottom > rect.top; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (+style.opacity <= 0.01 || style.display === 'none') { rect.right = rect.left; break; }
      if (parent !== node && /auto|scroll|hidden|clip/.test(style.overflow)) rect = clip(rect, parent.getBoundingClientRect());
    }
    if (rect.right > rect.left && rect.bottom > rect.top) boxes.push(rect);
  }
  const edges = [...new Set(boxes.flatMap(({ left, right }) => [left, right]))].sort((a, b) => a - b);
  let covered = 0;
  for (let i = 1; i < edges.length; i++) {
    const left = edges[i - 1], right = edges[i];
    const intervals = boxes.filter((box) => box.left <= left && box.right >= right).sort((a, b) => a.top - b.top);
    let end = 0;
    for (const box of intervals) {
      covered += (right - left) * Math.max(0, box.bottom - Math.max(end, box.top));
      end = Math.max(end, box.bottom);
    }
  }
  return { viewport: [innerWidth, innerHeight], coveredPx: Math.round(covered), percent: +(100 * covered / (innerWidth * innerHeight)).toFixed(3) };
}

async function capture(device, phone, width, height) {
  const viewer = await openViewer({ dist, home: 'woodland-modern', view: 'hero', q: option('quality', 'low'), graphics: option('graphics', 'swiftshader'),
    phone, width, height, deviceScaleFactor: Number(option('dpr', '1')), collectFrames: true, renderGapMs: benchmark ? 0 : 500 });
  try {
    await viewer.page.emulateMedia({ reducedMotion: 'reduce' });
    await viewer.page.setViewportSize({ width, height });
    await viewer.navigate();
    console.log(device, 'waiting for Canyon Modern');
    await viewer.page.waitForFunction(() => document.querySelector("iframe")?.src.includes("/index.html"));
    if (!viewer.page.frames().some((frame) => frame.url().startsWith(viewer.origin))) {
      await viewer.page.waitForEvent("framenavigated", { predicate: (frame) => frame.url().startsWith(viewer.origin), timeout: 30000 });
    }
    const app = await viewer.app();
    await app.waitForFunction(() => document.body.dataset.ready === '1' && window.qaFrame?.home === 'woodland-modern', null, { timeout: 240000, polling: 250 });
    await app.locator('.loading').waitFor({ state: 'hidden', timeout: 90000 });
    console.log(device, 'scene ready');
    if (benchmark) {
      const frames = await app.evaluate(async () => {
        const engine = window.engine;
        await Promise.race([engine.whenSettled(), new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Scene streaming did not settle in 90 seconds')), 90000))]);
        engine.renderPaused = true;
        const context = engine.renderer.getContext();
        engine.settleExposure();
        for (let i = 0; i < 3; i++) { engine.renderFrame(1 / 60); context.finish(); }
        return Array.from({ length: 5 }, () => {
          const start = performance.now();
          engine.renderFrame(1 / 60);
          context.finish();
          const { calls, triangles } = window.qaFrame;
          return { calls, triangles, frameMs: +(performance.now() - start).toFixed(2) };
        });
      });
      fs.writeFileSync(path.join(out, device + '-frame-performance.json'), JSON.stringify(frames, null, 2));
      console.log(device, 'render comparison samples', frames);
      return;
    }
    await app.evaluate(() => { window.engine.renderPaused = true; });
    await app.locator('.toast').waitFor({ state: 'hidden', timeout: 20000 });
    const button = (name) => app.getByRole('button', { name, exact: true, includeHidden: true });
    const click = (target) => target.evaluate((el) => el.click());
    const mode = async (name) => {
      await click(app.locator('.modes button').nth(['orbit', 'walk', 'plan'].indexOf(name)));
      await app.evaluate((name) => {
        const engine = window.engine;
        const view = engine.spec.views.find((view) => view.mode === name);
        if (view) engine.nav.jumpTo(view, { immediate: true });
        else if (engine.nav.mode !== name) engine.nav.setMode(name);
      }, name);
      await app.waitForFunction((name) => window.engine.nav.mode === name, name, { polling: 150, timeout: 30000 });
    };
    const activate = async (name) => {
      if (!await button(name).count()) {
        await click(button('More home tools'));
        if (name === 'Play guided tour') await click(button('Views'));
      }
      await click(button(name));
    };
    const shot = async (label) => {
      if (phase === 'after') {
        assert.equal(await app.locator('.view-scroll, .views, .hotspot-layer, .hotspot-card, #home-details').count(), 0);
        if (label !== 'tour' && label !== 'present') {
          assert.equal(await app.locator('.bottom > :not(.dock)').count(), 0);
          assert.equal(await app.locator('.dock button').count(), 4);
        }
      }
      await viewer.page.waitForTimeout(450);
      if (label !== 'exterior') await app.evaluate(() => window.engine.renderFrame(1 / 30));
      await app.locator('.scene-transition[data-aperture]').waitFor({ state: 'detached' });
      await app.evaluate(() => window.dispatchEvent(new Event('pointermove')));
      await app.locator('.app[data-chrome-idle]').waitFor({ state: 'detached' });
      await viewer.page.waitForTimeout(550);
      const data = await app.evaluate(measure);
      if (label === 'design') data.chromePercent = (await app.evaluate(measure, true)).percent;
      assert.deepEqual(data.viewport, [width, height]);
      const frame = await app.evaluate(() => ({ ...window.qaFrame, fps: window.engine.fps }));
      const file = path.join(out, device + '-' + label + '.png');
      await viewer.page.screenshot({ path: file, scale: 'css', timeout: 45000 });
      const earlier = rows.findIndex((row) => row.device === device && row.mode === label);
      if (earlier !== -1) rows.splice(earlier, 1);
      rows.push({ device, mode: label, ...data, frame, file: path.basename(file) });
      fs.writeFileSync(path.join(out, 'footprint.json'), JSON.stringify(rows, null, 2));
      console.log(device, label, data.percent + '%');
    };
    if (chrome) {
      await shot('exterior');
      await mode('walk');
      await shot('walk');
      await mode('plan');
      await shot('plan');
      await mode('orbit');
      await click(button('Design'));
      await app.locator('#design-panel').waitFor();
      await shot('design');
      await click(button('Close design'));
      await app.locator('#design-panel').waitFor({ state: 'hidden' });
      await activate('Present');
      await button('Exit Present').waitFor();
      await shot('present');
      await click(button('Exit Present'));

      await activate('Play guided tour');
      await app.evaluate(() => window.engine.renderFrame(1 / 30));
      await button('Exit guided tour').waitFor();
      await shot('tour');
      if (wheels) {
        await click(button('Exit guided tour'));
        await app.locator('.tour-card').waitFor({ state: 'hidden' });
      }
    }
    if (wheels) {
      const folder = path.join(out, 'wheel');
      fs.mkdirSync(folder, { recursive: true });
      const wheel = app.getByRole('slider', { name: 'Hue and chroma' });
      const material = app.getByRole('combobox', { name: 'Finish', exact: true });
      const wheelCapture = async (surface, finish) => {
        await material.selectOption(finish);
        await app.locator('.luxury-wheel[data-grain="' + finish + '"]').waitFor({ timeout: 45000 });
        await wheel.evaluate((el) => {
          const scroller = el.closest('.config-body');
          scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
        });
        await app.evaluate(() => window.engine.renderFrame(1 / 30));
        await viewer.page.screenshot({ path: path.join(folder, [device, surface, finish].join('-') + '.png'), scale: 'css', timeout: 45000 });
      };
      await mode('orbit');
      await click(button('Design'));
      await click(button('Exterior').and(app.locator('#design-panel button')));
      await click(button('Warm whites'));
      await click(button('Bone'));
      for (const finish of ['matte', 'limewash', 'venetian', 'stucco', 'stain']) await wheelCapture('exterior-siding', finish);

      if (phone) {
        await app.getByRole('checkbox', { name: 'Snap to chips' }).evaluate((el) => el.click());
        await wheel.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
        const bounds = await wheel.boundingBox();
        assert.ok(bounds.width >= 240);
        const touch = await viewer.context.newCDPSession(viewer.page);
        const colors = [];
        const frames = [];
        const saved = await app.evaluate(() => JSON.stringify(window.engine.surfaceColors));
        for (const [i, [x, y]] of [[.5, .11], [.84, .26], [.92, .72], [.25, .92]].entries()) {
          await touch.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{
            x: bounds.x + x * bounds.width, y: bounds.y + y * bounds.height,
          }] });
          await viewer.page.waitForTimeout(120);
          const next = await app.evaluate(() => {
            const engine = window.engine;
            engine.renderFrame(1 / 30);
            return { preview: engine.previewColors?.siding?.hex, version: engine.lib.m.siding.version,
              colors: JSON.stringify(engine.surfaceColors), programs: engine.renderer.info.programs.length };
          });
          frames.push(next);
          assert.equal(next.colors, saved, 'The saved state changed during a drag');
          colors.push(next.preview);
          await viewer.takeScreenshot(app, path.join(folder, 'phone-drag-' + (i + 1) + '.png'));
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        assert.equal(new Set(colors.filter(Boolean)).size, 4, 'Every drag point should preview a different colour');
        const result = () => app.evaluate(() => window.engine.surfaceColors.siding?.hex);
        await app.waitForFunction((hex) => window.engine.surfaceColors.siding?.hex === hex, colors.at(-1));
        const committed = await result();
        await click(button('Undo colour'));
        assert.notEqual(await result(), committed);
        await click(button('Redo colour'));
        assert.equal(await result(), committed);
        fs.writeFileSync(path.join(folder, 'drag.json'), JSON.stringify({ frames, committed }, null, 2));
      }
      await click(button('Close design'));
      await app.locator('#design-panel').waitFor({ state: 'hidden' });
      await mode('walk');
      await click(button('Design'));
      await click(button('Interior'));
      await click(button('Coastal'));
      await click(button('Sage'));
      for (const finish of ['matte', 'limewash', 'venetian']) await wheelCapture('interior-walls', finish);
      await app.getByRole('combobox', { name: 'Interior surface' }).selectOption('cabinetry');
      await click(button('Earth'));
      await click(button('Camel'));
      await wheelCapture('interior-cabinetry', 'stain');
    }
  } catch (error) {
    console.error(viewer.log.slice(-12), viewer.missing.slice(0, 10));
    throw error;
  } finally { await viewer.close(); }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const device = option('device', 'all');
  const existing = path.join(out, 'footprint.json');
  if (device !== 'all' && fs.existsSync(existing)) rows.push(...JSON.parse(fs.readFileSync(existing)));
  if (device !== 'desktop') await capture('phone', true, 390, 844);
  if (device !== 'phone') await capture('desktop', false, 1440, 900);
})().catch((error) => { console.error(error); process.exitCode = 1; });
