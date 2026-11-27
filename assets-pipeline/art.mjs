// Rebuild the curated, bundled Art Institute of Chicago prints from their CC0 IIIF images.
//   NODE_USE_ENV_PROXY=1 node art.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const manifest = new URL('../live/src/furniture/artworks.json', import.meta.url)
const output = new URL('../live/public/assets/art/', import.meta.url)
const ids = JSON.parse(await readFile(manifest, 'utf8')).map((work) => work.id)

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response
}

const fields = 'id,title,artist_title,is_public_domain,image_id'
const response = await download(`https://api.artic.edu/api/v1/artworks?ids=${ids.join(',')}&fields=${fields}`)
const { data, config } = await response.json()
const byId = new Map(data.map((work) => [work.id, work]))
for (const id of ids) {
  const work = byId.get(id)
  if (work?.is_public_domain !== true || !work.image_id) throw new Error(`AIC artwork ${id} has no public-domain image`)
}

await mkdir(output, { recursive: true })
const artworks = []
for (const id of ids) {
  const work = byId.get(id)
  const image = await download(`${config.iiif_url}/${work.image_id}/full/!800,800/0/default.jpg`)
  const { data: webp, info } = await sharp(Buffer.from(await image.arrayBuffer()))
    .webp({ quality: 82, effort: 6 }).toBuffer({ resolveWithObject: true })
  await writeFile(new URL(`${id}.webp`, output), webp)
  artworks.push({ id, width: info.width, height: info.height })
  console.log(`${id} ${work.title} — ${work.artist_title}`)
}
await writeFile(manifest, `[\n${artworks.map((work) => `  ${JSON.stringify(work).replaceAll(',', ', ').replaceAll(':', ': ')}`).join(',\n')}\n]\n`)
