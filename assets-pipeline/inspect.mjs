import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(process.argv[2])
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const idx = p.getIndices(); const pos = p.getAttribute('POSITION')
  console.log(mesh.getName(), p.getMaterial()?.getName(), 'verts', pos.getCount(), 'tris', idx ? idx.getCount()/3 : pos.getCount()/3, 'alpha', p.getMaterial()?.getAlphaMode())
}
for (const t of doc.getRoot().listTextures()) console.log('tex', t.getName(), t.getURI(), t.getImage()?.length)
for (const n of doc.getRoot().listNodes()) if (n.getMesh()) console.log('node', n.getName(), n.getTranslation().map(v=>v.toFixed(2)).join(','), n.getScale().map(v=>v.toFixed(2)).join(','))
