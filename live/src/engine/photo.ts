import * as THREE from 'three'
import { createPhotoGrade } from './post'
import type { PhotoSettings } from './photoSettings'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { PhysicalCamera, ShapedAreaLight, WebGLPathTracer } from 'three-gpu-pathtracer'
import { OceanMaterial } from '../landscape/ocean'
import { batchGeometryOnLevel, batchInstanceOnLevel } from './batch'
import { floatGeometry } from './geometry'
import { isInstanceBatch } from './instances'
import type { Atmosphere } from './sky'

// Progressive GPU path tracing of the current view (three-gpu-pathtracer, WebGL2).
// Instanced vegetation is expanded into plain meshes near the camera (the tracer ignores instancing);
// the lawn texture stands in for the raster-only blades.

interface PhotoSun {
  direction: THREE.Vector3
  radius: number
  radiance: THREE.Color
}

/** Read a scene-linear equirectangular sky for the tracer's CPU importance sampler. */
export function readPhotoSky(renderer: THREE.WebGLRenderer, sky: THREE.CubeTexture, sun?: PhotoSun): THREE.DataTexture {
  const face = sky.images[0] as { width: number }
  const width = sun ? 1024 : 4 * face.width, height = width / 2
  const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.FloatType, depthBuffer: false })
  const material = new THREE.ShaderMaterial({
    defines: sun ? { PHOTO_SUN: 1 } : {},
    uniforms: {
      sky: { value: sky },
      sunDirection: { value: sun?.direction },
      sunRadiance: { value: sun?.radiance },
      sunRadius: { value: sun?.radius },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform samplerCube sky;
      #ifdef PHOTO_SUN
        uniform vec3 sunDirection;
        uniform vec3 sunRadiance;
        uniform float sunRadius;
      #endif
      varying vec2 vUv;
      void main() {
        float azimuth = (vUv.x - 0.5) * 6.28318530718;
        float polar = (1.0 - vUv.y) * 3.14159265359;
        vec3 direction = vec3(sin(polar) * cos(azimuth), cos(polar), sin(polar) * sin(azimuth));
        gl_FragColor = textureCube(sky, direction);
        #ifdef PHOTO_SUN
          float angle = acos(clamp(dot(direction, sunDirection), -1.0, 1.0));
          // A pixel-wide feather keeps the disk visible as the pano crosses a texel boundary.
          gl_FragColor.rgb += sunRadiance * (1.0 - smoothstep(0.0, sunRadius + 0.0031, angle));
        #endif
      }
    `,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new FullScreenQuad(material)
  const previous = renderer.getRenderTarget()
  const pixels = new Float32Array(width * height * 4)
  try {
    renderer.setRenderTarget(target)
    quad.render(renderer)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
  } finally {
    renderer.setRenderTarget(previous)
    quad.dispose()
    material.dispose()
    target.dispose()
  }
  const half = Uint16Array.from(pixels, (value) => THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(value, 0, 65504)))
  const texture = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.wrapS = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export interface PhotoCamera {
  camera: THREE.PerspectiveCamera
  focus: number
  exposure: number
  fill: number
}

export interface PhotoOptions extends Pick<PhotoSettings, 'depthOfField' | 'focusDistance' | 'filmicGrade'> {
  tiles: number
  onShotChange?: () => void
  samples: number
  bounces: number
  radius: number
  textureBudget: number
  shots: PhotoCamera[]
  visible: THREE.Object3D[]
  planLevel?: string
  look: THREE.Texture
  sun: THREE.DirectionalLight
  glass: [THREE.Material, THREE.Material]
}

/** The WebGL wrapper in 0.0.28 leaves its packed scene textures and low-res renderer allocated. */
function disposeTracer(tracer: WebGLPathTracer): void {
  type TracePass = { material: THREE.ShaderMaterial; dispose(): void }
  const { _pathTracer, _lowResPathTracer } = tracer as WebGLPathTracer & {
    _pathTracer?: TracePass
    _lowResPathTracer?: TracePass
  }
  for (const pass of [_pathTracer, _lowResPathTracer]) {
    if (!pass) continue
    const { uniforms } = pass.material
    for (const name of ['bvh', 'attributesArray', 'materialIndexAttribute', 'materials', 'envMapInfo', 'stratifiedTexture', 'stratifiedOffsetTexture']) {
      uniforms[name]?.value.dispose()
    }
    uniforms.lights?.value.tex.dispose()
    for (const name of ['textures', 'iesProfiles']) {
      const atlas = uniforms[name]?.value.renderTarget
      atlas?.fsQuad?.material.dispose()
      atlas?.dispose()
    }
    pass.material.dispose()
  }
  _lowResPathTracer?.dispose()
  tracer.dispose()
}

/** Compare colors in compressed HDR space, then average the accepted samples in scene-linear space. */
function photoDenoiser(look: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: new THREE.Uniform(null),
      lookLut: new THREE.Uniform(look),
      range: new THREE.Uniform(0.2),
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform highp sampler3D lookLut;
      uniform float range;
      varying vec2 vUv;

      float peak(vec3 rgb) { return max(rgb.r, max(rgb.g, rgb.b)); }

      vec3 readColor(vec2 uv) {
        vec3 rgb = max(texture2D(map, uv).rgb, vec3(0.0));
        return rgb / (1.0 + peak(rgb));
      }

      void main() {
        vec2 stepUv = 1.0 / vec2(textureSize(map, 0));
        vec3 center = readColor(vUv);
        vec3 left = readColor(vUv - vec2(stepUv.x, 0.0));
        vec3 right = readColor(vUv + vec2(stepUv.x, 0.0));
        vec3 above = readColor(vUv + vec2(0.0, stepUv.y));
        vec3 below = readColor(vUv - vec2(0.0, stepUv.y));
        vec4 levels = vec4(peak(left), peak(right), peak(above), peak(below));
        float low = min(min(levels.x, levels.y), min(levels.z, levels.w));
        float high = max(max(levels.x, levels.y), max(levels.z, levels.w));
        float middle = (dot(levels, vec4(1.0)) - low - high) * 0.5;
        float difference = abs(peak(center) - middle);
        vec3 neighbors = (left + right + above + below) * 0.25;
        vec3 guide = mix(center, neighbors, smoothstep(range * 0.6, range * 2.0, difference) * 0.85);
        float limit = min(0.995, max(middle + 0.24, peak(guide) * 1.7));
        float maxRadiance = limit / (1.0 - limit);
        vec3 color = vec3(0.0);
        float total = 0.0;
        for (int y = -2; y <= 2; y++) {
          for (int x = -2; x <= 2; x++) {
            float distanceSquared = float(x * x + y * y);
            vec3 tap = readColor(vUv + vec2(float(x), float(y)) * stepUv);
            vec3 delta = (tap - guide) / range;
            float weight = exp(-0.28 * distanceSquared) / (1.0 + 2.0 * dot(delta, delta));
            vec3 radiance = tap / max(1.0 - peak(tap), 0.0005);
            color += radiance * min(1.0, maxRadiance / max(peak(radiance), 0.0005)) * weight;
            total += weight;
          }
        }
        gl_FragColor = vec4(color / total, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float size = float(textureSize(lookLut, 0).x);
        gl_FragColor.rgb = texture(lookLut, (gl_FragColor.rgb * (size - 1.0) + 0.5) / size).rgb;
      }
    `,
    blending: THREE.NoBlending,
    depthWrite: false,
    depthTest: false,
  })
}

export class PhotoRenderer {
  readonly tracer: WebGLPathTracer
  readonly scene = new THREE.Scene()
  private built = false
  private disposed = false
  private equirect: THREE.DataTexture | null = null
  private background: THREE.DataTexture | null = null
  private readonly camera = new PhysicalCamera()
  private readonly bounceFill = new THREE.RectAreaLight(0xfff5eb, 0, 2.4, 1.4)
  private readonly denoise: THREE.ShaderMaterial
  private readonly quad: FullScreenQuad
  private readonly grade: ReturnType<typeof createPhotoGrade> | null
  private readonly materials = new Set<THREE.Material>()
  private readonly planGeometries = new Set<THREE.BufferGeometry>()
  private exposure = 1
  private presented = 0
  error: unknown = null
  active = false

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly src: THREE.Scene,
    private readonly sky: Atmosphere['photoSky'],
    private readonly opts: PhotoOptions,
  ) {
    this.tracer = new WebGLPathTracer(renderer)
    this.tracer.bounces = opts.bounces
    this.tracer.transmissiveBounces = 6
    this.tracer.filterGlossyFactor = 0.65
    this.tracer.tiles.set(opts.tiles, opts.tiles)
    this.tracer.renderDelay = 0
    this.tracer.multipleImportanceSampling = true
    this.tracer.renderToCanvas = false
    this.denoise = photoDenoiser(opts.look)
    this.quad = new FullScreenQuad(this.denoise)
    this.grade = opts.filmicGrade ? createPhotoGrade(renderer) : null
    this.scene.add(this.bounceFill)
    this.setShot(0)
  }

  get samples(): number { return this.presented }
  get targetSamples(): number { return this.opts.samples }

  /** copy the visible world (expanding instances near the camera) into the tracer's scene */
  build(): void {
    // The tracer's bundled cube converter depends on a shader chunk removed in three r187.
    this.equirect = readPhotoSky(this.renderer, this.sky.ambient)
    this.scene.environment = this.scene.background = this.equirect
    this.scene.environmentIntensity = this.src.environmentIntensity
    const sun = this.opts.sun
    if (sun.intensity > 0 && this.sky.sunDirection.y > 0) {
      const { sunAngularRadius: radius, sunDirection: direction } = this.sky
      // Project the sunlight's normal irradiance onto the atmosphere's apparent disk.
      // A distant circular light lets the tracer sample the tiny disk without waiting for a ray to hit it.
      const distance = 30000
      const diameter = 2 * distance * Math.tan(radius)
      const radiance = sun.intensity / (Math.PI * Math.sin(radius) ** 2)
      const disk = new ShapedAreaLight(sun.color, radiance, diameter, diameter)
      disk.isCircular = true
      disk.position.copy(direction).multiplyScalar(distance)
      disk.lookAt(0, 0, 0)
      this.scene.add(disk)
      this.background = readPhotoSky(this.renderer, this.sky.ambient, {
        direction, radius, radiance: sun.color.clone().multiplyScalar(radiance),
      })
      this.scene.background = this.background
    }
    const r2 = this.opts.radius * this.opts.radius
    const m4 = new THREE.Matrix4()
    const tmp = new THREE.Vector3()
    const list: THREE.Object3D[] = []
    this.src.updateMatrixWorld(true)
    const include = (object: THREE.Object3D) => {
      if (!object.visible && !this.opts.visible.includes(object)) return
      list.push(object)
      object.children.forEach(include)
    }
    include(this.src)
    // match the live view's shadows: what casts no shadow there (far trees, anything outside the sun's
    // shadow box) casts none here either, so a low golden sun still reaches the house through the forest
    const sc = sun.shadow.camera
    const pv = new THREE.Vector3()
    const inShadowBox = (p: THREE.Vector3, r: number): boolean => {
      pv.copy(p).applyMatrix4(sc.matrixWorldInverse)
      return pv.x > sc.left - r && pv.x < sc.right + r && pv.y > sc.bottom - r && pv.y < sc.top + r
    }
    const shadowless = new Map<THREE.Material, THREE.Material>()
    const noShadow = (m: THREE.Material | THREE.Material[]): THREE.Material | THREE.Material[] => {
      if (Array.isArray(m)) return m.map((x) => noShadow(x) as THREE.Material)
      let c = shadowless.get(m)
      if (!c) {
        c = Object.assign(m.clone(), { castShadow: false })
        this.materials.add(c)
        shadowless.set(m, c)
      }
      return c
    }
    const photoMaterials = new Map<THREE.Material, THREE.Material>()
    const inPhoto = (mat: THREE.Material): THREE.Material => {
      if (mat === this.opts.glass[0]) return this.opts.glass[1]
      if (mat instanceof OceanMaterial) return mat.photoMaterial
      const standard = mat as THREE.MeshStandardMaterial
      if (!standard.lightMap && !standard.envMap) return mat
      let copy = photoMaterials.get(mat)
      if (!copy) {
        const physical = standard.clone()
        physical.lightMap = null
        physical.envMap = null
        copy = physical
        photoMaterials.set(mat, copy)
        this.materials.add(copy)
      }
      return copy
    }
    const level = this.opts.planLevel
    for (const o of list) {
      if (isInstanceBatch(o) && o.parent && isInstanceBatch(o.parent)) continue
      const light = o as THREE.Light
      if (light.isLight) {
        if (light === sun || light.intensity <= 0) continue
        if (light instanceof THREE.DirectionalLight || light instanceof THREE.SpotLight || light instanceof THREE.PointLight) {
          const c = light.clone()
          // The raster shader's signed near radius is local to that renderer.
          if ((c instanceof THREE.PointLight || c instanceof THREE.SpotLight) && c.decay < 0) c.decay = 2
          c.matrixAutoUpdate = false
          c.matrix.copy(light.matrixWorld)
          if ('target' in light && 'target' in c) {
            const target = new THREE.Object3D()
            light.target.getWorldPosition(target.position)
            if (light instanceof THREE.SpotLight && light.decay < 0) {
              // The tracer uses a single cone. Aim it through the lower opening of the shade.
              target.position.y -= target.position.distanceTo(light.getWorldPosition(pv))
            }
            this.scene.add(target)
            c.target = target
          }
          this.scene.add(c)
        }
        continue
      }
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.name === 'lawnBlades' || mesh.name === 'atmosphere' || mesh.userData.rasterOnly) continue
      if ((mesh.material as THREE.Material).name === '__marker') continue
      const mat = Array.isArray(mesh.material) ? mesh.material.map(inPhoto) : inPhoto(mesh.material)
      const inst = mesh as THREE.InstancedMesh
      if (inst.isInstancedMesh) {
        // expand instances within the radius of the camera
        if (!inst.geometry.boundingSphere) inst.geometry.computeBoundingSphere()
        const r0 = inst.geometry.boundingSphere?.radius ?? 1
        const base = floatGeometry(inst.geometry)
        // light geometry (card conifers, ~1k triangles) is kept at any distance so the forest still frames the shot
        const tris = (base.index ? base.index.count : base.getAttribute('position').count) / 3
        const reach2 = tris < 2500 ? 250 * 250 : r2
        const count = isInstanceBatch(mesh) ? mesh.instancesCount : inst.count
        for (let i = 0; i < count; i++) {
          if (level !== undefined && !batchInstanceOnLevel(mesh, i, level)) continue
          inst.getMatrixAt(i, m4)
          m4.premultiply(inst.matrixWorld)
          tmp.setFromMatrixPosition(m4)
          if (!this.opts.shots.some(({ camera }) => tmp.distanceToSquared(camera.position) <= reach2)) continue
          const casts = inst.castShadow && inShadowBox(tmp, r0 * m4.getMaxScaleOnAxis())
          const copy = new THREE.Mesh(base, casts ? mat : noShadow(mat))
          copy.matrixAutoUpdate = false
          copy.matrix.copy(m4)
          this.scene.add(copy)
        }
        continue
      }
      const geometry = level === undefined ? mesh.geometry : batchGeometryOnLevel(mesh, level)
      if (geometry !== mesh.geometry) this.planGeometries.add(geometry)
      const copy = new THREE.Mesh(floatGeometry(geometry), mesh.castShadow ? mat : noShadow(mat))
      copy.matrixAutoUpdate = false
      copy.matrix.copy(mesh.matrixWorld)
      copy.matrixWorld.copy(mesh.matrixWorld)
      this.scene.add(copy)
    }
    // material textures are packed into one 2D-array texture; keep it within a sane GPU budget
    const sources = new Set<unknown>()
    this.scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material
      if (!mat || !(o as THREE.Mesh).isMesh) return
      for (const material of Array.isArray(mat) ? mat : [mat]) {
        for (const v of Object.values(material)) if (v?.isTexture) sources.add(v.source)
      }
    })
    const layers = sources.size
    // largest layer size that fits the budget (foliage cut-outs need resolution more than anything else)
    const budget = this.opts.textureBudget
    const size = [1024, 768, 512, 384].find((sz) => (layers * sz * sz * 4) / 1048576 <= budget) ?? 256
    this.tracer.textureSize.set(size, size)
    this.tracer.setScene(this.scene, this.camera)
    this.built = true
  }

  setShot(index: number): void {
    const { camera, focus, exposure, fill } = this.opts.shots[index]
    const lens = this.camera
    lens.copy(camera)
    lens.fStop = this.opts.depthOfField ? 1.8 : Infinity
    lens.apertureBlades = 9
    lens.apertureRotation = 0
    lens.anamorphicRatio = 1
    const distance = this.opts.focusDistance
    lens.focusDistance = this.opts.depthOfField && distance !== undefined && Number.isFinite(distance)
      ? THREE.MathUtils.clamp(distance, 0.65, 400) : focus
    lens.updateMatrixWorld()
    const wasLit = this.bounceFill.visible
    this.bounceFill.visible = fill > 0
    if (fill > 0) {
      // A broad bounce source near the camera approximates the raster room's diffuse fill.
      const forward = lens.getWorldDirection(new THREE.Vector3())
      this.bounceFill.intensity = fill
      this.bounceFill.position.copy(lens.position).addScaledVector(forward, -0.15).y += 0.55
      this.bounceFill.lookAt(lens.position.clone().addScaledVector(forward, Math.min(focus, 5)))
    }
    this.exposure = exposure
    this.presented = 0
    this.opts.onShotChange?.()
    if (this.built) {
      this.tracer.setCamera(lens)
      if (wasLit || this.bounceFill.visible) this.tracer.updateLights()
    }
  }

  render(): void {
    if (!this.built || !this.active || this.error || this.presented >= this.targetSamples) return
    try {
      this.tracer.renderSample()
      const samples = this.tracer.samples
      // Present only after a full frame has been sampled so the first preview has no empty tiles.
      if (!Number.isInteger(samples) || samples <= this.presented) return
      this.present(samples)
      this.presented = samples
    } catch (error) {
      this.error = error
    }
  }

  private present(samples: number): void {
    const { uniforms } = this.denoise
    uniforms.map.value = this.tracer.target.texture
    uniforms.range.value = samples < 8 ? 0.25 : samples < 32 ? 0.18 : 0.09
    const { renderer } = this
    const toneMapping = renderer.toneMapping
    const exposure = renderer.toneMappingExposure
    renderer.toneMapping = THREE.AgXToneMapping
    renderer.toneMappingExposure = this.exposure
    try { this.quad.render(renderer) }
    finally {
      renderer.toneMapping = toneMapping
      renderer.toneMappingExposure = exposure
    }
    this.grade?.render()
  }

  capture(): Promise<Blob> {
    if (this.disposed || this.presented === 0) return Promise.reject(new Error('The photo preview is still rendering'))
    return new Promise((resolve, reject) => {
      this.present(this.presented)
      this.renderer.domElement.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode the photo'))
      }, 'image/png')
    })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.active = false
    this.denoise.dispose()
    this.quad.dispose()
    this.grade?.dispose()
    disposeTracer(this.tracer)
    this.equirect?.dispose()
    this.background?.dispose()
    for (const material of this.materials) material.dispose()
    for (const geometry of this.planGeometries) geometry.dispose()
    this.scene.clear()
    this.scene.environment = this.scene.background = null
  }
}
