import * as THREE from 'three'

const NIGHT_TINT = new THREE.Color('#9db5df')
const DAY_TINT = new THREE.Color(1, 1, 1)

/** A static, scene-linear reflection of the site in architectural glazing. */
export class WindowEnvironment {
  private target: THREE.WebGLRenderTarget | null = null
  private readonly origin = new THREE.Uniform(new THREE.Vector3())
  private readonly min = new THREE.Uniform(new THREE.Vector3())
  private readonly max = new THREE.Uniform(new THREE.Vector3())
  private readonly tint = new THREE.Uniform(new THREE.Color())
  private readonly enabled = new THREE.Uniform(false)

  constructor(private readonly glass: THREE.MeshStandardMaterial, private readonly roomSide: THREE.Uniform<boolean>) {
    const compile = glass.onBeforeCompile.bind(glass)
    const key = glass.customProgramCacheKey()
    glass.customProgramCacheKey = () => key + '-site-reflection'
    glass.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer)
      shader.uniforms.uWindowProbeOrigin = this.origin
      shader.uniforms.uWindowProbeMin = this.min
      shader.uniforms.uWindowProbeMax = this.max
      shader.uniforms.uWindowProbeTint = this.tint
      shader.uniforms.uWindowProbeEnabled = this.enabled
      const defineRoomSide = !shader.uniforms.uWindowRoomSide
      shader.uniforms.uWindowRoomSide = this.roomSide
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
      // Box projection adapted from drei's MIT-licensed useBoxProjectedEnv. The probe can be off-center.
      const environment = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
        'vec3 reflectVec = reflect( - viewDir, normal );',
        `// The probe was captured outside. Its radiance is invalid for an interior reflection.
        if ( uWindowRoomSide || !gl_FrontFacing ) return vec3(0.0);
        vec3 reflectVec = reflect( - viewDir, normal );`,
      ).replace(
        'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
        `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
        if ( uWindowProbeEnabled ) {
          vec3 extent = mix( uWindowProbeMin, uWindowProbeMax, step( 0.0, reflectVec ) ) - vPanePosition;
          vec3 distanceToFace = abs( extent ) / max( abs( reflectVec ), vec3( 0.0001 ) );
          float distanceToBox = min( distanceToFace.x, min( distanceToFace.y, distanceToFace.z ) );
          vec3 projected = vPanePosition + reflectVec * distanceToBox - uWindowProbeOrigin;
          // Sky reflections have effectively infinite depth.
          reflectVec = mix( normalize( projected ), reflectVec, smoothstep( 0.16, 0.58, reflectVec.y ) );
        }`,
      ).replace('return envMapColor.rgb * envMapIntensity;',
        'return envMapColor.rgb * envMapIntensity * ( uWindowProbeEnabled ? uWindowProbeTint : vec3( 1.0 ) );')
      shader.fragmentShader = `
        varying vec3 vPanePosition;
        uniform vec3 uWindowProbeOrigin;
        uniform vec3 uWindowProbeMin;
        uniform vec3 uWindowProbeMax;
        uniform vec3 uWindowProbeTint;
        uniform bool uWindowProbeEnabled;
        ${defineRoomSide ? 'uniform bool uWindowRoomSide;' : ''}
      ` + shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', environment)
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
    if (!this.target) this.glass.envMap = sky
  }

  setLight(daylight: number, skyIntensity: number): void {
    this.glass.envMapIntensity = skyIntensity * (this.target ? THREE.MathUtils.lerp(0.30, 2.05, daylight) : 1.28)
    this.tint.value.lerpColors(NIGHT_TINT, DAY_TINT, daylight)
  }

  clear(): void {
    this.glass.envMap = null
    this.enabled.value = false
    this.target?.dispose()
    this.target = null
  }
}
