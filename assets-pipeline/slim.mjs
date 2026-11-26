// Slim a foliage.mjs output for phones: drop normal + ORM maps (constant roughness), downscale diffuse maps,
// optionally simplify the opaque (wood) primitives harder.
//   node slim.mjs <in.glb> <out.glb> <texSize> [woodRatio] [woodError]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { simplify, weld, prune, dedup, textureCompress, meshopt, dequantize } from '@gltf-transform/functions'
import sharp from 'sharp'
const [inp, outp, texS, ratioS, errS] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(inp)
for (const m of doc.getRoot().listMaterials()) {
  m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null)
  m.setRoughnessFactor(0.9); m.setMetallicFactor(0)
}
if (ratioS) {
  const hold = []
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) if (p.getMaterial()?.getAlphaMode() !== 'OPAQUE') { hold.push([mesh, p]); mesh.removePrimitive(p) }
  await doc.transform(dequantize(), weld({}), simplify({ simplifier: MeshoptSimplifier, ratio: +ratioS, error: +(errS || 0.01) }))
  for (const [m, p] of hold) m.addPrimitive(p)
}
await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+texS, +texS], quality: 80 }))
await io.write(outp, doc)
