import * as THREE from 'three'

// Maps GLTFExporter reads, including its built-in material extensions.
const mapSlots = [
  'map', 'metalnessMap', 'roughnessMap', 'normalMap', 'aoMap', 'emissiveMap', 'bumpMap',
  'clearcoatMap', 'clearcoatRoughnessMap', 'clearcoatNormalMap', 'iridescenceMap', 'iridescenceThicknessMap',
  'transmissionMap', 'thicknessMap', 'specularIntensityMap', 'specularColorMap',
  'sheenRoughnessMap', 'sheenColorMap', 'anisotropyMap',
] as const

type ExportMaterial = THREE.Material & Partial<Record<(typeof mapSlots)[number], THREE.Texture | null>>

function isDrawable(image: unknown): boolean {
  return (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement)
    || (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement)
    || (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap)
    || (typeof OffscreenCanvas !== 'undefined' && image instanceof OffscreenCanvas)
}

function drawableTexture(texture: THREE.Texture, location: string): THREE.Texture {
  const image = texture.image
  if (isDrawable(image)) return texture

  // The exporter merges metal/roughness and adjusts normal channels with drawImage.
  // Give it a canvas with the original pixels, leaving UVs and orientation on the texture.
  const { data, width, height } = (image ?? {}) as { data?: unknown; width?: number; height?: number }
  if (texture.format !== THREE.RGBAFormat || texture.type !== THREE.UnsignedByteType
    || !(data instanceof Uint8Array || data instanceof Uint8ClampedArray)
    || typeof width !== 'number' || typeof height !== 'number'
    || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0
    || data.length !== width * height * 4) {
    const type = texture instanceof THREE.DataTexture ? 'DataTexture' : texture.constructor.name
    throw new Error(`Cannot export ${location}: ${type} with ${image?.constructor?.name ?? 'no image'}${data ? ` (${data.constructor.name})` : ''}`)
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error(`Cannot create canvas for ${location}`)
  const pixels = context.createImageData(width, height)
  pixels.data.set(data)
  context.putImageData(pixels, 0, 0)

  const copy = new THREE.CanvasTexture(canvas, undefined, texture.wrapS, texture.wrapT,
    texture.magFilter, texture.minFilter, texture.format, texture.type, texture.anisotropy)
  copy.mapping = texture.mapping
  copy.name = texture.name
  copy.channel = texture.channel
  copy.flipY = texture.flipY
  copy.colorSpace = texture.colorSpace
  copy.offset.copy(texture.offset)
  copy.repeat.copy(texture.repeat)
  copy.rotation = texture.rotation
  copy.userData = { ...texture.userData }
  return copy
}

/** Replace texture-backed materials only on the cloned graph passed to GLTFExporter. */
export function prepareGLTFTextures(root: THREE.Object3D): void {
  const textures = new Map<THREE.Texture, THREE.Texture>()
  const materials = new Map<ExportMaterial, ExportMaterial>()

  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.material) return
    const prepare = (source: ExportMaterial): ExportMaterial => {
      const cached = materials.get(source)
      if (cached) return cached
      if (source instanceof THREE.ShaderMaterial) return source

      let material = source
      for (const slot of mapSlots) {
        const texture = source[slot]
        if (!texture) continue
        let copy = textures.get(texture)
        if (!copy) {
          const location = `${object.name || object.uuid} / ${source.name || source.type}.${slot}`
          copy = drawableTexture(texture, location)
          textures.set(texture, copy)
        }
        if (copy === texture) continue
        if (material === source) material = source.clone()
        material[slot] = copy
      }
      materials.set(source, material)
      return material
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(prepare) : prepare(mesh.material)
  })
}
