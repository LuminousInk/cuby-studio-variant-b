#!/usr/bin/env node
// Turn higgs/dist into artifact inputs: <out>/page.html (page content only, CSS inlined) + chunk-N.json file lists (<=240 files each).
//   node higgs/scripts/make-artifact.mjs <out-dir>
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
const HIGGS = join(dirname(fileURLToPath(import.meta.url)), '..'), DIST = join(HIGGS, 'dist')
const OUT = process.argv[2]; if (!OUT) { console.error('usage: make-artifact.mjs <out-dir>'); process.exit(2) }
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); cpSync(DIST, OUT, { recursive: true })
const html = readFileSync(join(DIST, 'index.html'), 'utf8'), css = readFileSync(join(DIST, 'studio.css'), 'utf8')
const title = html.match(/<title>(.*?)<\/title>/s)[1]
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, '')
writeFileSync(join(OUT, 'page.html'), `<title>${title}</title>\n<style>\n${css}\n</style>\n${body}\n<script type="module" src="studio.js"></script>\n`)
const files = []
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(relative(OUT, p)) } }
walk(OUT)
const list = files.filter((f) => !['page.html', 'index.html', 'studio.css'].includes(f)).sort()
for (let i = 0; i * 240 < list.length; i++) writeFileSync(join(OUT, `chunk-${i + 1}.json`), JSON.stringify(list.slice(i * 240, (i + 1) * 240).map((path) => ({ path }))))
console.log(`page.html + ${Math.ceil(list.length / 240)} chunk(s), ${list.length} files`)
