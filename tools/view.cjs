// Headed check of the production build the way the artifact viewer runs it:
// a full (non-headless) Chromium on a virtual display, the page inside a cross-origin sandboxed iframe
// served with a strict Content-Security-Policy and optional phone emulation. Loopback servers serve
// the production build with normal browser caching. --network mobile applies an emulated 4G profile.
//
//   xvfb-run -a -s "-screen 0 1600x1000x24" node tools/view.cjs --home woodland-modern [--view hero]
//        [--phone] [--noframe] [--q low|medium|high] [--shot out.png] [--settle 3000] [--fps 4000]
//        [--json metrics.json] [--dist path] [--profile] [--network mobile] [--requests] [--settled] [--ready-only]
// Prints stage timings, scene and frame totals, fps, heap and console errors / CSP violations.
// --profile also groups draws by object path and material.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const DIST = path.resolve(opt('dist', path.join(__dirname, '../live/dist')));
const home = opt('home', 'woodland-modern'), view = opt('view', '_'), q = opt('q', null);
const qs = opt('qs', ''); // extra query string, e.g. --qs 'tm=neutral&exp=1.2'
const [width, height] = opt('size', '1280x760').split('x').map(Number);
const phone = !!opt('phone', false), framed = !opt('noframe', false);
const profile = !!opt('profile', false), readyOnly = !!opt('ready-only', false);
const network = opt('network', '');
const requestLog = !!opt('requests', false), waitForSettled = !!opt('settled', false);
const shot = opt('shot', null), settle = +opt('settle', 3000), fpsMs = +opt('fps', 4000), jsonOut = opt('json', null);
// --actions '[{"click":".sel"},{"eval":"js"},{"wait":ms},{"shot":"out.png"}]' run in the app frame after loading.
// {"touch":[[[x,y]],[[x2,y2]],[]]} dispatches a touch gesture in viewport CSS pixels. Each frame can include multiple fingers.
// {"pointer":[[x,y],[x2,y2]]} sends a mouse or phone touch gesture. A JS expression can compute points in the app frame.
// Optional "during" runs a JS expression and "duringShot" captures the held drag before release.
const actions = JSON.parse(opt('actions', '[]'));
const CSP = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

(async () => {
  // SwiftShader runs the WebGL scene. Use software page compositing on Xvfb
  // to keep frame presentation and screenshot capture responsive under load.
  const browser = await chromium.launch({
    headless: false,
    args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
      '--disable-gpu-watchdog', '--disable-gpu-compositing'],
  });
  const ctxOpts = phone ? { ...devices['iPhone 13'], deviceScaleFactor: 2 } : { viewport: { width, height } };
  const context = await browser.newContext(ctxOpts);
  const page = await context.newPage();
  const log = [], missing = [], downloads = [];
  const serve = async (handler) => {
    const server = http.createServer(handler);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { server, origin: `http://127.0.0.1:${server.address().port}` };
  };
  const artifact = await serve((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(DIST, '.' + pathname);
    if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      missing.push(pathname);
      res.writeHead(404).end();
      return;
    }
    const body = fs.readFileSync(file);
    const headers = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'content-length': body.length, 'cache-control': 'public, max-age=3600' };
    if (file.endsWith('.html')) headers['content-security-policy'] = CSP;
    downloads.push({ path: pathname, bytes: body.length });
    res.writeHead(200, headers).end(body);
  });
  const src = `${artifact.origin}/index.html?home=${home}&view=${view}${q ? '&q=' + q : ''}${qs ? '&' + qs : ''}`;
  const viewer = framed ? await serve((req, res) => {
    if (req.url !== '/') { res.writeHead(204).end(); return; }
    res.writeHead(200, { 'content-type': 'text/html' }).end(
      `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#111}iframe{border:0;width:100%;height:100%;display:block}</style>` +
      `<iframe id=a sandbox="allow-scripts allow-same-origin allow-downloads allow-popups" allow="fullscreen; clipboard-write" src="${src}"></iframe>`);
  }) : null;
  if (network === 'mobile') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 80, downloadThroughput: 1_250_000, uploadThroughput: 250_000, connectionType: 'cellular4g'
    });
  }
  await page.addInitScript((origin) => {
    if (location.origin !== origin) return;
    performance.setResourceTimingBufferSize(2000);
    let engine;
    Object.defineProperty(window, 'engine', {
      configurable: true,
      get: () => engine,
      set(value) {
        engine = value;
        const render = engine.post.render;
        engine.post.render = function (...args) {
          const result = render.apply(this, args);
          if (engine.home && engine.terrain && engine.scene.getObjectByName('atmosphere')?.visible) {
            performance.mark('first-scene-frame');
            engine.post.render = render;
          }
          return result;
        };
      }
    });
    const observer = new MutationObserver(() => {
      if (document.body?.dataset.ready === '1') {
        performance.mark('scene-ready');
        observer.disconnect();
      }
    });
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-ready'] });
  }, artifact.origin);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`[${m.type()}] ${m.text().slice(0, m.type() === "error" ? 1500 : 220)}`); });
  page.on('pageerror', (e) => log.push('[pageerror] ' + String(e).slice(0, 220)));

  const t0 = Date.now();
  await page.goto(viewer?.origin ?? src, { waitUntil: 'domcontentloaded' });
  const app = async () => framed ? (page.frames().find((f) => f.url().startsWith(artifact.origin)) ?? page.mainFrame()) : page.mainFrame();
  async function takeScreenshot(frame, file) {
    if (waitForSettled) await frame.evaluate(async () => {
      const e = window.engine;
      if (!e || e.nav.mode !== 'walk' || !e.probes?.currentPending) return;
      const start = performance.now();
      while (e.probes.currentPending && performance.now() - start < 3000) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    });
    // The canvas preserves its last frame. Stop submitting WebGL work while
    // Chromium reads the composited page so SwiftShader can drain its queue.
    const resume = await frame.evaluate(() => {
      const engine = window.engine;
      if (!engine || engine.renderPaused) return false;
      engine.renderPaused = true;
      return true;
    });
    try {
      await page.screenshot({ path: file, timeout: 120000 });
    } finally {
      if (resume) await frame.evaluate(() => { window.engine.renderPaused = false; });
    }
  }
  // record loading stages as they appear
  const stages = [];
  let last = '', ready = false;
  while (Date.now() - t0 < 240000) {
    const f = await app();
    const s = await f.evaluate(() => ({ label: (document.querySelector('.loading-label') || {}).textContent || '', ready: document.body.dataset.ready === '1' })).catch(() => ({ label: '', ready: false }));
    if (s.label && s.label !== last) { stages.push([s.label, ((Date.now() - t0) / 1000).toFixed(1)]); last = s.label; }
    if (s.ready) { ready = true; break; }
    await page.waitForTimeout(250);
  }
  const loadS = ((Date.now() - t0) / 1000).toFixed(1);
  const f = await app();
  if (ready && waitForSettled) await f.evaluate(async () => {
    const engine = window.engine;
    if (!engine) return;
    // Streaming yields to frame submission. Give it idle time on SwiftShader before measuring.
    const paused = engine.renderPaused;
    engine.renderPaused = true;
    try { await engine.whenSettled(); }
    finally { engine.renderPaused = paused; }
  });
  await page.waitForTimeout(settle);
  const stats = readyOnly ? null : await f.evaluate(async (ms) => {
    const e = window.engine; if (!e) return null;
    const r = e.renderer, info = r.info;
    let frames = 0; const t = performance.now();
    await new Promise((res) => { const tick = () => { frames++; if (performance.now() - t < ms) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    let meshes = 0, instanced = 0, instances = 0;
    e.scene.traverse((o) => { if (o.isMesh) { meshes++; if (o.isInstancedMesh) { instanced++; instances += o.count; } } });
    const gl = r.getContext();
    return { fps: +(frames * 1000 / (performance.now() - t)).toFixed(1), calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, programs: (info.programs || []).length, heapMB: mem, meshes, instanced, instances, tier: e.quality && e.quality.tier, canvas: [r.domElement.width, r.domElement.height], drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], dprScale: e.dprScale };
  }, fpsMs).catch((err) => ({ error: String(err) }));
  // one frame's totals across every pass (scene, shadows, AO, post)
  const frame = readyOnly ? null : await f.evaluate(async (profile) => {
    const e = window.engine;
    if (!e) return null;
    const r = e.renderer, originalReset = r.info.autoReset;
    const originalRender = r.render, originalDraw = r.renderBufferDirect;
    const passes = {}, objects = {};
    const tally = (dict, key, calls, triangles) => {
      const row = dict[key] ??= { calls: 0, triangles: 0 };
      row.calls += calls;
      row.triangles += triangles;
    };
    let scene;
    r.render = function (s, ...args) {
      const before = scene;
      scene = s;
      try { return originalRender.call(this, s, ...args); } finally { scene = before; }
    };
    r.renderBufferDirect = function (camera, s, geo, material, object, group) {
      const before = r.info.render.calls, tris = r.info.render.triangles;
      const result = originalDraw.call(this, camera, s, geo, material, object, group);
      const calls = r.info.render.calls - before, triangles = r.info.render.triangles - tris;
      if (calls === 0) return result;
      const target = r.getRenderTarget();
      const name = camera === e.sun.shadow.camera ? 'shadow'
        : scene === e.scene ? camera !== e.camera ? 'probe'
          : target?.texture.generateMipmaps ? 'transmission' : 'scene'
          : target?.texture.name || 'post';
      tally(passes, name, calls, triangles);
      if (profile && scene === e.scene && camera === e.camera) {
        const path = [];
        for (let node = object; node && node !== scene; node = node.parent) if (node.name) path.unshift(node.name);
        tally(objects, [name, path.join('/') || object.type, material.name || material.type].join(' | '), calls, triangles);
      }
      return result;
    };
    try {
      r.info.autoReset = false;
      r.info.reset();
      await new Promise((res) => requestAnimationFrame(res));
      const { calls, triangles, points } = r.info.render;
      return { calls, triangles, points, passes, ...(profile ? { objects } : {}) };
    } finally {
      r.info.autoReset = originalReset;
      r.render = originalRender;
      r.renderBufferDirect = originalDraw;
    }
  }, profile).catch(() => null);
  if (stats && frame?.passes?.scene) Object.assign(stats, frame.passes.scene);
  const results = [];
  let input;
  for (const a of actions) {
    const g = await app();
    if (a.click) results.push(await g.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return 'missing ' + sel; el.click(); return 'clicked ' + sel; }, a.click).catch((e) => String(e)));
    if (a.eval) results.push(await g.evaluate(a.eval).catch((e) => 'error ' + String(e)));
    if (a.waitFor) await g.waitForSelector(a.waitFor, { timeout: 45000 });
    if (a.touch) {
      input ??= await context.newCDPSession(page);
      for (const [i, points] of a.touch.entries()) {
        const type = points.length === 0 ? 'touchEnd' : i === 0 ? 'touchStart' : 'touchMove';
        const touchPoints = points.map(([x, y], id) => ({ x, y, id }));
        await input.send('Input.dispatchTouchEvent', { type, touchPoints });
      }
    }
    if (a.pointer) {
      const points = typeof a.pointer === 'string' ? await g.evaluate(a.pointer) : a.pointer;
      if (!points.length || points.some((point) => point.length !== 2 || !point.every(Number.isFinite))) {
        throw new Error('Pointer action must give viewport coordinates');
      }
      if (phone) {
        input ??= await context.newCDPSession(page);
        for (const [i, [x, y]] of points.entries()) {
          await input.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] });
        }
      } else {
        await page.mouse.move(...points[0]);
        await page.mouse.down();
        for (const point of points.slice(1)) await page.mouse.move(...point);
      }
      if (a.during) results.push(await g.evaluate(a.during).catch((e) => 'error ' + String(e)));
      if (a.duringShot) {
        await g.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await takeScreenshot(g, a.duringShot);
      }
      if (phone) {
        await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.up();
      }
    }
    if (a.wait) await page.waitForTimeout(a.wait);
    if (a.shot) await takeScreenshot(g, a.shot);
  }
  if (shot) await takeScreenshot(f, shot);
  const timing = await f.evaluate(() => {
    const mark = (name) => performance.getEntriesByName(name)[0]?.startTime ?? null;
    const firstFrameMs = mark('first-scene-frame'), readyMs = mark('scene-ready'), settledMs = mark('scene-settled');
    const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
      .filter((e) => e.transferSize > 0);
    return { firstFrameMs, readyMs, settledMs, openingTextures: performance.getEntriesByName('opening-textures')[0]?.detail ?? [], entries: entries.map((e) => ({
      path: new URL(e.name).pathname, bytes: e.encodedBodySize, startMs: e.startTime, endMs: e.responseEnd,
    })) };
  });
  const category = (path) => {
    if (path.startsWith('/assets/models/')) return path.endsWith('.json') ? 'modelGeometry' : 'modelTextures';
    return path.match(/^\/assets\/(tex|trees|art|lightmaps|atmosphere|thumbs|previews)\//)?.[1] ?? 'app';
  };
  const group = (rows) => {
    const totals = { all: { count: 0, bytes: 0 } };
    for (const row of rows) {
      for (const key of ['all', category(row.path)]) {
        const bucket = totals[key] ??= { count: 0, bytes: 0 };
        bucket.count++;
        bucket.bytes += row.bytes;
      }
    }
    return totals;
  };
  const repeated = new Map();
  for (const row of downloads) repeated.set(row.path, (repeated.get(row.path) ?? 0) + 1);
  const { entries, ...marks } = timing;
  const transfers = {
    firstFrame: group(entries.filter((row) => row.endMs <= timing.firstFrameMs)),
    ready: group(entries.filter((row) => row.endMs <= timing.readyMs)),
    settled: timing.settledMs === null ? null : group(entries.filter((row) => row.endMs <= timing.settledMs)),
    total: group(entries),
    duplicates: [...repeated].filter(([, count]) => count > 1),
    ...(requestLog ? { requests: entries } : {}),
  };
  const out = { home, view, phone, framed, network, ready, loadS, ...marks, transfers, stages, stats, frame, results, missing, log: [...new Set(log)].slice(0, 25) };
  console.log(JSON.stringify(out, null, 1));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
  await browser.close();
  artifact.server.close();
  viewer?.server.close();
  process.exit(ready ? 0 : 2);
})();
