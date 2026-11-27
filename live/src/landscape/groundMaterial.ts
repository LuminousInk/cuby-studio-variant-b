import * as THREE from 'three'
import type { SiteSpec, V2, ViewSpec } from '../model/spec'
import { assetTexture, setTextureDependencies } from '../engine/materials'
import { pointInPoly } from '../builder/geo'
import { exteriorForegrounds, shorelineGLSL, type Coast } from './coastalSite'

export const PATH_SHOULDER = 0.26
export const groundSkyDiffuse = new THREE.Uniform(1)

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

export interface GroundContact { a: V2; b: V2 }

/** Rasterize the landscaped yard, the foundation drainage strip and the path shoulders in world metres. */
export function makeGroundMask(site: SiteSpec, footprint: V2[][], walls: GroundContact[], views: readonly ViewSpec[] = []) {
  const res = 512
  const bounds = new THREE.Box2()
  const point = new THREE.Vector2()
  const foregrounds = exteriorForegrounds(views)
  for (const [a, b] of foregrounds) for (const [x, z] of [a, b]) bounds.expandByPoint(point.set(x, z))
  for (const poly of footprint) for (const [x, z] of poly) bounds.expandByPoint(point.set(x, z))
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
  const paint = (channel: number, a: V2, b: V2, inner: number, outer: number, cover = 1) => {
    const left = Math.max(0, Math.floor((Math.min(a[0], b[0]) - outer - origin.x) / dx))
    const top = Math.max(0, Math.floor((Math.min(a[1], b[1]) - outer - origin.y) / dz))
    const right = Math.min(res - 1, Math.ceil((Math.max(a[0], b[0]) + outer - origin.x) / dx))
    const bottom = Math.min(res - 1, Math.ceil((Math.max(a[1], b[1]) + outer - origin.y) / dz))
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const x = origin.x + (i + 0.5) * dx, z = origin.y + (j + 0.5) * dz
      const rough = channel === 0 ? roughEdge(x, z) : 0
      const d = segmentDistance(x, z, a, b) + rough
      const k = (j * res + i) * 4 + channel
      data[k] = Math.max(data[k], Math.round((1 - smooth(d, inner, outer)) * cover * 255))
    }
  }
  if (site.turf) {
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const x = origin.x + (i + 0.5) * dx, z = origin.y + (j + 0.5) * dz
      let distance = Infinity
      for (const poly of site.turf) {
        let edge = Infinity
        for (let k = 0; k < poly.length; k++) edge = Math.min(edge, segmentDistance(x, z, poly[k], poly[(k + 1) % poly.length]))
        distance = Math.min(distance, pointInPoly(x, z, poly) ? -edge : edge)
      }
      data[(j * res + i) * 4] = Math.round((1 - smooth(distance + roughEdge(x, z), -1.8, 6.4)) * 255)
    }
    for (const [a, b] of foregrounds) paint(0, a, b, 3.7, 9.0, 0.55)
  } else {
    for (const poly of footprint) poly.forEach((p, i) => paint(0, p, poly[(i + 1) % poly.length], 10.4, 17.1))
    if (!footprint.length) paint(0, [0, 0], [0, 0], 20, 27)
    for (const [a, b] of foregrounds) paint(0, a, b, 4.8, 11)
  }
  for (const { a, b } of walls) paint(1, a, b, 0.28, 0.62)
  for (const p of site.paths ?? []) {
    if (p.kind === 'stepping') continue
    const [left, right] = pathSides(p.pts, p.width * 0.5)
    const outline = [...left, ...right.reverse()]
    outline.forEach((pt, i) => paint(2, pt, outline[(i + 1) % outline.length], 0.035, PATH_SHOULDER))

  }
  const map = new THREE.DataTexture(data, res, res)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  const sample = (x: number, z: number, channel: number) => {
    const px = (x - origin.x) / dx - 0.5, pz = (z - origin.y) / dz - 0.5
    const i = Math.floor(px), j = Math.floor(pz)
    if (i < 0 || j < 0 || i >= res - 1 || j >= res - 1) return 0
    const k = (j * res + i) * 4 + channel
    const lerp = THREE.MathUtils.lerp
    return lerp(lerp(data[k], data[k + 4], px - i), lerp(data[k + res * 4], data[k + (res + 1) * 4], px - i), pz - j) / 255
  }
  const turfAt = (x: number, z: number) => {
    const shoulder = Math.max(sample(x, z, 1), sample(x, z, 2) * 0.77)
    return sample(x, z, 0) * (1 - smooth(shoulder, 0.11, 0.91))
  }
  return { map, origin, size, sample, turfAt }
}

type GroundMask = ReturnType<typeof makeGroundMask>

/** A single opaque PBR surface blends dry cover, soil and rock into the maintained yard. */
export function coastalGround(kind: SiteSpec['ground'], mask: GroundMask, compact: boolean, coast: Coast | null, sea: number): THREE.MeshStandardMaterial {
  const gravel = kind === 'gravel' || kind === 'desert'
  const yard = gravel ? 'tex/sandy_gravel' : 'tex/coastal_turf'
  const tile = gravel ? 1.6 : 2.2
  const mat = new THREE.MeshStandardMaterial({
    map: assetTexture(`${yard}/color.webp`, true, tile),
    normalMap: compact ? null : assetTexture(`${yard}/normal.webp`, false, tile),
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.97, vertexColors: true,
  })
  const straw = assetTexture('tex/coastal_dry/color.webp')
  const soil = assetTexture('tex/forest_ground/color.webp')
  const stone = assetTexture('tex/coastal_rock/color.webp')
  const drainage = assetTexture('tex/sandy_gravel/color.webp')
  setTextureDependencies(mat, [straw, soil, stone, drainage])
  const olive = new THREE.Color('#4a5236'), sage = new THREE.Color('#6d7462')
  const terrainRoad = compact && coast !== null
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uGroundMask: { value: mask.map },
      uGroundSkyDiffuse: groundSkyDiffuse,
      uMaskOrigin: { value: mask.origin },
      uMaskSize: { value: mask.size },
      uStraw: { value: straw },
      uSoil: { value: soil },
      uStone: { value: stone },
      uDrainage: { value: drainage },
      uOlive: { value: olive },
      uSage: { value: sage },
      uSeaLevel: { value: coast ? sea : -10000 },
      uShoreBase: { value: coast?.shoreBase ?? 0 },
      uCoastFrame: { value: new THREE.Vector3(Math.sin(coast?.angle ?? 0), Math.cos(coast?.angle ?? 0), coast?.phase ?? 0) },
    })
    sh.vertexShader = 'varying vec3 vSite;\nvarying vec3 vSiteNormal;\n' + sh.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        vSite = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSiteNormal = mat3(modelMatrix) * normal;`)
    sh.fragmentShader = `
      varying vec3 vSite;
      varying vec3 vSiteNormal;
      uniform sampler2D uGroundMask, uStraw, uSoil, uStone, uDrainage;
      uniform vec2 uMaskOrigin, uMaskSize;
      uniform vec3 uOlive, uSage, uCoastFrame;
      uniform float uSeaLevel, uShoreBase, uGroundSkyDiffuse;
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
    ` + sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance *= uGroundSkyDiffuse;')
      // The path tracer uses the baked vertex tint. Use the full splat instead in the raster view.
      .replace('#include <color_fragment>', `
        vec2 p = vSite.xz;
        vec3 mask = texture2D(uGroundMask, (p - uMaskOrigin) / uMaskSize).rgb;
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
        float bluff = smoothstep(43.0, 57.0, inland) * (1.0 - smoothstep(79.0, 102.0, inland));
        float upland = smoothstep(74.0, 163.0, length(p)) * (1.0 - smoothstep(-34.0, 15.0, along));` :
          'float bluff = 0.0; float upland = 0.0;'}
        float scrub = mix(smoothstep(0.31, 0.51, patches), smoothstep(0.19, 0.43, patches), upland);
        float rock = smoothstep(0.43, 0.83, slope + (patches - 0.49) * 0.34) * mix(mix(0.53, 0.16, upland), 1.0, bluff);
        vec3 dry = texture2D(uStraw, p * 0.44 + broad * 0.25).rgb * vec3(0.77, 0.76, 0.68);
        vec3 earth = texture2D(uSoil, p * 0.39 + vec2(3.6, patches * 0.54)).rgb;
        float leaves = clamp(dot(earth, vec3(2.9, 5.5, 1.2)), 0.30, 1.4);
        vec3 canopy = mix(uOlive, uSage, smoothstep(0.29, 0.77, broad * 0.6 + mottle * 0.4));
        canopy *= mix(0.69, 1.28, mottle) * mix(0.77, 1.11, leaves);
        canopy *= mix(vec3(1.0), vec3(0.73, 0.88, 0.84), upland);
        vec3 wild = mix(dry, earth * vec3(0.61, 0.54, 0.46), 0.47);
        wild = mix(wild, canopy, scrub);
        // Fixed-axis projections keep texture density steady across bends and steep banks.
        vec3 projection = abs(n);
        projection *= projection;
        projection *= projection;
        projection /= projection.x + projection.y + projection.z;
        vec2 rockXZ = p * vec2(0.62, 0.85) + broad * 0.24;
        vec2 rockYZ = vec2(p.y * 0.66, -vSite.y * 1.12) + broad * 0.24;
        vec2 rockXY = vec2(p.x * 0.66, -vSite.y * 1.12) + broad * 0.24;
        vec3 topRock = texture2D(uStone, rockXZ).rgb;
        ${compact ? `
        vec2 sideUV = projection.x > projection.z ? rockYZ : rockXY;
        vec3 sandstone = mix(texture2D(uStone, sideUV).rgb, topRock, projection.y);` : `
        vec3 sandstone = texture2D(uStone, rockYZ).rgb * projection.x + topRock * projection.y
                       + texture2D(uStone, rockXY).rgb * projection.z;`}
        sandstone = mix(sandstone, vec3(dot(sandstone, vec3(0.299, 0.587, 0.114))), 0.33);
        sandstone *= mix(vec3(0.55, 0.52, 0.43), vec3(0.99, 0.94, 0.82),
          smoothstep(0.24, 0.84, terrainNoise(vec2(p.x * 0.09 + p.y * 0.1, vSite.y * 0.44))));
        float turf = mask.r * (1.0 - smoothstep(0.36, 0.83, slope));
        float exposed = rock * (1.0 - turf);
        wild = mix(wild, sandstone, exposed);

        float aboveSea = vSite.y - uSeaLevel;
        // Sand is noticeably darker along the damp wash left by the last wave.
        float sand = (1.0 - smoothstep(2.8, 4.8, aboveSea + (patches - 0.5) * 2.4)) * (1.0 - rock);
        vec3 wash = texture2D(uDrainage, p * 0.52).rgb;
        wild = mix(wild, mix(vec3(0.16, 0.12, 0.08), vec3(0.43, 0.365, 0.25),
          smoothstep(0.18, 1.9, aboveSea)) * (0.87 + 0.66 * wash.r), sand);

        float eyeDistance = length(vViewPosition);
        float detail = 1.0 - smoothstep(9.0, 25.0, eyeDistance);
        vec3 flecks = vec3(0.5);
        vec3 yard = texture2D(map, vMapUv + vec2(patches, broad) * 0.34).rgb
          * ${gravel ? 'vec3(0.88, 0.87, 0.79)' : 'vec3(0.72, 0.79, 0.89)'};
        // Patchy irrigation and dry thatch remain legible after the leaf texture mips out.
        float growth = smoothstep(0.22, 0.79, mottle * 0.66 + patches * 0.34);
        yard *= mix(vec3(0.91, 0.87, 0.73), vec3(1.10, 1.12, 1.09), growth);
        // Let the weathered ground work through the outer turf with the same world-space mottle.
        float transition = 4.0 * turf * (1.0 - turf);
        vec3 groundColor = mix(wild, yard, clamp(turf + (mottle - 0.53) * transition * 0.42, 0.0, 1.0));
        if (detail > 0.0) {
          vec2 detailUV = p * vec2(1.91, -1.91);
          flecks = mix(texture2D(uSoil, detailUV).rgb, texture2D(map, detailUV).rgb, turf);
          groundColor *= mix(1.0, clamp(0.77 + dot(flecks, vec3(1.35, 1.65, 0.5)), 0.74, 1.20), detail);
        }
        ${terrainRoad ? `
        float bend = 37.0 + 6.0 * sin(across * 0.023 + phase) + 2.0 * sin(across * 0.052);
        float road = (1.0 - smoothstep(2.85, 3.45, abs(along - bend)))
          * smoothstep(37.0, 41.0, abs(across)) * (1.0 - smoothstep(180.0, 187.0, abs(across)));
        groundColor = mix(groundColor, vec3(0.144, 0.134, 0.128) * (0.91 + 0.18 * wash.r), road);` : ''}
        float border = smoothstep(0.11, 0.91, max(mask.g, mask.b * 0.77));
        vec3 gravel = texture2D(uDrainage, p * 1.42).rgb * mix(0.54, 0.99, mask.b);
        float contact = smoothstep(0.56, 0.98, mask.g) * 0.26;
        diffuseColor.rgb = mix(groundColor * mix(0.84, 1.13, broad), gravel, border) * (1.0 - contact);
    `)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 groundNormal = normal;
      #include <normal_fragment_maps>
      normal = normalize(mix(groundNormal, normal, turf * detail * (1.0 - border)));
      float bankDetail = 1.0 - smoothstep(42.0, 100.0, eyeDistance);
      float height = dot(sandstone, vec3(0.299, 0.587, 0.114)) * 0.063 * exposed * bankDetail
        + dot(flecks, vec3(0.299, 0.587, 0.114)) * 0.017 * detail
        + mottle * scrub * (1.0 - turf) * 0.082 * bankDetail;
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      vec3 bx = cross(sy, groundNormal), by = cross(groundNormal, sx);
      float det = dot(sx, bx) * faceDirection;
      vec3 grad = sign(det) * (dFdx(height) * bx + dFdy(height) * by);
      normal = normalize(max(abs(det), 0.00000001) * normal - grad * (1.0 - border));
    `)
  }
  mat.customProgramCacheKey = () => `coastal-ground-${gravel}-${compact}-${coast !== null}`
  return mat
}

/** Photo mode consumes standard PBR attributes, including these low-frequency ground colors. */
export function colorPhotoGround(g: THREE.BufferGeometry, kind: SiteSpec['ground'], mask: GroundMask): void {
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
    const x = p.getX(i), z = p.getZ(i)
    const slope = Math.hypot(n.getX(i), n.getZ(i)) / Math.max(n.getY(i), 0.1)
    const wet = mask.sample(x, z, 0)
    const border = Math.max(mask.sample(x, z, 1), mask.sample(x, z, 2) * 0.77)
    ground.copy(dry).lerp(rock, THREE.MathUtils.smoothstep(slope, 0.29, 0.57))
    c.copy(ground).lerp(yard, wet * (1 - THREE.MathUtils.smoothstep(slope, 0.36, 0.83))).lerp(edge, border).toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}
