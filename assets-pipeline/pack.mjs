// Re-pack assets into types the artifact host serves:
//  * models/<key>.glb  ->  models/<key>.json  (glTF JSON, mesh buffer embedded as base64) + models/<key>_N.webp textures
//  * hdri/<key>.hdr    ->  hdri/<key>.webp    (lossless RGBE: left half RGB mantissas, right half exponent) + hdri/<key>.json (sun)
//   node pack.mjs <srcAssetsDir> <outAssetsDir>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises'
import { join, basename } from 'node:path'

const [src, out] = process.argv.slice(2)
await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

// ---------------- models
await mkdir(join(out, 'models'), { recursive: true })
for (const f of (await readdir(join(src, 'models'))).filter((n) => n.endsWith('.glb'))) {
  try {
  const key = basename(f, '.glb')
  const doc = await io.read(join(src, 'models', f))
  // name textures so they become separate files
  doc.getRoot().listTextures().forEach((t, i) => { t.setURI(`${key}_${i}.webp`); t.setMimeType('image/webp') })
  const { json, resources } = await io.writeJSON(doc)
  for (const b of json.buffers ?? []) {
    // meshopt adds a URI-less fallback buffer: leave it alone
    if (!b.uri || !resources[b.uri]) continue
    b.uri = 'data:application/octet-stream;base64,' + Buffer.from(resources[b.uri]).toString('base64')
  }
  for (const img of json.images ?? []) {
    if (img.uri && resources[img.uri]) await writeFile(join(out, 'models', img.uri), resources[img.uri])
  }
  await writeFile(join(out, 'models', `${key}.json`), JSON.stringify(json))
  console.log('model', key)
  } catch (e) { console.log('FAIL model', f, e.message); process.exitCode = 1 }
}

// ---------------- HDRIs: minimal Radiance (RGBE, new-style RLE) reader
function readHdr(buf) {
  let pos = 0
  const line = () => { let s = ''; while (buf[pos] !== 10) s += String.fromCharCode(buf[pos++]); pos++; return s }
  let l
  while ((l = line()) !== '') { /* header lines until blank */ }
  const dims = line().split(/\s+/)
  const H = +dims[1], W = +dims[3]
  const rgbe = new Uint8Array(W * H * 4)
  const scan = new Uint8Array(W * 4)
  for (let y = 0; y < H; y++) {
    if (buf[pos] !== 2 || buf[pos + 1] !== 2 || (buf[pos + 2] & 0x80)) throw new Error('unsupported (old RLE) hdr')
    pos += 4
    for (let c = 0; c < 4; c++) {
      let x = 0
      while (x < W) {
        let n = buf[pos++]
        if (n > 128) { n -= 128; const v = buf[pos++]; for (let k = 0; k < n; k++) scan[(x++) * 4 + c] = v }
        else for (let k = 0; k < n; k++) scan[(x++) * 4 + c] = buf[pos++]
      }
    }
    rgbe.set(scan, y * W * 4)
  }
  return { W, H, rgbe }
}

await mkdir(join(out, 'hdri'), { recursive: true })
for (const f of (await readdir(join(src, 'hdri'))).filter((n) => n.endsWith('.hdr'))) {
  const key = basename(f, '.hdr')
  const { W, H, rgbe } = readHdr(await readFile(join(src, 'hdri', f)))
  // pack: [R G B | E E E] side by side, RGB only (no alpha -> no premultiplication anywhere)
  const packed = Buffer.alloc(W * 2 * H * 3)
  let best = -1, bx = 0, by = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4
    const o1 = (y * W * 2 + x) * 3, o2 = (y * W * 2 + W + x) * 3
    packed[o1] = rgbe[i]; packed[o1 + 1] = rgbe[i + 1]; packed[o1 + 2] = rgbe[i + 2]
    packed[o2] = packed[o2 + 1] = packed[o2 + 2] = rgbe[i + 3]
    if (y < H / 2) {
      const e = rgbe[i + 3]
      if (e) { const f2 = Math.pow(2, e - 136); const lum = (rgbe[i] * 0.2126 + rgbe[i + 1] * 0.7152 + rgbe[i + 2] * 0.0722) * f2; if (lum > best) { best = lum; bx = x; by = y } }
    }
  }
  await sharp(packed, { raw: { width: W * 2, height: H, channels: 3 } }).webp({ lossless: true, effort: 5 }).toFile(join(out, 'hdri', `${key}.webp`))
  // sun direction in three's equirect convention (top row = up)
  const u = (bx + 0.5) / W, v = 1 - (by + 0.5) / H
  await writeFile(join(out, 'hdri', `${key}.json`), JSON.stringify({ width: W, height: H, sunTheta: (u - 0.5) * Math.PI * 2, sunPhi: (v - 0.5) * Math.PI }))
  console.log('hdri', key, W, H)
}
void rm
