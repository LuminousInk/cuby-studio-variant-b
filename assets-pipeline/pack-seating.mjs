// From repo root: node assets-pipeline/pack-seating.mjs <recipes.json> <raw-dir> <model-dir> <manifest.json> [--preview|--outdoor]
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { Logger, NodeIO } from '@gltf-transform/core'
import {
  ALL_EXTENSIONS, EXTTextureWebP, KHRMaterialsClearcoat, KHRMaterialsSheen, KHRTextureTransform,
} from '@gltf-transform/extensions'
import {
  cloneDocument, compressTexture, dedup, dequantize, flatten, getBounds, join as joinMeshes,
  meshopt, metalRough, prune, simplify, simplifyPrimitive, transformMesh, weld,
} from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { inlineGltfResources } from './model-packing.mjs'
import { textureChannel } from './texture-packing.mjs'

const [recipesFile, rawDirectory, output, manifestFile, mode] = process.argv.slice(2)
const preview = mode === '--preview'
const outdoor = mode === '--outdoor'
const packPrefix = outdoor ? 'od_' : 'se_'
const maxPackBytes = outdoor ? 7_000_000 : 16_000_000
const recipes = JSON.parse(await readFile(recipesFile, 'utf8'))
const texDirectory = 'live/public/assets/tex'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
})
const logger = new Logger(Logger.Verbosity.ERROR)
sharp.concurrency(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
await mkdir(output, { recursive: true })

function countTriangles(doc) {
  let triangles = 0
  doc.getRoot().getDefaultScene().traverse(node => {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      if (primitive.getMode() !== 4) throw new Error('Expected triangle primitives')
      triangles += (primitive.getIndices() ?? primitive.getAttribute('POSITION')).getCount() / 3
    }
  })
  return triangles
}

function dimensions(object) {
  const { min, max } = getBounds(object)
  return { min, max, xyz: max.map((high, axis) => high - min[axis]) }
}

async function prepare(doc, recipe) {
  const root = doc.getRoot()
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  if (!scene) throw new Error('Source has no scene')
  root.setDefaultScene(scene)
  for (const other of root.listScenes()) if (other !== scene) other.dispose()
  for (const animation of root.listAnimations()) animation.dispose()
  const names = new RegExp(recipe.keep ?? '.*')
  const remove = new RegExp(recipe.remove ?? '(?!)')
  const removeMaterial = new RegExp(recipe.removeMaterial ?? '(?!)')
  scene.traverse(node => {
    if (node.getCamera()) node.setCamera(null)
    const mesh = node.getMesh()
    if (mesh && (!names.test(node.getName()) || remove.test(node.getName()) ||
      mesh.listPrimitives().every(primitive => removeMaterial.test(primitive.getMaterial()?.getName() ?? '')))) node.setMesh(null)
    const light = node.getExtension('KHR_lights_punctual')
    if (light) node.setExtension('KHR_lights_punctual', null)
  })
  if (recipe.dropPrimitives) {
    const drop = new RegExp(recipe.dropPrimitives)
    for (const mesh of root.listMeshes()) {
      for (const primitive of mesh.listPrimitives()) {
        if (primitive.getMode() !== 4 || drop.test(primitive.getMaterial()?.getName() ?? '')) primitive.dispose()
      }
      if (!mesh.listPrimitives().length) mesh.dispose()
    }
  }
  for (const extension of root.listExtensionsUsed()) {
    if (extension.extensionName === 'KHR_materials_variants') extension.dispose()
  }
  const specGloss = root.listExtensionsUsed().some(extension => extension.extensionName === 'KHR_materials_pbrSpecularGlossiness')
  await doc.transform(dequantize(), ...(specGloss ? [metalRough()] : []), prune())
  for (const material of root.listMaterials()) {
    material.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null)
    material.setExtension('KHR_materials_emissive_strength', null)
    material.setExtension('KHR_materials_unlit', null)
    if (!preview) material.setExtension('KHR_materials_specular', null)
    if (outdoor && material.getExtension('KHR_materials_ior')?.getIOR() > 3) {
      material.setExtension('KHR_materials_ior', null)
    }
  }
  if (recipe.materials) await finishMaterials(doc, recipe.materials)
  if (!preview) await packSurfaceChannels(doc, Math.min(recipe.res ?? 1024, 2048))

  const pivot = doc.createNode('Seat placement')
  for (const node of scene.listChildren()) pivot.addChild(node)
  scene.addChild(pivot)
  const angle = (recipe.rotation ?? 0) * Math.PI / 180
  pivot.setRotation([0, Math.sin(angle / 2), 0, Math.cos(angle / 2)])
  await doc.transform(flatten(), dedup(), joinMeshes({ keepNamed: false }), weld(), prune())
}

function normalizePlacement(doc, recipe) {
  const scene = doc.getRoot().getDefaultScene()
  const { min, max, xyz } = dimensions(scene)
  if (xyz.some(n => !Number.isFinite(n) || n <= 0)) throw new Error('Degenerate dimensions')
  const scale = (recipe.width ?? xyz[0]) / xyz[0]
  const scales = [scale, recipe.height ? recipe.height / xyz[1] : scale, recipe.depth ? recipe.depth / xyz[2] : scale]
  const origin = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  for (const node of scene.listChildren()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    // Bake directly into vertices so rotation and nonuniform scaling can be combined without shearing a node transform.
    const matrix = node.getWorldMatrix().map((value, index) => {
      const axis = index % 4
      if (axis === 3) return value
      return (index >= 12 ? value - origin[axis] : value) * scales[axis]
    })
    const localMesh = mesh.listParents().filter(p => p.propertyType === 'Node').length > 1
      ? mesh.clone() : mesh
    transformMesh(localMesh, matrix)
    node.setMesh(localMesh).setMatrix(identity)
  }
}

function sameTextureCoords(left, right) {
  const transform = info => {
    const value = info.getExtension('KHR_texture_transform')
    return [info.getTexCoord(), info.getWrapS(), info.getWrapT(), value?.getTexCoord(),
      value?.getOffset(), value?.getRotation(), value?.getScale()]
  }
  return JSON.stringify(transform(left)) === JSON.stringify(transform(right))
}

async function packSurfaceChannels(doc, maxSize) {
  for (const material of doc.getRoot().listMaterials()) {
    const mr = material.getMetallicRoughnessTexture()
    const ao = material.getOcclusionTexture()
    if (!mr && outdoor && ao) {
      const { data, info: { width, height } } = await sharp(ao.getImage())
        .resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
        .extractChannel(0).raw().toBuffer({ resolveWithObject: true })
      const pixels = Buffer.alloc(width * height * 3, 255)
      for (let i = 0; i < data.length; i++) pixels[i * 3] = data[i]
      const image = await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer()
      const texture = doc.createTexture(`${material.getName()}-ARM`).setMimeType('image/png').setImage(image)
      const aoInfo = material.getOcclusionTextureInfo()
      material.setOcclusionTexture(texture).setMetallicRoughnessTexture(texture)
      const mrInfo = material.getMetallicRoughnessTextureInfo()
      mrInfo.setTexCoord(aoInfo.getTexCoord()).setWrapS(aoInfo.getWrapS()).setWrapT(aoInfo.getWrapT())
        .setMinFilter(aoInfo.getMinFilter()).setMagFilter(aoInfo.getMagFilter())
      const transform = aoInfo.getExtension('KHR_texture_transform')
      if (transform) mrInfo.setExtension('KHR_texture_transform', transform.clone())
      continue
    }
    if (!mr || (ao && (mr === ao || !sameTextureCoords(material.getMetallicRoughnessTextureInfo(), material.getOcclusionTextureInfo())))) {
      continue
    }
    const image = sharp(mr.getImage()).resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
    const { data, info: { width, height } } = await image.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
    const occlusion = ao && await sharp(ao.getImage()).resize(width, height, { fit: 'fill' }).extractChannel(0).raw().toBuffer()
    for (let pixel = 0; pixel < width * height; pixel += 1) data[pixel * 3] = occlusion?.[pixel] ?? 255
    const packed = await sharp(data, { raw: { width, height, channels: 3 } }).png().toBuffer()
    const texture = doc.createTexture(`${material.getName()}-ARM`).setMimeType('image/png').setImage(packed)
    material.setMetallicRoughnessTexture(texture)
    if (ao) material.setOcclusionTexture(texture)
  }
}

async function finishMaterials(doc, recipes) {
  const root = doc.getRoot()
  for (const rule of recipes) {
    const materials = root.listMaterials().filter(material => new RegExp(rule.match).test(material.getName()))
    if (materials.length === 0) throw new Error(`No material matches ${rule.match}`)
    const { tint, roughness, metalness, normalStrength, tile, textile, leather, replaceColor, maps, project } = rule
    let images
    if (maps) {
      const pack = await readFile(join(texDirectory, `${maps}.bin`))
      const texture = slot => doc.createTexture(`${maps}-${slot}`).setMimeType('image/webp').setImage(textureChannel(pack, slot))
      images = {
        color: replaceColor ? texture('color') : null, normal: texture('normal'),
        arm: rule.replaceArm ? texture('arm') : null,
      }
    }
    for (const material of materials) {
      if (tint) material.setBaseColorFactor([...tint, 1])
      if (roughness !== undefined) material.setRoughnessFactor(roughness)
      if (metalness !== undefined) material.setMetallicFactor(metalness)
      if (textile) {
        const sheen = doc.createExtension(KHRMaterialsSheen).createSheen()
          .setSheenColorFactor([0.26, 0.24, 0.21]).setSheenRoughnessFactor(0.82)
        material.setExtension('KHR_materials_sheen', sheen)
      }
      if (leather) {
        const clearcoat = doc.createExtension(KHRMaterialsClearcoat).createClearcoat()
          .setClearcoatFactor(0.17).setClearcoatRoughnessFactor(0.47)
        material.setExtension('KHR_materials_clearcoat', clearcoat)
      }
      if (images) {
        if (project) projectTextureCoordinates(doc, material, project)
        const info = []
        if (images.color) {
          material.setBaseColorTexture(images.color)
          info.push(material.getBaseColorTextureInfo())
        }
        material.setNormalTexture(images.normal)
        info.push(material.getNormalTextureInfo())
        if (images.arm) {
          material.setMetallicRoughnessTexture(images.arm).setOcclusionTexture(images.arm)
          info.push(material.getMetallicRoughnessTextureInfo(), material.getOcclusionTextureInfo())
        }
        for (const slot of info) {
          slot.setTexCoord(0).setWrapS(10497).setWrapT(10497)
          slot.setExtension('KHR_texture_transform', doc.createExtension(KHRTextureTransform).createTransform().setScale(tile ?? [1, 1]))
        }
      }
      if (normalStrength !== undefined) material.setNormalScale(normalStrength)
    }
  }
}

// Project replacement maps onto the broad axis of each surface. A fixed
// local repeat keeps the texture scale consistent across adjoining parts.
function projectTextureCoordinates(doc, material, repeat) {
  const root = doc.getRoot()
  const axes = [[2, 1], [0, 2], [0, 1]]
  for (const mesh of root.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMaterial() !== material) continue
      const position = primitive.getAttribute('POSITION')
      const normal = primitive.getAttribute('NORMAL')
      const uv = new Float32Array(position.getCount() * 2)
      const point = [0, 0, 0]
      const direction = [0, 1, 0]
      for (let i = 0; i < position.getCount(); i++) {
        position.getElement(i, point)
        normal?.getElement(i, direction)
        const absolute = direction.map(Math.abs)
        const [u, v] = axes[absolute.indexOf(Math.max(...absolute))]
        uv[2 * i] = point[u] / repeat
        uv[2 * i + 1] = point[v] / repeat
      }
      primitive.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2')
        .setArray(uv).setBuffer(position.getBuffer()))
      primitive.setAttribute('TANGENT', null)
    }
  }
}

async function reduce(doc, low, high, { lockBorder = false, preserveMaterial } = {}) {
  const original = countTriangles(doc)
  if (original <= high) return doc
  const preserve = preserveMaterial && new RegExp(preserveMaterial)
  // Welded UV islands can constrain the achievable ratio. Search from the original at
  // increasing tolerances and preserve the densest result that meets the triangle cap.
  const permissive = {
    ...MeshoptSimplifier,
    simplify: (indices, positions, stride, target, error, flags = []) =>
      MeshoptSimplifier.simplify(indices, positions, stride, target, error, [...flags, 'Permissive']),
  }
  const passes = [
    ...[0.006, 0.018, 0.055].map(error => [MeshoptSimplifier, error]),
    ...[0.018, 0.055, 0.18].map(error => [permissive, error]),
  ]
  let best
  for (const [simplifier, error] of passes) {
    let bottom = 0, top = Math.min(1, high / original * 1.1)
    for (let step = 0; step < 6; step += 1) {
      const ratio = step === 0 ? Math.min(top, (low + high) / 2 / original) : (bottom + top) / 2
      const candidate = cloneDocument(doc)
      const options = { simplifier, ratio, error, lockBorder }
      if (preserve) {
        for (const mesh of candidate.getRoot().listMeshes()) {
          for (const primitive of mesh.listPrimitives()) {
            if (!preserve.test(primitive.getMaterial()?.getName() ?? '')) simplifyPrimitive(primitive, options)
          }
        }
        await candidate.transform(prune())
      } else {
        await candidate.transform(simplify(options), prune())
      }
      const count = countTriangles(candidate)
      if (count > high) top = ratio
      else {
        if (count >= low) return candidate
        if (!best || count > best.count) best = { doc: candidate, count }
        bottom = ratio
      }
    }
  }
  throw new Error(`Could not simplify ${original} triangles to ${low}–${high} (best ${best?.count ?? 'none'})`)
}

async function pack(doc, res, quality, textureScale = 1) {
  const textures = doc.getRoot().listTextures()
  const webp = doc.createExtension(EXTTextureWebP)
  if (textures.length) webp.setRequired(true)
  else webp.dispose()
  let textureMax = 0
  for (const texture of textures) {
    const source = await sharp(texture.getImage()).metadata()
    const limit = Math.max(1, Math.floor(Math.min(res, Math.max(source.width, source.height)) * textureScale))
    await compressTexture(texture, { encoder: sharp, targetFormat: 'webp', resize: [limit, limit], quality })
    const { width, height } = await sharp(texture.getImage()).metadata()
    textureMax = Math.max(textureMax, width, height)
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: outdoor ? 'high' : 'medium',
    quantizePosition: outdoor ? 14 : 16, quantizeNormal: 12, quantizeTexcoord: outdoor ? 13 : 16 }))
  const { json, resources } = await io.writeJSON(doc)
  const packed = JSON.stringify(inlineGltfResources(json, resources))
  return { packed, bytes: Buffer.byteLength(packed), textureMax }
}

const manifest = []
const files = new Map()
let fullBytes = 0
for (const recipe of recipes) {
  try {
    const { key, file, type, styles, rooms, credit, notes } = recipe
    if (!preview && (!key.startsWith(packPrefix) || !['CC BY 4.0', 'CC0'].includes(credit?.license))) {
      throw new Error(`${key} needs a pack key and a verified license`)
    }
    const doc = (await io.read(resolve(rawDirectory, file))).setLogger(logger)
    await prepare(doc, recipe)
    const cap = preview ? 42000 : (recipe.cap ?? (type === 'sofa' || type === 'sectional' ? 45000 : type === 'pouf' ? 6000 : 15000))
    const full = await reduce(doc, Math.floor(cap * 0.84), cap, recipe)
    const tris = countTriangles(full)
    const lod = preview ? null : await reduce(full, Math.ceil(tris * 0.4), Math.floor(tris / 2), recipe)
    normalizePlacement(full, recipe)
    if (lod) normalizePlacement(lod, recipe)
    const { xyz } = dimensions(full.getRoot().getDefaultScene())
    const size = [xyz[0], xyz[2], xyz[1]].map(value => +value.toFixed(3))
    const tris50 = lod ? countTriangles(lod) : undefined
    if (lod && (tris50 < tris * 0.4 || tris50 > tris * 0.5)) {
      throw new Error(`${key} has ${tris50} LOD triangles for ${tris} full triangles`)
    }
    const res = preview ? 384 : (recipe.res ?? 1024)
    const high = await pack(full, res, preview ? 75 : (recipe.quality ?? 81))
    const low = lod && await pack(lod, res, 78, 0.5)
    if (files.has(key)) throw new Error(`Duplicate output key ${key}`)
    files.set(key, high.packed)
    if (low) files.set(`${key}-lod50`, low.packed)
    fullBytes += high.bytes
    manifest.push(preview
      ? { key, label: recipe.label, yaw: recipe.yaw, size, tris, textureMax: high.textureMax }
      : { key, type, styles, rooms, size, front: '+z', tris, tris50, textureMax: high.textureMax,
          kb: +(high.bytes / 1024).toFixed(2), kb50: +(low.bytes / 1024).toFixed(2), credit, notes })
    console.log(key, size.join('×'), tris, tris50 ?? '', Math.round(high.bytes / 1024), 'KiB')
  } catch (error) {
    if (!preview) throw error
    console.error(recipe.key, error.message)
  }
}
if (!preview && fullBytes > maxPackBytes) throw new Error(`Pack exceeds its ${maxPackBytes}-byte budget: ${fullBytes} bytes`)
for (const [key, packed] of files) await writeFile(join(output, `${key}.json`), packed)
await mkdir(dirname(manifestFile), { recursive: true })
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n')
