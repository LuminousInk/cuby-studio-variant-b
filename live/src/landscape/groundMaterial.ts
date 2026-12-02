import { laBackplateGLSL } from '../engine/laBackplate'
import type { LaBackplate } from '../engine/laBackplate'
import { finishSlices } from '../engine/sceneWork'
import * as THREE from 'three'
import type { SiteSpec, V2, ViewSpec } from '../model/spec'
import { assetTexture, setTextureDependencies, withoutWindowLighting } from '../engine/materials'
import { mulberry, pointInPoly } from '../builder/geo'
import { exteriorForegrounds, shorelineGLSL, streetGLSL, STREET_END, makeCoast, isStreet, type Coast } from './coastalSite'

import { LANDFORM_PERIOD } from './landform'

export const PATH_SHOULDER = 0.41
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

export function* groundMaskSlices(site: SiteSpec, footprint: V2[][], walls: GroundContact[], views: readonly ViewSpec[],
  designedTurf = false) {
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
        const edge = designedTurf
          ? smooth(distance + roughEdge(x, z) * 0.16, -0.36, 0.65)
          : smooth(distance + roughEdge(x, z), -1.8, 6.4)
        data[(j * res + i) * 4] = Math.round((1 - edge) * 255)
      }
    }
    if (!designedTurf) for (const [a, b] of foregrounds) yield* paint(0, a, b, 4.7, 9.5, 0.94)
  } else {
    for (const poly of footprint) for (const [i, p] of poly.entries()) yield* paint(0, p, poly[(i + 1) % poly.length], 10.4, 17.1)
    if (!footprint.length) yield* paint(0, [0, 0], [0, 0], 20, 27)
    for (const [a, b] of foregrounds) yield* paint(0, a, b, 4.8, 11)
  }
  if (site.boundary && !designedTurf) {
    const boundary = site.boundary
    for (let j = 0; j < res; j++) {
      if (j % 4 === 0) yield
      for (let i = 0; i < res; i++) {
        const k = (j * res + i) * 4
        if (!data[k]) continue
        const x = origin.x + (i + 0.5) * dx, z = origin.y + (j + 0.5) * dz
        if (!pointInPoly(x, z, boundary)) { data[k] = 0; continue }
        let edge = 2.5
        for (let a = 0; a < boundary.length; a++) edge = Math.min(edge, segmentDistance(x, z, boundary[a], boundary[(a + 1) % boundary.length]))
        data[k] *= smooth(edge + roughEdge(x, z) * 0.55, 0.45, 2.5)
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
  map.anisotropy = 4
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
  readonly detailRange: THREE.Uniform<THREE.Vector2>

  constructor(private readonly eye: THREE.Vector3, private readonly high = false) {
    this.detailRange = new THREE.Uniform(high ? new THREE.Vector2(7, 15) : new THREE.Vector2(4, 10))
  }

  render(renderer: THREE.WebGLRenderer, source: THREE.MeshStandardMaterial, surfaces: readonly THREE.Mesh[]): void {
    if (this.target || !source.map?.image) return
    const size = this.high ? 2048 : 1536
    const target = new THREE.WebGLRenderTarget(size, size, {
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
export function coastalGround(site: SiteSpec, mask: GroundMask, relief: THREE.DataTexture, compact: boolean, coast: Coast | null, sea: number,
  daylight: THREE.Uniform<number>, windowDetail?: THREE.Uniform<number>, backplate?: LaBackplate, bake?: GroundBake, surveyed = false, imagery = false): THREE.MeshStandardMaterial {
  const kind = site.ground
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
  setTextureDependencies(mat, [straw, soil, stone, drainage, relief, ...(micro ? [micro] : [])])
  const olive = new THREE.Color('#3e482d'), sage = new THREE.Color('#5b6549')
  const turfRoot = new THREE.Color(kind === 'meadow' ? '#607242' : '#557039')
  const terrainRoad = compact && coast !== null
  const marineHaze = THREE.MathUtils.lerp(1.13, 0.83, THREE.MathUtils.smoothstep(site.slope?.grade ?? 0, 0.12, 0.34))
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uGroundMask: { value: mask.map },
      uLandform: { value: relief },
      uMarineHaze: { value: marineHaze },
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
      uSeaLevel: { value: coast || surveyed ? sea : -10000 },
      uShoreBase: { value: coast?.shoreBase ?? 0 },
      uCoastFrame: { value: new THREE.Vector3(Math.sin(coast?.angle ?? 0), Math.cos(coast?.angle ?? 0), coast?.phase ?? 0) },
    })
    const terrainVarying = imagery ? 'varying vec4 vTerrain;' : 'varying float vCurvature;'
    sh.vertexShader = `attribute ${imagery ? 'vec4' : 'float'} curvature;\n${terrainVarying}\nvarying vec3 vSite;\nvarying vec3 vSiteNormal;\n` + sh.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        vSite = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSiteNormal = mat3(modelMatrix) * normal;
        ${imagery ? 'vTerrain' : 'vCurvature'} = curvature;`)
    sh.fragmentShader = `
      varying vec3 vSite;
      varying vec3 vSiteNormal;
      ${terrainVarying}
      ${imagery ? '#define vCurvature vTerrain.x' : ''}
      uniform sampler2D uGroundMask, uLandform, uStraw, uSoil, uStone, uDrainage;
      ${micro ? 'uniform sampler2D uTurfMicro;' : ''}
      uniform vec2 uMaskOrigin, uMaskSize;
      uniform vec3 uOlive, uSage, uCoastFrame, uTurfRoot;
      uniform float uSeaLevel, uShoreBase, uSiteDaylight, uGroundSkyDiffuse, uGroundValleyHaze, uMarineHaze;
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
      uniform float uGroundWindowDetail;
      ${bake ? `uniform highp sampler2D uGroundBake;
      uniform bool uGroundBakeEnabled;
      uniform vec2 uGroundDetailRange;
      uniform vec3 uBakeEye;` : ''}
      ${backplate ? laBackplateGLSL : ''}
      float terrainLuma(vec3 color) {
        return dot(color, vec3(0.299, 0.587, 0.114));
      }
    ` + sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <lights_fragment_begin>', withoutWindowLighting(THREE.ShaderChunk.lights_fragment_begin))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        iblIrradiance *= ${surveyed ? 'max(uGroundSkyDiffuse, 0.52)' : 'uGroundSkyDiffuse'};`)
      .replace('#include <opaque_fragment>', `
        ${coast || surveyed ? `if (eyeDistance > 120.0) {
          // Integrate the first ridges into a shallow coastal inversion.
          // Higher crests stay clearer than the valleys at the same depth.
          float hazeDistance = eyeDistance * uMarineHaze;
          float nearHaze = smoothstep(120.0, 410.0, hazeDistance);
          float middleHaze = smoothstep(360.0, 920.0, hazeDistance);
          float farHaze = smoothstep(670.0, 2150.0, hazeDistance);
          float valley = 1.0 - smoothstep(22.0, 135.0, vSite.y - uSeaLevel);
          float inversion = valley * nearHaze * uGroundValleyHaze;
          vec3 air = mix(vec3(0.075, 0.097, 0.148), vec3(0.29, 0.40, 0.52), uSiteDaylight);
          air = mix(air, vec3(0.44, 0.35, 0.28), inversion * 0.52);
          float fog = (0.08 * nearHaze + 0.15 * middleHaze + 0.47 * farHaze + 0.16 * inversion)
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
        float strataFootprint = fwidth(vSite.y);
        const mat2 scanFrame = mat2(0.916, 0.401, -0.401, 0.916);
        vec2 yardDx = scanFrame * dFdx(vMapUv) * mip, yardDy = scanFrame * dFdy(vMapUv) * mip;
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
        ${coast ? `
        float across = p.x * uCoastFrame.y - p.y * uCoastFrame.x;
        float along = p.x * uCoastFrame.x + p.y * uCoastFrame.y;
        float phase = uCoastFrame.z;
        mat2 coastFrame = mat2(uCoastFrame.y, uCoastFrame.x, -uCoastFrame.x, uCoastFrame.y) / ${LANDFORM_PERIOD}.0;
        vec2 landUV = vec2(across + phase * 4.0, along) / ${LANDFORM_PERIOD}.0;
        float inland = uShoreBase + (${shorelineGLSL}) - along;
        float bluff = smoothstep(11.0, 24.0, inland) * (1.0 - smoothstep(54.0, 77.0, inland));
        float upland = smoothstep(77.0, 152.0, length(p)) * (1.0 - smoothstep(-25.0, 35.0, along));` :
          `const mat2 coastFrame = mat2(1.0 / ${LANDFORM_PERIOD}.0);
          vec2 landUV = p / ${LANDFORM_PERIOD}.0;
          const float bluff = 0.0, upland = 0.0;`}
        vec4 land = textureGrad(uLandform, landUV, coastFrame * dx / mip, coastFrame * dy / mip);
        float broad = land.r, mottle = land.g;
        float patches = mix(broad, mottle, 0.44);
        float turf = mask.r * (1.0 - smoothstep(0.36, 0.83, slope));
        float wetDraw = clamp(land.b * smoothstep(0.09, 0.47, slope) + vCurvature * 0.54, 0.0, 1.0);
        float scrub = smoothstep(0.28, 0.76, patches + wetDraw * 0.27) * (1.0 - bluff * 0.47);
        float rock = smoothstep(0.37, 0.97, slope + (mottle - 0.5) * 0.24 - wetDraw * 0.31)
          * mix(0.70, 1.0, bluff);
        float exposed = rock * (1.0 - turf);
        float midDetail = 1.0 - smoothstep(42.0, 125.0, eyeDistance);
        float bankDetail = 1.0 - smoothstep(48.0, 148.0, eyeDistance);
        // Two oblique planar frames and a slow continuous warp disrupt the scan repeat.
        const mat2 soilFrame = mat2(0.743, -0.669, 0.669, 0.743);
        vec2 tileOffset = vec2(broad, patches) * 1.5;
        vec3 canopy = mix(uSage, uOlive, scrub) * (0.79 + 0.42 * mottle);
        vec3 dry = vec3(0.19, 0.171, 0.107) * (0.76 + 0.49 * broad);
        vec3 earth = vec3(0.118, 0.097, 0.066);
        float litter = clamp(0.22 + wetDraw * 0.52 + (1.0 - broad) * 0.23, 0.0, 1.0);
        if (turf < 1.0 && midDetail > 0.0 && upland < 1.0) {
          dry = mix(dry, textureGrad(uStraw, scanFrame * p * 0.44 + tileOffset,
            scanFrame * dx * 0.44, scanFrame * dy * 0.44).rgb * vec3(0.69, 0.66, 0.51), midDetail);
          earth = mix(earth, textureGrad(uSoil, soilFrame * p * 0.36 - tileOffset,
            soilFrame * dx * 0.36, soilFrame * dy * 0.36).rgb * vec3(0.55, 0.46, 0.37), midDetail);
        }
        vec3 wild = mix(mix(dry, earth, litter), canopy, scrub * (0.69 + wetDraw * 0.29));
        wild = mix(wild, canopy * mix(1.05, 0.59, wetDraw), upland);
        vec3 sandstone = mix(vec3(0.23, 0.18, 0.133), vec3(0.42, 0.35, 0.268), broad);
        if (exposed > 0.0) {
          if (bankDetail > 0.0) {
            vec2 rockScale = vec2(0.48, 0.67);
            vec3 rockScan = textureGrad(uStone, scanFrame * p * rockScale + tileOffset,
              scanFrame * dx * rockScale, scanFrame * dy * rockScale).rgb;
            float strata = sin(vSite.y * 2.3 + broad * 4.5)
              * (1.0 - smoothstep(0.16, 1.5, strataFootprint));
            sandstone = mix(sandstone, rockScan * (0.83 + strata * 0.13), bankDetail);
          }
          wild = mix(wild, sandstone, exposed);
        }

        float aboveSea = vSite.y - uSeaLevel;
        // Sand is noticeably darker along the damp wash left by the last wave.
        float sand = (1.0 - smoothstep(2.8, 4.8, aboveSea + (patches - 0.5) * 2.4)) * (1.0 - rock);
        ${terrainRoad ? `
        float bend = ${streetGLSL};
        float road = (1.0 - smoothstep(2.68, 3.82, abs(along - bend) + (mottle - 0.5) * 0.33))
          * (1.0 - smoothstep(${STREET_END - 4}.0, ${STREET_END + 1}.0, abs(across)));` : 'const float road = 0.0;'}
        float wash = 0.0;
        if (sand > 0.0 || road > 0.0) {
          wash = textureGrad(uDrainage, p * 0.52, dx * 0.52, dy * 0.52).r;
          wild = mix(wild, mix(vec3(0.16, 0.12, 0.08), vec3(0.43, 0.365, 0.25),
            smoothstep(0.18, 1.9, aboveSea)) * (0.87 + 0.66 * wash), sand);
        }

        vec3 yard = vec3(0.0);
        if (turf > 0.0) {
          yard = textureGrad(map, scanFrame * vMapUv + tileOffset, yardDx, yardDy).rgb;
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
          yard = mix(uTurfRoot, yard * vec3(0.90, 0.82, 0.96), 0.55);
          yard *= (1.0 + 0.42 * (growth - 0.5) + 0.22 * (grain - 0.5) + 0.07 * stripe * side);
          yard = mix(yard, yard * vec3(1.23, 1.04, 0.67),
            smoothstep(0.40, 0.76, mix(broad, mottle, 0.52)) * (0.61 + (1.0 - turf) * 0.24));
          yard = mix(yard, yard * vec3(1.24, 1.08, 0.72), wear * 0.72);`}
        }
        float transition = 4.0 * turf * (1.0 - turf);
        float yardCover = clamp(turf + (mottle - 0.53) * transition * 0.32, 0.0, 1.0);
        ${surveyed ? `wild = mix(wild, wild * vec3(0.94, 1.15, 1.23) + vec3(0.022, 0.028, 0.018),
          (1.0 - smoothstep(100.0, 280.0, length(p))) * (1.0 - exposed * 0.40));` : ''}
        vec3 groundColor = mix(wild * (0.86 + 0.27 * broad), yard, yardCover);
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
          float looseCover = wildCover * (1.0 - exposed);
          if (looseCover > 0.0) {
            float soilCover = mix(0.34, 0.66, mottle);
            detailSample.y = looseCover * (1.0 - soilCover) *
              (terrainLuma(textureGrad(uStraw, detailUV + 0.32, detailDx, detailDy).rgb) - 0.123);
            detailSample.z = looseCover * soilCover *
              (terrainLuma(textureGrad(uSoil, detailUV - 0.39, detailDx, detailDy).rgb) - 0.248);
          }
          if (exposed > 0.0) {
            detailSample.w = wildCover * exposed *
              (terrainLuma(textureGrad(uStone, detailUV, detailDx, detailDy).rgb) - 0.161);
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
        microPhase = broad + 0.7 * mottle;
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
        ${imagery ? 'groundColor *= mix(vTerrain.yzw, vec3(1.0), max(turf, max(road, sand)));' : ''}
        diffuseColor.rgb = mix(groundColor, gravel, border) * (1.0 - contact);
        groundHeight = terrainLuma(sandstone) * 0.041 * exposed * bankDetail
          ${gravel ? '+ dot(detailSample, vec4(0.027, 0.049, 0.032, 0.026)) * closeDetail' : ''}
          + (land.a - 0.5) * (0.27 + bluff * 0.56) * bankDetail * (1.0 - turf) * (1.0 - sand) * (1.0 - road);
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
          vec3 mapN = textureGrad(normalMap, scanFrame * vNormalMapUv + groundOffset, yardDx, yardDy).xyz * 2.0 - 1.0;
          mapN.xy = transpose(scanFrame) * mapN.xy;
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
  mat.customProgramCacheKey = () => `coastal-ground-${gravel}-${compact}-${coast !== null}-${!!windowDetail}-${!!bake}${surveyed ? '-surveyed' : ''}${imagery ? '-imagery' : ''}`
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
