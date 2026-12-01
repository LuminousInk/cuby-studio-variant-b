// Perf probe (software GL ratios; run from live/: NODE_PATH=$(pwd)/node_modules node ../tools/qa/perf-ground.cjs '?home=aspen&gpu=integrated' 1280 720 label). Serves live/dist in-process.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const [,, query, W, H, label] = process.argv;
const root = path.resolve(process.env.CUBY_PERF_DIST || path.join(__dirname, '../../live/dist'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2' };
// In-process static server for the duration of this probe only (same approach as tools/view-harness.cjs).
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(root, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const address = new URL(query || '', `http://127.0.0.1:${server.address().port}/`);
  if (!address.searchParams.has('view')) address.searchParams.set('view', 'hero');
  address.searchParams.set('ui', address.searchParams.get('ui') ?? '0');
  const url = address.href;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const quick = process.env.CUBY_PERF_QUICK === '1';
  const sweep = process.env.CUBY_PERF_GROUND_SWEEP === '1';
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: Number(process.env.CUBY_PERF_DPR ?? 1) });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  p.on('console', message => { if (message.type() === 'error') errs.push(message.text().slice(0, 1200)); });
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => document.body.dataset.ready === '1' && window.engine?.renderer, null, { timeout: 180000 });
  const t0 = Date.now();
  await p.evaluate(async () => {
    window.engine.renderPaused = true;
    await window.engine.whenSettled();
  });
  const settledAfter = Math.round((Date.now() - t0) / 1000);
  const res = await p.evaluate(async ({ quick, sweep }) => {
    const e = window.engine, r = e.renderer, gl = r.getContext(), px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const med = a => { a = [...a].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
    const time = (n, fn) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); fn(); sync(); t.push(performance.now() - a); } return +med(t).toFixed(1); };
    const sceneOnly = () => { r.setRenderTarget(null); r.render(e.scene, e.camera); };
    const out = { tier: e.quality.tier, size: [r.domElement.width, r.domElement.height] };
    const terr = e.scene.children[0].children[2].children[0];
    out.terrainName = terr.name;
    time(1, sceneOnly);
    out.sceneOnly = time(quick ? 2 : 4, sceneOnly);
    const orig = terr.material;
    const ground = r.properties.get(orig).uniforms;
    out.eye = e.camera.position.toArray();
    out.bakeReady = ground?.uGroundBakeEnabled?.value ?? false;
    if (sweep && out.bakeReady && ground.uGroundDetailRange) {
      const range = ground.uGroundDetailRange.value.clone();
      out.ring = [];
      for (const [start, end] of [[4, 10], [6, 16], [0, 1]]) {
        ground.uGroundDetailRange.value.set(start, end);
        out.ring.push({ start, end, ms: time(2, sceneOnly) });
      }
      ground.uGroundBakeEnabled.value = false;
      out.uncached = time(2, sceneOnly);
      ground.uGroundBakeEnabled.value = true;
      ground.uGroundDetailRange.value.copy(range);
    }
    // uniforms / maps on the ground material
    out.matMaps = ['map','normalMap','roughnessMap','aoMap','envMap','lightMap'].filter(k => orig[k]).join(',');
    out.matUserKeys = Object.keys(orig.userData || {}).slice(0, 12);
    const Std = orig.constructor;
    terr.material = new Std({ color: 0x7d8a52, roughness: 1 }); out.terrainFlat = time(quick ? 1 : 3, sceneOnly);
    const textured = new Std({ color: 0xffffff, roughness: 1, map: orig.map }); terr.material = textured; out.terrainMapOnly = time(quick ? 1 : 3, sceneOnly);
    terr.material = orig; out.terrainRestored = time(quick ? 1 : 3, sceneOnly);
    terr.visible = false; out.terrainHidden = time(quick ? 1 : 3, sceneOnly); terr.visible = true;
    return out;
  }, { quick, sweep });
  console.log(JSON.stringify({ label, url, settledAfter, errs: errs.slice(0, 3), ...res }));
  await b.close();
  server.close();
})();
