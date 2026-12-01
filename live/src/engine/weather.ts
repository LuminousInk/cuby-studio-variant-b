import * as THREE from 'three'
import { makeCoast } from '../landscape/coastalSite'
import { oceanLevel } from '../landscape/terrain'
import type { SiteSpec } from '../model/spec'

export const SKY_MODES = ['Clear', 'Fair', 'Marine layer'] as const
export type SkyMode = typeof SKY_MODES[number]
export const DEFAULT_SKY: SkyMode = 'Fair'

export function marineStrength(hour: number): number {
  return 1 - THREE.MathUtils.smoothstep(hour, 7.5, 11)
}

/** Pack cumulus, cirrus and the cumulus lighting gradient into one mipmapped texture. */
function cloudDensityTexture(): THREE.DataTexture {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  const random = (x: number, y: number, seed: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  function noise(x: number, y: number, across: number, along: number, seed: number) {
    const u = THREE.MathUtils.euclideanModulo(x, 1) * across
    const v = THREE.MathUtils.euclideanModulo(y, 1) * along
    const i = Math.floor(u), j = Math.floor(v)
    const a = u - i, b = v - j
    const sx = a * a * (3 - 2 * a), sy = b * b * (3 - 2 * b)
    const nextI = (i + 1) % across, nextJ = (j + 1) % along
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(random(i, j, seed), random(nextI, j, seed), sx),
      THREE.MathUtils.lerp(random(i, nextJ, seed), random(nextI, nextJ, seed), sx), sy,
    )
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = (y * size + x) * 4
      const warp = noise(u, v, 4, 5, 67) - 0.5
      const core = noise(u + warp * 0.07, v - warp * 0.09, 8, 10, 13)
      const lobes = noise(u, v, 23, 24, 71)
      const edge = noise(u, v, 51, 58, 31)
      data[i] = Math.round(255 * (0.63 * core + 0.23 * lobes + 0.07 * edge + 0.07 * (warp + 0.5)))
      // Wind shear stretches the ice filaments into irregular banks.
      const bend = v + 0.085 * (noise(u, v, 4, 6, 53) - 0.5)
      const bank = noise(u, v, 4, 5, 32)
      const filaments = 0.50 * noise(u, bend, 5, 18, 17) + 0.30 * noise(u, bend, 11, 40, 41)
        + 0.20 * noise(u, bend, 23, 82, 12)
      data[i + 1] = Math.round(255 * (0.43 * bank + 0.57 * filaments))
    }
  }
  const density = (x: number, y: number) => data[4 * ((y + size) % size * size + (x + size) % size)]
  const step = 4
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
    weatherFair: new THREE.Uniform(0),
    weatherMarine: new THREE.Uniform(0),
    weatherDrift: new THREE.Uniform(new THREE.Vector2()),
    // xy point offshore, z is the leading edge and w is sea level.
    weatherCoast: new THREE.Uniform(new THREE.Vector4()),
  }
  mode: SkyMode = DEFAULT_SKY
  private coastal = false

  setSite(site: SiteSpec): void {
    const coast = makeCoast(site)
    this.coastal = coast !== null
    if (coast) this.uniforms.weatherCoast.value.set(
      Math.sin(coast.angle), Math.cos(coast.angle), coast.shoreBase + 1100, oceanLevel(site),
    )
  }

  setLight(hour: number, elevation: number, sun: THREE.Vector3, direct: THREE.Color): void {
    this.uniforms.weatherSun.value.copy(sun)
    this.uniforms.weatherDirect.value.copy(direct)
    const daylight = THREE.MathUtils.smoothstep(elevation, -11, 1)
    const midday = THREE.MathUtils.smoothstep(elevation, 20, 49)
    this.uniforms.weatherFair.value = this.mode === 'Clear' ? 0 : daylight * (1 - 0.26 * midday)
    this.uniforms.weatherMarine.value = this.mode === 'Marine layer' && this.coastal
      ? marineStrength(hour) * daylight : 0
  }

  advance(seconds: number): void {
    const drift = this.uniforms.weatherDrift.value
    drift.set((drift.x + 0.00028 * seconds) % 1, (drift.y + 0.00011 * seconds) % 1)
  }

  dispose(): void { this.uniforms.weatherDensity.value.dispose() }
}

export const weatherGLSL = /* glsl */ `
uniform sampler2D weatherDensity;
uniform vec3 weatherSun;
uniform vec3 weatherDirect;
uniform mat3 weatherToWorld;
uniform float weatherFair;
uniform float weatherMarine;
uniform vec2 weatherDrift;
uniform vec4 weatherCoast;

vec3 fairClouds(vec3 sky, vec3 ray) {
  if (weatherFair <= 0.0 || ray.y <= 0.025) return sky;

  mat2 shear = mat2(0.93, -0.37, 0.37, 0.93);
  // Two projected decks share the packed texture. Curvature keeps the
  // projection stable at grazing angles and compresses distant cloud banks.
  vec2 p = shear * ray.xz * (0.16 / (0.25 + ray.y)) + vec2(0.32, 0.43);
  vec4 weather = texture(weatherDensity, p + weatherDrift);
  float ice = texture(weatherDensity, p * 0.68 + vec2(0.41, 0.12) + weatherDrift).g;
  float altitude = smoothstep(0.025, 0.20, ray.y);
  float mass = smoothstep(0.50, 0.75, weather.r);
  float alpha = smoothstep(0.508, 0.647, weather.r) * altitude * weatherFair;
  float gradient = dot(weather.ba * 2.0 - 1.0, shear * weatherSun.xz);
  float daylight = smoothstep(-0.17, 0.24, weatherSun.y);
  float golden = (1.0 - smoothstep(0.16, 0.60, weatherSun.y)) * smoothstep(-0.10, 0.10, weatherSun.y);
  float towardSun = max(dot(ray, weatherSun), 0.0);
  float rim = smoothstep(0.50, 0.63, weather.r) * (1.0 - mass) * smoothstep(0.62, 1.0, towardSun);
  vec3 ambient = mix(vec3(0.049, 0.052, 0.089), vec3(0.23, 0.29, 0.38), daylight);
  vec3 sunlit = weatherDirect * mix(vec3(0.45), vec3(0.52, 0.39, 0.33), golden);
  float light = clamp(0.53 + 1.50 * gradient - 0.40 * mass, 0.14, 0.92);
  vec3 cloud = ambient + sunlit * (light + rim * (0.19 + 0.61 * golden));
  sky = mix(sky, ambient + sunlit * 0.71, smoothstep(0.53, 0.76, ice) * altitude * weatherFair * 0.40);
  return mix(sky, cloud, alpha);
}

vec3 marineClouds(vec3 behind, vec3 eye, vec3 ray, float sceneDistance) {
  float horizon = 1.0 - smoothstep(0.004, 0.038, abs(ray.y));
  if (horizon <= 0.0) return behind;
  float offshore = dot(eye.xz, weatherCoast.xy) - weatherCoast.z;
  float heading = dot(ray.xz, weatherCoast.xy);
  if (offshore < 0.0 && heading < 0.001) return behind;

  // Clip the sightline to the offshore inversion and to the opaque surface behind it.
  float start = heading > 0.001 ? max(0.0, -offshore / heading) : 0.0;
  float finish = min(sceneDistance, 16000.0);
  if (heading < -0.001) finish = min(finish, -offshore / heading);
  float eyeHeight = eye.y - weatherCoast.w;
  float slope = ray.y < 0.0 ? min(ray.y, -0.0001) : max(ray.y, 0.0001);
  float t0 = -eyeHeight / slope;
  float t1 = (85.0 - eyeHeight) / slope;
  start = max(start, min(t0, t1));
  finish = min(finish, max(t0, t1));
  if (start >= finish) return behind;

  float midpoint = (start + finish) * 0.5;
  float edge = smoothstep(0.0, 3600.0, offshore + heading * midpoint);
  float height = eyeHeight + ray.y * midpoint;
  float density = 1.0 - smoothstep(30.0, 85.0, height);
  float opacity = 1.0 - exp(-(finish - start) * 0.00024 * density * edge);
  float alpha = opacity * horizon * weatherMarine * 0.34;
  float forward = max(dot(ray, weatherSun), 0.0);
  float daylight = smoothstep(0.02, 0.30, weatherSun.y);
  vec3 ambient = mix(vec3(0.104, 0.079, 0.061), vec3(0.29, 0.33, 0.39), daylight);
  float forward2 = forward * forward;
  vec3 fog = ambient + weatherDirect * (0.06 + 0.12 * forward2 * forward2 * forward);
  return mix(behind, fog, alpha);
}
`
