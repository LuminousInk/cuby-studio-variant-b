/** Decode the app's CC0 meshopt scans once for the Blender still renderer. */
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { readFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const requireAssets = createRequire(resolve(root, 'assets-pipeline/package.json'))
const { NodeIO } = requireAssets('@gltf-transform/core')
const { ALL_EXTENSIONS, EXTMeshoptCompression } = requireAssets('@gltf-transform/extensions')
const { MeshoptDecoder } = await import(requireAssets.resolve('meshoptimizer'))
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

const target = resolve(process.argv[2])
await mkdir(target, { recursive: true })
for (const key of ['grass_clump_a', 'shrub_b', 'shrub_c', 'rooibos', 'didelta', 'othonna',
  'rock_moss_1', 'pine_small', 'oak', 'olive', 'f_stagingPlant', 'f_stagingBowl', 'f_stagingBook']) {
  const source = resolve(root, 'live/public/assets/models', key + '.json')
  const json = JSON.parse(await readFile(source, 'utf8'))
  delete json.extras
  const document = await io.readJSON({ json, resources: {} })
  document.getRoot().listExtensionsUsed().find((ext) => ext instanceof EXTMeshoptCompression)?.dispose()
  await io.write(resolve(target, key + '.glb'), document)
}
