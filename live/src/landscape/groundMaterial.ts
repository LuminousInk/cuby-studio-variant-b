import { laBackplateGLSL } from '../engine/laBackplate'
import type { LaBackplate } from '../engine/laBackplate'
import { finishSlices } from '../engine/sceneWork'
import * as THREE from 'three'
import type { SiteSpec, V2, ViewSpec } from '../model/spec'
import { assetTexture, setTextureDependencies } from '../engine/materials'
import { mulberry, pointInPoly } from '../builder/geo'
import { exteriorForegrounds, shorelineGLSL, streetGLSL, STREET_END, makeCoast, isStreet, type Coast } from './coastalSite'

export const PATH_SHOULDER = 0.31
export const groundSkyDiffuse = new THREE.Uniform(1)
export const groundValleyHaze = new THREE.Uniform(0)

export function segmentDistance(x: number, z: number, [ax, az]: V2, [bx, bz]: V2): number {
  const dx = bx - ax, dz = bz - az
  const l2 = dx * dx + dz * dz
  const t = l2 > 0 ? THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

export function pathSides(pts: V2[], half: number): [V2[], V2[]] {
  const left: V2[] = [], right: V2[] = []
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i]
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)]
    const dx = next[0] - prev[0], dz = next[1] - prev[1]
    const run = Math.hypot(dx, dz) || 1
    const nx = -dz / run * half, nz = dx / run * half
    left.push([x + nx, z + nz])
    right.push([x - nx, z - nz])
  }
  return [left, right]
}

export interface GroundContact { a: V2; b: V2; platform?: boolean }

/** Rasterize the landscaped yard, the foundation drainage strip and the path shoulders in world metres. */
export function makeGroundMask(site: SiteSpec, footprint: V2[][], walls: GroundContact[], views: readonly ViewSpec[] = []) {
  return finishSlices(groundMaskSlices(site, footprint, walls, views))
}

export function* groundMaskSlices(site: SiteSpec, footprint: V2[][], walls: GroundContact[], views: readonly ViewSpec[]) {
  const res = 512
  const bounds = new THREE.Box2()
  const point = new THREE.Vector2()
  const foregrounds = exteriorForegrounds(views)
  for (const [a, b] of foregrounds) for (const [x, z] of [a, b]) bounds.expandByPoint(point.set(x, z))
  for (const poly of footprint) for (const [x, z] of poly) bounds.expandByPoint(point.set(x, z))
  for (const [x, z] of site.boundary ?? []) bounds.expandByPoint(point.set(x, z))
  for (const poly of site.turf ?? []) for (const [x, z] of poly) bounds.expandByPoint(point.set(x, z))
  for (const path of site.paths ?? []) for (const [x, z] of path.pts) bounds.expandByPoint(point.set(x, z))
  for (const { a, b } of walls) for (const [x, z] of [a, b]) bounds.expandByPoint(point.set(x, z))
  if (bounds.isEmpty()) bounds.set(point.set(-1, -1), new THREE.Vector2(1, 1))
  bounds.expandByScalar(20)
  const size = bounds.getSize(new THREE.Vector2())
  const dx = size.x / res, dz = size.y / res
  const origin = bounds.min
  const data = new Uint8Array(res * res * 4)
  const smooth = THREE.MathUtils.smoothstep
  const roughEdge = (x: number, z: number) => 0.91 * Math.sin(x * 0.61 + z * 0.33) * Math.cos(z * 0.52 - x * 0.23) +
    0.40 * Math.sin(x * 1.34 - z * 1.63)
  const paint = function* (channel: number, a: V2, b: V2, inner: number, outer: number, cover = 1) {
    const left = Math.max(0, Math.floor((Math.min(a[0], b[0]) - outer - origin.x) / dx))
    const top = Math.max(0, Math.floor((Math.min(a[1], b[1]) - outer - origin.y) / dz))
    const right = Math.min(res - 1, Math.ceil((Math.max(a[0], b[0]) + outer - origin.x) / dx))
    const bottom = Math.min(res - 1, Math.ceil((Math.max(a[1], b[1]) + outer - origin.y) / dz))
    for (let j = top; j <= bottom; j++) {
      if (j % 8 === 0) yield
      for (let i = left; i <= right; i++) {
        const x = origin.x + (i + 0.5) * dx, z = origin.y + (j + 0.5) * dz
        const rough = roughEdge(x, z) * (channel === 0 ? 1 : channel === 2 ? 0.055 : 0)
        const d = segmentDistance(x, z, a, b) + rough
        const k = (j * res + i) * 4 + channel
        data[k] = Math.max(data[k], Math.round((1 - smooth(d, inner, outer)) * cover * 255))
      }
    }
  }
  const turf = site.turf ?? (site.boundary ? [site.boundary] : undefined)
  if (turf) {
    for (let j = 0; j < res; j++) {
      if (j % 4 === 0) yield
      for (let i = 0; i < res; i++) {
        const x = origin.x + (i + 0.5) * dx, z = origin.y + (j + 0.5) * dz
        let distance = Infinity
        for (const poly of turf) {
          let edge = Infinity
          for (let k = 0; k < poly.length; k++) edge = Math.min(edge, segmentDistance(x, z, poly[k], poly[(k + 1) % poly.length]))
          distance = Math.min(distance, pointInPoly(x, z, poly) ? -edge : edge)
        }
        data[(j * res + i) * 4] = Math.round((1 - smooth(distance + roughEdge(x, z), -1.8, 6.4)) * 255)
      }
    }
    for (const [a, b] of foregrounds) yield* paint(0, a, b, 4.7, 9.5, 0.94)
  } else {
    for (const poly of footprint) for (const [i, p] of poly.entries()) yield* paint(0, p, poly[(i + 1) % poly.length], 10.4, 17.1)
    if (!footprint.length) yield* paint(0, [0, 0], [0, 0], 20, 27)
    for (const [a, b] of foregrounds) yield* paint(0, a, b, 4.8, 11)
  }
  if (site.boundary) {
    for (let j = 0; j < res; j++) {
      if (j % 4 === 0) yield
      for (let i = 0; i < res; i++) {
        const k = (j * res + i) * 4
        if (data[k] && !pointInPoly(origin.x + (i + 0.5) * dx, origin.y + (j + 0.5) * dz, site.boundary)) data[k] = 0
      }
    }
  }
  for (const { a, b, platform } of walls) {
    if (!platform) yield* paint(1, a, b, 0.28, 0.62)
    // A soft contact footprint shares the mask with drainage and path edges.
    yield* paint(3, a, b, 0.07, platform ? 0.78 : 1.0, platform ? 0.57 : 0.78)
  }
  for (const p of site.paths ?? []) {
    if (p.kind === 'stepping') continue
    const [left, right] = pathSides(p.pts, p.width * 0.5)
    const outline = [...left, ...right.reverse()]
    for (const [i, pt] of outline.entries()) yield* paint(2, pt, outline[(i + 1) % outline.length], 0.035, PATH_SHOULDER)

  }
  const map = new THREE.DataTexture(data, res, res)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const sample = (x: number, z: number, channel: number) => {
    const px = (x - origin.x) / dx - 0.5, pz = (z - origin.y) / dz - 0.5
    const i = Math.floor(px), j = Math.floor(pz)
    if (i < 0 || j < 0 || i >= res - 1 || j >= res - 1) return 0
    const k = (j * res + i) * 4 + channel
    const lerp = THREE.MathUtils.lerp
    return lerp(lerp(data[k], data[k + 4], px - i), lerp(data[k + res * 4], data[k + (res + 1) * 4], px - i), pz - j) / 255
  }
  const coast = makeCoast(site)
  const turfAt = (x: number, z: number) => {
    if (coast && isStreet(coast, x, z)) return 0
    const shoulder = Math.max(sample(x, z, 1), sample(x, z, 2) * 0.77)
    return sample(x, z, 0) * (1 - smooth(shoulder, 0.11, 0.91))
  }
  return { map, origin, size, sample, turfAt }
}

type GroundMask = ReturnType<typeof makeGroundMask>

const MICRO_SIZE = 384
const MICRO_PERIOD = 0.60
let turfMicroMap: THREE.DataTexture | undefined

/** Repeatable blade and soil relief, with the slopes prefiltered independently of height. */
function turfMicroTexture(): THREE.DataTexture {
  if (turfMicroMap) return turfMicroMap
  const random = mulberry(6829)
  const height = new Float32Array(MICRO_SIZE ** 2)
  const blades = new Float32Array(height.length)
  const grain = new Float32Array(height.length)
  const wrap = (n: number) => (n + MICRO_SIZE) % MICRO_SIZE
  const index = (x: number, y: number) => wrap(y) * MICRO_SIZE + wrap(x)
  for (let i = 0; i < grain.length; i++) {
    const soil = random() - 0.5
    grain[i] = soil
    height[i] = soil * 0.16
  }
  for (let i = 0; i < 3100; i++) {
    const x = random() * MICRO_SIZE, y = random() * MICRO_SIZE
    const angle = random() * Math.PI * 2
    const c = Math.cos(angle), s = Math.sin(angle)
    const reach = 1.8 + random() * 8
    const width = 0.47 + random() * 1.28
    const bend = (random() - 0.5) * 2.1
    const color = 0.12 + random() * 0.32
    const bounds = Math.ceil(reach + width + Math.abs(bend))
    for (let iy = Math.floor(y) - bounds; iy <= y + bounds; iy++) {
      for (let ix = Math.floor(x) - bounds; ix <= x + bounds; ix++) {
        const dx = ix - x, dy = iy - y
        const along = (c * dx + s * dy) / reach
        if (Math.abs(along) >= 1) continue
        const across = (-s * dx + c * dy - bend * along * along) / (width * (1.0 - 0.62 * along))
        const profile = (1 - along * along) * (1 - across * across)
        if (Math.abs(across) >= 1) continue
        const j = index(ix, iy)
        height[j] = Math.max(height[j], profile * (0.28 + color))
        blades[j] = Math.max(blades[j], profile * color)
      }
    }
  }
  const data = new Uint8Array(height.length * 4)
  for (let y = 0; y < MICRO_SIZE; y++) {
    for (let x = 0; x < MICRO_SIZE; x++) {
      const i = index(x, y)
      data[i * 4] = 128 + 123 * (height[index(x - 1, y)] - height[index(x + 1, y)])
      data[i * 4 + 1] = 128 + 123 * (height[index(x, y - 1)] - height[index(x, y + 1)])
      data[i * 4 + 2] = 127 + 197 * (blades[i] - 0.12 + grain[i] * 0.15)
      data[i * 4 + 3] = 127 + grain[i] * 116
    }
  }
  const texture = new THREE.DataTexture(data, MICRO_SIZE, MICRO_SIZE)
  texture.name = 'Ground.TurfRelief'
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return turfMicroMap = texture
}

const BAKE_HALF_SIZE = 75

/** Cache the static base color and bump height in world space. Roughness is uniform. */
export class GroundBake {
  private target: THREE.WebGLRenderTarget | null = null
  readonly texture = new THREE.Uniform<THREE.Texture | null>(null)
  readonly ready = new THREE.Uniform(false)
  readonly detailRange = new THREE.Uniform(new THREE.Vector2(4, 10))

  constructor(private readonly eye: THREE.Vector3) {}

  render(renderer: THREE.WebGLRenderer, source: THREE.MeshStandardMaterial, surfaces: readonly THREE.Mesh[]): void {
    if (this.target || !source.map?.image) return
    const target = new THREE.WebGLRenderTarget(1536, 1536, {
      depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
      type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    })
    target.texture.name = 'Ground.BaseColorHeight'
    const material = source.clone()
    material.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer)
      shader.fragmentShader = '#define GROUND_BAKE\n' + shader.fragmentShader
      shader.uniforms.uBakeEye = { value: this.eye }
      shader.uniforms.uGroundWindowDetail = { value: 0 }
      shader.uniforms.uSiteDaylight = { value: 1 }
    }
    material.customProgramCacheKey = () => source.customProgramCacheKey() + '-bake'
    material.toneMapped = false
    material.blending = THREE.NoBlending
    const scene = new THREE.Scene()
    for (const [i, surface] of surfaces.entries()) {
      const mesh = new THREE.Mesh(surface.geometry, material)
      mesh.renderOrder = i
      scene.add(mesh)
    }
    const half = BAKE_HALF_SIZE
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 10000)
    camera.position.set(0, 4000, 0)
    camera.up.set(0, 0, -1)
    camera.lookAt(0, 0, 0)
    const previous = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      this.target = target
      this.texture.value = target.texture
      this.ready.value = true
    } finally {
      renderer.setRenderTarget(previous, face, mip)
      material.dispose()
      if (this.target !== target) target.dispose()
    }
  }

  dispose(): void {
    this.ready.value = false
    this.texture.value = null
    this.target?.dispose()
    this.target = null
  }
}

/** A single opaque PBR surface blends dry cover, soil and rock into the maintained yard. */
export function coastalGround(kind: SiteSpec['ground'], mask: GroundMask, compact: boolean, coast: Coast | null, sea: number,
  daylight: THREE.Uniform<number>, windowDetail?: THREE.Uniform<number>, backplate?: LaBackplate, bake?: GroundBake): THREE.MeshStandardMaterial {
  const gravel = kind === 'gravel' || kind === 'desert'
  const yard = gravel ? 'tex/sandy_gravel' : 'tex/coastal_turf'
  const tile = gravel ? 1.6 : 2.2
  const mat = new THREE.MeshStandardMaterial({
    map: assetTexture(`${yard}/color.webp`, true, tile),
    normalMap: compact || !gravel ? null : assetTexture(`${yard}/normal.webp`, false, tile),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.97, vertexColors: true,
  })
  const straw = assetTexture('tex/coastal_dry/color.webp')
  const soil = assetTexture('tex/forest_ground/color.webp')
  const stone = assetTexture('tex/coastal_rock/color.webp')
  const drainage = assetTexture('tex/sandy_gravel/color.webp')
  const micro = gravel ? null : turfMicroTexture()
  setTextureDependencies(mat, micro ? [straw, soil, stone, drainage, micro] : [straw, soil, stone, drainage])
  const olive = new THREE.Color('#3e482d'), sage = new THREE.Color('#5b6549')
  const turfRoot = new THREE.Color(kind === 'meadow' ? '#607242' : '#557039')
  const terrainRoad = compact && coast !== null
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uGroundMask: { value: mask.map },
      ...(micro && { uTurfMicro: { value: micro } }),
      ...(bake && { uGroundBake: bake.texture, uGroundBakeEnabled: bake.ready, uGroundDetailRange: bake.detailRange }),
      uGroundSkyDiffuse: groundSkyDiffuse,
      uGroundValleyHaze: groundValleyHaze,
      uGroundWindowDetail: windowDetail ?? { value: 0 },
      ...backplate?.uniforms,
      uMaskOrigin: { value: mask.origin },
      uMaskSize: { value: mask.size },
      uStraw: { value: straw },
      uSoil: { value: soil },
      uStone: { value: stone },
      uDrainage: { value: drainage },
      uOlive: { value: olive },
      uTurfRoot: { value: turfRoot },
      uSiteDaylight: daylight,
      uSage: { value: sage },
      uSeaLevel: { value: coast ? sea : -10000 },
      uShoreBase: { value: coast?.shoreBase ?? 0 },
      uCoastFrame: { value: new THREE.Vector3(Math.sin(coast?.angle ?? 0), Math.cos(coast?.angle ?? 0), coast?.phase ?? 0) },
    })
    sh.vertexShader = 'attribute float curvature;\nvarying float vCurvature;\nvarying vec3 vSite;\nvarying vec3 vSiteNormal;\n' + sh.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        vSite = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSiteNormal = mat3(modelMatrix) * normal;
        vCurvature = curvature;`)
    sh.fragmentShader = `
      varying vec3 vSite;
      varying vec3 vSiteNormal;
      varying float vCurvature;
      uniform sampler2D uGroundMask, uStraw, uSoil, uStone, uDrainage;
      ${micro ? 'uniform sampler2D uTurfMicro;' : ''}
      uniform vec2 uMaskOrigin, uMaskSize;
      uniform vec3 uOlive, uSage, uCoastFrame, uTurfRoot;
      uniform float uSeaLevel, uShoreBase, uSiteDaylight, uGroundSkyDiffuse, uGroundValleyHaze;
      float terrainHash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float terrainNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(terrainHash(i), terrainHash(i + vec2(1, 0)), f.x),
                   mix(terrainHash(i + vec2(0, 1)), terrainHash(i + vec2(1, 1)), f.x), f.y);
      }
      // Turn smooth world-space noise into overlapping random texture phases.
      vec4 terrainPhases(float variation) {
        float cell = floor(variation);
        vec2 a = vec2(terrainHash(vec2(cell, 4.7)), terrainHash(vec2(cell, 8.1)));
        vec2 b = vec2(terrainHash(vec2(cell + 1.0, 4.7)), terrainHash(vec2(cell + 1.0, 8.1)));
        return vec4(a, b);
      }
      uniform float uGroundWindowDetail;
      ${bake ? `uniform highp sampler2D uGroundBake;
      uniform bool uGroundBakeEnabled;
      uniform vec2 uGroundDetailRange;
      uniform vec3 uBakeEye;` : ''}
      ${backplate ? laBackplateGLSL : ''}
      vec3 terrainTile(sampler2D tex, vec2 uv, vec4 phases, float blend, vec2 dx, vec2 dy, float eyeDistance) {
        ${compact ? `if (uGroundWindowDetail < 0.5 || eyeDistance >= 28.0)
          return textureGrad(tex, uv + mix(phases.xy, phases.zw, blend), dx, dy).rgb;` : ''}
        ${compact ? `
          float detail = 1.0 - smoothstep(19.0, 28.0, eyeDistance);
          vec2 phase = mix(phases.xy, phases.zw, blend);
          phases = mix(vec4(phase, phase), phases, detail);` : ''}
        return mix(textureGrad(tex, uv + phases.xy, dx, dy), textureGrad(tex, uv + phases.zw, dx, dy), blend).rgb;
      }
      float terrainLuma(vec3 color) {
        return dot(color, vec3(0.299, 0.587, 0.114));
      }
    ` + sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance *= uGroundSkyDiffuse;')
      .replace('#include <opaque_fragment>', `
        ${coast ? `if (eyeDistance > 120.0) {
          // Integrate the first ridges into a shallow coastal inversion.
          // Higher crests stay clearer than the valleys at the same depth.
          float nearHaze = smoothstep(120.0, 410.0, eyeDistance);
          float middleHaze = smoothstep(360.0, 920.0, eyeDistance);
          float farHaze = smoothstep(780.0, 2400.0, eyeDistance);
          float valley = 1.0 - smoothstep(22.0, 135.0, vSite.y - uSeaLevel);
          float inversion = valley * nearHaze * uGroundValleyHaze;
          vec3 air = mix(vec3(0.075, 0.097, 0.148), vec3(0.29, 0.40, 0.52), uSiteDaylight);
          air = mix(air, vec3(0.44, 0.35, 0.28), inversion * 0.52);
          float fog = (0.12 * nearHaze + 0.18 * middleHaze + 0.27 * farHaze + 0.16 * inversion)
            * mix(0.28, 1.0, uSiteDaylight);
          outgoingLight = mix(outgoingLight, air, fog);
        }` : ''}
        ${backplate ? `if (uLaBackplateOn) {
          // Keep the real parcel and transition into the photographed distance
          // along the same world-space ray used by the sky.
          float farWeight = laExteriorWeight(eyeDistance);
          vec3 landscape = laExterior(cameraPosition, normalize(vSite - cameraPosition));
          outgoingLight = mix(outgoingLight, landscape, farWeight);
        }` : ''}
        #include <opaque_fragment>`)
      // The path tracer uses the baked vertex tint. Use the full splat instead in the raster view.
      .replace('#include <color_fragment>', `
        vec2 p = vSite.xz;
        // 0.25 mip of sharpening, with stable gradients through phase changes and distance fades.
        const float mip = 0.841;
        vec2 dx = dFdx(p) * mip, dy = dFdy(p) * mip;
        vec3 siteDx = dFdx(vSite) * mip, siteDy = dFdy(vSite) * mip;
        vec2 yardDx = dFdx(vMapUv) * mip, yardDy = dFdy(vMapUv) * mip;
        #ifdef GROUND_BAKE
          float eyeDistance = length(vSite - uBakeEye);
        #else
          float eyeDistance = length(vViewPosition);
        #endif
        float groundHeight = 0.0, groundBorder = 0.0, groundTurf = 0.0, windowNormal = 0.0;
        vec2 groundOffset = vec2(0.0);
        ${micro ? 'vec3 microNormal = vec3(0.0);' : ''}
        float bakedBlend = 0.0;
        float microTurf = 0.0, microCover = 0.0, microPhase = 0.0;
        ${bake ? `
        #ifndef GROUND_BAKE
          if (uGroundBakeEnabled && uGroundWindowDetail < 0.5) {
            float edge = max(abs(p.x), abs(p.y));
            bakedBlend = smoothstep(uGroundDetailRange.x, uGroundDetailRange.y, eyeDistance)
              * (1.0 - smoothstep(${BAKE_HALF_SIZE - 7}.0, ${BAKE_HALF_SIZE - 1}.0, edge));
          }
          if (bakedBlend < 1.0) {
        #endif` : ''}
        vec4 mask = textureGrad(uGroundMask, (p - uMaskOrigin) / uMaskSize, dx / (uMaskSize * mip), dy / (uMaskSize * mip));
        vec3 n = normalize(vSiteNormal);
        float slope = length(n.xz) / max(n.y, 0.1);
        float broad = terrainNoise(p * 0.059 + 12.5);
        float mottle = terrainNoise(p * 0.34 + vec2(12.3, -9.7));
        float patches = broad * 0.42 + terrainNoise(p * 0.133 - 24.3) * 0.32 + mottle * 0.26;
        ${coast ? `
        float across = p.x * uCoastFrame.y - p.y * uCoastFrame.x;
        float along = p.x * uCoastFrame.x + p.y * uCoastFrame.y;
        float phase = uCoastFrame.z;
        float inland = uShoreBase + (${shorelineGLSL}) - along;
        float bluff = smoothstep(11.0, 21.0, inland) * (1.0 - smoothstep(54.0, 72.0, inland));
        float headland = smoothstep(32.0, 51.0, inland) * smoothstep(21.0, 46.0, along);
        float upland = smoothstep(77.0, 152.0, length(p)) * (1.0 - smoothstep(-25.0, 35.0, along));` :
          'float bluff = 0.0; float upland = 0.0; float headland = 0.0;'}
        float scrub = mix(smoothstep(0.21, 0.60, patches), 0.80, headland * 0.73);
        float rock = smoothstep(0.44, 0.93, slope + (patches - 0.49) * 0.29)
          * mix(0.32 * (1.0 - upland), 1.0, bluff);
        float turf = mask.r * (1.0 - smoothstep(0.36, 0.83, slope));
        float phaseShift = terrainNoise(p * 0.055 + 8.7) * 5.0;
        vec4 phases = terrainPhases(phaseShift);
        float phaseBlend = smoothstep(0.14, 0.86, fract(phaseShift));
        vec2 tileOffset = mix(phases.xy, phases.zw, phaseBlend);
        float midDetail = 1.0 - smoothstep(62.0, 155.0, eyeDistance);
        float macroDetail = 0.0;
        vec3 wild = vec3(0.0);
        if (turf < 1.0 && upland < 1.0) {
          vec3 dry = terrainTile(uStraw, p * 0.44, phases, phaseBlend, dx * 0.44, dy * 0.44, eyeDistance);
          vec3 earth = terrainTile(uSoil, p * 0.39 + vec2(0.6, 0.31), phases.yxwz, phaseBlend, dx * 0.39, dy * 0.39, eyeDistance);
          vec3 macroStraw = textureGrad(uStraw, p * 0.09 + tileOffset, dx * 0.09, dy * 0.09).rgb;
          vec3 macroSoil = textureGrad(uSoil, p * 0.02 - tileOffset.yx, dx * 0.02, dy * 0.02).rgb;
          macroDetail = terrainLuma(mix(macroStraw * 1.2, macroSoil * 0.75, 0.46));
          vec3 canopy = mix(uOlive, uSage, smoothstep(0.30, 0.77, broad * 0.64 + mottle * 0.36));
          canopy *= 0.76 + 0.29 * mottle + 0.94 * macroDetail;
          wild = mix(dry * vec3(0.53, 0.53, 0.43), earth * vec3(0.48, 0.46, 0.42), 0.48);
          wild = mix(wild, canopy, scrub) * (0.88 + 0.88 * macroDetail);
        }
        float colony = terrainNoise(p * 0.021 + vec2(14.0, -9.0)) * 0.76 + broad * 0.24;
        float cover = smoothstep(0.23, 0.57, colony);
        vec3 distant = mix(uSage * 0.62, uOlive * 0.81, cover);
        distant *= mix(0.75, 1.0, uSiteDaylight) * mix(0.70, 1.0, 1.0 - vCurvature);
        distant *= 1.0 + (mottle - 0.5) * 0.20 * uSiteDaylight;
        distant = mix(uOlive * 0.47, distant, mix(0.30, 1.0, uSiteDaylight));
        wild = mix(wild, distant, upland);
        float exposed = rock * (1.0 - turf);
        // Fixed-axis projections keep texture density steady across bends and steep banks.
        vec3 projection = abs(n);
        projection *= projection;
        projection *= projection;
        projection /= projection.x + projection.y + projection.z;
        vec2 rockXZ = p * vec2(0.62, 0.85);
        vec2 rockYZ = vec2(p.y * 0.66, -vSite.y * 1.12);
        vec2 rockXY = vec2(p.x * 0.66, -vSite.y * 1.12);
        vec2 rockYZdx = siteDx.zy * vec2(0.66, -1.12), rockYZdy = siteDy.zy * vec2(0.66, -1.12);
        vec2 rockXYdx = siteDx.xy * vec2(0.66, -1.12), rockXYdy = siteDy.xy * vec2(0.66, -1.12);
        bool sideX = projection.x > projection.z;
        vec2 sideUV = sideX ? rockYZ : rockXY;
        vec2 sideDx = sideX ? rockYZdx : rockXYdx;
        vec2 sideDy = sideX ? rockYZdy : rockXYdy;
        vec3 sandstone = vec3(0.0);
        if (exposed > 0.0) {
          vec3 topRock = textureGrad(uStone, rockXZ + tileOffset, dx * vec2(0.62, 0.85), dy * vec2(0.62, 0.85)).rgb;
          ${compact ? `
          vec3 sideRock = textureGrad(uStone, sideUV + tileOffset, sideDx, sideDy).rgb;
          sandstone = mix(sideRock, topRock, projection.y);` : `
          sandstone = textureGrad(uStone, rockYZ + tileOffset, rockYZdx, rockYZdy).rgb * projection.x + topRock * projection.y
                     + textureGrad(uStone, rockXY + tileOffset, rockXYdx, rockXYdy).rgb * projection.z;`}
          sandstone = mix(sandstone, vec3(terrainLuma(sandstone)), 0.33);
          sandstone *= mix(vec3(0.55, 0.52, 0.43), vec3(0.99, 0.94, 0.82),
            smoothstep(0.24, 0.84, terrainNoise(vec2(p.x * 0.09 + p.y * 0.1, vSite.y * 0.44))));
          wild = mix(wild, sandstone, exposed);
        }

        float aboveSea = vSite.y - uSeaLevel;
        // Sand is noticeably darker along the damp wash left by the last wave.
        float sand = (1.0 - smoothstep(2.8, 4.8, aboveSea + (patches - 0.5) * 2.4)) * (1.0 - rock);
        ${terrainRoad ? `
        float bend = ${streetGLSL};
        float road = (1.0 - smoothstep(2.85, 3.45, abs(along - bend)))
          * (1.0 - smoothstep(${STREET_END - 4}.0, ${STREET_END + 1}.0, abs(across)));` : 'const float road = 0.0;'}
        float wash = 0.0;
        if (sand > 0.0 || road > 0.0) {
          wash = textureGrad(uDrainage, p * 0.52, dx * 0.52, dy * 0.52).r;
          wild = mix(wild, mix(vec3(0.16, 0.12, 0.08), vec3(0.43, 0.365, 0.25),
            smoothstep(0.18, 1.9, aboveSea)) * (0.87 + 0.66 * wash), sand);
        }

        vec3 yard = vec3(0.0);
        if (turf > 0.0) {
          yard = terrainTile(map, vMapUv, phases, phaseBlend, yardDx, yardDy, eyeDistance);
          ${gravel ? `
          yard *= vec3(0.88, 0.87, 0.79);` : `
          float grain = mottle;
          float growth = mix(patches, mottle, 0.36);
          vec2 stripeDir = ${coast ? 'vec2(uCoastFrame.y, -uCoastFrame.x)' : 'vec2(1.0, 0.0)'};
          const float stripeWidth = 2.15;
          float stripeCoord = dot(p, stripeDir) / stripeWidth;
          float stripeFootprint = (abs(dot(dx, stripeDir)) + abs(dot(dy, stripeDir))) / (stripeWidth * mip);
          float stripe = sin((stripeCoord + broad * 0.13) * 6.283185)
            * (1.0 - smoothstep(0.08, 0.55, stripeFootprint)) * mix(0.30, 1.0, growth);
        #ifdef GROUND_BAKE
            float side = clamp(dot((uBakeEye.xz - p) / max(eyeDistance, 0.01), stripeDir) * 3.0, -1.0, 1.0);
        #else
            float side = clamp(dot((cameraPosition.xz - p) / max(eyeDistance, 0.01), stripeDir) * 3.0, -1.0, 1.0);
        #endif
          float wear = max(1.0 - smoothstep(0.27, 0.92, turf), mask.b * 0.85) * (0.40 + 0.60 * growth);
          yard = mix(uTurfRoot, yard * vec3(0.90, 0.82, 0.96), 0.46);
          yard *= (1.0 + 0.35 * (growth - 0.5) + 0.20 * (grain - 0.5) + 0.11 * stripe * side);
          yard = mix(yard, yard * vec3(1.24, 1.08, 0.72), wear * 0.72);`}
        }
        float transition = 4.0 * turf * (1.0 - turf);
        float yardCover = clamp(turf + (mottle - 0.53) * transition * 0.32, 0.0, 1.0);
        vec3 groundColor = mix(wild, yard, yardCover);
        float border = smoothstep(0.11, 0.91, max(mask.g, mask.b * 0.77));
        ${terrainRoad ? 'groundColor = mix(groundColor, vec3(0.144, 0.134, 0.128) * (0.91 + 0.18 * wash), road);' : ''}
        float closeDetail = (1.0 - smoothstep(5.0, 21.0, eyeDistance)) * (1.0 - road) * (1.0 - sand) * (1.0 - border);
        float graniteHeight = 0.0;
        ${windowDetail ? `if (uGroundWindowDetail > 0.5) {
          // For this sightline replace the coarse repeating scan with
          // non-repeating weathered granite and retain the slope normals.
          float nearYard = closeDetail * (1.0 - smoothstep(0.48, 0.90, slope));
          vec2 aggregateUv = p * 37.0;
          float aggregate = (terrainNoise(aggregateUv) - 0.5) *
            (1.0 - smoothstep(0.32, 1.2, max(fwidth(aggregateUv.x), fwidth(aggregateUv.y))));
          float mineral = mix(0.83, 1.21, patches) + aggregate * 0.18;
          vec3 granite = mix(vec3(0.17, 0.15, 0.12), vec3(0.26, 0.24, 0.19), scrub) * mineral;
          groundColor = mix(groundColor, granite, nearYard * 0.70);
          graniteHeight = 0.0025 * aggregate * nearYard;
          closeDetail = 0.0;
        }` : ''}
        ${gravel ? `
        // Each scan supplies both fine albedo contrast and a signed height for surface-gradient normals.
        // The world-space period is 45 cm and the same phase is used by both channels.
        const vec2 detailScale = vec2(1.0, -1.0) / 0.45;
        vec2 detailUV = p * detailScale + tileOffset;
        vec2 detailDx = dx * detailScale, detailDy = dy * detailScale;
        vec4 detailSample = vec4(0.0);
        if (closeDetail > 0.0) {
          if (yardCover > 0.0) {
            detailSample.x = yardCover * (terrainLuma(textureGrad(map, detailUV, detailDx, detailDy).rgb)
              - 0.377);
          }
          float wildCover = 1.0 - yardCover;
          float litter = wildCover * (1.0 - exposed);
          if (litter > 0.0) {
            float soilCover = mix(0.34, 0.66, mottle);
            detailSample.y = litter * (1.0 - soilCover) *
              (terrainLuma(textureGrad(uStraw, detailUV + 0.32, detailDx, detailDy).rgb) - 0.123);
            detailSample.z = litter * soilCover *
              (terrainLuma(textureGrad(uSoil, detailUV - 0.39, detailDx, detailDy).rgb) - 0.248);
          }
          if (exposed > 0.0) {
            // Continue the rock grain up the bank, where a horizontal projection would stretch it.
            vec3 rockTop = textureGrad(uStone, detailUV, detailDx, detailDy).rgb;
            const vec2 rockDetailScale = vec2(1.0 / 0.66, 1.0 / 1.12) / 0.45;
            vec3 rockSide = textureGrad(uStone, sideUV * rockDetailScale + tileOffset,
              sideDx * rockDetailScale, sideDy * rockDetailScale).rgb;
            detailSample.w = wildCover * exposed * (terrainLuma(mix(rockSide, rockTop, projection.y)) - 0.161);
          }
        }
        float albedoDetail = dot(detailSample, vec4(2.5, 8.0, 3.2, 2.8));
        groundColor *= 1.0 + clamp(albedoDetail, -0.43, 0.49) * closeDetail;
        ` : `
        // The live micro layer takes over the foreground independently of the macro cache.
        microTurf = yardCover;
        microCover = (1.0 - exposed) * closeDetail;
        ${bake ? `
        #ifndef GROUND_BAKE
          if (uGroundBakeEnabled) microCover *= 1.0 - smoothstep(uGroundDetailRange.y * 0.65, uGroundDetailRange.y, eyeDistance);
        #endif` : ''}
        microPhase = phaseShift;
        `}
        vec3 gravel = vec3(0.0);
        if (border > 0.0) {
          float gravelScale = 1.78;
          ${windowDetail ? 'if (uGroundWindowDetail > 0.5) gravelScale = 6.2;' : ''}
          gravel = textureGrad(uDrainage, p * gravelScale, dx * gravelScale, dy * gravelScale).rgb * mix(0.54, 0.63, mask.b);
          gravel *= mix(vec3(1.0), vec3(0.92, 0.86, 0.73), mask.b);
        }
        float contact = mask.a * 0.54 + smoothstep(0.37, 0.99, mask.g) * 0.12
          + smoothstep(0.56, 0.99, mask.b) * 0.16;
        diffuseColor.rgb = mix(groundColor * mix(1.0, mix(0.84, 1.13, broad), (1.0 - turf) * (1.0 - upland)), gravel, border) * (1.0 - contact);
      float bankDetail = 1.0 - smoothstep(50.0, 115.0, eyeDistance);
      groundHeight = terrainLuma(sandstone) * 0.063 * exposed * bankDetail
        ${gravel ? '+ dot(detailSample, vec4(0.027, 0.049, 0.032, 0.026)) * closeDetail' : ''}
        + macroDetail * 0.31 * midDetail * (1.0 - turf) * (1.0 - upland) * smoothstep(3.0, 13.0, eyeDistance)
        + mottle * scrub * (1.0 - turf) * 0.09 * bankDetail;
      ${windowDetail ? `if (uGroundWindowDetail > 0.5) {
        float foreground = 1.0 - smoothstep(24.0, 44.0, eyeDistance);
        groundHeight = mix(groundHeight, graniteHeight + mottle * 0.010, foreground);
        windowNormal = 0.85 * foreground;
      }` : ''}
      groundTurf = turf;
      groundBorder = border;
      groundOffset = tileOffset;
      ${bake ? `
      #ifdef GROUND_BAKE
        gl_FragColor = vec4(diffuseColor.rgb, clamp(groundHeight * (1.0 - groundBorder) * 2.0 + 0.5, 0.0, 1.0));
        return;
      #else
        }
        if (bakedBlend > 0.0) {
          const float bakeSize = ${2 * BAKE_HALF_SIZE}.0;
          vec4 cached = textureGrad(uGroundBake, vec2(p.x, -p.y) / bakeSize + 0.5,
            vec2(dx.x, -dx.y) / bakeSize, vec2(dy.x, -dy.y) / bakeSize);
          diffuseColor.rgb = mix(diffuseColor.rgb, cached.rgb, bakedBlend);
          float height = (cached.a - 0.5) * 0.5 * (1.0 - smoothstep(50.0, 155.0, eyeDistance));
          groundHeight = mix(groundHeight * (1.0 - groundBorder), height, bakedBlend);
          groundBorder *= 1.0 - bakedBlend;
        }
      #endif` : ''}
      ${micro ? `
      #ifndef GROUND_BAKE
        if (microCover > 0.0) {
          // Rotate the grain off the world axes and warp it continuously with the
          // low-frequency phase noise already used for the substrate.
          const mat2 grainFrame = mat2(0.8, 0.6, -0.6, 0.8);
          const float microScale = ${1 / MICRO_PERIOD};
          vec2 microUV = grainFrame * p * microScale + microPhase * vec2(0.77, 0.43);
          vec4 grain = textureGrad(uTurfMicro, microUV, grainFrame * dx * microScale, grainFrame * dy * microScale);
          float grainContrast = mix((grain.a - 0.5) * 0.54, (grain.b - 0.5) * 1.68, microTurf);
          diffuseColor.rgb *= 1.0 + grainContrast * microCover;
          vec2 grainTilt = transpose(grainFrame) * (grain.rg - 0.5)
            * (microCover * mix(0.18, 0.52, microTurf));
          microNormal = mat3(viewMatrix) * vec3(grainTilt.x, 0.0, grainTilt.y);
        }
      #endif
      ` : ''}
    `)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 groundNormal = normal;
      #ifdef USE_NORMALMAP_TANGENTSPACE
        if (bakedBlend < 1.0) {
          vec3 mapN = textureGrad(normalMap, vNormalMapUv + groundOffset, yardDx, yardDy).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale * groundTurf * (1.0 - smoothstep(12.0, 92.0, eyeDistance)) * (1.0 - groundBorder) * (1.0 - bakedBlend);
          ${windowDetail ? 'if (uGroundWindowDetail > 0.5) mapN.xy *= 0.33;' : ''}
          normal = normalize(tbn * mapN);
        }
      #endif
      ${micro ? 'normal += microNormal;' : ''}
      ${windowDetail ? 'normal = normalize(mix(normal, groundNormal, windowNormal));' : ''}
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      vec3 bx = cross(sy, groundNormal), by = cross(groundNormal, sx);
      float det = dot(sx, bx) * faceDirection;
      vec3 grad = sign(det) * (dFdx(groundHeight) * bx + dFdy(groundHeight) * by);
      normal = normalize(max(abs(det), 0.00000001) * normal - grad * (1.0 - groundBorder));
    `)
  }
  mat.customProgramCacheKey = () => `coastal-ground-${gravel}-${compact}-${coast !== null}-${!!windowDetail}-${!!bake}`
  return mat
}

/** Photo mode consumes standard PBR attributes, including these low-frequency ground colors. */
export function* colorPhotoGround(g: THREE.BufferGeometry, kind: SiteSpec['ground'], mask: GroundMask): Generator<void> {
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  const gravel = kind === 'gravel' || kind === 'desert'
  const base = new THREE.Color(gravel ? '#ada396' : '#606d30')
  const tint = (hex: string) => new THREE.Color(hex).multiply(new THREE.Color().setRGB(1 / base.r, 1 / base.g, 1 / base.b))
  const yard = tint(gravel ? '#a39782' : '#50612c')
  const dry = tint('#636b4e')
  const rock = tint('#9a7855')
  const edge = tint('#8d8272')
  const c = new THREE.Color(), ground = new THREE.Color()
  const colors = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    if (i % 512 === 0) yield
    const x = p.getX(i), z = p.getZ(i)
    const slope = Math.hypot(n.getX(i), n.getZ(i)) / Math.max(n.getY(i), 0.1)
    const wet = mask.sample(x, z, 0)
    const border = Math.max(mask.sample(x, z, 1), mask.sample(x, z, 2) * 0.77)
    ground.copy(dry).lerp(rock, THREE.MathUtils.smoothstep(slope, 0.29, 0.57))
    c.copy(ground).lerp(yard, wet * (1 - THREE.MathUtils.smoothstep(slope, 0.36, 0.83))).lerp(edge, border).toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}
