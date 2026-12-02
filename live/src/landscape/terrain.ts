import { laBackplateGLSL } from '../engine/laBackplate'
import type { LaBackplate } from '../engine/laBackplate'
import { finishSlices } from '../engine/sceneWork'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { GradeArea, PathSpec, PlantBed, SiteSpec, V2, ViewSpec } from '../model/spec'
import { pbr, type MaterialLibrary } from '../engine/materials'
import { mulberry, pointInPoly, signedArea } from '../builder/geo'
import { OceanMaterial } from './ocean'
import { coastalHeight, coastalShoulder, makeCoast, STREET_HALF_WIDTH, type Coast } from './coastalSite'
import { buildNeighbours } from './siteContext'
import type { PrivateParcel } from './privateParcel'
import { landformTextureSlices } from './landform'
import { appendPalisadesGrid, makePalisadesBackdrop, PALISADES_BLEND_START, shadePalisadesBackdrop } from './palisadesDem'
import type { PalisadesBackdrop, PalisadesDem } from './palisadesDem'
import { coastalGround, colorPhotoGround, GroundBake, groundMaskSlices, PATH_SHOULDER, pathSides, segmentDistance } from './groundMaterial'
import type { GroundContact } from './groundMaterial'
import { registerTerrainImagery, type TerrainImagery, type SurfaceData } from './terrainImagery'

// ---------------------------------------------------------------------------------------------
// ground height: smooth mounds + gentle long-wavelength undulation
// ---------------------------------------------------------------------------------------------

function vnoise(x: number, z: number): number {
  // cheap smooth value noise from sines (deterministic, no tables)
  return (Math.sin(x * 0.11 + Math.sin(z * 0.07) * 1.7) * Math.cos(z * 0.09 + Math.sin(x * 0.05) * 1.3)) * 0.5 +
    Math.sin(x * 0.031 + z * 0.027) * 0.5
}

export type GroundFn = (x: number, z: number) => number

export function makeGround(site: SiteSpec, building: V2[] = []): GroundFn {
  const mounds = site.mounds ?? []
  const coast = makeCoast(site), sea = oceanLevel(site)
  const lotGrade = site.boundary && site.slope ? tracedGrade(site.boundary, site.slope, building) : null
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
    const hill = hillside(site, x, z)
    const natural = h + vnoise(x, z) * (0.12 + far * 0.9) + (lotGrade ? lotGrade(x, z, hill) : hill) +
      (coast ? coastalShoulder(coast, x, z) : 0)
    const shaped = grading ? graded(grading, natural, x, z) : natural
    return coast ? coastalHeight(coast, x, z, shaped, sea) : shaped
  }
}

/** A survey grade applies inside the lot and eases into the natural hillside along its perimeter. */
function tracedGrade(boundary: V2[], slope: NonNullable<SiteSpec['slope']>, building: V2[]) {
  const box = (points: V2[]) => new THREE.Box2().setFromPoints(points.map(([x, z]) => new THREE.Vector2(x, z)))
  const lot = box(boundary)
  const pad = building.length ? box(building).expandByScalar(0.5) : null
  const centre = (pad ?? lot).getCenter(new THREE.Vector2())
  const apron = 8
  const a = THREE.MathUtils.degToRad(slope.toward)
  const sin = Math.sin(a), cos = Math.cos(a)
  return (x: number, z: number, hill: number) => {
    if (x < lot.min.x - apron || x > lot.max.x + apron || z < lot.min.y - apron || z > lot.max.y + apron) return hill
    let blend = 1
    if (!pointInPoly(x, z, boundary)) {
      let distance = apron
      for (let i = 0; i < boundary.length; i++) distance = Math.min(distance, segmentDistance(x, z, boundary[i], boundary[(i + 1) % boundary.length]))
      blend = 1 - THREE.MathUtils.smoothstep(distance, 0, apron)
    }
    const along = (x - centre.x) * sin + (z - centre.y) * cos
    let height = THREE.MathUtils.clamp(-slope.grade * along, -(slope.drop ?? 40), 35)
    if (pad) {
      const distance = Math.hypot(Math.max(0, pad.min.x - x, x - pad.max.x), Math.max(0, pad.min.y - z, z - pad.max.y))
      height = THREE.MathUtils.clamp(height, -distance * 0.45, distance * 0.45)
    }
    return THREE.MathUtils.lerp(hill, height, blend)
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
      for (const [p, q] of banks) d = Math.min(d, segmentDistance(x, z, p, q))
    }
    const reach = batter * d
    g = a.mode === 'cut' ? Math.min(g, a.y + reach) : a.y + Math.max(-reach, Math.min(reach, g - a.y))
  }
  return g
}

/** sea level for a hillside site with an ocean */
export function oceanLevel(site: SiteSpec): number { return -(site.slope?.drop ?? 40) + 1.5 }

// ---------------------------------------------------------------------------------------------
// lawn material: two-scale texture blend to kill tiling + colour variation
// ---------------------------------------------------------------------------------------------

function lawnMaterial(kind: SiteSpec['ground'] = 'lawn'): THREE.MeshStandardMaterial {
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

// ---------------------------------------------------------------------------------------------
// meshes
// ---------------------------------------------------------------------------------------------

export interface TerrainResult {
  group: THREE.Group
  ground: GroundFn
  /** walkable terrain mesh (near) */
  mesh: THREE.Mesh
  surfaces: readonly THREE.Mesh[]
  ocean: OceanMaterial | null
  daylight: THREE.Uniform<number>
  imagery?: TerrainImagery
  backdropGround?: GroundFn
  paths: PathSpec[]
  setWindowDetail?: (active: boolean) => void
  bakeGround?: (renderer: THREE.WebGLRenderer) => void
  /** Lawn cover from zero on wild ground to one on maintained turf. */
  lawnAt: (x: number, z: number) => number
  dispose: () => void
}

export function buildTerrain(site: SiteSpec, ground: GroundFn, lib: MaterialLibrary, excl: V2[][], compact = false,
  contacts: GroundContact[] = [], views: readonly ViewSpec[] = [], backplate?: LaBackplate, cacheGround: boolean | 'high' = false,
  dem?: PalisadesDem, homeKey = '', parcel?: PrivateParcel, surfaceData?: SurfaceData): TerrainResult {
  return finishSlices(buildTerrainSlices(site, ground, lib, excl, compact, contacts, views, backplate, cacheGround, dem, homeKey, parcel, surfaceData))
}

export function* buildTerrainSlices(site: SiteSpec, ground: GroundFn, lib: MaterialLibrary, excl: V2[][], compact = false,
  contacts: GroundContact[] = [], views: readonly ViewSpec[] = [], backplate?: LaBackplate, cacheGround: boolean | 'high' = false,
  dem?: PalisadesDem, homeKey = '', parcel?: PrivateParcel, surfaceData?: SurfaceData): Generator<void, TerrainResult> {
  const group = new THREE.Group()
  group.name = 'terrain'
  const size = 150
  const actual = import.meta.env.CUBY_PUBLIC !== '1' ? parcel : undefined
  const coast = actual ? null : makeCoast(site)
  const seaHeight = actual?.sea ?? oceanLevel(site)
  const backdrop = actual?.backdrop ?? (coast && dem ? makePalisadesBackdrop(dem, coast, seaHeight, ground, homeKey, site.ground) : undefined)
  const imagery = actual?.imagery ?? (surfaceData ? registerTerrainImagery(surfaceData,
    homeKey === 'woodland-modern' ? backdrop?.raster : undefined) : undefined)
  const paths = sitePaths(site.paths ?? [], coast)
  const g = yield* adaptiveGrid(size / 2, compact && (coast || actual) ? 19 : 24, 0.5, ground, compact ? 2.9 : 2)
  const surfaceHeight = actual && terrainHeight(g, ground)
  const mask = site.climate === 'palisades' || site.boundary ? yield* groundMaskSlices({ ...site, paths }, excl, contacts, views, !!actual) : null
  const daylight = new THREE.Uniform(1)
  const windowDetail = backplate ? new THREE.Uniform(0) : undefined
  const bakeEye = views.find((view) => view.id === 'hero' && view.mode === 'orbit') ?? views.find((view) => view.mode === 'orbit')
  const bake = mask && cacheGround ? new GroundBake(new THREE.Vector3(...(bakeEye?.pos ?? [0, 25, 25])), cacheGround === 'high') : undefined
  const lawn = mask ? coastalGround(site, mask, yield* landformTextureSlices(), compact, coast, seaHeight, daylight, windowDetail, backplate, bake, !!actual, !!imagery)
    : lawnMaterial(site.ground)
  if (backdrop) shadePalisadesBackdrop(lawn, backdrop.textureColour, !!actual)
  if (mask) {
    yield* colorPhotoGround(g, site.ground, mask)
    yield* setTerrainCurvature(g, ground, undefined, imagery, coast)
  }
  const mesh = new THREE.Mesh(g, lawn)
  mesh.receiveShadow = true
  mesh.name = 'terrain'
  const far = coast || actual ? yield* joinOuterTerrain(g, backdrop?.ground ?? ground, compact, backdrop ? coast ?? undefined : undefined, actual?.offshore)
    : farTerrain(size * 0.48, ground, !!site.slope)
  if (mask) {
    yield* colorPhotoGround(far, site.ground, mask)
    yield* setTerrainCurvature(far, backdrop?.ground ?? ground, backdrop, imagery, coast)
  }
  const farMesh = new THREE.Mesh(far, lawn)
  farMesh.name = 'coastal slopes and ridges'
  const mergedTerrain = compact && (coast || actual) ? mergeGeometries([g, far]) : null
  let bakeSurfaces: THREE.Mesh[] = [farMesh, mesh]
  if (mergedTerrain) {
    const surface = new THREE.Mesh(mergedTerrain, lawn)
    surface.name = 'coastal terrain'
    surface.receiveShadow = true
    bakeSurfaces = [surface]
    far.dispose()
    group.add(surface)
  } else group.add(mesh, farMesh)
  yield
  const neighbours = coast ? buildNeighbours(coast, ground, views, !compact, daylight, excl, windowDetail, backdrop?.ground, imagery, seaHeight) : null
  if (neighbours) group.add(neighbours.group)
  if (actual && surfaceHeight) group.add(...(yield* actual.buildContext(compact, surfaceHeight, site, lib)))
  // Follow the planet curvature offshore so distant water meets the atmospheric horizon.
  let ocean: OceanMaterial | null = null
  let sea: THREE.Mesh | undefined
  if (site.ocean && site.slope) {
    const a = actual?.seaBearing ?? THREE.MathUtils.degToRad(site.slope.toward)
    let shore = actual ? -1100 : (coast ? coast.shoreBase - 38 : 25)
    if (!coast && !actual) {
      while (shore < 1985 && ground(Math.sin(a) * (shore + 15), Math.cos(a) * (shore + 15)) > oceanLevel(site) + 0.3) shore += 5
    }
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
    ocean = new OceanMaterial(coast, shore)
    sea = new THREE.Mesh(geometry, ocean)
    sea.position.set(Math.sin(a) * shore, seaHeight, Math.cos(a) * shore)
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
  const surfaces = new Map<string, THREE.Mesh[]>()
  const addSurface = (key: string, mesh: THREE.Mesh) => {
    const bucket = surfaces.get(key) ?? []
    bucket.push(mesh)
    surfaces.set(key, bucket)
  }
  for (const bed of site.beds ?? []) {
    yield
    const verge = surfaceHeight && bed.id.startsWith('verge-')
    const surface = drapePolygon(bed.poly, verge ? surfaceHeight : ground, bedMats[bed.ground], verge ? 0.026 : 0.03, verge ? 0.83 : 0.5)
    if (compact || actual) addSurface(bed.ground, surface)
    else group.add(surface)
  }
  for (const p of paths) {
    yield
    const pathHeight = actual && surfaceHeight ? actual.pathGround(p, surfaceHeight) : ground
    const path = buildPath(p, pathHeight, lib, compact, backplate)
    if ((compact || actual) && p.kind === 'gravel') addSurface('gravel paths', path)
    else group.add(path)
  }
  for (const [key, pieces] of surfaces) {
    const merged = pieces.length > 1 ? mergeGeometries(pieces.map((path) => path.geometry)) : null
    if (!merged) { group.add(...pieces); continue }
    const [first, ...rest] = pieces
    for (const piece of pieces) piece.geometry.dispose()
    for (const piece of rest) piece.userData.pathMaterial?.dispose()
    first.geometry = merged
    first.name = key
    group.add(first)
  }

  const beds = (site.beds ?? []).map((b) => b.poly)
  const stepping = paths.filter((p) => p.kind === 'stepping')
  const paved = paths.filter((p) => p.kind !== 'stepping').map((p) => {
    const [left, right] = pathSides(p.pts, p.width * 0.5)
    return [...left, ...right.reverse()]
  })
  const lawnAt = (x: number, z: number) => {
    if (site.boundary && !pointInPoly(x, z, site.boundary)) return 0
    for (const poly of excl) if (pointInPoly(x, z, poly)) return 0
    for (const poly of beds) if (pointInPoly(x, z, poly)) return 0
    for (const poly of site.noGrass ?? []) if (pointInPoly(x, z, poly)) return 0
    for (const poly of paved) if (pointInPoly(x, z, poly)) return 0
    for (const p of stepping) if (nearPolyline(x, z, p.pts, p.width * 0.5 + 0.08)) return 0
    if (!mask) return 1
    const dx = ground(x + 0.3, z) - ground(x - 0.3, z)
    const dz = ground(x, z + 0.3) - ground(x, z - 0.3)
    const slope = Math.hypot(dx, dz) / 0.6
    return mask.turfAt(x, z) * (1 - THREE.MathUtils.smoothstep(slope, 0.36, 0.83))
  }
  const dispose = () => {
    bake?.dispose()
    if (mergedTerrain) g.dispose()
    mask?.map.dispose()
    neighbours?.dispose()
    ocean?.dispose()
    lawn.dispose()
    for (const mat of Object.values(bedMats)) mat.dispose()
    for (const child of group.children) {
      if (child.userData.pathMaterial) child.userData.pathMaterial.dispose()
    }
  }
  return { group, ground, mesh, surfaces: bakeSurfaces, ocean, daylight, paths, lawnAt, dispose, imagery, backdropGround: backdrop?.ground,
    bakeGround: bake && ((renderer) => bake.render(renderer, lawn, bakeSurfaces)),
    setWindowDetail: windowDetail ? (active) => {
      windowDetail.value = Number(active)
      if (sea) sea.visible = !active
      neighbours?.setWindowDetail(active)
    } : undefined }
}

/** The mesh, planting clearances and ground mask share this rounded centreline. */
function sitePaths(paths: PathSpec[], coast: Coast | null): PathSpec[] {
  return paths.map((path) => {
    if (path.kind === 'stepping' || path.pts.length < 2) return path
    const pts = path.pts.filter(([x, z], i, points) => i === 0 || x !== points[i - 1][0] || z !== points[i - 1][1])
    if (coast && (path.kind === 'drive' || path.id === 'arrival-drive' || path.id === 'porch-arrival') && pts.length > 1) {
      const roadGap = ([x, z]: V2) => coast.along(x, z) - coast.street(coast.across(x, z))
      if (path.id !== 'porch-arrival' && roadGap(pts[0]) < roadGap(pts[pts.length - 1])) pts.reverse()
      const end = pts[pts.length - 1]
      const gap = roadGap(end)
      if (gap > STREET_HALF_WIDTH - 0.55) {
        const u = coast.across(...end)
        const former = pts[pts.length - 2]
        const tangent = THREE.MathUtils.clamp(coast.across(...end) - coast.across(...former), -8, 8)
        const junction = u + tangent * Math.min(1, gap * 0.20)
        pts.push(coast.point(junction, coast.street(junction) + STREET_HALF_WIDTH - 0.55))
      }
    }
    if (pts.length < 3) return { ...path, pts }
    const rounded: V2[] = [pts[0]]
    const interpolate = (a: V2, b: V2, t: number): V2 =>
      [THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t)]
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1]
      const left = Math.hypot(a[0] - b[0], a[1] - b[1])
      const right = Math.hypot(c[0] - b[0], c[1] - b[1])
      const cut = Math.min(path.width * 1.15, left * 0.45, right * 0.45)
      const enter = interpolate(b, a, cut / left), exit = interpolate(b, c, cut / right)
      for (let j = 0; j <= 5; j++) {
        const t = j / 5
        rounded.push(interpolate(interpolate(enter, b, t), interpolate(b, exit, t), t))
      }
    }
    if (pts.length > 1) rounded.push(pts[pts.length - 1])
    return { ...path, pts: rounded }
  })
}

function nearPolyline(x: number, z: number, pts: V2[], r: number): boolean {
  for (let i = 1; i < pts.length; i++) if (segmentDistance(x, z, pts[i - 1], pts[i]) < r) return true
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

// Matching end rows let bends share the same cross section. The rolled kerb and buried
// side faces are part of the paved surface's mesh, with their own vertex tint.
function pavedPath(p: PathSpec, ground: GroundFn, lib: MaterialLibrary, compact: boolean,
  backplate?: LaBackplate): THREE.Mesh {
  const isGravel = p.kind === 'gravel'
  const mat = isGravel ? pbr('gravel_light', { tile: 0.55, color: '#c3af91', normalScale: 0.86, roughness: 0.95 }) : (p.kind === 'pavers' ? lib.m.pavers : lib.m.concrete).clone()
  mat.vertexColors = true
  const half = p.width * 0.5
  const buriedEdge = !isGravel && p.kind !== 'pavers'
  const shoulder = isGravel ? PATH_SHOULDER : 0
  const lip = Math.min(0.095, half * 0.24)
  const sections = Math.max(1, Math.ceil((p.width - lip * 2) / (compact ? 1.1 : 0.55)))
  const columns = [-half - shoulder, ...Array.from({ length: sections + 1 }, (_, i) =>
    -half + lip + (p.width - 2 * lip) * i / sections), half + shoulder]
  const [left, right] = pathSides(p.pts, 0.5)
  const mitres = left.map((p, i) => new THREE.Vector2(p[0] - right[i][0], p[1] - right[i][1]))
  const positions: number[] = [], uvs: number[] = [], colors: number[] = [], jointUV: number[] = [], index: number[] = []
  const add = (x: number, y: number, z: number, shade: number, u: number, v: number) => {
    const i = positions.length / 3
    positions.push(x, y, z); uvs.push(x, -z); colors.push(shade, shade, shade); jointUV.push(isGravel ? Math.abs(u) - half : u, v)
    return i
  }
  let distance = 0
  const stride = columns.length + (buriedEdge ? 2 : 0)
  const lift = p.kind === 'pavers' ? 0.041 : 0.064
  for (let k = 1; k < p.pts.length; k++) {
    const a = p.pts[k - 1], b = p.pts[k]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const rows = Math.max(1, Math.ceil(len / (isGravel ? 0.49 : compact ? 0.86 : 0.46)))
    for (let i = k === 1 ? 0 : 1; i <= rows; i++) {
      const t = i / rows, s = distance + t * len
      const x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[1], b[1], t)
      const nx = THREE.MathUtils.lerp(mitres[k - 1].x, mitres[k].x, t)
      const nz = THREE.MathUtils.lerp(mitres[k - 1].y, mitres[k].y, t)
      const point = (w: number, lift: number, shade: number) => {
        const px = x + nx * w, pz = z + nz * w
        return add(px, ground(px, pz) + lift, pz, shade, w, s)
      }
      const row = positions.length / 3
      if (buriedEdge) point(-half, -0.067, 0.64)
      for (const [j, w] of columns.entries()) {
        const edge = j === 0 || j === columns.length - 1
        if (isGravel) point(w, edge ? 0.018 : 0.064, edge ? 0.85 : 1)
        else point(w, edge && buriedEdge ? lift - 0.009 : lift, edge && buriedEdge ? 0.91 : 1)
      }
      if (buriedEdge) point(half, -0.067, 0.64)
      if (row === 0) continue
      for (let j = 0; j < stride - 1; j++) {
        const r = row + j, q = r - stride
        index.push(q, q + 1, r, q + 1, r + 1, r)
      }
    }
    distance += len
  }

  const capEnd = (row: number, atStart: boolean) => {
    const base = positions.length / 3
    for (let j = 0; j < columns.length; j++) {
      const i = row + j + 1
      const [x, y, z] = positions.slice(i * 3, i * 3 + 3)
      const [u, v] = jointUV.slice(i * 2, i * 2 + 2)
      add(x, y, z, 0.79, u, v)
      add(x, y - 0.125, z, 0.56, u, v)
      if (j === 0) continue
      const a = base + j * 2 - 2, b = a + 2
      if (atStart) index.push(a, a + 1, b, b, a + 1, b + 1)
      else index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  if (buriedEdge && positions.length > 0) {
    capEnd(positions.length / 3 - stride, false)
    capEnd(0, true)
  }

  if (isGravel) {
    mat.alphaTest = 0.5
    mat.alphaToCoverage = !compact
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute vec2 jointUV;\nvarying vec2 vJoint;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vJoint = jointUV;')
      sh.fragmentShader = 'varying vec2 vJoint;\n' + sh.fragmentShader
        .replace('#include <alphatest_fragment>', `
          float aa = fwidth(vJoint.y);
          float edgeNoise = sin(vJoint.y * 16.0 + sin(vJoint.y * 31.0)) * 0.065
            * (1.0 - smoothstep(0.03, 0.19, aa)) + sin(vJoint.y * 4.0) * 0.062;
          diffuseColor.a *= 1.0 - smoothstep(-0.10, 0.35, vJoint.x + edgeNoise);
          #include <alphatest_fragment>`)
    }
    mat.customProgramCacheKey = () => 'gravel-shoulder'
  }
  // The seam width is anti-aliased in path metres and fades before it can shimmer at distance.
  if (p.kind === 'drive' || p.kind === 'concrete') {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPathHalfWidth = { value: half }
      sh.vertexShader = 'attribute vec2 jointUV;\nvarying vec2 vJoint;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vJoint = jointUV;')
      sh.fragmentShader = 'uniform float uPathHalfWidth;\nvarying vec2 vJoint;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 d = abs(fract(vJoint / vec2(3.1, 3.8) + 0.5) - 0.5) * vec2(3.1, 3.8);
          vec2 aa = max(fwidth(vJoint), vec2(0.002));
          vec2 joint = (1.0 - smoothstep(vec2(0.006), vec2(0.016) + aa, d)) * clamp(0.018 / aa, 0.0, 1.0);
          float curbDistance = uPathHalfWidth - abs(vJoint.x);
          float curbWear = (1.0 - smoothstep(0.034, 0.16, curbDistance))
            * clamp(0.16 / aa.x, 0.0, 1.0)
            * (0.64 + 0.36 * sin(vJoint.y * 2.38) * sin(vJoint.y * 4.91));
          diffuseColor.rgb *= (1.0 - 0.46 * max(joint.x, joint.y)) * mix(vec3(1.0), vec3(0.85, 0.79, 0.71), curbWear);`)
    }
    mat.customProgramCacheKey = () => 'paved-path-joints'
  }
  if (backplate && !isGravel) {
    const compile = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer)
      Object.assign(shader.uniforms, backplate.uniforms)
      shader.fragmentShader = laBackplateGLSL + shader.fragmentShader.replace('#include <opaque_fragment>', `
        if (uLaBackplateOn) {
          vec3 ray = transformDirectionByInverseViewMatrix(-vViewPosition, viewMatrix);
          vec3 background = laExterior(cameraPosition, ray);
          // The drive extends across the graded parcel and into the distance.
          // Match the ground transition so its far end doesn't cut the skyline.
          outgoingLight = mix(outgoingLight * vec3(0.55, 0.58, 0.65), background, laExteriorWeight(length(vViewPosition)));
        }
        #include <opaque_fragment>`)
    }
    mat.customProgramCacheKey = () => key + '|listing-path'
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setAttribute('jointUV', new THREE.Float32BufferAttribute(jointUV, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(g, mat)
  mesh.receiveShadow = true
  mesh.name = `path:${p.id}`
  mesh.userData.pathMaterial = mat
  return mesh
}

/** Stepping stones, or a continuous strip for drives, pavers, gravel and concrete. */
function buildPath(p: PathSpec, ground: GroundFn, lib: MaterialLibrary, compact: boolean,
  backplate?: LaBackplate): THREE.Mesh {
  if (p.kind !== 'stepping') return pavedPath(p, ground, lib, compact, backplate)
  const rnd = mulberry(p.pts.length * 977 + Math.round(p.width * 100))
  const geos: THREE.BufferGeometry[] = []
  const step = 0.68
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

/** Positive curvature picks out concave draws in the distant chaparral. */
function* setTerrainCurvature(geometry: THREE.BufferGeometry, ground: GroundFn, backdrop?: PalisadesBackdrop,
  imagery?: TerrainImagery, coast?: Coast | null): Generator<void> {
  const p = geometry.getAttribute('position')
  const stride = imagery ? 4 : 1
  const curvature = new Float32Array(p.count * stride)
  const colours = geometry.getAttribute('color')
  const colour = new THREE.Color(), aerial = new THREE.Color(), tint = new THREE.Color()
  const neutral = new THREE.Color('#776e52')
  const step = 11
  for (let i = 0; i < p.count; i++) {
    if (i % 512 === 0) yield
    const x = p.getX(i), z = p.getZ(i)
    const distance = x * x + z * z, at = i * stride
    const distant = backdrop && distance > PALISADES_BLEND_START ** 2
    if (distant) {
      curvature[at] = backdrop.colour(x, z, colour)
    } else if (distance >= 38 ** 2) {
      const reach = distance < 95 ** 2 ? 4 : step
      const laplacian = ground(x - reach, z) + ground(x + reach, z) +
        ground(x, z - reach) + ground(x, z + reach) - 4 * p.getY(i)
      curvature[at] = THREE.MathUtils.smoothstep(laplacian / reach, 0.019, 0.18)
    }
    if (imagery) {
      let weight = THREE.MathUtils.smoothstep(distance, 43 ** 2, 95 ** 2)
      if (coast && weight) weight *= THREE.MathUtils.smoothstep(coast.shore(coast.across(x, z)) - coast.along(x, z), 22, 60)
      if (weight) weight *= imagery.sample(x, z, aerial)
      if (distant && weight) {
        const { r, g, b } = backdrop.textureColour
        tint.setRGB(aerial.r / r, aerial.g / g, aerial.b / b)
        colour.lerp(tint, weight * 0.66)
      }
      const amount = weight * 0.72
      const gain = (value: number, base: number) => THREE.MathUtils.lerp(1, THREE.MathUtils.clamp(value / base, 0.52, 1.50), amount)
      tint.setRGB(gain(aerial.r, neutral.r), gain(aerial.g, neutral.g), gain(aerial.b, neutral.b)).toArray(curvature, at + 1)
      if (!distant) colours.setXYZ(i, colours.getX(i) * tint.r, colours.getY(i) * tint.g, colours.getZ(i) * tint.b)
    }
    if (distant) colours.setXYZ(i, colour.r, colour.g, colour.b)
  }
  geometry.setAttribute('curvature', new THREE.BufferAttribute(curvature, stride))
}

/** Start at the exact square boundary, then decimate the perimeter away from the house. */
function* joinOuterTerrain(inner: THREE.BufferGeometry, ground: GroundFn, compact: boolean, demCoast?: Coast, demOffshore?: (x: number, z: number) => boolean): Generator<void, THREE.BufferGeometry> {
  const near = inner.getAttribute('position'), n = Math.round(Math.sqrt(near.count))
  const positions: number[] = [], uv: number[] = [], indices: number[] = []
  const at = (i: number, j: number) => [near.getX(j * n + i), near.getZ(j * n + i)] as V2
  const perimeter: V2[] = []
  for (let i = 0; i < n - 1; i++) perimeter.push(at(i, 0))
  for (let i = 0; i < n - 1; i++) perimeter.push(at(n - 1, i))
  for (let i = n - 1; i > 0; i--) perimeter.push(at(i, n - 1))
  for (let i = n - 1; i > 0; i--) perimeter.push(at(0, i))
  const innerRadius = near.getX(n - 1)
  const add = (x: number, z: number) => {
    const i = positions.length / 3
    positions.push(x, ground(x, z), z)
    uv.push(x, -z)
    return i
  }
  perimeter.forEach(([x, z]) => add(x, z))
  const stride = compact ? 7 : 5
  const keep = perimeter.flatMap((_, i) => ((i % (n - 1)) % stride === 0 ? [i] : []))
  let previous: number[] = []
  const radii = [81, 89, 99, 110, 124, 143, 170, 206]
  if (!demCoast && !demOffshore) radii.push(258, 335, 450, 620, 880, 1220, 1720, 2400, 3300)
  for (const radius of radii) {
    yield
    const ring = keep.map((i) => add(perimeter[i][0] * radius / innerRadius, perimeter[i][1] * radius / innerRadius))
    for (let j = 0; j < ring.length; j++) {
      const next = (j + 1) % ring.length
      if (!previous.length) {
        const end = keep[next] || perimeter.length
        for (let k = keep[j]; k < end; k++) indices.push(k, (k + 1) % perimeter.length, ring[j])
        indices.push(end % perimeter.length, ring[next], ring[j])
      } else indices.push(previous[j], previous[next], ring[j], previous[next], ring[next], ring[j])
    }
    previous = ring
  }
  if (demCoast || demOffshore) {
    // The opaque ocean covers this part of the far grid.
    const offshore = demOffshore ?? ((x: number, z: number) => demCoast!.along(x, z) - demCoast!.shore(demCoast!.across(x, z)) > 64)
    const edge = yield* appendPalisadesGrid(compact, add, indices, offshore)
    // Zip the two perimeters in order around the square, using the actual
    // perimeter positions because the near terrain has variable spacing.
    const perimeterT = (vertex: number) => {
      const x = positions[3 * vertex], z = positions[3 * vertex + 2]
      const r = Math.max(Math.abs(x), Math.abs(z))
      if (z === -r) return (1 + x / r) * 0.5
      if (x === r) return 1.5 + z / (2 * r)
      if (z === r) return 2.5 - x / (2 * r)
      return 3.5 - z / (2 * r)
    }
    let i = 0, j = 0
    while (i < previous.length || j < edge.length) {
      const a = previous[i % previous.length], b = edge[j % edge.length]
      const nextInner = previous[(i + 1) % previous.length], nextOuter = edge[(j + 1) % edge.length]
      if (i < previous.length && (j >= edge.length || (i + 1 < previous.length ? perimeterT(nextInner) : 4) <=
        (j + 1 < edge.length ? perimeterT(nextOuter) : 4))) {
        indices.push(a, nextInner, b)
        i++
      } else {
        indices.push(a, nextOuter, b)
        j++
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  const normals = geometry.getAttribute('normal'), nearNormals = inner.getAttribute('normal')
  const writeNormal = (i: number, j: number, k: number) => {
    const v = j * n + i
    normals.setXYZ(k, nearNormals.getX(v), nearNormals.getY(v), nearNormals.getZ(v))
  }
  for (let i = 0; i < n - 1; i++) {
    writeNormal(i, 0, i)
    writeNormal(n - 1, i, i + n - 1)
    writeNormal(n - 1 - i, n - 1, i + 2 * (n - 1))
    writeNormal(0, n - 1 - i, i + 3 * (n - 1))
  }
  return geometry
}

function farTerrain(r0: number, ground: GroundFn, sloped: boolean): THREE.BufferGeometry {
  const r1 = 3000
  const far = new THREE.RingGeometry(r0, r1, 64, sloped ? 24 : 4).rotateX(-Math.PI / 2)
  const p = far.getAttribute('position'), uv = far.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i)
    if (sloped) {
      const r = Math.hypot(x, z), k = (r0 + (r1 - r0) * Math.max(0, (r - r0) / (r1 - r0)) ** 2.5) / r
      x *= k; z *= k
    }
    p.setXYZ(i, x, ground(x, z) - 0.02, z)
    uv.setXY(i, x, -z)
  }
  far.computeVertexNormals()
  return far
}

/**
 * Tensor-product terrain grid: the original 0.5 m lattice within ±inner of the centre (where the house, beds and
 * paths are), then steps growing ~12% per row out to ±half. Same detail where it is seen, ~1/5 of the triangles.
 */
/** Sample the same two triangles used by the visible grid when laying site detail on top. */
function terrainHeight(grid: THREE.BufferGeometry, fallback: GroundFn): GroundFn {
  const p = grid.getAttribute('position')
  const n = Math.round(Math.sqrt(p.count))
  const half = p.getX(n - 1)
  function segment(value: number) {
    let lo = 0, hi = n - 1
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (p.getX(mid) <= value) lo = mid
      else hi = mid
    }
    return lo
  }
  return (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > half) return fallback(x, z)
    const i = segment(x), j = segment(z)
    const u = (x - p.getX(i)) / (p.getX(i+1) - p.getX(i))
    const v = (z - p.getX(j)) / (p.getX(j+1) - p.getX(j))
    const a = j*n+i
    const h00 = p.getY(a), h10 = p.getY(a+1), h01 = p.getY(a+n), h11 = p.getY(a+n+1)
    return u+v <= 1 ? h00 + (h10-h00)*u + (h01-h00)*v
      : h11 + (h01-h11)*(1-u) + (h10-h11)*(1-v)
  }
}

function* adaptiveGrid(half: number, inner: number, step: number, ground: GroundFn, maxStep: number): Generator<void, THREE.BufferGeometry> {
  const side: number[] = []
  let d = step, x = inner
  while (x < half - 1e-6) { d = Math.min(d * 1.12, maxStep); side.push(Math.min(half, x + d)); x += d }
  // stretch the outer steps so the last coordinate lands exactly on the edge
  const k = (half - inner) / (side[side.length - 1] - inner)
  const outer = side.map((v) => inner + (v - inner) * k)
  const coords: number[] = []
  for (let i = outer.length - 1; i >= 0; i--) coords.push(-outer[i])
  for (let v = -inner; v <= inner + 1e-9; v += step) coords.push(Math.round(v / step) * step)
  for (const v of outer) coords.push(v)
  const n = coords.length
  const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2)
  for (let j = 0; j < n; j++) {
    if (j % 4 === 0) yield
    for (let i = 0; i < n; i++) {
      const px = coords[i], pz = coords[j], o = j * n + i
      pos[o * 3] = px; pos[o * 3 + 1] = ground(px, pz); pos[o * 3 + 2] = pz
      uv[o * 2] = px; uv[o * 2 + 1] = -pz
    }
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
