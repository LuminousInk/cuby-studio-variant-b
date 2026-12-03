#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const IMAGE_PATTERN = /\.(jpe?g|png|tiff?|webp)$/i

function usage() {
  console.error('Usage: node manifest.mjs <frame-folder> <output.json> [--timing <timing.jsonl>] [--mp4 <file.mp4>] [--gates <gates.json>]')
}

function fail(message) {
  console.error(`manifest.mjs: ${message}`)
  process.exit(1)
}

function frameNumber(name) {
  const match = basename(name).match(/\d+/)
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY
}

function frameFiles(folder) {
  return readdirSync(folder)
    .filter((name) => IMAGE_PATTERN.test(name) && /\d/.test(name))
    .sort((a, b) => frameNumber(a) - frameNumber(b) || a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => join(folder, name))
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function parseArgs(argv) {
  const positional = []
  const options = {}

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      usage()
      process.exit(0)
    } else if (arg === '--timing' || arg === '--mp4' || arg === '--gates') {
      const value = argv[++i]
      if (value === undefined) fail(`${arg} needs a value`)
      options[arg.slice(2)] = value
    } else if (arg.startsWith('--')) {
      fail(`unknown option: ${arg}`)
    } else {
      positional.push(arg)
    }
  }

  if (positional.length !== 2) {
    usage()
    process.exit(2)
  }
  return { folderArg: positional[0], outputArg: positional[1], ...options }
}

function probeResolution(file) {
  let raw
  try {
    raw = execFileSync(
      'ffprobe',
      [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height',
        '-of', 'json',
        file,
      ],
      { encoding: 'utf8' },
    )
  } catch (error) {
    const detail = (error.stderr ?? '').trim() || error.message
    fail(`ffprobe failed${error.status != null ? ` (exit ${error.status})` : ''}:\n${detail}`)
  }

  let stream
  try {
    stream = JSON.parse(raw).streams?.[0]
  } catch (error) {
    fail(`could not parse ffprobe output for ${basename(file)}: ${error.message}`)
  }
  if (!stream) fail(`ffprobe found no video stream in ${basename(file)}`)
  return { width: stream.width, height: stream.height }
}

function readTiming(file) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    fail(`could not read timing file ${file}: ${error.message}`)
  }

  const perFrame = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch (error) {
      fail(`invalid JSON on line ${i + 1} of ${file}: ${error.message}`)
    }
    if (!Number.isFinite(entry.frame) || !Number.isFinite(entry.seconds)) {
      fail(`line ${i + 1} of ${file} needs numeric "frame" and "seconds"`)
    }
    perFrame.push({ frame: entry.frame, seconds: entry.seconds })
  }
  if (perFrame.length === 0) fail(`timing file ${file} has no entries`)

  const seconds = perFrame.map((entry) => entry.seconds)
  return { perFrame, min: Math.min(...seconds), median: median(seconds), max: Math.max(...seconds) }
}

async function sha256(file) {
  const hash = createHash('sha256')
  await new Promise((resolvePromise, rejectPromise) => {
    createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', resolvePromise)
      .on('error', rejectPromise)
  })
  return hash.digest('hex')
}

function toolVersion(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf8' }).split(/\r?\n/)[0].trim()
  } catch (error) {
    fail(`could not run ${command}: ${error.message}`)
  }
}

function mib(bytes) {
  return Number((bytes / (1024 * 1024)).toFixed(3))
}

const { folderArg, outputArg, timing: timingArg, mp4: mp4Arg, gates: gatesArg } = parseArgs(process.argv.slice(2))

const folder = resolve(folderArg)
const output = resolve(outputArg)
if (!existsSync(folder)) fail(`frame folder not found: ${folderArg}`)
if (!statSync(folder).isDirectory()) fail(`not a directory: ${folderArg}`)

const files = frameFiles(folder)
if (files.length === 0) fail(`no numbered image frames found in ${folderArg}`)

const sizes = files.map((file) => statSync(file).size)
const manifest = {
  frameCount: files.length,
  firstFrame: basename(files[0]),
  lastFrame: basename(files[files.length - 1]),
  resolution: probeResolution(files[0]),
  frameSizes: {
    totalBytes: sizes.reduce((sum, size) => sum + size, 0),
    minBytes: Math.min(...sizes),
    medianBytes: median(sizes),
    maxBytes: Math.max(...sizes),
  },
}

if (timingArg) {
  const timingPath = resolve(timingArg)
  if (!existsSync(timingPath)) fail(`timing file not found: ${timingArg}`)
  manifest.timing = readTiming(timingPath)
}

if (mp4Arg) {
  const mp4Path = resolve(mp4Arg)
  if (!existsSync(mp4Path)) fail(`MP4 file not found: ${mp4Arg}`)
  const bytes = statSync(mp4Path).size
  manifest.mp4 = {
    bytes,
    mib: mib(bytes),
    sha256: await sha256(mp4Path),
  }
}

manifest.tools = {
  node: toolVersion('node', ['--version']),
  ffmpeg: toolVersion('ffmpeg', ['-version']),
  ffprobe: toolVersion('ffprobe', ['-version']),
}

if (gatesArg) {
  const gatesPath = resolve(gatesArg)
  if (!existsSync(gatesPath)) fail(`gates file not found: ${gatesArg}`)
  let gates
  try {
    gates = JSON.parse(readFileSync(gatesPath, 'utf8'))
  } catch (error) {
    fail(`could not parse gates file ${gatesArg}: ${error.message}`)
  }
  manifest.gates = gates
}

writeFileSync(output, JSON.stringify(manifest, null, 2) + '\n')
console.log(`Wrote: ${outputArg}`)
console.log(`Frames: ${manifest.frameCount} (${manifest.firstFrame} .. ${manifest.lastFrame})`)
console.log(`Resolution: ${manifest.resolution.width}x${manifest.resolution.height}`)
if (manifest.timing) {
  console.log(
    `Timing: ${manifest.timing.perFrame.length} entries, ` +
      `min ${manifest.timing.min} s, median ${manifest.timing.median} s, max ${manifest.timing.max} s`,
  )
}
if (manifest.mp4) console.log(`MP4: ${manifest.mp4.mib} MiB, sha256 ${manifest.mp4.sha256}`)
if (manifest.gates) console.log('Gates: included')
