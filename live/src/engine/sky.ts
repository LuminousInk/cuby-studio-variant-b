import { finishSlices, runSlices } from './sceneWork'
import type { SceneYield } from './sceneWork'
import * as THREE from 'three'
import {
  AtmosphereParameters, getECIToECEFRotationMatrix, getSunDirectionECEF, getSunLightColor,
  IRRADIANCE_TEXTURE_WIDTH, IRRADIANCE_TEXTURE_HEIGHT, TRANSMITTANCE_TEXTURE_WIDTH, TRANSMITTANCE_TEXTURE_HEIGHT,
  SCATTERING_TEXTURE_WIDTH, SCATTERING_TEXTURE_HEIGHT, SCATTERING_TEXTURE_DEPTH,
  SKY_RENDER_ORDER, SkyMaterial, StarsGeometry, StarsMaterial,
} from '@takram/three-atmosphere'
import type { AerialPerspectiveEffect, PrecomputedTextures } from '@takram/three-atmosphere'
import { Ellipsoid, Geodetic } from '@takram/three-geospatial'
import { assetUrl } from './materials'
import { laBackplateGLSL } from './laBackplate'
import type { LaBackplate } from './laBackplate'
import type { SolarSite } from '../sun/solar'
import type { HomeSpec, SiteSpec } from '../model/spec'
import { weatherGLSL } from './weather'
import type { SkyWeather } from './weather'
import type { VolumetricClouds } from './volumetricClouds'
import { EnvironmentFade } from './environmentFade'

export interface SiteGeography extends SolarSite { yaw: number; altitude: number }

export type TimeKey = 'golden' | 'evening' | 'day' | 'dusk' | 'night'

export const HOUR_MIN = 5, HOUR_MAX = 22.5
// Midnight PDT. Slider hours are local civil time, independent of the browser's timezone.
const SITE_DATE = Date.parse('2026-09-20T00:00:00-07:00')
const WGS84 = Ellipsoid.WGS84
const { degToRad, radToDeg, smoothstep } = THREE.MathUtils
const siteOrigin = new Geodetic(degToRad(-118.53), degToRad(34.045), 60).toECEF()
const axisOrder = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0))
const eastUpSouth = WGS84.getEastNorthUpFrame(siteOrigin).multiply(axisOrder)
const ecefToLocal = eastUpSouth.clone().invert()
const dateAt = (hour: number) => SITE_DATE + hour * 3600000

export function solarDirection(hour: number, result?: THREE.Vector3): THREE.Vector3 {
  return getSunDirectionECEF(dateAt(hour), result, siteOrigin)
}

export function solarElevation(hour: number): number {
  return radToDeg(Math.asin(solarDirection(hour).transformDirection(ecefToLocal).y))
}

const afternoonHours = new Map<number, number>()

/** Find the afternoon hour used by the presets. */
export function hourForElevation(elevation: number): number {
  const cached = afternoonHours.get(elevation)
  if (cached !== undefined) return cached
  let lo = 13, hi = HOUR_MAX
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (solarElevation(mid) > elevation) lo = mid
    else hi = mid
  }
  const hour = (lo + hi) / 2
  afternoonHours.set(elevation, hour)
  return hour
}

export function hourForSky(sky: TimeKey, goldenElevation: number): number {
  if (sky === 'day') return 12.5
  if (sky === 'evening') return hourForElevation(2)
  if (sky === 'dusk') return 20
  if (sky === 'night') return hourForElevation(-12)
  return hourForElevation(goldenElevation)
}

export function hourForHome(home: HomeSpec, sky = home.openingLight?.sky ?? home.site.sky): number {
  const opening = home.openingLight
  if (opening?.sky === sky && sky === 'day') return hourForElevation(opening.sunElevation)
  return hourForSky(sky, opening?.sky === sky ? opening.sunElevation : home.site.sunElevation)
}

/** Each lot has its own yaw. Its authored axes retain the spec's +Z-toward-+X golden sun azimuth. */
export function siteYaw(goldenAzimuth: number, goldenElevation: number): number {
  const reference = solarDirection(hourForElevation(goldenElevation)).transformDirection(ecefToLocal)
  return Math.atan2(reference.x, reference.z) - degToRad(goldenAzimuth)
}

export function siteFrame(goldenAzimuth: number, goldenElevation: number): THREE.Matrix4 {
  return eastUpSouth.clone().multiply(new THREE.Matrix4().makeRotationY(siteYaw(goldenAzimuth, goldenElevation)))
}

export function lookFor(elevation: number): { exposure: number; lights: number; night: boolean } {
  return {
    exposure: THREE.MathUtils.lerp(3.15, 1.25, smoothstep(elevation, -6, 35)),
    lights: 1 - smoothstep(elevation, -4, 12),
    night: elevation < -3,
  }
}

/** "6:45 PM" */
export function formatHour(hour: number): string {
  const minutes = Math.round(hour * 60), h = Math.floor(minutes / 60), m = minutes % 60
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

function makeSky(sun: boolean, weather: SkyWeather | null): SkyMaterial {
  const material = new SkyMaterial({
    sun, moon: false, sunAngularRadius: AtmosphereParameters.DEFAULT.sunAngularRadius,
    groundAlbedo: new THREE.Color(0.12, 0.111, 0.09),
  })
  // Supplement the atmosphere lookup with coastal aerosol and the diffuse
  // blue-hour glow that the direct single-sun model lacks after sunset.
  material.uniforms.airglow = new THREE.Uniform(0)
  material.uniforms.twilight = new THREE.Uniform(0)
  material.uniforms.coastalHaze = new THREE.Uniform(0)
  material.uniforms.warmHorizon = new THREE.Uniform(0)
  if (sun) material.uniforms.clearSky = new THREE.Uniform(0)
  if (weather) Object.assign(material.uniforms, weather.uniforms)
  material.fragmentShader = material.fragmentShader.replace(
    'void main() {',
    `uniform float airglow;
    uniform float twilight;
    uniform float coastalHaze;
    uniform float warmHorizon;
    ${sun ? 'uniform float clearSky;' : ''}
    ${weather ? weatherGLSL : ''}
    void main() {`,
  ).replace(
    '  outputColor.a = 1.0;',
    `  float elevation = dot(normalize(vCameraPosition), rayDirection);
    float horizon = 1.0 - smoothstep(0.0, 0.37, abs(elevation));
    float haze = coastalHaze * (0.25 + 0.75 * horizon);
    float luminance = dot(outputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    outputColor.rgb = mix(outputColor.rgb, luminance * vec3(1.03, 1.0, 0.97), haze);
    outputColor.rgb += coastalHaze * (vec3(0.082, 0.126, 0.176) + horizon * vec3(0.17, 0.19, 0.21));
    outputColor.rgb += vec3(0.0035, 0.006, 0.013) * airglow * (0.60 + 0.40 * horizon);
    float towardSun = 0.65 + 0.35 * max(dot(rayDirection, sunDirection), 0.0);
    outputColor.rgb += twilight * towardSun * mix(vec3(0.015, 0.036, 0.095), vec3(0.055, 0.087, 0.178), horizon);
    float horizonBand = 1.0 - smoothstep(0.0, 0.22, abs(elevation));
    outputColor.rgb += horizonBand * warmHorizon * vec3(0.071, 0.043, 0.023) * towardSun;
    ${sun ? `
    // Grade the camera sky before clouds. Leave the lighting probe in the
    // neutral lookup space used to shade the house and its interiors.
    float up = smoothstep(0.0, 0.58, elevation);
    float sunView = max(dot(rayDirection, sunDirection), 0.0);
    float aureole = smoothstep(0.99955, 0.999999, sunView);
    float glare = smoothstep(0.992, 1.0, sunView);
    vec3 blue = vec3(0.38, 0.64, 0.88);
    outputColor.rgb *= mix(vec3(1.0), blue, up * clearSky * (1.0 - aureole));
    outputColor.rgb += clearSky * vec3(1.0, 0.79, 0.54) * (0.27 * glare * glare + 1.55 * aureole);
    ` : ''}
    ${weather ? `
    vec3 localRay = weatherToWorld * rayDirection;
    outputColor.rgb = fairClouds(outputColor.rgb, localRay);
    ${!sun ? `if (weatherMarine > 0.0) {
      outputColor.rgb = marineClouds(outputColor.rgb, vec3(0.0), localRay, 45000.0);
    }` : ''}
    ` : ''}
    outputColor.a = 1.0;`,
  )
  return material
}

function makeSkyCube(size: number): THREE.WebGLCubeRenderTarget {
  return new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false,
  })
}

async function loadLookup(resume?: SceneYield): Promise<PrecomputedTextures | undefined> {
  const response = await fetch(assetUrl('atmosphere/lookup.bin'))
  if (!response.ok) throw new Error(`Atmosphere lookup: ${response.status}`)
  let bytes: Uint8Array
  if (response.body && typeof DecompressionStream === 'function') {
    bytes = new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  } else {
    const { gunzipSync } = await import('fflate')
    bytes = gunzipSync(new Uint8Array(await response.arrayBuffer()))
  }
  return resume ? runSlices(atmosphereLookupSlices(bytes), resume) : decodeAtmosphereLookup(bytes)
}

/** Reverse the lossless predictor in assets-pipeline/pack-atmosphere.mjs. */
export function decodeAtmosphereLookup(bytes: Uint8Array): PrecomputedTextures {
  return finishSlices(atmosphereLookupSlices(bytes))
}

function* atmosphereLookupSlices(bytes: Uint8Array): Generator<void, PrecomputedTextures> {
  const iw = IRRADIANCE_TEXTURE_WIDTH, ih = IRRADIANCE_TEXTURE_HEIGHT
  const tw = TRANSMITTANCE_TEXTURE_WIDTH, th = TRANSMITTANCE_TEXTURE_HEIGHT
  const width = SCATTERING_TEXTURE_WIDTH, height = SCATTERING_TEXTURE_HEIGHT, depth = SCATTERING_TEXTURE_DEPTH
  const irradianceWords = iw * ih * 4, transmittanceWords = tw * th * 4, texels = width * height * depth
  const offset = (irradianceWords + transmittanceWords) * 2
  if (bytes.length !== offset + texels * 8) throw new Error('Invalid atmosphere lookup size')
  const header = new Uint16Array(bytes.buffer, bytes.byteOffset, irradianceWords + transmittanceWords)
  const words = new Uint16Array(texels * 4)
  for (let c = 0; c < 4; c++) {
    const lo = offset + c * texels, hi = lo + 4 * texels
    for (let i = 0; i < texels; i++) {
      if (i % 16384 === 0) yield
      words[i * 4 + c] = bytes[lo + i] | (bytes[hi + i] << 8)
    }
  }
  for (const [stride, size] of [[width * height, depth], [width, height], [1, width]]) {
    for (let i = stride; i < texels; i++) {
      if (i % 16384 === 0) yield
      if (Math.floor(i / stride) % size === 0) continue
      for (let c = 0; c < 4; c++) words[4 * i + c] += words[4 * (i - stride) + c]
    }
  }
  // Takram's CPU sunlight sampler reinterprets the underlying half-float buffer from byte zero.
  const irradianceTexture = new THREE.DataTexture(header.slice(0, irradianceWords), iw, ih, THREE.RGBAFormat, THREE.HalfFloatType)
  const transmittanceTexture = new THREE.DataTexture(header.slice(irradianceWords), tw, th, THREE.RGBAFormat, THREE.HalfFloatType)
  const scatteringTexture = new THREE.Data3DTexture(words, width, height, depth)
  scatteringTexture.format = THREE.RGBAFormat
  scatteringTexture.type = THREE.HalfFloatType
  for (const texture of [irradianceTexture, transmittanceTexture, scatteringTexture]) {
    texture.minFilter = texture.magFilter = THREE.LinearFilter
    texture.needsUpdate = true
  }
  return { irradianceTexture, transmittanceTexture, scatteringTexture }
}

export class Atmosphere {
  readonly sunDirection = new THREE.Vector3()
  readonly sunIrradiance = new THREE.Color(0)
  private readonly frame = new THREE.Matrix4()
  private readonly inverseFrame = new THREE.Matrix4()
  private readonly skyDirection = new THREE.Vector3()
  private readonly sky: SkyMaterial
  private readonly ambientSky: SkyMaterial
  private readonly starMaterial = new StarsMaterial({ pointSize: 1.35, transparent: true, blending: THREE.AdditiveBlending })
  private readonly skyGeometry = new THREE.PlaneGeometry(2, 2)
  private readonly skyMesh: THREE.Mesh<THREE.PlaneGeometry, SkyMaterial>
  private readonly captureScene = new THREE.Scene()
  private readonly skyCube: THREE.WebGLCubeRenderTarget
  private readonly cubeCamera: THREE.CubeCamera
  private readonly pmrem: THREE.PMREMGenerator
  private environmentFaceSize = 0
  private environment: ReturnType<THREE.PMREMGenerator['fromCubemap']> | null = null
  private environmentFade: EnvironmentFade | null = null
  private textures: PrecomputedTextures | null = null
  private stars: THREE.Points | null = null
  private starsRequest: Promise<void> | null = null
  private hour = 12
  private disposed = false
  readonly ready: Promise<void>

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly aerial: AerialPerspectiveEffect | null,
    probeSize: number,
    private readonly weather: SkyWeather | null = null,
    private readonly clouds: VolumetricClouds | null = null,
    resume?: SceneYield,
    laBackplate?: LaBackplate,
  ) {
    this.sky = makeSky(true, weather)
    if (laBackplate) {
      Object.assign(this.sky.uniforms, laBackplate.uniforms)
      this.sky.vertexShader = this.sky.vertexShader.replace('out vec3 vRayDirection;',
        'out vec3 vRayDirection;\nout vec3 vLaRay;\nout vec3 vLaEye;')
        .replace('getCameraRay(origin, direction);', 'getCameraRay(origin, direction);\nvLaRay = direction;\nvLaEye = origin;')
      this.sky.fragmentShader = this.sky.fragmentShader.replace('void main() {', `
        in vec3 vLaRay;
        in vec3 vLaEye;
        ${laBackplateGLSL}
        void main() {
          if (uLaBackplateOn) {
            outputColor.rgb = laExterior(vLaEye, normalize(vLaRay));
          } else {`).replace('  outputColor.a = 1.0;', '  }\n  outputColor.a = 1.0;')
    }
    this.ambientSky = makeSky(false, weather)
    this.skyMesh = new THREE.Mesh(this.skyGeometry, this.sky)
    this.skyMesh.name = 'atmosphere'
    this.skyMesh.renderOrder = SKY_RENDER_ORDER
    this.skyMesh.frustumCulled = false
    this.skyMesh.visible = false
    scene.add(this.skyMesh)

    const capture = new THREE.Mesh(this.skyGeometry, this.ambientSky)
    capture.frustumCulled = false
    this.captureScene.add(capture)
    this.skyCube = makeSkyCube(probeSize)
    this.cubeCamera = new THREE.CubeCamera(0.1, 100, this.skyCube)
    this.pmrem = new THREE.PMREMGenerator(renderer)
    this.starMaterial.depthWrite = false
    this.ready = this.load(resume)
    // The shared request can finish before the first home starts awaiting it.
    void this.ready.catch(() => {})
  }

  private async load(resume?: SceneYield): Promise<void> {
    const textures = await loadLookup(resume)
    if (!textures) return
    if (this.disposed) {
      for (const texture of Object.values(textures)) texture?.dispose()
      return
    }
    this.textures = textures
    Object.assign(this.sky, textures)
    Object.assign(this.ambientSky, textures)
    if (this.aerial) Object.assign(this.aerial, textures)
    if (this.clouds) Object.assign(this.clouds, textures)
  }

  loadStars(): Promise<void> {
    return this.starsRequest ??= fetch(assetUrl('atmosphere/stars.bin')).then(async (response) => {
      if (!response.ok) throw new Error(`Star catalog: ${response.status}`)
      const stars = await response.arrayBuffer()
      await this.ready
      if (this.disposed) return
      Object.assign(this.starMaterial, this.textures)
      this.stars = new THREE.Points(new StarsGeometry(stars), this.starMaterial)
      this.stars.name = 'stars'
      this.stars.matrixAutoUpdate = false
      this.stars.frustumCulled = false
      this.stars.renderOrder = SKY_RENDER_ORDER + 1
      this.scene.add(this.stars)
      this.setHour(this.hour)
    }).catch((error) => { console.warn('Star catalog unavailable', error) })
  }

  private solarOrigin = siteOrigin

  setSite(goldenAzimuth: number, goldenElevation: number, site?: SiteSpec, geography?: SiteGeography): void {
    if (import.meta.env.CUBY_PUBLIC !== '1' && geography) {
      this.solarOrigin = new Geodetic(degToRad(geography.longitude), degToRad(geography.latitude), geography.altitude).toECEF()
      this.frame.copy(WGS84.getEastNorthUpFrame(this.solarOrigin)).multiply(axisOrder)
        .multiply(new THREE.Matrix4().makeRotationY(geography.yaw))
    } else {
      this.solarOrigin = siteOrigin
      this.frame.copy(siteFrame(goldenAzimuth, goldenElevation))
    }
    this.inverseFrame.copy(this.frame).invert().setPosition(0, 0, 0)
    if (site) this.weather?.setSite(site)
    this.weather?.uniforms.weatherToWorld.value.setFromMatrix4(this.inverseFrame)
    for (const material of [this.sky, this.ambientSky, this.starMaterial, this.aerial, this.clouds]) {
      material?.worldToECEFMatrix.copy(this.frame)
    }
  }

  setHour(hour: number): number {
    this.hour = hour
    const date = dateAt(hour)
    getSunDirectionECEF(date, this.skyDirection, this.solarOrigin)
    this.sunDirection.copy(this.skyDirection).transformDirection(this.inverseFrame)
    const elevation = radToDeg(Math.asin(this.sunDirection.y))
    for (const material of [this.sky, this.ambientSky, this.starMaterial, this.aerial, this.clouds]) {
      material?.sunDirection.copy(this.skyDirection)
    }
    const airglow = 1 - smoothstep(elevation, -15, -8)
    const twilight = smoothstep(elevation, -22, -11) * (1 - smoothstep(elevation, -7, 1))
    const coastalHaze = 0.095 * smoothstep(elevation, -1, 17)
    const warmHorizon = smoothstep(elevation, -11, 1) * (1 - 0.70 * smoothstep(elevation, 8, 40))
    for (const material of [this.sky, this.ambientSky]) {
      material.uniforms.airglow.value = airglow
      material.uniforms.twilight.value = twilight
      material.uniforms.coastalHaze.value = coastalHaze
      material.uniforms.warmHorizon.value = warmHorizon
    }
    this.sky.uniforms.clearSky.value = smoothstep(elevation, -0.4, 5)
    if (this.textures) {
      getSunLightColor(this.textures.transmittanceTexture, this.solarOrigin, this.skyDirection, this.sunIrradiance)
      // Scene-linear conversion used for both the directional light and the ocean BRDF.
      this.sunIrradiance.multiplyScalar(3.1 * smoothstep(elevation, -0.5, 0.2))
      const lowSun = 1 - smoothstep(elevation, 9, 35)
      this.sunIrradiance.g *= 1 - 0.036 * lowSun
      this.sunIrradiance.b *= 1 - 0.10 * lowSun
      this.skyMesh.visible = true
    }
    if (this.stars) {
      this.starMaterial.intensity = 1.65 * (1 - smoothstep(elevation, -18, -10))
      this.stars.visible = this.starMaterial.intensity > 0
      if (this.stars.visible) {
        getECIToECEFRotationMatrix(date, this.stars.matrix).premultiply(this.inverseFrame)
        this.stars.matrixWorldNeedsUpdate = true
      }
    }
    this.weather?.setLight(hour, elevation, this.sunDirection, this.sunIrradiance)
    return elevation
  }

  /** Sun disk excluded from the probe since direct irradiance is evaluated by the directional light. */
  captureEnvironment(intensity = 2.1, fade = false): void {
    finishSlices(this.environmentSlices(intensity, fade))
  }

  *environmentSlices(intensity: number, fade = false): Generator<void> {
    if (!this.textures || this.disposed) return
    this.cubeCamera.update(this.renderer, this.captureScene)
    yield
    const reuse = this.environmentFaceSize === this.skyCube.width
    const previous = this.environment
    this.finishEnvironmentFade()
    const blend = fade && reuse && previous !== null
    this.environment = this.pmrem.fromCubemap(this.skyCube.texture, reuse && !blend ? previous : null)
    if (blend) this.environmentFade = new EnvironmentFade(this.renderer, previous, this.environment)
    else if (!reuse) previous?.dispose()
    this.environmentFaceSize = this.skyCube.width
    this.scene.environment = this.filteredReflection
    this.scene.environmentIntensity = intensity
  }

  get fading(): boolean { return this.environmentFade !== null }

  advanceEnvironment(dt: number): void {
    if (this.environmentFade && !this.environmentFade.step(dt)) this.finishEnvironmentFade()
  }

  private finishEnvironmentFade(): void {
    if (!this.environmentFade) return
    this.scene.environment = this.environment?.texture ?? null
    this.environmentFade.dispose()
    this.environmentFade = null
  }

  *upload(): Generator<void> {
    for (const texture of Object.values(this.textures ?? {})) {
      if (texture) this.renderer.initTexture(texture)
      yield
    }
  }

  setProbeSize(size: number): void {
    if (size === this.skyCube.width) return
    this.skyCube.setSize(size, size)
  }

  get reflection(): THREE.CubeTexture { return this.skyCube.texture }
  get filteredReflection(): THREE.CubeTexture | null { return this.environmentFade?.target.texture ?? this.environment?.texture ?? null }

  /** Photo lighting uses the same scene-linear atmosphere, with a finite disk for direct sunlight. */
  get photoSky() {
    return {
      ambient: this.skyCube.texture,
      sunDirection: this.sunDirection.clone(),
      sunAngularRadius: AtmosphereParameters.DEFAULT.sunAngularRadius,
    }
  }

  dispose(): void {
    this.disposed = true
    this.skyMesh.removeFromParent()
    this.stars?.removeFromParent()
    this.stars?.geometry.dispose()
    this.starMaterial.dispose()
    this.skyGeometry.dispose()
    this.sky.dispose()
    this.ambientSky.dispose()
    this.pmrem.dispose()
    this.finishEnvironmentFade()
    this.environment?.dispose()
    this.skyCube.dispose()
    if (this.textures) for (const texture of Object.values(this.textures)) texture?.dispose()
  }
}
