import * as THREE from 'three'
import { shorelineGLSL, type Coast } from './coastalSite'

const cloudReflectionRoughness = 0.52

// A small periodic slope map. The second, rotated sample breaks up the repeating swell.
function swellNormals(): THREE.DataTexture {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  const waves = [[2, 5, 0.31], [3, 7, 0.24], [-3, 7, 0.22], [6, 10, 0.19], [-5, 12, 0.18], [-11, 9, 0.12], [17, 21, 0.09], [7, -16, 0.12]]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let nx = 0, nz = 0
    for (const [kx, kz, amplitude] of waves) {
      const slope = Math.cos((kx * x + kz * y) * 2 * Math.PI / size + kx) * amplitude / Math.hypot(kx, kz)
      nx += kx * slope
      nz += kz * slope
    }
    const i = (y * size + x) * 4
    data[i] = Math.round(127.5 + 82 * nx)
    data[i + 1] = Math.round(127.5 + 82 * nz)
    data[i + 2] = 255
    data[i + 3] = 255
  }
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

        float foamCrest(float d, float width, float aa) {
          return 1.0 - smoothstep(width * 0.25, width + aa, abs(d));
        }
        varying vec3 vWorldPosition;
        varying vec2 vCoast;

        void main() {
          vec3 eye = cameraPosition - vWorldPosition;
          float distanceToEye = length(eye);
          vec3 V = eye / distanceToEye;
          vec2 p = vWorldPosition.xz * 0.0046;
          vec2 waveWarp = texture2D(swell, p * 0.31 + vec2(0.27, 0.09)).rg - 0.5;
          vec2 longSwell = texture2D(swell, p + waveWarp * 0.33 + time * vec2(0.008, -0.029)).rg * 2.0 - 1.0;
          mat2 crossWind = mat2(0.8, -0.6, 0.6, 0.8);
          vec2 ripples = texture2D(swell, crossWind * p * 4.7 + time * vec2(0.036, -0.048)).rg * 2.0 - 1.0;
          vec2 slope = 0.112 * longSwell + 0.027 * ripples;
          vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
          float NoV = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.0204 + 0.9796 * pow(1.0 - NoV, 5.0);
          vec3 R = reflect(-V, N);
          R.y = max(R.y, 0.015);
          vec3 reflection = textureCube(sky, R).rgb;
          if (reflectionLod > 0.0) {
            // Swells steer the reflected ray while the prefiltered mip integrates smaller wave slopes.
            vec3 roughRay = mix(R, N, ${(cloudReflectionRoughness ** 4).toFixed(4)});
            vec3 clouds = textureLod(reflectionSky, roughRay, reflectionLod).rgb;
            reflection = mix(reflection, clouds, 0.22);
          }
          vec3 skyLight = textureCube(sky, vec3(0.0, 1.0, 0.0)).rgb;
          vec3 illumination = skyLight * 2.2 + sunIrradiance * 0.17 * max(sunDirection.y, 0.0);
          ${coast ? `
          float across = vCoast.x;
          float offshore = vCoast.y - shoreBase - (${shorelineGLSL});` : 'float offshore = vCoast.y;'}
          float shallows = 1.0 - smoothstep(1.0, 52.0, offshore);
          vec3 water = mix(vec3(0.012, 0.056, 0.085), vec3(0.043, 0.159, 0.157), shallows) * illumination;
          water *= 1.0 + 0.23 * longSwell.x + 0.09 * ripples.y;
          // GGX microfacets broaden the reflection of the finite sun into a glitter path.
          vec3 H = normalize(V + sunDirection);
          float NoH = max(dot(N, H), 0.0);
          float a2 = 0.0025;
          float d = 1.0 + NoH * NoH * (a2 - 1.0);
          float glitter = min(9.0, 0.038 * a2 / (d * d)) * smoothstep(0.0, 0.065, sunDirection.y);
          vec3 color = mix(water, reflection, fresnel * 0.66) + sunIrradiance * glitter;
          ${coast ? `
          // Shoaling waves break in several staggered lines over the sand shelf.
          float aa = clamp(fwidth(offshore) * 0.5, 0.05, 0.65);
          vec2 foamNoise = texture2D(swell, vCoast * vec2(0.019, 0.056) + vec2(time * 0.018, 0.03)).rg;
          float runup = 1.25 + 0.6 * sin(time * 0.55 + across * 0.081) + (foamNoise.r - 0.5) * 1.7;
          float swellPhase = offshore + 0.85 * time + 2.4 * sin(across * 0.08) + 1.1 * sin(across * 0.31);
          float breaker = mod(swellPhase + 5.0, 10.0) - 5.0;
          float lace = smoothstep(0.39, 0.66, foamNoise.r * 0.8 + 0.28 * foamNoise.g);
          float swash = foamCrest(offshore - runup, 1.35 + 1.2 * lace, aa);
          float wrapping = foamCrest(breaker, 0.55 + 1.20 * lace, aa);
          float breaking = smoothstep(0.43, 0.60, foamNoise.r + 0.045 * sin(across * 0.47));
          float insideSurf = smoothstep(2.0, 6.0, offshore) * (1.0 - smoothstep(12.0, 31.0, offshore));
          float backwash = (1.0 - smoothstep(1.2, 4.5, abs(offshore - runup))) * lace * 0.25;
          float foam = clamp(swash * (0.47 + 0.45 * lace) + wrapping * breaking * insideSurf * 0.76 + backwash, 0.0, 0.91);
          color = mix(color, illumination * vec3(0.60, 0.71, 0.71), foam);` : ''}
          // Coastal aerosol evens out the far water as the view approaches the horizon.
          vec3 horizon = textureCube(sky, vec3(-V.x, 0.009, -V.z)).rgb;
          color = mix(color, horizon, 1.0 - exp(-distanceToEye * distanceHaze));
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
        shoreBase: { value: (coast?.shoreBase ?? seaOrigin) - seaOrigin },
      },
    })
    this.uniforms.swell.value = this.normals
  }

  setAtmosphere(direction: THREE.Vector3, irradiance: THREE.Color, low: boolean): void {
    this.uniforms.sunDirection.value.copy(direction)
    this.uniforms.sunIrradiance.value.copy(irradiance)
    this.uniforms.distanceHaze.value = low ? 0.00045 : 0.00019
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
