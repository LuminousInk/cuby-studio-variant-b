// Run from the repository root with external originals and a destination.
// node assets-pipeline/decor-pack.mjs <originals> <model-dir> <manifest.json> [picked-keys.json]
import { Document, getBounds, NodeIO, Verbosity, Logger } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRMaterialsClearcoat, KHRMaterialsSheen, KHRMaterialsTransmission } from '@gltf-transform/extensions'
import { cloneDocument, dedup, flatten, join, meshopt, metalRough, prune, simplifyPrimitive, textureCompress, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { Color } from '../live/node_modules/three/build/three.module.js'
import { pieces } from './decor-geometry.mjs'
import { finishMaps, foliage, illustration } from './decor-textures.mjs'
import { inlineGltfResources } from './model-packing.mjs'

const [originals, outputDir, manifestFile, picksFile] = process.argv.slice(2)
if (!manifestFile) throw new Error('Pass originals, model directory, manifest and optionally a picked-keys file')
const read = async (file) => JSON.parse(await readFile(file, 'utf8'))
const candidates = [...pieces, ...await read(new URL('./decor-sources.json', import.meta.url))]
const picks = picksFile ? await read(picksFile) : null
const byKey = new Map(candidates.map((entry) => [entry.key, entry]))
const selection = picks ? picks.map((key) => {
  if (!byKey.has(key)) throw new Error('Unknown decor key ' + key)
  return byKey.get(key)
}) : candidates

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
sharp.concurrency(2)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
})
const logger = new Logger(Verbosity.ERROR)
const permissive = {
  ...MeshoptSimplifier,
  simplify(indices, vertices, stride, count, error) {
    return MeshoptSimplifier.simplify(indices, vertices, stride, count, error, ['Permissive', 'RegularizeLight'])
  },
}
const clean = prune({ keepSolidTextures: true })

function texture(doc, name, image) {
  return doc.createTexture(name).setImage(image).setMimeType('image/webp')
}

async function shade(doc, opts, size, cache) {
  const color = new Color('#' + opts.color)
  const mat = doc.createMaterial(opts.mirror ? 'Mirror glass' : opts.sheer ? 'Sheer linen' : opts.finish ?? 'Finish')
    .setBaseColorFactor([color.r, color.g, color.b, 1]).setDoubleSided(opts.doubleSided ?? false)
    .setMetallicFactor(opts.metal ?? 0).setRoughnessFactor(opts.roughness ?? 0.74)
  if (opts.finish?.startsWith('plant:')) {
    if (!cache.has(opts.finish)) cache.set(opts.finish,
      texture(doc, opts.finish, await foliage(opts.finish.split(':')[1], size)))
    mat.setBaseColorTexture(cache.get(opts.finish))
  } else if (opts.finish) {
    if (!cache.has(opts.finish)) {
      const [base, normal, arm] = await finishMaps(opts.finish, opts.finish.startsWith('rug:') ? size : Math.min(size, 512))
      cache.set(opts.finish, [texture(doc, opts.finish + '-color', base),
        texture(doc, opts.finish + '-normal', normal), texture(doc, opts.finish + '-arm', arm)])
    }
    const [base, normal, arm] = cache.get(opts.finish)
    const fabric = opts.finish.startsWith('rug:') || opts.finish.startsWith('cloth:')
    mat.setBaseColorTexture(base).setNormalTexture(normal).setNormalScale(fabric ? 0.52 : 0.35)
      .setMetallicRoughnessTexture(arm).setOcclusionTexture(arm).setRoughnessFactor(1)
  }
  if (opts.print) {
    const w = Math.round(Math.min(size, size * opts.aspect))
    const h = Math.round(Math.min(size, size / opts.aspect))
    mat.setBaseColorTexture(texture(doc, opts.print, await illustration(opts.print, w, h)))
  }
  if (opts.sheen) {
    const sheen = doc.createExtension(KHRMaterialsSheen).createSheen()
      .setSheenColorFactor([opts.sheen, opts.sheen * 0.90, opts.sheen * 0.75]).setSheenRoughnessFactor(0.82)
    mat.setExtension('KHR_materials_sheen', sheen)
  }
  if (opts.clearcoat) {
    mat.setExtension('KHR_materials_clearcoat', doc.createExtension(KHRMaterialsClearcoat)
      .createClearcoat().setClearcoatFactor(opts.clearcoat).setClearcoatRoughnessFactor(0.13))
  }
  if (opts.sheer) {
    mat.setExtension('KHR_materials_transmission', doc.createExtension(KHRMaterialsTransmission)
      .createTransmission().setTransmissionFactor(0.58))
  }
  return mat
}

async function createOriginal(entry) {
  const doc = new Document().setLogger(logger)
  const scene = doc.createScene()
  doc.getRoot().setDefaultScene(scene)
  const buffer = doc.createBuffer()
  const asset = entry.geometry()
  const groups = new Map(), textures = new Map()
  // A single primitive per finish keeps draw calls independent of the number of strands, leaves or seams.
  for (const { g, mat } of asset.parts) {
    const id = JSON.stringify(mat)
    if (!groups.has(id)) groups.set(id, { positions: [], normals: [], uv: [], indices: [],
      material: await shade(doc, mat, entry.textureSize, textures) })
    const group = groups.get(id)
    const offset = group.positions.length / 3
    const { position, normal, uv } = g.attributes
    for (let i = 0; i < position.count; i++) {
      group.positions.push(position.getX(i), position.getY(i), position.getZ(i))
      group.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      // Three geometry uses bottom-left UVs. Packed glTF uses top-left UVs.
      group.uv.push(uv.getX(i), 1 - uv.getY(i))
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++) {
      group.indices.push(offset + (g.index?.getX(i) ?? i))
    }
    g.dispose()
  }
  const mesh = doc.createMesh(entry.key)
  for (const { positions, normals, uv, indices, material } of groups.values()) {
    const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
    mesh.addPrimitive(doc.createPrimitive().setMaterial(material)
      .setAttribute('POSITION', accessor('VEC3', Float32Array.from(positions)))
      .setAttribute('NORMAL', accessor('VEC3', Float32Array.from(normals)))
      .setAttribute('TEXCOORD_0', accessor('VEC2', Float32Array.from(uv)))
      .setIndices(accessor('SCALAR', positions.length / 3 > 65535 ? Uint32Array.from(indices) : Uint16Array.from(indices))))
  }
  scene.addChild(doc.createNode(entry.key).setMesh(mesh))
  return { doc, scene, extras: asset.extras }
}

async function importSource(entry) {
  const doc = (await io.read(resolve(originals, entry.input))).setLogger(logger)
  const root = doc.getRoot()
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  for (const other of root.listScenes()) if (other !== scene) other.dispose()
  for (const animation of root.listAnimations()) animation.dispose()
  for (const ext of root.listExtensionsUsed()) {
    if (ext.extensionName === 'KHR_lights_punctual') ext.dispose()
  }
  for (const node of root.listNodes()) {
    node.setCamera(null)
    if ((entry.remove ?? []).includes(node.getName())) node.dispose()
  }
  if (root.listExtensionsUsed().some((ext) => ext.extensionName === 'KHR_materials_pbrSpecularGlossiness')) {
    await doc.transform(metalRough())
  }
  for (const mat of root.listMaterials()) {
    mat.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null)
    mat.getExtension('KHR_materials_emissive_strength')?.dispose()
    if (mat.getAlphaMode() === 'BLEND') mat.setAlphaMode('MASK').setAlphaCutoff(0.42).setDoubleSided(true)
  }
  await doc.transform(flatten(), clean, dedup(), join({ keepNamed: false }))
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [entry.textureSize, entry.textureSize], quality: 80 }))
  return { doc, scene, extras: {} }
}

function measure(scene) {
  let tris = 0, calls = 0
  scene.traverse((node) => {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      tris += (primitive.getIndices()?.getCount() ?? primitive.getAttribute('POSITION').getCount()) / 3
      calls++
    }
  })
  return { ...getBounds(scene), tris, calls }
}

function normalize(doc, scene, entry) {
  const yaw = (entry.yaw ?? 0) * Math.PI / 360
  const turn = doc.createNode('Facing +Z').setRotation([0, Math.sin(yaw), 0, Math.cos(yaw)])
  for (const node of scene.listChildren()) turn.addChild(node)
  scene.addChild(turn)
  const { min, max } = getBounds(scene)
  const scale = entry.height ? entry.height / (max[1] - min[1]) : 1
  const translation = [-(max[0] + min[0]) / 2 * scale, -min[1] * scale, -(max[2] + min[2]) / 2 * scale]
  turn.setScale([scale, scale, scale]).setTranslation(translation)
  return turn
}

function centerOnFloor(scene, root) {
  const { min, max } = getBounds(scene)
  const [x, y, z] = root.getTranslation()
  root.setTranslation([x - (min[0] + max[0]) / 2, y - min[1], z - (min[2] + max[2]) / 2])
}

async function decimate(doc, scene, target, error, retainDetail, preserveFinishes = []) {
  const current = measure(scene).tris
  if (current <= target) return
  const meshes = doc.getRoot().listMeshes()
  // A second pass may collapse across UV and material seam vertices on complex sources.
  for (const simplifier of [MeshoptSimplifier, permissive]) {
    const count = measure(scene).tris
    if (count <= target * 1.06) break
    const primitives = meshes.flatMap((mesh) => mesh.listPrimitives())
    const protectedParts = primitives.filter((p) => preserveFinishes.includes(p.getMaterial()?.getName()))
    const reserved = protectedParts.reduce((total, p) => total + p.getIndices().getCount() / 3, 0)
    const ratio = (target - reserved) / (count - reserved)
    for (const primitive of primitives) {
      const tris = primitive.getIndices().getCount() / 3
      if (protectedParts.includes(primitive) || (retainDetail && tris < 30)) continue
      simplifyPrimitive(primitive, { simplifier, ratio, error: simplifier === permissive ? error * 3 : error })
    }
    await doc.transform(clean)
  }
}

async function pack(doc, key) {
  await doc.transform(clean, dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium',
    quantizePosition: 16, quantizeTexcoord: 14 }))
  let textureMax = 0
  for (const [index, tex] of doc.getRoot().listTextures().entries()) {
    const { width, height, format } = await sharp(tex.getImage()).metadata()
    if (format !== 'webp') throw new Error(key + ' contains a non-WebP texture')
    textureMax = Math.max(textureMax, width, height)
    tex.setURI(key + '-' + index + '.webp')
  }
  const { json, resources } = await io.writeJSON(doc)
  return { payload: JSON.stringify(inlineGltfResources(json, resources)), textureMax }
}

const round = (value) => Number(value.toFixed(4))
const kb = (payload) => Number((Buffer.byteLength(payload) / 1024).toFixed(2))
const manifest = [], stats = []
let total = 0
await mkdir(outputDir, { recursive: true })
await mkdir(dirname(manifestFile), { recursive: true })
for (const entry of selection) {
  const { key, type, styles, rooms, front, credit, notes } = entry
  try {
    const { doc, scene, extras } = await (entry.geometry ? createOriginal(entry) : importSource(entry))
    await doc.transform(weld({ overwrite: false }), clean, dedup())
    const root = normalize(doc, scene, entry)
    const budget = entry.small ? 6000 : 15000
    await decimate(doc, scene, Math.floor(budget * 0.95), 0.019, false)
    centerOnFloor(scene, root)
    if (extras.fireCard) {
      const { center, size, normal } = extras.fireCard
      const translation = root.getTranslation()
      scene.setExtras({ fireCard: { center: center.map((value, axis) => round(value + translation[axis])), size, normal } })
    }
    const bounds = measure(scene)
    const lod = cloneDocument(doc)
    const scene50 = lod.getRoot().getDefaultScene()
    await decimate(lod, scene50, Math.floor(bounds.tris * 0.45), 0.036, true, entry.lodPreserve)
    centerOnFloor(scene50, scene50.listChildren()[0])
    const bounds50 = measure(scene50)
    for (const tex of lod.getRoot().listTextures()) {
      const image = tex.getImage()
      const { width, height, hasAlpha } = await sharp(image).metadata()
      tex.setImage(await sharp(image).resize(Math.max(1, width >> 1), Math.max(1, height >> 1))
        .webp({ quality: hasAlpha ? 86 : 83 }).toBuffer())
    }
    const full = await pack(doc, key)
    const half = await pack(lod, key + '-lod50')
    const { tris, calls } = bounds, { tris: tris50, calls: calls50 } = bounds50
    const size = [0, 2, 1].map((axis) => round(bounds.max[axis] - bounds.min[axis]))
    const detail = { key, type, styles, rooms, size, front, tris, tris50, textureMax: full.textureMax,
      kb: kb(full.payload), kb50: kb(half.payload), credit, notes }
    const fireCard = scene.getExtras().fireCard
    if (fireCard) detail.fireCard = fireCard
    const valid = tris <= budget && tris50 >= 0.4 * tris && tris50 <= 0.5 * tris && size.every((axis) => axis > 0)
    if (picks && !valid) throw new Error(`LOD or base triangle budget failed: ${tris} / ${tris50}`)
    manifest.push(detail)
    stats.push({ key, calls, calls50, max50: half.textureMax, valid, ...entry.sample })
    total += Buffer.byteLength(full.payload)
    await writeFile(resolve(outputDir, key + '.json'), full.payload)
    await writeFile(resolve(outputDir, key + '-lod50.json'), half.payload)
    console.log(key, ...size, tris, tris50, calls, detail.kb, detail.kb50, valid ? '' : 'ADJUST')
  } catch (error) {
    if (picks) throw error
    console.error(key, error.message)
  }
}
if (picks && total > 14_000_000) throw new Error('Base pack exceeds 14 MB')
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n')
if (!picks) await writeFile(resolve(dirname(manifestFile), 'pack-stats.json'), JSON.stringify(stats, null, 2) + '\n')
