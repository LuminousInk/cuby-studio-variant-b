import * as THREE from 'three'
import type { SiteSpec, V2 } from '../model/spec'
import { assetTexture } from '../engine/materials'

export const PATH_SHOULDER = 0.26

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
export function makeGroundMask(site: SiteSpec, footprint: V2[][], walls: GroundContact[]) {
  const res = 512
  const bounds = new THREE.Box2()
  const point = new THREE.Vector2()
  for (const poly of footprint) for (const [x, z] of poly) bounds.expandByPoint(point.set(x, z))
  for (const path of site.paths ?? []) for (const [x, z] of path.pts) bounds.expandByPoint(point.set(x, z))
  for (const { a, b } of walls) for (const [x, z] of [a, b]) bounds.expandByPoint(point.set(x, z))
  if (bounds.isEmpty()) bounds.set(point.set(-1, -1), new THREE.Vector2(1, 1))
  bounds.expandByScalar(26)
  const size = bounds.getSize(new THREE.Vector2())
  const dx = size.x / res, dz = size.y / res
  const origin = bounds.min
  const data = new Uint8Array(res * res * 4)
  const smooth = THREE.MathUtils.smoothstep
  const paint = (channel: number, a: V2, b: V2, inner: number, outer: number) => {
    const left = Math.max(0, Math.floor((Math.min(a[0], b[0]) - outer - origin.x) / dx))
    const top = Math.max(0, Math.floor((Math.min(a[1], b[1]) - outer - origin.y) / dz))
    const right = Math.min(res - 1, Math.ceil((Math.max(a[0], b[0]) + outer - origin.x) / dx))
    const bottom = Math.min(res - 1, Math.ceil((Math.max(a[1], b[1]) + outer - origin.y) / dz))
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const x = origin.x + (i + 0.5) * dx, z = origin.y + (j + 0.5) * dz
      const d = segmentDistance(x, z, a, b)
      const k = (j * res + i) * 4 + channel
      data[k] = Math.max(data[k], Math.round((1 - smooth(d, inner, outer)) * 255))
    }
  }
  if (footprint.length) {
    for (const poly of footprint) poly.forEach((p, i) => paint(0, p, poly[(i + 1) % poly.length], 4, 22))
  } else {
    paint(0, [0, 0], [0, 0], 16, 35)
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
    const i = Math.floor((x - origin.x) / dx), j = Math.floor((z - origin.y) / dz)
    return i < 0 || j < 0 || i >= res || j >= res ? 0 : data[(j * res + i) * 4 + channel] / 255
  }
  return { map, origin, size, sample }
}

type GroundMask = ReturnType<typeof makeGroundMask>

/** A single opaque PBR surface blends dry cover, soil and rock into the maintained yard. */
export function coastalGround(kind: SiteSpec['ground'], mask: GroundMask, compact: boolean): THREE.MeshStandardMaterial {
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
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uGroundMask: { value: mask.map },
      uMaskOrigin: { value: mask.origin },
      uMaskSize: { value: mask.size },
      uStraw: { value: straw },
      uSoil: { value: soil },
      uStone: { value: stone },
      uDrainage: { value: drainage },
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
      // The path tracer uses the baked vertex tint. Use the full splat instead in the raster view.
      .replace('#include <color_fragment>', `
        vec2 p = vSite.xz;
        vec3 mask = texture2D(uGroundMask, (p - uMaskOrigin) / uMaskSize).rgb;
        vec3 n = normalize(vSiteNormal);
        float slope = length(n.xz) / max(n.y, 0.1);
        float broad = terrainNoise(p * 0.059 + 12.5);
        float patches = broad * 0.67 + terrainNoise(p * 0.17 - 24.3) * 0.33;
        float irrigated = smoothstep(0.22, 0.64, mask.r + (patches - 0.5) * 0.38);
        float scrub = smoothstep(0.39, 0.70, patches);
        float rock = smoothstep(0.29, 0.57, slope + (patches - 0.48) * 0.38);
        float bare = smoothstep(0.13, 0.41, slope + (patches - 0.58) * 0.53);
        vec3 dry = texture2D(uStraw, p * 0.42 + vec2(broad * 0.31)).rgb;
        dry = mix(dry, vec3(dot(dry, vec3(0.299, 0.587, 0.114))), 0.28) * vec3(1.20, 1.45, 1.26);
        vec3 earth = texture2D(uSoil, p * 0.29 + vec2(3.6, patches * 0.54)).rgb * vec3(0.64, 0.61, 0.49);
        vec3 wild = mix(dry, earth, max(bare * 0.78, scrub * 0.60));
        wild = mix(wild, earth * vec3(0.51, 0.73, 0.64), scrub * (1.0 - rock) * 0.86);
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
        sandstone = mix(sandstone, vec3(dot(sandstone, vec3(0.299, 0.587, 0.114))), 0.50) * vec3(0.84, 0.94, 0.81);
        float turf = irrigated * (1.0 - smoothstep(0.36, 0.83, slope));
        float exposed = rock * (1.0 - turf);
        wild = mix(wild, sandstone, rock * (1.0 - turf * 0.55));
        vec3 yard = texture2D(map, vMapUv + vec2(patches, broad) * 0.34).rgb
          * ${gravel ? 'vec3(0.88, 0.87, 0.79)' : 'vec3(0.70, 0.76, 0.85)'};
        vec3 groundColor = mix(wild, yard, turf);
        float border = smoothstep(0.11, 0.91, max(mask.g, mask.b * 0.77));
        vec3 gravel = texture2D(uDrainage, p * 0.88).rgb * mix(0.54, 0.77, mask.b);
        float contact = max(smoothstep(0.56, 0.98, mask.g) * 0.26, smoothstep(0.53, 0.98, mask.b) * 0.19);
        diffuseColor.rgb = mix(groundColor * mix(0.84, 1.13, broad), gravel, border) * (1.0 - contact);
      `)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 groundNormal = normal;
      #include <normal_fragment_maps>
      float eyeDistance = length(vViewPosition);
      float detail = 1.0 - smoothstep(13.0, 32.0, eyeDistance);
      normal = normalize(mix(groundNormal, normal, turf * detail * (1.0 - border)));
      // The sandstone's luminance gradient gives the exposed bank relief without another map or draw.
      float height = dot(sandstone, vec3(0.299, 0.587, 0.114)) * 0.065;
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      vec3 bx = cross(sy, groundNormal), by = cross(groundNormal, sx);
      float det = dot(sx, bx) * faceDirection;
      vec3 grad = sign(det) * (dFdx(height) * bx + dFdy(height) * by);
      float bump = exposed * (1.0 - border) * (1.0 - smoothstep(23.0, 54.0, eyeDistance));
      normal = normalize(max(abs(det), 0.00000001) * normal - grad * bump);
    `)
  }
  mat.customProgramCacheKey = () => `coastal-ground-${gravel}-${compact}`
  return mat
}

/** Photo mode consumes standard PBR attributes, including these low-frequency ground colors. */
export function colorPhotoGround(g: THREE.BufferGeometry, kind: SiteSpec['ground'], mask: GroundMask): void {
  const p = g.getAttribute('position'), n = g.getAttribute('normal')
  const gravel = kind === 'gravel' || kind === 'desert'
  const base = new THREE.Color(gravel ? '#ada396' : '#606d30')
  const tint = (hex: string) => new THREE.Color(hex).multiply(new THREE.Color().setRGB(1 / base.r, 1 / base.g, 1 / base.b))
  const yard = tint(gravel ? '#a39782' : '#50612c')
  const dry = tint('#997a4a')
  const rock = tint('#9a7855')
  const edge = tint('#8d8272')
  const c = new THREE.Color(), ground = new THREE.Color()
  const colors = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const slope = Math.hypot(n.getX(i), n.getZ(i)) / Math.max(n.getY(i), 0.1)
    const wet = THREE.MathUtils.smoothstep(mask.sample(x, z, 0), 0.22, 0.64)
    const border = Math.max(mask.sample(x, z, 1), mask.sample(x, z, 2) * 0.77)
    ground.copy(dry).lerp(rock, THREE.MathUtils.smoothstep(slope, 0.29, 0.57))
    c.copy(ground).lerp(yard, wet * (1 - THREE.MathUtils.smoothstep(slope, 0.36, 0.83))).lerp(edge, border).toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}
