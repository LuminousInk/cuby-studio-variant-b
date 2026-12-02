#!/usr/bin/env node
// Higgsfield production CLI for the Aspen static studio. The Higgsfield MCP tools are called by Claude; this file is the
// bookkeeping around them: what to generate next, record results, convert files, extract frames, budget and QA.
//
//   node higgs/scripts/higgs.mjs status
//   node higgs/scripts/higgs.mjs next [--tier 1] [--limit 4] [--json]
//   node higgs/scripts/higgs.mjs start <id> [--job <jobId>]
//   node higgs/scripts/higgs.mjs record <id> --url <https://...> [--job J] [--cost credits] [--model name]   (downloads, converts, marks done)
//   node higgs/scripts/higgs.mjs record <id> --file <local path> [...]
//   node higgs/scripts/higgs.mjs fail <id> [--note text] | skip <id> | reset <id>
//   node higgs/scripts/higgs.mjs frames                (hero frame sequences from the finished exterior clips)
//   node higgs/scripts/higgs.mjs budget [--set-balance N] [--set-image C] [--set-video C] [--reserve PCT]
//   node higgs/scripts/higgs.mjs qa                     (privacy, manifest, files, sizes)
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync } from 'node:fs'
import { dirname, join, resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const HIGGS = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = resolve(HIGGS, '..')
const MANIFEST = join(HIGGS, 'manifest.json')
const BUDGET = join(HIGGS, 'budget.json')
const abs = (p) => join(REPO, p)
const load = () => JSON.parse(readFileSync(MANIFEST, 'utf8'))
const save = (m) => writeFileSync(MANIFEST, JSON.stringify(m, null, 2) + '\n')
const budgetLoad = () => existsSync(BUDGET) ? JSON.parse(readFileSync(BUDGET, 'utf8')) : { balance_credits: null, reserve_pct: 10, unit_costs: { image: null, video: null }, spent_credits: 0 }
const args = process.argv.slice(2)
const cmd = args[0]
const flag = (n, d = null) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : (args[i + 1] ?? true) }
const has = (n) => args.includes(`--${n}`)
const byId = (m, id) => { const a = m.assets.find((x) => x.id === id); if (!a) { console.error(`unknown asset ${id}`); process.exit(2) } return a }
const ff = (a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['ignore', 'inherit', 'inherit'] })

function refPath(m, r) {
  if (r.type === 'guide') return r.path
  return byId(m, r.id).out
}

function ready(m, a) { return a.status === 'pending' && a.deps.every((d) => byId(m, d).status === 'done') }

if (cmd === 'status') {
  const m = load(), b = budgetLoad()
  const w = Math.max(...m.assets.map((a) => a.id.length))
  for (const a of m.assets) console.log(`T${a.tier} ${a.kind.padEnd(5)} ${a.id.padEnd(w)} ${a.status.padEnd(9)} ${a.cost_credits ?? ''}`)
  const done = m.assets.filter((a) => a.status === 'done')
  const spent = m.assets.reduce((s, a) => s + (a.cost_credits ?? 0), 0)
  console.log(`\n${done.length}/${m.assets.length} done · spent ${spent} credits · balance ${b.balance_credits ?? 'unset'} · reserve ${b.reserve_pct}%`)
} else if (cmd === 'next') {
  const m = load(), tier = Number(flag('tier', 3)), limit = Number(flag('limit', 4))
  const list = m.assets.filter((a) => a.tier <= tier && ready(m, a)).slice(0, limit)
  if (has('json')) { console.log(JSON.stringify(list.map((a) => ({ ...a, refPaths: a.refs.map((r) => refPath(m, r)) })), null, 2)); process.exit(0) }
  if (!list.length) console.log('nothing ready (all done, or waiting on dependencies / failures)')
  for (const a of list) {
    console.log(`\n=== ${a.id} [${a.kind}, tier ${a.tier}, ${a.aspect}${a.duration_s ? ', ' + a.duration_s + 's' : ''}] ${a.title}`)
    console.log(`PROMPT: ${a.prompt}`)
    for (const r of a.refs) { const p = refPath(m, r); console.log(`REF: ${p} ${existsSync(abs(p)) ? '(exists)' : '(MISSING)'}`) }
    console.log(`OUT: ${a.out}`)
  }
} else if (cmd === 'start') {
  const m = load(), a = byId(m, args[1]); a.status = 'submitted'; if (flag('job')) a.job_id = flag('job'); save(m); console.log(`${a.id}: submitted`)
} else if (cmd === 'record') {
  const m = load(), a = byId(m, args[1]), out = abs(a.out)
  mkdirSync(dirname(out), { recursive: true })
  const tmp = out + '.dl'
  if (flag('url')) execFileSync('curl', ['-fsSL', '-m', '300', '-o', tmp, flag('url')], { stdio: 'inherit' })
  else if (flag('file')) copyFileSync(flag('file'), tmp)
  else { console.error('need --url or --file'); process.exit(2) }
  if (a.kind === 'image') ff(['-i', tmp, '-vf', 'scale=1920:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '86', '-frames:v', '1', out])
  else ff(['-i', tmp, '-an', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out])
  if (a.kind === 'image') ff(['-i', tmp, '-vf', 'scale=640:-2', '-c:v', 'libwebp', '-quality', '78', '-frames:v', '1', out.replace('.webp', '-thumb.webp')])
  rmSync(tmp, { force: true })
  if (a.layer_out) {
    mkdirSync(dirname(abs(a.layer_out)), { recursive: true })
    const base = byId(m, a.deps[0]).out, mask = abs(`higgs/guides/aspen/masks/${a.station}-${a.axis}.png`)
    execFileSync('python3', [join(HIGGS, 'scripts/layers.py'), abs(base), out, abs(a.layer_out), ...(existsSync(mask) ? [mask] : [])], { stdio: 'inherit' })
  }
  a.status = 'done'; a.url = flag('url', a.url); a.job_id = flag('job', a.job_id); a.model = flag('model', a.model)
  if (flag('cost') != null) a.cost_credits = Number(flag('cost'))
  save(m); console.log(`${a.id}: done -> ${a.out}`)
} else if (cmd === 'fail' || cmd === 'skip' || cmd === 'reset') {
  const m = load(), a = byId(m, args[1]); a.status = cmd === 'fail' ? 'failed' : cmd === 'skip' ? 'skipped' : 'pending'
  if (flag('note')) a.notes = flag('note'); save(m); console.log(`${a.id}: ${a.status}`)
} else if (cmd === 'frames') {
  const m = load()
  const clips = ['vid-ext-1', 'vid-ext-2', 'vid-ext-3', 'vid-ext-4'].map((id) => byId(m, id))
  const doneClips = clips.filter((c) => c.status === 'done' && existsSync(abs(c.out)))
  if (doneClips.length !== clips.length) { console.error(`only ${doneClips.length}/4 exterior clips finished; run placeholders.py for a stand-in sequence`); process.exit(1) }
  const styles = JSON.parse(readFileSync(join(HIGGS, 'styles.json'), 'utf8'))
  const profiles = { desktop: { w: 1280, total: 160 }, mobile: { w: 720, total: 96 } }
  const info = {}
  for (const [name, p] of Object.entries(profiles)) {
    const dir = join(HIGGS, 'assets/frames', name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
    const per = Math.floor(p.total / clips.length), beats = []
    let n = 0
    clips.forEach((c, i) => {
      const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', abs(c.out)]).toString().trim()) || c.duration_s
      const fps = per / dur
      ff(['-i', abs(c.out), '-vf', `fps=${fps},scale=${p.w}:-2:flags=lanczos`, '-frames:v', String(per), '-start_number', String(n + 1), '-c:v', 'libwebp', '-quality', '72', join(dir, '%04d.webp')])
      beats.push({ start: n, end: n + per - 1, clip: c.id })
      n += per
    })
    const st = styles.exteriorStages
    info[name] = { dir: `frames/${name}`, count: n, ext: 'webp', pad: 4, beats: beats.map((b, i) => ({ ...b, title: st[i + 1].title, body: st[i + 1].body })) }
  }
  writeFileSync(join(HIGGS, 'assets/frames.json'), JSON.stringify({ placeholder: false, stages: styles.exteriorStages.map((s) => ({ id: s.id, title: s.title, body: s.body })), ...info }, null, 2))
  console.log('frames:', info.desktop.count, 'desktop,', info.mobile.count, 'mobile')
} else if (cmd === 'budget') {
  const b = budgetLoad()
  if (flag('set-balance') != null) b.balance_credits = Number(flag('set-balance'))
  if (flag('set-image') != null) b.unit_costs.image = Number(flag('set-image'))
  if (flag('set-video') != null) b.unit_costs.video = Number(flag('set-video'))
  if (flag('reserve') != null) b.reserve_pct = Number(flag('reserve'))
  writeFileSync(BUDGET, JSON.stringify(b, null, 2) + '\n')
  const m = load(), spent = m.assets.reduce((s, a) => s + (a.cost_credits ?? 0), 0)
  const { image, video } = b.unit_costs
  if (b.balance_credits == null || image == null || video == null) {
    console.log('Set the live numbers first (from the Higgsfield balance + estimate tools):\n  node higgs/scripts/higgs.mjs budget --set-balance <credits> --set-image <credits per still> --set-video <credits per 5s clip>')
  } else {
    const usable = b.balance_credits * (1 - b.reserve_pct / 100) - 0
    let left = usable, plan = []
    for (const a of m.assets.filter((x) => x.status === 'pending' || x.status === 'failed')) {
      const c = a.kind === 'video' ? video : image
      if (c <= left) { left -= c; plan.push(a.id) }
    }
    console.log(`balance ${b.balance_credits} · reserve ${b.reserve_pct}% · usable ${usable.toFixed(1)} · already spent ${spent}`)
    const all = m.assets.filter((x) => x.status === 'pending' || x.status === 'failed')
    for (const t of [1, 2, 3]) {
      const set = all.filter((a) => a.tier <= t)
      const cost = set.reduce((s, a) => s + (a.kind === 'video' ? video : image), 0)
      console.log(`  through tier ${t}: ${set.length} assets cost ${cost} credits ${cost <= usable ? 'FITS' : 'over by ' + (cost - usable).toFixed(1)}`)
    }
    console.log(`greedy plan (priority order) fits ${plan.length} of ${all.length}; first not affordable: ${all.find((a) => !plan.includes(a.id))?.id ?? 'none'}`)
  }
} else if (cmd === 'qa') {
  const m = load(); let bad = 0
  const fail = (s) => { console.log('FAIL', s); bad++ }
  const forbid = [/la[- ]?rebuild/i, /palisades/i, /client/i, /\bparcel\b/i, /\baddress\b/i]
  const text = JSON.stringify(m.assets.map((a) => [a.prompt, a.title])) + readFileSync(join(HIGGS, 'styles.json'), 'utf8')
  for (const re of forbid) if (re.test(text)) fail(`privacy: manifest/styles mention ${re}`)
  const ids = new Set(m.assets.map((a) => a.id))
  for (const a of m.assets) {
    for (const d of a.deps) if (!ids.has(d)) fail(`${a.id}: unknown dep ${d}`)
    if (a.status === 'done' && !existsSync(abs(a.out))) fail(`${a.id}: marked done but ${a.out} missing`)
    if (a.status === 'done' && a.kind === 'image') {
      const dim = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', abs(a.out)]).toString().trim()
      const [w, h] = dim.split(',').map(Number)
      if (Math.abs(w / h - 16 / 9) > 0.02) fail(`${a.id}: aspect ${w}x${h} is not 16:9`)
      const kb = statSync(abs(a.out)).size / 1024
      if (kb > 450) console.log(`WARN ${a.id}: ${kb.toFixed(0)} KB (consider lower quality)`)
    }
  }
  const seen = new Set()
  const cyc = (id, st = []) => { if (st.includes(id)) fail(`dependency cycle at ${id}`); else if (!seen.has(id)) { seen.add(id); m.assets.find((a) => a.id === id).deps.forEach((d) => cyc(d, [...st, id])) } }
  m.assets.forEach((a) => cyc(a.id))
  console.log(bad ? `QA: ${bad} problem(s)` : 'QA: ok'); process.exit(bad ? 1 : 0)
} else {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 16).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'))
}
