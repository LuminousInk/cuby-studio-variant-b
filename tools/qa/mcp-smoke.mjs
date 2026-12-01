// Run with: node tools/qa/mcp-smoke.mjs (requires live/dist and local Playwright/Chromium).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { copyFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { randomUUID } from 'node:crypto'
import { ROOT } from '../cuby-mcp/studio.mjs'

const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'tools/cuby-mcp/server.mjs')], {
  cwd: ROOT, stdio: ['pipe', 'pipe', 'inherit'],
})
const closed = new Promise((resolve) => child.once('close', resolve))
const requests = new Map()
const lines = createInterface({ input: child.stdout })
lines.on('line', (line) => {
  const response = JSON.parse(line)
  requests.get(response.id)?.(response)
})
let serial = 0
function send(method, params, notify = false) {
  const id = ++serial
  const request = { jsonrpc: '2.0', ...(notify ? {} : { id }), method, params }
  if (notify) return child.stdin.write(JSON.stringify(request) + '\n')
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      requests.delete(id)
      reject(new Error(`Timed out waiting for ${method}`))
    }, 135000)
    requests.set(id, (response) => {
      requests.delete(id)
      clearTimeout(timer)
      if (response.error) reject(new Error(response.error.message))
      else resolve(response.result)
    })
    child.stdin.write(JSON.stringify(request) + '\n')
  })
}
const artifacts = []
const call = async (name, arguments_, expectError = false) => {
  const result = await send('tools/call', { name, arguments: arguments_ })
  assert.equal(!!result.isError, expectError, JSON.stringify(result.structuredContent))
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent)
  return result.structuredContent
}
const id = 'mcp-smoke-' + randomUUID().slice(0, 8)
try {
  const init = await send('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'cuby-smoke', version: '1.0.0' } })
  assert.equal(init.protocolVersion, '2025-11-25')
  send('notifications/initialized', undefined, true)
  const listed = await send('tools/list')
  assert.deepEqual(listed.tools.map(({ name }) => name), [
    'list_homes', 'get_home', 'validate_home', 'home_to_arch', 'arch_to_home', 'create_home',
    'add_room', 'add_wall', 'add_opening', 'place_furniture', 'set_material', 'furnish_rooms',
    'render_preview', 'export_drawings', 'export_ifc',
  ])
  assert.equal((await call('list_homes', {})).collection.length, 5)
  assert.match((await call('get_home', { id: '../live' }, true)).error, /format/)
  assert.match((await call('render_preview', { id, path: '/tmp/file.png' }, true)).error, /unknown field/)
  const created = await call('create_home', { id, example: 'three-bed', name: 'Agent Meadow House' })
  artifacts.push(created.path)
  assert.equal(created.facts.beds, 3)
  const bad = await call('arch_to_home', { arch: 'plan "Broken" { door id=Entry on nowhere at 1200 width 900 }' }, true)
  assert.equal(bad.diagnostics[0].code, 'E_OPENING_HOST')
  assert.match(bad.diagnostics[0].source, /on nowhere/)
  assert.equal((await call('validate_home', { id })).valid, true)
  const furnished = await call('furnish_rooms', { id })
  assert.ok(furnished.added >= 15, JSON.stringify(furnished.rooms))
  assert.equal((await call('furnish_rooms', { id })).added, 0, 'second run should preserve the furnished rooms')
  const { home } = await call('get_home', { id })
  assert.equal(home.furniture.length, furnished.added)
  const rendered = await call('render_preview', { id })
  artifacts.push(rendered.path)
  const png = await readFile(join(ROOT, rendered.path))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  if (process.argv[2]) await copyFile(join(ROOT, rendered.path), process.argv[2])
  const drawing = await call('export_drawings', { id })
  const ifc = await call('export_ifc', { id })
  if (drawing.available) artifacts.push(...drawing.paths)
  else assert.match(drawing.why, /borg-export-1/)
  if (ifc.available) artifacts.push(ifc.path)
  else assert.match(ifc.why, /borg-export-1/)
  console.log(JSON.stringify({ id, rooms: furnished.rooms.length, furniture: furnished.added, pngBytes: png.length,
    drawings: drawing.available, ifc: ifc.available, preview: process.argv[2] ?? null }, null, 2))
} finally {
  child.stdin.end()
  await closed
  await Promise.all(artifacts.map((artifact) => rm(join(ROOT, artifact), { force: true })))
}
