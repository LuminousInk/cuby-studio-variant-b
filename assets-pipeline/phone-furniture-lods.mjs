// Offline only. Keep the source vertices, UV seams and materials. The artifact uses the
// smaller index buffers only when their projected simplification error is subpixel.
import { readFile, writeFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'

const directory = new URL('../live/public/assets/models/', import.meta.url)
const keys = ['bb_walnut_king', 'se_chair_olive_oak', 'se_dining_sculpted_oak', 'tb_coffee_walnut_inlay']
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready])
const data = {}
for (const key of keys) {
  const file = key + '-lod50'
  const json = JSON.parse(await readFile(new URL(file + '.json', directory), 'utf8'))
  const resources = {}
  for (const { uri } of json.images ?? []) {
    if (uri && !uri.startsWith('data:')) resources[uri] = await readFile(new URL(uri, directory))
  }
  const doc = await io.readJSON({ json, resources })
  const entries = {}
  for (const [mi, mesh] of doc.getRoot().listMeshes().entries()) {
    for (const [pi, primitive] of mesh.listPrimitives().entries()) {
      const indices = primitive.getIndices()?.getArray()
      const positions = primitive.getAttribute('POSITION')
      const uv = primitive.getAttribute('TEXCOORD_0')
      if (!indices || indices.length < 1500 || !positions || !uv || positions.getCount() >= 65536) continue
      if (primitive.getMaterial()?.getAlphaMode() !== 'OPAQUE') continue
      const count = positions.getCount()
      const xyz = new Float32Array(count * 3)
      const st = new Float32Array(count * 2)
      for (let i = 0; i < count; i++) {
        xyz.set(positions.getElement(i, []), i * 3)
        st.set(uv.getElement(i, []), i * 2)
      }
      const [compact, error] = MeshoptSimplifier.simplifyWithAttributes(
        new Uint32Array(indices), xyz, 3, st, 2, [0.2, 0.2], null,
        Math.floor(indices.length * 0.26 / 3) * 3, 0.009, ['Permissive'],
      )
      if (!compact.length || compact.length > indices.length * 0.72) continue
      const buffer = Buffer.alloc(compact.length * 2)
      compact.forEach((index, i) => buffer.writeUInt16LE(index, i * 2))
      entries[mi + ':' + pi] = { error: error * MeshoptSimplifier.getScale(xyz, 3), index: buffer.toString('base64') }
      console.log(key, mi, pi, indices.length / 3, compact.length / 3, entries[mi + ':' + pi].error)
    }
  }
  data[file] = entries
}
await writeFile(new URL('../live/src/engine/phoneFurnitureLods.json', import.meta.url), JSON.stringify(data, null, 2) + '\n')
