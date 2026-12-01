#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { complete, completePortrait, publicHomeIds, publishManifest, shotFiles } from './catalog.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const app = resolve(root, 'live')
const work = resolve(process.env.CUBY_STILLS_WORK ?? resolve(here, '.work'))
const dist = resolve(process.env.CUBY_STILLS_DIST ?? resolve(work, 'dist'))
const gallery = resolve(root, 'site/demo/public/studio/img')
const python = process.env.CYCLES_PYTHON ?? 'python3'
const { homes: galleryHomes, pairs } = JSON.parse(await readFile(resolve(here, 'shots.json'), 'utf8'))
const usage = 'Usage: node tools/stills/render.mjs <home> <shot-id> | [<home>] --all | [<home>] --portrait | --publish-only [--resume | --force] [--threads 1..3] [--spp N] [--width N] [--time-limit SECONDS] [--preview]'
const { positionals: [homeId, shotId, ...rest], values } = parseArgs({
  allowPositionals: true,
  options: {
    all: { type: 'boolean' }, resume: { type: 'boolean' }, force: { type: 'boolean' }, help: { type: 'boolean' },
    preview: { type: 'boolean' }, portrait: { type: 'boolean' }, threads: { type: 'string', default: '3' }, spp: { type: 'string' },
    width: { type: 'string' }, 'time-limit': { type: 'string', default: '0' },
    'export-only': { type: 'boolean' }, 'publish-only': { type: 'boolean' },
  },
})
if (values.help) {
  console.log(usage)
  process.exit(0)
}
const threads = Number(values.threads)
const portrait = values.portrait
const homes = portrait
  ? Object.entries(JSON.parse(await readFile(resolve(here, 'landing-shots.json'), 'utf8')))
    .map(([id, recipe]) => ({ id, shots: [{ id: `${id}-hero-portrait`, kind: 'exterior', light: 'golden', ...recipe }] }))
  : galleryHomes
const exports = resolve(work, 'exports', portrait ? 'portraits' : '.')
const output = portrait ? resolve(work, 'portraits') : gallery
const samples = Number(values.spp ?? (portrait ? '6' : '10'))
const width = Number(values.width ?? (portrait ? (values.preview ? 360 : 1080) : (values.preview ? 768 : 2400)))
const limit = Number(values['time-limit'])
const selected = homes.filter(({ id }) => !homeId || id === homeId)
if (rest.length || !selected.length
    || (values['publish-only'] ? homeId || portrait || values.all || values.preview || values['export-only']
      : portrait || values.all ? shotId : !homeId || !shotId)
    || values.resume && values.force || !Number.isInteger(threads) || threads < 1 || threads > 3
    || !Number.isInteger(samples) || samples < 1 || !Number.isInteger(width) || width < 16 || width % (portrait ? 9 : 16)
    || portrait && !values.preview && width !== 1080
    || !Number.isFinite(limit) || limit < 0) throw new Error(usage)

let available = new Map()
let cancelled = false
const cancel = () => { cancelled = true }
const queue = (values['publish-only'] ? [] : selected).flatMap((home) => home.shots.filter(({ id }) => !shotId || id === shotId).map((shot) => ({ home, shot })))
if (!queue.length && !values['publish-only']) throw new Error(`Unknown still ${homeId}/${shotId}`)
if (homes.some(({ id, shots }) => !(publicHomeIds.has(id) || portrait && id === 'la-rebuild')
    || shots.some((shot) => !/^[a-z0-9-]+$/.test(shot.id))
    || new Set(shots.map(({ id }) => id)).size !== shots.length)) throw new Error('Invalid public shot catalog')

const priority = ['hero', 'material', 'dusk', 'day']
const rank = ({ shot }) => {
  const i = priority.indexOf(shot.id)
  return i === -1 ? priority.length : i
}
queue.sort((a, b) => rank(a) - rank(b))

function run(command, args, { cwd = root, env = {}, timeout = 900_000 } = {}) {
  return new Promise((accept, reject) => {
    const subprocess = spawn('nice', ['-n', '10', command, ...args], {
      cwd, env: { ...process.env, ...env }, stdio: 'inherit', detached: true,
    })
    const interrupt = () => {
      if (subprocess.pid) {
        try { process.kill(-subprocess.pid, 'SIGKILL') } catch (error) {
          if (error.code !== 'ESRCH') throw error
        }
      }
    }
    const timer = setTimeout(interrupt, timeout)
    const cleanup = () => {
      clearTimeout(timer)
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', interrupt)
    }
    process.once('SIGINT', interrupt)
    process.once('SIGTERM', interrupt)
    subprocess.once('error', (error) => { cleanup(); reject(error) })
    subprocess.once('exit', (code, signal) => {
      cleanup()
      if (code === 0) accept()
      else reject(new Error(`${command} exited with ${signal ?? code}`))
    })
  })
}

const matchingRender = (a, b) => JSON.stringify([a.exterior ?? {}, a.interior]) === JSON.stringify([b.exterior ?? {}, b.interior])
function exportJob(home, shot) {
  const shots = home.shots.filter((candidate) => matchingRender(candidate, shot))
  return {
    home: home.id,
    key: shot.exterior || shot.interior ? `${home.id}-${shots[0].id}` : home.id,
    exterior: shot.exterior ?? {},
    interior: shot.interior,
    shots: shots.map(({ id, camera }) => ({ id, camera })),
  }
}

async function ensureExport(home, shot) {
  const job = exportJob(home, shot)
  const prefix = resolve(exports, job.key)
  const stamp = `${prefix}.settings.json`
  const plan = JSON.stringify(job)
  if (existsSync(prefix + '.glb') && existsSync(prefix + '.json')) {
    const prior = await readFile(stamp, 'utf8').catch(() => null)
    const meta = JSON.parse(await readFile(prefix + '.json', 'utf8'))
    if (prior === plan && meta.site) return prefix
  }
  if (!existsSync(resolve(dist, 'index.html'))) {
    await run('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: app })
  }
  await mkdir(exports, { recursive: true })
  await rm(prefix + '.json', { force: true })
  const planFile = resolve(work, 'export-job.json')
  await writeFile(planFile, JSON.stringify([job]))
  await run(process.execPath, [resolve(root, 'tools/render-presentation.cjs'), dist, '--stills', planFile], {
    env: { CUBY_CAPTURE_OUTPUT: exports },
    timeout: 300_000,
  })
  await writeFile(stamp, plan)
  return prefix
}

const renderEnv = {
  OMP_NUM_THREADS: String(threads),
  OPENBLAS_NUM_THREADS: String(threads),
  MKL_NUM_THREADS: String(threads),
  CUBY_CYCLES_THREADS: String(threads),
  XDG_CONFIG_HOME: resolve(work, 'config'),
  XDG_CACHE_HOME: resolve(work, 'cache'),
}

const plants = resolve(work, 'plants')
const metrics = resolve(work, 'metrics')
const receipts = resolve(work, 'completed')
const renderer = createHash('sha256')
for (const name of ['render.py', 'look.py', 'atmosphere.py', 'site_dressing.py', 'sky_qa.py', 'plant-library.mjs', '../render-panoramas.py']) {
  renderer.update(await readFile(resolve(here, name)))
}
const revision = renderer.digest('hex')

async function ensurePlantLibrary() {
  const stamp = resolve(plants, 'revision')
  if (await readFile(stamp, 'utf8').catch(() => null) === revision) return
  await run(process.execPath, [resolve(here, 'plant-library.mjs'), plants])
  await writeFile(stamp, revision)
}

async function updateLanding(home) {
  const [hero, alternate] = home.landing
  if (!available.get(home.id)?.has(hero)) return
  const alt = available.get(home.id).has(alternate) ? alternate : 'dusk'
  if (!available.get(home.id).has(alt)) return
  const before = resolve(output, shotFiles(home.id, hero)[2400])
  const after = resolve(output, shotFiles(home.id, alt)[2400])
  const landing = resolve(app, 'public/assets/landing', home.id + '.webp')
  const landingHero = resolve(app, 'public/assets/landing', home.id + '-hero.webp')
  const [heroInfo, alternateInfo, ...landingInfo] = await Promise.all([
    stat(before), stat(after), ...[landing, landingHero].map(file => stat(file).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })),
  ])
  if (landingInfo.every(info => info?.mtimeMs >= Math.max(heroInfo.mtimeMs, alternateInfo.mtimeMs))) return
  await run(python, [resolve(here, 'landing.py'), before, after, landing, resolve(app, '.tmp')], { env: renderEnv })
}

await mkdir(work, { recursive: true })
const lock = resolve(work, 'render.lock')
await mkdir(lock).catch(async (error) => {
  if (error.code !== 'EEXIST') throw error
  const owner = Number(await readFile(resolve(lock, 'pid'), 'utf8').catch(() => ''))
  if (owner > 0) {
    try { process.kill(owner, 0) } catch (signalError) {
      if (signalError.code !== 'ESRCH') throw signalError
      await rm(lock, { recursive: true })
      await mkdir(lock)
      return
    }
  }
  throw new Error(`Another still batch owns ${lock}. Remove the lock directory if that process has exited.`)
})
try {
  await writeFile(resolve(lock, 'pid'), String(process.pid))
  process.on('SIGINT', cancel)
  process.on('SIGTERM', cancel)
  let failures = 0
  if (!values['export-only'] && !values['publish-only']) await ensurePlantLibrary()
  if (!values.preview && !values['export-only']) {
    if (!portrait) available = await publishManifest(output, homes, pairs)
    if (values['publish-only']) {
      for (const home of homes) await updateLanding(home)
    } else await mkdir(receipts, { recursive: true })
  }
  for (const { home, shot } of queue) {
    if (cancelled) break
    try {
      const receipt = resolve(receipts, `${home.id}-${shot.id}.json`)
      const recipe = JSON.stringify({ revision, shot, width, samples, limit })
      if (!values.force && !values.preview && !values['export-only'] && await readFile(receipt, 'utf8').catch(() => null) === recipe) {
        const ready = portrait
          ? await completePortrait(resolve(output, shot.id + '.webp'))
          : await complete(output, home.id, shot.id)
        if (ready) {
          console.log(`Skipped ${home.id}/${shot.id} (complete)`)
          if (!portrait) await updateLanding(home)
          continue
        }
      }
      const scene = await ensureExport(home, shot)
      if (values['export-only']) continue
      const info = resolve(work, home.id + '-' + shot.id + '.json')
      await writeFile(info, JSON.stringify(shot))
      const target = portrait ? (values.preview ? resolve(work, 'preview/portraits') : output)
        : resolve(values.preview ? resolve(work, 'preview') : output, home.id)
      console.log(`Rendering ${home.id}/${shot.id} → ${relative(root, target)}`)
      await run(python, [resolve(here, 'render.py'), scene, info, target,
        '--plants', plants, '--home', home.id,
        '--metrics', resolve(metrics, home.id, values.preview ? `${shot.id}-preview.json` : `${shot.id}.json`),
        '--threads', String(threads), '--spp', String(samples), '--width', String(width),
        '--time-limit', String(limit), ...(values.preview ? ['--preview'] : []), ...(portrait ? ['--portrait'] : [])], {
        env: renderEnv, timeout: limit ? (limit + 180) * 1000 : 900_000,
      })
      if (!values.preview) {
        await writeFile(receipt, recipe)
        if (!portrait) {
          available = await publishManifest(output, homes, pairs)
          await updateLanding(home)
        }
      }
    } catch (error) {
      failures++
      console.error(`${home.id}/${shot.id}: ${error.message}`)
    }
  }
  if (cancelled || failures) process.exitCode = cancelled ? 130 : 1
} finally {
  process.off('SIGINT', cancel)
  process.off('SIGTERM', cancel)
  await rm(lock, { recursive: true })
}
