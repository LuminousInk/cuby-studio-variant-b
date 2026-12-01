// xvfb-run -a -s '-screen 0 1600x1000x24' node tools/qa-journey.cjs --dist /tmp/cuby-dist/build --out /tmp/cuby-shots/run [--phone]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openViewer } = require('./view-harness.cjs');
const catalog = require('../live/src/ui/presentationCatalog.json');

const homes = ['woodland-modern', 'aspen', 'modern-farmhouse', 'la-rebuild', 'desert-694', 'desert-1118'];
const argv = process.argv.slice(2);
const flag = (name) => argv.includes('--' + name);
const option = (name, fallback) => flag(name) ? argv[argv.indexOf('--' + name) + 1] : fallback;
const phone = flag('phone');
const dist = path.resolve(option('dist', 'live/dist'));
const out = path.resolve(option('out', '/tmp/cuby-shots/qa-journey/' + (phone ? 'phone' : 'desktop')));
const timeout = Number(option('step-timeout', '25000'));
const sceneTimeout = 140_000;
const full = !flag('switches-only');
const startScene = flag('start-scene');
const landscapeOnly = flag('landscape-only');
const landingOnly = flag('landing-only');
const measureSwitches = !landscapeOnly && !flag('skip-switches');
const runHomes = option('home', '').split(',').filter(Boolean);
const downloadTimeout = 100_000;
const shotTimeout = Number(option('shot-timeout', '30000'));
const captureShots = !flag('no-shots');
// Optional diagnostic cadence for CPU-bound software rasterizers. Measurements
// from such runs are not equivalent to the default continuous rendering.
const renderGapMs = Number(option('render-gap-ms', '0'));
const [width, height] = option('viewport', '1600x1000').split('x').map(Number);

async function run() {
  fs.mkdirSync(out, { recursive: true });
  const viewer = await openViewer({
    dist, phone, view: startScene ? '_' : undefined, q: phone ? 'low' : 'medium',
    width, height, renderGapMs, collectFrames: true,
    qs: flag('lightmaps-off') ? 'lightmaps=off' : '',
  });
  const { page, context, origin, log, missing } = viewer;
  const results = { finished: false, phone, startScene, renderGapMs, tier: phone ? 'low' : 'medium', steps: [], events: [], memory: [], log, missing };
  const persist = () => {
    results.consoleErrors = log.filter((line) => line.startsWith('[error]')).length;
    results.pageErrors = log.filter((line) => line.startsWith('[pageerror]')).length;
    fs.writeFileSync(path.join(out, 'journey.json'), JSON.stringify(results, null, 2));
  };

  try {
    await page.addInitScript((origin) => {
      if (location.origin !== origin) return;
      const entries = window.qaEvents = [];
      const record = (type, data) => entries.push({ type, ms: Math.round(performance.now()), ...data });
      document.addEventListener('securitypolicyviolation', (e) =>
        record('csp', { directive: e.effectiveDirective, blocked: e.blockedURI }));
      window.addEventListener('unhandledrejection', (e) => record('rejection', { reason: String(e.reason) }));
      document.addEventListener('webglcontextlost', (e) =>
        record('webglcontextlost', { canvas: e.target.className, status: e.statusMessage }), true);
      document.addEventListener('webglcontextrestored', (e) =>
        record('webglcontextrestored', { canvas: e.target.className }), true);
      if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
        new PerformanceObserver((list) => list.getEntries().forEach(({ startTime, duration }) =>
          record('longtask', { start: Math.round(startTime), duration: Math.round(duration) })))
          .observe({ type: 'longtask', buffered: true });
      }
    }, origin);
    page.on('crash', () => { results.events.push({ type: 'pagecrash' }); persist(); });
    if (phone && landscapeOnly) await page.setViewportSize({ width: 844, height: 390 });
    await viewer.navigate();
    if (!page.frames().some((frame) => frame.url().startsWith(origin))) {
      await page.waitForEvent('framenavigated', { predicate: (frame) => frame.url().startsWith(origin), timeout });
    }
    const app = await viewer.app();
    const input = await context.newCDPSession(page);
    const button = (name, scope = app) => scope.getByRole('button', { name, exact: true });
    const click = async (locator, options = {}) => {
      if (!renderGapMs) return phone ? locator.tap({ timeout, ...options }) : locator.click({ timeout, ...options });
      // Resolve a visible hit target before dispatching a real pointer gesture.
      // This avoids Playwright waiting on additional compositor frames.
      const paused = await app.evaluate(() => {
        const engine = window.engine;
        if (!engine || engine.capturing || engine.photo) return false;
        if (engine.renderPaused) return false;
        engine.renderPaused = true;
        return true;
      });
      try {
        const point = await locator.evaluate((target, position) => {
          if (!position) target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
          const box = target.getBoundingClientRect();
          const x = box.left + (position?.x ?? box.width / 2);
          const y = box.top + (position?.y ?? box.height / 2);
          if (target.matches(':disabled,[aria-disabled="true"]') || !target.contains(document.elementFromPoint(x, y))) return null;
          return [x, y];
        }, options.position, { timeout });
        assert.ok(point, 'The control is disabled or covered at its pointer target');
        await drag([point]);
      } finally {
        if (paused) await app.evaluate(() => {
          const covered = document.querySelector('.landing:not([inert]), .collection:not([inert]), .presentation[open]');
          if (!covered && window.engine?.canvas.clientWidth) window.engine.renderPaused = false;
        });
      }
    };
    const press = (name, scope) => click(button(name, scope));
    const visible = (locator, ms = timeout) => locator.waitFor({ state: 'visible', timeout: ms });
    const hidden = (locator, ms = timeout) => locator.waitFor({ state: 'hidden', timeout: ms });
    const wait = async (fn, value, ms = timeout) => {
      const handle = await app.waitForFunction(fn, value, { timeout: ms, polling: 100 });
      await handle.dispose();
    };
    const currentHome = () => app.evaluate(() => window.engine?.spec?.id);
    const scene = (id) => wait((id) => document.body.dataset.ready === '1' && window.engine?.spec?.id === id
      && window.qaFrame?.home === id && !document.querySelector('.viewer-ui')?.inert, id, sceneTimeout);
    const mode = (id) => wait((id) => window.engine?.nav.mode === id, id);
    const performanceSnapshot = () => app.evaluate(() => {
      const e = window.engine;
      const info = e.renderer.info;
      return { home: e.spec.id, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
        geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs.length,
        calls: window.qaFrame.calls, triangles: window.qaFrame.triangles, canvas: [e.canvas.width, e.canvas.height] };
    });
    const drainEvents = async (step) => {
      const events = await app.evaluate(() => window.qaEvents?.splice(0) ?? []).catch(() => []);
      results.events.push(...events.map((event) => ({ step, ...event })));
    };
    const step = async (name, action) => {
      const label = String(results.steps.length + 1).padStart(3, '0') + '-' + name;
      const row = { name, started: new Date().toISOString() };
      results.steps.push(row);
      persist();
      const start = Date.now();
      try {
        await action();
        row.ok = true;
      } catch (error) {
        row.ok = false;
        row.error = String(error).split('\n').slice(0, 9).join('\n');
      }
      row.actionMs = Date.now() - start;
      persist();
      if (captureShots) {
        try {
          const file = label + '.jpg';
          await viewer.takeScreenshot(app, path.join(out, file), shotTimeout);
          row.screenshot = file;
        } catch (error) {
          row.screenshotError = String(error).split('\n')[0];
        }
      }
      await drainEvents(label);
      persist();
      process.stdout.write(`${row.ok ? 'OK' : 'FAIL'} ${label} ${row.actionMs}ms ${row.error?.split('\n')[0] ?? ''}\n`);
      return row.ok;
    };
    async function drag(points) {
      if (phone) {
        for (const [i, [x, y]] of points.entries()) {
          await input.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] });
        }
        await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(...points[0]);
        await page.mouse.down();
        try { for (const point of points.slice(1)) await page.mouse.move(...point); }
        finally { await page.mouse.up(); }
      }
    }
    async function download(name, trigger, verify) {
      const downloaded = page.waitForEvent('download', { timeout: downloadTimeout });
      // Start listening before pressing the button, including for immediate local exports.
      const unavailable = app.locator('.toast').filter({ hasText: /could not|saving is not available/i })
        .waitFor({ state: 'visible', timeout: downloadTimeout }).then(() => {
          throw new Error('The app reported that saving failed');
        });
      const [file] = await Promise.all([Promise.race([downloaded, unavailable]), trigger()]);
      const saved = path.join(out, path.basename(name));
      await file.saveAs(saved);
      verify?.(fs.readFileSync(saved));
      return saved;
    }
    const useTool = async (name) => {
      if (!await button(name).isVisible() && await button('More home tools').isVisible()) await press('More home tools');
      await press(name);
    };
    const choose = (name) => click(app.getByRole('radio', { name, exact: true }));
    const chip = (mode) => {
      const buttons = app.locator('.view-scroll button');
      return mode === 'orbit' ? buttons.last() : buttons.first();
    };
    const keepOpen = async (label) => {
      const control = button(label);
      if (await control.isVisible()) await click(control);
    };
    const closePanels = async () => {
      for (const name of ['Exit guided tour', 'Close photo panel', 'Close editor', 'Close gallery', 'Close photo tour',
        'Close collection', 'Close design', 'Close home tools']) await keepOpen(name);
      if (await app.locator('#time-panel').isVisible()) await press('Time of day');
      await keepOpen('Done');
    };
    const snapshot = async (switchIndex) => {
      const raw = await performanceSnapshot();
      results.memory.push({ switch: switchIndex, ...raw });
    };
    if (startScene) {
      await step('initial-scene', async () => { await scene(homes[0]); await snapshot(0); });
    } else {
      const landing = app.locator('.landing-action');
      await step('landing', () => visible(landing));
      const names = [await landing.getAttribute('aria-label')];
      for (let i = 1; i <= homes.length; i++) {
        await step('landing-browse-' + i, async () => {
          const prior = await landing.getAttribute('aria-label');
          if (phone) {
            const box = await landing.boundingBox();
            const y = box.y + box.height * 0.48;
            await drag([0.78, 0.64, 0.41, 0.2].map((x) => [box.x + box.width * x, y]));
          } else await landing.press('ArrowRight', { timeout });
          await wait(({ prior, id }) => document.querySelector('.landing-action')?.getAttribute('aria-label') !== prior
            && [...document.querySelectorAll('.landing-shot img')].some((img) => img.src.endsWith('/' + id + '.webp')
              && img.complete && img.naturalWidth > 0 && Number(getComputedStyle(img.closest('.landing-frames')).opacity) > 0.98),
          { prior, id: homes[i % homes.length] });
          names.push(await landing.getAttribute('aria-label'));
        });
      }
      assert.equal(new Set(names).size, homes.length);
      assert.equal(names.at(-1), names[0]);
      if (landingOnly) {
        results.finished = true;
        return;
      }
      await step('landing-explore', async () => { await click(landing); await scene(homes[0]); await snapshot(0); });
    }

    for (let i = 1; measureSwitches && i <= homes.length; i++) {
      const next = homes[i % homes.length];
      await step('switch-' + i + '-' + next, async () => {
        await press('Next home');
        await scene(next);
        await snapshot(i);
      });
    }

    if (measureSwitches && (full || flag('history-check'))) {
      await step('browser-back-between-homes', async () => {
        await app.evaluate(() => history.back());
        await scene(homes.at(-1));
      });
      await step('browser-forward-between-homes', async () => {
        await app.evaluate(() => history.forward());
        await scene(homes[0]);
      });
    }

    if (phone && (full || landscapeOnly)) {
      await page.setViewportSize({ width: 844, height: 390 });
      await step('phone-landscape-dock', async () => {
        const lines = await app.getByRole('radio', { name: 'Walk in', exact: true }).locator('span:not(.selection)').evaluate((label) => {
          const range = new Range();
          range.selectNodeContents(label);
          return range.getClientRects().length;
        });
        assert.equal(lines, 1, 'Walk in wraps in the landscape dock');
      });
      await step('phone-landscape-time', async () => {
        await press('Time of day');
        await press('Night');
        await wait(() => new DOMMatrix(getComputedStyle(document.querySelector('#time-panel')).transform).m42 < 1);
        const bounds = await app.evaluate(() => ({
          top: document.querySelector('.top').getBoundingClientRect().bottom,
          panel: document.querySelector('#time-panel').getBoundingClientRect().top,
        }));
        assert.ok(bounds.panel >= bounds.top, 'Time panel covers the header');
      });
      await step('phone-landscape-design', async () => {
        await closePanels();
        await press('Design');
        const box = await button('Close design').boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= 390);
      });
      await step('phone-landscape-editor', async () => {
        await closePanels();
        await useTool('Edit floor plan');
        await visible(app.locator('.plan-viewport'));
        const box = await button('Close editor').boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= 390);
        if (!landscapeOnly) await press('Close editor');
      });
      if (!landscapeOnly) await page.setViewportSize({ width: 390, height: 844 });
    }
    if (!full || landscapeOnly) {
      results.finished = true;
      return;
    }
    const edit = app.locator('.editor');
    const drawer = app.locator('.configurator');
    const stage = app.locator('canvas.stage');
    const inactive = (scope) => scope.locator('button[aria-pressed="false"]').first();
    const changeExterior = async (section, group) => {
      await press(section, app.getByRole('group', { name: 'Exterior finish area' }));
      const choice = inactive(group ? app.getByRole('group', { name: group, exact: true }) : app.locator('.exterior-materials'));
      await click(choice);
    };
    const addChair = async () => {
      await press('Edit interior');
      await app.getByRole('searchbox', { name: 'Search furniture' }).fill('armchair', { timeout });
      const tile = app.locator('.catalog-tile').first();
      await visible(tile);
      await click(tile);
      await visible(app.locator('.buy-armed'));
      await placeFurniture();
    };
    const furniture = () => app.evaluate(() => window.engine.spec.furniture.map(({ id, x, z, rot, p }) => ({ id, x, z, rot, p })));
    const furnitureChanged = (before) => wait((before) =>
      JSON.stringify(window.engine.spec.furniture.map(({ id, x, z, rot, p }) => ({ id, x, z, rot, p }))) !== before, before);
    const placeFurniture = async () => {
      const box = await stage.boundingBox();
      const before = JSON.stringify(await furniture());
      const points = await app.evaluate(() => {
        const e = window.engine;
        return e.home.rooms.filter((room) => room.level === e.planLevelId).flatMap((room) => {
          const [x, z] = room.center;
          return [[x, z], ...room.poly.map(([a, b]) => [x * .65 + a * .35, z * .65 + b * .35])]
            .flatMap(([x, z]) => {
              const p = e.project({ x, y: room.floorY + .02, z });
              return p ? [[.5 + p.x * .5, .5 - p.y * .5]] : [];
            });
        });
      });
      // Project actual floors to viewport coordinates, then place using pointer input.
      for (const [x, y] of points.slice(0, 24)) {
        const position = { x: box.width * x, y: box.height * y };
        const hitStage = await app.evaluate(([x, y]) => document.elementFromPoint(x, y)?.matches('canvas.stage'),
          [box.x + position.x, box.y + position.y]);
        if (!hitStage) continue;
        await click(stage, { position });
        if (!await app.locator('.buy-armed').isVisible()) break;
      }
      await hidden(app.locator('.buy-armed'), 7000);
      await furnitureChanged(before);
    };
    const pickStyle = () => click(inactive(app.locator('.style-card-list')));
    const openPackages = async () => {
      await press('Design');
      await press('Style', drawer);
      await visible(app.locator('.style-card-list'));
    };
    for (const id of runHomes.length ? runHomes : homes) {
      const at = (name, action) => step(id + '-' + name, action);
      await at('collection', async () => {
        await closePanels();
        await press('All homes');
        const collection = app.locator('#collection');
        await visible(collection);
        const all = button('All', collection);
        if (await all.isVisible()) await click(all);
        await click(collection.locator('.home-card').nth(homes.indexOf(id)));
        await scene(id);
      });
      await at('exterior', async () => { await choose('Exterior'); await mode('orbit'); await click(chip('orbit')); });
      await at('walk', async () => { await choose('Walk in'); await mode('walk'); await click(chip('walk')); });
      await at('plan', async () => { await choose('Plan'); await mode('plan'); });
      await at('design-primary', async () => {
        await choose('Exterior');
        await mode('orbit');
        await press('Design');
        await press('Exterior', drawer);
        await click(inactive(app.locator('.exterior-materials')));
      });
      await at('design-secondary', () => changeExterior('Secondary style'));
      await at('design-roof', () => changeExterior('Roof', 'Roof'));
      await at('design-trim', () => changeExterior('Trim/Frames', 'Trim & posts'));
      await at('design-accent', () => changeExterior('Accent', 'Entry door'));
      await at('eyedropper', async () => {
        await press('Primary style');
        await press('Eyedropper');
        const box = await stage.boundingBox();
        for (const [x, y] of [[.48, .45], [.42, .5], [.56, .45], [.37, .55], [.58, .57]]) {
          const point = [box.x + box.width * x, Math.max(0, box.y) + box.height * y * (phone ? .75 : 1)];
          if (!await app.evaluate(([x, y]) => document.elementFromPoint(x, y)?.matches('canvas.stage'), point)) continue;
          await drag([point]);
          if ((await app.locator('.exterior-announcement').textContent()).includes('picked')) break;
        }
        assert.match(await app.locator('.exterior-announcement').textContent(), /picked/i);
        await press('Paint', app.getByRole('group', { name: 'Wall tools' }));
      });
      let paintedRoom;
      await at('textured-walls', async () => {
        await press('Walls', drawer);
        paintedRoom = await app.getByLabel('Room', { exact: true }).inputValue();
        const finish = app.getByLabel('Default finish');
        await finish.selectOption({ label: 'Grasscloth' }, { timeout });
        await finish.selectOption({ label: 'Fluted walnut' }, { timeout });
        await press('Close design');
        await choose('Walk in');
        await mode('walk');
      });
      await at('interior-style', async () => {
        const before = await app.evaluate(() => window.engine.spec.finishes.interior);
        await openPackages();
        await pickStyle();
        await wait((before) => window.engine.spec.finishes.interior !== before, before, sceneTimeout);
        await press('Close design');
      });
      await at('time-night', async () => { await closePanels(); await press('Time of day'); await press('Night'); });
      await at('time-day', async () => {
        await press('Midday');
        await app.getByRole('slider', { name: 'Time of day' }).press('ArrowRight', { timeout });
        await press('Time of day');
      });
      await at('guided-tour', async () => {
        await press('Play guided tour');
        await visible(app.getByRole('region', { name: 'Guided tour' }));
        await press('Pause', app.locator('.tour-card'));
        await press('Skip', app.locator('.tour-card'));
      });
      await at('guided-tour-exit', () => press('Exit guided tour'));
      await at('photo-render', async () => {
        await useTool('Ray-traced photo');
        await app.getByLabel('Resolution').selectOption({ index: 0 }, { timeout });
        await press('Render shot');
        await wait(() => Number(document.querySelector('.photo-meter')?.value) >= 1 || !!document.querySelector('.photo-review'),
          null, sceneTimeout);
      });
      await at('photo-save', async () => {
        const name = await button('Save PNG').isVisible() ? 'Save PNG' : 'Save preview';
        await download(id + '.png', () => press(name), (buf) => assert.equal(buf.toString('hex', 0, 8), '89504e470d0a1a0a'));
        await press('Close photo panel');
      });
      await at('brochure', async () => {
        await closePanels();
        await download(id + '.pdf', () => useTool('Download the brochure'),
          (buf) => assert.equal(buf.toString('ascii', 0, 5), '%PDF-'));
      });
      await at('gallery-filter', async () => {
        await useTool('Render gallery');
        await press('Exteriors', app.locator('.presentation'));
        await app.getByLabel('Filter by home').selectOption(id, { timeout });
        assert.equal(await app.locator('[data-shot]').count(), 1);
      });
      await at('gallery-zoom', async () => {
        await click(app.locator('[data-shot]').first());
        await visible(app.locator('.presentation-zoom-surface[aria-busy="false"]'));
        await press('Zoom in');
        assert.match(await button('Fit image').textContent(), /150%/);
      });
      if (catalog[id]?.stops.length > 1) {
        await at('360-tour', async () => {
          await press('360° tour');
          await visible(app.locator('.presentation-panorama[data-status="ready"]'), sceneTimeout);
          const pano = app.locator('.presentation-sphere');
          const hotspot = app.locator('.presentation-hotspot');
          for (let i = 0; i < 48 && !await hotspot.isVisible(); i++) await pano.press('ArrowRight', { timeout });
          await click(hotspot);
          await visible(app.locator('.presentation-panorama[data-status="ready"]'), sceneTimeout);
        });
        await at('360-explore', async () => { await press('Explore in 3D'); await scene(id); await mode('walk'); });
      }
      await at('build-cutaway', async () => {
        await closePanels();
        await choose('Exterior');
        await mode('orbit');
        await press('Cutaway');
        await press('Walls down');
        await press('Cutaway');
      });
      await at('buy-place', addChair);
      await at('buy-move', async () => { await press('Move furniture'); await placeFurniture(); });
      await at('buy-rotate', async () => {
        const before = JSON.stringify(await furniture());
        await press('Rotate right 45 degrees');
        await furnitureChanged(before);
      });
      await at('buy-recolour', async () => {
        const before = JSON.stringify(await furniture());
        await click(inactive(app.locator('.buy-swatches').first()));
        await furnitureChanged(before);
      });
      for (const label of ['Undo', 'Redo']) {
        await at('buy-' + label.toLowerCase(), async () => {
          const before = JSON.stringify(await furniture());
          await press(label + ' furniture edit');
          await furnitureChanged(before);
        });
      }
      await at('buy-delete', async () => {
        const before = (await furniture()).length;
        await press('Delete furniture');
        await wait((before) => window.engine.spec.furniture.length === before - 1, before);
        await press('Undo furniture edit');
        await wait((before) => window.engine.spec.furniture.length === before, before);
        await press('Done', app.locator('.buy-tray'));
      });
      if (id === 'la-rebuild') {
        for (const label of ['Keep edits', 'Discard edits']) {
          await at(label.toLowerCase().replace(' ', '-'), async () => {
            await addChair();
            await press('Done', app.locator('.buy-tray'));
            const before = (await furniture()).at(-1).id;
            await openPackages();
            await pickStyle();
            await press(label);
            await wait(({ before, keep }) => window.engine.spec.furniture.some(({ id }) => id === before) === keep,
              { before, keep: label === 'Keep edits' }, sceneTimeout);
            await press('Close design');
          });
        }
      }
      let shared;
      await at('save-and-share', async () => {
        await closePanels();
        await press('Design');
        await press('Review', drawer);
        await press('Save', drawer);
        await press('Share', drawer);
        shared = await app.getByRole('textbox', { name: 'Configuration link' }).inputValue();
        assert.ok(new URL(shared).hash.includes('cuby-' + id));
      });
      await at('share-reload', async () => {
        assert.ok(shared, 'Expected a saved share link');
        await drainEvents('before-share-navigation');
        await app.goto('about:blank', { waitUntil: 'commit', timeout: timeout });
        await app.goto(shared, { waitUntil: 'domcontentloaded', timeout: sceneTimeout });
        await scene(id);
        await press('Design');
        await press('Walls', drawer);
        assert.ok(paintedRoom, 'Expected an edited room finish');
        await app.getByLabel('Room', { exact: true }).selectOption(paintedRoom, { timeout });
        assert.equal(await app.getByLabel('Default finish').locator('option:checked').textContent(), 'Fluted walnut');
        await press('Review', app.locator('.config-footer'));
        await press('Restore saved configuration');
        await visible(app.getByText('Saved configuration restored.', { exact: true }));
        await press('Close design');
      });
      await at('plan-edit', async () => {
        await closePanels();
        await useTool('Edit floor plan');
        const rooms = app.getByLabel('Select room');
        await rooms.selectOption({ index: 1 }, { timeout });
        const name = edit.getByRole('textbox', { name: 'Name', exact: true });
        await name.fill('QA living room', { timeout });
        await name.press('Enter', { timeout });
        await press('Undo', edit);
        await press('Redo', edit);
        assert.match(await rooms.textContent(), /QA living room/);
      });
      let archive;
      await at('sweethome-export', async () => {
        await press('file', edit);
        archive = await download(id + '.sh3d', () => press('Export Sweet Home 3D (.sh3d)', edit),
          (buf) => assert.equal(buf.toString('hex', 0, 4), '504b0304'));
      });
      await at('sweethome-import', async () => {
        assert.ok(archive, 'Expected an exported Sweet Home 3D archive');
        await app.getByLabel('Import Sweet Home 3D').setInputFiles(archive, { timeout });
        await wait(() => document.body.dataset.ready === '1' && window.engine?.spec?.id.startsWith('my-home-')
          && !document.querySelector('.viewer-ui')?.inert, null, sceneTimeout);
        assert.notEqual(await currentHome(), id);
      });
      await at('hash-history', async () => {
        assert.ok(shared, 'Expected a saved share link');
        const imported = await currentHome();
        assert.ok(imported?.startsWith('my-home-'), 'Expected the imported home scene');
        await app.evaluate((hash) => { location.hash = hash; }, new URL(shared).hash);
        await scene(id);
        await app.evaluate(() => history.back());
        await wait((expected) => location.hash.startsWith('#cuby-' + expected + '-'), imported);
        await scene(imported);
        await app.evaluate(() => history.forward());
        await scene(id);
      });
    }
    results.finished = true;
  } finally {
    persist();
    if (!results.finished || results.steps.some((row) => !row.ok || row.screenshotError) || results.consoleErrors || results.pageErrors
      || results.events.some(({ type }) => ['csp', 'rejection', 'pagecrash', 'webglcontextlost'].includes(type))) process.exitCode = 1;
    await viewer.close();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
