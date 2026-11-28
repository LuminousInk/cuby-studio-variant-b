import * as THREE from 'three'
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import type { ImportedObj } from '../model/spec'

export function objTexturePaths(source: string): string[] {
  const library = new MTLLoader().parse(source, '')
  return Object.values(library.materialsInfo).flatMap((material) => Object.entries(material)
    .filter(([key]) => key.startsWith('map_') || ['bump', 'norm', 'disp'].includes(key))
    .map(([, value]) => library.getTextureParams(String(value), {}).url))
}

async function decodeImage({ mime, base64 }: { mime: string; base64: string }): Promise<HTMLImageElement | undefined> {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } catch {
    return undefined
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function loadImportedObj(model: ImportedObj, rotation?: number[], mirrored?: boolean): Promise<THREE.Group | null> {
  const libraries = await Promise.all(model.materials.map(async ({ source, images }) => {
    const library = new MTLLoader().parse(source, '')
    const decoded = new Map(await Promise.all(Object.entries(images).map(async ([path, entry]) => [path, await decodeImage(entry)] as const)))
    for (const material of Object.values(library.materialsInfo)) {
      for (const [key, value] of Object.entries(material)) {
        if ((key.startsWith('map_') || ['bump', 'norm', 'disp'].includes(key)) &&
            !decoded.get(library.getTextureParams(String(value), {}).url)) Reflect.deleteProperty(material, key)
      }
    }
    // Resolve only images supplied by the archive. OBJ/MTL parsing never issues a network request.
    library.loadTexture = (url) => {
      const image = decoded.get(url)
      const texture = new THREE.Texture(image)
      texture.needsUpdate = !!image
      return texture
    }
    return library
  }))
  const materialFactory = new MTLLoader().parse('', '')
  materialFactory.create = (name: string) => {
    const library = libraries.find((entry) => Object.hasOwn(entry.materialsInfo, name))
    return library?.create(name) ?? new THREE.MeshPhongMaterial({ color: '#d2cbc0' })
  }
  const object = new OBJLoader().setMaterials(materialFactory).parse(model.source)
  const matrix = new THREE.Matrix4()
  if (rotation) {
    const [a, b, c, d, e, f, g, h, i] = rotation
    matrix.set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1)
  }
  if (mirrored) matrix.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1))
  const reverse = matrix.determinant() < 0
  for (const child of [...object.children]) {
    if (!(child instanceof THREE.Mesh)) { object.remove(child); continue }
    const geometry = child.geometry
    const positions = geometry.getAttribute('position')
    if (!positions.count || !positions.array.every(Number.isFinite)) {
      object.remove(child)
      geometry.dispose()
      continue
    }
    geometry.applyMatrix4(matrix)
    if (reverse) {
      const count = geometry.getAttribute('position').count
      geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i + [0, 1, -1][i % 3]), 1))
    }
    child.userData.ownsBatchGeometry = true
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      material.userData.ownsImportedTextures = true
    }
    child.castShadow = child.receiveShadow = true
  }
  return object.children.length ? object : null
}
