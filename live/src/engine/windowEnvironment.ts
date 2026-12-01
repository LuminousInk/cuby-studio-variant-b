import * as THREE from 'three'

const NIGHT_TINT = new THREE.Color('#91a8cf')
const DAY_TINT = new THREE.Color('#d2e3ef')

/** Blend the current atmosphere and a static, box-projected site probe over the visible rooms. */
export class WindowEnvironment {
  private target: THREE.WebGLRenderTarget | null = null
  private readonly origin = new THREE.Uniform(new THREE.Vector3())
  private readonly min = new THREE.Uniform(new THREE.Vector3())
  private readonly max = new THREE.Uniform(new THREE.Vector3())
  private readonly tint = new THREE.Uniform(new THREE.Color())
  private readonly enabled = new THREE.Uniform(false)
  private readonly sky = new THREE.Uniform<THREE.Texture | null>(null)
  private readonly skyGain = new THREE.Uniform(0)
  private readonly daylight = new THREE.Uniform(0)
  private readonly interior = new THREE.Uniform(false)
  private readonly nightReflection = new THREE.Uniform(0)
  private readonly roomOrigin = new THREE.Uniform(new THREE.Vector3())
  private readonly roomMin = new THREE.Uniform(new THREE.Vector3())
  private readonly roomMax = new THREE.Uniform(new THREE.Vector3())
  private readonly roomProbe = new THREE.Uniform<THREE.Texture | null>(null)
  private readonly roomProbeReady = new THREE.Uniform(false)

  constructor(private readonly glass: THREE.MeshStandardMaterial, roomSide: THREE.Uniform<boolean>) {
    glass.customProgramCacheKey = () => 'architectural-glazing'
    glass.onBeforeCompile = (shader) => {
      shader.uniforms.uWindowProbeOrigin = this.origin
      shader.uniforms.uWindowProbeMin = this.min
      shader.uniforms.uWindowProbeMax = this.max
      shader.uniforms.uWindowProbeTint = this.tint
      shader.uniforms.uWindowProbeEnabled = this.enabled
      shader.uniforms.uWindowRoomSide = roomSide
      shader.uniforms.uWindowSky = this.sky
      shader.uniforms.uWindowSkyGain = this.skyGain
      shader.uniforms.uWindowDaylight = this.daylight
      shader.uniforms.uWindowInterior = this.interior
      shader.uniforms.uWindowNightReflection = this.nightReflection
      shader.uniforms.uWindowRoomOrigin = this.roomOrigin
      shader.uniforms.uWindowRoomMin = this.roomMin
      shader.uniforms.uWindowRoomMax = this.roomMax
      shader.uniforms.uWindowRoomProbe = this.roomProbe
      shader.uniforms.uWindowRoomProbeReady = this.roomProbeReady
      shader.vertexShader = 'varying vec3 vPanePosition;\n' + shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 panePosition = vec4( transformed, 1.0 );
        #ifdef USE_BATCHING
          panePosition = batchingMatrix * panePosition;
        #endif
        #ifdef USE_INSTANCING
          panePosition = instanceMatrix * panePosition;
        #endif
        vPanePosition = ( modelMatrix * panePosition ).xyz;`,
      )
      shader.fragmentShader = `
        varying vec3 vPanePosition;
        uniform vec3 uWindowProbeOrigin;
        uniform vec3 uWindowProbeMin;
        uniform vec3 uWindowProbeMax;
        uniform vec3 uWindowProbeTint;
        uniform bool uWindowProbeEnabled;
        uniform bool uWindowRoomSide;
        uniform samplerCube uWindowSky;
        uniform float uWindowSkyGain;
        uniform float uWindowDaylight;
        uniform bool uWindowInterior;
        uniform float uWindowNightReflection;
        uniform vec3 uWindowRoomOrigin;
        uniform vec3 uWindowRoomMin;
        uniform vec3 uWindowRoomMax;
        uniform samplerCube uWindowRoomProbe;
        uniform bool uWindowRoomProbeReady;
      ` + shader.fragmentShader
        .replace('#include <opaque_fragment>', `
          float grazing = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
          // Schlick reflectance for two dielectric panes, with a low-emissivity coating.
          float pane = mix(0.086, 1.0, grazing);
          float fresnel = (2.0 * pane) / (1.0 + pane);
          bool siteSide = gl_FrontFacing && !uWindowRoomSide;
          outgoingLight = vec3(0.0);
          if (siteSide) {
            #ifdef ENVMAP_TYPE_PMREM
              vec3 ray = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, normal), viewMatrix);
              float mip = roughnessToMip(0.035);
              float skyWeight = uWindowProbeEnabled ? smoothstep(0.015, 0.14, ray.y) : 1.0;
              vec3 reflection = vec3(0.0);
              if (skyWeight > 0.0) {
                reflection = textureLod(uWindowSky, ray, mip).rgb * uWindowSkyGain * skyWeight;
              }
              if (skyWeight < 1.0) {
                // Finite proxy for the yard, following drei's MIT-licensed box-projected environment.
                vec3 face = mix(uWindowProbeMin, uWindowProbeMax, step(0.0, ray));
                vec3 distances = abs(face - vPanePosition) / max(abs(ray), vec3(0.0001));
                float distanceToBox = min(distances.x, min(distances.y, distances.z));
                vec3 probeRay = vPanePosition + ray * distanceToBox - uWindowProbeOrigin;
                vec3 site = textureLod(envMap, normalize(probeRay), mip).rgb;
                reflection += (1.0 - skyWeight) * site * envMapIntensity * uWindowProbeTint;
              }
              outgoingLight = reflection * fresnel;
            #endif
            // Absorption through both panes increases with path length. The opaque
            // scene behind the pane supplies the actual parallax, furniture and lamps.
            diffuseColor.a = 1.0 - (1.0 - fresnel) * mix(0.94, 0.72, uWindowDaylight);
          } else {
            diffuseColor.a = 0.032 + 0.24 * grazing;
            if (uWindowInterior) {
              // Low-iron glazing. The day view is governed by the transmitted
              // scene; the room reflected in dark glass becomes visible at night.
              float reflectance = 0.018 + 0.16 * grazing;
              diffuseColor.a = reflectance;
              #ifdef ENVMAP_TYPE_PMREM
                if (uWindowRoomProbeReady && uWindowNightReflection > 0.0) {
                  vec3 ray = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, normal), viewMatrix);
                  vec3 face = mix(uWindowRoomMin, uWindowRoomMax, step(0.0, ray));
                  vec3 distances = max(vec3(0.05), (face - vPanePosition) * sign(ray)) / max(abs(ray), vec3(0.0001));
                  float hit = min(distances.x, min(distances.y, distances.z));
                  vec3 projected = normalize(vPanePosition + ray * hit - uWindowRoomOrigin);
                  vec3 room = textureLod(uWindowRoomProbe, projected, roughnessToMip(0.095)).rgb;
                  outgoingLight = min(room, vec3(0.85)) * (reflectance + 0.035) * uWindowNightReflection;
                }
              #endif
            }
          }
          #include <opaque_fragment>`)
        // Reflection is already weighted. The blend factors supply the transmitted component.
        .replace('#include <premultiplied_alpha_fragment>', '')
    }
  }

  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, bounds: THREE.Box3, eye: readonly number[],
    size: number, hidden: THREE.Object3D[]): void {
    const center = bounds.getCenter(new THREE.Vector3())
    const forward = new THREE.Vector3(eye[0] - center.x, 0, eye[2] - center.z).normalize()
    const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5)
    const distance = Math.min(half.x / Math.max(Math.abs(forward.x), 0.001), half.z / Math.max(Math.abs(forward.z), 0.001))
    this.origin.value.copy(center).addScaledVector(forward, distance + 2)
    this.origin.value.y = Math.max(bounds.min.y + 1.8, Math.min(eye[1], bounds.max.y - 0.3))
    this.setBounds(bounds)
    const cube = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, generateMipmaps: false,
    })
    const camera = new THREE.CubeCamera(0.1, 180, cube)
    const pmrem = new THREE.PMREMGenerator(renderer)
    camera.position.copy(this.origin.value)
    const visibility = hidden.map((object) => object.visible)
    const shadowUpdate = renderer.shadowMap.needsUpdate
    try {
      hidden.forEach((object) => { object.visible = false })
      renderer.shadowMap.needsUpdate = false
      camera.update(renderer, scene)
      const target = pmrem.fromCubemap(cube.texture)
      this.target?.dispose()
      this.target = target
    } finally {
      cube.dispose()
      pmrem.dispose()
      renderer.shadowMap.needsUpdate = shadowUpdate
      hidden.forEach((object, index) => { object.visible = visibility[index] })
    }
    this.enabled.value = true
    this.glass.envMap = this.target.texture
    this.glass.needsUpdate = true
  }

  setBounds(bounds: THREE.Box3): void {
    // The proxy includes the yard beyond the window and the captured foreground.
    const volume = bounds.clone().expandByPoint(this.origin.value).expandByScalar(20)
    this.min.value.copy(volume.min)
    this.max.value.copy(volume.max)
  }

  setSky(sky: THREE.Texture | null): void {
    this.sky.value = sky
    if (!this.target) this.glass.envMap = sky
  }

  setInterior(active: boolean, room: THREE.Texture | null, night: number): void {
    this.roomProbe.value = room
    this.roomProbeReady.value = room !== null
    this.nightReflection.value = night
    if (this.interior.value === active) return
    this.interior.value = active
    this.glass.blending = active ? THREE.CustomBlending : THREE.NormalBlending
    this.glass.blendSrc = THREE.OneFactor
    this.glass.blendDst = THREE.OneMinusSrcAlphaFactor
    this.glass.blendSrcAlpha = THREE.ZeroFactor
    this.glass.blendDstAlpha = THREE.OneFactor
  }

  setRoom(bounds: THREE.Box3, center: THREE.Vector3): void {
    this.roomOrigin.value.copy(center)
    this.roomMin.value.copy(bounds.min)
    this.roomMax.value.copy(bounds.max)
  }

  setLight(daylight: number, skyIntensity: number): void {
    this.daylight.value = daylight
    this.skyGain.value = 1.05 * skyIntensity
    this.glass.envMapIntensity = THREE.MathUtils.lerp(0.08, 2.35, daylight)
    this.tint.value.lerpColors(NIGHT_TINT, DAY_TINT, daylight)
  }

  clear(): void {
    this.glass.envMap = null
    this.sky.value = null
    this.enabled.value = false
    this.setInterior(false, null, 0)
    this.target?.dispose()
    this.target = null
  }
}
