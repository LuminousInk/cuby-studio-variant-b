# terrain-grid iter 1 (opencode-go/glm-5.3)

usage: {"input_tokens":11686,"output_tokens":4438,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0358876,"allowance":0.01076628,"tokens":{"input":11686,"output":4438,"reasoning":0,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/landscape/terrain.ts ===
import * as THREE from 'three'
import type { PathSpec, PlantBed, SiteSpec, V2 } from '../model/spec'
import { pbr, type MaterialLibrary } from '../engine/materials'
import { mulberry, pointInPoly, signedArea } from '../builder/geo'

//---------------------------------------------------------------------------------------------
// ground height: smooth mounds + gentle long-wavelength undulation
//---------------------------------------------------------------------------------------------

function vnoise(x: number, z: number): number {
  // cheap smooth value noise from sines (deterministic, no tables)
  return (Math.sin(x * 0.11 + Math.sin(z * 0.07) * 1.7) * Math.cos(z * 0.09 + Math.sin(x * 0.05) * 1.3)) * 0.5 +
    Math.sin(x * 0.031 + z * 0.027) * 0.5
}

export type GroundFn = (x: number, z: number) => number

export function makeGround(site: SiteSpec): GroundFn {
  const mounds = site.mounds ?? []
  return (x, z) => {
    let h = 0
    for (const m of mounds) {
      const rot = THREE.MathUtils.degToRad(m.rot ?? 0)
      const dx = x - m.x, dz = z - m.z
      const lx = dx * Math.cos(rot) + dz * Math.sin(rot), lz = -dx * Math.sin(rot) + dz * Math.cos(rot)
      const r = Math.sqrt((lx / m.rx) ** 2 + (lz / m.rz) ** 2)
      if (r < 1) {
        const k = 0.5 + 0.5 * Math.cos(Math.PI * r) // smooth cosine bump
        h = Math.max(h, m.h * k * k * (3 - 2 * k))
      }
    }
    const d = Math.hypot(x, z)
    const far = THREE.MathUtils.smoothstep(d, 22, 60)
    return h + vnoise(x, z) * (0.12 + far * 0.9)
  }
}

//---------------------------------------------------------------------------------------------
// lawn material: two-scale texture blend to kill tiling + colour variation
//---------------------------------------------------------------------------------------------

export function lawnMaterial(kind: SiteSpec['ground'] = 'lawn'): THREE.MeshStandardMaterial {
  const m = kind === 'desert' ? pbr('desert_ground', { tile: 3.2, color: '#efe2cf', normalScale: 1, roughness: 0.95 })
    : kind === 'gravel' ? pbr('sandy_gravel', { tile: 1.6, roughness: 0.95 })
    : pbr('grass', { tile: 2.2, color: '#b4c48c', normalScale: 0.9, aoIntensity: 0.6, useRoughMap: false, roughness: 0.96 })
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 t1 = texture2D( map, vMapUv );
        vec4 t2 = texture2D( map, vMapUv * 0.173 + vec2(0.31, 0.77) );
        float macro = smoothstep(0.25, 0.75, texture2D( map, vMapUv * 0.031 ).g * 1.6 - 0.3);
        vec4 sampledDiffuseColor = mix(t1, t2, 0.45);
        sampledDiffuseColor.rgb *= mix(vec3(0.86, 0.9, 0.78), vec3(1.08, 1.04, 0.92), macro);
        diffuseColor *= sampledDiffuseColor;
      #endif`,
    )
  }
  m.customProgramCacheKey = () => 'lawn-' + kind
  return m
}

//---------------------------------------------------------------------------------------------
// adaptive grid: dense 0.5 m lattice around the house, smoothly stretching to 2 m cells far out
//---------------------------------------------------------------------------------------------

/**
 * Sorted 1-D coordinate list from -75 to +75:
 * - exact 0.5 m steps on [-24, 24] (identical to the old uniform lattice near the house)
 * - outward steps grow by <= 1.15x, capped at 2 m, and the run is gently stretched so the
 *   last coordinate lands exactly on +/-75.
 */
export function adaptiveAxis(): number[] {
  const coords: number[] = []
  const half = 0.5
  const inner = 24
  for (let v = -inner; v <= inner + 1e-9; v += half) coords.push(round5(v))
  // grow outward on one side, then mirror (keeps the list symmetric).
  const grow = (from: number, to: number): number[] => {
    const out: number[] = []
    let x = from, step = half
    while (x < to - 1e-9) {
      const next = Math.min(x + step, to)
      out.push(next)
      x = next
      step = Math.min(step * 1.15, 2.0)
    }
    return out
  }
  const neg = grow(-inner, -75).map((v) => -v).reverse() // -75 ... -24.5
  const pos = grow(inner, 75) // 24.5 ... 75
  return [...neg, ...coords, ...pos]
}

/** snap to the 0.5 mm lattice so accumulated float error cannot shift a vertex key */
function round5(v: number): number {
  return Math.round(v * 1000) / 1000
}

/**
 * Tensor-product grid over the adaptive axes. Triangles are wound so the faces point up
 * (+y), matching the old `PlaneGeometry` rotated by -PI/2 about x.
 */
function adaptiveGridGeometry(ground: GroundFn, xs: number[], zs: number[]): THREE.BufferGeometry {
  const nx = xs.length, nz = zs.length
  const count = nx * nz
  const pos = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  let p = 0, t = 0
  for (let j = 0; j < nz; j++) {
    const z = zs[j]
    for (let i = 0; i < nx; i++) {
      const x = xs[i]
      pos[p++] = x; pos[p++] = ground(x, z); pos[p++] = z
      uv[t++] = x; uv[t++] = -z
    }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6)
  let k = 0
  for (let j = 0; j < nz - 1; j++) {
    const r0 = j * nx, r1 = (j + 1) * nx
    for (let i = 0; i < nx - 1; i++) {
      const a = r0 + i, b = r0 + i + 1, c = r1 + i, d = r1 + i + 1
      // cell (a=z0,x0) (b=z0,x1) (c=z1,x0) (d=z1,x1): (b-a) x (c-a) = (+dx,?,+dz) => +y winding
      idx[k++] = a; idx[k++] = c; idx[k++] = d
      idx[k++] = a; idx[k++] = d; idx[k++] = b
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(new THREE.Uint32BufferAttribute(idx, 1))
  g.computeVertexNormals()
  return g
}

//---------------------------------------------------------------------------------------------
// meshes
//---------------------------------------------------------------------------------------------

export interface TerrainResult {
  group: THREE.Group
  ground: GroundFn
  /** walkable terrain mesh (near) */
  mesh: THREE.Mesh
  /** returns true where lawn grass may grow */
  lawnAt: (x: number, z: number) => boolean
}

export function buildTerrain(site: SiteSpec, ground: GroundFn, lib: MaterialLibrary, excl: V2[][]): TerrainResult {
  const group = new THREE.Group()
  group.name = 'terrain'
  const size = 150
  const xs = adaptiveAxis()
  const g = adaptiveGridGeometry(ground, xs, xs)
  const lawn = lawnMaterial(site.ground)
  const mesh = new THREE.Mesh(g, lawn)
  mesh.receiveShadow = true
  mesh.name = 'terrain'
  group.add(mesh)
  // far ground out to the horizon (under fog)
  const far = new THREE.RingGeometry(size * 0.48, 3000, 64, 4)
  far.rotateX(-Math.PI / 2)
  const fp = far.getAttribute('position'), fu = far.getAttribute('uv')
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), z = fp.getZ(i); fp.setY(i, ground(x, z) - 0.02); fu.setXY(i, x, -z) }
  far.computeVertexNormals()
  const farMesh = new THREE.Mesh(far, lawn)
  farMesh.receiveShadow = false
  group.add(farMesh)

  // beds
  const bedMats: Record<PlantBed['ground'], THREE.Material> = {
    moss: pbr('forest_ground', { tile: 2.2, color: '#b8c49a' }),
    mulch: pbr('mud_leaves', { tile: 1.8, color: '#9c8a78' }),
    pebbles: pbr('river_pebbles', { tile: 1.0 }),
    gravel: pbr('pebbles', { tile: 1.2 }),
  }
  for (const b of site.beds ?? []) group.add(drapePolygon(b.poly, ground, bedMats[b.ground], 0.03))
  // pebble edging strip around beds (river pebbles), slightly wider than the bed
  for (const p of site.paths ?? []) group.add(buildPath(p, ground, lib))

  const beds = (site.beds ?? []).map((b) => b.poly)
  const paths = site.paths ?? []
  const lawnAt = (x: number, z: number) => {
    for (const poly of excl) if (pointInPoly(x, z, poly)) return false
    for (const poly of beds) if (pointInPoly(x, z, poly)) return false
    for (const poly of site.noGrass ?? []) if (pointInPoly(x, z, poly)) return false
    for (const p of paths) if (nearPolyline(x, z, p.pts, p.width * 0.5 + 0.08)) return false
    return true
  }
  return { group, ground, mesh, lawnAt }
}

function nearPolyline(x: number, z: number, pts: V2[], r: number): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < r) return true
  }
  return false
}

/** triangulate a plan polygon, subdivide, and drape it on the ground */
export function drapePolygon(poly: V2[], ground: GroundFn, mat: THREE.Material, lift: number): THREE.Mesh {
  const P = signedArea(poly) > 0 ? poly : [...poly].reverse()]
  const contour = P.map(([x, z]) => new THREE.Vector2(x, z))
  const tris = THREE.ShapeUtils.triangulateShape(contour, [])
  const out: number[] = []
  const split = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, d: number) => {
    const m = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
    if (m < 0.5 || d > 9) { out.push(a.x, a.y, b.x, b.y, c.x, c.y); return }
    const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5)
    split(a, ab, ca, d + 1); split(ab, b, bc, d + 1); split(ca, bc, c, d + 1); split(ab, bc, ca, d + 1)
  }
  for (const t of tris) split(contour[t[0]], contour[t[1]], contour[t[2]], 0)
  const n = out.length / 2
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    const x = out[i * 2], z = out[i * 2 + 1]
    pos[i * 3] = x; pos[i * 3 + 1] = ground(x, z) + lift; pos[i * 3 + 2] = z
    uv[i * 2] = x; uv[i * 2 + 1] = -z
  }
  // CCW in (x,z) with signedArea>0 means the triangles face -y; flip winding
  const idx: number[] = []
  for (let i = 0; i < n; i += 3) idx.push(i, i + 2, i + 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(g, mat)
  mesh.receiveShadow = true
  return mesh
}

/** a polyline widened into a polygon strip (mitred) */
function stripPolygon(pts: V2[], width: number): V2[] {
  const left: V2[] = [], right: V2[] = []
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)]
    const dx = next[0] - prev[0], dz = next[1] - prev[1]
    const l = Math.hypot(dx, dz) || 1
    const nx = -dz / l, nz = dx / l
    left.push([pts[i][0] + nx * width / 2, pts[i][1] + nz * width / 2])
    right.push([pts[i][0] - nx * width / 2, pts[i][1] - nz * width / 2])
  }
  return [...left, ...right.reverse()]
}

/** stepping stones, or a continuous strip for drives / pavers / gravel / concrete */
function buildPath(p: PathSpec, ground: GroundFn, lib: MaterialLibrary): THREE.Object3D {
  if (p.kind !== 'stepping') {
    const mat = p.kind === 'gravel' ? pbr('gravel_light', { tile: 1.4 }) : p.kind === 'pavers' ? lib.m.pavers : lib.m.concrete
    const mesh = drapePolygon(stripPolygon(p.pts, p.width), ground, mat, p.kind === 'gravel' ? 0.02 : 0.04)
    mesh.name = `path:${p.id}`
    return mesh
  }
  const rnd = mulberry(p.pts.length * 977 + Math.round(p.width * 100))
  const geos: THREE.BufferGeometry[] = []
  const step = p.kind === 'stepping' ? 0.68 : 0.62
  let carry = 0
  for (let i = 0; i < p.pts.length - 1; i++) {
    const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const dir = Math.atan2(bx - ax, bz - az)
    for (let s = carry; s < len; s += step) {
      const t = s / len
      const x = ax + (bx - ax) * t + (rnd() - 0.5) * 0.12, z = az + (bz - az) * t + (rnd() - 0.5) * 0.12
      // irregular flagstone: random polygon extruded
      const sides = 7 + Math.floor(rnd() * 3)
      const shape = new THREE.Shape()
      const rx = p.width * (0.42 + rnd() * 0.08), rz = 0.26 + rnd() * 0.06
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2
        const r = 0.85 + rnd() * 0.15
        const px = Math.cos(a) * rx * r, pz = Math.sin(a) * rz * r
        if (k === 0) shape.moveTo(px, pz); else shape.lineTo(px, pz)
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.0.015, bevelSegments: 2 })
      g.rotateX(Math.PI / 2)
      g.rotateY(dir + (rnd() - 0.5) * 0.5)
      const y = ground(x, z) + 0.035
      g.translate(x, y, z)
      geos.push(g)
      carry = s + step - len
    }
  }
  // world-metre UVs
  const merged = mergeUV(geos)
  const mesh = new THREE.Mesh(merged, lib.m.pavers)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function mergeUV(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = []
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0
    g.computeVertexNormals()
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i))
      uv.push(Math.abs(n.getY(i)) > 0.6 ? p.getX(i) : p.getX(i) + p.getZ(i), Math.abs(n.getY(i)) > 0.6 ? -p.getZ(i) : p.getY(i))
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return out
}
=== END FILE ===