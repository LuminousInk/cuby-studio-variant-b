import * as THREE from 'three'
import { Pass } from 'postprocessing'
import rayMarch from '../vendor/realism-effects/rayMarch.glsl?raw'

const fullscreenVertex = `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const depthFunctions = `
  uniform highp sampler2D sceneDepth;
  uniform highp sampler2D receiverDepth;
  uniform float cameraNear, cameraFar;
  uniform vec2 pixel;
  uniform mat4 inverseProjection;
  float viewDepth(float depth) {
    return cameraNear * cameraFar / ((cameraFar - cameraNear) * depth - cameraFar);
  }
  vec3 viewRay(vec2 uv) {
    return (inverseProjection * vec4(uv * 2.0 - 1.0, 1.0, 1.0)).xyz;
  }
  bool visibleReceiver(vec2 uv, float z, vec3 normal) {
    // Reproject the half-resolution receiver plane to this pixel. Comparing raw
    // depth samples would need a wide tolerance and would reflect through rugs.
    vec2 center = (floor(uv / pixel) + 0.5) * pixel;
    vec3 sampleRay = viewRay(center);
    vec2 sceneSize = vec2(textureSize(sceneDepth, 0));
    vec2 scenePixel = (floor(uv * sceneSize) + 0.5) / sceneSize;
    vec3 ray = viewRay(scenePixel);
    float facing = dot(normal, ray);
    if (abs(facing) < 0.0001) return false;
    float projectedZ = ray.z * dot(normal, sampleRay * (z / sampleRay.z)) / facing;
    float surface = viewDepth(texture2D(sceneDepth, uv).r);
    return abs(surface - projectedZ) < 0.008 + 0.001 * abs(projectedZ);
  }
`

/** Half-resolution SSR for walk mode, tracing the existing HDR color and composer depth. */
export class InteriorReflections extends Pass {
  private readonly receivers = new THREE.Scene()
  private readonly surfaces: { source: THREE.Mesh; proxy: THREE.Mesh; material: THREE.MeshStandardMaterial }[] = []
  private readonly materials = new Map<THREE.MeshStandardMaterial, THREE.ShaderMaterial>()
  private readonly mask = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType),
  })
  private readonly rays = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  })
  private readonly shared = {
    sceneColor: new THREE.Uniform<THREE.Texture | null>(null),
    sceneDepth: new THREE.Uniform<THREE.Texture | null>(null),
    receiverDepth: new THREE.Uniform(this.mask.depthTexture),
    receiverData: new THREE.Uniform(this.mask.texture),
    cameraNear: new THREE.Uniform(0.05), cameraFar: new THREE.Uniform(4000),
    pixel: new THREE.Uniform(new THREE.Vector2()),
    inverseProjection: new THREE.Uniform(new THREE.Matrix4()),
  }
  private readonly trace = new THREE.ShaderMaterial({
    uniforms: {
      ...this.shared,
      projection: new THREE.Uniform(new THREE.Matrix4()),
    },
    vertexShader: fullscreenVertex,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D sceneColor, receiverData;
      uniform mat4 projection;
      ${depthFunctions}
      ${rayMarch}
      void main() {
        gl_FragColor = vec4(0.0);
        float depth = texture2D(receiverDepth, vUv).r;
        if (depth >= 1.0) return;
        vec4 data = texture2D(receiverData, vUv);
        vec3 normal = normalize(data.xyz * 2.0 - 1.0);
        if (!visibleReceiver(vUv, viewDepth(depth), normal)) return;
        vec4 p = inverseProjection * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec3 viewPos = p.xyz / p.w;
        vec3 viewDir = normalize(viewPos);
        float facing = max(dot(-viewDir, normal), 0.0);
        if (facing < 0.015) return;
        float travel;
        vec2 hit = marchReflection(reflect(viewDir, normal), viewPos + 0.035 * normal, travel);
        if (hit.x < 0.0) return;
        vec2 edge = min(hit, 1.0 - hit);
        float confidence = smoothstep(0.0, 0.11, min(edge.x, edge.y)) * (1.0 - smoothstep(6.0, 11.0, travel));
        float fresnel = 0.034 + 0.52 * pow(1.0 - facing, 3.0);
        float roughness = data.a;
        vec2 spread = pixel * (1.0 + roughness * (4.0 + min(travel, 7.0)));
        vec3 reflected = texture2D(sceneColor, hit).rgb * 0.36;
        reflected += texture2D(sceneColor, hit + vec2(spread.x, 0.0)).rgb * 0.16;
        reflected += texture2D(sceneColor, hit - vec2(spread.x, 0.0)).rgb * 0.16;
        reflected += texture2D(sceneColor, hit + vec2(0.0, spread.y)).rgb * 0.16;
        reflected += texture2D(sceneColor, hit - vec2(0.0, spread.y)).rgb * 0.16;
        gl_FragColor = vec4(reflected * fresnel * confidence * (1.0 - 0.75 * roughness), 1.0);
      }
    `,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  })
  private readonly composite = new THREE.ShaderMaterial({
    uniforms: { ...this.shared, reflectedColor: new THREE.Uniform(this.rays.texture) },
    vertexShader: fullscreenVertex,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D sceneColor, reflectedColor, receiverData;
      ${depthFunctions}
      void main() {
        gl_FragColor = texture2D(sceneColor, vUv);
        float depth = texture2D(receiverDepth, vUv).r;
        if (depth >= 1.0) return;
        vec4 data = texture2D(receiverData, vUv);
        vec3 normal = data.xyz * 2.0 - 1.0;
        if (!visibleReceiver(vUv, viewDepth(depth), normal)) return;
        vec3 total = vec3(0.0);
        float weight = 0.0;
        // Smooth the rough reflection and its hit/miss boundary without bleeding onto furniture.
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 uv = clamp(vUv + vec2(float(x), float(y)) * pixel * (1.0 + 3.0 * data.a), 0.0, 1.0);
            if (texture2D(receiverDepth, uv).r >= 1.0) continue;
            if (dot(normal, texture2D(receiverData, uv).xyz * 2.0 - 1.0) < 0.95) continue;
            float w = x == 0 && y == 0 ? 2.0 : 1.0;
            total += texture2D(reflectedColor, uv).rgb * w;
            weight += w;
          }
        }
        gl_FragColor.rgb += total / max(weight, 1.0);
      }
    `,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  })

  constructor(private cameraView: THREE.PerspectiveCamera) {
    super('InteriorReflections')
    this.needsDepthTexture = true
    this.enabled = false
  }

  setCamera(camera: THREE.PerspectiveCamera): void { this.cameraView = camera }

  setReceivers(roots: THREE.Object3D[], materials: THREE.MeshStandardMaterial[]): void {
    this.receivers.clear()
    this.surfaces.length = 0
    const selected = new Set<THREE.Material>(materials)
    for (const root of roots) root.traverse((object) => {
      const source = object as THREE.Mesh
      if (!source.isMesh || Array.isArray(source.material) || !selected.has(source.material)) return
      const material = source.material as THREE.MeshStandardMaterial
      let shader = this.materials.get(material)
      if (!shader) {
        shader = new THREE.ShaderMaterial({
          uniforms: {
            roughnessMap: new THREE.Uniform(material.roughnessMap),
            uvTransform: new THREE.Uniform(new THREE.Matrix3()),
            roughness: new THREE.Uniform(material.roughness),
          },
          vertexShader: `
            uniform mat3 uvTransform;
            varying vec2 surfaceUv;
            varying vec3 viewNormal;
            void main() {
              surfaceUv = (uvTransform * vec3(uv, 1.0)).xy;
              viewNormal = normalize(normalMatrix * normal);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D roughnessMap;
            uniform float roughness;
            varying vec2 surfaceUv;
            varying vec3 viewNormal;
            void main() {
              gl_FragColor = vec4(normalize(viewNormal) * 0.5 + 0.5, roughness * texture2D(roughnessMap, surfaceUv).g);
            }
          `,
          blending: THREE.NoBlending,
        })
        this.materials.set(material, shader)
      }
      const proxy = new THREE.Mesh(source.geometry, shader)
      proxy.matrixAutoUpdate = false
      this.receivers.add(proxy)
      this.surfaces.push({ source, proxy, material })
    })
  }

  override setDepthTexture(texture: THREE.Texture | null): void { this.shared.sceneDepth.value = texture }
  override getDepthTexture(): THREE.Texture { return this.shared.sceneDepth.value! }

  override setSize(width: number, height: number): void {
    if (!this.enabled) return
    const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2))
    this.mask.setSize(w, h)
    this.rays.setSize(w, h)
    this.shared.pixel.value.set(1 / w, 1 / h)
  }

  override render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget | null, output: THREE.WebGLRenderTarget | null): void {
    if (!input || !this.shared.sceneDepth.value) return
    this.setSize(input.width, input.height)
    const camera = this.cameraView
    for (const { source, proxy } of this.surfaces) {
      proxy.matrix.copy(source.matrixWorld)
      proxy.matrixWorldNeedsUpdate = true
      proxy.visible = true
      for (let object: THREE.Object3D | null = source; object; object = object.parent) proxy.visible &&= object.visible
    }
    for (const [material, shader] of this.materials) {
      const map = material.roughnessMap
      if (map?.matrixAutoUpdate) map.updateMatrix()
      if (map) shader.uniforms.uvTransform.value.copy(map.matrix)
      shader.uniforms.roughnessMap.value = map
      shader.uniforms.roughness.value = material.roughness
    }
    this.shared.sceneColor.value = input.texture
    this.shared.cameraNear.value = camera.near
    this.shared.cameraFar.value = camera.far
    this.trace.uniforms.projection.value.copy(camera.projectionMatrix)
    this.shared.inverseProjection.value.copy(camera.projectionMatrixInverse)

    renderer.setRenderTarget(this.mask)
    renderer.clear(true, true, false)
    renderer.render(this.receivers, camera)
    this.fullscreenMaterial = this.trace
    renderer.setRenderTarget(this.rays)
    renderer.render(this.scene, this.camera)
    this.fullscreenMaterial = this.composite
    renderer.setRenderTarget(this.renderToScreen ? null : output)
    renderer.render(this.scene, this.camera)
  }

  override dispose(): void {
    this.receivers.clear()
    this.mask.dispose()
    this.rays.dispose()
    for (const shader of this.materials.values()) shader.dispose()
    this.trace.dispose()
    this.composite.dispose()
    super.dispose()
  }
}
