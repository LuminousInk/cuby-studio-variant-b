import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { prepareGLTFTextures } from '../engine/gltfTextures'
import { tvScreenMaterial } from '../furniture/screens'

// Node has no CanvasImageSource, so make drawImage reject raw pixels as browsers do.
class TestCanvas {
  width = 0
  height = 0
  pixels?: Uint8ClampedArray

  getContext() {
    return {
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: ({ data }: { data: Uint8ClampedArray }) => { this.pixels = data },
      getImageData: () => ({ data: this.pixels!.slice() }),
      fillRect: () => {
        this.pixels = new Uint8ClampedArray(this.width * this.height * 4)
        for (let i = 0; i < this.pixels.length; i += 4) this.pixels.set([0, 255, 255, 255], i)
      },
      drawImage: (image: unknown) => {
        if (!(image instanceof TestCanvas)) throw new TypeError('Expected a drawable canvas')
        this.pixels = image.pixels?.slice()
      },
    }
  }

  toDataURL() { return 'data:image/png;base64,AA==' }
}

beforeEach(() => {
  vi.stubGlobal('HTMLCanvasElement', TestCanvas)
  vi.stubGlobal('document', { createElement: () => new TestCanvas() })
  vi.stubGlobal('FileReader', class {
    result = 'data:application/octet-stream;base64,AA=='
    onloadend?: () => void
    readAsDataURL() { queueMicrotask(() => this.onloadend?.()) }
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('exports the TV roughness map without changing the live material', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const material = tvScreenMaterial(new THREE.MeshStandardMaterial())
  const roughness = material.roughnessMap!
  const geometry = new THREE.PlaneGeometry()
  const liveMesh = new THREE.Mesh(geometry, material)
  const root = new THREE.Group().add(liveMesh.clone(), liveMesh.clone())
  const first = root.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>

  prepareGLTFTextures(root)

  const map = first.material.roughnessMap!
  expect(map.image).toBeInstanceOf(TestCanvas)
  expect((map.image as TestCanvas).pixels).toEqual(new Uint8ClampedArray((roughness.image as THREE.DataTexture['image']).data!))
  expect(map.flipY).toBe(roughness.flipY)
  expect(map.minFilter).toBe(roughness.minFilter)
  expect((root.children[1] as THREE.Mesh).material).toBe(first.material)
  expect(liveMesh.material).toBe(material)
  expect(liveMesh.material.roughnessMap).toBe(roughness)
  expect(roughness).toBeInstanceOf(THREE.DataTexture)
  await expect(new GLTFExporter().parseAsync(root)).resolves.toMatchObject({
    materials: [{ name: 'TV screen', pbrMetallicRoughness: { metallicRoughnessTexture: { index: 0 } } }],
    textures: [{ source: 0 }],
  })
})

it('converts ImageData-backed maps and reuses their replacement across slots', () => {
  const image = { width: 1, height: 1, data: new Uint8ClampedArray([11, 22, 33, 255]) }
  const map = new THREE.Texture(image as ImageData)
  const drawable = new THREE.Texture(new TestCanvas() as unknown as HTMLCanvasElement)
  const original = new THREE.MeshStandardMaterial({ roughnessMap: map, metalnessMap: map, map: drawable })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), [original])
  prepareGLTFTextures(mesh)
  const [material] = mesh.material
  expect(material.map).toBe(drawable)
  expect(material.roughnessMap!.image).toBeInstanceOf(TestCanvas)
  expect(material.roughnessMap).toBe(material.metalnessMap)
  expect(map.image).toBe(image)
})

it('reports the mesh, material and slot for an unsupported texture source', () => {
  const map = new THREE.Texture()
  const material = new THREE.MeshStandardMaterial({ name: 'Test finish', normalMap: map })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material)
  mesh.name = 'Test mesh'
  expect(() => prepareGLTFTextures(mesh)).toThrow('Cannot export Test mesh / Test finish.normalMap: Texture with no image')
})
