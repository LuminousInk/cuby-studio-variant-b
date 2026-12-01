// node tools/artifact-inventory.mjs [dist] counts the files eligible for the artifact manifest.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const dist = process.argv[2] ?? 'live/dist'
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const inlinedCss = html.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"/)?.[1]
const rows = new Map()
const total = { files: 0, bytes: 0 }

function walk(dir) {
  for (const entry of readdirSync(join(dist, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) {
      walk(path)
    } else if (path !== inlinedCss) {
      const group = dir.split('/').slice(0, 2).join('/')
      const row = rows.get(group) ?? { files: 0, bytes: 0 }
      const bytes = statSync(join(dist, path)).size
      row.files++
      row.bytes += bytes
      total.files++
      total.bytes += bytes
      rows.set(group, row)
    }
  }
}

walk('assets')
console.table(Object.fromEntries([...rows.entries(), ['Total', total]]))
