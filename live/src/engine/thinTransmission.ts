import * as THREE from 'three'

/** On phones, thin furniture surfaces sample a copy of the already-lit opaque
 * framebuffer. Use the same transmission shader and mip filtering as Three. */
export class ThinTransmission {
  private readonly variants = new Map<THREE.MeshPhysicalMaterial, THREE.MeshPhysicalMaterial>()
  private readonly original = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  private readonly size = new THREE.Uniform(new THREE.Vector2())
  private readonly opaque = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.LinearSRGBColorSpace,
  })
  private copied = false

  apply(root: THREE.Object3D | null, renderer: THREE.WebGLRenderer): void {
    this.copied = false
    root?.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const source = mesh.material
      if (Array.isArray(source)) {
        const materials = source.map((material) => this.variant(material))
        if (materials.every((material, i) => material === source[i])) return
        mesh.material = materials
      } else {
        const material = this.variant(source)
        if (material === source) return
        mesh.material = material
      }
      this.original.set(mesh, source)
    })
    if (!this.original.size) return
    renderer.setTransparentSort((a, b) => {
      const transmission = Number(!!b.material.userData.opaqueSceneCopy) - Number(!!a.material.userData.opaqueSceneCopy)
      return transmission || a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || b.z - a.z || a.id - b.id
    })
  }

  private variant(source: THREE.Material): THREE.Material {
    if (!(source instanceof THREE.MeshPhysicalMaterial) || source.transmission <= 0
      || source.thickness > 0 || source.dispersion > 0 || source.transmissionMap) return source
    let variant = this.variants.get(source)
    if (!variant) {
      variant = source.clone()
      variant.transmission = 0
      variant.transparent = true
      variant.forceSinglePass = true
      if (!source.transparent) variant.blending = THREE.NoBlending
      variant.defines = { ...variant.defines, USE_TRANSMISSION: '' }
      variant.userData.opaqueSceneCopy = true
      variant.onBeforeRender = (renderer, scene, camera, geometry, object, group) => {
        source.onBeforeRender(renderer, scene, camera, geometry, object, group)
        if (!this.copied) this.copyOpaque(renderer)
      }
      variant.onBeforeCompile = (shader, renderer) => {
        source.onBeforeCompile(shader, renderer)
        shader.uniforms.transmission = new THREE.Uniform(source.transmission)
        shader.uniforms.thickness = new THREE.Uniform(source.thickness)
        shader.uniforms.attenuationColor = new THREE.Uniform(source.attenuationColor)
        shader.uniforms.attenuationDistance = new THREE.Uniform(source.attenuationDistance)
        shader.uniforms.transmissionSamplerMap = new THREE.Uniform(this.opaque.texture)
        shader.uniforms.transmissionSamplerSize = this.size
      }
      variant.customProgramCacheKey = () => source.customProgramCacheKey() + ':opaque-scene-copy'
      this.variants.set(source, variant)
    }
    // Room probes and palette edits can update the original between frames.
    variant.envMap = source.envMap
    variant.envMapIntensity = source.envMapIntensity
    variant.color.copy(source.color)
    variant.opacity = source.opacity
    return variant
  }

  private copyOpaque(renderer: THREE.WebGLRenderer): void {
    const source = renderer.getRenderTarget()
    if (!source) return
    const { width, height } = source
    const gl = renderer.getContext() as WebGL2RenderingContext
    // Read the same framebuffer Three selected for the composer. The blit
    // resolves MSAA into the single-sample texture at full resolution.
    const buffers = renderer.properties.get(source) as {
      __webglFramebuffer: WebGLFramebuffer
      __webglMultisampledFramebuffer?: WebGLFramebuffer
    }
    const draw = buffers.__webglMultisampledFramebuffer ?? buffers.__webglFramebuffer
    const state = renderer.state
    this.opaque.setSize(width, height)
    this.size.value.set(width, height)
    renderer.initRenderTarget(this.opaque)
    const { __webglFramebuffer: destination } = renderer.properties.get(this.opaque) as { __webglFramebuffer: WebGLFramebuffer }
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, draw)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, destination)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw)
    const { __webglTexture: texture } = renderer.properties.get(this.opaque.texture) as { __webglTexture: WebGLTexture }
    state.bindTexture(gl.TEXTURE_2D, texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    state.unbindTexture()
    this.copied = true
  }

  restore(renderer: THREE.WebGLRenderer): void {
    if (!this.original.size) return
    renderer.setTransparentSort(null)
    for (const [mesh, material] of this.original) mesh.material = material
    this.original.clear()
  }

  clear(): void {
    for (const material of this.variants.values()) material.dispose()
    this.variants.clear()
    this.opaque.dispose()
  }
}
