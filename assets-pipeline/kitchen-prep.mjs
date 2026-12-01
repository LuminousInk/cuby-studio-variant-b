// Prepare licensed inputs for the existing furniture packer.
// node assets-pipeline/kitchen-prep.mjs <raw-directory> <work-directory> [keys ...]
import { getBounds, NodeIO, Primitive } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { compactPrimitive, prune, simplifyPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { LatheGeometry, Vector2 } from '../live/node_modules/three/build/three.module.js'
import { RoundedBoxGeometry } from '../live/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const [raw, work, ...keys] = process.argv.slice(2)
if (!work) throw new Error('Pass the original model directory and a working directory')
const selection = JSON.parse(await readFile(new URL('./kitchen-selection.json', import.meta.url), 'utf8'))
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready])
sharp.concurrency(2)
await mkdir(work, { recursive: true })

function addGeometry(doc, mesh, material, geometry) {
  const buffer = doc.getRoot().listBuffers()[0]
  const primitive = doc.createPrimitive().setMaterial(material)
  for (const [semantic, name, type] of [
    ['POSITION', 'position', 'VEC3'], ['NORMAL', 'normal', 'VEC3'], ['TEXCOORD_0', 'uv', 'VEC2'],
  ]) {
    primitive.setAttribute(semantic, doc.createAccessor()
      .setType(type).setArray(geometry.getAttribute(name).array).setBuffer(buffer))
  }
  const indices = geometry.getIndex()
  if (indices) primitive.setIndices(doc.createAccessor().setType('SCALAR').setArray(indices.array).setBuffer(buffer))
  mesh.addPrimitive(primitive)
  geometry.dispose()
}

function addRoundedPart(doc, mesh, material, dimensions, center, radius) {
  const box = new RoundedBoxGeometry(...dimensions, 2, radius)
  box.translate(...center)
  addGeometry(doc, mesh, material, box)
}

function convertToDrawer(doc, scene) {
  const colors = new Map(doc.getRoot().listMaterials().map((material) => [material.getName(), material]))
  for (const sourceMesh of doc.getRoot().listMeshes()) {
    for (const primitive of sourceMesh.listPrimitives()) {
      if (primitive.getMaterial() !== colors.get('Steel')) primitive.dispose()
    }
  }
  const mesh = doc.createMesh('Drawer front and controls')
  scene.addChild(doc.createNode(mesh.getName()).setMesh(mesh))
  const part = (name, dimensions, center, radius) => {
    addRoundedPart(doc, mesh, colors.get(name), dimensions, center, radius)
  }
  part('Steel_Dark', [0.498, 0.288, 0.025], [0, 0.145, 0.146], 0.004)
  part('Steel', [0.492, 0.212, 0.027], [0, 0.111, 0.171], 0.005)
  part('Black_Glass', [0.462, 0.047, 0.009], [0, 0.258, 0.172], 0.003)
  part('Black_Glass', [0.382, 0.092, 0.009], [0, 0.103, 0.185], 0.006)
  part('Plastic_Black', [0.319, 0.021, 0.008], [0, 0.181, 0.185], 0.005)
  part('Steel_Polished', [0.319, 0.004, 0.007], [0, 0.19, 0.19], 0.002)
  for (const x of [-0.177, -0.145, 0.117, 0.148, 0.176]) {
    part('Steel_Dark', [0.014, 0.011, 0.004], [x, 0.258, 0.177], 0.001)
  }
  part('Steel_Dark', [0.077, 0.027, 0.004], [-0.015, 0.258, 0.177], 0.001)
}

function removeAccessories(doc, scene, entry) {
  const keepNodes = entry.keepNodes?.map((pattern) => new RegExp(pattern))
  const removeNodes = entry.removeNodes?.map((pattern) => new RegExp(pattern))
  scene.traverse((node) => {
    if (!node.getMesh()) return
    const name = node.getName()
    if ((keepNodes && !keepNodes.some((pattern) => pattern.test(name))) ||
      removeNodes?.some((pattern) => pattern.test(name))) node.setMesh(null)
  })
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const name = primitive.getMaterial()?.getName()
      if (primitive.getMode() !== Primitive.Mode.TRIANGLES ||
        (entry.keepMaterials && !entry.keepMaterials.includes(name)) ||
        entry.removeMaterials?.includes(name)) primitive.dispose()
    }
    if (!mesh.listPrimitives().length) mesh.dispose()
  }
}

// The source shade uses independent UV islands for each narrow cardboard
// strip. A continuous shell keeps its grain stable under simplification.
function rebuildPendantShade(doc, scene) {
  const materialName = 'Brown_Cardboard'
  const material = doc.getRoot().listMaterials().find((candidate) => candidate.getName() === materialName)
  const original = doc.getRoot().listNodes().find((node) =>
    node.getMesh()?.listPrimitives().some((primitive) => primitive.getMaterial() === material))
  const { min, max } = getBounds(original)
  const centerX = (min[0] + max[0]) / 2
  const centerZ = (min[2] + max[2]) / 2
  const height = max[1] - min[1]
  const outer = [
    [4.488, 0], [5.565, 1.847], [6.231, 3.878], [6.457, 6.004], [6.231, 8.130], [5.565, 10.161], [4.488, 12.008],
  ]
  const inner = [[4.488, 12.008], [3.546, 12.008], [5.668, 6.004], [3.546, 0], [4.488, 0]]
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getMaterial() === material) primitive.dispose()
    }
    if (!mesh.listPrimitives().length) mesh.dispose()
  }
  const shade = doc.createMesh('Continuous shade shell')
  scene.addChild(doc.createNode(shade.getName()).setMesh(shade))
  const lining = material.clone().setName('Shade lining').setBaseColorFactor([0.65, 0.63, 0.59, 1])
  for (const [profile, surface] of [[outer, material], [inner, lining]]) {
    const geometry = new LatheGeometry(profile.map(([radius, y]) => new Vector2(radius, y)), 24)
    const position = geometry.getAttribute('position')
    const uv = geometry.getAttribute('uv')
    for (let index = 0; index < position.count; index++) {
      uv.setXY(index, uv.getX(index) * 8, 1 - position.getY(index) / height)
    }
    geometry.translate(centerX, min[1], centerZ)
    addGeometry(doc, shade, surface, geometry)
  }
}

function removeFloatingFaces(scene, top) {
  scene.traverse((node) => {
    const matrix = node.getWorldMatrix()
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const indices = primitive.getIndices()
      if (!indices) continue
      const positions = primitive.getAttribute('POSITION')
      const belowTop = (vertex) => {
        const [x, y, z] = positions.getElement(vertex, [])
        return matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13] <= top + 0.0001
      }
      const faces = []
      for (let index = 0; index < indices.getCount(); index += 3) {
        const face = [index, index + 1, index + 2].map((i) => indices.getScalar(i))
        if (face.some(belowTop)) faces.push(...face)
      }
      if (faces.length === indices.getCount()) continue
      const IndexArray = indices.getArray().constructor
      primitive.setIndices(indices.clone().setArray(new IndexArray(faces)))
      compactPrimitive(primitive)
    }
  })
}

function closeCountertop(doc, scene, materialName, clearAbove) {
  const material = doc.getRoot().listMaterials().find((candidate) => candidate.getName() === materialName)
  const original = doc.getRoot().listNodes().find((node) =>
    node.getMesh()?.listPrimitives().some((primitive) => primitive.getMaterial() === material))
  const { min, max } = getBounds(original)
  const dimensions = max.map((value, axis) => value - min[axis])
  const center = max.map((value, axis) => (value + min[axis]) / 2)
  if (clearAbove) removeFloatingFaces(scene, max[1])
  const mesh = original.getMesh()
  for (const primitive of mesh.listPrimitives()) {
    if (primitive.getMaterial() === material) primitive.dispose()
  }
  const slab = doc.createMesh('Eased stone slab')
  scene.addChild(doc.createNode(slab.getName()).setMesh(slab))
  addRoundedPart(doc, slab, material, dimensions, center, Math.min(0.3, dimensions[1] * 0.13))
}

async function dressCookbook(doc, scene) {
  const original = doc.getRoot().listNodes().find((node) => node.getMesh())
  const mesh = original.getMesh()
  original.setMesh(null)
  scene.addChild(doc.createNode('Cookbook resting flat').setMesh(mesh))
  const primitive = mesh.listPrimitives()[0]
  const printed = primitive.getMaterial()
  const pages = doc.createMaterial('Uncoated paper').setBaseColorFactor([0.77, 0.72, 0.62, 1])
    .setMetallicFactor(0).setRoughnessFactor(0.93)
  const cover = doc.createMaterial('Olive cloth binding').setBaseColorFactor([0.062, 0.077, 0.043, 1])
    .setMetallicFactor(0).setRoughnessFactor(0.84)
  const artwork = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="375" height="512" viewBox="0 0 375 512">
    <rect width="375" height="512" fill="#495240"/>
    <rect x="20" y="20" width="335" height="472" fill="none" stroke="#b7b29b" stroke-width="2"/>
    <g font-family="serif" text-anchor="middle" fill="#f0e9d3">
      <text x="187.5" y="108" font-size="19" letter-spacing="5">THE WEEKEND</text>
      <text x="187.5" y="163" font-size="52">KITCHEN</text>
      <text x="187.5" y="414" font-size="17" letter-spacing="3">AT THE TABLE</text>
      <text x="187.5" y="442" font-size="12" letter-spacing="2">RECIPES FROM THE COAST</text>
    </g>
    <path d="M146 338 Q208 287 226 220" fill="none" stroke="#cfc6a4" stroke-width="3"/>
    <g fill="#aaa779">
      <path d="M175 312 Q142 310 125 269 Q169 274 175 312Z"/>
      <path d="M186 298 Q216 303 243 262 Q205 268 186 298Z"/>
      <path d="M197 283 Q167 267 169 237 Q196 247 197 283Z"/>
      <path d="M208 264 Q237 260 250 227 Q221 235 208 264Z"/>
      <path d="M222 240 Q205 220 216 193 Q230 215 222 240Z"/>
    </g>
    <g fill="#cb9871"><circle cx="202" cy="283" r="7"/><circle cx="184" cy="313" r="7"/></g>
  </svg>`)
  const image = await sharp(artwork).webp({ quality: 82 }).toBuffer()
  printed.setBaseColorTexture(doc.createTexture('Original recipe cover').setMimeType('image/webp').setImage(image))
    .setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0).setRoughnessFactor(0.81)
  const position = primitive.getAttribute('POSITION')
  const normal = primitive.getAttribute('NORMAL')
  const indices = primitive.getIndices()
  const min = position.getMin([])
  const max = position.getMax([])
  const uvs = new Float32Array(position.getCount() * 2)
  for (let index = 0; index < position.getCount(); index++) {
    const [x, , z] = position.getElement(index, [])
    uvs.set([(x - min[0]) / (max[0] - min[0]), (z - min[2]) / (max[2] - min[2])], index * 2)
  }
  const faces = { cover: [], pages: [], illustration: [] }
  for (let index = 0; index < indices.getCount(); index += 3) {
    const face = [index, index + 1, index + 2].map((i) => indices.getScalar(i))
    const up = face.map((vertex) => normal.getElement(vertex, [])[1])
    const onSpine = face.every((vertex) => position.getElement(vertex, [])[0] < min[0] + 3)
    const bucket = up.every((y) => y > 0.7) ? faces.illustration
      : onSpine || up.every((y) => y < -0.7) ? faces.cover : faces.pages
    bucket.push(...face)
  }
  const uv = doc.createAccessor().setType('VEC2').setArray(uvs).setBuffer(position.getBuffer())
  for (const [face, material] of [[faces.cover, cover], [faces.pages, pages], [faces.illustration, printed]]) {
    const part = primitive.clone().setMaterial(material)
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(face)).setBuffer(indices.getBuffer()))
      .setAttribute('TEXCOORD_0', uv)
    mesh.addPrimitive(part)
  }
  primitive.dispose()
}

async function softenHerbColor(doc) {
  const material = doc.getRoot().listMaterials().find((candidate) => candidate.getBaseColorTexture())
  const texture = material.getBaseColorTexture()
  const { data, info } = await sharp(texture.getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let index = 0; index < data.length; index += info.channels) {
    const [red, green, blue] = data.subarray(index, index + 3)
    if (green <= red + 8 || green <= blue + 10) continue
    data[index] = Math.round(red * 0.73)
    data[index + 1] = Math.round(green * 0.85)
    data[index + 2] = Math.round(blue * 0.66)
  }
  texture.setImage(await sharp(data, { raw: info }).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp')
}

// Simplify curved surfaces once with UV and normal weighting. The general
// packer can then preserve them while reducing geometry around them.
async function simplifyTexturedParts(doc, ratios) {
  await doc.transform(weld({ overwrite: false }))
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const ratio = ratios[primitive.getMaterial()?.getName()]
      if (!ratio) continue
      const simplifier = {
        ...MeshoptSimplifier,
        simplify(indices, positions, stride, count, error) {
          const normal = primitive.getAttribute('NORMAL')
          const uv = primitive.getAttribute('TEXCOORD_0')
          const data = new Float32Array(normal.getCount() * 5)
          for (let index = 0; index < normal.getCount(); index++) {
            data.set(normal.getElement(index, []), index * 5)
            data.set(uv.getElement(index, []), index * 5 + 3)
          }
          return MeshoptSimplifier.simplifyWithAttributes(
            indices, positions, stride, data, 5, [0.4, 0.4, 0.4, 0.75, 0.75], null, count, error,
            ['RegularizeLight', 'PreserveFolds'],
          )
        },
      }
      simplifyPrimitive(primitive, { simplifier, ratio, error: 0.12 })
    }
  }
}

function isolateTrayHandles(doc) {
  const mesh = doc.getRoot().listMeshes()[0]
  const primitive = mesh.listPrimitives()[0]
  const indices = primitive.getIndices()
  const position = primitive.getAttribute('POSITION')
  const handleFaces = []
  const otherFaces = []
  for (let index = 0; index < indices.getCount(); index += 3) {
    const face = [index, index + 1, index + 2].map((i) => indices.getScalar(i))
    const touchesGripOpening = face.every((vertex) => {
      const [x, y, z] = position.getElement(vertex, [])
      return Math.abs(x) > 0.2 && Math.abs(y) < 0.06 && z > 0.04
    })
    const target = touchesGripOpening ? handleFaces : otherFaces
    target.push(...face)
  }
  const material = primitive.getMaterial().clone().setName('Handle opening')
  const grip = primitive.clone().setMaterial(material)
    .setIndices(indices.clone().setArray(new Uint16Array(handleFaces)))
  primitive.setIndices(indices.clone().setArray(new Uint16Array(otherFaces)))
  mesh.addPrimitive(grip)
}

function replaceNodeMaterial(doc, scene, replacements) {
  const reused = new Map()
  scene.traverse((node) => {
    const name = replacements[node.getName()]
    if (!name) return
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      if (!reused.has(name)) {
        const original = primitive.getMaterial()
        reused.set(name, original ? original.clone().setName(name) : doc.createMaterial(name))
      }
      primitive.setMaterial(reused.get(name))
    }
  })
}

const config = []
for (const { source, prep = {}, ...entry } of selection) {
  if (keys.length && !keys.includes(entry.key)) continue
  const doc = await io.read(resolve(raw, source))
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]
  removeAccessories(doc, scene, prep)
  if (prep.replaceNodeMaterial) replaceNodeMaterial(doc, scene, prep.replaceNodeMaterial)
  if (prep.microwaveDrawer) convertToDrawer(doc, scene)
  if (prep.countertop) closeCountertop(doc, scene, prep.countertop, prep.clearAboveCountertop)
  if (prep.pendantShade) rebuildPendantShade(doc, scene)
  if (prep.cookbookCover) await dressCookbook(doc, scene)
  if (prep.herbColor) await softenHerbColor(doc)
  if (prep.detailRatios) await simplifyTexturedParts(doc, prep.detailRatios)
  if (prep.trayHandles) isolateTrayHandles(doc)
  for (const material of doc.getRoot().listMaterials()) {
    material.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null)
    material.getExtension('KHR_materials_emissive_strength')?.dispose()
    if (prep.opaqueMaterials?.includes(material.getName())) {
      material.getExtension('KHR_materials_transmission')?.dispose()
      material.setAlphaMode('OPAQUE')
    }
  }
  await doc.transform(prune({ keepLeaves: false, keepSolidTextures: true }))
  const bounds = getBounds(scene)
  if (!bounds.min.every(Number.isFinite)) throw new Error('Empty source for ' + entry.key)
  const input = entry.key + '.glb'
  await io.write(resolve(work, input), doc)
  config.push({ ...entry, input })
}
await writeFile(resolve(work, 'selection.json'), JSON.stringify(config, null, 2) + '\n')
