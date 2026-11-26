// usage: node shot.cjs <url> <out.png> [w h] [mobile] [waitAfterReadyMs] [actions-json]
const { chromium } = require('playwright');
(async () => {
  const [url, out, w = '1280', h = '720', mobile = '', waitMs = '4000', actions = '[]'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, isMobile: mobile === 'm', hasTouch: mobile === 'm' });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`.slice(0, 600)));
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  try { await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 240000, polling: 1000 }); } catch (e) { logs.push('READY TIMEOUT'); }
  logs.push(`ready after ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  for (const a of JSON.parse(actions)) {
    if (a.eval) logs.push('eval: ' + String(JSON.stringify(await page.evaluate(a.eval))).slice(0, 60000));
    if (a.wait) await page.waitForTimeout(a.wait);
    if (a.shot) await page.screenshot({ path: a.shot, timeout: 180000 });
    if (a.tap) await page.touchscreen.tap(a.tap[0], a.tap[1]);
    if (a.click) await page.mouse.click(a.click[0], a.click[1]);
    if (a.drag) { const [x0, y0, x1, y1] = a.drag; await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); await page.mouse.up(); }
  }
  await page.waitForTimeout(+waitMs);
  await page.screenshot({ path: out, timeout: 180000 });
  const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 3000) requestAnimationFrame(f); else res(n / 3); }; requestAnimationFrame(f); }));
  logs.push('fps ~' + Number(fps).toFixed(2));
  console.log(logs.slice(-60).join('\n'));
  await browser.close();
})();
