import { createServer } from 'node:http'
import { createReadStream, existsSync } from 'node:fs'
import { access, appendFile, link, mkdir, open, realpath, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { FPS, FRAME_COUNT } from './camera.mjs'
import { renderRoot } from './paths.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const live = resolve(here, '../../live')
const requireLive = createRequire(join(live, 'package.json'))
const forbidden = /(?:^|[/\\])(?:private-assets|docs-private|laRebuild[^/\\]*|privateParcel[^/\\]*|la-rebuild-parcel\.bin)(?:$|[/\\])/i
const contentTypes = {
  '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
}
const usage = `Usage: node tools/aspen-master/render.mjs [--frames a-b[,n,...]] [--width 2560] [--height 1440]
       [--fps 30] [--out "$RENDERS/aspen-master/frames"] [--background] [--gpu]
--gpu uses native GPU ANGLE (d3d11 on Windows) instead of the SwiftShader fallback. Default is unchanged.`

function parseOptions() {
  const { values } = parseArgs({
    options: {
      frames: { type: 'string', default: `0-${FRAME_COUNT - 1}` },
      width: { type: 'string', default: '2560' },
      height: { type: 'string', default: '1440' },
      fps: { type: 'string', default: String(FPS) },
      out: { type: 'string', default: join(renderRoot, 'frames') },
      background: { type: 'boolean' },
      gpu: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) return values
  const width = Number(values.width)
  const height = Number(values.height)
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0)) {
    throw new Error('--width and --height must be positive integers')
  }
  if (Number(values.fps) !== FPS) throw new Error(`The Aspen master runs at ${FPS} fps`)
  const frames = new Set()
  for (const range of values.frames.split(',')) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(range)
    if (!match) throw new Error(`Invalid frame selection: ${range}`)
    const first = Number(match[1])
    const last = Number(match[2] ?? first)
    if (last < first || last >= FRAME_COUNT) throw new Error(`Invalid frame range: ${range}`)
    for (let frame = first; frame <= last; frame++) frames.add(frame)
  }
  return { ...values, frames: [...frames], width, height, out: resolve(values.out) }
}

async function bundleScene() {
  const { build } = await import(pathToFileURL(requireLive.resolve('vite')).href)
  const output = await build({
    root: live,
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    define: { 'import.meta.env.CUBY_PUBLIC': '"1"' },
    resolve: {
      alias: [
        { find: /^three$/, replacement: join(dirname(requireLive.resolve('three')), 'three.module.js') },
        { find: /^@dgreenheck\/ez-tree$/, replacement: join(live, 'node_modules/@dgreenheck/ez-tree/src/lib/index.js') },
      ],
    },
    plugins: [{
      name: 'public-aspen',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './textures' && importer?.endsWith('/@dgreenheck/ez-tree/src/lib/tree.js')) {
          return join(live, 'src/landscape/treeTextures.ts')
        }
        // Aspen never uses the listing branch. Supply its unused exports here
        // so the shared material and furniture modules never load that file.
        if (/(?:^|\/)laRebuildStyles(?:\.ts)?$/.test(source)) return '\0aspen:unused-listing'
        if (source === 'virtual:cuby-model-titles') return '\0aspen:model-titles'
        if (forbidden.test(source)) throw new Error(`Forbidden scene import: ${source}`)
      },
      load(id) {
        if (id === '\0aspen:model-titles') return 'export default {}'
        if (id === '\0aspen:unused-listing') return `
          export const LA_REBUILD_STYLES = []
          export const LA_DEFAULT_STYLE = ''
          export const hasLaInteriors = () => false
          export const laInteriorStyle = () => { throw new Error('Listing styles are unavailable') }
          export const laStyledFurniture = laInteriorStyle
        `
      },
    }],
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      rollupOptions: { input: join(here, 'browser.mjs') },
    },
  })
  const entries = output.output
  return {
    entry: entries.find((item) => item.type === 'chunk' && item.isEntry).fileName,
    files: new Map(entries.map((item) => ['/' + item.fileName, item.code ?? item.source])),
  }
}

async function serveScene() {
  const { entry, files } = await bundleScene()
  const assets = await realpath(join(live, 'public/assets'))
  const html = `<!doctype html><meta charset="utf-8"><title>Aspen master</title>
    <body><script type="module" src="/${entry}"></script></body>`
  const csp = "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:"
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      if (path === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': csp })
        response.end(html)
      } else if (files.has(path)) {
        response.writeHead(200, { 'Content-Type': contentTypes[extname(path)] ?? 'application/octet-stream' })
        response.end(files.get(path))
      } else if (path.startsWith('/assets/') && !forbidden.test(path)) {
        const file = await realpath(resolve(assets, path.slice('/assets/'.length)))
        if (!file.startsWith(assets + sep) || forbidden.test(file)) throw new Error('Asset outside public directory')
        const stream = createReadStream(file)
        stream.once('open', () => {
          response.writeHead(200, { 'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream' })
          stream.pipe(response)
        })
        stream.once('error', () => response.destroy())
      } else {
        response.writeHead(404).end()
      }
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise((done, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', done)
  })
  return { server, origin: `http://127.0.0.1:${server.address().port}` }
}

async function startBackground(out) {
  const pidFile = join(out, 'render.pid')
  const logPath = join(out, 'render.log')
  const log = await open(logPath, 'a')
  try {
    // Node's detached spawn calls setsid on POSIX. Ignore stdin and direct both
    // output streams to a file so closing the terminal leaves the renderer alive.
    const child = spawn(process.execPath, process.argv.slice(1).filter((arg) => arg !== '--background'), {
      detached: true, stdio: ['ignore', log.fd, log.fd],
    })
    await new Promise((done, reject) => {
      child.once('spawn', done)
      child.once('error', reject)
    })
    await writeFile(pidFile, `${child.pid}\n`)
    child.unref()
    console.log(`Aspen renderer PID ${child.pid}\n${pidFile}\n${logPath}`)
  } finally {
    await log.close()
  }
}

function loadPlaywright() {
  const roots = [here, live, '/opt/node-tools']
  for (const root of roots) {
    try {
      return requireLive(requireLive.resolve('playwright', { paths: [root] }))
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error
    }
  }
  throw new Error('Playwright could not be found in the project or /opt/node-tools')
}

async function saveFrame(destination, jpeg) {
  const temporary = `${destination}.${process.pid}.partial`
  try {
    await writeFile(temporary, Buffer.from(jpeg, 'base64'))
    // Publish a complete JPEG and preserve it if another worker wrote it first.
    await link(temporary, destination)
    return true
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    return false
  } finally {
    await rm(temporary, { force: true })
  }
}

async function render({ frames, width, height, out, gpu }) {
  const destination = (frame) => join(out, `${String(frame).padStart(4, '0')}.jpg`)
  const pending = frames.filter((frame) => !existsSync(destination(frame)))
  console.log(`${pending.length} frames to render at ${width}x${height}, ${frames.length - pending.length} existing`)
  if (pending.length === 0) return

  const { chromium } = loadPlaywright()
  const { server, origin } = await serveScene()
  let browser
  try {
    const chromiumPath = '/opt/pw-browsers/chromium'
    const executablePath = gpu ? undefined : await access(chromiumPath).then(() => chromiumPath, () => undefined)
    browser = await chromium.launch({
      executablePath,
      args: gpu
        ? ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
        : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
    })
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' })
    await context.route('**/*', (route) => (
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
    ))
    const page = await context.newPage()
    let sceneError
    page.on('pageerror', (error) => { sceneError ??= error })
    page.on('console', (event) => {
      if (event.type() === 'error' || event.type() === 'warning') {
        console.warn(`Chromium ${event.type()}: ${event.text()}`)
      }
    })
    page.on('response', (response) => {
      if (response.status() >= 400) console.warn(`HTTP ${response.status()}: ${new URL(response.url()).pathname}`)
    })
    await page.goto(origin)
    if (sceneError) throw sceneError
    await page.evaluate(async () => {
      if (!window.aspenMaster) throw new Error('The Aspen browser entry did not load')
      await window.aspenMaster
    })

    for (const frame of pending) {
      const file = destination(frame)
      if (existsSync(file)) continue
      const t = frame / FPS
      const start = performance.now()
      const { jpeg, calls, triangles } = await page.evaluate(async (time) => (await window.aspenMaster)(time), t)
      if (sceneError) throw sceneError
      if (!jpeg) throw new Error(`Canvas returned no JPEG for frame ${frame}`)
      if (!await saveFrame(file, jpeg)) continue
      const seconds = Number(((performance.now() - start) / 1000).toFixed(3))
      const timing = { frame, t, width, height, seconds, calls, triangles, file }
      await appendFile(join(renderRoot, 'timing.jsonl'), JSON.stringify(timing) + '\n')
      console.log(`${file}  ${seconds.toFixed(3)} s`)
    }
  } finally {
    try {
      await browser?.close()
    } finally {
      server.close()
    }
  }
}

async function main() {
  const options = parseOptions()
  if (options.help) {
    console.log(usage)
    return
  }
  await mkdir(renderRoot, { recursive: true })
  await mkdir(options.out, { recursive: true })
  if (options.background) await startBackground(options.out)
  else await render(options)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
