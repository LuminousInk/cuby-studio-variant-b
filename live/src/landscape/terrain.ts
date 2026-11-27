import * as THREE from 'three'
import type { GradeArea, PathSpec, PlantBed, SiteSpec, V2 } from '../model/spec'
import { pbr, type MaterialLibrary } from '../engine/materials'
import { mulberry, pointInPoly, signedArea } from '../builder/geo'
import { OceanMaterial } from './ocean'

// ---------------------------------------------------------------------------------------------
// ground height: smooth mounds + gentle long-wavelength undulation
// ---------------------------------------------------------------------------------------------

function vnoise(x: number, z: number): number {
  // cheap smooth value noise from sines (deterministic, no tables)
  return (Math.sin(x * 0.11 + Math.sin(z * 0.07) * 1.7) * Math.cos(z * 0.09 + Math.sin(x * 0.05) * 1.3)) * 0.5 +
    Math.sin(x * 0.031 + z * 0.027) * 0.5
}

export type GroundFn = (x: number, z: number) => number

export function makeGround(site: SiteSpec): GroundFn {
  const mounds = site.mounds ?? []
  const grading = site.slope?.grading?.length ? site.slope.grading.map(prepGrade) : null
  return (x: number, z: number) => {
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
    const natural = h + vnoise(x, z) * (0.12 + far * 0.9) + hillside(site, x, z)
    return grading ? graded(grading, natural, x, z) : natural
  }
}

/** hillside lot: flat pad around the house, easing into a fall toward the sea and a rise into the canyon behind */
function hillside(site: SiteSpec, x: number, z: number): number {
  const sl = site.slope
  if (!sl) return 0
  const a = THREE.MathUtils.degToRad(sl.toward)
  const along = x * Math.sin(a) + z * Math.cos(a) // + downhill
  const flat = sl.flat ?? 16
  const ease = (t: number) => (t <= 0 ? 0 : (t * t) / (t + 10))
  return -Math.min(sl.grade * ease(along - flat), sl.drop ?? 40) + Math.min((sl.rise ?? sl.grade * 0.6) * ease(-along - flat), 35)
}

/** a slope grading area with its bank edges (the edges that are not retaining walls) resolved */
interface PreparedGrade { a: GradeArea; banks: [V2, V2][]; batter: number }
function prepGrade(a: GradeArea): PreparedGrade {
  const walls = new Set(a.walls ?? [])
  const banks: [V2, V2][] = []
  a.poly.forEach((p, i) => { if (!walls.has(i)) banks.push([p, a.poly[(i + 1) % a.poly.length]]) })
  return { a, banks, batter: a.batter ?? 0.5 }
}

/**
 * Hillside grading (building pads, walk-out cuts), applied in order over the natural ground: inside an area the
 * ground is exactly its level (a 'cut' only lowers it), outside it may differ from that level by at most
 * batter x the distance to the nearest bank edge, so it eases back into the natural slope. Retaining-wall edges
 * have no bank: behind them the ground steps straight to whatever the other areas or the hillside give.
 */
function graded(areas: PreparedGrade[], g: number, x: number, z: number): number {
  for (const { a, banks, batter } of areas) {
    let d = 0
    if (!pointInPoly(x, z, a.poly)) {
      d = Infinity
      for (const [p, q] of banks) d = Math.min(d, segDist(x, z, p, q))
    }
    const reach = batter * d
    g = a.mode === 'cut' ? Math.min(g, a.y + reach) : a.y + Math.max(-reach, Math.min(reach, g - a.y))
  }
  return g
}

function segDist(x: number, z: number, [ax, az]: V2, [bx, bz]: V2): number {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

/** sea level for a hillside site with an ocean */
export function oceanLevel(site: SiteSpec): number { return -(site.slope?.drop ?? 40) + 1.5 }

// ---------------------------------------------------------------------------------------------
// lawn material: two-scale texture blend to kill tiling + colour variation
// ---------------------------------------------------------------------------------------------

/** Palisades lots: irrigated lawn inside this radius (m from the house centre), sun-dried hillside grass and dark
 *  chaparral scrub beyond it, the way the canyon lots above the Pacific look most of the year */
export const DRY_RADIUS = 22
const dryOf = (site: SiteSpec) => (site.climate === 'palisades' && site.ground === 'lawn' ? DRY_RADIUS : 0)

export function lawnMaterial(kind: SiteSpec['ground'] = 'lawn', dryRadius = 0): THREE.MeshStandardMaterial {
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
        ${dryRadius > 0 ? `
        // beyond the irrigated yard: straw-gold grass with patches of dark olive chaparral
        float nd = texture2D( map, vGroundXZ * 0.011 ).g - 0.5;
        float dry = smoothstep( ${dryRadius.toFixed(1)}, ${(dryRadius + 16).toFixed(1)}, length( vGroundXZ ) + nd * 18.0 );
        float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
        float scrub = smoothstep( 0.4, 0.6, texture2D( map, vGroundXZ * 0.019 + vec2( 0.37, 0.11 ) ).g * 1.7 - 0.35 );
        vec3 straw = lum * vec3( 2.05, 1.76, 0.98 );
        vec3 chaparral = lum * vec3( 0.58, 0.74, 0.44 );
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( straw, chaparral, scrub * 0.85 ), dry );` : ''}
      #endif`,
    )
    if (dryRadius > 0) {
      sh.vertexShader = 'varying vec2 vGroundXZ;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vGroundXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;')
      sh.fragmentShader = 'varying vec2 vGroundXZ;\n' + sh.fragmentShader
    }
  }
  m.customProgramCacheKey = () => 'lawn-' + kind + dryRadius
  return m
}

// ---------------------------------------------------------------------------------------------
// meshes
// ---------------------------------------------------------------------------------------------

export interface TerrainResult {
  group: THREE.Group
  ground: GroundFn
  /** walkable terrain mesh (near) */
  mesh: THREE.Mesh
  ocean: OceanMaterial | null
  /** returns true where lawn grass may grow */
  lawnAt: (x: number, z: number) => boolean
}

export function buildTerrain(site: SiteSpec, ground: GroundFn, lib: MaterialLibrary, excl: V2[][], compact = false): TerrainResult {
  const group = new THREE.Group()
  group.name = 'terrain'
  const size = 150
  const g = adaptiveGrid(size / 2, 24, 0.5, ground)
  const dryR = dryOf(site)
  const lawn = lawnMaterial(site.ground, dryR)
  const mesh = new THREE.Mesh(g, lawn)
  mesh.receiveShadow = true
  mesh.name = 'terrain'
  group.add(mesh)
  // far ground out to the horizon (under fog)
  // rings packed towards the house (r ∝ u^2.5) so a hillside keeps its shape out to where it meets the sea
  const r0 = size * 0.48, r1 = 3000
  const far = new THREE.RingGeometry(r0, r1, 64, site.slope ? 24 : 4)
  far.rotateX(-Math.PI / 2)
  const fp = far.getAttribute('position'), fu = far.getAttribute('uv')
  for (let i = 0; i < fp.count; i++) {
    let x = fp.getX(i), z = fp.getZ(i)
    if (site.slope) { const r = Math.hypot(x, z), k = (r0 + (r1 - r0) * Math.max(0, (r - r0) / (r1 - r0)) ** 2.5) / r; x *= k; z *= k; fp.setX(i, x); fp.setZ(i, z) }
    fp.setY(i, ground(x, z) - 0.02); fu.setXY(i, x, -z)
  }
  far.computeVertexNormals()
  const farMesh = new THREE.Mesh(far, lawn)
  farMesh.receiveShadow = false
  group.add(farMesh)
  // Follow the planet curvature offshore so distant water meets the atmospheric horizon.
  let ocean: OceanMaterial | null = null
  if (site.ocean && site.slope) {
    const a = THREE.MathUtils.degToRad(site.slope.toward)
    // the shoreline: first point downhill where the hillside reaches sea level
    let shore = 40
    while (shore < 2000 && ground(Math.sin(a) * shore, Math.cos(a) * shore) > oceanLevel(site) + 0.3) shore += 5
    const offshore = 38000
    const geometry = new THREE.PlaneGeometry(2 * offshore, offshore, 48, 24).rotateX(-Math.PI / 2)
    const positions = geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      const u = positions.getX(i) / offshore, v = positions.getZ(i) / offshore + 0.5
      const x = Math.sign(u) * u * u * offshore
      const z = v * v * offshore
      positions.setXYZ(i, x, -(x * x + z * z) / (2 * 6360000), z)
    }
    geometry.computeVertexNormals()
    ocean = new OceanMaterial()
    const sea = new THREE.Mesh(geometry, ocean)
    sea.position.set(Math.sin(a) * (shore - 15), oceanLevel(site), Math.cos(a) * (shore - 15))
    sea.rotation.y = a
    sea.name = 'ocean'
    sea.receiveShadow = false
    group.add(sea)
  }

  // beds
  const bedMats: Record<PlantBed['ground'], THREE.Material> = {
    moss: pbr('forest_ground', { tile: 2.2, color: '#b8c49a' }),
    mulch: pbr('mud_leaves', { tile: 1.8, color: '#9c8a78' }),
    pebbles: pbr('river_pebbles', { tile: 1.0 }),
    gravel: pbr('pebbles', { tile: 1.2 }),
  }
  for (const b of site.beds ?? []) group.add(drapePolygon(b.poly, ground, bedMats[b.ground], 0.03))
  // pebble edging strip around beds (river pebbles), slightly wider than the bed
  for (const p of site.paths ?? []) group.add(buildPath(p, ground, lib, compact))

  const beds = (site.beds ?? []).map((b) => b.poly)
  const paths = site.paths ?? []
  const lawnAt = (x: number, z: number) => {
    if (dryR > 0 && Math.hypot(x, z) > dryR + 3) return false
    for (const poly of excl) if (pointInPoly(x, z, poly)) return false
    for (const poly of beds) if (pointInPoly(x, z, poly)) return false
    for (const poly of site.noGrass ?? []) if (pointInPoly(x, z, poly)) return false
    for (const p of paths) if (nearPolyline(x, z, p.pts, p.width * 0.5 + 0.08)) return false
    return true
  }
  return { group, ground, mesh, ocean, lawnAt }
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
export function drapePolygon(poly: V2[], ground: GroundFn, mat: THREE.Material, lift: number, maxEdge = 0.5): THREE.Mesh {
  const P = signedArea(poly) > 0 ? poly : [...poly].reverse()
  const contour = P.map(([x, z]) => new THREE.Vector2(x, z))
  const tris = THREE.ShapeUtils.triangulateShape(contour, [])
  const out: number[] = []
  const split = (a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, d: number) => {
    const m = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
    if (m < maxEdge || d > 9) { out.push(a.x, a.y, b.x, b.y, c.x, c.y); return }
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
function buildPath(p: PathSpec, ground: GroundFn, lib: MaterialLibrary, compact: boolean): THREE.Object3D {
  if (p.kind !== 'stepping') {
    const mat = p.kind === 'gravel' ? pbr('gravel_light', { tile: 1.4 }) : p.kind === 'pavers' ? lib.m.pavers : lib.m.concrete
    const mesh = drapePolygon(stripPolygon(p.pts, p.width), ground, mat, p.kind === 'gravel' ? 0.02 : 0.04, compact ? 0.75 : 0.5)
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
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.015, bevelSegments: 2 })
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

/**
 * Tensor-product terrain grid: the original 0.5 m lattice within ±inner of the centre (where the house, beds and
 * paths are), then steps growing ~12% per row out to ±half. Same detail where it is seen, ~1/5 of the triangles.
 */
function adaptiveGrid(half: number, inner: number, step: number, ground: GroundFn): THREE.BufferGeometry {
  const side: number[] = []
  let d = step, x = inner
  while (x < half - 1e-6) { d = Math.min(d * 1.12, 2.0); side.push(Math.min(half, x + d)); x += d }
  // stretch the outer steps so the last coordinate lands exactly on the edge
  const k = (half - inner) / (side[side.length - 1] - inner)
  const outer = side.map((v) => inner + (v - inner) * k)
  const coords: number[] = []
  for (let i = outer.length - 1; i >= 0; i--) coords.push(-outer[i])
  for (let v = -inner; v <= inner + 1e-9; v += step) coords.push(Math.round(v / step) * step)
  for (const v of outer) coords.push(v)
  const n = coords.length
  const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = coords[i], pz = coords[j], o = j * n + i
    pos[o * 3] = px; pos[o * 3 + 1] = ground(px, pz); pos[o * 3 + 2] = pz
    uv[o * 2] = px; uv[o * 2 + 1] = -pz
  }
  const index = new Uint32Array((n - 1) * (n - 1) * 6)
  let w = 0
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, e = c + 1
    // counter-clockwise seen from above (+y normals)
    index[w++] = a; index[w++] = c; index[w++] = b
    index[w++] = b; index[w++] = c; index[w++] = e
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.computeVertexNormals()
  return g
}
