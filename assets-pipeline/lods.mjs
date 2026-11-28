// Bake lighter versions of packed CC0 models. Run with:
// node assets-pipeline/lods.mjs live/public/assets/models
import { readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { inlineGltfResources, lodFile, packModelLods } from './model-packing.mjs'

const dir = process.argv[2]
const manifestFile = process.argv[3] ?? join(dir, '../../../src/engine/modelLods.json')
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
})

const keys = /^(f_|aircon$|lounge_chair$|tree_small|pine_small|oak|olive|jacaranda|quiver_tree|fern|grass_clump|shrub_|rock_moss|stone|didelta|rooibos|searsia|othonna|succulent)/
const names = await readdir(dir)
const isVariant = /-(?:full|lod\d+)\.json$/
const files = names.filter((name) => name.endsWith('.json') && !isVariant.test(name) && keys.test(basename(name, '.json')))
const manifest = Object.fromEntries(await Promise.all(names
  .filter((name) => name.endsWith('.json') && !isVariant.test(name) && !keys.test(basename(name, '.json')))
  .map(async (name) => {
    const document = JSON.parse(await readFile(join(dir, name), 'utf8'))
    const levels = Object.keys(document.extras?.cubyLods ?? {}).map(Number)
    return [basename(name, '.json'), levels.length ? { levels, primary: document.extras?.cubyLevel ?? 0 } : null]
  })))
for (const file of files) {
  const key = basename(file, '.json')
  const input = join(dir, file)
  const main = JSON.parse(await readFile(input, 'utf8'))
  let base = main
  if (main.extras?.cubyLevel) {
    base = JSON.parse(await readFile(join(dir, lodFile(key, 0)), 'utf8'))
    base.images = base.images?.map(({ source, ...image }) => ({
      ...image,
      uri: source === undefined ? image.uri : main.images[source].uri,
    }))
  }
  const variants = []
  const ratios = key.startsWith('f_staging') ? [0.15] : key === 'quiver_tree' ? [0.5, 0.15, 0.05] : [0.5, 0.15]
  for (const ratio of ratios) {
    const doc = await io.readJSON({ json: base, resources: {} })
    const result = { before: 0, after: 0 }
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const primitive of mesh.listPrimitives()) simplifyPrimitive(doc, primitive, key, ratio, result)
    }
    console.log(key, ratio, result)
    if (result.after > result.before * 0.9) continue
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
    const { json, resources } = await io.writeJSON(doc)
    variants.push([Math.round(ratio * 100), inlineGltfResources(json, resources)])
  }
  const pack = packModelLods(base, variants)
  const keep = new Set()
  for (const [level, gltf] of pack.external) {
    const file = lodFile(key, level)
    await writeFile(join(dir, file), JSON.stringify(gltf))
    keep.add(file)
  }
  await writeFile(input, JSON.stringify(pack.main))
  for (const file of names) {
    if (isVariant.test(file) && file.replace(isVariant, '') === key && !keep.has(file)) await rm(join(dir, file))
  }
  if (pack.entry) manifest[key] = pack.entry
}
const entries = Object.entries(manifest).filter(([, entry]) => entry)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([key, entry]) => `  ${JSON.stringify(key)}: ${JSON.stringify(entry)}`)
await writeFile(manifestFile, `{\n${entries.join(',\n')}\n}\n`)

function simplifyPrimitive(doc, primitive, key, ratio, result) {
  const indices = primitive.getIndices()
  const position = primitive.getAttribute('POSITION')
  const input = indices.getArray()
  result.before += input.length / 3
  result.after += input.length / 3
  if (input.length < 192) return

  const count = position.getCount()
  const positions = new Float32Array(count * 3)
  const uv = primitive.getAttribute('TEXCOORD_0')
  const uvs = new Float32Array(count * 2)
  const xyz = [], st = []
  for (let i = 0; i < count; i++) {
    positions.set(position.getElement(i, xyz), i * 3)
    if (uv) uvs.set(uv.getElement(i, st), i * 2)
  }
  const cutout = primitive.getMaterial()?.getAlphaMode() === 'MASK'
  // Preserve texture placement on leaf cards. Large foliage meshes have many tiny disconnected
  // leaf clusters. Their silhouette survives pruning at the distance where the lighter model is used.
  const leaves = cutout && /^(tree_small|pine_small|shrub_|quiver_tree|grass_clump|fern|searsia|othonna)/.test(key)
  const flags = leaves ? ['Permissive', 'Prune'] : ['Permissive']
  const error = ratio < 0.15 ? 0.045 : ratio === 0.5 ? (leaves ? 0.015 : 0.008) : (leaves ? 0.035 : 0.02)
  const [output] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(input), positions, 3, uvs, 2, cutout ? [0.25, 0.25] : [0.1, 0.1],
    null, Math.floor(input.length * ratio / 3) * 3, error, flags,
  )
  if (output.length === 0 || output.length >= input.length) return

  const [remap, vertices] = MeshoptSimplifier.compactMesh(output)
  const IndexArray = vertices < 65536 ? Uint16Array : Uint32Array
  primitive.setIndices(doc.createAccessor().setBuffer(indices.getBuffer()).setArray(new IndexArray(output)))
  if (indices.listParents().length === 1) indices.dispose()
  for (const semantic of primitive.listSemantics()) {
    const attribute = primitive.getAttribute(semantic)
    const array = attribute.getArray()
    const stride = attribute.getElementSize()
    const compact = new array.constructor(vertices * stride)
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] >= vertices) continue
      compact.set(array.subarray(i * stride, (i + 1) * stride), remap[i] * stride)
    }
    primitive.setAttribute(semantic, attribute.clone().setArray(compact))
    if (attribute.listParents().length === 1) attribute.dispose()
  }
  result.after += (output.length - input.length) / 3
}
