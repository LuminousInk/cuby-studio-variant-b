import * as THREE from 'three'
import { assetUrl } from './materials'

// Fixed capture origin and a far shell give the photograph slight world-space
// parallax. The terrain shader uses the same projection where the parcel ends.
export const laBackplateGLSL = /* glsl */ `
  uniform sampler2D uLaBackplate;
  uniform bool uLaBackplateOn;
  uniform vec3 uLaBackplateGrade;

  float laExteriorWeight(float eyeDistance) {
    return smoothstep(6.5, 19.0, eyeDistance);
  }

  vec3 laExterior(vec3 eye, vec3 ray) {
    vec3 offset = eye - vec3(8.0, 1.8, 0.0);
    float along = dot(offset, ray);
    float distance = sqrt(max(along * along + 57600.0 - dot(offset, offset), 0.0)) - along;
    vec3 radial = normalize(offset + max(1.0, distance) * ray);
    vec2 uv = vec2(0.5 + atan(radial.x, radial.z) * 0.159154943,
                   0.5 + asin(clamp(radial.y, -1.0, 1.0)) * 0.318309886);
    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    // Longitude wraps at the rear facade. Keep the local mip footprint there.
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    return textureGrad(uLaBackplate, uv, dx, dy).rgb * uLaBackplateGrade;
  }
`

export class LaBackplate {
  readonly uniforms = {
    uLaBackplate: new THREE.Uniform<THREE.Texture | null>(null),
    uLaBackplateOn: new THREE.Uniform(false),
    uLaBackplateGrade: new THREE.Uniform(new THREE.Vector3()),
  }
  private request?: Promise<void>

  prepare(): Promise<void> {
    if (this.request) return this.request
    const request = new THREE.TextureLoader().loadAsync(assetUrl('hdri/la-window.webp')).then((texture) => {
      if (this.request !== request) { texture.dispose(); return }
      texture.colorSpace = THREE.SRGBColorSpace
      texture.wrapS = THREE.RepeatWrapping
      texture.anisotropy = 2
      this.uniforms.uLaBackplate.value = texture
    }).catch((error: unknown) => {
      if (this.request === request) {
        this.request = undefined
        console.warn('LA window panorama unavailable', error)
      }
    })
    return this.request = request
  }

  setView(interior: boolean): boolean {
    const active = interior && this.uniforms.uLaBackplate.value !== null
    this.uniforms.uLaBackplateOn.value = active
    return active
  }

  setLight(daylight: number, golden: number): void {
    const warm = daylight * golden
    this.uniforms.uLaBackplateGrade.value.set(
      THREE.MathUtils.lerp(0.018, 0.41, daylight) - 0.085 * warm,
      THREE.MathUtils.lerp(0.024, 0.40, daylight) - 0.12 * warm,
      THREE.MathUtils.lerp(0.041, 0.43, daylight) - 0.16 * warm,
    )
  }

  clear(): void {
    this.request = undefined
    this.uniforms.uLaBackplate.value?.dispose()
    this.uniforms.uLaBackplate.value = null
    this.uniforms.uLaBackplateOn.value = false
  }
}
