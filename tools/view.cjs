// Headed check of the production build the way the artifact viewer runs it:
// a full (non-headless) Chromium on a virtual display, the page inside a cross-origin sandboxed iframe
// served with a strict Content-Security-Policy, optional phone emulation. No server process: files are
// served from live/dist through request interception.
//
//   xvfb-run -a -s "-screen 0 1600x1000x24" node tools/view.cjs --home woodland-modern [--view hero]
//        [--phone] [--noframe] [--q low|medium|high] [--shot out.png] [--settle 3000] [--fps 4000]
//        [--json metrics.json] [--dist path] [--profile]
// Prints stage timings, scene and frame totals, fps, heap and console errors / CSP violations.
// --profile also groups draws by object path and material.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const DIST = path.resolve(opt('dist', path.join(__dirname, '../live/dist')));
const home = opt('home', 'woodland-modern'), view = opt('view', '_'), q = opt('q', null);
const qs = opt('qs', ''); // extra query string, e.g. --qs 'tm=neutral&exp=1.2'
const [width, height] = opt('size', '1280x760').split('x').map(Number);
const phone = !!opt('phone', false), framed = !opt('noframe', false);
const profile = !!opt('profile', false);
const shot = opt('shot', null), settle = +opt('settle', 3000), fpsMs = +opt('fps', 4000), jsonOut = opt('json', null);
// --actions '[{"click":".sel"},{"eval":"js"},{"wait":ms},{"shot":"out.png"}]' run in the app frame after loading.
// {"touch":[[[x,y]],[[x2,y2]],[]]} dispatches a touch gesture in viewport CSS pixels. Each frame can include multiple fingers.
const actions = JSON.parse(opt('actions', '[]'));
const CSP = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

(async () => {
  const browser = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-watchdog'] }); // software GPU: no watchdog resets on slow frames
  const ctxOpts = phone ? { ...devices['iPhone 13'], deviceScaleFactor: 2 } : { viewport: { width, height } };
  const context = await browser.newContext(ctxOpts);
  const page = await context.newPage();
  const log = [], missing = [];
  // viewer shell (outer origin) and artifact files (inner origin with CSP)
  await page.route('http://viewer.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body:
    `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#111}iframe{border:0;width:100%;height:100%;display:block}</style>` +
    `<iframe id=a sandbox="allow-scripts allow-same-origin allow-downloads allow-popups" allow="fullscreen; clipboard-write" src="http://artifact.test/index.html?home=${home}&view=${view}${q ? '&q=' + q : ''}${qs ? '&' + qs : ''}"></iframe>` }));
  await page.route('http://artifact.test/**', (route) => {
    const u = new URL(route.request().url());
    const p = path.join(DIST, decodeURIComponent(u.pathname));
    if (!p.startsWith(DIST) || !fs.existsSync(p)) { missing.push(u.pathname); return route.fulfill({ status: 404, body: '' }); }
    const headers = { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' };
    if (p.endsWith('.html')) headers['content-security-policy'] = CSP;
    route.fulfill({ status: 200, body: fs.readFileSync(p), headers });
  });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`[${m.type()}] ${m.text().slice(0, m.type() === "error" ? 1500 : 220)}`); });
  page.on('pageerror', (e) => log.push('[pageerror] ' + String(e).slice(0, 220)));

  const url = framed ? 'http://viewer.test/' : `http://artifact.test/index.html?home=${home}&view=${view}${q ? '&q=' + q : ''}${qs ? '&' + qs : ''}`;
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const app = async () => framed ? (page.frames().find((f) => f.url().startsWith('http://artifact.test')) ?? page.mainFrame()) : page.mainFrame();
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
  await page.waitForTimeout(settle);
  const f = await app();
  const stats = await f.evaluate(async (ms) => {
    const e = window.engine; if (!e) return null;
    const r = e.renderer, info = r.info;
    let frames = 0; const t = performance.now();
    await new Promise((res) => { const tick = () => { frames++; if (performance.now() - t < ms) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    let meshes = 0, instanced = 0, instances = 0;
    e.scene.traverse((o) => { if (o.isMesh) { meshes++; if (o.isInstancedMesh) { instanced++; instances += o.count; } } });
    return { fps: +(frames * 1000 / (performance.now() - t)).toFixed(1), calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, programs: (info.programs || []).length, heapMB: mem, meshes, instanced, instances, tier: e.quality && e.quality.tier, canvas: [r.domElement.width, r.domElement.height] };
  }, fpsMs).catch((err) => ({ error: String(err) }));
  // one frame's totals across every pass (scene, shadows, AO, post)
  const frame = await f.evaluate(async (profile) => {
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
    if (a.touch) {
      input ??= await context.newCDPSession(page);
      for (const [i, points] of a.touch.entries()) {
        const type = points.length === 0 ? 'touchEnd' : i === 0 ? 'touchStart' : 'touchMove';
        const touchPoints = points.map(([x, y], id) => ({ x, y, id }));
        await input.send('Input.dispatchTouchEvent', { type, touchPoints });
      }
    }
    if (a.wait) await page.waitForTimeout(a.wait);
    if (a.shot) await page.screenshot({ path: a.shot, timeout: 120000 });
  }
  if (shot) await page.screenshot({ path: shot, timeout: 120000 });
  const out = { home, view, phone, framed, ready, loadS, stages, stats, frame, results, missing, log: [...new Set(log)].slice(0, 25) };
  console.log(JSON.stringify(out, null, 1));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
  await browser.close();
  process.exit(ready ? 0 : 2);
})();
