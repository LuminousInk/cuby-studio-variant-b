import * as THREE from 'three'

/** Blend the prefiltered mip levels of two same-sized scene-linear cubemaps. */
export class EnvironmentFade {
  readonly target: THREE.WebGLCubeRenderTarget
  private readonly camera: THREE.CubeCamera
  private readonly geometry = new THREE.BoxGeometry(2, 2, 2)
  private readonly material: THREE.ShaderMaterial
  private readonly box: THREE.Mesh
  private seconds = 0

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly previous: THREE.WebGLCubeRenderTarget,
    next: THREE.WebGLCubeRenderTarget) {
    this.target = new THREE.WebGLCubeRenderTarget(next.width, {
      type: next.texture.type, colorSpace: THREE.LinearSRGBColorSpace, minFilter: next.texture.minFilter,
      generateMipmaps: false, depthBuffer: false,
    })
    this.target.texture.mipmaps = next.texture.mipmaps.slice()
    this.target.texture.isPMREMTexture = next.texture.isPMREMTexture
    this.target.texture.userData = { ...next.texture.userData }
    this.camera = new THREE.CubeCamera(0.01, 10, this.target)
    this.material = new THREE.ShaderMaterial({
      uniforms: { previous: { value: previous.texture }, next: { value: next.texture }, amount: { value: 0 }, lod: { value: 0 } },
      vertexShader: THREE.ShaderChunk.cube_vert,
      fragmentShader: `
        varying vec3 vWorldDirection;
        uniform samplerCube previous, next;
        uniform float amount, lod;
        void main() {
          vec3 direction = normalize(vWorldDirection);
          gl_FragColor = mix(textureLod(previous, direction, lod), textureLod(next, direction, lod), amount);
        }`,
      depthTest: false, depthWrite: false, toneMapped: false, side: THREE.BackSide,
    })
    this.box = new THREE.Mesh(this.geometry, this.material)
    this.box.frustumCulled = false
    this.step(0)
  }

  /** False when the caller can use the final atlas directly. */
  step(dt: number): boolean {
    this.seconds += dt
    if (this.seconds >= 0.24) return false
    this.material.uniforms.amount.value = THREE.MathUtils.smoothstep(this.seconds, 0, 0.24)
    for (const [lod] of this.target.texture.mipmaps.entries()) {
      const size = this.target.width >> lod
      this.material.uniforms.lod.value = lod
      this.camera.activeMipmapLevel = lod
      this.target.viewport.set(0, 0, size, size)
      this.camera.update(this.renderer, this.box)
    }
    this.target.viewport.set(0, 0, this.target.width, this.target.height)
    return true
  }

  dispose(): void {
    this.previous.dispose()
    this.target.dispose()
    this.material.dispose()
    this.geometry.dispose()
  }
}
