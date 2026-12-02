import * as THREE from 'three'
import { mulberry } from '../builder/geo'
import { shorelineGLSL, type Coast } from './coastalSite'

const cloudReflectionRoughness = 0.52

const SWELL_SIZE = 256
let swellPixels: Uint8Array | undefined

/** Sample a Pierson–Moskowitz frequency spectrum and differentiate the resulting periodic heightfield. */
function bakeSwell(): Uint8Array {
  const size = SWELL_SIZE
  const rng = mulberry(4249)
  const tau = 2 * Math.PI
  const count = 44
  const waves: { x: number; z: number; phase: number; energy: number }[] = []
  const bins = new Set<string>()
  for (let i = 0; waves.length < count; i++) {
    const frequency = 0.72 + (0.754877666 * i % 1) * 1.68
    const angle = ((i * 0.618033989) % 1 - 0.5) * THREE.MathUtils.degToRad(140)
    const k = frequency ** 2 * 5.5 // deep-water dispersion, relative to the spectral peak
    const x = Math.round(k * Math.sin(angle)), z = Math.round(k * Math.cos(angle))
    const key = `${x},${z}`
    if (bins.has(key)) continue
    bins.add(key)
    const angularFrequency = Math.sqrt(Math.hypot(x, z) / 5.5)
    const spectrum = angularFrequency ** -5 * Math.exp(-1.25 / angularFrequency ** 4)
    waves.push({ x, z, phase: rng() * tau, energy: Math.sqrt(spectrum * (0.35 + 0.65 * Math.cos(angle) ** 2)) })
  }
  const slopeRms = Math.sqrt(waves.reduce((sum, w) => sum + w.energy ** 2 * (w.x * w.x + w.z * w.z) * 0.5, 0))
  const heightRms = Math.sqrt(waves.reduce((sum, w) => sum + w.energy ** 2 * 0.5, 0))
  const nx = new Float32Array(size * size), nz = new Float32Array(size * size), height = new Float32Array(size * size)
  const cosines = new Float32Array(size), sines = new Float32Array(size)
  for (const wave of waves) {
    for (let x = 0; x < size; x++) {
      const phase = tau * wave.x * x / size + wave.phase
      cosines[x] = Math.cos(phase)
      sines[x] = Math.sin(phase)
    }
    const ax = wave.x * wave.energy / slopeRms, az = wave.z * wave.energy / slopeRms
    const amplitude = wave.energy / heightRms
    for (let y = 0; y < size; y++) {
      const phase = tau * wave.z * y / size, c = Math.cos(phase), s = Math.sin(phase)
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        const slope = cosines[x] * c - sines[x] * s
        nx[i] += ax * slope
        nz[i] += az * slope
        height[i] += amplitude * (sines[x] * c + cosines[x] * s)
      }
    }
  }
  const data = new Uint8Array(size * size * 4)
  const encode = (v: number, scale: number) => Math.round(THREE.MathUtils.clamp(127.5 + v * scale, 0, 255))
  for (let i = 0; i < nx.length; i++) {
    data[i * 4] = encode(nx[i], 61)
    data[i * 4 + 1] = encode(nz[i], 61)
    data[i * 4 + 2] = encode(height[i], 43)
    data[i * 4 + 3] = 255
  }
  return data
}

function swellNormals(): THREE.DataTexture {
  const size = SWELL_SIZE
  const data = swellPixels ??= bakeSwell()
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export class OceanMaterial extends THREE.ShaderMaterial {
  private readonly normals = swellNormals()
  readonly photoMaterial = new THREE.MeshStandardMaterial({ color: '#244b59', roughness: 0.19 })

  constructor(coast: Coast | null = null, seaOrigin = 0) {
    super({
      name: 'ocean',
      vertexShader: /* glsl */ `
        varying vec3 vWorldPosition;
        varying vec2 vCoast;
        void main() {
          vCoast = position.xz;
          vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D swell;
        uniform samplerCube sky;
        uniform samplerCube reflectionSky;
        uniform float reflectionLod;
        uniform vec3 sunDirection;
        uniform vec3 sunIrradiance;
        uniform float time;
        uniform float distanceHaze;
        uniform float shoreBase;
        uniform float phase;
        uniform vec2 coastRotation;

        float foamCrest(float d, float width, float aa) {
          return 1.0 - smoothstep(width * 0.25, width + aa, abs(d));
        }
        varying vec3 vWorldPosition;
        varying vec2 vCoast;

        void main() {
          vec3 eye = cameraPosition - vWorldPosition;
          float distanceToEye = length(eye);
          vec3 V = eye / distanceToEye;
          vec2 p = vCoast * 0.0035;
          vec2 warp = texture2D(swell, p * 0.21 + vec2(0.29, 0.13)).rg - 0.5;
          vec3 longSwell = texture2D(swell, p + warp * 0.21 + time * vec2(0.008, -0.029)).rgb * 2.0 - 1.0;
          mat2 midRotation = mat2(0.48, -0.877, 0.877, 0.48);
          mat2 crossWind = mat2(0.75, 0.661, -0.661, 0.75);
          vec3 midSwell = texture2D(swell, midRotation * p * 2.37 + vec2(0.29, 0.63) + time * vec2(-0.028, -0.041)).rgb * 2.0 - 1.0;
          vec3 chop = texture2D(swell, crossWind * p * 5.83 + vec2(0.71, 0.39) + time * vec2(0.065, -0.068)).rgb * 2.0 - 1.0;
          vec2 slope = 0.087 * longSwell.xy + 0.071 * (midSwell.xy * midRotation) + 0.057 * (chop.xy * crossWind);
          float slopeVariance = dot(slope, slope);
          slope /= 1.0 + distanceToEye * 0.004;
          slope = mat2(coastRotation.y, -coastRotation.x, coastRotation.x, coastRotation.y) * slope;
          vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
          float NoV = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.0204 + 0.9796 * pow(1.0 - NoV, 5.0);
          vec3 R = reflect(-V, N);
          R.y = max(R.y, 0.015);
          vec3 reflection = textureCube(sky, R).rgb;
          if (reflectionLod > 0.0) {
            // Swells steer the reflected ray while the prefiltered mip integrates smaller wave slopes.
            vec3 roughRay = mix(R, N, ${(cloudReflectionRoughness ** 4).toFixed(4)});
            float footprint = 1.65 * (1.0 - exp(-distanceToEye * 0.0015));
            float varianceLod = clamp(slopeVariance * 66.0, 0.0, 1.4);
            vec3 clouds = textureLod(reflectionSky, roughRay, reflectionLod + footprint + varianceLod).rgb;
            reflection = mix(reflection, clouds, 0.41 + 0.10 * smoothstep(50.0, 320.0, distanceToEye));
          }
          vec3 skyLight = textureCube(sky, vec3(0.0, 1.0, 0.0)).rgb;
          vec3 illumination = skyLight * 2.2 + sunIrradiance * 0.17 * max(sunDirection.y, 0.0);
          ${coast ? `
          float across = vCoast.x;
          float offshore = vCoast.y - shoreBase - (${shorelineGLSL});` : 'float offshore = vCoast.y;'}
          float shallows = 1.0 - smoothstep(1.5, 48.0 + 12.0 * longSwell.x, offshore);
          vec3 water = mix(vec3(0.012, 0.056, 0.085), vec3(0.053, 0.136, 0.120), shallows) * illumination;
          water *= 1.0 + 0.105 * longSwell.x + 0.115 * midSwell.y + 0.098 * chop.x;
          // GGX microfacets broaden the reflection of the finite sun into a glitter path.
          vec3 H = normalize(V + sunDirection);
          float NoH = max(dot(N, H), 0.0);
          // Unresolved wave slopes still broaden the glitter path as normals
          // flatten in the distance. Close water retains individual highlights.
          float a2 = mix(0.0023, 0.0082, smoothstep(160.0, 1900.0, distanceToEye));
          float d = 1.0 + NoH * NoH * (a2 - 1.0);
          float glitter = min(6.0, 0.051 * a2 / (d * d)) * smoothstep(0.0, 0.065, sunDirection.y);
          vec3 color = mix(water, reflection, fresnel * 0.66) + sunIrradiance * glitter;
          ${coast ? `
          // The tide leaves a porous swash line, and successive waves break at different distances alongshore.
          float aa = clamp(fwidth(offshore) * 0.5, 0.05, 0.85);
          vec2 foamUV = vCoast * vec2(0.017, 0.034) + vec2(time * 0.013, 0.032);
          vec2 foamDx = dFdx(foamUV), foamDy = dFdy(foamUV);
          float shoreFoam = 0.0;
          if (offshore < 36.0) {
            vec3 foamNoise = textureGrad(swell, foamUV, foamDx, foamDy).rgb;
            float runup = 0.9 + 0.63 * sin(time * 0.47 + across * 0.116) + (foamNoise.r - 0.5) * 4.1;
            float lace = smoothstep(0.35, 0.68, foamNoise.b * 0.77 + foamNoise.g * 0.23);
            float swash = foamCrest(offshore - runup, 1.45 + 1.21 * lace, aa) * (0.30 + 0.59 * lace);
            float incoming = 9.3 + 2.8 * sin(across * 0.091 + time * 0.38) + (foamNoise.r - 0.5) * 6.4;
            float outside = 19.7 + 3.4 * sin(across * 0.068 - time * 0.48) + (foamNoise.g - 0.5) * 9.3;
            float breakers = foamCrest(offshore - incoming, 0.65 + 1.1 * lace, aa) * lace
              + foamCrest(offshore - outside, 0.58 + 0.92 * lace, aa) * smoothstep(0.50, 0.70, foamNoise.r);
            float backwash = (1.0 - smoothstep(1.0, 5.9, abs(offshore - runup))) * lace * 0.32;
            shoreFoam = swash + breakers * 0.62 + backwash;
          }
          float crest = 0.51 * midSwell.b + 0.35 * chop.b + 0.14 * longSwell.b;
          float caps = smoothstep(0.42, 0.62, crest) * smoothstep(0.0012, 0.005, slopeVariance)
            * smoothstep(15.0, 39.0, offshore) * exp(-distanceToEye * 0.0019);
          float foam = clamp(shoreFoam + caps * 0.62, 0.0, 0.92);
          color = mix(color, illumination * vec3(0.60, 0.71, 0.71), foam);
` : ''}
          // Coastal aerosol evens out the far water as the view approaches the horizon.
          vec3 horizon = textureCube(sky, vec3(-V.x, 0.002, -V.z)).rgb;
          float grazingHaze = 1.0 - smoothstep(0.006, 0.076, V.y);
          color = mix(color, horizon, 1.0 - exp(-distanceToEye * distanceHaze * (1.0 + 1.4 * grazingHaze)));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      uniforms: {
        swell: { value: null },
        sky: { value: null },
        reflectionSky: { value: null },
        reflectionLod: { value: 0 },
        sunDirection: { value: new THREE.Vector3(0, 1, 0) },
        sunIrradiance: { value: new THREE.Color(0) },
        time: { value: 0 },
        distanceHaze: { value: 0 },
        phase: { value: coast?.phase ?? 0 },
        coastRotation: { value: new THREE.Vector2(Math.sin(coast?.angle ?? 0), Math.cos(coast?.angle ?? 0)) },
        shoreBase: { value: (coast?.shoreBase ?? seaOrigin) - seaOrigin },
      },
    })
    this.uniforms.swell.value = this.normals
  }

  setAtmosphere(direction: THREE.Vector3, irradiance: THREE.Color, low: boolean): void {
    this.uniforms.sunDirection.value.copy(direction)
    this.uniforms.sunIrradiance.value.copy(irradiance)
    this.uniforms.distanceHaze.value = low ? 0.00042 : 0.00018
  }

  setReflection(sky: THREE.CubeTexture, filtered: THREE.CubeTexture | null): void {
    this.uniforms.sky.value = sky
    this.uniforms.reflectionSky.value = filtered
    // Invert PMREMGenerator.lodToRoughness, as in three's physical material.
    const roughness = cloudReflectionRoughness
    this.uniforms.reflectionLod.value = filtered ? (filtered.mipmaps.length - 1) * roughness * (2 - roughness) : 0
  }

  advance(dt: number): void { this.uniforms.time.value += dt }

  override dispose(): void {
    this.normals.dispose()
    this.photoMaterial.dispose()
    super.dispose()
  }
}
