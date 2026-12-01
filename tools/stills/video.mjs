#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { copyFile, link, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { maxVideoBytes, publicHomeIds, publishManifest } from './catalog.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const work = resolve(process.env.CUBY_STILLS_WORK ?? resolve(here, '.work'))
const dist = resolve(process.env.CUBY_STILLS_DIST ?? resolve(work, 'dist'))
const python = process.env.CYCLES_PYTHON ?? 'python3'
const ffmpeg = process.env.CUBY_FFMPEG ?? 'ffmpeg'
const { homes, pairs } = JSON.parse(await readFile(resolve(here, 'shots.json'), 'utf8'))
const usage = 'Usage: node tools/stills/video.mjs <home> [--seconds 8] [--fps 12] [--width 960] [--spp 3] [--interpolate | --blend]'
const { positionals: [id, ...rest], values } = parseArgs({
  allowPositionals: true,
  options: {
    seconds: { type: 'string', default: '8' }, fps: { type: 'string', default: '12' },
    width: { type: 'string', default: '960' }, spp: { type: 'string', default: '3' },
    interpolate: { type: 'boolean' }, blend: { type: 'boolean' }, help: { type: 'boolean' },
  },
})
if (values.help) {
  console.log(usage)
  process.exit(0)
}
const home = homes.find(home => home.id === id)
const fps = Number(values.fps), width = Number(values.width), seconds = Number(values.seconds)
const samples = Number(values.spp)
const count = Math.round(fps * seconds)
if (!home || !publicHomeIds.has(id) || rest.length || (values.interpolate && values.blend)
    || !Number.isInteger(fps) || fps < 1 || fps > 24
    || !Number.isInteger(width) || width < 160 || width > 1920 || width % 2
    || !Number.isInteger(samples) || samples < 1 || samples > 8
    || !Number.isFinite(seconds) || seconds <= 0 || seconds > 60 || count < 8) throw new Error(usage)
const height = Math.round(width * 9 / 32) * 2
const encoders = spawnSync(ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 5000 })
if (encoders.status !== 0 || !['libx264', 'libvpx-vp9', 'libwebp'].every(name => encoders.stdout.includes(name))) {
  throw new Error('ffmpeg with libx264, libvpx-vp9 and libwebp is required (or set CUBY_FFMPEG)')
}
const allowed = (await readFile('/proc/self/status', 'utf8')).match(/^Cpus_allowed_list:\s+([^\n]+)/m)[1]
const cpus = allowed.split(',').flatMap(range => {
  const [a, b = a] = range.split('-').map(Number)
  return Array.from({ length: Math.min(3, b - a + 1) }, (_, i) => a + i)
}).slice(0, 3)
const env = { ...process.env, CUBY_CYCLES_THREADS: String(cpus.length), OMP_NUM_THREADS: String(cpus.length),
  OPENBLAS_NUM_THREADS: String(cpus.length), MKL_NUM_THREADS: String(cpus.length),
  XDG_CONFIG_HOME: resolve(work, 'config'), XDG_CACHE_HOME: resolve(work, 'cache') }
const runDir = resolve(work, 'video', home.id, `${count}f-${fps}fps-${width}`)
const ledger = resolve(runDir, 'timing.json')
let timing = []

function start(command, args, timeout, opt = {}) {
  return new Promise((accept, reject) => {
    const child = spawn('nice', ['-n', '10', 'taskset', '-c', cpus.join(','), command, ...args], {
      cwd: opt.cwd ?? root, env: { ...env, ...opt.env }, stdio: opt.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
      detached: true,
    })
    let output = ''
    let stopReason
    child.stdout?.setEncoding('utf8').on('data', part => { output += part })
    const stop = reason => {
      stopReason = reason
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL') } catch (error) {
          if (error.code !== 'ESRCH') throw error
        }
      }
    }
    const interrupt = () => stop('interrupted')
    const timer = setTimeout(() => stop('time budget exhausted'), timeout)
    process.once('SIGINT', interrupt)
    process.once('SIGTERM', interrupt)
    const finish = () => {
      clearTimeout(timer)
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', interrupt)
    }
    child.once('error', error => { finish(); reject(error) })
    child.once('close', (code, signal) => {
      finish()
      if (code === 0 && !stopReason) accept(output)
      else reject(new Error(`${command}: ${stopReason ?? signal ?? `exit ${code}`}`))
    })
  })
}

async function writeJson(path, value) {
  const staged = path + '.partial'
  await writeFile(staged, JSON.stringify(value, null, 2) + '\n')
  await rename(staged, path)
}

async function run(label, command, args, opt = {}) {
  // Charge each active second for all allotted cores, including import and encoding.
  // The limit is conservative even when Cycles or an encoder uses fewer cores.
  const spent = timing.reduce((sum, entry) => sum + entry.wallMs * entry.cores, 0)
  const limit = Math.min(opt.timeout ?? Infinity, (5_400_000 - spent) / cpus.length)
  if (limit <= 0) throw new Error('The 90 CPU-minute budget for this run is exhausted')
  // Reserve the time through the next checkpoint so even a stopped runner is charged.
  const interval = 10_000
  const entry = { stage: label, wallMs: Math.min(limit, interval), cores: cpus.length }
  timing.push(entry)
  await writeJson(ledger, timing)
  const startAt = performance.now()
  const elapsed = () => Math.ceil(performance.now() - startAt)
  let checkpoint = Promise.resolve()
  const timer = setInterval(() => {
    entry.wallMs = Math.min(limit, elapsed() + interval)
    checkpoint = checkpoint.then(() => writeJson(ledger, timing))
  }, interval)
  try {
    return await start(command, args, limit, opt)
  } finally {
    clearInterval(timer)
    await checkpoint
    entry.wallMs = Math.min(limit, elapsed())
    await writeJson(ledger, timing)
  }
}

async function digestFile(path, hash = createHash('sha256')) {
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash
}

async function exportScene(shot) {
  if (!existsSync(resolve(dist, 'index.html'))) {
    await run('build', 'npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir'], { cwd: resolve(root, 'live') })
  }
  const output = resolve(work, 'exports')
  const key = `${home.id}-tour`
  const prefix = resolve(output, key)
  const job = { home: home.id, key, exterior: {}, shots: [{ id: 'hero', camera: shot.camera }],
    tourOptions: { frames: count, fps } }
  const revisions = [resolve(dist, 'index.html'), resolve(root, 'tools/render-presentation.cjs')]
  const source = createHash('sha256')
  for (const path of revisions) await digestFile(path, source)
  const stamp = `${prefix}.tour-build.json`
  const request = { source: source.digest('hex'), job }
  if (existsSync(prefix + '.glb') && existsSync(prefix + '.json')
      && JSON.stringify(JSON.parse(await readFile(stamp, 'utf8').catch(() => 'null'))) === JSON.stringify(request)) return prefix
  await mkdir(output, { recursive: true })
  await rm(prefix + '.json', { force: true })
  const plan = resolve(runDir, 'export-job.json')
  await writeJson(plan, [job])
  await run('export', process.execPath, [resolve(root, 'tools/render-presentation.cjs'), dist, '--stills', plan], {
    env: { CUBY_CAPTURE_OUTPUT: output }, timeout: 300_000,
  })
  await writeJson(stamp, request)
  return prefix
}

function motionFilter(tour) {
  const cuts = [0]
  for (let i = 1; i < tour.length; i++) {
    const [from, to] = [tour[i - 1], tour[i]]
    const metres = Math.hypot(...from.position.map((value, axis) => value - to.position[axis]))
    const yaw = to.yaw - from.yaw
    const angle = Math.hypot(Math.atan2(Math.sin(yaw), Math.cos(yaw)), to.pitch - from.pitch)
    // Rapid turns and jumps are held for one source interval instead of warping room geometry.
    if (from.shot !== to.shot || metres > 0.42 || angle > 0.12) cuts.push(i)
  }
  cuts.push(count)
  const starts = cuts.slice(0, -1)
  const inputs = starts.map((_, i) => `[input${i}]`).join('')
  const outputs = starts.map((_, i) => `[shot${i}]`).join('')
  const parts = [starts.length > 1 ? `[0:v]split=${starts.length}${inputs}` : '[0:v]null[input0]']
  for (const [i, first] of starts.entries()) {
    const last = cuts[i + 1]
    const length = Math.round(last * 24 / fps) - Math.round(first * 24 / fps)
    const resample = last - first > 1
      ? 'minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd_threshold=4'
      : 'fps=24'
    parts.push(`[input${i}]trim=start_frame=${first}:end_frame=${last},setpts=PTS-STARTPTS,`
      + `tpad=stop_mode=clone:stop=3,${resample},trim=end_frame=${length},setpts=PTS-STARTPTS[shot${i}]`)
  }
  parts.push(`${outputs}concat=n=${starts.length}:v=1:a=0,scale=out_color_matrix=bt709,format=yuv420p[video]`)
  return parts.join(';')
}

async function encode(frames, out, tour) {
  const duration = count / fps
  const bitRate = Math.floor(5_600_000 * 8 / duration)
  // Duplicate the last input briefly so optional blending has a valid right-hand sample.
  const filter = [
    'tpad=stop_mode=clone:stop_duration=1',
    values.blend && fps < 24 ? 'framerate=fps=24:scene=7' : 'fps=24',
    'scale=out_color_matrix=bt709', 'format=yuv420p',
  ].join(',')
  // Give motion estimation only frames from the same shot, so it cannot warp across cuts.
  const filterArgs = values.interpolate && fps < 24
    ? ['-filter_complex_threads', '3', '-filter_complex', motionFilter(tour), '-map', '[video]']
    : ['-vf', filter]
  const common = ['-hide_banner', '-loglevel', 'error', '-y', '-filter_threads', '3', '-threads', '3',
    '-framerate', String(fps), '-i', resolve(frames, '%05d.png'), '-t', String(duration), ...filterArgs, '-r', '24', '-an',
    '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', '-threads', '3', '-g', '48']
  for (const [name, options] of [
    ['walkthrough.mp4', ['-c:v', 'libx264', '-preset', 'fast', '-crf', '21',
      '-maxrate', String(bitRate), '-bufsize', String(Math.round(bitRate / 2)), '-movflags', '+faststart']],
    ['walkthrough.webm', ['-c:v', 'libvpx-vp9', '-deadline', 'good', '-cpu-used', '3', '-crf', '27',
      '-b:v', String(Math.min(bitRate, 1_800_000)), '-row-mt', '1']],
  ]) {
    const target = resolve(out, name)
    await run(name, ffmpeg, [...common, ...options, target])
    if ((await stat(target)).size > maxVideoBytes) throw new Error(`${name} exceeds ${maxVideoBytes} bytes`)
  }
  await run('poster', ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-threads', '1', '-i',
    resolve(frames, '00000.png'), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', '-threads', '1',
    resolve(out, 'walkthrough-poster.webp')])
}

await mkdir(runDir, { recursive: true })
const lock = resolve(work, 'render.lock')
try { await mkdir(lock) } catch (error) {
  if (error.code !== 'EEXIST') throw error
  throw new Error(`A render owns ${lock}. Remove it only if its owner has exited.`)
}
try {
  await writeFile(resolve(lock, 'pid'), String(process.pid))
  timing = JSON.parse(await readFile(ledger, 'utf8').catch(() => '[]'))
  const version = await run('Blender version', python, ['-c', 'import bpy; print(bpy.app.version_string, bpy.app.build_hash.decode())'], { capture: true })
  const shot = home.shots.find(shot => shot.id === 'hero')
  const scene = await exportScene(shot)
  const { tour } = JSON.parse(await readFile(scene + '.json', 'utf8'))
  if (tour?.length !== count) throw new Error(`The tour export must contain ${count} camera poses`)
  const plants = resolve(work, 'video-plants')
  await run('plant library', process.execPath, [resolve(here, 'plant-library.mjs'), plants])
  const fingerprint = createHash('sha256').update(JSON.stringify({ shot, width, height, fps, samples, version }))
  for (const path of [scene + '.glb', scene + '.json', ...['video.py', 'render.py', 'look.py', 'atmosphere.py',
    'site_dressing.py', 'plant-library.mjs', '../render-panoramas.py'].map(name => resolve(here, name))]) {
    await digestFile(path, fingerprint)
  }
  const revision = fingerprint.digest('hex')
  const cache = resolve(runDir, revision)
  const frames = resolve(cache, 'frames')
  await mkdir(cache, { recursive: true })
  const plan = resolve(cache, 'run.json')
  await writeJson(plan, { revision, home: home.id, export: scene, shot, frames, plants, width, height, samples, fps, version })
  await run('Cycles', python, [resolve(here, 'video.py'), plan])
  const stage = resolve(cache, 'encoded')
  await mkdir(stage, { recursive: true })
  // Bring the tour's exterior finale to the front of the hero loop when the plan has one.
  const opening = tour.findIndex(frame => frame.title === 'Golden Hour' && !frame.interior)
  if (opening > 0) {
    const ordered = await mkdtemp(resolve(cache, 'timeline-'))
    const file = (directory, frame) => resolve(directory, String(frame).padStart(5, '0') + '.png')
    try {
      for (let frame = 0; frame < count; frame++) {
        await link(file(frames, (frame + opening) % count), file(ordered, frame))
      }
      await encode(ordered, stage, [...tour.slice(opening), ...tour.slice(0, opening)])
    } finally {
      await rm(ordered, { recursive: true })
    }
  } else await encode(frames, stage, tour)
  const catalog = resolve(root, 'site/demo/public/studio/img')
  const out = resolve(catalog, home.id)
  await mkdir(out, { recursive: true })
  for (const name of ['walkthrough.mp4', 'walkthrough.webm', 'walkthrough-poster.webp']) {
    const target = resolve(out, name)
    const staged = target + '.partial'
    await copyFile(resolve(stage, name), staged)
    await rename(staged, target)
    console.log(`${home.id}/${name} ${(await stat(target)).size} bytes`)
  }
  await publishManifest(catalog, homes, pairs)
} finally {
  await rm(lock, { recursive: true, force: true })
}

console.log(`Timing: ${ledger}`)
