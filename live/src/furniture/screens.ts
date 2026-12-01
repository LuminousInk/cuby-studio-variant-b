import * as THREE from 'three'

const screens = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>()
let vignette: THREE.DataTexture | undefined

/** Neutral smoked glass with a softer reflection at the edges of the panel. */
export function tvScreenMaterial(owner: THREE.Material): THREE.MeshStandardMaterial {
  let material = screens.get(owner)
  if (!material) {
    if (!vignette) {
      const width = 32, height = 16
      const data = new Uint8Array(width * height * 4)
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const u = (x + 0.5) / width * 2 - 1, v = (y + 0.5) / height * 2 - 1
        const edge = THREE.MathUtils.smoothstep(u * u + v * v, 0.2, 1.7)
        const offset = (y * width + x) * 4
        data[offset] = data[offset + 1] = data[offset + 2] = Math.round(255 * (0.34 + edge * 0.50))
        data[offset + 3] = 255
      }
      vignette = new THREE.DataTexture(data, width, height)
      vignette.magFilter = vignette.minFilter = THREE.LinearFilter
      vignette.needsUpdate = true
    }
    material = new THREE.MeshStandardMaterial({
      name: 'TV screen', color: '#111518', metalness: 0.28, roughness: 0.37,
      roughnessMap: vignette, envMapIntensity: 0.4,
    })
    screens.set(owner, material)
  }
  return material
}

/** The packed television has no UVs on its untextured glass mesh. */
export function mapPackedScreen(geometry: THREE.BufferGeometry): void {
  if (geometry.hasAttribute('uv')) return
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox!
  const pos = geometry.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  const w = bounds.max.x - bounds.min.x, h = bounds.max.y - bounds.min.y
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - bounds.min.x) / w
    uv[i * 2 + 1] = (pos.getY(i) - bounds.min.y) / h
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}
