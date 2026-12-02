// xvfb-run -a -s '-screen 0 1600x1000x24' node tools/qa-journey.cjs --dist /tmp/cuby-dist/build --out /tmp/cuby-shots/run [--phone] [--headless]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openViewer } = require('./view-harness.cjs');
const catalog = require('../live/src/ui/presentationCatalog.json');

const argv = process.argv.slice(2);
const flag = (name) => argv.includes('--' + name);
const option = (name, fallback) => flag(name) ? argv[argv.indexOf('--' + name) + 1] : fallback;
const phone = flag('phone');
const homes = ['woodland-modern', 'aspen', 'modern-farmhouse', 'la-rebuild', 'desert-694', 'desert-1118']
  .filter((id) => !flag('public') || id !== 'la-rebuild');
const dist = path.resolve(option('dist', 'live/dist'));
const out = path.resolve(option('out', '/tmp/cuby-shots/qa-journey/' + (phone ? 'phone' : 'desktop')));
// Exercise the same steps in separate invocations on CPU-limited runners.
const phase = option('phase', 'all');
assert.ok(['all', 'landing', 'interactive', 'viewer', 'workspace', 'photo', 'brochure'].includes(phase), 'Invalid journey phase');
const viewerSteps = ['all', 'interactive', 'viewer'].includes(phase);
const workspaceSteps = ['all', 'interactive', 'workspace'].includes(phase);
const interactive = viewerSteps || workspaceSteps;
const timeout = Number(option('action-timeout', option('step-timeout', '25000')));
const sceneTimeout = 140_000;
const full = !flag('switches-only');
const startScene = flag('start-scene');
const landscapeOnly = flag('landscape-only');
const landingOnly = phase === 'landing' || flag('landing-only');
assert.ok(!landingOnly || !startScene, 'Landing checks require the landing entry');
const measureSwitches = !landscapeOnly && !flag('skip-switches');
const runHomes = option('home', '').split(',').filter(Boolean);
const downloadTimeout = Number(option('download-timeout', '100000'));
const shotTimeout = Number(option('shot-timeout', '30000'));
const captureShots = !flag('no-shots');
// Optional diagnostic cadence for CPU-bound software rasterizers. Measurements
// from such runs are not equivalent to the default continuous rendering.
const renderGapMs = Number(option('render-gap-ms', '0'));
const [width, height] = option('viewport', phone ? '390x844' : '1600x1000').split('x').map(Number);

async function run() {
  fs.mkdirSync(out, { recursive: true });
  const viewer = await openViewer({
    dist, phone, view: startScene ? '_' : undefined, q: option('quality', phone ? 'low' : 'medium'),
    width, height, headless: flag('headless'), renderGapMs, collectFrames: true, graphics: option('graphics', 'swiftshader'),
    deviceScaleFactor: Number(option('dpr', phone ? '2' : '1')),
    qs: flag('lightmaps-off') ? 'lightmaps=off' : '',
  });
  const { page, context, origin, log, missing } = viewer;
  const results = { finished: false, phone, phase, startScene, renderGapMs, tier: phone ? 'low' : 'medium', steps: [], events: [], memory: [], log, missing };
  const persist = () => {
    results.consoleErrors = log.filter((line) => line.startsWith('[error]')).length;
    results.pageErrors = log.filter((line) => line.startsWith('[pageerror]')).length;
    fs.writeFileSync(path.join(out, 'journey.json'), JSON.stringify(results, null, 2));
  };

  try {
    if (flag('reduced-motion')) await page.emulateMedia({ reducedMotion: 'reduce' });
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
    if (phone) await page.setViewportSize(landscapeOnly ? { width: 844, height: 390 } : { width, height });
    await viewer.navigate();
    if (!page.frames().some((frame) => frame.url().startsWith(origin))) {
      await page.waitForEvent('framenavigated', { predicate: (frame) => frame.url().startsWith(origin), timeout });
    }
    const app = await viewer.app();
    const input = await context.newCDPSession(page);
    const button = (name, scope = app) => scope.getByRole('button', { name, exact: true });
    const wakeChrome = async () => {
      if (!await app.locator('.app[data-chrome-idle]').count()) return;
      if (phone) {
        await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 2, y: 80 }] });
        await input.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      } else {
        await page.mouse.move(2, 80);
        await page.mouse.move(3, 80);
      }
      await app.locator('.app[data-chrome-idle]').waitFor({ state: 'detached', timeout });
    };
    const click = async (locator, options = {}) => {
      // Hold scene submissions while the browser resolves and hits the control.
      const paused = await app.evaluate(() => {
        const engine = window.engine;
        if (!engine || engine.capturing || engine.photo) return false;
        if (engine.renderPaused) return false;
        engine.renderPaused = true;
        return true;
      });
      try {
        await wakeChrome();
        if (!renderGapMs || await locator.evaluate((target) => !!target.closest('[aria-modal="true"]'), null, { timeout })) {
          return await (phone ? locator.tap({ timeout, ...options }) : locator.click({ timeout, ...options }));
        }
        // Resolve a visible hit target before dispatching a real pointer gesture
        // when the compositor is already running at a diagnostic cadence.
        const hitTarget = () => locator.evaluate((target, position) => {
          if (!position) target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
          const box = target.getBoundingClientRect();
          const x = box.left + (position?.x ?? box.width / 2);
          const y = box.top + (position?.y ?? box.height / 2);
          if (target.matches(':disabled,[aria-disabled="true"]') || !target.contains(document.elementFromPoint(x, y))) return null;
          return [x, y];
        }, options.position, { timeout });
        let point = await hitTarget();
        if (!point) {
          await wakeChrome();
          await page.waitForTimeout(750);
          point = await hitTarget();
        }
        assert.ok(point, `${locator} is disabled or covered at its pointer target`);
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
    const toolMenu = app.locator('#home-tools:not([inert])');
    const viewList = app.locator('#viewer-views:not([inert])');
    const useTool = async (name) => {
      if (!await toolMenu.isVisible()) await press('More home tools');
      await press(name, toolMenu);
    };
    const choose = (name) => click(app.getByRole('radio', { name, exact: true }));
    const showViews = async () => {
      if (!await viewList.isVisible()) await useTool('Views');
    };
    const namedView = (mode) => viewList.locator('button[data-view-mode="' + mode + '"]').first();
    const verifyQuietViewer = async () => {
      assert.equal(await app.locator('.bottom > :not(.dock), .view-scroll, .hotspot-layer, .hotspot-card, #home-details').count(), 0);
      assert.equal(await app.locator('.dock button').count(), 4);
      assert.equal(await button('Views').isVisible(), false);
    };
    const keepOpen = async (label) => {
      await wakeChrome();
      const control = button(label);
      if (await control.isVisible()) await click(control);
    };
    const closePanels = async () => {
      for (const name of ['Exit guided tour', 'Close photo panel', 'Close editor', 'Close gallery', 'Close photo tour',
        'Close collection', 'Close design', 'Close views', 'Close home tools']) await keepOpen(name);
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
      const landing = app.locator('.landing');
      const explore = landing.getByRole('button', { name: /^Explore / });
      const picker = landing.getByRole('navigation', { name: 'Choose a home' });
      const selected = picker.locator('[aria-current="true"]');
      const photo = (id) => wait((id) => {
        const landing = document.querySelector('.landing');
        const img = landing?.querySelector(`img[src$="/${id}-hero.webp"]`);
        return landing?.dataset.home === id && img?.complete && img.naturalWidth > 0
          && Number(getComputedStyle(img).opacity) > 0.98;
      }, id);
      const swipe = async (direction) => {
        const box = await landing.boundingBox();
        const y = box.y + box.height * 0.48;
        const stops = [0.78, 0.64, 0.41, 0.2];
        await drag(stops.map((point) => [box.x + box.width * (direction > 0 ? point : 1 - point), y]));
      };
      await step('landing', async () => {
        await visible(landing.getByRole('heading', { level: 1, name: 'Cuby Studio' }));
        await photo(homes[0]);
        assert.equal(await picker.getByRole('button').count(), homes.length);
        for (const control of [explore, ...await picker.getByRole('button').all()]) {
          const { width, height } = await control.boundingBox();
          assert.ok(width >= 44 && height >= 44, 'Landing target is smaller than 44 × 44 CSS px');
        }
        assert.equal(await landing.evaluate(({ clientWidth, scrollWidth }) => clientWidth === scrollWidth), true);
      });
      const names = [await selected.getAttribute('aria-label')];
      for (let i = 1; i <= homes.length; i++) {
        await step('landing-browse-' + i, async () => {
          if (phone) await swipe(1);
          else await selected.press('ArrowRight', { timeout });
          await photo(homes[i % homes.length]);
          names.push(await selected.getAttribute('aria-label'));
        });
      }
      assert.equal(new Set(names).size, homes.length);
      assert.equal(names.at(-1), names[0]);
      if (landingOnly) {
        await step('landing-reverse', async () => {
          if (phone) await swipe(-1);
          else await selected.press('ArrowLeft', { timeout });
          await photo(homes.at(-1));
        });
        await step('landing-select', async () => {
          await click(picker.getByRole('button').nth(1));
          await photo(homes[1]);
          assert.match(await explore.getAttribute('aria-label'), /Aspen.*in 3D/i);
        });
        await step('landing-keyboard', async () => {
          await selected.press('ArrowLeft', { timeout });
          await photo(homes[0]);
        });
        results.finished = true;
        return;
      }
      await step('landing-explore', async () => { await click(explore); await scene(homes[0]); await snapshot(0); });
    }

    for (let i = 1; measureSwitches && i <= homes.length; i++) {
      const next = homes[i % homes.length];
      await step('switch-' + i + '-' + next, async () => {
        await useTool('Next home');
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

    if (phone && ((full && interactive && !flag('skip-landscape')) || landscapeOnly)) {
      await page.setViewportSize({ width: 844, height: 390 });
      await step('phone-landscape-dock', async () => {
        await choose('Walk in');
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
        await visible(app.locator('#time-panel'));
        const bounds = await app.evaluate(() => ({
          top: document.querySelector('.top').getBoundingClientRect().bottom,
          panel: document.querySelector('#time-panel').offsetTop,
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
      if (!landscapeOnly) await page.setViewportSize({ width, height });
    }
    if (!full || landscapeOnly) {
      results.finished = true;
      return;
    }
    const edit = app.locator('.editor');
    const drawer = app.locator('.configurator');
    const stage = app.locator('canvas.stage');
    const inactive = (scope) => scope.locator('button[aria-pressed="false"]').first();
    const changeExterior = async (target) => {
      if (await button('Surface colours', drawer).isVisible()) await press('Surface colours', drawer);
      await app.getByLabel('Exterior surface', { exact: true }).selectOption(target);
      await press('Earth', drawer);
      await press('Clay', drawer);
    };
    const addChair = async () => {
      if (await app.evaluate(() => window.engine.nav.mode) !== 'orbit') {
        await choose('Exterior');
        await mode('orbit');
      }
      await useTool('Edit interior');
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
    const placeFurniture = async (moving = false, blocked = []) => {
      const box = await stage.boundingBox();
      const before = JSON.stringify(await furniture());
      const points = await app.evaluate(({ moving, blocked }) => {
        const e = window.engine;
        const items = e.spec.furniture;
        const movingPiece = moving ? items.at(-1) : null;
        const distanceToEdge = (x, z, [ax, az], [bx, bz]) => {
          const dx = bx - ax, dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / Math.max(.0001, dx * dx + dz * dz)));
          return Math.hypot(x - ax - t * dx, z - az - t * dz);
        };
        const candidates = e.home.rooms.filter((room) => room.level === e.planLevelId).flatMap((room) => {
          const [cx, cz] = room.center;
          const targets = [[cx, cz], ...room.poly.flatMap(([x, z]) => [.3, .55, .75].map((t) =>
            [cx + (x - cx) * t, cz + (z - cz) * t]))];
          return targets.flatMap(([x, z]) => {
            if (movingPiece && Math.hypot(x - movingPiece.x, z - movingPiece.z) < 1.5) return [];
            if (blocked.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 0.75)) return [];
            const walls = Math.min(...room.poly.map((point, i) => distanceToEdge(x, z, point, room.poly[(i + 1) % room.poly.length])));
            const furniture = Math.min(...items.filter((item) => item !== movingPiece && (!item.level || item.level === room.level))
              .map((item) => Math.hypot(x - item.x, z - item.z)));
            const p = e.project({ x, y: room.floorY + .02, z });
            return p ? [{ point: [.5 + p.x * .5, .5 - p.y * .5], clearance: Math.min(walls, furniture * .7) }] : [];
          });
        });
        return candidates.sort((a, b) => b.clearance - a.clearance).map(({ point }) => point);
      }, { moving, blocked });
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
    const openStyle = async () => {
      await press('Design');
      await press('Style', drawer);
      await visible(app.locator('.style-card-list'));
    };
    for (const id of runHomes.length ? runHomes : homes) {
      const at = (name, action) => step(id + '-' + name, action);
      if (interactive || await currentHome() !== id) await at('collection', async () => {
        await closePanels();
        await press('All homes');
        const collection = app.locator('#collection');
        await visible(collection);
        const all = button('All', collection);
        if (await all.isVisible()) await click(all);
        await click(collection.locator('.home-card').nth(homes.indexOf(id)));
        await scene(id);
      });
      let paintedRoom;
      const chooseTexturedRoom = async () => {
        await press('Walls', drawer);
        paintedRoom = await app.getByLabel('Room', { exact: true }).inputValue();
        const finish = app.getByLabel('Default finish', { exact: true });
        await finish.selectOption({ label: 'Grasscloth' }, { timeout });
        await finish.selectOption({ label: 'Fluted walnut' }, { timeout });
        await press('Close design');
      };
      if (viewerSteps) {
        await at('exterior', async () => { await choose('Exterior'); await mode('orbit'); await verifyQuietViewer(); await showViews(); await click(namedView('orbit')); });
        await at('walk', async () => { await choose('Walk in'); await mode('walk'); await verifyQuietViewer(); await showViews(); await click(namedView('walk')); });
        await at('plan', async () => {
          await choose('Plan');
          await mode('plan');
          await verifyQuietViewer();
          assert.equal(await app.locator('.plan-labels').count(), 0);
          await useTool('Room labels');
          await visible(app.locator('.plan-labels'));
        });
        await at('present', async () => {
          await useTool('Present');
          await visible(button('Exit Present'));
          await press('Exit Present');
        });
        await at('design-primary', async () => {
          await choose('Exterior');
          await mode('orbit');
          await press('Design');
          await press('Exterior', drawer);
          await click(inactive(app.locator('.exterior-materials')));
        });
        await at('design-secondary', async () => {
          await press('Secondary cladding', drawer);
          await click(inactive(app.locator('.exterior-materials')));
        });
        await at('design-roof', () => changeExterior('roof'));
        await at('design-trim', () => changeExterior('trim'));
        await at('design-accent', () => changeExterior('doors'));
        await at('eyedropper', async () => {
          await press('Cladding materials', drawer);
          await press('Primary cladding', drawer);
          await press('Eyedropper');
          await app.evaluate(() => window.engine.nav.jumpTo(window.engine.spec.views.find(({ mode }) => mode === 'orbit'), { immediate: true }));
          const point = await app.evaluate(() => {
            const engine = window.engine;
            const { left, top, right, bottom } = engine.canvas.getBoundingClientRect();
            for (let y = Math.max(0, top) + 12; y < Math.min(innerHeight, bottom); y += 14) {
              for (let x = Math.max(0, left) + 12; x < Math.min(innerWidth, right); x += 14) {
                if (document.elementFromPoint(x, y) === engine.canvas && engine.pickExteriorWall(x, y)) return [x, y];
              }
            }
            return null;
          });
          assert.ok(point, 'An exterior wall must be exposed while the picker is open');
          await drag([point]);
          await wait(() => document.querySelector('.exterior-announcement')?.textContent.includes('picked'));
          assert.match(await app.locator('.exterior-announcement').textContent(), /picked/i);
          await press('Paint', app.getByRole('group', { name: 'Wall tools' }));
        });
        await at('textured-walls', async () => {
          await chooseTexturedRoom();
          await choose('Walk in');
          await mode('walk');
        });
        await at('interior-style', async () => {
          const before = await app.evaluate(() => window.engine.spec.finishes.interior);
          await openStyle();
          await pickStyle();
          await wait((before) => window.engine.spec.finishes.interior !== before, before, sceneTimeout);
          await press('Close design');
          await hidden(drawer);
        });
        await at('time-night', async () => { await closePanels(); await press('Time of day'); await press('Night'); });
        await at('time-day', async () => {
          await press('Midday');
          await app.getByRole('slider', { name: 'Time of day' }).press('ArrowRight', { timeout });
          await press('Time of day');
        });
        await at('guided-tour', async () => {
          await showViews();
          await press('Play guided tour', viewList);
          await visible(app.getByRole('region', { name: 'Guided tour' }));
          await press('Pause', app.locator('.tour-card'));
          await press('Skip', app.locator('.tour-card'));
        });
        await at('guided-tour-exit', () => press('Exit guided tour'));
      }
      if (phase === 'all' || phase === 'photo') {
        await at('photo-render', async () => {
          await useTool('Ray-traced photo');
          await app.getByLabel('Resolution').selectOption({ index: 0 }, { timeout });
          await press('Render shot');
          await wait(() => Number(document.querySelector('.photo-meter')?.value) >= 1 || !!document.querySelector('.photo-review'),
            null, sceneTimeout);
        });
        await at('photo-save', async () => {
          const save = app.getByRole('button', { name: /^Save (PNG|preview)$/ });
          await download(id + '.png', () => click(save), (buf) => assert.equal(buf.toString('hex', 0, 8), '89504e470d0a1a0a'));
          await press('Close photo panel');
          await hidden(button('Close photo panel'));
        });
      }
      if (phase === 'all' || phase === 'brochure') {
        if (phase === 'brochure') await at('brochure-colour', async () => {
          await press('Design');
          await press('Exterior', drawer);
          await changeExterior('roof');
          await press('Close design');
        });
        await at('brochure', async () => {
          await closePanels();
          await download(id + '.pdf', () => useTool('Download the brochure'),
            (buf) => assert.equal(buf.toString('ascii', 0, 5), '%PDF-'));
        });
      }
      if (!workspaceSteps) continue;
      if (!viewerSteps) await at('configure-textured-room', async () => {
        await press('Design');
        await chooseTexturedRoom();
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
          const rooms = app.getByRole('group', { name: 'Tour rooms' });
          const selectedRoom = rooms.locator('[aria-pressed="true"]');
          assert.equal(await app.locator('.presentation-hotspot').count(), 0);
          const stop = app.getByRole('combobox', { name: 'Tour stop', exact: true });
          const second = await stop.locator('option').nth(1).textContent();
          await stop.selectOption({ index: 1 }, { timeout });
          assert.equal(await stop.inputValue(), '1');
          assert.equal(await selectedRoom.textContent(), second);
          assert.ok((await pano.getAttribute('aria-label')).startsWith(`360 degree panorama of ${second}.`));
          await visible(app.locator('.presentation-panorama[data-status="ready"]'), sceneTimeout);

          if (phone) await press('Next room');
          else await pano.press('ArrowRight', { timeout });
          const nextIndex = 2 % await stop.locator('option').count();
          assert.equal(await stop.inputValue(), String(nextIndex));
          assert.equal(await selectedRoom.textContent(), await stop.locator('option').nth(nextIndex).textContent());
          await visible(app.locator('.presentation-panorama[data-status="ready"]'), sceneTimeout);
        });
        await at('360-explore', async () => { await press('Walk here in 3D'); await scene(id); await mode('walk'); });
      }
      await at('build-cutaway', async () => {
        await closePanels();
        await choose('Exterior');
        await mode('orbit');
        await useTool('Cutaway');
        await useTool('Walls down');
        await useTool('Cutaway');
      });
      await at('buy-place', addChair);
      await at('buy-move', async () => { await press('Move furniture'); await placeFurniture(true); });
      await at('buy-rotate', async () => {
        const blocked = [];
        let hint;
        // A chair can fit at one angle and hit a wall or doorway at the next.
        for (let attempt = 0; attempt < 3; attempt++) {
          const { id, x, z, rot = 0 } = (await furniture()).at(-1);
          await hidden(app.locator('.toast'));
          await press('Rotate right 45 degrees');
          const result = await app.waitForFunction(({ id, rotation }) => {
            const chair = window.engine.spec.furniture.find((item) => item.id === id);
            if (chair?.rot === rotation) return 'rotated';
            const message = document.querySelector('.toast')?.textContent ?? '';
            return /^(Overlaps |Keep the door|Blocks a window)/.test(message) ? message : false;
          }, { id, rotation: ((rot + 45) % 360 + 360) % 360 }, { timeout, polling: 100 });
          hint = await result.jsonValue();
          await result.dispose();
          if (hint === 'rotated') return;
          blocked.push([x, z]);
          if (attempt < 2) {
            await press('Move furniture');
            await placeFurniture(true, blocked);
          }
        }
        assert.fail(`Could not find a clear place to rotate the chair. Last placement check: ${hint}`);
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
            const item = (await furniture()).at(-1).id;
            const previousStyle = await app.evaluate(() => window.engine.spec.finishes.interior);
            await openStyle();
            await pickStyle();
            await press(label);
            await wait(({ item, previousStyle, keep }) => {
              const { furniture, finishes } = window.engine.spec;
              return finishes.interior !== previousStyle && furniture.some(({ id }) => id === item) === keep;
            }, { item, previousStyle, keep: label === 'Keep edits' }, sceneTimeout);
            await visible(app.locator('.style-card-list[aria-busy="false"]'), sceneTimeout);
            await press('Close design');
            await hidden(drawer);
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
        await press('Review', drawer);
        await press('Restore saved configuration');
        await visible(app.getByText('Saved configuration restored.', { exact: true }));
        await press('Close design');
        await hidden(drawer);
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
