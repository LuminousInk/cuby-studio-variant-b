import * as THREE from 'three'
import { BlendFunction } from 'postprocessing'
import { CloudsEffect, LocalWeather } from '@takram/three-clouds'
import type { AerialPerspectiveEffect } from '@takram/three-atmosphere'
import { assetUrl } from './materials'

function volume(data: Uint8Array, size: number, depth = size, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter) {
  const texture = new THREE.Data3DTexture(data, size, size, depth)
  texture.format = THREE.RedFormat
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = filter
  texture.needsUpdate = true
  return texture
}

/** Small interleaved gradient noise volume for the cloud and shadow temporal jitter. */
function jitterVolume() {
  const size = 32, depth = 16
  const data = new Uint8Array(size * size * depth)
  const fract = (value: number) => value - Math.floor(value)
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gradient = fract(52.9829189 * fract(0.06711056 * x + 0.00583715 * y))
        data[(z * size + y) * size + x] = Math.floor(256 * fract(gradient + z * 0.61803398875))
      }
    }
  }
  return volume(data, size, depth, THREE.NearestFilter)
}

export class VolumetricClouds extends CloudsEffect {
  private readonly weatherMap = new LocalWeather()
  private readonly jitter = jitterVolume()
  private readonly controller = new AbortController()
  private readonly resources: THREE.Data3DTexture[] = []
  private loaded = false
  active = false

  constructor(camera: THREE.PerspectiveCamera, private readonly aerial: AerialPerspectiveEffect) {
    super(camera, { resolutionScale: 0.75 })
    // The atmospheric pass composites the premultiplied cloud buffer before tonemapping.
    this.blendMode.blendFunction = BlendFunction.DST
    this.qualityPreset = 'medium'
    this.haze = false
    this.coverage = 0.33
    this.localWeatherTexture = this.weatherMap
    this.stbnTexture = aerial.stbnTexture = this.jitter
    this.localWeatherRepeat.setScalar(135)
    this.localWeatherOffset.set(0.18, 0.57)
    this.localWeatherVelocity.set(-0.00013, 0.00009)
    this.shapeVelocity.set(0.0005, -0.00012, 0.00022)
    this.shapeDetailVelocity.set(0.0017, 0, 0.0011)
    this.cloudLayers.reset().set([
      { channel: 'r', altitude: 950, height: 540, densityScale: 0.12, shadow: true, coverageFilterWidth: 0.40 },
      { channel: 'g', altitude: 1320, height: 880, densityScale: 0.15, shadow: true, coverageFilterWidth: 0.39 },
      { channel: 'b', altitude: 2150 },
      { channel: 'a', altitude: 2150 },
    ])
    this.clouds.maxIterationCount = 260
    this.clouds.maxRayDistance = 65000
    this.clouds.minStepSize = 65
    this.clouds.maxShadowFilterRadius = 3
    this.shadow.cascadeCount = 1
    // The preset mapSize is shared by the library, so assign a new vector for this instance.
    this.shadow.mapSize = new THREE.Vector2(128, 128)
    this.shadow.temporalPass = false
    this.shadow.temporalJitter = false
    this.shadow.maxFar = 1800
    this.shadow.maxIterationCount = 22
    aerial.shadowSampleCount = 4
    aerial.shadowRadius = 2.5
    void this.load()
  }

  private async load(): Promise<void> {
    try {
      const response = await fetch(assetUrl('atmosphere/cloud-shapes.bin'), { signal: this.controller.signal })
      if (!response.ok) throw new Error(`Cloud shape textures: ${response.status}`)
      const data = new Uint8Array(await response.arrayBuffer())
      if (this.controller.signal.aborted) return
      if (data.length !== 128 ** 3 + 32 ** 3) throw new Error('Incorrect cloud shape texture size')
      this.shapeTexture = volume(data.subarray(0, 128 ** 3), 128)
      this.shapeDetailTexture = volume(data.subarray(128 ** 3), 32)
      this.resources.push(this.shapeTexture, this.shapeDetailTexture)
      this.loaded = true
    } catch (error) {
      if (!this.controller.signal.aborted) console.warn('Cloud shape textures unavailable', error)
    }
  }

  get rendering(): boolean { return this.active && this.loaded && this.transmittanceTexture !== null }

  restoreContext(): void { this.weatherMap.needsRender = true }

  override update(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, dt: number): void {
    if (!this.rendering) {
      this.aerial.overlay = this.aerial.shadow = null
      return
    }
    super.update(renderer, input, dt)
    this.aerial.overlay = this.atmosphereOverlay
    this.aerial.shadow = this.atmosphereShadow
  }

  override dispose(): void {
    this.controller.abort()
    this.weatherMap.dispose()
    for (const texture of this.resources) texture.dispose()
    super.dispose()
  }
}
