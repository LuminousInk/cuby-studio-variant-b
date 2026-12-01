// Run from the repo root: node assets-pipeline/furniture-tables-2.mjs <raw-dir> <selection.json> <output-dir> [--preview]
// The selection is an array of source IDs and placement/finish adjustments. The raw
// directory uses poly/<id>/<id>.gltf and sketchfab/<uid>/<uid>.glb with API metadata.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join as pathJoin } from 'node:path'
import { Logger, NodeIO, Primitive } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMaterialsTransmission } from '@gltf-transform/extensions'
import {
  cloneDocument, compactPrimitive, compressTexture, dedup, flatten, getBounds, join, meshopt, prune, simplify,
  weld,
} from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { inlineGltfResources } from './model-packing.mjs'
import { textureChannel } from './texture-packing.mjs'

const [raw, selection, output, mode] = process.argv.slice(2)
if (!output) throw new Error('Expected raw directory, selection JSON and output directory')
const preview = mode === '--preview'
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'))
const entries = await readJson(selection)
const adjustments = await readJson(new URL('./furniture-tables-2-sources.json', import.meta.url)).catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return {}
})
const poly = await readJson(pathJoin(raw, 'poly.json'))
sharp.concurrency(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
  })

async function sourceFor(entry) {
  const { uid } = entry
  if (poly[uid]) {
    const { name, authors } = poly[uid]
    return {
      path: pathJoin(raw, 'poly', uid, uid + '.gltf'),
      credit: { title: name, author: Object.keys(authors).join(', '), license: 'CC0', source: 'https://polyhaven.com/a/' + uid, uid },
    }
  }
  const dir = pathJoin(raw, 'sketchfab', uid)
  const model = await readJson(pathJoin(dir, 'metadata.json'))
  const licenseUrl = new URL(model.license.url)
  const license = licenseUrl.hostname === 'creativecommons.org' && {
    '/licenses/by/4.0/': 'CC BY 4.0', '/publicdomain/zero/1.0/': 'CC0',
  }[licenseUrl.pathname]
  if (!license || model.uid !== uid) throw new Error('Source license or identifier did not match')
  return {
    path: pathJoin(dir, uid + '.glb'),
    credit: { title: model.name, author: model.user.displayName, license, source: model.viewerUrl, uid },
  }
}

function bounds(scene) {
  const { min, max } = getBounds(scene)
  return { min, max, extent: max.map((value, axis) => value - min[axis]) }
}

function place(doc, scene, entry) {
  const angle = (entry.yaw ?? 0) * Math.PI / 180
  const rotated = doc.createNode('Orientation').setRotation([0, Math.sin(angle / 2), 0, Math.cos(angle / 2)])
  for (const node of scene.listChildren()) {
    scene.removeChild(node)
    rotated.addChild(node)
  }
  const carrier = doc.createNode('Floor origin').addChild(rotated)
  scene.addChild(carrier)
  const { min, max, extent } = bounds(scene)
  if (!extent.every((length) => Number.isFinite(length) && length > 0)) throw new Error('Invalid source bounds')
  const scale = entry.fit ? entry.fit.map((value, i) => value / extent[i]) : extent.map(() => (entry.height ?? extent[1]) / extent[1])
  carrier.setScale(scale).setTranslation([
    -(min[0] + max[0]) / 2 * scale[0],
    -min[1] * scale[1],
    -(min[2] + max[2]) / 2 * scale[2],
  ])
  return bounds(scene).extent
}

function triangles(doc) {
  let count = 0
  doc.getRoot().getDefaultScene().traverse((node) => {
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      if (prim.getMode() !== Primitive.Mode.TRIANGLES) throw new Error('Expected triangle meshes')
      count += (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION').getCount()) / 3
    }
  })
  return count
}

function simplifyDetail(doc, ratio, error, detail = {}) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices()
      const count = indices.getCount()
      if (count < 36) continue
      const position = prim.getAttribute('POSITION').getArray()
      const uv = prim.getAttribute('TEXCOORD_0')?.getArray()
      const normal = detail.normalWeight && prim.getAttribute('NORMAL')?.getArray()
      const stride = (uv ? 2 : 0) + (normal ? 3 : 0)
      const attributes = new Float32Array(position.length / 3 * stride)
      const weights = [
        ...Array(uv ? 2 : 0).fill(detail.uvWeight ?? 0.18),
        ...Array(normal ? 3 : 0).fill(detail.normalWeight),
      ]
      for (let vertex = 0; vertex < position.length / 3; vertex++) {
        if (uv) attributes.set(uv.subarray(vertex * 2, vertex * 2 + 2), vertex * stride)
        if (normal) attributes.set(normal.subarray(vertex * 3, vertex * 3 + 3), vertex * stride + (uv ? 2 : 0))
      }
      const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
        new Uint32Array(indices.getArray()), position, 3, attributes, stride, weights, null,
        Math.floor(count * ratio / 3) * 3, error, detail.strict ? [] : ['Permissive'],
      )
      if (reduced.length < 3 || reduced.length >= count) continue
      prim.setIndices(indices.clone().setArray(reduced))
      compactPrimitive(prim)
    }
  }
}

function keepLodFaces(doc, ranges) {
  const primitives = doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())
  if (primitives.length !== 1) throw new Error('Expected one primitive for authored LOD faces')
  const [prim] = primitives
  const indices = prim.getIndices()
  const source = indices.getArray()
  const faces = []
  for (const [first, last] of ranges) {
    if (first < 0 || last < first || (last + 1) * 3 > source.length) throw new Error('LOD face range is out of bounds')
    faces.push(...source.subarray(first * 3, (last + 1) * 3))
  }
  prim.setIndices(indices.clone().setArray(new source.constructor(faces)))
  compactPrimitive(prim)
}

async function packOcclusion(doc, material) {
  const ao = material.getOcclusionTexture()
  const mr = material.getMetallicRoughnessTexture()
  if (!ao || !mr || ao === mr) return
  if (!material.getOcclusionTextureInfo().equals(material.getMetallicRoughnessTextureInfo())) return

  const [width, height] = mr.getSize().map((length) => Math.min(length, 1024))
  const raw = (texture) => sharp(texture.getImage()).resize(width, height, { fit: 'fill' })
    .toColourspace('srgb').removeAlpha().raw().toBuffer()
  const [occlusion, arm] = await Promise.all([raw(ao), raw(mr)])
  for (let i = 0; i < arm.length; i += 3) arm[i] = occlusion[i]
  const image = await sharp(arm, { raw: { width, height, channels: 3 } }).png().toBuffer()
  const packed = doc.createTexture('Occlusion roughness metal').setImage(image).setMimeType('image/png')
  material.setOcclusionTexture(packed).setMetallicRoughnessTexture(packed)
}

async function trimAtlas(doc, scene, { size, cleanTray }) {
  const uvs = new Set()
  scene.traverse((node) => {
    for (const prim of node.getMesh()?.listPrimitives() ?? []) uvs.add(prim.getAttribute('TEXCOORD_0'))
  })
  const materials = doc.getRoot().listMaterials()
  const arm = new Set(materials.flatMap((mat) => [mat.getOcclusionTexture(), mat.getMetallicRoughnessTexture()]))
  const textures = new Set(materials.flatMap((mat) => [
    mat.getBaseColorTexture(), mat.getNormalTexture(), mat.getOcclusionTexture(), mat.getMetallicRoughnessTexture(),
  ]).filter(Boolean))
  for (const texture of textures) {
    const [width, height] = texture.getSize()
    let image = texture.getImage()
    if (arm.has(texture)) {
      const [u0, v0, u1, v1] = cleanTray
      const left = Math.floor(u0 * width), top = Math.floor(v0 * height)
      const rect = {
        width: Math.ceil(u1 * width) - left, height: Math.ceil(v1 * height) - top,
        channels: 3, background: { r: 255, g: 145, b: 12 },
      }
      const fill = await sharp({ create: rect }).png().toBuffer()
      image = await sharp(image).composite([{ input: fill, top, left }]).png().toBuffer()
    }
    const cropped = await sharp(image).extract({
      left: 0, top: 0, width: Math.ceil(width * size[0]), height: Math.ceil(height * size[1]),
    }).png().toBuffer()
    texture.setImage(cropped).setMimeType('image/png')
  }
  for (const uv of uvs) {
    const min = uv.getMin([]), max = uv.getMax([])
    if (min.some((value) => value < 0) || max.some((value, axis) => value > size[axis])) {
      throw new Error('Atlas crop would cut sampled UVs')
    }
    const coords = uv.getArray()
    for (let i = 0; i < coords.length; i++) coords[i] /= size[i % 2]
  }
}

async function prepareMaterials(doc, entry) {
  // Preserve authored roughness/metal and use the AO channel when the source supplied it.
  for (const material of doc.getRoot().listMaterials()) {
    material.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null)
    const mr = material.getMetallicRoughnessTexture()
    if (!material.getOcclusionTexture() && mr?.getURI().includes('_arm_')) {
      material.setOcclusionTexture(mr).setOcclusionStrength(0.45)
    }
    if (entry.tint?.[material.getName()]) material.setBaseColorFactor([...entry.tint[material.getName()], 1])
    if (entry.glass?.includes(material.getName())) {
      const transmission = doc.createExtension(KHRMaterialsTransmission).createTransmission().setTransmissionFactor(0.96)
      material.setExtension('KHR_materials_transmission', transmission)
        .setAlphaMode('OPAQUE').setBaseColorFactor([0.91, 0.97, 0.95, 1]).setBaseColorTexture(null)
        .setMetallicFactor(0).setRoughnessFactor(0.10).setMetallicRoughnessTexture(null)
    }
    if (entry.surface?.materials.includes(material.getName())) {
      const pack = await readFile(pathJoin(raw, 'materials', entry.surface.texture + '.bin'))
      const texture = (channel) => doc.createTexture(entry.surface.texture + '_' + channel)
        .setImage(textureChannel(pack, channel)).setMimeType('image/webp')
      const arm = texture('arm')
      material.setBaseColorTexture(texture('color')).setBaseColorFactor([1, 1, 1, 1])
        .setNormalTexture(texture('normal')).setNormalScale(0.42)
        .setMetallicRoughnessTexture(arm).setOcclusionTexture(arm).setOcclusionStrength(0.35)
        .setMetallicFactor(0).setRoughnessFactor(entry.surface.roughness ?? 1)
    }
    await packOcclusion(doc, material)
  }
}

async function writePacked(doc, filename, textureMax, divisor = 1) {
  await doc.transform(prune(), dedup())
  const textures = doc.getRoot().listTextures()
  for (const [i, texture] of textures.entries()) {
    const cap = Math.max(1, Math.floor(Math.min(textureMax, Math.max(...texture.getSize())) / divisor))
    await compressTexture(texture, { encoder: sharp, targetFormat: 'webp', resize: [cap, cap], quality: 83 })
    texture.setURI('texture_' + i + '.webp')
  }
  if (textures.length) doc.createExtension(EXTTextureWebP).setRequired(true)
  await doc.transform(meshopt({
    encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 12,
  }))
  const { json, resources } = await io.writeJSON(doc)
  const bytes = JSON.stringify(inlineGltfResources(json, resources))
  await writeFile(pathJoin(output, filename), bytes)
  const maxTexture = Math.max(0, ...doc.getRoot().listTextures().flatMap((texture) => texture.getSize()))
  return { kb: Math.round(Buffer.byteLength(bytes) / 102.4) / 10, maxTexture }
}

async function processModel(entry) {
  const source = await sourceFor(entry)
  const doc = await io.read(source.path)
  const root = doc.getRoot()
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  root.setDefaultScene(scene)
  if (entry.restPose) {
    for (const node of root.listNodes()) node.setSkin(null)
    for (const skin of root.listSkins()) skin.dispose()
    for (const mesh of root.listMeshes()) {
      for (const prim of mesh.listPrimitives()) prim.setAttribute('JOINTS_0', null).setAttribute('WEIGHTS_0', null)
    }
  }
  for (const item of [...root.listAnimations(), ...root.listScenes().filter((item) => item !== scene)]) item.dispose()
  if (entry.keepParents) {
    for (const node of root.listNodes()) {
      if (node.getMesh() && !entry.keepParents.includes(node.getParentNode()?.getName())) node.dispose()
    }
  }
  const offsets = Object.entries(entry.offsetNodes ?? {}).map(([index, offset]) => [root.listNodes()[index], offset])
  await doc.transform(flatten())
  for (const [node, offset] of offsets) {
    node.setTranslation(node.getTranslation().map((value, axis) => value + offset[axis]))
  }
  for (const node of scene.listChildren()) {
    const label = node.getName()
    if ((entry.keep && !new RegExp(entry.keep).test(label)) || (entry.drop && new RegExp(entry.drop).test(label))) node.dispose()
  }
  if (entry.atlas) await trimAtlas(doc, scene, entry.atlas)
  await prepareMaterials(doc, entry)
  await doc.transform(prune(), dedup(), join(), weld())
  const maxTriangles = preview ? 24000 : entry.maxTriangles ?? 15000
  if (triangles(doc) > maxTriangles) {
    const ratio = maxTriangles * 0.98 / triangles(doc)
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }))
    if (triangles(doc) > maxTriangles) simplifyDetail(doc, maxTriangles * 0.98 / triangles(doc), 0.018)
  }
  const tris = triangles(doc)
  if (!tris || tris > maxTriangles) throw new Error('Triangle budget exceeded: ' + tris)

  const maxTexture = preview ? 512 : entry.textureMax ?? 1024
  const lod = preview ? null : cloneDocument(doc)
  const size = place(doc, scene, entry)
  const main = await writePacked(doc, entry.key + '.json', maxTexture)
  if (preview) return { key: entry.key, size, tris, credit: source.credit }

  if (entry.lodFaces) {
    keepLodFaces(lod, entry.lodFaces)
  } else if (entry.lodDetail) {
    simplifyDetail(lod, entry.lodDetail.ratio ?? 0.48, entry.lodDetail.error, entry.lodDetail)
  } else {
    await lod.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.47, error: 0.004 }))
    if (triangles(lod) > tris * 0.5) simplifyDetail(lod, tris * 0.48 / triangles(lod), 0.025)
  }
  const tris50 = triangles(lod)
  if (tris50 < tris * 0.4 || tris50 > tris * 0.5) throw new Error('LOD fell outside 40–50%: ' + tris50 + '/' + tris)
  place(lod, lod.getRoot().getDefaultScene(), { ...entry, fit: size })
  const low = await writePacked(lod, entry.key + '-lod50.json', maxTexture, 2)
  const { key, type, styles, rooms, front = '+z', notes } = entry
  return {
    key, type, styles, rooms, size: [size[0], size[2], size[1]].map((length) => +length.toFixed(4)), front,
    tris, tris50, textureMax: main.maxTexture, kb: main.kb, kb50: low.kb, credit: source.credit, notes,
  }
}

await mkdir(output, { recursive: true })
const results = []
for (const row of entries) {
  const [width, depth, height] = row.size ?? []
  const entry = {
    ...adjustments[row.key],
    ...row,
    uid: row.uid ?? row.credit?.uid,
    fit: row.fit ?? (row.size ? [width, height, depth] : undefined),
  }
  if (!/^tb_[a-z0-9_]+$/.test(entry.key)) throw new Error('Invalid pack key: ' + entry.key)
  try {
    const result = await processModel(entry)
    results.push(result)
    console.log(entry.key, result.size.map((axis) => axis.toFixed(3)).join(' × '), result.tris, result.tris50 ?? '', result.kb ?? '')
  } catch (error) {
    console.error(entry.key, error.message)
    if (!preview) process.exitCode = 1
  }
}
if (!process.exitCode) {
  await writeFile(pathJoin(output, 'furniture-tables-2.json'), JSON.stringify(results, null, 2) + '\n')
}
