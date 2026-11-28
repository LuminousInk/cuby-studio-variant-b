// Builds three packed PBR sheets from Poly Haven CC0 textures.
// Run from the repository root with: NODE_USE_ENV_PROXY=1 node assets-pipeline/exterior-textures.mjs
import sharp from 'sharp'

const sources = [
  'box_profile_metal_sheet', 'corrugated_iron_02', 'rusty_metal', 'white_plaster_02',
  'red_brick', 'whitewashed_brick', 'white_sandstone_bricks', 'wood_plank_wall',
]
const size = 512
const channels = { color: 'Diffuse', normal: 'nor_gl', arm: 'arm' }

async function get(url) {
  const result = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!result.ok) throw new Error(`HTTP ${result.status}: ${url}`)
  return result
}

async function scannedTile(id) {
  const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json()
  return Object.fromEntries(await Promise.all(Object.entries(channels).map(async ([channel, key]) => {
    const variant = files[key]?.['1k']
    const response = await get(variant?.jpg?.url ?? variant?.png?.url)
    let image = sharp(Buffer.from(await response.arrayBuffer())).resize(size, size, { fit: 'fill' })
    if (channel === 'color') {
      if (id === 'white_sandstone_bricks') image = image.modulate({ brightness: 1.18, saturation: 0.44 })
      if (id === 'box_profile_metal_sheet') image = image.modulate({ saturation: 0, brightness: 3.8 })
      if (id === 'corrugated_iron_02') image = image.modulate({ saturation: 0, brightness: 2.5 })
      if (id === 'white_plaster_02') image = image.modulate({ brightness: 1.24 })
      if (id === 'wood_plank_wall') image = image.modulate({ saturation: 0, brightness: 3.1 })
    }
    return [channel, await image.png().toBuffer()]
  })))
}

async function boardAndBatten() {
  const root = 'live/public/assets/tex/white_oak_veneer'
  return Object.fromEntries(await Promise.all(Object.keys(channels).map(async (channel) => {
    const pixels = await sharp(`${root}/${channel}.webp`).resize(size, size).toColourspace('srgb').removeAlpha().raw().toBuffer()
    // Four square battens per tile, with softened edges and the underlying scan's grain.
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 3
        const u = (x + 0.5) * 4 / size
        const across = (u - Math.round(u)) / 0.058
        const edge = Math.exp(-((Math.abs(across) - 1) ** 2) / 0.11)
        const cap = Math.abs(across) < 1
        if (channel === 'color') {
          const grain = (pixels[i] * 0.3 + pixels[i + 1] * 0.6 + pixels[i + 2] * 0.1 - 128) * 0.20
          pixels[i] = pixels[i + 1] = pixels[i + 2] = 238 + grain + (cap ? 4 : 0) - edge * 23
        } else if (channel === 'normal') {
          pixels[i] = 128 + (pixels[i] - 128) * 0.25 + Math.sign(across) * edge * 70
          pixels[i + 1] = 128 + (pixels[i + 1] - 128) * 0.25
          pixels[i + 2] = 255 - edge * 22
        } else {
          pixels[i] = 255 - edge * 41
          pixels[i + 1] = 195 + (pixels[i + 1] - 128) * 0.24
          pixels[i + 2] = 0
        }
      }
    }
    return [channel, await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer()]
  })))
}

const tiles = await Promise.all([...sources.map(scannedTile), boardAndBatten()])

await Promise.all(Object.keys(channels).map((channel) =>
  sharp({ create: { width: size * 4, height: size * Math.ceil(tiles.length / 4), channels: 3, background: '#000' } })
    .composite(tiles.map((tile, index) => ({ input: tile[channel], left: size * (index % 4), top: size * Math.floor(index / 4) })))
    .webp({ quality: channel === 'color' ? 90 : 94, effort: 5 })
    .toFile(`live/public/assets/tex/exterior-${channel}.webp`),
))
