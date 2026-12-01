// Software GL regression test against the previous production shader.
// Run from live/: node ../tools/qa/perf-ground-patch.cjs BASELINE_DIST CURRENT_DIST [medium|high]
const assert = require('node:assert/strict');
const path = require('node:path');
const { openViewer } = require('../view-harness.cjs');

async function renderPatch(dist, q) {
  const viewer = await openViewer({
    dist: path.resolve(dist), home: 'aspen', view: 'hero', q, qs: 'gpu=integrated&ui=0',
    width: 640, height: 600, offline: true, framed: false,
  });
  try {
    await viewer.navigate();
    const page = await viewer.app();
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 120000 });
    const pixels = await page.evaluate(async () => {
      const e = window.engine, r = e.renderer;
      e.renderPaused = true;
      await e.whenSettled();
      const camera = e.camera.clone();
      const { x, z } = camera.position;
      camera.position.set(x, e.terrain.ground(x, z) + 3, z);
      camera.up.set(0, 0, -1);
      camera.lookAt(x, camera.position.y - 1, z);
      camera.aspect = 1;
      camera.fov = 35;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      for (const object of e.world.children) object.visible = object === e.terrain.group;
      for (const object of e.terrain.group.children) object.visible = object.material === e.terrain.mesh.material;
      r.shadowMap.enabled = false;
      r.setDrawingBufferSize(256, 256, 1);
      r.setRenderTarget(null);
      r.render(e.scene, camera);
      const gl = r.getContext(), bytes = new Uint8Array(256 * 256 * 4);
      gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return Array.from(bytes);
    });
    assert.deepEqual(viewer.log.filter((line) => line.startsWith('[error]') || line.startsWith('[pageerror]')), []);
    return pixels;
  } finally { await viewer.close(); }
}

(async () => {
  const [baseline, current, tier = 'medium'] = process.argv.slice(2);
  assert(baseline && current, 'Pass the baseline and current private builds');
  const a = await renderPatch(baseline, tier), b = await renderPatch(current, tier);
  let diff = 0, min = 255, max = 0;
  for (let i = 0; i < a.length; i += 4) {
    min = Math.min(min, a[i]); max = Math.max(max, a[i]);
    for (let channel = 0; channel < 3; channel++) diff += Math.abs(a[i + channel] - b[i + channel]);
  }
  assert(max - min >= 5, 'The patch must show surface detail');
  const mean = diff / (256 * 256 * 3);
  console.log(JSON.stringify({ tier, width: 256, height: 256, meanAbsDiff255: mean }));
  assert(mean < 2, `Near-ring RGB mean absolute difference must be < 2/255, received ${mean}/255`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
