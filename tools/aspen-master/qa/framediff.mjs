#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const WIDTH = 160
const HEIGHT = 90
const PIXELS = WIDTH * HEIGHT

function usage() {
  console.error('Usage: node framediff.mjs <frame-folder> <frame-pattern>')
  console.error('  pattern is a printf sequence (e.g. %04d.jpg) or a glob (e.g. *.jpg)')
}

function fail(message) {
  console.error(`framediff.mjs: ${message}`)
  process.exit(1)
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$')
}

function printfName(pattern, index) {
  return pattern.replace(/%0?(\d*)d/, (_, width) => String(index).padStart(width ? Number(width) : 0, '0'))
}

function frameLabel(name) {
  const base = basename(name)
  const match = base.match(/\d+/)
  return match ? match[0] : base
}

function frameNumber(name) {
  const match = basename(name).match(/\d+/)
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY
}

function frameFiles(folder, pattern) {
  if (pattern.includes('%')) {
    const files = []
    for (let i = 0; ; i++) {
      const name = printfName(pattern, i)
      const path = join(folder, name)
      if (!existsSync(path)) break
      files.push(path)
    }
    return files
  }

  const matcher = globToRegExp(pattern)
  return readdirSync(folder)
    .filter((name) => matcher.test(name))
    .sort((a, b) => frameNumber(a) - frameNumber(b) || a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => join(folder, name))
}

function grayFrame(file) {
  let raw
  try {
    raw = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-i', file, '-vf', `scale=${WIDTH}:${HEIGHT},format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
      { maxBuffer: PIXELS * 4 },
    )
  } catch (error) {
    fail(`could not read frame ${file}: ${error.message}`)
  }
  if (raw.length !== PIXELS) fail(`unexpected frame size for ${file}: ${raw.length} bytes (expected ${PIXELS})`)
  return raw
}

function meanAbsoluteDifference(a, b) {
  let sum = 0
  for (let i = 0; i < PIXELS; i++) sum += Math.abs(a[i] - b[i])
  return sum / PIXELS
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

const [folderArg, pattern] = process.argv.slice(2)
if (!folderArg || !pattern) {
  usage()
  process.exit(2)
}

const folder = resolve(folderArg)
if (!existsSync(folder)) fail(`frame folder not found: ${folder}`)
if (!statSync(folder).isDirectory()) fail(`not a directory: ${folder}`)

const files = frameFiles(folder, pattern)
if (files.length < 2) {
  fail(`need at least 2 frames, found ${files.length} matching "${pattern}" in ${folder}`)
}

console.log(`Frames: ${files.length} in ${folder} (pattern ${pattern})`)
console.log(`Downscaled to ${WIDTH}x${HEIGHT} grayscale`)
console.log('')
console.log('pair  frame-a  frame-b  mean-abs-diff  flag')

const previous = grayFrame(files[0])
const differences = []
for (let i = 1; i < files.length; i++) {
  const current = grayFrame(files[i])
  const diff = meanAbsoluteDifference(previous, current)
  differences.push(diff)
  previous.set(current)
}

const center = median(differences)
const threshold = 3 * center
for (let i = 0; i < differences.length; i++) {
  const diff = differences[i]
  const flag = diff > threshold ? 'FLAG' : ''
  console.log(
    `${String(i + 1).padStart(4)}  ${frameLabel(files[i]).padStart(7)}  ${frameLabel(files[i + 1]).padStart(7)}  ${diff.toFixed(4).padStart(13)}  ${flag}`,
  )
}

console.log('')
console.log(`Median: ${center.toFixed(4)}`)
console.log(`Threshold (3x median): ${threshold.toFixed(4)}`)
const flagged = differences.map((diff, i) => ({ diff, i })).filter(({ diff }) => diff > threshold)
if (flagged.length) {
  console.log(
    `Flagged: ${flagged
      .map(({ i, diff }) => `pair ${frameLabel(files[i])}->${frameLabel(files[i + 1])} (${diff.toFixed(4)})`)
      .join(', ')}`,
  )
} else {
  console.log('Flagged: none')
}
