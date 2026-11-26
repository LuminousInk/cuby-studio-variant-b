// Simplify solid models in place (packed glTF JSON with a base64 buffer; texture files are left untouched).
//   node simplify.mjs <modelsDir> key:ratio:error [...]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, quantize, simplify, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

await Promise.all([MeshoptSimplifier.ready, MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const tris = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)
const [dir, ...jobs] = process.argv.slice(2)
for (const job of jobs) {
  const [key, ratio, error] = job.split(':')
  const path = join(dir, `${key}.json`)
  const doc = await io.read(path)
  const before = tris(doc)
  await doc.transform(dequantize(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Number(ratio), error: Number(error) }), quantize())
  const after = tris(doc)
  const { json, resources } = await io.writeJSON(doc)
  for (const b of json.buffers ?? []) if (b.uri && resources[b.uri]) b.uri = 'data:application/octet-stream;base64,' + Buffer.from(resources[b.uri]).toString('base64')
  await writeFile(path, JSON.stringify(json))
  console.log(`${key}: ${before} -> ${after} triangles (${Math.round((after / before) * 100)}%)`)
}
