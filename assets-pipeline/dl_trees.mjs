// download (cache only) the raw tree gltfs
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
const UA = { 'User-Agent': 'Mozilla/5.0 Chrome/130' }
const CACHE = join(dirname(new URL(import.meta.url).pathname), '.cache')
async function get(url) { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(r.status + url); return Buffer.from(await r.arrayBuffer()) }
for (const id of process.argv.slice(2)) {
  const files = JSON.parse((await get(`https://api.polyhaven.com/files/${id}`)).toString())
  const g = files.gltf['1k'].gltf
  const dir = join(CACHE, 'models', id); await mkdir(dir, { recursive: true })
  if (!existsSync(join(dir, id + '.gltf'))) {
    await writeFile(join(dir, id + '.gltf'), await get(g.url))
    for (const [rel, info] of Object.entries(g.include || {})) { const p = join(dir, rel); await mkdir(dirname(p), { recursive: true }); await writeFile(p, await get(info.url)) }
  }
  console.log('ok', id)
}
