#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'

const DEFAULT_EXPECT = 780
const DEFAULT_FPS = 30

function usage() {
  console.error('Usage: node assemble.mjs <frame-folder> <pattern> <output.mp4> [--fps 30] [--expect N]')
  console.error('  pattern: printf sequence (e.g. %04d.jpg) or glob (e.g. *.jpg)')
  console.error(`  --expect: required frame count (default ${DEFAULT_EXPECT})`)
  console.error(`  --fps: output frame rate (default ${DEFAULT_FPS})`)
}

function fail(message) {
  console.error(`assemble.mjs: ${message}`)
  process.exit(1)
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$')
}

function printfName(pattern, index) {
  return pattern.replace(/%0?(\d*)d/, (_, width) => String(index).padStart(width ? Number(width) : 0, '0'))
}

function frameNumber(name) {
  const match = basename(name).match(/\d+/)
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY
}

function printfFrames(folder, pattern) {
  const files = []
  for (let i = 0; ; i++) {
    const path = join(folder, printfName(pattern, i))
    if (!existsSync(path)) break
    files.push(path)
  }
  return files
}

function globFrames(folder, pattern) {
  const matcher = globToRegExp(pattern)
  return readdirSync(folder)
    .filter((name) => matcher.test(name))
    .sort((a, b) => frameNumber(a) - frameNumber(b) || a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => join(folder, name))
}

function parseArgs(argv) {
  const positional = []
  let fps = DEFAULT_FPS
  let expect = DEFAULT_EXPECT

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      usage()
      process.exit(0)
    } else if (arg === '--fps') {
      const value = argv[++i]
      if (value === undefined) fail('--fps needs a value')
      fps = Number(value)
    } else if (arg === '--expect') {
      const value = argv[++i]
      if (value === undefined) fail('--expect needs a value')
      expect = Number(value)
    } else if (arg.startsWith('--')) {
      fail(`unknown option: ${arg}`)
    } else {
      positional.push(arg)
    }
  }

  if (positional.length !== 3) {
    usage()
    process.exit(2)
  }
  if (!Number.isFinite(fps) || fps <= 0) fail(`--fps must be a positive number, got ${fps}`)
  if (!Number.isInteger(expect) || expect < 0) fail(`--expect must be a non-negative integer, got ${expect}`)

  return { folderArg: positional[0], pattern: positional[1], outputArg: positional[2], fps, expect }
}

function probe(file) {
  let raw
  try {
    raw = execFileSync(
      'ffprobe',
      [
        '-v', 'error',
        '-count_frames',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=nb_read_frames,width,height,duration',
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
    fail(`could not parse ffprobe output for ${file}: ${error.message}`)
  }
  if (!stream) fail(`ffprobe found no video stream in ${file}`)
  return stream
}

function stageFrames(files, tempRoot) {
  const extension = extname(files[0])
  if (files.some((file) => extname(file) !== extension)) {
    fail('all frames must share the same file extension to encode them')
  }

  const tempDir = mkdtempSync(join(tempRoot, '.assemble-'))
  for (let i = 0; i < files.length; i++) {
    const target = join(tempDir, `frame-${String(i).padStart(5, '0')}${extension}`)
    try {
      linkSync(files[i], target)
    } catch {
      copyFileSync(files[i], target)
    }
  }
  return { tempDir, extension }
}

const { folderArg, pattern, outputArg, fps, expect } = parseArgs(process.argv.slice(2))

const folder = resolve(folderArg)
const output = resolve(outputArg)
if (!existsSync(folder)) fail(`frame folder not found: ${folderArg}`)
if (!statSync(folder).isDirectory()) fail(`not a directory: ${folderArg}`)

const files = pattern.includes('%') ? printfFrames(folder, pattern) : globFrames(folder, pattern)
if (files.length === 0) fail(`no frames matching "${pattern}" in ${folderArg}`)
if (files.length !== expect) {
  fail(
    `found ${files.length} frames matching "${pattern}" in ${folderArg}, ` +
      `but --expect is ${expect}; refusing to encode a different length than the master`,
  )
}

const tempRoot = existsSync(resolve('.qa-input')) ? resolve('.qa-input') : folder
let staged
try {
  staged = stageFrames(files, tempRoot)
} catch (error) {
  fail(`could not stage frames: ${error.message}`)
}

console.log(`Frames: ${files.length} match "${pattern}" in ${folderArg} (expected ${expect}) ok`)
console.log(`Encoder: H.264 crf 14, yuv420p, ${fps} fps, -g 30, -bf 0, no audio`)

try {
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner', '-v', 'error', '-y',
      '-framerate', String(fps),
      '-start_number', '0',
      '-i', join(staged.tempDir, `frame-%05d${staged.extension}`),
      '-c:v', 'libx264',
      '-crf', '14',
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-g', '30',
      '-bf', '0',
      '-an',
      output,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' },
  )
} catch (error) {
  const detail = (error.stderr ?? '').trim() || error.message
  fail(`ffmpeg failed${error.status != null ? ` (exit ${error.status})` : ''}:\n${detail}`)
} finally {
  try {
    rmSync(staged.tempDir, { recursive: true, force: true })
  } catch {
    // ignore cleanup errors
  }
}

if (!existsSync(output)) fail(`ffmpeg did not write ${outputArg}`)

const stream = probe(output)
const bytes = statSync(output).size
const mib = bytes / (1024 * 1024)
console.log(`Wrote: ${outputArg}`)
console.log(`Duration: ${Number(stream.duration).toFixed(6)} s`)
console.log(`Frames: ${stream.nb_read_frames}`)
console.log(`Resolution: ${stream.width}x${stream.height}`)
console.log(`Size: ${mib.toFixed(3)} MiB (${bytes} bytes)`)
