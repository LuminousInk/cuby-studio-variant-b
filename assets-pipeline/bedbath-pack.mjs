// Run from the repo root. Keep the licensed GLB and glTF inputs outside the repo.
// node assets-pipeline/bedbath-pack.mjs <source-directory> <selection.json> <models-directory> <manifest.json>
import { getBounds, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRMaterialsSheen, KHRMaterialsTransmission } from '@gltf-transform/extensions'
import {
  cloneDocument, dedup, flatten, join, meshopt, metalRough, prune, simplify, simplifyPrimitive,
  textureCompress, weld,
} from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { inlineGltfResources } from './model-packing.mjs'

const [sourceDirectory, selectionFile, modelsDirectory, manifestFile] = process.argv.slice(2)
if (!manifestFile) throw new Error('Pass the source directory, selection JSON, model directory and manifest path')
const selection = JSON.parse(await readFile(selectionFile, 'utf8'))
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
sharp.concurrency(2)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
})

function measure(scene) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  let tris = 0
  let calls = 0
  scene.traverse((node) => {
    const matrix = node.getWorldMatrix()
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const position = primitive.getAttribute('POSITION')
      tris += (primitive.getIndices()?.getCount() ?? position.getCount()) / 3
      calls++
      const point = [0, 0, 0]
      for (let index = 0; index < position.getCount(); index++) {
        const [x, y, z] = position.getElement(index, point)
        for (let axis = 0; axis < 3; axis++) {
          const value = matrix[axis] * x + matrix[axis + 4] * y + matrix[axis + 8] * z + matrix[axis + 12]
          min[axis] = Math.min(value, min[axis])
          max[axis] = Math.max(value, max[axis])
        }
      }
    }
  })
  return { min, max, tris, calls }
}

function normalize(doc, scene, yaw, target) {
  const angle = yaw * Math.PI / 360
  const wrapper = doc.createNode('Placement').setRotation([0, Math.sin(angle), 0, Math.cos(angle)])
  for (const node of scene.listChildren()) {
    scene.removeChild(node)
    wrapper.addChild(node)
  }
  scene.addChild(wrapper)
  const { min, max } = measure(scene)
  if (target) {
    const scale = [0, 1, 2].map((axis) => target[axis] ? target[axis] / (max[axis] - min[axis]) : null)
    const reference = scale.find((factor) => factor !== null)
    const [x, y, z] = scale.map((factor) => factor ?? reference)
    // The wrapper rotates its local axes before scaling in world coordinates.
    const pivot = doc.createNode('Metric scale').setScale([x, y, z])
    scene.removeChild(wrapper).addChild(pivot.addChild(wrapper))
  }
  const bounds = measure(scene)
  const node = scene.listChildren()[0]
  node.setTranslation([-(bounds.min[0] + bounds.max[0]) / 2, -bounds.min[1], -(bounds.min[2] + bounds.max[2]) / 2])
}

const linear = (value) => value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
function color(hex) {
  return [0, 2, 4].map((start) => linear(parseInt(hex.slice(start, start + 2), 16) / 255))
}

function addUVs(doc, material) {
  const buffer = doc.getRoot().listBuffers()[0]
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMaterial() !== material || primitive.getAttribute('TEXCOORD_0')) continue
      const position = primitive.getAttribute('POSITION')
      const normal = primitive.getAttribute('NORMAL')
      const min = position.getMin([])
      const max = position.getMax([])
      const values = new Float32Array(position.getCount() * 2)
      for (let index = 0; index < position.getCount(); index++) {
        const point = position.getElement(index, [])
        const n = normal?.getElement(index, []).map(Math.abs) ?? [0, 1, 0]
        const majorAxis = n.indexOf(Math.max(...n))
        const axes = majorAxis === 0 ? [2, 1] : majorAxis === 1 ? [0, 2] : [0, 1]
        for (const [uv, axis] of axes.entries()) {
          values[index * 2 + uv] = (point[axis] - min[axis]) / (max[axis] - min[axis] || 1)
        }
      }
      primitive.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(values).setBuffer(buffer))
    }
  }
}

const microTextures = new Map()
function materialMaps(kind, size) {
  const key = kind + size
  if (microTextures.has(key)) return microTextures.get(key)
  const maps = [Buffer.alloc(size * size * 3), Buffer.alloc(size * size * 3), Buffer.alloc(size * size * 3)]
  const [albedo, normal, orm] = maps
  const phase = (i, frequency) => 2 * Math.PI * frequency * i / size
  const weave = (x, y) => Math.cos(phase(x, 72)) * (0.55 + 0.45 * Math.cos(phase(y, 36))) +
    Math.cos(phase(y, 72)) * (0.55 - 0.45 * Math.cos(phase(x, 36)))
  const grain = (x, y) => Math.sin(phase(y, 28) + 0.24 * Math.sin(phase(x, 2)) + 0.18 * Math.sin(phase(y, 3))) *
    (0.5 + 0.5 * Math.sin(phase(x + y, 3))) + 0.18 * Math.sin(phase(y, 93) + 0.15 * Math.sin(phase(x, 4)))
  const mineral = (x, y) => Math.sin(phase(x + y, 8) + 0.8 * Math.sin(phase(x, 2))) * Math.sin(phase(y, 15)) +
    0.15 * Math.sin(phase(x + y, 104))
  const profile = ({ linen: weave, oak: grain, stone: mineral })[kind]
  const roughness = ({ linen: 228, oak: 174, stone: 195 })[kind]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 3
      const height = profile(x, y)
      albedo.fill(241 + 6 * height, index, index + 3)
      normal[index] = 128 + 35 * (height - profile(x + 1, y))
      normal[index + 1] = 128 + 35 * (profile(x, y + 1) - height)
      normal[index + 2] = 254
      orm[index] = 250
      orm[index + 1] = roughness + 5 * height
    }
  }
  const encoded = Promise.all(maps.map((pixels, index) => sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: index === 0 ? 82 : 92 }).toBuffer()))
  microTextures.set(key, encoded)
  return encoded
}

async function shade(doc, edits, size) {
  const textures = new Map()
  const materialByName = new Map(doc.getRoot().listMaterials().map((material) => [material.getName(), material]))
  for (const [name, edit] of Object.entries(edits ?? {})) {
    const material = materialByName.get(name)
    if (!material) throw new Error('Missing source material ' + name)
    if (edit.name) material.setName(edit.name)
    if (edit.color) material.setBaseColorFactor([...color(edit.color), 1])
    if (edit.metallic !== undefined) material.setMetallicFactor(edit.metallic)
    if (edit.roughness !== undefined) material.setRoughnessFactor(edit.roughness)
    material.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null)
    if (edit.opaque) material.setAlphaMode('OPAQUE')
    if (edit.lit) material.getExtension('KHR_materials_unlit')?.dispose()
    if (edit.glass) {
      const transmission = doc.createExtension(KHRMaterialsTransmission).createTransmission().setTransmissionFactor(0.94)
      material.setAlphaMode('OPAQUE').setBaseColorFactor([0.96, 0.98, 0.97, 1])
        .setMetallicFactor(0).setRoughnessFactor(0.07).setDoubleSided(true)
        .setExtension('KHR_materials_transmission', transmission)
    }
    if (edit.finish === 'linen' || edit.sheen) {
      const sheen = doc.createExtension(KHRMaterialsSheen).createSheen()
        .setSheenColorFactor([0.24, 0.22, 0.19]).setSheenRoughnessFactor(0.77)
      material.setExtension('KHR_materials_sheen', sheen)
    }
    if (edit.finish) {
      if (!textures.has(edit.finish)) {
        const images = await materialMaps(edit.finish, size)
        textures.set(edit.finish, images.map((image, index) => doc.createTexture(edit.finish + '-' + index)
          .setImage(image).setMimeType('image/webp')))
      }
      const [albedo, normal, orm] = textures.get(edit.finish)
      addUVs(doc, material)
      if (!material.getBaseColorTexture() || edit.replaceColor) material.setBaseColorTexture(albedo)
      if (!material.getNormalTexture() || edit.replaceNormal) material.setNormalTexture(normal).setNormalScale(0.55)
      if (!material.getMetallicRoughnessTexture()) {
        material.setMetallicRoughnessTexture(orm).setOcclusionTexture(orm)
          .setRoughnessFactor(1).setMetallicFactor(0)
      }
    }
  }
}

function removeNodes(scene, patterns = []) {
  const matchers = patterns.map((pattern) => new RegExp(pattern))
  const removed = []
  scene.traverse((node) => {
    if (matchers.some((pattern) => pattern.test(node.getName()))) removed.push(node)
  })
  for (const node of removed) node.dispose()
}

function splitMaterials(doc, scene, splits = {}) {
  const materials = new Map()
  for (const [pattern, name] of Object.entries(splits)) {
    const matcher = new RegExp(pattern)
    scene.traverse((node) => {
      if (!matcher.test(node.getName())) return
      for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
        const material = primitive.getMaterial()
        if (!materials.has(name)) materials.set(name, material.clone().setName(name))
        primitive.setMaterial(materials.get(name))
      }
    })
  }
}

function stripPrimitives(doc, names = []) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (names.includes(primitive.getMaterial()?.getName())) primitive.dispose()
    }
    if (!mesh.listPrimitives().length) mesh.dispose()
  }
}

function drapeDuvet(scene, name) {
  const offset = (x, z) => {
    const side = Math.max(0, (Math.abs(x) - 0.55) / 0.29)
    const foot = Math.max(0, (z - 0.61) / 0.38)
    const roll = Math.exp(-Math.pow((z + 0.34 + 0.045 * Math.sin(x * 5)) / 0.09, 2))
    const folds = Math.sin(22 * x + 6 * z) + 0.36 * Math.sin(43 * x - 10 * z)
    const hem = Math.max(0, (Math.abs(x) - 0.76) / 0.08)
    return 0.053 * roll + (folds + 1.36) * (0.005 + 0.014 * side + 0.009 * foot) - 0.018 * hem * hem
  }
  const delta = 0.001
  scene.traverse((node) => {
    if (node.getName() !== name) return
    for (const primitive of node.getMesh().listPrimitives()) {
      const positions = primitive.getAttribute('POSITION')
      const normals = primitive.getAttribute('NORMAL')
      for (let index = 0; index < positions.getCount(); index++) {
        const [x, y, z] = positions.getElement(index, [])
        const footExtension = 0.064 * Math.pow(Math.max(0, (z - 0.58) / 0.41), 2)
        positions.setElement(index, [x, y + offset(x, z), z + footExtension])
        if (!normals) continue
        const [nx, ny, nz] = normals.getElement(index, [])
        const dx = (offset(x + delta, z) - offset(x - delta, z)) / (2 * delta)
        const dz = (offset(x, z + delta) - offset(x, z - delta)) / (2 * delta)
        const stretch = 1 + 0.128 * Math.max(0, z - 0.58) / (0.41 * 0.41)
        const adjusted = [nx - ny * dx, ny, (nz - ny * dz) / stretch]
        const length = Math.hypot(...adjusted)
        normals.setElement(index, adjusted.map((component) => component / length))
      }
    }
  })
}

function offsetNodes(nodes, offsets = {}) {
  for (const [index, offset] of Object.entries(offsets)) {
    const node = nodes[index]
    node.setTranslation(node.getTranslation().map((value, axis) => value + offset[axis]))
  }
}

async function decimate(doc, scene, target, minimumError, preserve = []) {
  let current = measure(scene).tris
  if (current <= target) return
  const clean = prune({ keepSolidTextures: true })
  const simplifyModel = async (simplifier, error) => {
    if (!preserve.length) {
      await doc.transform(simplify({ simplifier, ratio: target / current, error }), clean)
      return
    }
    await doc.transform(weld({ overwrite: false }))
    const primitives = doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())
    const protectedPrimitives = primitives.filter((primitive) => preserve.includes(primitive.getMaterial()?.getName()))
    const reserved = protectedPrimitives.reduce((count, primitive) => count + primitive.getIndices().getCount() / 3, 0)
    const ratio = (target - reserved) / (current - reserved)
    if (ratio <= 0) throw new Error('Protected detail exceeds the triangle budget')
    for (const primitive of primitives) {
      if (!protectedPrimitives.includes(primitive)) simplifyPrimitive(primitive, { simplifier, ratio, error })
    }
    await doc.transform(clean)
  }
  await simplifyModel(MeshoptSimplifier, minimumError)
  current = measure(scene).tris
  if (current <= target * 1.025) return
  const permissiveSimplifier = {
    ...MeshoptSimplifier,
    simplify(indices, vertices, stride, count, error) {
      return MeshoptSimplifier.simplify(indices, vertices, stride, count, error, ['Permissive', 'RegularizeLight'])
    },
  }
  await simplifyModel(permissiveSimplifier, minimumError * 3)
}

async function packed(doc, key) {
  await doc.transform(prune({ keepSolidTextures: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  const textures = doc.getRoot().listTextures()
  let textureMax = 0
  for (const [index, texture] of textures.entries()) {
    const dimensions = await sharp(texture.getImage()).metadata()
    textureMax = Math.max(textureMax, dimensions.width, dimensions.height)
    if (dimensions.format !== 'webp') throw new Error(key + ' contains a non-WebP image')
    texture.setURI(key + '_' + index + '.webp')
  }
  const { json, resources } = await io.writeJSON(doc)
  return { data: JSON.stringify(inlineGltfResources(json, resources)), textureMax }
}

const kb = (data) => Number((Buffer.byteLength(data) / 1024).toFixed(2))
const round = (number) => Number(number.toFixed(3))
const manifest = []
await mkdir(modelsDirectory, { recursive: true })
await mkdir(dirname(manifestFile), { recursive: true })
for (const entry of selection) {
  const {
    input, yaw = 0, target, remove, nodeOffsets, removeAbove, strip, split, drape, edits,
    textureSize, budget, preserve, ...metadata
  } = entry
  const { key } = metadata
  const doc = await io.read(resolve(sourceDirectory, input))
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]
  removeNodes(scene, remove)
  if (removeAbove !== undefined) {
    for (const node of doc.getRoot().listNodes()) {
      if (node.getMesh() && getBounds(node).min[1] > removeAbove) node.dispose()
    }
  }
  stripPrimitives(doc, strip)
  if (doc.getRoot().listExtensionsUsed().some((ext) => ext.extensionName === 'KHR_materials_pbrSpecularGlossiness')) {
    await doc.transform(metalRough())
  }
  splitMaterials(doc, scene, split)
  offsetNodes(doc.getRoot().listNodes(), nodeOffsets)
  if (drape) drapeDuvet(scene, drape)
  await doc.transform(flatten())
  await shade(doc, edits, textureSize)
  await doc.transform(prune({ keepSolidTextures: true }), dedup(), join({ keepNamed: false }))
  normalize(doc, scene, yaw, target)
  await decimate(doc, scene, Math.floor(budget * 0.97), 0.012, preserve)
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [textureSize, textureSize], quality: 82 }))
  const { min, max, tris, calls } = measure(scene)
  if (!tris || tris > budget) throw new Error(key + ' has ' + tris + ' triangles at a budget of ' + budget)
  const lod = cloneDocument(doc)
  const lodScene = lod.getRoot().getDefaultScene() ?? lod.getRoot().listScenes()[0]
  await decimate(lod, lodScene, Math.floor(tris * 0.465), 0.025, preserve)
  const { tris: tris50, calls: calls50 } = measure(lodScene)
  if (!tris50 || tris50 > tris * 0.5 || tris50 < tris * 0.4) throw new Error(key + ' has ' + tris50 + ' LOD triangles for ' + tris)
  for (const texture of lod.getRoot().listTextures()) {
    const image = texture.getImage()
    const { width, height } = await sharp(image).metadata()
    texture.setImage(await sharp(image).resize(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)))
      .webp({ quality: 84 }).toBuffer())
  }
  const full = await packed(doc, key)
  const half = await packed(lod, key + '-lod50')
  const size = [0, 2, 1].map((axis) => round(max[axis] - min[axis]))
  manifest.push({ ...metadata, size, tris, tris50, textureMax: full.textureMax, kb: kb(full.data), kb50: kb(half.data) })
  await writeFile(resolve(modelsDirectory, key + '.json'), full.data)
  await writeFile(resolve(modelsDirectory, key + '-lod50.json'), half.data)
  console.log(key, size, tris, tris50, full.textureMax, half.textureMax, kb(full.data), kb(half.data), calls, calls50)
}
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n')
