// Build the small opening texture packs from production viewer traces.
// node assets-pipeline/texture-previews.mjs live/public/assets <trace.json> [...]
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { textureChannel } from './texture-packing.mjs'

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
  const packs = new Map()
  for (const path of [...files].sort()) {
    const match = /^tex\/([\w-]+)\/(color|normal|arm)\.webp$/.exec(path)
    if (!match) continue
    const [, key, channel] = match
    if (!packs.has(key)) packs.set(key, await readFile(join(root, 'tex', key + '.bin')))
    const source = textureChannel(packs.get(key), channel)
    if (source.length < 32_000) {
      previews[path] = { full: source.toString('base64') }
      continue
    }
    const webp = await sharp(source).resize({ width: 128, height: 128, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 74 }).toBuffer()
    previews[path] = webp.toString('base64')
  }
  await writeFile(join(root, 'previews', home + '.json'), JSON.stringify(previews))
}
