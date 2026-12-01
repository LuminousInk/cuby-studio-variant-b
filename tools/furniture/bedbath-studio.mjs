// Usage: node tools/furniture/bedbath-studio.mjs <model-directory> <shot-directory> <views.json> [phone]
// views.json is an array of { key, yaw, elevation?, lift? }, with yaw from +Z towards +X.
import { build } from '../../live/node_modules/vite/dist/node/index.js'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const [assetDirectory, shotDirectory, viewsFile, mode] = process.argv.slice(2)
if (!viewsFile) throw new Error('Pass the model directory, screenshot directory and view list')
const views = JSON.parse(await readFile(viewsFile, 'utf8'))
const app = fileURLToPath(new URL('../../live/', import.meta.url))
const result = await build({
  root: app,
  configFile: false,
  plugins: [{
    name: 'furniture-studio',
    resolveId(id) { if (id === resolve(app, 'furniture-studio')) return '\0furniture-studio' },
    load(id) {
      if (id !== '\0furniture-studio') return
      return readFile(new URL('./bedbath-studio-browser.js', import.meta.url), 'utf8')
    },
  }],
  logLevel: 'error',
  build: { write: false, lib: { entry: 'furniture-studio', formats: ['es'] } },
})
const script = (Array.isArray(result) ? result[0] : result).output.find((file) => file.type === 'chunk').code
const csp = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'"
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (path === '/') {
    const origin = 'http://127.0.0.1:' + server.address().port
    return res.writeHead(200, { 'Content-Type': 'text/html' }).end(
      '<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{display:block;border:0;width:100vw;height:100vh}</style>' +
      '<iframe sandbox="allow-scripts allow-same-origin" src="' + origin + '/studio"></iframe>',
    )
  }
  if (path === '/favicon.ico') return res.writeHead(204).end()
  if (path === '/studio') return res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': csp }).end(
    '<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;overflow:hidden}</style><script type="module" src="/studio.js"></script>',
  )
  if (path === '/studio.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(script)
  const name = /^\/assets\/models\/([\w-]+\.json)$/.exec(path)?.[1]
  const file = name && await readFile(resolve(assetDirectory, name)).catch(() => null)
  if (file) return res.writeHead(200, { 'Content-Type': 'application/json' }).end(file)
  return res.writeHead(404).end()
})

await mkdir(shotDirectory, { recursive: true })
await new Promise((done) => server.listen(0, '127.0.0.1', done))
let browser
try {
  browser = await chromium.launch({
    headless: false,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu-compositing', '--renderer-process-limit=2', '--num-raster-threads=1'],
  })
  const phone = mode === 'phone'
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 286 } : { width: 700, height: 500 },
    deviceScaleFactor: 1,
    isMobile: phone,
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (event) => { if (event.type() === 'error') errors.push(event.text()) })
  await page.goto('http://localhost:' + server.address().port)
  const frame = page.frames().find((candidate) => candidate.url().endsWith('/studio'))
  await frame.waitForFunction(() => typeof window.renderFurniture === 'function')
  const stats = []
  for (const view of views) {
    const { key } = view
    const { png, ...counts } = await frame.evaluate((view) => window.renderFurniture(view), view)
    const encoded = png.split(',')[1]
    // Chromium may return "data:," when canvas readback is unavailable.
    const capture = encoded ? Buffer.from(encoded, 'base64') : await frame.locator('canvas').screenshot()
    await writeFile(resolve(shotDirectory, key + '.png'), capture)
    stats.push({ key, ...counts })
  }
  await writeFile(resolve(shotDirectory, 'render-stats.json'), JSON.stringify({ stats, errors }, null, 2) + '\n')
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await browser?.close()
  server.closeAllConnections()
  await new Promise((done) => server.close(done))
}
