#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const WIDTH = 160
const HEIGHT = 90
const PIXELS = WIDTH * HEIGHT

function usage() {
  console.error('Usage: node framediff.mjs <frame-folder> <frame-pattern>')
  console.error('  pattern is a printf sequence (e.g. %04d.jpg) or a glob (e.g. *.jpg)')
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$')
}

function frameFiles(folder, pattern) {
  const absolute = resolve(folder)
  if (pattern.includes('%')) {
    const files = []
    for (let i = 0; ; i++) {
      const name = pattern.replace(/%0?(\d*)d/, (_, width) => String(i).padStart(width ? Number(width) : 0, '0'))
      const path = join(absolute, name)
      if (!existsSync(path)) break
      files.push(path)
    }
    return files
  }

  const matcher = globToRegExp(pattern)
  return readdirSync(absolute)
    .filter((name) => matcher.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => join(absolute, name))
}

function grayFrame(file) {
  const raw = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-vf', `scale=${WIDTH}:${HEIGHT},format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { maxBuffer: PIXELS * 4 },
  )
  if (raw.length !== PIXELS) throw new Error(`Unexpected frame size for ${file}: ${raw.length} bytes`)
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

const [folder, pattern] = process.argv.slice(2)
if (!folder || !pattern) {
  usage()
  process.exit(2)
}

const files = frameFiles(folder, pattern)
if (files.length < 2) {
  console.error(`Need at least 2 frames, found ${files.length} matching "${pattern}" in ${folder}`)
  process.exit(1)
}

console.log(`Frames: ${files.length} in ${resolve(folder)} (pattern ${pattern})`)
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
    `${String(i + 1).padStart(4)}  ${String(i).padStart(7)}  ${String(i + 1).padStart(7)}  ${diff.toFixed(4).padStart(13)}  ${flag}`,
  )
}

console.log('')
console.log(`Median: ${center.toFixed(4)}`)
console.log(`Threshold (3x median): ${threshold.toFixed(4)}`)
const flagged = differences.map((diff, i) => ({ diff, i })).filter(({ diff }) => diff > threshold)
if (flagged.length) {
  console.log(`Flagged: ${flagged.map(({ i, diff }) => `pair ${i + 1} (${diff.toFixed(4)})`).join(', ')}`)
} else {
  console.log('Flagged: none')
}
