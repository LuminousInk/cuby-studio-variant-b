// Run from repository root with the destination JSON path as the only argument.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'

const directory = 'live/public/assets/models'
const catalog = JSON.parse(await readFile('live/src/furniture/assetModels.json', 'utf8'))
const keys = ['sofa', 'armchair', 'diningChair', 'barStool', 'bench', 'outdoorChair']
  .flatMap(type => (catalog[type] ?? []).map(entry => ({ ...entry, type })))
keys.push({ key: 'lounge_chair', type: 'model:lounge_chair' })

await MeshoptDecoder.ready
sharp.concurrency(2)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const rotations = { sofa_linen: 0, sofa_beige: 0, SheenChair: 0, modern_arm_chair_01: 0, lounge_chair: 0 }
const rows = await Promise.all(keys.map(async ({ key, type, front }) => {
  const path = join(directory, `${key}.json`)
  const document = await io.read(path)
  let tris = 0, draws = 0
  document.getRoot().getDefaultScene().traverse(node => {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      tris += (primitive.getIndices() ?? primitive.getAttribute('POSITION')).getCount() / 3
      draws += 1
    }
  })
  const textures = await Promise.all(document.getRoot().listTextures().map(async tex => {
    const { width, height } = await sharp(tex.getImage()).metadata()
    return { name: tex.getName(), width, height }
  }))
  const textureMax = Math.max(0, ...textures.flatMap(({ width, height }) => [width, height]))
  const resolution = [...new Set(textures.map(({ width, height }) => `${width}×${height}`))]
  return {
    key, type, yaw: rotations[key] ?? (front === '-z' ? 180 : 0), tris, draws, textures, textureMax,
    detail: `${tris.toLocaleString()} tris · ${resolution.join(', ') || 'no textures'}`,
  }
}))
await writeFile(process.argv[2], JSON.stringify(rows, null, 2) + '\n')
