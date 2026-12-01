// Run from repo root with Playwright on NODE_PATH and Chromium installed.
// node tools/furniture-tables-2-studio.cjs <model-dir> <sheet-config.json> <output-dir>
const { chromium } = require('playwright');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const repo = resolve(__dirname, '..');
const app = createRequire(resolve(repo, 'live/package.json'));
const [modelDir, sheetConfig, outputDir] = process.argv.slice(2).map((arg) => resolve(arg));
const sheets = JSON.parse(readFileSync(sheetConfig, 'utf8'));
mkdirSync(outputDir, { recursive: true });

const html = (columns) => `<!doctype html>
<html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1">
<meta charset="utf-8"><title>Furniture studio</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#faf8f4;font:14px system-ui,sans-serif;color:#27221e}
h1{font-size:20px;margin:16px 14px}
main{display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:8px;padding:0 12px 12px}
figure{margin:0;background:#eee9e2;min-width:0}figure[data-error]{background:#fba}
img{width:100%;height:auto;display:block}
figcaption{padding:6px 6px 8px;min-height:30px;overflow-wrap:anywhere}
@media (max-width:450px){body{font-size:12px}main{padding:0 8px 8px;gap:6px}h1{font-size:16px;margin:12px 8px}}
</style></head><body><h1></h1><main></main>
<script type="module" src="/tools/furniture-tables-2-studio.ts"></script></body></html>`;

async function run() {
  const { createServer } = await import(pathToFileURL(app.resolve('vite')));
  let current;
  const server = await createServer({
    configFile: false, root: repo, publicDir: false,
    cacheDir: resolve(outputDir, '.vite-studio'),
    resolve: { alias: [
      { find: /^three$/, replacement: app.resolve('three').replace(/three\.cjs$/, 'three.module.js') },
      { find: /^three\/examples\/jsm\//, replacement: resolve(repo, 'live/node_modules/three/examples/jsm') + '/' },
    ] },
    server: { host: '127.0.0.1', hmr: false, port: 0, watch: null, fs: { allow: [repo, resolve(app.resolve('three'), '../..')] } },
    plugins: [{
      name: 'furniture-studio',
      configureServer(vite) {
        vite.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'",
            });
            return res.end(html(current.columns));
          }
          if (req.url === '/studio-data') return res.end(JSON.stringify(current));
          const model = /^\/studio-assets\/models\/([a-z\d_-]+\.json)$/.exec(req.url);
          if (!model) return next();
          const proposed = resolve(modelDir, model[1]);
          const existing = resolve(repo, 'live/public/assets/models', model[1]);
          const file = existsSync(proposed) ? proposed : existing;
          if (!existsSync(file)) return res.writeHead(404).end();
          return res.writeHead(200, { 'Content-Type': 'application/json' }).end(readFileSync(file));
        });
      },
    }],
  });
  await server.listen();
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  console.log('Studio listening on', origin);
  try {
    const browser = await chromium.launch({
      executablePath: process.env.CUBY_CHROMIUM,
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-watchdog', '--disable-background-networking'],
    });
    try {
      for (const sheet of sheets) {
        current = sheet;
        const page = await browser.newPage({ viewport: { width: sheet.width, height: 844 }, deviceScaleFactor: 1 });
        const errors = [];
        page.on('pageerror', (error) => { errors.push(error.message); console.error(error.message); });
        page.on('console', (message) => {
          if (message.type() !== 'error') return;
          errors.push(message.text());
          console.error(message.text());
        });
        await page.goto(origin);
        await page.waitForFunction(() => document.body.dataset.ready === 'true', undefined, { timeout: 120000 });
        const tiles = await page.evaluate(() => window.furnitureDiagnostics);
        await page.screenshot({ path: resolve(outputDir, sheet.file + '.png'), fullPage: true, timeout: 120000 });
        writeFileSync(resolve(outputDir, sheet.file + '.json'), JSON.stringify({ tiles, errors }, null, 2) + '\n');
        console.log(sheet.file, tiles.length, 'tiles', errors.length, 'browser errors');
        await page.close();
      }
    } finally { await browser.close(); }
  } finally { await server.close(); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
