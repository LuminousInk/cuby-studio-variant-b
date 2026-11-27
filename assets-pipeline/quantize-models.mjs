// Quantize legacy float accessors in the already-packed glTF JSON models.
// node assets-pipeline/quantize-models.mjs live/public/assets/models
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [dir] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
})
for (const file of (await readdir(dir)).filter((name) => name.endsWith('.json')).sort()) {
  const path = join(dir, file)
  const raw = await readFile(path, 'utf8')
  const source = JSON.parse(raw)
  if (source.extensionsUsed?.includes('KHR_mesh_quantization')) continue
  const doc = await io.read(path)
  // Keep sub-millimetre precision on the original furniture and preserve the leaf-card UVs.
  await doc.transform(quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16, cleanup: false }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
  const { json, resources } = await io.writeJSON(doc)
  const textures = new Map(await Promise.all(source.images.map(async ({ uri }) =>
    [await readFile(join(dir, uri), { encoding: 'base64' }), uri])))
  for (const buffer of json.buffers) {
    if (buffer.uri) buffer.uri = 'data:application/octet-stream;base64,' + Buffer.from(resources[buffer.uri]).toString('base64')
  }
  for (const image of json.images) {
    const uri = textures.get(Buffer.from(resources[image.uri]).toString('base64'))
    if (!uri) throw new Error(`No authored texture found for ${file}/${image.name}`)
    image.uri = uri
  }
  const packed = JSON.stringify(json)
  if (packed.length >= raw.length) {
    console.log(file, 'already smaller', raw.length, packed.length)
    continue
  }
  await writeFile(path, packed)
  console.log(file, raw.length, '→', packed.length)
}
