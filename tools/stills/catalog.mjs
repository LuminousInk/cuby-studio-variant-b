import { mkdir, open, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const sizes = [720, 1200, 2400]
export const maxVideoBytes = 6_000_000
export const publicHomeIds = new Set(['woodland-modern', 'modern-farmhouse', 'aspen', 'desert-694', 'desert-1118'])

export const shotFiles = (home, shot) => Object.fromEntries(sizes.map((size) => [size, `${home}/${shot}-${size}.webp`]))

async function derivativeSize(path, width, height = width * 9 / 16) {
  const file = await open(path, 'r').catch(() => null)
  if (!file) return 0
  try {
    const header = Buffer.alloc(30)
    const { bytesRead } = await file.read(header)
    const { size } = await file.stat()
    // Pillow writes a lossy VP8 keyframe for each RGB derivative.
    if (bytesRead !== header.length || header.toString('ascii', 0, 4) !== 'RIFF'
        || header.toString('ascii', 8, 16) !== 'WEBPVP8 ' || header.readUInt32LE(4) + 8 !== size
        || (header.readUInt16LE(26) & 0x3fff) !== width || (header.readUInt16LE(28) & 0x3fff) !== height) return 0
    return size
  } finally { await file.close() }
}

export async function completePortrait(path) {
  const bytes = await derivativeSize(path, 1080, 1920)
  return bytes > 32 && bytes <= 170_000
}

export async function complete(output, home, shot) {
  const files = Object.entries(shotFiles(home, shot))
  const bytes = await Promise.all(files.map(([width, path]) => derivativeSize(resolve(output, path), Number(width))))
  return bytes.every((size) => size > 32) && bytes[2] <= 380_000
}

export async function publishManifest(output, homes, pairs) {
  let bytes = 0
  const published = []
  const available = new Map()
  for (const { id, name, shots } of homes) {
    if (!publicHomeIds.has(id)) continue
    const entries = []
    for (const { id: shot, kind, space, light, style, alt, gallery } of shots) {
      if (!await complete(output, id, shot)) continue
      const files = shotFiles(id, shot)
      for (const file of Object.values(files)) bytes += (await stat(resolve(output, file))).size
      entries.push({ id: shot, kind, space, light, style, alt, files, ...(gallery === false ? { gallery } : {}) })
    }
    if (!entries.length) continue
    available.set(id, new Set(entries.map(({ id }) => id)))
    const video = {
      mp4: `${id}/walkthrough.mp4`,
      webm: `${id}/walkthrough.webm`,
      poster: `${id}/walkthrough-poster.webp`,
    }
    const media = await Promise.all(Object.values(video).map(file => stat(resolve(output, file)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })))
    const hasVideo = media.every(file => file?.isFile() && file.size > 0 && file.size <= maxVideoBytes)
    published.push({ id, name, shots: entries, ...(hasVideo ? { video } : {}) })
  }
  const manifest = JSON.stringify({
    homes: published,
    pairs: pairs.filter(({ home, before, after }) => available.get(home)?.has(before) && available.get(home)?.has(after)),
  }, null, 2) + '\n'
  if (bytes + Buffer.byteLength(manifest) > 22_000_000) throw new Error('Studio stills exceed the 22 MB delivery budget')
  await mkdir(output, { recursive: true })
  const target = resolve(output, 'manifest.json')
  if (await readFile(target, 'utf8').catch(() => null) === manifest) return available
  const tmp = `${target}.${process.pid}.partial`
  await writeFile(tmp, manifest)
  await rename(tmp, target)
  return available
}
