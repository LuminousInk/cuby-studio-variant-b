import * as THREE from 'three'

const size = 96

/** A small, neutral lighting studio sharing the viewer's WebGL context. */
export class MaterialBalls {
  private readonly scene = new THREE.Scene()
  private readonly target = new THREE.WebGLRenderTarget(size, size, { samples: 4 })
  private readonly camera = new THREE.OrthographicCamera(-1.17, 1.17, 1.17, -1.17, 0.1, 10)
  private readonly standard = new THREE.MeshStandardMaterial()
  private readonly physical = new THREE.MeshPhysicalMaterial()
  private readonly ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.standard)
  private readonly environment: THREE.CanvasTexture
  private readonly pixels = new Uint8Array(size * size * 4)
  private readonly canvas = document.createElement('canvas')
  private readonly cache = new Map<string, string>()

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.canvas.width = this.canvas.height = size
    this.camera.position.set(0, 0.18, 4)
    this.camera.lookAt(0, 0, 0)
    const uv = this.ball.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.5, uv.getY(i) * 2.25)
    this.ball.rotation.y = -0.36
    const sky = document.createElement('canvas')
    sky.width = 128
    sky.height = 64
    const context = sky.getContext('2d')!
    const gradient = context.createLinearGradient(0, 0, 0, sky.height)
    gradient.addColorStop(0, '#c4ced6')
    gradient.addColorStop(0.55, '#8f99a1')
    gradient.addColorStop(1, '#414348')
    context.fillStyle = gradient
    context.fillRect(0, 0, sky.width, sky.height)
    context.fillStyle = '#fff7e9'
    context.fillRect(26, 13, 20, 19)
    context.fillStyle = '#e0ebf9'
    context.fillRect(82, 24, 15, 21)
    this.environment = new THREE.CanvasTexture(sky)
    this.environment.mapping = THREE.EquirectangularReflectionMapping
    this.environment.colorSpace = THREE.SRGBColorSpace
    this.scene.environment = this.environment
    const key = new THREE.DirectionalLight('#fff4e7', 2.35)
    key.position.set(-3, 4, 5)
    const rim = new THREE.DirectionalLight('#e6efff', 1.45)
    rim.position.set(2, 2, -3)
    this.scene.add(this.ball, key, rim)
  }

  get(value: string): string | undefined { return this.cache.get(value) }

  render(value: string, source: THREE.MeshStandardMaterial): string {
    const existing = this.cache.get(value)
    if (existing) return existing
    const renderer = this.renderer
    const target = renderer.getRenderTarget()
    const previousColor = renderer.getClearColor(new THREE.Color())
    const alpha = renderer.getClearAlpha()
    const previousAutoClear = renderer.autoClear
    const material = source instanceof THREE.MeshPhysicalMaterial ? this.physical.copy(source) : this.standard.copy(source)
    this.ball.material = material
    const previews = new Map<THREE.Texture, THREE.Texture>()
    const bitmap = (texture: THREE.Texture | null): THREE.Texture | null => {
      if (!texture) return null
      const source = texture.image
      if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement ||
        typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap)) return null
      const cached = previews.get(texture)
      if (cached) return cached
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 160
      canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
      const preview = texture.clone()
      preview.source = new THREE.TextureSource(canvas)
      preview.anisotropy = 1
      preview.needsUpdate = true
      previews.set(texture, preview)
      return preview
    }
    material.map = bitmap(source.map)
    material.normalMap = bitmap(source.normalMap)
    material.roughnessMap = bitmap(source.roughnessMap)
    material.aoMap = bitmap(source.aoMap)
    material.needsUpdate = true
    try {
      renderer.autoClear = true
      renderer.setClearColor(0x000000, 0)
      renderer.setRenderTarget(this.target)
      renderer.render(this.scene, this.camera)
      renderer.readRenderTargetPixels(this.target, 0, 0, size, size, this.pixels)
      const context = this.canvas.getContext('2d')!
      const image = context.createImageData(size, size)
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const src = ((size - 1 - y) * size + x) * 4
          const dest = (y * size + x) * 4
          const opacity = this.pixels[src + 3] / 255
          if (opacity > 0) {
            for (let c = 0; c < 3; c++) {
              const linear = this.pixels[src + c] / (255 * opacity)
              image.data[dest + c] = 255 * (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055)
            }
          }
          image.data[dest + 3] = this.pixels[src + 3]
        }
      }
      context.putImageData(image, 0, 0)
      const url = this.canvas.toDataURL()
      this.cache.set(value, url)
      return url
    } finally {
      renderer.setRenderTarget(target)
      renderer.setClearColor(previousColor, alpha)
      renderer.autoClear = previousAutoClear
      for (const texture of previews.values()) texture.dispose()
    }
  }

  dispose(): void {
    this.target.dispose()
    this.ball.geometry.dispose()
    this.standard.dispose()
    this.physical.dispose()
    this.environment.dispose()
  }
}
