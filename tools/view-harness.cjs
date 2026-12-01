const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');

const CSP = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

async function openViewer({
  dist, home = 'woodland-modern', view, q, qs = '', width = 1280, height = 760, phone, framed = true, network,
  offline = false, headless = offline, customHome, renderGapMs = 0, collectFrames = false, graphics = 'swiftshader', freezeOpening = false, deviceScaleFactor = phone ? 2 : 1,
}) {
  // SwiftShader runs the WebGL scene. Use software page compositing on Xvfb
  // to keep frame presentation and screenshot capture responsive under load.
  const browser = await chromium.launch({
    headless,
    args: ['--ignore-gpu-blocklist', ...(graphics === 'mesa' ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
      '--disable-gpu-watchdog', '--disable-gpu-compositing',
      ...(offline ? ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] : [])],
  });
  const ctxOpts = phone ? { ...devices['iPhone 13'], deviceScaleFactor } : { viewport: { width, height }, deviceScaleFactor };
  const context = await browser.newContext({ ...ctxOpts, ...(offline ? { serviceWorkers: 'block' } : {}) });
  const page = await context.newPage();
  const log = [], missing = [], downloads = [];
  const serve = async (handler) => {
    const server = http.createServer(handler);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { server, origin: `http://127.0.0.1:${server.address().port}` };
  };
  const asset = (pathname) => {
    const file = path.resolve(dist, '.' + pathname);
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      missing.push(pathname);
      return null;
    }
    if (offline && !fs.realpathSync(file).startsWith(dist + path.sep)) return null;
    const body = fs.readFileSync(file);
    const headers = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'content-length': String(body.length), 'cache-control': 'public, max-age=3600' };
    if (file.endsWith('.html')) headers['content-security-policy'] = CSP;
    downloads.push({ path: pathname, bytes: body.length });
    return { body, headers };
  };
  const artifact = offline ? { origin: 'http://cuby-preview.invalid' } : await serve((req, res) => {
    const result = asset(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!result) return res.writeHead(404).end();
    res.writeHead(200, result.headers).end(result.body);
  });
  if (offline) await context.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== artifact.origin || req.method() !== 'GET') return route.abort('blockedbyclient');
    const result = asset(decodeURIComponent(url.pathname));
    return route.fulfill(result ?? { status: 404 });
  });
  if (customHome) await page.addInitScript(({ origin, spec }) => {
    if (location.origin !== origin) return;
    localStorage.setItem('cuby-live:spec:' + spec.id, JSON.stringify(spec));
  }, { origin: artifact.origin, spec: customHome });
  const query = new URLSearchParams(qs);
  query.set('home', home);
  if (view !== undefined) query.set('view', view);
  if (q) query.set('q', q);
  const src = `${artifact.origin}/index.html?${query}`;
  const viewer = framed && !offline ? await serve((req, res) => {
    if (req.url !== '/') { res.writeHead(204).end(); return; }
    res.writeHead(200, { 'content-type': 'text/html' }).end(
      `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#111}iframe{border:0;width:100%;height:100%;display:block}</style>` +
      `<iframe id=a sandbox="allow-scripts allow-same-origin allow-downloads allow-popups" allow="fullscreen; clipboard-write" src="${src.replaceAll('&', '&amp;')}"></iframe>`);
  }) : null;
  if (network === 'mobile') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 80, downloadThroughput: 1_250_000, uploadThroughput: 250_000, connectionType: 'cellular4g'
    });
  }
  await page.addInitScript(({ origin, renderGapMs, collectFrames, freezeOpening }) => {
    if (location.origin !== origin) return;
    performance.setResourceTimingBufferSize(2000);
    let engine;
    Object.defineProperty(window, 'engine', {
      configurable: true,
      get: () => engine,
      set(value) {
        engine = value;
        if (freezeOpening) engine.renderPaused = true;
        const render = engine.post.render;
        if (renderGapMs) window.unthrottleQa = () => { engine.post.render = render; };
        let marked = false;
        let nextDraw = 0;
        let drawnHome;
        engine.post.render = function (...args) {
          if (performance.now() < nextDraw && drawnHome === engine.home && !engine.capturing) return;
          const info = engine.renderer.info;
          const autoReset = info.autoReset;
          if (collectFrames) { info.autoReset = false; info.reset(); }
          let result;
          try { result = render.apply(this, args); }
          finally { info.autoReset = autoReset; }
          if (collectFrames) {
            const { calls, triangles } = info.render;
            window.qaFrame = { home: engine.spec?.id, calls, triangles, ms: performance.now() };
          }
          nextDraw = performance.now() + renderGapMs;
          drawnHome = engine.home;
          if (!marked && engine.home && engine.terrain && engine.scene.getObjectByName('atmosphere')?.visible) {
            marked = true;
            performance.mark('first-scene-frame');
            if (!renderGapMs && !collectFrames) engine.post.render = render;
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
  }, { origin: artifact.origin, renderGapMs, collectFrames, freezeOpening });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`[${m.type()}] ${m.text().slice(0, m.type() === "error" ? 1500 : 220)}`); });
  page.on('pageerror', (e) => log.push('[pageerror] ' + String(e).slice(0, 220)));

  const app = async () => viewer ? (page.frames().find((f) => f.url().startsWith(artifact.origin)) ?? page.mainFrame()) : page.mainFrame();
  async function takeScreenshot(frame, file, timeout = 120000) {
    // Chromium reads the last composited frame. Pause drawing so software GL
    // can finish any queued work before taking a page screenshot.
    const resume = await frame.evaluate(() => {
      const engine = window.engine;
      if (!engine || engine.renderPaused) return false;
      engine.renderPaused = true;
      return true;
    });
    try {
      await page.screenshot({ path: file, timeout });
    } finally {
      if (resume) await frame.evaluate(() => { window.engine.renderPaused = false; });
    }
  }
  const navigate = () => page.goto(viewer?.origin ?? src, { waitUntil: 'domcontentloaded' });
  async function close() {
    await browser.close();
    artifact.server?.close();
    viewer?.server.close();
  }
  return { browser, context, page, app, takeScreenshot, navigate, close, origin: artifact.origin, log, missing, downloads };
}

// Run the same frame path as RAF, including shadow refresh and sliced room probes.
async function settleViewer(frame, { frames = 8, maxSettleFrames = 10, measureMotion = false, profile = false, alreadySettled = false, captureCanvas = false } = {}) {
  return frame.evaluate(async ({ frames, maxSettleFrames, measureMotion, profile, alreadySettled, captureCanvas }) => {
    const e = window.engine;
    if (!e) return null;
    if (e.renderer.getContext().isContextLost()) throw new Error('WebGL context was lost before capture');
    const paused = e.renderPaused;
    e.renderPaused = true;
    const info = e.renderer.info;
    const reset = info.autoReset;
    try {
      if (e.hourChangedAt) e.updateSkyEnvironment();
      e.settleExposure();
      const pending = () => e.shadowsDirty || e.renderer.shadowMap.needsUpdate || !!e.probes?.currentPending;
      let settledFrames = 0;
      while ((!alreadySettled && settledFrames === 0) || (pending() && settledFrames < maxSettleFrames)) {
        e.renderFrame(1 / 10);
        settledFrames++;
      }
      e.settleExposure();
      info.autoReset = false;
      const gl = e.renderer.getContext();
      const measuredFrame = () => {
        info.reset();
        const start = performance.now();
        const renderer = e.renderer;
        const render = renderer.render;
        const renderDirect = renderer.renderBufferDirect;
        const draws = {};
        let furnitureDraws = 0;
        if (profile) renderer.render = function (scene, camera) {
          const before = info.render.calls;
          const target = this.getRenderTarget();
          try { return render.call(this, scene, camera); }
          finally {
            const key = target?.texture.name || (scene === e.scene ? 'scene' : 'fullscreen');
            draws[key] = (draws[key] ?? 0) + info.render.calls - before;
          }
        };
        if (profile) renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
          const before = info.render.calls;
          renderDirect.call(this, camera, scene, geometry, material, object, group);
          if (camera !== e.camera || before === info.render.calls) return;
          for (let node = object; node; node = node.parent) {
            if (node !== e.furnitureRoot) continue;
            furnitureDraws += info.render.calls - before;
            break;
          }
        };
        try {
          e.renderFrame(1 / 60);
          gl.finish();
          const { calls, triangles } = info.render;
          return { calls, triangles, ms: performance.now() - start, ...(profile && { draws, furnitureDraws }) };
        } finally {
          renderer.render = render;
          renderer.renderBufferDirect = renderDirect;
        }
      };
      let motion;
      if (measureMotion) {
        e.stillFrames = 0;
        e.stillLens = '';
        motion = measuredFrame();
      }
      for (let i = 0; i < frames; i++) e.renderFrame(1 / 60);
      const measured = measuredFrame();
      if (gl.isContextLost()) throw new Error('WebGL context was lost during capture');
      return {
        ...measured, ...(captureCanvas && { png: e.canvas.toDataURL('image/png') }), motion, settledFrames, settled: !pending(), appliedProbe: e.probes?.applied ?? null,
        exposure: e.exposureNow, strength: e.lightmaps?.strength ?? 0, elevation: e.sunElevation,
        size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      };
    } finally {
      info.autoReset = reset;
      e.renderPaused = paused;
    }
  }, { frames, maxSettleFrames, measureMotion, profile, alreadySettled, captureCanvas });
}

module.exports = { openViewer, settleViewer };
