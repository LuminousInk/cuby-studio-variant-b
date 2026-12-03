#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const CELL_WIDTH = 320
const CELL_HEIGHT = 180
const COLUMNS = 5
const FRAME_DURATION = 1 / 30

function usage() {
  console.error('Usage: node contact.mjs [frame-folder] [frame-pattern] [every-N] [output.jpg]')
  console.error('  frame-pattern: printf sequence (e.g. %04d.jpg) or glob (e.g. *.jpg)')
  console.error('  defaults: .qa-input %04d.jpg 39 contact.jpg')
  console.error('  every-N: include every Nth frame (default 39)')
}

function fail(message) {
  console.error(`contact.mjs: ${message}`)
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
    const name = printfName(pattern, i)
    const path = join(folder, name)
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

function concatQuote(path) {
  const normalized = resolve(path).replace(/\\/g, '/')
  return `'${normalized.replace(/'/g, "'\\''")}'`
}

const args = process.argv.slice(2)
if (args[0] === '-h' || args[0] === '--help') {
  usage()
  process.exit(0)
}

const folder = resolve(args[0] ?? '.qa-input')
const pattern = args[1] ?? '%04d.jpg'
const every = Number(args[2] ?? 39)
const output = resolve(args[3] ?? join(folder, 'contact.jpg'))

if (!existsSync(folder)) fail(`frame folder not found: ${folder}`)
if (!statSync(folder).isDirectory()) fail(`not a directory: ${folder}`)
if (!Number.isInteger(every) || every < 1) {
  fail(`every-N must be a positive integer, got ${args[2] ?? every}`)
}

const files = (pattern.includes('%') ? printfFrames(folder, pattern) : globFrames(folder, pattern)).filter(
  (file) => resolve(file) !== output,
)
if (files.length === 0) {
  fail(`no frames matching "${pattern}" in ${folder}`)
}

const total = files.length
const selected = Math.ceil(total / every)
const columns = Math.min(COLUMNS, selected)
const rows = Math.ceil(selected / columns)
const filter = `select=not(mod(n\\,${every})),scale=${CELL_WIDTH}:${CELL_HEIGHT},tile=${columns}x${rows}:padding=2:margin=2:color=black`

const tempRoot = existsSync(resolve('.qa-input')) ? resolve('.qa-input') : folder
mkdirSync(tempRoot, { recursive: true })
const listPath = join(tempRoot, `.contact-frames-${process.pid}.txt`)
const listBody = files.map((file) => `file ${concatQuote(file)}\nduration ${FRAME_DURATION}`).join('\n') + '\n'
writeFileSync(listPath, listBody)

console.log(`Frames: ${total}, every ${every} -> ${selected} selected`)
console.log(`Grid: ${columns}x${rows} of ${CELL_WIDTH}x${CELL_HEIGHT}`)
console.log(`Output: ${output}`)

try {
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner', '-v', 'error', '-y',
      '-f', 'concat', '-safe', '0', '-i', listPath,
      '-vf', filter, '-frames:v', '1', '-q:v', '2', output,
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  )
} catch (error) {
  fail(`ffmpeg failed${error.status ? ` (exit ${error.status})` : ''}: ${error.message}`)
} finally {
  try {
    unlinkSync(listPath)
  } catch {
    // ignore cleanup errors
  }
}

if (!existsSync(output)) fail(`ffmpeg did not write ${output}`)
const size = statSync(output).size
console.log(`Wrote ${output} (${size} bytes)`)
