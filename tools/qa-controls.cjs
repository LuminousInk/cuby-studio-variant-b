// xvfb-run -a node tools/qa-controls.cjs /tmp/cuby-dist/build /tmp/cuby-shots/controls [--phone] [--verify]
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { openViewer, settleViewer } = require('./view-harness.cjs');

async function run(dist, out, phone, verify) {
  await fs.mkdir(out, { recursive: true });
  const viewer = await openViewer({
    dist, phone, view: 'hero', q: 'low', deviceScaleFactor: 1, width: 960, height: 650, renderGapMs: 600,
  });
  const { context, page, log } = viewer;
  try {
    await context.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1'
      ? route.continue() : route.abort('blockedbyclient'));
    await viewer.navigate();
    if (!page.frames().some((frame) => frame.url().startsWith(viewer.origin))) {
      await page.waitForEvent('framenavigated', {
        predicate: (frame) => frame.url().startsWith(viewer.origin), timeout: 30_000,
      });
    }
    const app = await viewer.app();
    await app.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 140_000, polling: 250 });
    await app.evaluate(async () => {
      engine.renderPaused = true;
      await engine.whenSettled();
      window.unthrottleQa();
    });

    const results = { phone, checkpoints: {}, log };
    const verifyHint = async (mode, text) => {
      const hint = app.locator('.gesture-hint:not([inert])');
      if (phone) {
        const input = await context.newCDPSession(page);
        await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 4, y: 80 }] });
        await input.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await input.detach();
      } else {
        await page.mouse.move(4, 80);
        await page.mouse.move(5, 80);
      }
      await hint.waitFor();
      assert.match(await hint.textContent(), text);
      await viewer.takeScreenshot(app, path.join(out, mode + '-hint.png'));
      await hint.getByRole('button', { name: 'Got it' }).click();
      await hint.waitFor({ state: 'detached' });
      results[mode + 'HintDismissed'] = true;
    };
    const advance = (frames) => app.evaluate((frames) => {
      for (let i = 0; i < frames; i++) engine.nav.update(1 / 60);
    }, frames);
    const enterWalk = () => app.evaluate(() =>
      engine.nav.jumpTo(engine.spec.views.find((view) => view.mode === 'walk'), { immediate: true }));
    const capture = async (name) => {
      const pose = await app.evaluate(() => ({
        mode: engine.nav.mode, position: engine.camera.position.toArray(),
        rotation: engine.camera.quaternion.toArray(), fov: engine.camera.fov, zoom: engine.camera.zoom,
      }));
      const frame = await settleViewer(app, { frames: 0, maxSettleFrames: 2 });
      results.checkpoints[name] = { pose, calls: frame.calls, triangles: frame.triangles, renderMs: frame.ms };
      await viewer.takeScreenshot(app, path.join(out, name + '.png'));
    };

    await capture('01-opening');
    if (verify) await verifyHint('orbit', phone ? /Slide with two fingers/ : /Right-drag/);
    if (!phone) {
      const canvas = app.locator('canvas.stage');
      const box = await canvas.boundingBox();
      const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
      const drag = async (button, dx, dy) => {
        await page.mouse.move(x, y);
        await page.mouse.down({ button });
        await page.mouse.move(x + dx, y + dy, { steps: 6 });
        await page.mouse.up({ button });
      };
      await drag('left', 90, -30);
      await advance(60);
      await drag('right', 24, 12);
      await advance(60);
      await page.mouse.move(x + 65, y - 25);
      // Dispatch through the canvas so the same path can emulate a trackpad pinch.
      await canvas.dispatchEvent('wheel', { deltaY: -24, clientX: x + 65, clientY: y - 25, bubbles: true, cancelable: true });
      await canvas.dispatchEvent('wheel', { deltaY: -11, clientX: x + 65, clientY: y - 25, ctrlKey: true, bubbles: true, cancelable: true });
      await advance(90);
      await capture('02-orbit');

      await enterWalk();
      await capture('03-walk-start');
      if (verify) await verifyHint('walk', /Shift to run/);
      await drag('left', 62, 14);
      await advance(45);
      await page.keyboard.down('w');
      await advance(24);
      await page.keyboard.down('Shift');
      await advance(12);
      await page.keyboard.up('Shift');
      await page.keyboard.up('w');
      await page.keyboard.down('q');
      await advance(10);
      await page.keyboard.up('q');
      await capture('04-walk');
      if (verify) {
        const position = () => app.evaluate(() => engine.nav.position.toArray());
        const start = await position();
        await page.keyboard.down('Shift');
        await page.keyboard.down('w');
        await advance(6);
        await page.keyboard.up('w');
        await page.keyboard.up('Shift');
        const end = await position();
        const travel = Math.hypot(end[0] - start[0], end[2] - start[2]);
        assert.ok(Math.abs(travel - 0.32) < 0.01, `Shift held before W travelled ${travel} m`);
        results.shiftBeforeForwardMetres = travel;
      }
    } else if (verify) {
      await enterWalk();
      await settleViewer(app, { frames: 0, maxSettleFrames: 2 });
      await verifyHint('walk', /Tap the floor to walk/);
    }
    if (verify) {
      results.viewerModes = await app.evaluate(() => {
        engine.setMode('plan', true);
        const plan = engine.nav.mode === 'plan' && !engine.home.roofs.visible && engine.renderer.localClippingEnabled;
        engine.flyToRoom(engine.home.rooms[0], true);
        const room = engine.nav.mode === 'walk' && engine.home.roofs.visible;
        engine.setMode('orbit', true);
        engine.setWallView('cutaway');
        const cutaway = engine.cutaway.group.visible && !engine.home.roofs.visible;
        engine.setWallView('up');
        const started = engine.startTour();
        engine.toggleTourPause();
        engine.skipTour();
        engine.stopTour();
        const tour = started && engine.nav.mode === 'orbit' && engine.home.roofs.visible;
        return { plan, room, cutaway, tour };
      });
      assert.deepEqual(results.viewerModes, { plan: true, room: true, cutaway: true, tour: true });
    }
    assert.ok(!log.some((line) => /^\[(error|pageerror)\]/.test(line)), log.join('\n'));
    await fs.writeFile(path.join(out, 'path.json'), JSON.stringify(results, null, 2) + '\n');
  } finally {
    await viewer.close();
  }
}

const [dist, out, ...flags] = process.argv.slice(2);
if (!dist || !out) throw new Error('Provide the build path and output directory');
run(path.resolve(dist), path.resolve(out), flags.includes('--phone'), flags.includes('--verify')).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
