import { extname } from 'node:path'

// LODs refer to the primary glTF's images by index. Keep large geometry
// variants independently downloadable so mobile tiers can skip the full mesh.
const MAX_EXTRA_GEOMETRY = 192 * 1024

export function inlineGltfResources(json, resources) {
  for (const buffer of json.buffers ?? []) {
    // Meshopt adds a URI-less fallback buffer.
    if (buffer.uri && resources[buffer.uri]) {
      buffer.uri = 'data:application/octet-stream;base64,' + Buffer.from(resources[buffer.uri]).toString('base64')
    }
  }
  for (const image of json.images ?? []) {
    if (!image.uri || image.uri.startsWith('data:')) continue
    if (!resources[image.uri]) throw new Error(`Missing glTF image ${image.uri}`)
    image.name ||= image.uri
    const extension = extname(image.uri).slice(1)
    const mimeType = image.mimeType ?? `image/${extension === 'jpg' ? 'jpeg' : extension}`
    image.uri = `data:${mimeType};base64,` + Buffer.from(resources[image.uri]).toString('base64')
  }
  return json
}

export function packModelLods(base, variants, maxExtraGeometry = MAX_EXTRA_GEOMETRY) {
  const { cubyLods, cubyLevel, ...extras } = base.extras ?? {}
  base = { ...base, extras: Object.keys(extras).length ? extras : undefined }
  if (!variants.length) return { main: base, external: [] }

  const levels = [[0, base], ...variants]
  const sizes = levels.map(([, { images, ...geometry }]) => JSON.stringify(geometry).length)
  const folded = sizes.reduce((sum, size) => sum + size, 0) - Math.min(...sizes) <= maxExtraGeometry
  // Large models carry their smallest LOD alongside the shared textures.
  const primary = folded ? 0 : Math.min(...variants.map(([level]) => level))
  const main = { ...levels.find(([level]) => level === primary)[1] }
  const mainImages = [...(main.images ?? [])]
  const sources = new Map(mainImages.map(({ uri }, index) => [uri, index]))
  const additional = levels.filter(([level]) => level !== primary).map(([level, gltf]) => {
    const images = gltf.images?.map(({ uri, ...image }) => {
      if (!uri) return image
      if (!sources.has(uri)) {
        sources.set(uri, mainImages.length)
        mainImages.push({ ...image, uri })
      }
      return { ...image, source: sources.get(uri) }
    })
    return [level, { ...gltf, images }]
  })
  if (mainImages.length) main.images = mainImages
  if (folded) main.extras = { ...main.extras, cubyLods: Object.fromEntries(additional) }
  else main.extras = { ...main.extras, cubyLevel: primary }
  return { main, external: folded ? [] : additional, entry: { levels: variants.map(([level]) => level), primary } }
}

export function lodFile(key, level) {
  return level ? `${key}-lod${level}.json` : `${key}-full.json`
}
