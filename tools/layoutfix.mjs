// Layout repair loop for one home: a worker model proposes the complete furniture list as JSON; the driver splices
// it into the spec file, re-runs the layout lint and keeps the best version so far (never a worse one).
//   NODE_USE_ENV_PROXY=1 node tools/layoutfix.mjs <homeId> [--model opencode-go/deepseek-v4.1-flash] [--rounds 12]
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { callModel } from './llm.mjs'

// Audit generated package layouts locally. The repair workflow below still targets
// the literal authored inventory and is deliberately kept separate from this check.
if (process.argv.includes('--audit')) {
  const { createServer } = await import('../live/node_modules/vite/dist/node/index.js')
  const { fileURLToPath } = await import('node:url')
  const root = fileURLToPath(new URL('../live/', import.meta.url))
  const server = await createServer({ root, configFile: join(root, 'vite.config.ts'),
    server: { middlewareMode: true, watch: null, ws: false } })
  try {
    const { interiorCases } = await server.ssrLoadModule('/src/furniture/interiorAudit.ts')
    const { lintSpec } = await server.ssrLoadModule('/src/test/lintHarness.ts')
    let total = 0
    for (const spec of interiorCases(process.argv.includes('--public'))) {
      const issues = lintSpec(spec)
      total += issues.length
      console.log(`${spec.id} · ${spec.finishes.interior} · ${issues.length} violations`)
      for (const { rule, msg } of issues) console.log(`  [${rule}] ${msg}`)
    }
    process.exitCode = total ? 1 : 0
  } finally { await server.close() }
} else await repairAuthoredLayout()

async function repairAuthoredLayout() {
const ROOT = new URL('../live/', import.meta.url).pathname
const LOGS = new URL('./logs/', import.meta.url).pathname
const FILES = { 'woodland-modern': 'woodland', 'la-rebuild': 'laRebuild', 'two-story': 'twoStory', 'desert-694': 'desertOne', 'desert-1118': 'desertThree' }
const args = process.argv.slice(2)
const home = args[0]
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }
const model = opt('model', 'opencode-go/deepseek-v4.1-flash'), rounds = Number(opt('rounds', 12))
const specPath = join(ROOT, 'src/model/homes', `${FILES[home]}.ts`)
const logFile = join(LOGS, `layoutfix-${home}.log`)
const log = async (s) => { console.log(`[${home}] ${s}`); await appendFile(logFile, s + '\n') }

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
const tidy = (it) => Object.fromEntries([...ORDER.filter((k) => k in it).map((k) => [k, it[k]]), ...Object.entries(it).filter(([k]) => !ORDER.includes(k))])
const formatItems = (items, indent) => '[\n' + items.map((it) => `${indent}  ${lit(tidy(it))},`).join('\n') + `\n${indent}]`

const run = (cmd, a) => new Promise((res) => execFile(cmd, a, { cwd: ROOT, maxBuffer: 1 << 26, timeout: 300000 }, (e, so, se) => res({ code: e ? e.code ?? 1 : 0, out: (so || '') + (se || '') })))
async function lint() {
  const r = await run('npx', ['vitest', 'run', `src/test/brief-${home}.test.ts`])
  if (r.code !== 0) return { ok: false, error: r.out.slice(-2500) }
  const rd = (p) => readFile(join(ROOT, p), 'utf8')
  return { ok: true, violations: JSON.parse(await rd(`src/test/lint-${home}.json`)), brief: await rd(`docs/layout/${home}.md`), items: JSON.parse(await rd(`src/test/furniture-${home}.json`)) }
}

const SYSTEM = 'You are an experienced residential interior designer who is also a meticulous engineer. You re-plan furniture layouts given in world coordinates (metres) so they are realistic, comfortable and free of collisions. You answer with JSON only.'
const RULES = `Goal: change the furniture list so the layout lint reports NO violations, while each room stays fully and sensibly furnished for its purpose.

Conventions (see the sizes table): an item faces local +z; rot (degrees) turns it about Y: rot 0 → front faces +z, 90 → +x, 180 → -z, -90 → -x. y is the ABSOLUTE world height of the item origin: omit y for floor items (they sit on the floor automatically); tabletop items (tableLamp, vase, books, a plantPot on furniture) need y = exactly the top of the item under them (its floor y + its height from the table; the lint accepts ±4 cm); art hangs with its back (local z = 0) on the wall face, facing into the room, its origin at its bottom-centre, so y = floor + ~1.2 (centre ≈ floor + 1.5); pendants and downlights use y: "ceiling". Floor height of each level is in the brief.

What the lint rejects: items sticking > 3 cm into walls; floor items overlapping (chairs may tuck under tables/desks, stools under islands); anything (except rugs) inside the 0.85 m door clearance on either side of a door (a wide slider/opening only needs one 0.9 m lane clear); furniture taller than a window sill standing against that window (kitchen runs: set p.uppers "none" under a window; vanities: p.mirror false); tabletop items without matching support; floor items with a y that differs from the floor; art/mirrors not flat on a wall, across any door/window span (+8 cm), bottom < 0.75 m, or behind furniture taller than their bottom; curtains not over a window/slider; doors unreachable on foot from the entrances; rooms less than 50% walkable; beds without a walkable long side; desks, dressers, wardrobes, vanities, toilets, tubs, showers, kitchen runs, sofas and benches without walkable floor in front.

Design like a professional: bed headboard against a solid wall, nightstands each side (lamps on them with exact y), art centred above the headboard; desk on a free wall with a dining chair as desk chair, never jammed against a bed; sofa facing the TV / fireplace / view with the coffee table ~0.45 m in front and a rug under the group; dining table with ≥ 0.9 m clear around it and its pendant centred above; kitchen runs along walls, island parallel with ≥ 1.0 m aisle and stools on the far side; bathroom fixtures against walls with reachable fronts; plants in corners or beside furniture, never in walkways; outdoor furniture on the deck/terrace clear of doors and walls. Keep ids of kept items; you may remove up to 10% (redundant decor only), add items when it helps, change rot, params (len, w, …), and positions freely. Fix every violation listed; move things decisively (to another free wall) rather than by centimetres.`

const sizes = await readFile(join(ROOT, 'docs/furniture-sizes.md'), 'utf8')
const knownTypes = new Set([...sizes.matchAll(/^\| (\w+) \|/gm)].map((m) => m[1]).concat(['model:lounge_chair', 'model:aircon']))
await mkdir(LOGS, { recursive: true })
let cur = await lint()
if (!cur.ok) { await log('spec does not build:\n' + cur.error); process.exit(1) }
const minItems = Math.floor(cur.items.length * 0.9)
let best = { src: await readFile(specPath, 'utf8'), ...cur, n: cur.violations.length }
const saveBest = () => writeFile(specPath + '.best', best.src)
await saveBest()
await log(`start: ${best.n} violations, ${best.items.length} items, model ${model}`)

// which room a violation belongs to: the room of its item, else a room named in the message
function roomOf(v, items, rooms) {
  const it = v.item && items.find((x) => x.id === v.item)
  if (it) { const r = rooms.find((q) => inPoly(it.x, it.z, q.poly)); return r ? r.name : 'outdoors' }
  const m = /room '([^']+)'/.exec(v.msg) || /from the (.+?) side/.exec(v.msg)
  return m ? m[1] : 'house'
}
function inPoly(x, z, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
// room polygons from the brief ("- id \"Name\" (...): ... polygon (x, z) (x, z) ...")
const roomsFromBrief = (brief) => [...brief.matchAll(/^- \S+ "([^"]+)" .*?polygon ((?:\(-?[\d.]+, -?[\d.]+\) ?)+)/gm)].map((m) => ({ name: m[1], poly: [...m[2].matchAll(/\((-?[\d.]+), (-?[\d.]+)\)/g)].map((q) => [Number(q[1]), Number(q[2])]) }))

const failures = new Map()
let note = ''
for (let r = 1; r <= rounds && best.n > 0; r++) {
  const rooms = roomsFromBrief(best.brief)
  const groups = new Map()
  for (const v of best.violations) { const k = roomOf(v, best.items, rooms); groups.set(k, [...(groups.get(k) ?? []), v]) }
  // focus on the worst room that has not just failed twice
  const focus = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).find(([k]) => (failures.get(k) ?? 0) < 2) ?? [...groups.entries()][0]
  if (!focus) break
  const [room, vs] = focus
  const roomItems = best.items.filter((it) => { const q = rooms.find((x) => inPoly(it.x, it.z, x.poly)); return (q ? q.name : 'outdoors') === room || vs.some((v) => v.item === it.id || v.msg.includes(it.id + ' (')) })
  const prompt = [RULES, note && `# Note on your previous attempt\n${note}`,
    `# This round: fix the ${vs.length} violation(s) in "${room}"\n${vs.map((v) => `- [${v.rule}] ${v.msg}`).join('\n')}\n\nItems in or involved with "${room}" (current values):\n${JSON.stringify(roomItems)}`,
    `# Whole-house brief for context (rooms, walls as built, openings, every item's world footprint, all violations)\n${best.brief}`,
    `# Furniture sizes and conventions\n${sizes}`,
    'Reply with ONLY one JSON object describing your changes for this room: {"update": [{"id": "...", ...only the fields you change; use null to delete a field such as y}], "add": [{full new item}], "remove": ["id", ...]}. Do not touch items of other rooms unless a violation here involves them.'].filter(Boolean).join('\n\n')
  let text = ''
  try { ({ text } = await callModel({ model, system: SYSTEM, messages: [{ role: 'user', content: prompt }], maxTokens: 16000, thinking: 0 })) } catch (e) { await log(`round ${r}: model error ${e.message}`); continue }
  let patch
  try { patch = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch { note = 'Your previous reply was not valid JSON. Reply with the JSON object only.'; await log(`round ${r} [${room}]: invalid JSON`); continue }
  // apply the patch to a copy of the list
  const items = best.items.map((it) => ({ ...it, p: it.p ? { ...it.p } : undefined }))
  let bad = ''
  for (const u of patch.update ?? []) {
    const it = items.find((x) => x.id === u?.id)
    if (!it) { bad = `update of unknown id ${u?.id}`; break }
    for (const [k, val] of Object.entries(u)) { if (k === 'id') continue; if (val === null) delete it[k]; else if (k === 'p' && typeof val === 'object') it.p = { ...(it.p ?? {}), ...val }; else it[k] = val }
  }
  for (const a of patch.add ?? []) { if (!a || typeof a.id !== 'string' || items.some((x) => x.id === a.id)) { bad = `bad or duplicate added id ${a?.id}`; break } items.push(a) }
  const rm = new Set(patch.remove ?? [])
  const next = items.filter((it) => !rm.has(it.id))
  if (!bad && next.length < minItems) bad = `too many removals (${next.length} < ${minItems} items)`
  if (!bad) { const t = next.find((it) => typeof it.type !== 'string' || !knownTypes.has(it.type) || !Number.isFinite(it.x) || !Number.isFinite(it.z)); if (t) bad = `item ${t.id} needs a known type and numeric x/z` }
  if (bad) { note = `Your previous reply was rejected: ${bad}.`; await log(`round ${r} [${room}]: rejected (${bad})`); failures.set(room, (failures.get(room) ?? 0) + 1); continue }
  // keep only fields the spec knows; models sometimes say "params" for p
  for (const it of next) {
    if (it.params && typeof it.params === 'object') { it.p = { ...(it.p ?? {}), ...it.params } }
    for (const k of Object.keys(it)) if (!ORDER.includes(k)) delete it[k]
    if (it.p && !Object.keys(it.p).length) delete it.p
  }
  const [a, b] = furnitureSpan(best.src)
  const indent = best.src.slice(best.src.lastIndexOf('\n', a) + 1).match(/^\s*/)[0]
  const src = best.src.slice(0, a) + formatItems(next, indent) + best.src.slice(b)
  await writeFile(specPath, src)
  const res = await lint()
  if (!res.ok) { await writeFile(specPath, best.src); note = `Your previous change broke the build: ${res.error.slice(0, 600)}`; await log(`round ${r} [${room}]: build error`); continue }
  const n = res.violations.length
  if (n <= best.n) {
    note = n < best.n ? `Accepted: ${best.n} → ${n} violations.` : 'Accepted, but the count did not drop; be more decisive.'
    await log(`round ${r} [${room}]: ${best.n} → ${n} (accepted)`)
    best = { src, ...res, n }
    await saveBest()
    if (n < best.n + 1) failures.delete(room)
  } else {
    const before = new Set(best.violations.map((v) => v.msg))
    const fresh = res.violations.filter((v) => !before.has(v.msg)).slice(0, 10).map((v) => `- [${v.rule}] ${v.msg}`)
    await writeFile(specPath, best.src)
    failures.set(room, (failures.get(room) ?? 0) + 1)
    note = `Your previous change for "${room}" made the house worse (${n} vs ${best.n} violations) and was discarded. It introduced:\n${fresh.join('\n')}`
    await log(`round ${r} [${room}]: ${best.n} → ${n} (rejected)`)
  }
}
await writeFile(specPath, best.src)
await log(`done: ${best.n} violations left`)

}
