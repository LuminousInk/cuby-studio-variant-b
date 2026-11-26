#!/usr/bin/env node
// wk — tiny orchestrator that hands bounded coding tasks to OpenCode Go models
// (DeepSeek V4.1 Flash, GLM-5.3, ...) and loops on typecheck errors.
//
// Usage:
//   NODE_USE_ENV_PROXY=1 node tools/wk.mjs tasks.json [--only id1,id2] [--concurrency 4]
//
// tasks.json = { "root": "live", "defaults": {...}, "tasks": [ {
//    "id": "sofa", "model": "opencode-go/glm-5.3",
//    "context": ["src/a.ts"],            // files pasted into the prompt (read-only for the model)
//    "outputs": ["src/furniture/sofa.ts"], // files the model must write (full contents)
//    "instructions": "...",
//    "check": "tsc" | "none" | "test:src/x.test.ts",
//    "maxIters": 3, "maxTokens": 32000 } ] }
//
// Reply protocol the model must use:
//   === FILE: path/relative/to/root ===
//   ...full file...
//   === END FILE ===
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile, execSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const ENDPOINT = 'https://opencode.ai/inference/anthropic/v1/messages'
const TOOLS_DIR = dirname(new URL(import.meta.url).pathname)
const LOG_DIR = join(TOOLS_DIR, 'logs')

let tokenCache = null
function getToken() {
  if (tokenCache) return tokenCache
  const out = execSync('npx --yes @opencode/console token --json', { env: { ...process.env, NODE_USE_ENV_PROXY: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  tokenCache = JSON.parse(out).access_token
  return tokenCache
}

const BASE_SYSTEM = `You are a senior TypeScript + three.js graphics engineer working inside an existing Vite + React 19 + TypeScript (strict) project that uses three.js r187 (ES modules, import from 'three' and 'three/examples/jsm/...').
Rules:
- Write production-quality, strictly typed TypeScript. No 'any' unless unavoidable. No unused variables or imports (the build fails on them).
- Only use dependencies already present: three, react, react-dom, postprocessing, n8ao, three-mesh-bvh, three-gpu-pathtracer.
- Units are METRES, Y is up, the ground is y=0 unless stated.
- Geometry must be watertight-looking: no z-fighting (offset coplanar faces by >=1mm), no floating parts, sensible bevels on visible hard edges where it helps realism.
- Keep draw calls low: merge static geometry per material where practical (BufferGeometryUtils.mergeGeometries from 'three/examples/jsm/utils/BufferGeometryUtils.js').
- Never invent files or APIs that are not shown to you; use only the interfaces given in the context files.
- Reply ONLY with complete files in this exact format (no other prose):
=== FILE: <path> ===
<full file contents>
=== END FILE ===`

function parseFiles(text) {
  const files = []
  const re = /=== FILE: (.+?) ===\n([\s\S]*?)\n=== END FILE ===/g
  let m
  while ((m = re.exec(text))) {
    let body = m[2]
    // strip accidental markdown fences
    body = body.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```\s*$/, '')
    files.push({ path: m[1].trim(), content: body.endsWith('\n') ? body : body + '\n' })
  }
  return files
}

async function callModel({ model, system, messages, maxTokens = 32000, thinking = 12000 }) {
  const payload = { model, max_tokens: maxTokens, system, messages, stream: true }
  payload.thinking = thinking > 0 ? { type: 'enabled', budget_tokens: thinking } : { type: 'disabled' }
  const body = JSON.stringify(payload)
  let lastErr
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01',
          'x-api-key': getToken(),
          'x-opencode-session': randomUUID(),
        },
        body,
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(`HTTP ${res.status}: ${t.slice(0, 400)}`)
      }
      let text = ''
      let usage = {}
      const decoder = new TextDecoder()
      let buf = ''
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true })
        let idx
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const evt = buf.slice(0, idx)
          buf = buf.slice(idx + 2)
          const dataLine = evt.split('\n').find((l) => l.startsWith('data:'))
          if (!dataLine) continue
          const data = dataLine.slice(5).trim()
          if (!data || data === '[DONE]') continue
          let j
          try { j = JSON.parse(data) } catch { continue }
          if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') text += j.delta.text
          if (j.type === 'message_delta' && j.usage) usage = { ...usage, ...j.usage }
          if (j.type === 'message_start' && j.message?.usage) usage = { ...usage, ...j.message.usage }
          if (j.type === 'error') throw new Error('stream error: ' + JSON.stringify(j.error).slice(0, 300))
        }
      }
      return { text, usage }
    } catch (e) {
      lastErr = e
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
    }
  }
  throw lastErr
}

function run(cmd, args, cwd) {
  return new Promise((resolveP) => {
    execFile(cmd, args, { cwd, maxBuffer: 20 * 1024 * 1024, timeout: 600000 }, (err, stdout, stderr) => {
      resolveP({ code: err ? (err.code ?? 1) : 0, out: (stdout || '') + (stderr || '') })
    })
  })
}

async function check(task, root) {
  // a task may require several checks: ["tsc", "test:src/x.test.ts"]; all must pass
  if (Array.isArray(task.check)) {
    const reports = []
    for (const c of task.check) {
      const r = await check({ ...task, check: c }, root)
      if (!r.ok) reports.push(`--- ${c} ---\n${r.report}`)
    }
    return { ok: reports.length === 0, report: reports.join('\n\n') }
  }
  if (!task.check || task.check === 'none') return { ok: true, report: '' }
  if (task.check === 'tsc') {
    const r = await run('npx', ['tsc', '--noEmit', '-p', 'tsconfig.app.json'], root)
    const lines = r.out.split('\n')
    const mine = lines.filter((l) => task.outputs.some((o) => l.includes(o)))
    if (mine.length === 0) return { ok: true, report: '' }
    return { ok: false, report: mine.slice(0, 60).join('\n') }
  }
  if (task.check.startsWith('test:')) {
    const file = task.check.slice(5)
    const r = await run('npx', ['vitest', 'run', file], root)
    return { ok: r.code === 0, report: r.out.slice(-6000) }
  }
  return { ok: true, report: '' }
}

async function runTask(task, cfg) {
  const root = resolve(cfg.rootAbs)
  const model = task.model || cfg.defaults?.model || 'opencode-go/glm-5.3'
  const ctxParts = []
  for (const c of task.context || []) {
    const p = join(root, c)
    if (!existsSync(p)) { ctxParts.push(`(missing context file ${c})`); continue }
    ctxParts.push(`=== CONTEXT FILE: ${c} ===\n${await readFile(p, 'utf8')}\n=== END CONTEXT FILE ===`)
  }
  const existing = []
  for (const o of task.outputs) {
    const p = join(root, o)
    if (existsSync(p)) existing.push(`=== CURRENT CONTENT OF ${o} (rewrite it fully) ===\n${await readFile(p, 'utf8')}\n=== END ===`)
  }
  const userMsg = [
    ctxParts.length ? 'Context files (read-only):\n\n' + ctxParts.join('\n\n') : '',
    existing.join('\n\n'),
    `TASK (${task.id}):\n${task.instructions}`,
    `You must output exactly these files: ${task.outputs.join(', ')}.`,
  ].filter(Boolean).join('\n\n')
  const system = BASE_SYSTEM + (cfg.defaults?.system ? '\n\n' + cfg.defaults.system : '') + (task.system ? '\n\n' + task.system : '')
  const messages = [{ role: 'user', content: userMsg }]
  const maxIters = task.maxIters ?? 3
  await mkdir(LOG_DIR, { recursive: true })
  // keep the originals so a task that never passes its checks leaves the tree as it found it
  const originals = new Map()
  for (const o of task.outputs) { const p = join(root, o); originals.set(p, existsSync(p) ? await readFile(p, 'utf8') : null) }
  const restore = async () => { for (const [p, c] of originals) { if (c === null) { if (existsSync(p)) await rename(p, p + '.failed'); continue } await writeFile(p, c) } }
  const t0 = Date.now()
  for (let iter = 1; iter <= maxIters; iter++) {
    const { text, usage } = await callModel({ model, system, messages, maxTokens: task.maxTokens || 64000, thinking: task.thinking ?? cfg.defaults?.thinking ?? 12000 })
    await writeFile(join(LOG_DIR, `${task.id}-${iter}.md`), `# ${task.id} iter ${iter} (${model})\n\nusage: ${JSON.stringify(usage)}\n\n## response\n\n${text}`)
    const files = parseFiles(text)
    const wanted = new Set(task.outputs)
    const got = files.filter((f) => wanted.has(f.path))
    if (got.length === 0) {
      messages.push({ role: 'assistant', content: text || '(empty)' }, { role: 'user', content: 'Your reply did not contain the required files in the exact === FILE: path === ... === END FILE === format. Reply again with the complete files only.' })
      continue
    }
    for (const f of got) {
      const p = join(root, f.path)
      await mkdir(dirname(p), { recursive: true })
      await writeFile(p, f.content)
    }
    const res = await check(task, root)
    const secs = ((Date.now() - t0) / 1000).toFixed(0)
    if (res.ok) {
      console.log(`✔ ${task.id} [${model}] ok after ${iter} iter(s), ${secs}s, out=${usage.output_tokens ?? '?'} tok`)
      return { id: task.id, ok: true, iters: iter }
    }
    console.log(`… ${task.id} iter ${iter} failed check (${secs}s); feeding back ${res.report.split('\n').length} lines`)
    messages.push({ role: 'assistant', content: text }, { role: 'user', content: `The checker reported these problems:\n\n${res.report}\n\nFix them. Reply with the complete corrected files only, same format.` })
  }
  console.log(`✘ ${task.id} [${model}] still failing after ${maxIters} iterations; originals restored`)
  await restore()
  return { id: task.id, ok: false }
}

async function main() {
  const args = process.argv.slice(2)
  const file = args[0]
  if (!file) { console.error('usage: wk.mjs tasks.json [--only a,b] [--concurrency n]'); process.exit(2) }
  const cfg = JSON.parse(await readFile(file, 'utf8'))
  cfg.rootAbs = resolve(dirname(resolve(file)), cfg.root || '.')
  const onlyIdx = args.indexOf('--only')
  const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',')) : null
  const concIdx = args.indexOf('--concurrency')
  const conc = concIdx >= 0 ? +args[concIdx + 1] : 4
  const tasks = cfg.tasks.filter((t) => !only || only.has(t.id))
  getToken()
  const results = []
  let next = 0
  async function worker() {
    while (next < tasks.length) {
      const t = tasks[next++]
      try { results.push(await runTask(t, cfg)) } catch (e) { console.log(`✘ ${t.id} error: ${e.message}`); results.push({ id: t.id, ok: false, error: e.message }) }
    }
  }
  await Promise.all(Array.from({ length: Math.min(conc, tasks.length) }, worker))
  console.log('\nSUMMARY ' + results.map((r) => `${r.ok ? 'ok' : 'FAIL'}:${r.id}`).join(' '))
}
main()
