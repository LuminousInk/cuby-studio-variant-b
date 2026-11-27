import * as THREE from 'three'
import {
  Effect, Pass,
  BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, RenderPass, SMAAEffect, SMAAPreset,
  ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing'
import { AerialPerspectiveEffect } from '@takram/three-atmosphere'
import { N8AOPostPass } from 'n8ao'
import { InteriorReflections } from './reflections'
import type { Quality } from './quality'

/** Keep the atmospheric lookup on the terrain beyond the house. */
class TerrainAerialPerspective extends AerialPerspectiveEffect {
  constructor(camera: THREE.PerspectiveCamera) {
    super(camera, { correctGeometricError: false, moon: false })
    this.setFragmentShader(this.getFragmentShader().replace(
      'depth = reverseLogDepth(depth, cameraNear, cameraFar);',
      `depth = reverseLogDepth(depth, cameraNear, cameraFar);
        float viewDistance = -getViewZ(depth);
        if (viewDistance < 30.0) {
          outputColor = inputColor;
          return;
        }`,
    ).replace(
      'outputColor = vec4(radiance, inputColor.a);',
      'outputColor = vec4(mix(inputColor.rgb, radiance, smoothstep(30.0, 85.0, viewDistance)), inputColor.a);',
    ))
  }
}

/** linear exposure before tone mapping (the tone mapping effect ignores renderer.toneMappingExposure) */
class ExposureEffect extends Effect {
  constructor() {
    super('Exposure', `uniform float exposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb * exposure, inputColor.a); }`,
    { uniforms: new Map([['exposure', new THREE.Uniform(1)]]) })
  }
  get exposure(): number { return (this.uniforms.get('exposure') as THREE.Uniform<number>).value }
  set exposure(v: number) { (this.uniforms.get('exposure') as THREE.Uniform<number>).value = v }
}

/**
 * Progressive accumulation for a still camera — the idea behind three.js' TAARenderPass and threepipe's
 * ProgressivePlugin, folded into this pipeline: while the view holds still the engine jitters the projection by a
 * sub-pixel Halton offset every frame and this pass averages the finished frames, so edges, thin mullions, shadow
 * and AO noise resolve to a clean supersampled image within half a second. A floor on the blend weight keeps it an
 * exponential average, so anything that changes in the scene without the camera moving still shows up within ~20
 * frames instead of freezing.
 */
class AccumulatePass extends Pass {
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private blend: THREE.ShaderMaterial
  private copy: THREE.ShaderMaterial
  /** frames accumulated since the last reset */
  n = 0
  constructor() {
    super('AccumulatePass')
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.a = new THREE.WebGLRenderTarget(1, 1, opts)
    this.b = new THREE.WebGLRenderTarget(1, 1, opts)
    const vertexShader = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }'
    this.blend = new THREE.ShaderMaterial({
      uniforms: { tNew: { value: null }, tOld: { value: null }, w: { value: 1 } },
      vertexShader,
      fragmentShader: 'uniform sampler2D tNew; uniform sampler2D tOld; uniform float w; varying vec2 vUv; void main() { gl_FragColor = mix(texture2D(tOld, vUv), texture2D(tNew, vUv), w); }',
      depthTest: false, depthWrite: false,
    })
    this.copy = new THREE.ShaderMaterial({
      uniforms: { tAcc: { value: null } },
      vertexShader,
      fragmentShader: 'uniform sampler2D tAcc; varying vec2 vUv;\nvoid main() {\n  gl_FragColor = vec4(texture2D(tAcc, vUv).rgb, 1.0);\n  #include <colorspace_fragment>\n}',
      depthTest: false, depthWrite: false,
    })
    this.fullscreenMaterial = this.blend
  }
  reset(): void { this.n = 0 }
  override setSize(w: number, h: number): void { this.a.setSize(w, h); this.b.setSize(w, h); this.n = 0 }
  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget | null, outputBuffer: THREE.WebGLRenderTarget | null): void {
    if (!inputBuffer) return
    this.blend.uniforms.tNew.value = inputBuffer.texture
    this.blend.uniforms.tOld.value = this.a.texture
    this.blend.uniforms.w.value = this.n === 0 ? 1 : Math.max(1 / (this.n + 1), 1 / 20)
    this.fullscreenMaterial = this.blend
    renderer.setRenderTarget(this.b)
    renderer.render(this.scene, this.camera)
    const t = this.a; this.a = this.b; this.b = t
    this.n++
    this.copy.uniforms.tAcc.value = this.a.texture
    this.fullscreenMaterial = this.copy
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer)
    renderer.render(this.scene, this.camera)
  }
  override dispose(): void { this.a.dispose(); this.b.dispose(); this.blend.dispose(); this.copy.dispose(); super.dispose() }
}

export class Post {
  readonly exposure = new ExposureEffect()
  readonly aerial: AerialPerspectiveEffect | null
  composer: EffectComposer
  ao: N8AOPostPass | null = null
  readonly reflections: InteriorReflections | null
  private readonly vignette: VignetteEffect
  private indoors = false
  bloom: BloomEffect
  tone: ToneMappingEffect
  grade: BrightnessContrastEffect
  sat: HueSaturationEffect
  /** still-camera accumulation (null on the low tier or with ?acc=0) */
  accum: AccumulatePass | null = null
  private renderPass: RenderPass
  private effectPass: EffectPass

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, q: Quality) {
    // hardware MSAA where the GPU allows it (cheap on tiled mobile GPUs, crisper than post-process AA)
    const samples = Math.min(q.msaa, renderer.capabilities.maxSamples)
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: samples })
    this.renderPass = new RenderPass(scene, camera)
    this.composer.addPass(this.renderPass)
    if (q.ao) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2())
      const ao = new N8AOPostPass(scene, camera, size.x, size.y)
      ao.configuration.aoRadius = 1.1
      ao.configuration.distanceFalloff = 0.9
      ao.configuration.intensity = 2.2
      ao.configuration.halfRes = q.aoHalfRes
      ao.configuration.gammaCorrection = false
      ao.configuration.color = new THREE.Color(0, 0, 0)
      ao.setQualityMode(q.aoQuality)
      this.ao = ao
      this.composer.addPass(ao)
    }
    const query = new URLSearchParams(location.search)
    this.reflections = q.tier === 'high' && query.get('ssr') !== '0' ? new InteriorReflections(camera) : null
    if (this.reflections) this.composer.addPass(this.reflections)
    // Keep a small highlight glow on phones without the full eight-level blur pyramid.
    const bloomLevels = { low: 3, medium: 4, high: 8 }[q.tier]
    this.bloom = new BloomEffect({ luminanceThreshold: 1.6, luminanceSmoothing: 0.3, intensity: 0.28, mipmapBlur: true, radius: 0.7, levels: bloomLevels })
    const tm = query.get('tm')
    const mode = tm === 'aces' ? ToneMappingMode.ACES_FILMIC : tm === 'neutral' ? ToneMappingMode.NEUTRAL : ToneMappingMode.AGX
    this.tone = new ToneMappingEffect({ mode })
    this.grade = new BrightnessContrastEffect({ brightness: 0.0, contrast: 0.07 })
    this.sat = new HueSaturationEffect({ saturation: 0.08 })
    this.vignette = new VignetteEffect({ darkness: 0.38, offset: 0.32 })
    this.aerial = q.aerialPerspective ? new TerrainAerialPerspective(camera) : null
    const effects: Effect[] = [this.exposure, this.bloom, this.tone, this.grade, this.sat, this.vignette]
    if (q.smaa && samples === 0) effects.push(new SMAAEffect({ preset: SMAAPreset.HIGH }))
    if (this.aerial) effects.unshift(this.aerial)
    this.effectPass = new EffectPass(camera, ...effects)
    this.composer.addPass(this.effectPass)
    if (samples > 0 && query.get('acc') !== '0') {
      this.accum = new AccumulatePass()
      this.composer.addPass(this.accum)
    }
  }

  setCamera(camera: THREE.PerspectiveCamera): void {
    this.renderPass.mainCamera = camera
    this.effectPass.mainCamera = camera
    this.reflections?.setCamera(camera)
    if (this.ao) (this.ao as unknown as { camera: THREE.Camera }).camera = camera
  }

  setInterior(active: boolean, daylightContrast: number): void {
    this.grade.contrast = (active ? 0.05 : 0.07) * daylightContrast
    if (active === this.indoors) return
    this.indoors = active
    if (this.reflections) this.reflections.enabled = active
    if (this.ao) {
      this.ao.configuration.aoRadius = active ? 0.48 : 1.1
      this.ao.configuration.distanceFalloff = active ? 0.55 : 0.9
      this.ao.configuration.intensity = active ? 3.0 : 2.2
      this.ao.configuration.denoiseRadius = active ? 5 : 12
    }
    this.vignette.darkness = active ? 0.18 : 0.38
    this.accum?.reset()
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false)
  }

  render(dt: number): void {
    this.composer.render(dt)
  }

  dispose(): void { this.composer.dispose() }
}
