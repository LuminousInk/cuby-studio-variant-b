import * as THREE from 'three'
import { makeCoast } from '../landscape/coastalSite'
import { oceanLevel } from '../landscape/terrain'
import type { SiteSpec } from '../model/spec'

export const SKY_MODES = ['Clear', 'Fair', 'Marine layer'] as const
export type SkyMode = typeof SKY_MODES[number]
export const DEFAULT_SKY: SkyMode = 'Fair'

export function marineStrength(hour: number): number {
  return 1 - THREE.MathUtils.smoothstep(hour, 8, 11.75)
}

/** Pack periodic cloud density, detail and two lighting gradients into one sample. */
function cloudDensityTexture(): THREE.DataTexture {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  const random = (x: number, y: number, seed: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  function noise(x: number, y: number, cells: number, seed: number) {
    const u = x * cells, v = y * cells
    const i = Math.floor(u), j = Math.floor(v)
    const a = u - i, b = v - j
    const sx = a * a * (3 - 2 * a), sy = b * b * (3 - 2 * b)
    const nextI = (i + 1) % cells, nextJ = (j + 1) % cells
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(random(i, j, seed), random(nextI, j, seed), sx),
      THREE.MathUtils.lerp(random(i, nextJ, seed), random(nextI, nextJ, seed), sx), sy,
    )
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = (y * size + x) * 4
      data[i] = Math.round(255 * (
        0.43 * noise(u, v, 5, 32) + 0.28 * noise(u, v, 11, 17) + 0.17 * noise(u, v, 23, 41) +
        0.085 * noise(u, v, 57, 12) + 0.035 * noise(u, v, 89, 83)
      ))
      data[i + 1] = Math.round(255 * (0.60 * noise(u, v, 12, 91) + 0.27 * noise(u, v, 28, 13) + 0.13 * noise(u, v, 67, 47)))
    }
  }
  const density = (x: number, y: number) => data[4 * ((y + size) % size * size + (x + size) % size)]
  const step = 6
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      data[i + 2] = Math.round(127.5 + (density(x - step, y) - density(x + step, y)) * 0.5)
      data[i + 3] = Math.round(127.5 + (density(x, y - step) - density(x, y + step)) * 0.5)
    }
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export class SkyWeather {
  readonly uniforms = {
    weatherDensity: new THREE.Uniform(cloudDensityTexture()),
    weatherSun: new THREE.Uniform(new THREE.Vector3(0, 1, 0)),
    weatherDirect: new THREE.Uniform(new THREE.Color(0)),
    weatherToWorld: new THREE.Uniform(new THREE.Matrix3()),
    weatherWind: new THREE.Uniform(new THREE.Vector2(0.18, 0.57)),
    weatherFair: new THREE.Uniform(0),
    weatherMarine: new THREE.Uniform(0),
    // xy point offshore, z is the leading edge and w is sea level.
    weatherCoast: new THREE.Uniform(new THREE.Vector4()),
  }
  mode: SkyMode = DEFAULT_SKY
  private coastal = false

  setSite(site: SiteSpec): void {
    const coast = makeCoast(site)
    this.coastal = coast !== null
    if (coast) this.uniforms.weatherCoast.value.set(
      Math.sin(coast.angle), Math.cos(coast.angle), coast.shoreBase + 260, oceanLevel(site),
    )
  }

  setLight(hour: number, elevation: number, sun: THREE.Vector3, direct: THREE.Color): void {
    this.uniforms.weatherSun.value.copy(sun)
    this.uniforms.weatherDirect.value.copy(direct)
    const daylight = THREE.MathUtils.smoothstep(elevation, -5, 4)
    this.uniforms.weatherFair.value = this.mode === 'Clear' ? 0 : daylight
    this.uniforms.weatherMarine.value = this.mode === 'Marine layer' && this.coastal
      ? marineStrength(hour) * daylight : 0
  }

  advance(dt: number): void {
    // Drift the cloud field slowly enough for still-camera accumulation.
    const wind = this.uniforms.weatherWind.value
    wind.x = (wind.x - dt * 0.00042) % 1
    wind.y = (wind.y + dt * 0.00019) % 1
  }

  dispose(): void { this.uniforms.weatherDensity.value.dispose() }
}

export const weatherGLSL = /* glsl */ `
uniform sampler2D weatherDensity;
uniform vec3 weatherSun;
uniform vec3 weatherDirect;
uniform mat3 weatherToWorld;
uniform vec2 weatherWind;
uniform float weatherFair;
uniform float weatherMarine;
uniform vec4 weatherCoast;

vec3 fairClouds(vec3 sky, vec3 eye, vec3 ray) {
  if (weatherFair <= 0.0 || ray.y < 0.018) return sky;

  // Stereographic projection keeps cloud outlines rounded at low viewing angles.
  vec2 p = ray.xz / (1.0 + ray.y) * 1.28 + eye.xz * 0.000075 + weatherWind;
  vec4 weather = texture(weatherDensity, p);
  float field = weather.r + 0.095 * (weather.g - 0.5);
  float density = smoothstep(0.55, 0.68, field);
  float alpha = smoothstep(0.0, 0.58, density) * smoothstep(0.018, 0.13, ray.y) * weatherFair;
  float towardSun = dot(weather.ba * 2.0 - 1.0, weatherSun.xz);
  float relief = clamp(0.62 + 3.25 * towardSun + (weather.g - 0.5) * 0.26 - density * 0.38, 0.14, 1.0);
  float daylight = smoothstep(-0.09, 0.27, weatherSun.y);
  vec3 indirect = mix(vec3(0.032, 0.044, 0.073), vec3(0.21, 0.25, 0.32), daylight);
  vec3 cloud = indirect * (0.69 + 0.38 * relief) + weatherDirect * (0.15 + 0.44 * relief) * (0.54 + 0.46 * daylight);
  return mix(sky, cloud, alpha * (0.55 + 0.41 * smoothstep(0.05, 0.65, ray.y)));
}

vec3 marineClouds(vec3 behind, vec3 eye, vec3 ray, float sceneDistance) {
  if (weatherMarine <= 0.0 || ray.y > 0.48) return behind;
  float offshore = dot(eye.xz, weatherCoast.xy) - weatherCoast.z;
  float heading = dot(ray.xz, weatherCoast.xy);
  if (offshore < 0.0 && heading < 0.001) return behind;

  // Clip the ray against the offshore half-plane and the low inversion over the water.
  float start = heading > 0.001 ? max(0.0, -offshore / heading) : 0.0;
  float finish = min(sceneDistance, 14000.0);
  if (heading < -0.001) finish = min(finish, -offshore / heading);
  if (start >= finish) return behind;

  // Raise and lower the inversion along the coast so its top has a soft, broken silhouette.
  vec2 p = eye.xz + ray.xz * max(1250.0, start);
  vec2 noise = texture(weatherDensity, p * vec2(0.00019, 0.00027) + weatherWind).rg;
  float floorY = weatherCoast.w - 14.0;
  float topY = weatherCoast.w + 116.0 + 124.0 * noise.g;
  float slope = abs(ray.y) < 0.0001 ? 0.0001 : ray.y;
  float t0 = (floorY - eye.y) / slope;
  float t1 = (topY - eye.y) / slope;
  start = max(start, min(t0, t1));
  finish = min(finish, max(t0, t1));
  if (start >= finish) return behind;

  float sampleDistance = start + min(2500.0, (finish - start) * 0.42);
  float edge = smoothstep(0.0, 1100.0, offshore + heading * sampleDistance + noise.r * 480.0);
  float height = (eye.y + ray.y * sampleDistance - floorY) / (topY - floorY);
  float density = (0.28 + 1.18 * noise.r) * (1.0 - smoothstep(0.55, 1.0, height) * 0.72);
  float alpha = (1.0 - exp2(-(finish - start) * 0.0016 * density * edge * weatherMarine)) * 0.97;
  float forward = max(dot(ray, weatherSun), 0.0);
  float daylight = smoothstep(-0.10, 0.24, weatherSun.y);
  vec3 ambient = mix(vec3(0.076, 0.103, 0.15), vec3(0.29, 0.33, 0.39), daylight);
  float forward2 = forward * forward;
  vec3 fog = ambient * (0.81 + 0.34 * noise.g) + weatherDirect * (0.095 + 0.19 * forward2 * forward2 * forward);
  return mix(behind, fog, alpha);
}
`
