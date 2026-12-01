// Run with node tools/furniture-seating/studio.mjs <input.json> <output-dir> <audit|shortlist|desktop|phone|detail> [model-dir]
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { build } from '../../live/node_modules/vite/dist/node/index.js'
import sharp from '../../assets-pipeline/node_modules/sharp/dist/index.cjs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const root = fileURLToPath(new URL('../../', import.meta.url))
const [input, output, mode, models = join(root, 'live/public/assets/models')] = process.argv.slice(2)
const rows = JSON.parse(await readFile(input, 'utf8'))
const dir = await mkdtemp(join(tmpdir(), 'seating-studio-'))
const phone = mode === 'phone'
const close = mode === 'detail'
const measure = mode === 'audit' || mode === 'desktop'
const width = phone ? 187 : 365
const height = phone ? 125 : 237
const columns = phone ? 2 : 3
const captionHeight = phone ? 39 : 45
const perSheet = phone ? 8 : mode === 'desktop' || close ? 9 : 12
const publicAssets = join(root, 'live/public/assets')
const mime = { '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }

function caption(row) {
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const font = phone ? 11 : 14
  const detail = phone ? (row.tris50 ? `${row.tris50.toLocaleString()} tris · LOD 50` : '') : (row.detail ?? `${row.tris.toLocaleString()} tris · ${row.textureMax || 'no'} maps`)
  return Buffer.from(`<svg width="${width}" height="${captionHeight}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#f4f0e8"/>
    <text x="10" y="${font + 4}" font-family="sans-serif" font-size="${font}" font-weight="700" fill="#25241f">${escape(row.label ?? row.key)}</text>
    <text x="10" y="${font * 2 + 7}" font-family="sans-serif" font-size="${font - 1}" fill="#605d55">${escape(detail)}</text>
    </svg>`)
}

let browser
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (path === '/favicon.ico') return res.writeHead(204).end()
    if (path === '/') return res.writeHead(200, {
      'Content-Type': 'text/html',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'",
    }).end('<!doctype html><meta name="viewport" content="width=device-width"><script type="module" src="/studio.js"></script>')
    const name = basename(path)
    const base = path === '/studio.js' ? dir : models
    const content = await readFile(join(base, name)).catch(() => readFile(join(publicAssets, 'models', name)))
    res.writeHead(200, { 'Content-Type': mime[extname(name)] ?? 'application/octet-stream' }).end(content)
  } catch {
    res.writeHead(404).end()
  }
})

try {
  await build({
    root: join(root, 'live'),
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: { outDir: dir, lib: { entry: fileURLToPath(new URL('./studio-view.mjs', import.meta.url)), formats: ['es'], fileName: () => 'studio.js' } },
  })
  await mkdir(output, { recursive: true })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch({
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--renderer-process-limit=1', '--num-raster-threads=1'],
  })
  const page = await browser.newPage({ viewport: { width: width + 12, height: height + 12 }, isMobile: phone })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text().slice(0, 260)) })
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.waitForFunction(() => Boolean(window.renderModel))
  const stats = []
  for (let offset = 0; offset < rows.length; offset += perSheet) {
    const group = rows.slice(offset, offset + perSheet)
    const tiles = []
    for (const [index, row] of group.entries()) {
      const { image, ...result } = await page.evaluate(args => window.renderModel(args), {
        key: row.key, yaw: row.yaw, width, height, close, lod: phone, measure,
      }).catch(error => { throw new Error(`Rendering ${row.key}: ${error.message}`, { cause: error }) })
      const top = Math.floor(index / columns) * (height + captionHeight)
      const left = (index % columns) * width
      tiles.push({ input: Buffer.from(image.split(',')[1], 'base64'), top, left })
      tiles.push({ input: caption(row), top: top + height, left })
      stats.push({ key: row.key, ...result })
    }
    const suffix = rows.length > perSheet ? `-${offset / perSheet + 1}` : ''
    await sharp({ create: {
      width: columns * width,
      height: Math.ceil(group.length / columns) * (height + captionHeight),
      channels: 3,
      background: '#f4f0e8',
    } }).composite(tiles).png().toFile(resolve(output, `${mode}${suffix}.png`))
  }
  await writeFile(resolve(output, `${mode}.json`), JSON.stringify({ stats, errors }, null, 2) + '\n')
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await browser?.close()
  server.close()
  await rm(dir, { recursive: true, force: true })
}
