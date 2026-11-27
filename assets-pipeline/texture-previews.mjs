// Build the small opening texture packs from production viewer traces.
// node assets-pipeline/texture-previews.mjs live/public/assets <trace.json> [...]
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const [root, ...traces] = process.argv.slice(2)
await mkdir(join(root, 'previews'), { recursive: true })
const homes = new Map()
for (const trace of traces) {
  const { home, openingTextures } = JSON.parse(await readFile(trace, 'utf8'))
  const used = homes.get(home) ?? new Set()
  for (const path of openingTextures) used.add(path)
  homes.set(home, used)
}
for (const [home, files] of homes) {
  const previews = {}
  for (const path of [...files].sort()) {
    if (!/^tex\/[\w-]+\/(color|normal|arm)\.webp$/.test(path)) continue
    const source = join(root, path)
    if ((await stat(source)).size < 32_000) continue
    const webp = await sharp(source).resize({ width: 128, height: 128, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 74 }).toBuffer()
    previews[path] = webp.toString('base64')
  }
  await writeFile(join(root, 'previews', home + '.json'), JSON.stringify(previews))
}
