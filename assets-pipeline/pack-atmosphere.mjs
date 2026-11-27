// Pack the licensed Takram half-float lookup tables losslessly.
// node assets-pipeline/pack-atmosphere.mjs <raw table directory> <output.bin>
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const [input, output] = process.argv.slice(2)
const [irradiance, transmittance, scattering] = await Promise.all(
  ['irradiance', 'transmittance', 'scattering'].map((name) => readFile(join(input, name + '.bin'))),
)
const width = 256, height = 128, depth = 32
const texels = width * height * depth
const words = new Uint16Array(scattering.buffer, scattering.byteOffset, texels * 4).slice()

// Difference neighboring samples along each axis. Store each channel's high and low bytes
// in separate runs so deflate can exploit the smoothness of the lookup table.
for (const stride of [1, width, width * height]) {
  const size = stride === 1 ? width : stride === width ? height : depth
  for (let i = texels - 1; i >= 0; i--) {
    if (Math.floor(i / stride) % size === 0) continue
    for (let c = 0; c < 4; c++) words[4 * i + c] -= words[4 * (i - stride) + c]
  }
}
const planes = Buffer.alloc(scattering.length)
for (let c = 0; c < 4; c++) {
  for (let i = 0; i < texels; i++) {
    const word = words[4 * i + c]
    planes[c * texels + i] = word & 255
    planes[(c + 4) * texels + i] = word >> 8
  }
}
await writeFile(output, gzipSync(Buffer.concat([irradiance, transmittance, planes]), { level: 9 }))
