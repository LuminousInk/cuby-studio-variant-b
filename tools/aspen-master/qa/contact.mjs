#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const CELL_WIDTH = 320
const CELL_HEIGHT = 180
const COLUMNS = 5

function usage() {
  console.error('Usage: node contact.mjs [frame-folder] [frame-pattern] [every-N] [output.jpg]')
  console.error('  defaults: .qa-input %04d.jpg 39 contact.jpg')
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$')
}

function countFrames(folder, pattern) {
  if (pattern.includes('%')) {
    let count = 0
    for (let i = 0; ; i++) {
      const name = pattern.replace(/%0?(\d*)d/, (_, width) => String(i).padStart(width ? Number(width) : 0, '0'))
      if (!existsSync(join(folder, name))) break
      count++
    }
    return count
  }
  const matcher = globToRegExp(pattern)
  return readdirSync(folder).filter((name) => matcher.test(name)).length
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

if (!Number.isInteger(every) || every < 1) {
  console.error(`every-N must be a positive integer, got ${args[2]}`)
  process.exit(2)
}

const total = countFrames(folder, pattern)
if (total === 0) {
  console.error(`No frames matching "${pattern}" in ${folder}`)
  process.exit(1)
}

const selected = Math.ceil(total / every)
const columns = Math.min(COLUMNS, selected)
const rows = Math.ceil(selected / columns)
const input = join(folder, pattern)
const filter = `select=not(mod(n\\,${every})),scale=${CELL_WIDTH}:${CELL_HEIGHT},tile=${columns}x${rows}:padding=2:margin=2:color=black`

const inputArgs = pattern.includes('%')
  ? ['-start_number', '0', '-framerate', '30', '-i', input]
  : ['-pattern_type', 'glob', '-framerate', '30', '-i', input]

console.log(`Frames: ${total}, every ${every} -> ${selected} selected`)
console.log(`Grid: ${columns}x${rows} of ${CELL_WIDTH}x${CELL_HEIGHT}`)
console.log(`Output: ${output}`)

execFileSync(
  'ffmpeg',
  ['-hide_banner', '-v', 'error', '-y', ...inputArgs, '-vf', filter, '-frames:v', '1', '-q:v', '2', output],
  { stdio: ['ignore', 'ignore', 'inherit'] },
)

const size = statSync(output).size
console.log(`Wrote ${output} (${size} bytes)`)
