// Run from the repository root with the path to the Variant A studio checkout.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune, simplify } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import { inlineGltfResources, packModelLods } from './model-packing.mjs'

const studio = process.argv[2]
if (!studio) throw new Error('Pass the path to the Variant A studio checkout')
const source = join(studio, 'public/assets/models')
const target = 'live/public/assets/models'
const lodFile = 'live/src/engine/modelLods.json'
const readJSON = async (file) => JSON.parse(await readFile(file, 'utf8'))
const [catalog, objaverse, cc0, lods] = await Promise.all([
  readJSON('live/src/furniture/assetModels.json'),
  readJSON(join(studio, 'tools/objaverse.json')),
  readJSON(join(studio, 'tools/model-credits.json')),
  readJSON(lodFile),
])
const credits = {}
const ids = new Set(Object.values(catalog).flat().filter(({ studio }) => studio).map(({ key }) => key))
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
await MeshoptSimplifier.ready

function triangles(json) {
  return json.meshes.reduce((total, mesh) => total + mesh.primitives.reduce(
    (sum, primitive) => sum + json.accessors[primitive.indices].count / 3, 0), 0)
}

for (const key of ids) {
  const credit = objaverse[key] ?? cc0[key]
  if (!credit || !['CC BY 4.0', 'CC0'].includes(credit.license)) throw new Error(`Missing redistribution credit for ${key}`)
  const { title, author, license, source: link } = credit
  credits[key] = { title, author, license, source: link }

  const file = join(source, `${key}.json`)
  const doc = await io.read(file)
  if (key === 'floor_lamp_tripod') {
    // Remove the tiny embossed label hidden inside the shade.
    for (const node of doc.getRoot().listNodes()) {
      if (node.getName() === 'Object_20') node.dispose()
    }
    await doc.transform(prune())
  }
  const pack = async () => {
    const { json, resources } = await io.writeJSON(doc)
    return inlineGltfResources(json, resources)
  }
  const base = await pack()
  const full = triangles(base)
  const variants = []
  if (full > 2800) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.45, error: 0.012 }), prune())
    const low = await pack()
    if (triangles(low) < full * 0.85) variants.push([50, low])
  }
  const { main, entry } = packModelLods(base, variants, Infinity)
  if (entry) lods[key] = entry
  else delete lods[key]
  await writeFile(join(target, `${key}.json`), JSON.stringify(main))
  console.log(key, full, variants.length ? triangles(variants[0][1]) : full)
}

const lodEntries = Object.entries(lods).sort(([a], [b]) => a.localeCompare(b))
await writeFile(lodFile, '{\n' + lodEntries.map(([key, entry]) => `  ${JSON.stringify(key)}: ${JSON.stringify(entry)}`).join(',\n') + '\n}\n')
await writeFile('live/src/furniture/modelCredits.json', JSON.stringify(credits, null, 2) + '\n')
