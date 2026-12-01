// Perf probe (software GL ratios; run from live/: NODE_PATH=$(pwd)/node_modules node ../tools/qa/perf-layers.cjs '?home=aspen&gpu=integrated' 1280 720 label). Serves live/dist in-process.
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
    const time = (n, fn) => { const t = []; for (let i = 0; i < n; i++) { const a = performance.now(); fn(); sync(); t.push(performance.now() - a); } return +med(t).toFixed(1); };
    const out = { tier: e.quality.tier, size: [r.domElement.width, r.domElement.height] };
    const full = () => e.renderFrame(0.016);
    const sceneOnly = () => { r.setRenderTarget(null); r.render(e.scene, e.camera); };
    time(1, full);
    out.fullFrame = time(quick ? 2 : 4, full);
    out.sceneOnlyDirect = time(quick ? 2 : 4, sceneOnly);
    // layer breakdown: hide each top-level child, scene-only render
    const count = (c) => { let meshes = 0, tris = 0, inst = 0; c.traverse(o => { if (o.isMesh || o.isInstancedMesh) { meshes++; const g = o.geometry; const idx = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0); const n = o.isInstancedMesh ? o.count : 1; tris += idx / 3 * n; if (o.isInstancedMesh) inst += o.count; } }); return { meshes, tris: Math.round(tris), inst }; };
    const nodes = [];
    e.scene.children.forEach((c, i) => { if (i === 0) c.children.forEach((g, j) => { if (j === 2) g.children.forEach((h, k) => nodes.push({ obj: h, path: i + '.' + j + '.' + k })); else nodes.push({ obj: g, path: i + '.' + j }); }); else nodes.push({ obj: c, path: String(i) }); });
    out.layers = [];
    const base = out.sceneOnlyDirect;
    for (const n of nodes) {
      const c = n.obj; if (quick && !/^terrain$|^coastal terrain$/.test(c.name)) continue; const k = count(c);
      if (!k.meshes || !c.visible) continue;
      c.visible = false; const ms = time(2, sceneOnly); c.visible = true;
      out.layers.push({ path: n.path, type: c.type, name: c.name || c.children[0]?.name || '', mat: (c.material && (c.material.type + ':' + (c.material.name||''))) || '', instCount: c.isInstancedMesh ? c.count : 0, ...k, savesMs: +(base - ms).toFixed(1), savesPct: +(100 * (base - ms) / base).toFixed(0) });
    }
    out.layers.sort((a, b) => b.savesMs - a.savesMs); out.layers = out.layers.slice(0, 14);
    // fill-rate vs fixed cost: render at 0.5x and 0.25x pixel count
    const w = r.domElement.clientWidth || 1280, h = r.domElement.clientHeight || 720, dpr0 = r.getPixelRatio();
    out.scale = {};
    for (const s of quick ? [0.5] : [1, 0.707, 0.5]) { r.setDrawingBufferSize(w, h, dpr0 * s); e.post.setSize(w, h); out.scale[s] = time(quick ? 1 : 3, full); }
    r.setDrawingBufferSize(w, h, dpr0); e.post.setSize(w, h);
    // lights / materials
    let lights = 0; e.scene.traverse(o => { if (o.isLight) lights++; });
    out.lights = lights; out.programs = r.info.programs ? r.info.programs.length : null;
    out.geometries = r.info.memory.geometries; out.textures = r.info.memory.textures;
    return out;
  }, quick);
  console.log(JSON.stringify({ label, url, settledAfter, errs: errs.slice(0, 3), ...res }));
  await b.close();
  server.close();
})();
