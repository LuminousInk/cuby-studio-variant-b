// Preview a room layout with node tools/relayout.mjs <home> --rooms <id,...> --dry.
// Read the printed report's before/after plans before writing the selected rooms.
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { parseArgs } from 'node:util'

const root = fileURLToPath(new URL('../live/', import.meta.url))
const require = createRequire(join(root, 'package.json'))
const { parseSync } = require('rolldown/utils')
const files = { aspen: 'aspen', 'modern-farmhouse': 'modernFarmhouse', 'woodland-modern': 'woodland', 'la-rebuild': 'laRebuild', 'desert-694': 'desertOne', 'desert-1118': 'desertThree' }
const { values, positionals: [home] } = parseArgs({ allowPositionals: true, options: {
  style: { type: 'string' },
  rooms: { type: 'string', default: 'all' },
  seeds: { type: 'string', default: '1,2,3' },
  ms: { type: 'string', default: '2500' },
  dry: { type: 'boolean' },
  apply: { type: 'string' },
  'allow-drop': { type: 'boolean' },
} })
if (!Object.hasOwn(files, home) || !values.rooms.trim() || !values.seeds.split(',').every((s) => /^-?\d+$/.test(s) && Number.isSafeInteger(Number(s)))
  || (values.style && (!values.dry || values.apply)) || (values.apply && values.dry) || !Number.isFinite(Number(values.ms)) || Number(values.ms) < 1) {
  console.error(`Usage: node tools/relayout.mjs <${Object.keys(files).join('|')}> [--rooms id,level/id|all] [--style PACKAGE --dry] [--seeds 1,2,3] [--ms 2500] [--dry] [--allow-drop] [--apply report.json]`)
  process.exit(2)
}

const specPath = join(root, 'src/model/homes', `${files[home]}.ts`)
const source = await readFile(specPath, 'utf8')
const reportDir = await mkdtemp(join(tmpdir(), `cuby-relayout-${home}-`))
const reportPath = values.apply ?? join(reportDir, 'report.json')
const sourceHash = createHash('sha256').update(source).digest('hex')
const run = (args, env = {}) => promisify(execFile)('npx', ['vitest', 'run', ...args], {
  cwd: root, env: { ...process.env, ...env }, timeout: 900000, maxBuffer: 1 << 22,
})

function literal(value) {
  if (typeof value === 'string') return `'${value.replace(/['\\]/g, '\\$&').replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`
  return `{ ${Object.entries(value).map(([k, v]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : literal(k)}: ${literal(v)}`).join(', ')} }`
}

function rewriteFurniture(result, original) {
  const { program, errors } = parseSync(specPath, source)
  if (errors.length) throw new Error(errors.map((error) => error.message).join('\n'))
  const spec = program.body.flatMap((node) => node.declaration?.declarations ?? [])
    .find((decl) => decl.id.name === files[home])?.init
  const property = (object, key) => object?.type === 'ObjectExpression'
    ? object.properties.find((node) => node.type === 'Property' && (node.key.name ?? node.key.value) === key)?.value
    : undefined
  const array = property(spec, 'furniture')
  if (array?.type !== 'ArrayExpression') throw new Error('Expected a literal furniture array in the home spec')
  const before = new Map(original.map((item) => [item.id, item]))
  const after = new Map(result.map((item) => [item.id, item]))
  const edits = []
  for (const element of array.elements) {
    const id = property(element, 'id')?.value
    if (typeof id !== 'string' || !before.has(id)) throw new Error('Expected a literal furniture item with a unique id')
    const next = after.get(id)
    const a = element.start
    const b = !next && source[element.end] === ',' ? element.end + 1 : element.end
    if (JSON.stringify(next) !== JSON.stringify(before.get(id))) edits.push({ a, b, text: next ? literal(next) : '' })
    before.delete(id)
    after.delete(id)
  }
  if (before.size || after.size) throw new Error('Furniture ids in the source changed during layout')
  return edits.reduceRight((text, { a, b, text: value }) => text.slice(0, a) + value + text.slice(b), source)
}

async function save(text) {
  const staged = `${specPath}.relayout-${process.pid}`
  await writeFile(staged, text)
  await rename(staged, specPath)
}

try {
  if (!values.apply) await run(['src/test/relayout.test.ts'], {
    RELAYOUT_HOME: home, RELAYOUT_STYLE: values.style ?? '', RELAYOUT_ROOMS: values.rooms, RELAYOUT_OUT: reportPath,
    RELAYOUT_SEEDS: values.seeds, RELAYOUT_MS: values.ms, RELAYOUT_ALLOW_DROP: values['allow-drop'] ? '1' : '0',
  })
  const rep = JSON.parse(await readFile(reportPath, 'utf8'))
  if (values.apply && (rep.home !== home || rep.sourceHash !== sourceHash)) throw new Error('Spec changed since the report was generated. Run a new preview.')
  if (!values.apply) await writeFile(reportPath, JSON.stringify({ ...rep, sourceHash }, null, 1))
  const md = [`# Relayout ${home} · lint ${rep.before} → ${rep.after}`, '']
  for (const room of rep.rooms) {
    const decision = room.accepted ? 'Selected' : 'Kept original'
    md.push(`## ${room.name} · ${decision}`, '',
      `Lint ${room.before.room.length} → ${room.after?.room.length ?? '—'} · Walkable ${room.before.walk} → ${room.after?.walk ?? '—'} · Design gain ${room.after?.designGain ?? '—'}`, '',
      ...room.notes.map((n) => `- ${n}`), '', '### Before', room.mapBefore, '', '### Candidate', room.mapAfter, '')
    console.log(`[${home}] ${room.room}: ${decision.toLowerCase()}. Room lint ${room.before.room.length} → ${room.after?.room.length ?? '—'}`)
  }
  const maps = join(reportDir, 'rooms.md')
  await writeFile(maps, md.join('\n'))
  console.log(`[${home}] lint ${rep.before} → ${rep.after}. Review ${maps} (JSON ${reportPath})`)
  if (!values.dry && rep.rooms.some((room) => room.accepted)) {
    const next = rewriteFurniture(rep.furniture, rep.original)
    if (await readFile(specPath, 'utf8') !== source) throw new Error('Spec changed during layout. Run the tool again.')
    const brief = [`src/test/brief-${home}.test.ts`]
    await save(next)
    try {
      await run(brief)
      const violations = JSON.parse(await readFile(join(root, `src/test/lint-${home}.json`), 'utf8'))
      if (violations.length !== rep.after) throw new Error(`Written spec linted at ${violations.length}; expected ${rep.after}`)
    } catch (err) {
      if (await readFile(specPath, 'utf8') === next) {
        await save(source)
        await run(brief)
      }
      throw err
    }
    console.log(`[${home}] updated ${specPath}`)
  }
} catch (err) {
  console.error((err.stdout ?? '') + (err.stderr ?? '') || err.message)
  process.exitCode = 1
}
