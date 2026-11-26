import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2])
let T=0
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const t=(p.getIndices()?.getCount()??0)/3; T+=t; const b=p.getAttribute('POSITION'); console.log(mesh.getName(), p.getMaterial()?.getName(), 'tris', t, 'alpha', p.getMaterial()?.getAlphaMode(), 'min',b.getMin([]).map(v=>v.toFixed(1)),'max',b.getMax([]).map(v=>v.toFixed(1))) }
console.log('total', T)
for (const t of doc.getRoot().listTextures()) console.log('tex', t.getName(), t.getMimeType(), t.getImage()?.length, t.getSize())
