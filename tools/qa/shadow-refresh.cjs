// Run against a production build with Playwright on NODE_PATH.
// xvfb-run -a node tools/qa/shadow-refresh.cjs /tmp/cuby-dist/threejs-adopt-1
const assert = require('node:assert/strict');
const path = require('node:path');
const { openViewer } = require('../view-harness.cjs');

async function run() {
  const viewer = await openViewer({
    dist: path.resolve(process.argv[2] ?? 'live/dist'), home: 'woodland-modern', view: 'hero', q: 'medium',
    width: 640, height: 600, freezeOpening: true, graphics: process.argv[3] ?? 'swiftshader', qs: 'ui=0',
  });
  try {
    await viewer.page.emulateMedia({ reducedMotion: 'reduce' });
    const app = viewer.page.waitForEvent('framenavigated', { predicate: frame => frame.url().startsWith(viewer.origin) });
    await viewer.navigate();
    const frame = await app;
    await frame.waitForFunction(() => document.body.dataset.ready === '1' && window.engine?.renderer,
      null, { polling: 250, timeout: 180000 });
    const result = await frame.evaluate(async () => {
      const e = window.engine;
      e.renderPaused = true;
      await e.whenSettled();
      e.settleExposure();
      const map = e.renderer.shadowMap;
      const counts = { sun: 0, staticReceiver: 0 };
      for (const [key, light] of [['sun', e.sun], ['staticReceiver', e.farSun]]) {
        const update = light.shadow.updateMatrices;
        light.shadow.updateMatrices = function (...args) {
          counts[key]++;
          return update.apply(this, args);
        };
      }
      const render = () => {
        e.renderFrame(0);
        e.renderer.getContext().finish();
      };
      const frames = () => [0, 1, 2].map(() => {
        counts.sun = counts.staticReceiver = 0;
        render();
        return { ...counts };
      });
      render(); // Submit any work left by initial asset streaming.
      const idle = frames();
      const spec = e.baseSpec;
      const piece = spec.furniture?.find(item => !item.imported && typeof item.y !== 'string');
      if (!piece) throw new Error('Furniture fixture missing');
      const moved = { ...piece, x: piece.x + 0.3 };
      await e.setFurniture({ ...spec, furniture: spec.furniture.map(item => item === piece ? moved : item) });
      const move = frames();
      const installed = e.spec.furniture.find(item => item.id === moved.id);

      const edited = e.baseSpec;
      const roofs = edited.roofs.map((roof, index) => index ? roof : {
        ...roof, overhang: { ...roof.overhang, n: roof.overhang.n + 0.2 },
      });
      await e.rebuild({ ...edited, roofs });
      const roof = frames();

      e.setWallView('down');
      const walls = frames();
      e.setWallView('down');
      const sameWalls = frames();
      e.setWallView('up');
      const resetWalls = frames();

      const hour = e.hour - 0.2;
      e.queueHour(hour, true);
      const time = frames();
      e.queueHour(hour, true);
      const sameTime = frames();

      for (let i = 1; i <= 3; i++) {
        e.queueHour(hour - i * 0.1, false);
        render();
      }
      e.queueHour(e.hour, true);
      const releaseAfterRefresh = frames();
      e.queueHour(e.hour - 0.1, false);
      render();
      e.queueHour(e.hour, true);
      const releaseWithPendingFit = frames();
      return {
        autoUpdate: map.autoUpdate, mediumDesktop: e.quality.desktop && e.quality.tier === 'medium',
        moved: installed?.x === moved.x, rebuilt: e.spec.roofs[0].overhang.n === roofs[0].overhang.n, idle, move, roof, walls, sameWalls, resetWalls, time, sameTime, releaseAfterRefresh, releaseWithPendingFit,
      };
    });
    console.log(JSON.stringify(result, null, 2));
    const once = [{ sun: 1, staticReceiver: 1 }, { sun: 0, staticReceiver: 0 }, { sun: 0, staticReceiver: 0 }];
    const none = [{ sun: 0, staticReceiver: 0 }, { sun: 0, staticReceiver: 0 }, { sun: 0, staticReceiver: 0 }];
    assert.equal(result.autoUpdate, false);
    assert.equal(result.mediumDesktop, true);
    assert.equal(result.moved, true);
    assert.equal(result.rebuilt, true);
    for (const name of ['move', 'roof', 'walls', 'resetWalls', 'time', 'releaseWithPendingFit']) assert.deepEqual(result[name], once, name);
    for (const name of ['idle', 'sameWalls', 'sameTime', 'releaseAfterRefresh']) assert.deepEqual(result[name], none, name);
    assert.deepEqual(viewer.log.filter(line => /^\[(pageerror|error)\]/.test(line)), []);
  } finally {
    await viewer.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
