import * as THREE from 'three'
import {
  AdaptiveLuminanceMaterial, AdaptiveLuminancePass, BloomEffect, Effect, EffectComposer, EffectPass, FXAAEffect,
  LuminanceMaterial, LuminancePass, LUT3DEffect, Pass, RenderPass, SMAAEffect, SMAAPreset,
  ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing'
import { GodraysPass, GodraysUpsampleQuality } from 'three-good-godrays'
import { AerialPerspectiveEffect } from '@takram/three-atmosphere'
import { N8AOPostPass } from 'n8ao'
import { createLookLut, LOOKS, type Look } from './looks'
import { InteriorReflections } from './reflections'
import type { Quality } from './quality'
import type { PerformanceReport } from './performanceReport'
import { SkyWeather, weatherGLSL } from './weather'
import { VolumetricClouds } from './volumetricClouds'

const NEUTRAL_SHAFT_COLOR = new THREE.Color(1, 1, 1)
const SHAFT_OPTIONS = {
  distanceAttenuation: 2, gammaCorrection: false, resolutionScale: 0.33,
  upsampleQuality: GodraysUpsampleQuality.LOW,
  adaptiveSteps: { stepSize: 0.85, minSteps: 12, maxSteps: 32 },
}
const AO_HALF_RES_PIXELS = 2_100_000

/** Keep the same effect shader when still accumulation takes over antialiasing. */
class DesktopSMAA extends SMAAEffect {
  readonly active = new THREE.Uniform(true)

  constructor(preset: SMAAPreset) {
    super({ preset })
    this.uniforms.set('smaaActive', this.active)
    this.setFragmentShader('uniform bool smaaActive;\n' + this.getFragmentShader().replace(
      /void mainImage[^{]+\{/,
      '$& if (!smaaActive) { outputColor = inputColor; return; }',
    ))
  }

  override update(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, dt?: number): void {
    if (this.active.value) super.update(renderer, input, dt)
  }
}

class NightVisionEffect extends Effect {
  readonly strength: THREE.Uniform<number>

  constructor() {
    const strength = new THREE.Uniform(0)
    super('NightVision', `
      uniform float strength;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        if (strength > 0.0) {
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float weight = strength * (1.0 - smoothstep(0.05, 0.4, lum));
          c = mix(c, lum * vec3(0.78, 0.88, 1.0), weight);
        }
        outputColor = vec4(c, inputColor.a);
      }`, { uniforms: new Map([['strength', strength]]) })
    this.strength = strength
  }
}

/** Keep the atmospheric lookup on the terrain beyond the house. */
class TerrainAerialPerspective extends AerialPerspectiveEffect {
  readonly weatherVisible = new THREE.Uniform(1)
  readonly atmosphereEnabled = new THREE.Uniform(1)

  constructor(camera: THREE.PerspectiveCamera, weather: SkyWeather) {
    super(camera, { correctGeometricError: false, moon: false })
    const uniforms = this.uniforms as Map<string, THREE.Uniform>
    for (const [key, uniform] of Object.entries(weather.uniforms)) uniforms.set(key, uniform)
    uniforms.set('weatherVisible', this.weatherVisible)
    uniforms.set('atmosphereEnabled', this.atmosphereEnabled)
    this.setFragmentShader(this.getFragmentShader().replace('void mainImage(', `
      ${weatherGLSL}
      uniform float weatherVisible, atmosphereEnabled;
      void mainImage(`,
    ).replace(
      '  vec3 rayDirection =',
      '  if (atmosphereEnabled == 0.0) { outputColor = inputColor; return; }\n  vec3 rayDirection =',
    ).replace(
      `vec4 overlay = texture(overlayBuffer, uv);
  if (overlay.a == 1.0) {
    outputColor = overlay;
    return;
  }`,
      'vec4 overlay = texture(overlayBuffer, uv) * (0.38 * weatherFair);',
    ).replace(
      '    #endif // HAS_OVERLAY\n    return;',
      `    #endif // HAS_OVERLAY
      if (weatherVisible > 0.0 && weatherMarine > 0.0) {
        outputColor.rgb = marineClouds(outputColor.rgb, inverseViewMatrix[3].xyz, weatherToWorld * rayDirection, 45000.0);
      }
      return;`,
    ).replace(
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
    ).replace(
      '  #endif // HAS_OVERLAY\n}',
      `  #endif // HAS_OVERLAY
      if (weatherVisible > 0.0 && weatherMarine > 0.0) {
        vec3 eye = inverseViewMatrix[3].xyz;
        outputColor.rgb = marineClouds(outputColor.rgb, eye, weatherToWorld * rayDirection, length(worldPosition - eye));
      }
    }`,
    ))
  }
}

/** Bounded auto exposure using the adaptive Reinhard meter upstream of tone mapping. */
class ExposureEffect extends Effect {
  private readonly luminance: LuminancePass | null = null
  private readonly adapted: AdaptiveLuminancePass | null = null
  private snap = false

  constructor(meter: boolean) {
    super('Exposure', `uniform float exposure;
      uniform float exteriorHighlights;
      uniform float exteriorWarmth;
      uniform float interiorShoulder;
      #ifdef METER
      uniform highp sampler2D meterTexture;
      uniform float metering;
      uniform float interiorMeter;
      #endif
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float gain = exposure;
        #ifdef METER
        float sceneLuminance = unpackRGBAToDepth(texture2D(meterTexture, vec2(0.5)));
        float correction = clamp(pow(0.20 / max(sceneLuminance, 0.02), 0.32), 0.78, 1.29);
        if (interiorMeter > 0.5) {
          float roomLuminance = exp2(sceneLuminance * 8.0 - 8.0);
          correction = clamp(pow(0.18 / max(roomLuminance, 0.025), 0.48), 0.72, 1.65);
        }
        gain *= mix(1.0, correction, metering);
        #endif
        vec3 exposed = inputColor.rgb * gain;
        if (exteriorHighlights > 0.0) {
          // Separate the warm sunlit surfaces from the cooler sky-lit shadows
          // as the sun drops. Protect the shadow toe from this contrast shaping.
          float luminance = dot(exposed, vec3(0.2126, 0.7152, 0.0722));
          float sunlight = smoothstep(0.10, 0.58, luminance);
          vec3 balance = mix(vec3(0.82, 0.92, 1.10), vec3(1.10, 1.025, 0.85), sunlight);
          exposed *= mix(vec3(1.0), balance, exteriorWarmth);
          float peak = max(exposed.r, max(exposed.g, exposed.b));
          // Leave the middle of the curve alone and feed AgX a softer shoulder
          // for sunlit white siding, clouds and glass.
          float shoulder = max(0.0, peak - 0.78);
          float rolloff = 1.0 / (1.0 + 0.23 * shoulder);
          float openShadows = 0.09 * (1.0 - smoothstep(0.025, 0.19, peak));
          exposed *= mix(1.0, rolloff + openShadows, exteriorHighlights);
        }
        if (interiorShoulder > 0.0) {
          float peak = max(exposed.r, max(exposed.g, exposed.b));
          float excess = max(0.0, peak - 1.86);
          float shoulder = 1.86 + log(1.0 + 0.61 * excess) / 0.61;
          exposed *= mix(1.0, shoulder / max(peak, 1.86), interiorShoulder);
        }
        outputColor = vec4(exposed, inputColor.a);
      }`, { uniforms: new Map<string, THREE.Uniform>([
        ['exposure', new THREE.Uniform(1)], ['exteriorHighlights', new THREE.Uniform(0)], ['exteriorWarmth', new THREE.Uniform(0)],
        ['interiorShoulder', new THREE.Uniform(0)],
      ]) })
    if (meter) {
      // The 8-bit input clips the sun disc before averaging, so a bright window can't dominate exposure.
      const size = 64
      const target = new THREE.WebGLRenderTarget(size, size, {
        minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
      })
      target.texture.name = 'Exposure.Meter'
      this.luminance = new LuminancePass({ renderTarget: target, resolutionX: size, resolutionY: size })
      const material = this.luminance.fullscreenMaterial as LuminanceMaterial
      const interior = new THREE.Uniform(0)
      material.uniforms.interiorMeter = interior
      material.fragmentShader = 'uniform float interiorMeter;\n' + material.fragmentShader.replace(
        'gl_FragColor=vec4(l*mask);',
        // Filter highlights out of the log average. The green mip channel holds the remaining sample weight.
        `if (interiorMeter > 0.5) {
          vec2 fromCenter = (vUv - 0.5) * vec2(2.0, 1.6);
          float centerWeight = mix(1.0, 0.28, smoothstep(0.18, 1.0, length(fromCenter)));
          float weight = centerWeight * (1.0 - smoothstep(0.45, 0.8, l));
          float logLuminance = (log2(max(l, 0.016)) + 8.0) / 8.0;
          gl_FragColor = vec4(logLuminance * weight, weight, 0.0, 1.0);
        } else gl_FragColor = vec4(l * mask, 1.0, 0.0, 1.0);`,
      )
      this.adapted = new AdaptiveLuminancePass(target.texture, { minLuminance: 0.02, adaptationRate: 2.5 })
      const adaptation = this.adapted.fullscreenMaterial as AdaptiveLuminanceMaterial
      adaptation.mipLevel1x1 = Math.log2(size)
      adaptation.uniforms.interiorMeter = interior
      adaptation.fragmentShader = 'uniform float interiorMeter;\n' + adaptation.fragmentShader
        .replaceAll(/float l1=(texture(?:2DLodEXT|Lod)\(luminanceBuffer1,vUv,MIP_LEVEL_1X1\))\.r;/g, 'vec2 sampleRG=$1.rg;')
        .replace('l0=max(minLuminance,l0);', `float l1 = sampleRG.r;
          if (interiorMeter > 0.5) l1 = sampleRG.g > 0.01 ? sampleRG.r / sampleRG.g : 0.69;
          l0=max(minLuminance,l0);`)
      this.defines.set('METER', '1')
      this.uniforms.set('meterTexture', new THREE.Uniform(this.adapted.texture))
      this.uniforms.set('metering', new THREE.Uniform(1))
      this.uniforms.set('interiorMeter', interior)
    }
  }

  set exposure(v: number) { this.uniforms.get('exposure')!.value = v }
  set exteriorHighlights(v: number) { this.uniforms.get('exteriorHighlights')!.value = v }
  set exteriorWarmth(v: number) { this.uniforms.get('exteriorWarmth')!.value = v }
  set interior(v: boolean) {
    const uniform = this.uniforms.get('interiorMeter')
    if (uniform && uniform.value !== Number(v)) { uniform.value = Number(v); this.settle() }
  }
  set metering(v: number) {
    const uniform = this.uniforms.get('metering')
    if (uniform) uniform.value = v
  }

  settle(): void { this.snap = true }

  override update(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, dt: number): void {
    if (!this.uniforms.get('metering')?.value) return
    this.luminance?.render(renderer, input, null)
    this.adapted?.render(renderer, null, null, this.snap ? 10 : dt)
    this.snap = false
  }
}

/**
 * Progressive accumulation for a still camera — the idea behind three.js' TAARenderPass and threepipe's
 * ProgressivePlugin, folded into this pipeline: while the view holds still the engine jitters the projection by a
 * sub-pixel Halton offset every frame and this pass averages the finished frames, so edges, thin mullions, shadow
 * and AO noise resolve to a clean supersampled image within half a second. A floor on the blend weight keeps it an
 * exponential average, so anything that changes in the scene without the camera moving still shows up within ~20
 * frames instead of freezing.
 */
/*! @license Five-tap sharpen-only FidelityFX CAS, adapted to GLSL for the accumulated frame.
 * Copyright (c) 2017-2019 Advanced Micro Devices, Inc. All rights reserved.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
 * to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 * CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 * IN THE SOFTWARE.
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
      uniforms: { tAcc: { value: null }, pixel: new THREE.Uniform(new THREE.Vector2(1, 1)), sharpen: new THREE.Uniform(0) },
      vertexShader,
      fragmentShader: `
        uniform sampler2D tAcc;
        uniform vec2 pixel;
        uniform float sharpen;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tAcc, vUv).rgb;
          if (sharpen > 0.0) {
            vec3 a = texture2D(tAcc, vUv - vec2(pixel.x, 0.0)).rgb;
            vec3 b = texture2D(tAcc, vUv + vec2(pixel.x, 0.0)).rgb;
            vec3 d = texture2D(tAcc, vUv - vec2(0.0, pixel.y)).rgb;
            vec3 e = texture2D(tAcc, vUv + vec2(0.0, pixel.y)).rgb;
            vec3 low = min(c, min(min(a, b), min(d, e)));
            vec3 high = max(c, max(max(a, b), max(d, e)));
            vec3 amplitude = sqrt(clamp(min(low, 1.0 - high) / max(high, vec3(0.0001)), 0.0, 1.0));
            float w = -amplitude.g / mix(8.0, 5.0, sharpen);
            c = mix(c, clamp((c + w * (a + b + d + e)) / (1.0 + 4.0 * w), 0.0, 1.0), sharpen);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    })
    this.fullscreenMaterial = this.blend
  }
  reset(): void { this.n = 0 }
  override setSize(w: number, h: number): void {
    if (!this.enabled || (this.a.width === w && this.a.height === h)) return
    this.a.setSize(w, h)
    this.b.setSize(w, h)
    this.copy.uniforms.pixel.value.set(1 / w, 1 / h)
    this.reset()
  }
  override render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget | null, outputBuffer: THREE.WebGLRenderTarget | null): void {
    if (!inputBuffer) return
    this.setSize(inputBuffer.width, inputBuffer.height)
    this.blend.uniforms.tNew.value = inputBuffer.texture
    this.blend.uniforms.tOld.value = this.a.texture
    this.blend.uniforms.w.value = this.n === 0 ? 1 : Math.max(1 / (this.n + 1), 1 / 20)
    this.fullscreenMaterial = this.blend
    renderer.setRenderTarget(this.b)
    renderer.render(this.scene, this.camera)
    const t = this.a; this.a = this.b; this.b = t
    this.n++
    this.copy.uniforms.tAcc.value = this.a.texture
    this.copy.uniforms.sharpen.value = this.n > 2 ? 0.2 : 0
    this.fullscreenMaterial = this.copy
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer)
    renderer.render(this.scene, this.camera)
  }
  override dispose(): void { this.a.dispose(); this.b.dispose(); this.blend.dispose(); this.copy.dispose(); super.dispose() }
}

class SceneEffectPass extends EffectPass {
  compile(renderer: THREE.WebGLRenderer): Promise<THREE.Object3D> {
    return renderer.compileAsync(this.scene, this.camera)
  }

  updateEffects(effects: Effect[]): void {
    this.setEffects(effects)
    this.recompile()
  }
}

/** Grade the photo's display-referred pixels after its existing tone map and look. */
export function createPhotoGrade(renderer: THREE.WebGLRenderer) {
  const lut = createLookLut('Editorial', 32)
  const pass = new EffectPass(undefined, new LUT3DEffect(lut, { inputColorSpace: THREE.LinearSRGBColorSpace }))
  // Both the framebuffer copy and the LUT contain already-encoded screen values.
  pass.encodeOutput = false
  pass.renderToScreen = true
  pass.initialize(renderer, false, THREE.UnsignedByteType)
  const input = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  return {
    render() {
      const { width, height } = renderer.domElement
      input.setSize(width, height)
      renderer.initRenderTarget(input)
      renderer.copyFramebufferToTexture(input.texture)
      pass.render(renderer, input, input, 0, false)
    },
    dispose() {
      input.dispose()
      pass.dispose()
      lut.dispose()
    },
  }
}

export class Post {
  performanceReport?: PerformanceReport
  private readonly measuredPasses = new WeakSet<Pass>()
  readonly exposure: ExposureEffect
  readonly aerial: TerrainAerialPerspective | null
  readonly weather: SkyWeather | null
  readonly clouds: VolumetricClouds | null
  composer: EffectComposer
  ao: N8AOPostPass | null = null
  private readonly exteriorAo = new THREE.Uniform(1)
  private readonly lightmapAoMask = new THREE.Uniform(0)
  private aoScale = 1
  private readonly aoCompositers = new WeakSet<THREE.ShaderMaterial>()
  private readonly nightVision = new NightVisionEffect()
  readonly reflections: InteriorReflections | null
  private readonly vignette: VignetteEffect | null
  private indoors = false
  private laInterior = false
  private practicals = 0
  private readonly exteriorMeter: boolean
  private readonly bloom: BloomEffect | null
  private readonly movingBloom: BloomEffect | null
  private moving = false
  private readonly looks = LOOKS.map((look) => createLookLut(look))
  private readonly grade: LUT3DEffect
  private readonly interiorGrade = new THREE.Uniform(0)
  private readonly listingGrade = new THREE.Uniform(0)
  private readonly listingMidtones = new THREE.Uniform(0)
  private readonly listingNight = new THREE.Uniform(0)
  private readonly listingGoldenPrimary = new THREE.Uniform(0)
  private readonly listingNightLiving = new THREE.Uniform(0)
  private readonly exteriorRolloff: boolean
  private shafts: GodraysPass | null = null
  get hasShafts(): boolean { return this.shafts !== null }
  private elevation = -90
  private shaftStrength = -1
  private readonly shaftColor = new THREE.Color()
  private readonly viewDirection = new THREE.Vector3()
  private readonly sunDirection = new THREE.Vector3()
  /** Still-camera accumulation, created on demand for the low tier. */
  accum: AccumulatePass | null = null
  private renderPass: RenderPass
  private effectPass: SceneEffectPass
  private readonly effects: Effect[]
  private readonly smaa: SMAAEffect | null
  private readonly maxMsaa: number
  private performanceAoHalfRes: boolean
  private aerialEnabled = true
  private cloudsEnabled = true
  private shaftsEnabled = true
  private reflectionsEnabled = true
  private fxaa: EffectPass | null = null

  constructor(
    private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera, private readonly quality: Quality,
    private readonly sun: THREE.DirectionalLight, software: boolean,
  ) {
    const q = quality
    const query = new URLSearchParams(location.search)
    const useReflections = q.tier === 'high' && query.get('ssr') !== '0'
    const useShafts = q.tier === 'high' && query.get('shafts') !== '0'
    const desktopDepth = q.desktop && (q.ao || q.aerialPerspective || useReflections || useShafts)
    this.maxMsaa = desktopDepth || software ? 0 : renderer.capabilities.maxSamples
    if (q.desktop && q.msaa > 0 && this.maxMsaa > 0) {
      const gl = renderer.getContext() as WebGL2RenderingContext
      const hdrSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array
      this.maxMsaa = Math.min(this.maxMsaa, hdrSamples[0] ?? 0)
    }
    const samples = Math.min(q.msaa, this.maxMsaa)
    this.performanceAoHalfRes = q.aoHalfRes
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: samples })
    this.renderPass = new RenderPass(scene, camera)
    this.composer.addPass(this.renderPass)
    if (q.ao) this.addAo()
    this.reflections = useReflections ? new InteriorReflections(camera) : null
    if (this.reflections) this.composer.addPass(this.reflections)
    if (useShafts) {
      this.shafts = this.createShafts()
      this.composer.addPass(this.shafts)
    }
    this.bloom = q.tier === 'low' ? null : new BloomEffect({
      luminanceThreshold: 1.45, luminanceSmoothing: 0.5, intensity: 0.16,
      mipmapBlur: true, radius: 0.45, levels: q.tier === 'high' ? 6 : 4,
    })
    this.movingBloom = q.desktop && q.tier === 'medium' ? new BloomEffect({
      mipmapBlur: true, radius: 0.45, levels: 2,
    }) : null
    if (this.bloom && this.movingBloom) {
      const bloom = this.bloom, movingBloom = this.movingBloom
      movingBloom.luminancePass.resolution.scale = 0.5
      movingBloom.initialize(renderer, true, THREE.HalfFloatType)
      const update = bloom.update.bind(bloom)
      bloom.update = (renderer, input, dt) => {
        if (!this.moving) { update(renderer, input, dt); return }
        movingBloom.luminanceMaterial.threshold = bloom.luminanceMaterial.threshold
        movingBloom.luminanceMaterial.smoothing = bloom.luminanceMaterial.smoothing
        movingBloom.mipmapBlurPass.radius = bloom.mipmapBlurPass.radius
        movingBloom.update(renderer, input, dt)
      }
    }
    const tm = query.get('tm')
    this.exteriorRolloff = !tm && !query.has('exp')
    const toneMapping = new ToneMappingEffect({
      mode: tm === 'aces' ? ToneMappingMode.ACES_FILMIC : tm === 'neutral' ? ToneMappingMode.NEUTRAL : ToneMappingMode.AGX,
    })
    this.exteriorMeter = q.tier === 'high'
    this.exposure = new ExposureEffect(q.tier !== 'low' && !query.has('exp'))
    this.grade = new LUT3DEffect(this.looks[0])
    this.vignette = q.tier === 'low' ? null : new VignetteEffect({ darkness: 0.19, offset: 0.32 })
    this.weather = q.aerialPerspective ? new SkyWeather() : null
    this.aerial = this.weather ? new TerrainAerialPerspective(camera, this.weather) : null
    const useClouds = q.desktop ? query.get('clouds') === '1' : query.get('clouds') !== '0'
    this.clouds = q.tier === 'high' && this.aerial && useClouds ? new VolumetricClouds(camera, this.aerial, q.desktop) : null
    const effects: Effect[] = []
    if (this.bloom) effects.push(this.bloom)
    const roomGrade = new Effect('RoomGrade', `
      uniform float strength;
      uniform float listing;
      uniform float listingMidtones;
      uniform float listingNight;
      uniform float listingGoldenPrimary;
      uniform float listingNightLiving;
      float listingCurve(float y) {
        if (y < 0.12) return y * (0.05 / 0.12);
        if (y < 0.50) return mix(0.05, 0.49, (y - 0.12) / 0.38);
        if (y < 0.75) return mix(0.49, 0.796, (y - 0.50) / 0.25);
        if (y < 0.90) return mix(0.796, 0.95, (y - 0.75) / 0.15);
        return mix(0.95, 0.98, (y - 0.90) / 0.10);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        const vec3 rec709 = vec3(0.2126, 0.7152, 0.0722);
        if (listing > 0.0) {
          vec3 rgb = max(inputColor.rgb, 0.0);
          float luminance = dot(rgb, rec709);
          float displayY = sRGBTransferOETF(vec4(vec3(luminance), 1.0)).r;
          float midtones = smoothstep(0.09, 0.30, displayY) * (1.0 - smoothstep(0.34, 0.65, displayY));
          float gradedDisplay = listingCurve(displayY) + (listingMidtones + 0.055 * listingNightLiving) * midtones;
          // Roll off the brightest practical spill while retaining the darker
          // ramp that separates the lamp pool from the rest of the room.
          float highlights = max(0.0, gradedDisplay - 0.71);
          gradedDisplay -= listingNight * highlights * (1.0 - 1.0 / (1.0 + 5.0 * highlights));
          gradedDisplay -= listingNight * 0.14 * max(0.0, displayY - 0.70);
          gradedDisplay -= listingNightLiving * 0.24 * max(0.0, displayY - 0.65);
          float gradedY = sRGBToLinear(vec4(vec3(gradedDisplay), 1.0)).r;
          vec3 graded = (vec3(luminance) + 1.06 * (rgb - luminance)) * (gradedY / max(luminance, 0.00001));
          graded *= mix(vec3(1.0), vec3(1.06, 0.98, 0.80), listingGoldenPrimary);
          float vignette = 1.0 - 0.06 * smoothstep(0.25, 0.71, distance(uv, vec2(0.5)));
          outputColor = vec4(clamp(graded, 0.0, 1.0) * mix(1.0, vignette, listing - 1.0), inputColor.a);
          return;
        }
        if (strength <= 0.0) {
          outputColor = inputColor;
          return;
        }
        vec3 rgb = inputColor.rgb;
        float luminance = dot(rgb, rec709);
        vec3 graded = rgb * (1.0 + 0.32 * (1.0 - smoothstep(0.02, 0.20, luminance)));
        outputColor = vec4(mix(rgb, clamp(graded, 0.0, 1.0), strength), inputColor.a);
      }`, { uniforms: new Map([
        ['strength', this.interiorGrade], ['listing', this.listingGrade], ['listingMidtones', this.listingMidtones], ['listingNight', this.listingNight],
        ['listingGoldenPrimary', this.listingGoldenPrimary], ['listingNightLiving', this.listingNightLiving],
      ]) })
    effects.push(this.exposure, toneMapping, roomGrade, this.nightVision, this.grade)
    if (this.vignette) effects.push(this.vignette)
    this.effects = effects
    this.smaa = q.smaa && (samples === 0 || q.desktop)
      ? q.desktop ? new DesktopSMAA(q.tier === 'medium' ? SMAAPreset.MEDIUM : SMAAPreset.HIGH) : new SMAAEffect({ preset: SMAAPreset.HIGH })
      : null
    if (this.aerial) effects.unshift(this.aerial)
    if (this.clouds) effects.unshift(this.clouds)
    this.effectPass = new SceneEffectPass(camera, ...this.activeEffects())
    this.composer.addPass(this.effectPass)
    if (q.smaa && samples > 0 && samples < 4) {
      this.fxaa = new EffectPass(camera, new FXAAEffect())
      this.composer.addPass(this.fxaa)
    }
    if ((samples > 0 || q.desktop && !software) && query.get('acc') !== '0') {
      this.accum = new AccumulatePass()
      this.composer.addPass(this.accum)
      if (q.desktop) this.setAccumulationEnabled(false)
    }
  }

  compileOpening(): Promise<THREE.Object3D> {
    return this.effectPass.compile(this.renderer)
  }

  private activeEffects(): Effect[] {
    return this.smaa && this.composer.multisampling === 0 ? [...this.effects, this.smaa] : [...this.effects]
  }

  applyPerformance(msaa: number, ao: boolean, aoHalfRes: boolean, aerial: boolean,
    { clouds = true, shafts = true, ssr = true } = {}): void {
    const samples = this.composer.multisampling
    this.composer.multisampling = Math.min(msaa, this.maxMsaa)
    if (samples !== this.composer.multisampling) {
      this.effectPass.updateEffects(this.activeEffects())
      if (this.smaa && this.composer.multisampling === 0) {
        this.smaa.initialize(this.renderer, true, THREE.HalfFloatType)
        this.smaa.setSize(this.composer.inputBuffer.width, this.composer.inputBuffer.height)
      }
      if (this.fxaa) this.fxaa.enabled = this.composer.multisampling > 0
      this.updateOutputPass()
    }
    if (this.ao) {
      this.performanceAoHalfRes = aoHalfRes
      this.updateAoResolution()
      this.ao.enabled = ao
    }
    this.aerialEnabled = aerial
    if (this.aerial) this.aerial.atmosphereEnabled.value = Number(aerial)
    this.cloudsEnabled = clouds
    this.shaftsEnabled = shafts
    this.reflectionsEnabled = ssr
    if (this.clouds && !clouds) this.clouds.active = false
    if (this.shafts && !shafts) this.shafts.enabled = false
    if (this.reflections) this.reflections.enabled = ssr && this.indoors
    this.accum?.reset()
  }

  private updateAoResolution(): void {
    if (!this.ao) return
    const { width, height } = this.composer.inputBuffer
    this.ao.configuration.halfRes = this.performanceAoHalfRes || (this.quality.desktop && width * height > AO_HALF_RES_PIXELS)
  }

  private addAo(): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    const ao = new N8AOPostPass(this.scene, this.camera, size.x, size.y)
    ao.configuration.distanceFalloff = 0.9
    ao.configuration.intensity = 2.2
    ao.configuration.halfRes = this.quality.aoHalfRes
    ao.configuration.gammaCorrection = false
    ao.configuration.color = new THREE.Color(0, 0, 0)
    ao.setQualityMode(this.quality.aoQuality)
    if (this.quality.desktop) {
      ao.configuration.transparencyAware = false
      Object.assign(ao, { autoDetectTransparency: false })
      ao.configuration.denoiseRadius = Math.min(ao.configuration.denoiseRadius, 8)
    }
    this.ao = ao
    this.updateAoResolution()
    this.updateAoRadius()
    this.composer.addPass(ao, 1)
  }

  prepareLowRefinement(active: boolean): void {
    if (!active) return
    if (!this.accum && new URLSearchParams(location.search).get('acc') !== '0') {
      this.accum = new AccumulatePass()
      this.composer.addPass(this.accum)
      this.setAccumulationEnabled(false)
    }
  }

  /** Radius tracks the authored storey height, with the existing look at 3 metres. */
  setAoScale(ceilingHeight = 3): void {
    this.aoScale = THREE.MathUtils.clamp(ceilingHeight / 3, 0.65, 1.4)
    this.updateAoRadius()
  }

  private updateAoRadius(): void {
    if (this.ao) this.ao.configuration.aoRadius = this.aoScale * (this.indoors ? (this.laInterior ? 0.35 : 0.8) : 1.1)
  }

  setCamera(camera: THREE.PerspectiveCamera): void {
    this.renderPass.mainCamera = camera
    this.effectPass.mainCamera = camera
    if (this.fxaa) this.fxaa.mainCamera = camera
    this.reflections?.setCamera(camera)
    if (this.ao) (this.ao as unknown as { camera: THREE.Camera }).camera = camera
    if (this.shafts && this.camera !== camera) {
      const index = this.composer.passes.indexOf(this.shafts)
      this.composer.removePass(this.shafts)
      this.shafts.dispose()
      this.camera = camera
      this.shafts = this.createShafts()
      this.composer.addPass(this.shafts, index)
      this.shaftStrength = -1
    }
    this.camera = camera
  }

  setAccumulationEnabled(enabled: boolean): void {
    if (!this.accum || this.accum.enabled === enabled) return
    this.accum.reset()
    this.accum.enabled = enabled
    this.updateOutputPass()
  }

  private updateOutputPass(): void {
    const accumulation = !!this.accum?.enabled
    const fxaa = !!this.fxaa?.enabled
    if (this.accum) this.accum.renderToScreen = accumulation
    if (this.fxaa) this.fxaa.renderToScreen = fxaa && !accumulation
    this.effectPass.renderToScreen = !fxaa && !accumulation
  }

  setLook(look: Look): void {
    this.grade.lut = this.looks[LOOKS.indexOf(look)]
    this.accum?.reset()
  }

  get lookLut(): THREE.Texture { return this.grade.lut }

  setLight(elevation: number, practicals: number): void {
    this.elevation = elevation
    this.practicals = practicals
    this.updateBloom()
    // Preserve the night adaptation set by the sky instead of exposing moonless scenes as daylight.
    this.updateMeter()
    this.updateAoIntensity()
    this.accum?.reset()
  }

  private updateBloom(): void {
    if (!this.bloom) return
    this.bloom.luminanceMaterial.threshold = THREE.MathUtils.lerp(this.laInterior ? 1.0 : 1.30, 0.88, this.practicals)
    this.bloom.intensity = THREE.MathUtils.lerp(this.laInterior ? 0.12 : 0.14, 0.25, this.practicals)
  }

  private updateMeter(): void {
    this.nightVision.strength.value = (this.indoors ? 0.10 : 0.6) * (1 - THREE.MathUtils.smoothstep(this.elevation, -11, -6))
    this.exposure.interior = this.indoors
    const golden = THREE.MathUtils.smoothstep(this.elevation, 3, 13) * (1 - THREE.MathUtils.smoothstep(this.elevation, 16, 30))
    this.exposure.uniforms.get('interiorShoulder')!.value = this.laInterior ? golden : 0
    this.listingMidtones.value = this.laInterior && this.quality.tier === 'medium' ? 0.047 : 0
    this.listingNight.value = this.laInterior ? 1 - THREE.MathUtils.smoothstep(this.elevation, -12, -5) : 0
    this.interiorGrade.value = this.indoors && !this.laInterior ? THREE.MathUtils.smoothstep(this.elevation, 3, 22) : 0
    this.exposure.metering = this.indoors
      ? (this.laInterior ? 0.12 : 0.7) * THREE.MathUtils.smoothstep(this.elevation, 3, 26)
      : this.exteriorMeter ? THREE.MathUtils.smoothstep(this.elevation, -8, 7) : 0
  }

  private updateAoIntensity(): void {
    if (this.ao) {
      this.ao.configuration.intensity = this.indoors
        ? (this.laInterior ? 3.0 : 1.8) : 2.2
    }
  }

  private createShafts(): GodraysPass {
    const pass = new GodraysPass(this.sun, this.camera, SHAFT_OPTIONS)
    pass.enabled = false
    return pass
  }

  private updateShafts(plan: boolean): void {
    if (!this.shafts || !this.shaftsEnabled) return
    const height = this.elevation
    const sunlight = THREE.MathUtils.smoothstep(height, 0, 7)
    const lowSun = 1 - THREE.MathUtils.smoothstep(height, 9, 42)
    let forwardScatter = 1
    if (!this.indoors && sunlight > 0) {
      this.camera.getWorldDirection(this.viewDirection)
      this.sunDirection.subVectors(this.sun.position, this.sun.target.position).normalize()
      // Only run outdoor shafts near the sun. Off-axis aerial perspective and
      // the sky's aureole already supply distance haze and direct glare.
      forwardScatter = THREE.MathUtils.smoothstep(this.viewDirection.dot(this.sunDirection), 0.58, 0.95)
    }
    const density = sunlight * (this.indoors
      ? THREE.MathUtils.lerp(0.002, 0.014, lowSun)
      : THREE.MathUtils.lerp(0.00020, 0.00115, lowSun) * forwardScatter)
    this.shafts.enabled = !plan && this.sun.intensity > 0 && this.sun.shadow.map !== null && density > 0.0001
    if (!this.shafts.enabled || Math.abs(density - this.shaftStrength) <= 5e-5) return
    this.shaftStrength = density
    this.shaftColor.copy(this.sun.color).lerp(NEUTRAL_SHAFT_COLOR, 0.28).multiplyScalar(0.66)
    this.shafts.setParams({
      ...SHAFT_OPTIONS, // setParams restores library defaults for any omitted options.
      density, color: this.shaftColor, maxDensity: this.indoors ? 0.11 : 0.007,
    })
  }

  setListingRoomLook(goldenPrimary: number, nightLiving: number): void {
    this.listingGoldenPrimary.value = goldenPrimary
    this.listingNightLiving.value = nightLiving
  }

  setInterior(active: boolean, laInterior = false): void {
    if (active === this.indoors && laInterior === this.laInterior) return
    this.indoors = active
    this.laInterior = laInterior
    this.listingGrade.value = laInterior ? (this.quality.tier === 'low' ? 2 : 1) : 0
    this.updateBloom()
    this.exteriorAo.value = Number(!active)
    this.updateMeter()
    this.updateAoIntensity()
    if (this.reflections) this.reflections.enabled = this.reflectionsEnabled && active
    if (this.ao) {
      this.updateAoRadius()
      this.ao.configuration.distanceFalloff = active ? (laInterior ? 0.5 : 0.8) : 0.9
      this.ao.configuration.denoiseRadius = active ? 5 : this.quality.desktop ? 8 : 12
    }
    if (this.vignette) this.vignette.darkness = active ? 0.12 : 0.19
    this.accum?.reset()
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false)
    this.updateAoResolution()
    this.movingBloom?.setSize(this.composer.inputBuffer.width, this.composer.inputBuffer.height)
  }

  setMoving(moving: boolean): void {
    if (!this.movingBloom || !this.bloom || this.moving === moving) return
    this.moving = moving
    this.bloom.uniforms.get('map')!.value = (moving ? this.movingBloom : this.bloom).texture
  }

  private updateExteriorAo(): void {
    if (!this.ao) return
    // N8AO can rebuild its composition materials when the depth format changes.
    const ao = this.ao as N8AOPostPass & {
      standardCompositerMaterial?: THREE.ShaderMaterial
      neuralCompositerMaterial?: THREE.ShaderMaterial
    }
    for (const material of [ao.standardCompositerMaterial, ao.neuralCompositerMaterial]) {
      if (!material || this.aoCompositers.has(material)) continue
      this.aoCompositers.add(material)
      material.uniforms.uExteriorAo = this.exteriorAo
      material.uniforms.uLightmapAoMask = this.lightmapAoMask
      material.fragmentShader = 'uniform float uExteriorAo, uLightmapAoMask;\n' + material.fragmentShader.replace(
        'finalAo = mix(finalAo, 1.0, fogFactor);',
        `if (uExteriorAo > 0.0 && !isBackgroundDepth(depth)) {
          fogFactor = max(fogFactor, smoothstep(34.0, 48.0, -getWorldPos(depth, vUv).z));
        }
        finalAo = mix(finalAo, 1.0, fogFactor);`,
      ).replace(
        'vec3 aoApplied =',
        `if (uLightmapAoMask > 0.0 && !isBackgroundDepth(depth)) {
          // The HDR scene alpha carries the lightmap blend for opaque receivers.
          finalAo = mix(finalAo, 1.0, clamp((1.0 - sceneTexel.a) * 1.7, 0.0, 0.85));
          sceneTexel.a = 1.0;
        }
        vec3 aoApplied =`,
      )
      material.needsUpdate = true
    }
  }

  setLightmapAoMask(active: boolean): void {
    this.lightmapAoMask.value = Number(active)
  }

  get usesTemporalClouds(): boolean {
    return !!this.clouds?.temporalUpscale && this.cloudsEnabled && this.aerialEnabled &&
      (this.weather?.uniforms.weatherFair.value ?? 0) > 0
  }

  render(dt: number, plan = false): void {
    this.updateShafts(plan)
    const exterior = this.exteriorRolloff && !this.indoors && !plan
    this.exposure.exteriorHighlights = exterior ? THREE.MathUtils.smoothstep(this.elevation, -3, 16) : 0
    this.exposure.exteriorWarmth = exterior
      ? THREE.MathUtils.smoothstep(this.elevation, 0, 9) * (1 - THREE.MathUtils.smoothstep(this.elevation, 17, 49)) : 0
    if (this.weather && this.aerial) {
      this.aerial.weatherVisible.value = Number(!plan)
      if (this.clouds) {
        this.clouds.active = this.cloudsEnabled && this.aerialEnabled && !plan && this.weather.uniforms.weatherFair.value > 0
      }
    }
    if (this.smaa instanceof DesktopSMAA) this.smaa.active.value = !this.accum?.enabled || (!plan && this.usesTemporalClouds)
    this.updateExteriorAo()
    if (this.performanceReport?.enabled) {
      for (const pass of this.composer.passes) {
        if (this.measuredPasses.has(pass)) continue
        this.measuredPasses.add(pass)
        const stage = pass === this.renderPass ? 'Scene' : pass === this.ao ? 'AO' : 'Post'
        const draw = pass.render.bind(pass)
        pass.render = (...args) => this.performanceReport!.time(stage, () => draw(...args))
      }
    }
    this.composer.render(dt)
  }

  dispose(): void {
    if (this.composer.multisampling > 0) this.smaa?.dispose()
    this.composer.dispose()
    this.movingBloom?.dispose()
    this.weather?.dispose()
    this.looks.forEach((lut) => lut.dispose())
  }
}
