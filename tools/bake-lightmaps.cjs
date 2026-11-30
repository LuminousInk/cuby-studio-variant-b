// BAKE_PYTHON=/tmp/cuby-cycles/bin/python node tools/bake-lightmaps.cjs [home ...]
// Production defaults are 22 texels/m and 512 samples with adaptive sampling.
// Resume an interrupted bake with --from-cache --resume and the same cache and settings.
const { chromium } = require('playwright')
const { deflateRawSync } = require('node:zlib')
const { mkdir, readFile, readdir, writeFile, rename, rm } = require('node:fs/promises')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { randomUUID } = require('node:crypto')
const { parseArgs } = require('node:util')
const { spawn } = require('node:child_process')

const root = resolve(__dirname, '../live')
const publicDir = join(root, 'public/assets/lightmaps')
const { values, positionals: homes } = parseArgs({
  allowPositionals: true,
  options: {
    cache: { type: 'string', default: '/tmp/cuby-lightmaps' },
    density: { type: 'string' },
    threads: { type: 'string', default: '4' },
    budget: { type: 'string', default: '1500000' },
    'samples-golden': { type: 'string' },
    'samples-day': { type: 'string' },
    'export-only': { type: 'boolean' },
    'from-cache': { type: 'boolean' },
    resume: { type: 'boolean' },
    'publish-cache': { type: 'boolean' },
  },
})
const cache = resolve(values.cache)
const python = process.env.BAKE_PYTHON ?? '/tmp/cuby-cycles/bin/python'
const threads = Number(values.threads)
if (![values.density, threads, values.budget, values['samples-golden'], values['samples-day']]
  .every((v) => v === undefined || (Number.isInteger(Number(v)) && Number(v) > 0))) throw new Error('Invalid bake settings')
if (!homes.every((name) => /^[\w-]+$/.test(name))) throw new Error('Invalid home ID')

async function exportScenes() {
  const { createServer } = await import(pathToFileURL(join(root, 'node_modules/vite/dist/node/index.js')))
  const atlasPath = join(root, 'node_modules/xatlasjs/dist/node')
  const { Api } = await import(pathToFileURL(join(atlasPath, 'api.mjs')))
  const atlas = await new Promise((ready) => {
    const instance = new (Api(require(join(atlasPath, 'xatlas.js'))))(() => ready(instance))
  })
  const server = await createServer({
    root,
    cacheDir: join(cache, 'vite'),
    plugins: [{
      name: 'resolve-bake-dependencies',
      enforce: 'pre',
      resolveId(id, importer) {
        if (importer?.endsWith('/bake-lightmaps.browser.js') && /^three(?:\/|$)/.test(id)) {
          return this.resolve(id, join(root, 'index.html'), { skipSelf: true })
        }
      },
    }],
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false, fs: { allow: [resolve(root, '..')] } },
  })
  let browser
  try {
    await server.listen()
    const { port } = server.httpServer.address()
    browser = await chromium.launch({
      channel: 'chromium',
      args: ['--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    })
    const page = await browser.newPage()
    const exported = []
    page.on('console', (message) => console.log(message.text()))
    page.on('pageerror', (error) => console.error(error))
    await page.exposeFunction('unwrapLightmap', (meshes, rate, padding) => unwrap(atlas, meshes, rate, padding))
    await page.exposeFunction('writeBakeInput', (home, file, base64) => writeInput(home, file, Buffer.from(base64, 'base64')))
    await page.exposeFunction('writeBakeLayout', async (home, manifest, rows, presets) => {
      await writeLayout(home, manifest, rows, presets)
      exported.push(home)
    })
    await page.route('**/__lightmap_bake__', (route) => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><script type="module" src="/@fs' + join(__dirname, 'bake-lightmaps.browser.js') + '"></script>',
    }))
    await page.goto(`http://127.0.0.1:${port}/__lightmap_bake__`)
    await page.waitForFunction(() => typeof window.exportLightmaps === 'function', null, { timeout: 60_000 })
    await page.evaluate(({ homes, density }) => window.exportLightmaps(homes, { density }),
      { homes, density: values.density === undefined ? undefined : Number(values.density) })
    return [...new Set(exported.map((key) => key.split('/')[0]))]
  } finally {
    await browser?.close()
    await server.close()
  }
}

function unwrap(atlas, meshes, density, padding = 5) {
  atlas.createAtlas()
  try {
    const indicesByMesh = new Map(meshes.map(({ id, indices }) => [id, indices]))
    for (const { id, positions, normals, indices } of meshes) {
      if (positions.length / 3 > 65535) throw new Error(`${id} exceeds xatlas's 16-bit input`)
      if (!atlas.addMesh(Uint16Array.from(indices), Float32Array.from(positions), Float32Array.from(normals), null, id, true)) {
        throw new Error(`Could not unwrap ${id}`)
      }
    }
    const result = atlas.generateAtlas({}, { texelsPerUnit: density, padding, maxChartSize: 768 })
    if (result.atlasCount !== 1) throw new Error(`Expected a single atlas, got ${result.atlasCount}`)
    const rows = result.meshes.map((mesh) => {
      const original = indicesByMesh.get(mesh.mesh)
      if (mesh.index.length !== original.length || mesh.index.some((value, i) => mesh.oldIndexes[value] !== original[i])) {
        throw new Error(`xatlas changed triangle order for ${mesh.mesh}`)
      }
      return { id: mesh.mesh, remap: Array.from(mesh.oldIndexes), index: Array.from(mesh.index), uv: Array.from(mesh.vertex.coords1) }
    })
    return { width: result.width, height: result.height, meshes: rows }
  } finally {
    atlas.destroyAtlas()
  }
}

async function writeInput(home, file, bytes) {
  const directory = join(cache, home)
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, file), bytes)
}

async function writeLayout(home, manifest, rows, presets) {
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
  await Promise.all([
    writeInput(home, 'uv.bin', deflateRawSync(bytes, { level: 9 })),
    writeInput(home, 'manifest.json', JSON.stringify(manifest)),
    writeInput(home, 'presets.json', JSON.stringify(presets)),
  ])
}

async function runCycles(key, publishOnly, budget) {
  const input = join(cache, key)
  const out = join(input, 'result')
  const samples = [values['samples-golden'] ?? '512', values['samples-day'] ?? '512']
  await mkdir(out, { recursive: true })
  await new Promise((resolve, reject) => {
    const args = ['-u', join(__dirname, 'bake-lightmaps.py'), input, out, '--threads', String(threads),
      '--samples', ...samples.map(String), '--budget', String(budget)]
    if (publishOnly) args.push('--pack-only')
    else if (values.resume) args.push('--resume')
    const child = spawn(python, args, {
      stdio: 'inherit', env: { ...process.env, BLENDER_USER_RESOURCES: join(cache, 'blender') },
    })
    child.on('error', reject)
    child.on('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`Cycles failed for ${key} (${signal ?? code})`)))
  })
  const manifest = JSON.parse(await readFile(join(out, 'manifest.json')))
  const presets = Object.keys(JSON.parse(await readFile(join(input, 'presets.json'))))
  const atlases = await Promise.all(manifest.levels.flatMap(({ id }) => presets.map(async (preset) => {
    const name = `${id}-${preset}.webp`
    return [name, await readFile(join(out, name))]
  })))
  return { manifest, atlases, uv: await readFile(join(input, 'uv.bin')) }
}

const LA_BAKE_BUDGET = 6_000_000
const LA_STYLE_BUDGET = LA_BAKE_BUDGET / 5

async function readHomeBakes(home, publishOnly) {
  if (home !== 'la-rebuild') {
    const { manifest, atlases, uv } = await runCycles(home, publishOnly, Number(values.budget))
    return [...atlases, ['uv.bin', uv], ['manifest.json', Buffer.from(JSON.stringify(manifest))]]
  }
  const styles = (await readdir(join(cache, home), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name !== 'result' && /^[\w-]+$/.test(entry.name))
    .map((entry) => entry.name).sort()
  if (styles.length !== 5) throw new Error('Expected five exported LA Rebuild styles')
  const sets = {}
  const atlases = []
  const uv = []
  let offset = 0
  for (const style of styles) {
    const bake = await runCycles(`${home}/${style}`, publishOnly, LA_STYLE_BUDGET)
    if (bake.manifest.style !== style) throw new Error(`Unexpected LA Rebuild style in ${style} cache`)
    sets[style] = { ...bake.manifest, uv: { offset, length: bake.uv.length } }
    offset += bake.uv.length
    uv.push(bake.uv)
    for (const [name, bytes] of bake.atlases) atlases.push([`${style}-${name}`, bytes])
  }
  if (atlases.length !== 10) throw new Error('Expected two atlases per LA Rebuild style')
  return [...atlases, ['uv.bin', Buffer.concat(uv)], ['manifest.json', Buffer.from(JSON.stringify({ styles: sets }))]]
}

async function publishHome(home, publishOnly) {
  const files = await readHomeBakes(home, publishOnly)
  const atlases = files.map(([name]) => name).filter((name) => name.endsWith('.webp'))
  const size = files.reduce((sum, [, data]) => sum + data.length, 0)
  const budget = home === 'la-rebuild' ? LA_BAKE_BUDGET : Number(values.budget)
  if (size > budget) throw new Error(`${home} exceeds the lightmap transfer budget (${size} bytes)`)
  const directory = join(publicDir, home)
  await mkdir(directory, { recursive: true })
  const suffix = `.${randomUUID()}.tmp`
  try {
    await Promise.all(files.map(([name, data]) => writeFile(join(directory, name + suffix), data)))
    for (const [name] of files) await rename(join(directory, name + suffix), join(directory, name))
    const staleAtlases = (await readdir(directory)).filter((name) => name.endsWith('.webp') && !atlases.includes(name))
    await Promise.all(staleAtlases.map((name) => rm(join(directory, name), { force: true })))
  } finally {
    await Promise.all(files.map(([name]) => rm(join(directory, name + suffix), { force: true })))
  }
  console.log(`${home}: ${atlases.length} Cycles atlases, ${size} bytes including UVs and manifest`)
}

async function main() {
  const publishOnly = values['publish-cache']
  const exported = values['from-cache'] || publishOnly ? homes : await exportScenes()
  if (!exported.length) throw new Error('Specify home IDs when reusing cached scenes or atlases')
  if (!values['export-only']) for (const home of exported) await publishHome(home, publishOnly)
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
