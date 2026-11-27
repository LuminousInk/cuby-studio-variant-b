import * as THREE from 'three'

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

  constructor() {
    super({
      name: 'ocean',
      vertexShader: /* glsl */ `
        varying vec3 vWorldPosition;
        varying float vOffshore;
        void main() {
          vOffshore = position.z;
          vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D swell;
        uniform samplerCube sky;
        uniform vec3 sunDirection;
        uniform vec3 sunIrradiance;
        uniform float time;
        uniform float marineHaze;
        varying vec3 vWorldPosition;
        varying float vOffshore;

        void main() {
          vec3 eye = cameraPosition - vWorldPosition;
          float distanceToEye = length(eye);
          vec3 V = eye / distanceToEye;
          vec2 p = vWorldPosition.xz * 0.0046;
          vec2 phase = texture2D(swell, p * 0.31 + vec2(0.27, 0.09)).rg - 0.5;
          vec2 longSwell = texture2D(swell, p + phase * 0.33 + time * vec2(0.008, -0.029)).rg * 2.0 - 1.0;
          mat2 crossWind = mat2(0.8, -0.6, 0.6, 0.8);
          vec2 ripples = texture2D(swell, crossWind * p * 4.7 + time * vec2(0.036, -0.048)).rg * 2.0 - 1.0;
          vec2 slope = 0.056 * longSwell + 0.027 * ripples;
          vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
          float NoV = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = 0.0204 + 0.9796 * pow(1.0 - NoV, 5.0);
          vec3 R = reflect(-V, N);
          R.y = max(R.y, 0.015);
          vec3 reflection = textureCube(sky, R).rgb;
          vec3 skyLight = textureCube(sky, vec3(0.0, 1.0, 0.0)).rgb;
          vec3 illumination = skyLight * 2.2 + sunIrradiance * 0.17 * max(sunDirection.y, 0.0);
          float shallows = 1.0 - smoothstep(8.0, 75.0, vOffshore);
          vec3 water = mix(vec3(0.022, 0.073, 0.089), vec3(0.065, 0.13, 0.136), shallows) * illumination;
          // GGX microfacets broaden the reflection of the finite sun into a glitter path.
          vec3 H = normalize(V + sunDirection);
          float NoH = max(dot(N, H), 0.0);
          float a2 = 0.0025;
          float d = 1.0 + NoH * NoH * (a2 - 1.0);
          float glitter = min(9.0, 0.038 * a2 / (d * d)) * smoothstep(0.0, 0.065, sunDirection.y);
          vec3 color = mix(water, reflection, fresnel) + sunIrradiance * glitter;
          // Coastal aerosol evens out the far water as the view approaches the horizon.
          vec3 horizon = textureCube(sky, vec3(-V.x, 0.009, -V.z)).rgb;
          color = mix(color, horizon, 1.0 - exp(-distanceToEye * marineHaze));
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      uniforms: {
        swell: { value: null },
        sky: { value: null },
        sunDirection: { value: new THREE.Vector3(0, 1, 0) },
        sunIrradiance: { value: new THREE.Color(0) },
        time: { value: 0 },
        marineHaze: { value: 0 },
      },
    })
    this.uniforms.swell.value = this.normals
  }

  setAtmosphere(sky: THREE.CubeTexture, direction: THREE.Vector3, irradiance: THREE.Color, low: boolean): void {
    this.uniforms.sky.value = sky
    this.uniforms.sunDirection.value.copy(direction)
    this.uniforms.sunIrradiance.value.copy(irradiance)
    this.uniforms.marineHaze.value = low ? 0.00045 : 0.00019
  }

  advance(dt: number): void { this.uniforms.time.value += dt }

  override dispose(): void {
    this.normals.dispose()
    this.photoMaterial.dispose()
    super.dispose()
  }
}
