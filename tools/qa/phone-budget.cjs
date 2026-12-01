// Local production-build probe. Run under xvfb with Playwright on NODE_PATH.
// node tools/qa/phone-budget.cjs DIST OUTPUT phone|desktop|switches [HOME] [low|medium]
// A switch run can include LA Rebuild with CUBY_PRIVATE=1 on a local private build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openViewer } = require('../view-harness.cjs');

const [dist, output, profile, onlyHome, onlyTier] = process.argv.slice(2);
const publicHomes = ['woodland-modern', 'aspen', 'modern-farmhouse', 'desert-694', 'desert-1118'];
const homes = onlyHome ? onlyHome.split(',') : profile === 'switches' && process.env.CUBY_PRIVATE === '1'
  ? ['woodland-modern', 'aspen', 'la-rebuild', 'desert-694', 'desert-1118'] : publicHomes;
const tiers = onlyTier ? [onlyTier] : ['low', 'medium'];
const views = (process.env.CUBY_VIEWS || 'hero,room').split(',');
const headless = process.env.CUBY_HEADLESS === '1';

async function ready(frame, home) {
  await frame.waitForFunction((id) => document.body.dataset.ready === '1' && window.engine?.spec?.id === id,
    home, { polling: 250, timeout: 240000 });
  await frame.waitForFunction(async () => {
    engine.renderPaused = true;
    await engine.whenSettled();
    window.unthrottleQa?.();
    if (!performance.getEntriesByName('scene-settled').length) throw new Error('Scene streaming did not complete');
    return true;
  }, null, { polling: 250, timeout: 240000 });
}

function assertNoErrors(viewer) {
  const missing = viewer.missing.filter(file => file !== '/favicon.ico');
  const errors = viewer.log.filter(line => /^\[(pageerror|error)\]/.test(line)
    && !(missing.length === 0 && viewer.missing.includes('/favicon.ico') && line.includes('404 (Not Found)')));
  assert.deepEqual({ errors, missing }, { errors: [], missing: [] });
}

async function measure(frame, room) {
  return frame.evaluate(({ room, warmFrames }) => {
    const e = window.engine;
    const r = e.renderer;
    const gl = r.getContext();
    if (room) {
      const walks = e.spec.views.filter(v => v.mode === 'walk');
      const view = walks.find(v => v.id === 'great') ?? walks[0];
      if (!view) throw new Error('No walk station for ' + e.spec.id);
      e.nav.jumpTo(view, { immediate: true });
    }
    if (e.hourChangedAt) e.updateSkyEnvironment();
    e.settleExposure();
    // Streaming is awaited above. Now let the occupied cube probe and its blend finish.
    const pending = () => e.shadowsDirty || r.shadowMap.needsUpdate || e.pendingRoomProbe()
      || e.probes?.fading || e.atmosphere.fading || e.hourChangedAt;
    for (let i = 0; i < 40; i++) {
      e.renderFrame(0.12);
      if (i >= warmFrames && !pending()) break;
    }
    if (pending() || gl.isContextLost()) throw new Error('Scene failed to settle for ' + e.spec.id);
    e.settleExposure();
    const info = r.info;
    const autoReset = info.autoReset;
    const render = r.render;
    const submit = r.renderBufferDirect;
    const layers = {};
    let scene;
    r.render = function (next, ...args) {
      const previous = scene;
      scene = next;
      try { return render.call(this, next, ...args); }
      finally { scene = previous; }
    };
    r.renderBufferDirect = function (camera, s, geometry, material, object, group) {
      const before = info.render.calls;
      const triangles = info.render.triangles;
      const result = submit.call(this, camera, s, geometry, material, object, group);
      if (info.render.calls === before) return result;
      const names = [];
      for (let node = object; node && node !== scene; node = node.parent) {
        if (node.name) names.unshift(node.name);
      }
      const pass = scene === e.scene ? camera === e.camera ? 'scene' : 'auxiliary' : 'post';
      const key = pass + ' | ' + (names.slice(0, 3).join('/') || object.type);
      const row = layers[key] ??= { calls: 0, triangles: 0 };
      row.calls += info.render.calls - before;
      row.triangles += info.render.triangles - triangles;
      return result;
    };
    try {
      info.autoReset = false;
      info.reset();
      e.renderFrame(1 / 60);
      const { calls, triangles } = info.render;
      return {
        home: e.spec.id, tier: e.quality.tier, desktop: e.quality.desktop, view: e.currentViewId,
        room: e.roomKey, viewport: [innerWidth, innerHeight], calls, triangles, ...info.memory, programs: info.programs.length,
        heapMiB: performance.memory.usedJSHeapSize / (1024 ** 2), layers,
      };
    } finally {
      info.autoReset = autoReset;
      r.render = render;
      r.renderBufferDirect = submit;
    }
  }, { room, warmFrames: profile === 'switches' ? 0 : 2 });
}

async function capture(home, tier) {
  console.log('Opening', home, tier, profile);
  const viewer = await openViewer({
    dist: path.resolve(dist), home, view: 'hero', q: tier, qs: 'ui=0',
    phone: profile === 'phone', width: 960, height: 640, deviceScaleFactor: 1, freezeOpening: true, headless,
  });
  try {
    if (profile !== 'desktop') await viewer.page.setViewportSize({ width: 390, height: 844 });
    await viewer.navigate();
    const frame = viewer.page.frames().find(f => f.url().startsWith(viewer.origin))
      ?? await viewer.page.waitForEvent('framenavigated', { predicate: f => f.url().startsWith(viewer.origin) });
    await ready(frame, home);
    assertNoErrors(viewer);
    for (const view of views) {
      const row = await measure(frame, view === 'room');
      assertNoErrors(viewer);
      if (profile === 'phone') assert.deepEqual(row.viewport, [390, 844]);
      const file = path.join(output, [profile, home, tier, view].join('-'));
      fs.writeFileSync(file + '.json', JSON.stringify({
        build: path.basename(dist), ...row, capture: view, log: viewer.log, missing: viewer.missing,
      }, null, 2));
      console.log(home, tier, view, row.calls, row.triangles);
      if (process.env.CUBY_METRICS_ONLY !== '1') await viewer.takeScreenshot(frame, file + '.png');
    }
  } finally {
    await viewer.close();
  }
}

async function switches() {
  // Compare the same home in successive laps. Homes legitimately use different amounts of RAM.
  assert.ok(homes.length >= 2 && homes.length <= 5, 'Use two to five homes in a ten-switch run');
  assert.equal(new Set(homes).size, homes.length, 'Use distinct homes');
  const viewer = await openViewer({
    dist: path.resolve(dist), home: homes[0], view: 'hero', q: tiers[0], qs: 'ui=0&finishes=%7B%7D',
    phone: true, deviceScaleFactor: 1, framed: false, freezeOpening: true, headless,
  });
  try {
    if (profile !== 'desktop') await viewer.page.setViewportSize({ width: 390, height: 844 });
    await viewer.navigate();
    const frame = await viewer.app();
    const cdp = await viewer.context.newCDPSession(viewer.page);
    const rows = [];
    for (let i = 0; i <= 10; i++) {
      const home = homes[i % homes.length];
      if (i) await frame.evaluate((id) => {
        const url = new URL(location.href);
        url.searchParams.set('home', id);
        url.searchParams.set('view', 'hero');
        url.searchParams.set('finishes', '{}');
        url.searchParams.delete('hour');
        url.searchParams.delete('config');
        history.pushState(null, '', url);
        dispatchEvent(new PopStateEvent('popstate'));
      }, home);
      await ready(frame, home);
      assertNoErrors(viewer);
      const { layers, ...row } = await measure(frame, false);
      await cdp.send('HeapProfiler.collectGarbage');
      row.heapAfterGcMiB = await frame.evaluate(() => performance.memory.usedJSHeapSize / (1024 ** 2));
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      row.preciseHeapAfterGcMiB = usedSize / (1024 ** 2);
      rows.push({ switch: i, ...row });
      fs.writeFileSync(path.join(output, 'switches.json'), JSON.stringify(rows, null, 2));
      console.log(i, home, row.textures, row.heapAfterGcMiB.toFixed(1));
    }
    if (process.env.CUBY_ASSERT_MEMORY === '1') {
      const warm = new Map(rows.slice(1, homes.length + 1).map(row => [row.home, row]));
      for (const later of rows.slice(homes.length + 1)) {
        const earlier = warm.get(later.home);
        for (const field of ['preciseHeapAfterGcMiB', 'textures']) {
          assert.ok(Math.abs(later[field] / earlier[field] - 1) <= 0.1,
            `${earlier.home} ${field}: ${earlier[field]} -> ${later[field]}`);
        }
      }
    }
  } finally {
    await viewer.close();
  }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  if (profile === 'switches') await switches();
  else for (const home of homes) for (const tier of tiers) await capture(home, tier);
})().catch(error => { console.error(error); process.exitCode = 1; });
