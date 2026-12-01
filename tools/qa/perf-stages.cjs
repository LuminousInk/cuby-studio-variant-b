// Perf probe (software GL ratios; run from live/: NODE_PATH=$(pwd)/node_modules node ../tools/qa/perf-stages.cjs '?home=aspen&gpu=integrated' 1280 720 label). Serves live/dist in-process.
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
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: Number(process.env.CUBY_PERF_DPR ?? 1) });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => document.body.dataset.ready === '1' && window.engine?.renderer, null, { timeout: 180000 });
  const t0 = Date.now();
  await p.evaluate(async () => {
    window.engine.renderPaused = true;
    await window.engine.whenSettled();
  });
  const settledAfter = Math.round((Date.now() - t0) / 1000);
  const res = await p.evaluate(async (quick) => {
    const e = window.engine, r = e.renderer, gl = r.getContext(), px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const med = a => { a = [...a].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
    const frame = (n, pre) => {
      const tot = [], sub = []; let calls = 0, tris = 0;
      for (let i = 0; i < n; i++) {
        if (pre) pre();
        r.info.autoReset = false; r.info.reset();
        const t = performance.now(); e.renderFrame(0.016); const t1 = performance.now(); sync(); const t2 = performance.now();
        sub.push(t1 - t); tot.push(t2 - t); calls = r.info.render.calls; tris = r.info.render.triangles;
      }
      return { total: +med(tot).toFixed(1), jsSubmit: +med(sub).toFixed(1), calls, tris };
    };
    const out = {};
    const q = e.quality, post = e.post;
    out.tier = q.tier; out.msaa = post.composer.multisampling; out.ao = post.ao ? post.ao.enabled : null; out.hasClouds = !!post.clouds; out.hasAerial = !!post.aerial;
    out.size = [r.domElement.width, r.domElement.height];
    const m0 = out.msaa;
    frame(1);
    out.base = frame(quick ? 2 : 5);
    Object.defineProperty(e.nav, 'moving', { value: true, configurable: true });
    e.setStillResolution(false);
    out.moving = frame(quick ? 2 : 5);
    delete e.nav.moving;
    if (!quick) {
    post.applyPerformance(m0, false, q.aoHalfRes, q.aerialPerspective); out.aoOff = frame(4);
    post.applyPerformance(m0, q.ao, q.aoHalfRes, false); out.aerialOff = frame(4);
    post.applyPerformance(m0, false, q.aoHalfRes, false); out.aoAerialOff = frame(4);
    post.applyPerformance(4, q.ao, q.aoHalfRes, q.aerialPerspective); out.msaa4 = frame(3);
    post.applyPerformance(0, q.ao, q.aoHalfRes, q.aerialPerspective); out.msaa0 = frame(3);
    post.applyPerformance(m0, q.ao, q.aoHalfRes, q.aerialPerspective);
    if (post.clouds) {
      const c = post.clouds;
      Object.defineProperty(c, 'active', { get: () => false, set: () => {}, configurable: true });
      out.cloudsOff = frame(4);
      delete c.active; c.active = true;
      out.cloudsOn = frame(4);
    }
    }
    // shadow pass cost (what a slider step or any dirty shadow pays)
    out.shadowRefresh = frame(quick ? 1 : 3, () => { r.shadowMap.needsUpdate = true; if (e.farSun) e.farSun.shadow.needsUpdate = true; });
    // slider drag steps: applyHour + a frame (no 280ms idle between)
    const h0 = e.hour; const steps = [];
    for (let i = 0; i < 6; i++) {
      const hour = h0 - 0.2 * (i + 1);
      const t = performance.now();
      if (e.queueHour) e.queueHour(hour, false);
      else e.setHour(hour);
      const t1 = performance.now();
      e.renderFrame(0.016);
      sync();
      steps.push({ apply: +(t1 - t).toFixed(1), frame: +(performance.now() - t1).toFixed(1) });
    }
    out.dragSteps = steps;
    if (e.queueHour) {
      e.queueHour(h0 - 1.2, true);
      e.renderFrame(0.016);
      sync();
    }
    // sky IBL recapture (+ probe invalidation)
    let t = performance.now(); e.updateSkyEnvironment(); sync(); out.skyIblCapture = +(performance.now() - t).toFixed(1);
    // frames and time until settled again after a drag
    let n = 0; const ts = performance.now(); let guard = 0;
    while (guard++ < (quick ? 4 : 60)) {
      e.renderFrame(0.016); sync(); n++;
      if (!(e.shadowsDirty || r.shadowMap.needsUpdate || e.pendingRoomProbe() || e.hourChangedAt)) break;
    }
    out.settleAfterDrag = { frames: n, ms: +(performance.now() - ts).toFixed(1) };
    e.setHour(h0); e.updateSkyEnvironment();
    return out;
  }, quick);
  console.log(JSON.stringify({ label, url, settledAfter, errs: errs.slice(0, 3), ...res }));
  await b.close();
  server.close();
})();
