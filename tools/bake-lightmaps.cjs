// xvfb-run -a node tools/bake-lightmaps.cjs [home ...] [--samples 24] [--density 9] [--cpu|--gpu]
const { chromium } = require('playwright')
const { deflateRawSync } = require('node:zlib')
const { mkdir, writeFile, rename, rm } = require('node:fs/promises')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { existsSync, realpathSync } = require('node:fs')
const { randomUUID } = require('node:crypto')

const root = resolve(__dirname, '../live')
const publicDir = join(root, 'public/assets/lightmaps')
const args = process.argv.slice(2)
const homes = []
const options = { samples: 24, density: 9, cpu: !existsSync('/dev/dri/renderD128') }
for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--samples' || arg === '--density') {
    const value = Number(args[++i])
    if (!Number.isInteger(value) || value < 1) throw new Error(`Invalid ${arg}`)
    options[arg.slice(2)] = value
  } else if (arg === '--cpu' || arg === '--gpu') options.cpu = arg === '--cpu'
  else if (/^[\w-]+$/.test(arg)) homes.push(arg)
  else throw new Error(`Unknown argument ${arg}`)
}

async function main() {
  const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')))
  const atlasPath = join(root, 'node_modules/xatlasjs/dist/node')
  const { Api } = await import(pathToFileURL(join(atlasPath, 'api.mjs')))
  const atlas = await new Promise((ready) => {
    const instance = new (Api(require(join(atlasPath, 'xatlas.js'))))(() => ready(instance))
  })
  const tracerSource = realpathSync(join(root, 'node_modules/three-gpu-pathtracer/src'))
  const server = await createServer({
    root,
    resolve: { alias: { '@bake-tracer': tracerSource } },
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false, fs: { allow: [resolve(root, '..'), tracerSource] } },
  })
  let browser
  try {
    await server.listen()
    const { port } = server.httpServer.address()
    const chromiumArgs = ['--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--enable-unsafe-swiftshader']
    chromiumArgs.push(options.cpu ? '--use-angle=swiftshader' : '--use-angle=gl')
    browser = await chromium.launch({ headless: false, args: chromiumArgs })
    const page = await browser.newPage()
    page.on('console', (message) => console.log(message.text()))
    page.on('pageerror', (error) => console.error(error))
    await page.exposeFunction('unwrapLightmap', (meshes, density) => unwrap(atlas, meshes, density))
    await page.exposeFunction('writeLightmaps', writeHome)
    await page.route('**/__lightmap_bake__', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><script type="module" src="/@fs' + join(__dirname, 'bake-lightmaps.browser.js') + '"></script>',
    }))
    await page.goto(`http://127.0.0.1:${port}/__lightmap_bake__`)
    await page.waitForFunction(() => typeof window.bakeLightmaps === 'function', null, { timeout: 60_000 })
    await page.evaluate(({ homes, options }) => window.bakeLightmaps(homes, options), { homes, options })
  } finally {
    await browser?.close()
    await server.close()
  }
}

function unwrap(atlas, meshes, density) {
  atlas.createAtlas()
  try {
    for (const { id, positions, normals, indices } of meshes) {
      if (positions.length / 3 > 65535) throw new Error(`${id} exceeds xatlas's 16-bit input`)
      if (!atlas.addMesh(Uint16Array.from(indices), Float32Array.from(positions), Float32Array.from(normals), null, id, true)) {
        throw new Error(`Could not unwrap ${id}`)
      }
    }
    const result = atlas.generateAtlas({}, { texelsPerUnit: density, padding: 3, maxChartSize: 768 })
    if (result.atlasCount !== 1) throw new Error(`Expected a single atlas, got ${result.atlasCount}`)
    return { width: result.width, height: result.height, meshes: result.meshes.map((mesh) => ({
      id: mesh.mesh, remap: Array.from(mesh.oldIndexes), index: Array.from(mesh.index), uv: Array.from(mesh.vertex.coords1),
    })) }
  } finally {
    atlas.destroyAtlas()
  }
}

async function writeHome(home, manifest, rows, images) {
  const bytes = Buffer.alloc(manifest.geometryBytes)
  let cursor = 0
  for (const { remap, uv, index } of rows) {
    for (let i = 0; i < remap.length; i++) {
      bytes.writeUInt32LE(remap[i], cursor)
      bytes.writeUInt16LE(Math.round(uv[i * 2] * 65535), cursor + 4)
      bytes.writeUInt16LE(Math.round(uv[i * 2 + 1] * 65535), cursor + 6)
      cursor += 8
    }
    for (const value of index) { bytes.writeUInt32LE(value, cursor); cursor += 4 }
  }
  if (cursor !== bytes.length) throw new Error('UV buffer size mismatch')
  const directory = join(publicDir, home)
  const files = [
    ['uv.bin', deflateRawSync(bytes, { level: 9 })],
    ...images.map(({ level, webp }) => [`${level}.webp`, Buffer.from(webp, 'base64')]),
    ['manifest.json', Buffer.from(JSON.stringify(manifest))],
  ]
  const total = files.reduce((sum, [, value]) => sum + value.length, 0)
  if (total > 1_500_000) throw new Error(`${home} exceeds transfer budget (${total} bytes)`)
  await mkdir(directory, { recursive: true })
  const suffix = `.${randomUUID()}.tmp`
  try {
    await Promise.all(files.map(([name, value]) => writeFile(join(directory, name + suffix), value)))
    for (const [name] of files) await rename(join(directory, name + suffix), join(directory, name))
  } finally {
    await Promise.all(files.map(([name]) => rm(join(directory, name + suffix), { force: true })))
  }
  console.log(`${home}: ${total} bytes (${files.map(([name, value]) => `${name} ${value.length}`).join(', ')})`)
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
