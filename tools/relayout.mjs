// Re-lays-out the furniture of chosen rooms of one home with the floor-object layout solver
// (live/src/layout: a TypeScript port of Holodeck's DFS solver + per-room-kind interior-design templates) and writes the
// result back into the home's spec file — its `furniture` array only.
//
//   node tools/relayout.mjs <homeId> [--rooms great,master|all] [--seeds 1,2,3] [--ms 2500] [--dry] [--force room,...]
//
// The solving and ranking run inside vitest (src/test/relayout.test.ts) because they need the real furniture
// generators for item bounds and the real layout lint for ranking; a room's new layout is accepted only when the
// home's lint count does not get worse (--force accepts the named rooms anyway, for review). The report with
// before/after ASCII room maps goes to tools/logs/relayout-<homeId>.json / .md. The spec file is re-read right before
// it is written and only its furniture array is replaced (other tools edit other parts of the same file), then the
// home's brief test refreshes docs/layout/<id>.md, src/test/lint-<id>.json and src/test/furniture-<id>.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { join } from 'node:path'

const ROOT = new URL('../live/', import.meta.url).pathname
const LOGS = new URL('./logs/', import.meta.url).pathname
const FILES = { 'woodland-modern': 'woodland', 'la-rebuild': 'laRebuild', 'desert-694': 'desertOne', 'desert-1118': 'desertThree' }
const args = process.argv.slice(2)
const home = args[0]
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }
const flag = (k) => args.includes('--' + k)
if (!home || !FILES[home]) { console.error(`usage: node tools/relayout.mjs <${Object.keys(FILES).join('|')}> [--rooms a,b|all] [--dry]`); process.exit(2) }
const specPath = join(ROOT, 'src/model/homes', `${FILES[home]}.ts`)

// ---- spec file editing (same format as tools/layoutfix.mjs) ------------------------------------------------
function furnitureSpan(src) {
  const k = src.indexOf('furniture: [')
  if (k < 0) throw new Error('no furniture array in spec')
  const start = src.indexOf('[', k)
  let depth = 0, quote = null
  for (let i = start; i < src.length; i++) {
    const ch = src[i]
    if (quote) { if (ch === '\\') { i++; continue } if (ch === quote) quote = null; continue }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue }
    if (ch === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue }
    if (ch === '[') depth++
    else if (ch === ']' && --depth === 0) return [start, i + 1]
  }
  throw new Error('unbalanced furniture array')
}
const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`)
const lit = (v) => typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
  : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'boolean' ? String(v)
  : Array.isArray(v) ? `[${v.map(lit).join(', ')}]`
  : `{ ${Object.entries(v).filter(([, x]) => x !== undefined && x !== null).map(([k, x]) => `${key(k)}: ${lit(x)}`).join(', ')} }`
const ORDER = ['id', 'type', 'x', 'z', 'y', 'rot', 'level', 'p']
const tidy = (it) => Object.fromEntries([...ORDER.filter((k) => k in it && it[k] !== undefined).map((k) => [k, it[k]]), ...Object.entries(it).filter(([k]) => !ORDER.includes(k))])
const formatItems = (items, indent) => '[\n' + items.map((it) => `${indent}  ${lit(tidy(it))},`).join('\n') + `\n${indent}]`
async function writeFurniture(items) {
  const src = await readFile(specPath, 'utf8') // re-read right before writing: other tools edit the same file
  const [a, b] = furnitureSpan(src)
  const indent = src.slice(src.lastIndexOf('\n', a) + 1).match(/^\s*/)[0]
  await writeFile(specPath, src.slice(0, a) + formatItems(items, indent) + src.slice(b))
}

const run = (cmd, a, env = {}) => new Promise((res) => execFile(cmd, a, { cwd: ROOT, maxBuffer: 1 << 26, timeout: 900000, env: { ...process.env, ...env } }, (e, so, se) => res({ code: e ? e.code ?? 1 : 0, out: (so || '') + (se || '') })))

await mkdir(LOGS, { recursive: true })
const out = join(LOGS, `relayout-${home}.json`)
const r = await run('npx', ['vitest', 'run', 'src/test/relayout.test.ts'], {
  RELAYOUT_HOME: home, RELAYOUT_ROOMS: opt('rooms', 'all'), RELAYOUT_OUT: out,
  RELAYOUT_SEEDS: opt('seeds', '1,2,3'), RELAYOUT_MS: opt('ms', '2500'), RELAYOUT_FORCE: opt('force', ''),
})
if (r.code !== 0) { console.error(r.out.slice(-4000)); process.exit(1) }
const rep = JSON.parse(await readFile(out, 'utf8'))
const md = [`# Relayout ${home}: lint ${rep.before} → ${rep.after}`, '']
for (const room of rep.rooms) {
  md.push(`## ${room.name} (${room.kind}) — ${room.accepted ? 'ACCEPTED' : 'kept as it was'}`, '',
    `lint (home) ${room.before.home} → ${room.after?.home ?? '-'}; this room ${room.before.room.length} → ${room.after?.room.length ?? '-'}; walkable ${room.before.walk} → ${room.after?.walk ?? '-'}; ${room.candidates} candidates in ${room.ms} ms`, '',
    ...room.notes.map((n) => `- ${n}`), ...(room.after?.room ?? []).map((v) => `- remaining: ${v}`), '', 'Before:', room.mapBefore, '', 'After:', room.mapAfter, '')
  console.log(`[${home}] ${room.room}: ${room.accepted ? 'accepted' : 'kept'} (home ${room.before.home} → ${room.after?.home ?? '-'}, room ${room.before.room.length} → ${room.after?.room.length ?? '-'})${room.notes.length ? '\n    ' + room.notes.join('\n    ') : ''}`)
}
await writeFile(join(LOGS, `relayout-${home}.md`), md.join('\n'))
if (flag('dry')) { console.log(`[${home}] dry run: lint ${rep.before} → ${rep.after}; spec not written (report in ${out})`); process.exit(0) }
if (!rep.rooms.some((x) => x.accepted)) { console.log(`[${home}] nothing accepted; spec unchanged`); process.exit(0) }
await writeFurniture(rep.furniture)
const b = await run('npx', ['vitest', 'run', `src/test/brief-${home}.test.ts`])
if (b.code !== 0) { console.error(b.out.slice(-3000)); process.exit(1) }
const v = JSON.parse(await readFile(join(ROOT, `src/test/lint-${home}.json`), 'utf8'))
console.log(`[${home}] wrote ${rep.furniture.length} items to ${specPath}; lint ${rep.before} → ${v.length}`)
