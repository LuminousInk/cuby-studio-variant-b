import type { Canopy, SurveyedTree } from './terrainImagery'
import * as THREE from 'three'
import { mulberry, pointInPoly, signedArea } from '../builder/geo'
import type { MaterialLibrary } from '../engine/materials'
import type { PathSpec, PlantBed, SiteSpec, V2 } from '../model/spec'
import { procMaterial, procVariants } from './coastal'
import { pathSides, segmentDistance } from './groundMaterial'
import { makeGrassClump } from './grassClump'
import { roadAsphalt } from './siteContext'
import { instanceSpecimenTrees } from './specimenTrees'
import type { GroundFn } from './terrain'

interface Street { points: V2[]; width: number }
interface Outline { points: V2[]; height: number }

const { clamp, lerp, smoothstep } = THREE.MathUtils
const interpolate = (a: V2, b: V2, t: number): V2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
const sidewalkWidth = 1.25
const curbWidth = 0.16
const roadLift = 0.075
const sidewalkLift = 0.18

/** Use the existing road centreline and width estimate to locate the lot-facing asphalt edge. */
export function parcelFrontage(roads: Street[], roadZ: number, approach: V2) {
  const [driveX, driveTop] = approach
  const station: V2 = [driveX, roadZ]
  const edges = roads.flatMap(({ points, width }) => pathSides(points, width / 2))
  const edge = edges.filter((line) => line.some(([x], i) => i && (line[i - 1][0] - driveX) * (x - driveX) <= 0))
    .sort((a, b) => distance(a) - distance(b))[0]
  function distance(line: V2[]) {
    return Math.min(...line.slice(1).map((b, i) => segmentDistance(station[0], station[1] - 3, line[i], b)))
  }
  const curb = (x: number) => {
    let nearest = Infinity
    let result = roadZ - 2.9
    for (let i = 1; edge && i < edge.length; i++) {
      const [ax, az] = edge[i - 1], [bx, bz] = edge[i]
      if (Math.abs(bx - ax) < 0.01) continue
      const t = clamp((x - ax) / (bx - ax), 0, 1)
      const z = lerp(az, bz, t)
      const gap = Math.abs(x - lerp(ax, bx, t)) * 8 + Math.abs(z - (roadZ - 2.9))
      if (gap < nearest) { nearest = gap; result = z }
    }
    return result
  }
  const back = (x: number) => curb(x) - curbWidth - sidewalkWidth
  const driveEnd = curb(driveX) + 0.035
  return { curb, back, driveX, driveTop, driveEnd }
}

export type Frontage = ReturnType<typeof parcelFrontage>

/** Derived from the authored drive/door and the surveyed frontage, in the house's local frame. */
export function parcelArrival(site: SiteSpec, frontage: Frontage, boundary: V2[]) {
  const drive = site.paths?.find(({ id }) => id === 'drive')
  const walk = site.paths?.find(({ id }) => id === 'walk')
  const [entryX, entryStart] = walk?.pts[0] ?? [0, 0]
  const [left, right] = [Math.min(...boundary.map(([x]) => x)), Math.max(...boundary.map(([x]) => x))]
  const { driveX, driveTop, driveEnd, back } = frontage
  const driveway = drive && { ...drive, pts: [[driveX, drive.pts[0][1] - 0.16], [driveX, driveTop], [driveX, driveEnd]] as V2[] }
  const entry = walk && entryStart + 0.3 < back(entryX) ? { ...walk,
    pts: [[entryX, entryStart - 0.07], [entryX, back(entryX) + 0.06]] as V2[],
  } : undefined
  const garageHalf = drive ? drive.width / 2 : 0
  const planter = (id: string, lx: number, rx: number, depth: number): PlantBed => {
    const start = (x: number) => back(x) - 0.10
    return {
      id, ground: 'gravel', density: 0, plants: [],
      poly: [[lx, start(lx)], [lx + 0.32, start(lx) - depth * 0.80], [rx - 0.40, start(rx) - depth],
        [rx, start(rx) - 0.36], [rx - 0.25, start(rx)]],
    }
  }
  const frontBeds = [
    planter('verge-west', left - 0.55, driveX - garageHalf - 0.32, 1.5),
    planter('verge-entry', driveX + garageHalf + 0.42, entryX - 0.86, 1.75),
    planter('verge-east', entryX + 1.15, right + 0.25, 1.55),
  ].filter(({ poly }) => poly[3][0] - poly[0][0] > 1.05)
  const verge: V2[] = [[left - 1.0, entryStart - 0.62], [right + 0.8, entryStart - 0.62],
    [right + 0.8, back(right + 0.8)], [left - 1.0, back(left - 1.0)]]
  return { paths: [driveway, entry].filter((path): path is PathSpec => !!path), frontBeds, verge, left, right }
}

type Arrival = Omit<ReturnType<typeof parcelArrival>, 'verge'>
type Position = [number, number, number]

/** One vertex-coloured draw per surface family, with hard normals on risers and roof planes. */
class ContextSurface {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []

  triangle(a: Position, b: Position, c: Position, color: THREE.Color) {
    const vertical = Math.abs((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) < 0.00001
    const useX = Math.abs(b[0] - a[0]) + Math.abs(c[0] - a[0]) > Math.abs(b[2] - a[2]) + Math.abs(c[2] - a[2])
    for (const [x, y, z] of [a, b, c]) {
      this.positions.push(x, y, z)
      this.colors.push(color.r, color.g, color.b)
      this.uvs.push(vertical && !useX ? z : x, vertical ? y : -z)
    }
  }

  quad(a: Position, b: Position, c: Position, d: Position, color: THREE.Color) {
    this.triangle(a, b, c, color)
    this.triangle(a, c, d, color)
  }

  mesh(name: string, material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.receiveShadow = true
    mesh.userData.pathMaterial = material
    return mesh
  }
}

function* streetSurface(roads: Street[], height: GroundFn, compact: boolean) {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], index: number[] = []
  const dark = new THREE.Color('#37393b'), light = new THREE.Color('#444748')
  const tint = new THREE.Color()
  const across = 4
  for (const { points, width } of roads) {
    yield
    const [left, right] = pathSides(points, width / 2)
    let previous = -1
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      if (Math.min(a[0], b[0]) > 145 || Math.max(a[0], b[0]) < -145 ||
        Math.min(a[1], b[1]) > 145 || Math.max(a[1], b[1]) < -145) {
        previous = -1
        continue
      }
      const rows = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (compact ? 1.35 : 0.95)))
      for (let j = previous < 0 ? 0 : 1; j <= rows; j++) {
        const row = positions.length / 3
        const l = interpolate(left[i - 1], left[i], j / rows), r = interpolate(right[i - 1], right[i], j / rows)
        for (let k = 0; k <= across; k++) {
          const u = k / across
          const [x, z] = interpolate(l, r, u)
          positions.push(x, height(x, z) + roadLift + Math.sin(u * Math.PI) * 0.022, z)
          uvs.push(x, -z)
          tint.copy(dark).lerp(light, 0.5 + 0.5 * Math.sin(x * 0.39 + z * 0.17))
          colors.push(tint.r, tint.g, tint.b)
          if (!k || previous < 0) continue
          const a = previous + k - 1, b = row + k - 1
          index.push(a, b, a + 1, a + 1, b, b + 1)
        }
        previous = row
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const material = roadAsphalt(true)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Asphalt on the surveyed street'
  mesh.receiveShadow = true
  mesh.userData.pathMaterial = material
  return mesh
}

function sidewalk(surface: ContextSurface, frontage: Frontage, arrival: Arrival, height: GroundFn) {
  const { curb, driveX } = frontage
  const drive = arrival.paths.find(({ id }) => id === 'drive')
  const half = (drive?.width ?? 0) / 2
  const ramp = half + 0.31
  const pavement = new THREE.Color('#ddd5c9'), apron = new THREE.Color('#c9c1b1')
  const riser = new THREE.Color('#aaa394'), joint = new THREE.Color('#8c8273')
  const start = arrival.left - 8, end = arrival.right + 8
  const stations = [start, end, driveX - ramp - 0.46, driveX - ramp, driveX + ramp, driveX + ramp + 0.46]
  for (let x = start + 1.45; x < end; x += 1.45) stations.push(x - 0.012, x + 0.012)
  stations.sort((a, b) => a - b)
  const profile = (x: number): Position[] => {
    const z = curb(x)
    const rise = lerp(roadLift + 0.006, sidewalkLift, smoothstep(Math.abs(x - driveX), ramp, ramp + 0.46))
    const a = z - curbWidth, b = a - sidewalkWidth
    return [[x, height(x, z) + roadLift - 0.01, z],
      [x, height(x, z) + rise, z - 0.014],
      [x, height(x, a) + rise, a],
      [x, height(x, b) + rise - 0.024, b],
      [x, height(x, b) - 0.08, b]]
  }
  let previous = profile(stations[0])
  for (let i = 1; i < stations.length; i++) {
    const next = profile(stations[i])
    const x = (stations[i] + stations[i - 1]) / 2
    const tint = stations[i] - stations[i - 1] < 0.037 ? joint : Math.abs(x - driveX) < ramp ? apron : pavement
    for (let j = 0; j < next.length - 1; j++) {
      surface.quad(previous[j], previous[j + 1], next[j + 1], next[j], j === 0 || j === 3 ? riser : tint)
    }
    previous = next
  }
}

function retaining(surface: ContextSurface, pad: V2[], height: GroundFn) {
  const face = new THREE.Color('#c5baaa'), cap = new THREE.Color('#ddd4c2'), seam = new THREE.Color('#a29988')
  for (const [a, b] of [[pad[0], pad[1]], [pad[1], pad[2]], [pad[3], pad[0]]]) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz)
    const nx = dz / length, nz = -dx / length
    const modules = Math.ceil(length / 1.18)
    for (let i = 0; i < modules; i++) {
      const start = interpolate(a, b, i / modules), end = interpolate(a, b, (i + 1) / modules)
      const gradeAt = ([x, z]: V2) => height(x + nx * 1.1, z + nz * 1.1)
      const grade = (gradeAt(start) + gradeAt(end)) / 2
      if (Math.abs(grade) < 0.27) continue
      const top = Math.round((Math.max(0, grade) + 0.16) * 6) / 6
      const bottom = Math.min(-0.22, gradeAt(start) - 0.23, gradeAt(end) - 0.23)
      const p = ([x, z]: V2, o: number, y: number): Position => [x + nx * o, y, z + nz * o]
      const a0 = p(start, 0.36, bottom), a1 = p(start, 0.36, top - 0.09), a2 = p(start, 0.31, top)
      const a3 = p(start, 0.68, top), a4 = p(start, 0.63, top - 0.09), a5 = p(start, 0.63, bottom)
      const b0 = p(end, 0.36, bottom), b1 = p(end, 0.36, top - 0.09), b2 = p(end, 0.31, top)
      const b3 = p(end, 0.68, top), b4 = p(end, 0.63, top - 0.09), b5 = p(end, 0.63, bottom)
      surface.quad(a0, a1, b1, b0, face)
      surface.quad(a1, a2, b2, b1, cap)
      surface.quad(a2, a3, b3, b2, cap)
      surface.quad(a3, a4, b4, b3, cap)
      surface.quad(a4, a5, b5, b4, face)
      surface.quad(a0, a5, a4, a1, seam)
      surface.quad(a1, a4, a3, a2, cap)
      surface.quad(b0, b1, b4, b5, seam)
      surface.quad(b1, b2, b3, b4, cap)
    }
  }
}

function roofHalf(points: V2[], across: (p: V2) => number, side: number) {
  const part: V2[] = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    const u = across(a) * side, v = across(b) * side
    if (u >= 0) part.push(a)
    if (u * v < 0) part.push(interpolate(a, b, u / (u - v)))
  }
  return part
}

function* houses(buildings: Outline[], height: GroundFn, compact: boolean) {
  const surface = new ContextSurface()
  const facades = ['#c3b9a7', '#d2ccbe', '#a79d87', '#cbc3ae'].map((c) => new THREE.Color(c))
  const roofs = ['#625a51', '#777166', '#876957', '#777977'].map((c) => new THREE.Color(c))
  const window = new THREE.Color('#424c50'), lightGlass = new THREE.Color('#657373')
  const trim = new THREE.Color('#b4ada0'), fascia = new THREE.Color()
  for (const [i, building] of buildings.entries()) {
    if (i % 8 === 0) yield
    const { points } = building
    const centre = points.reduce(([x, z], p) => [x + p[0] / points.length, z + p[1] / points.length], [0, 0])
    if (compact && Math.hypot(centre[0], centre[1]) > 105) continue
    const outline = signedArea(points) < 0 ? points.slice().reverse() : points
    const base = Math.max(...outline.map(([x, z]) => height(x, z)))
    const walls = outline.map((a, j) => {
      const b = outline[(j + 1) % outline.length]
      return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) }
    })
    const long = walls.reduce((a, b) => a.length > b.length ? a : b)
    if (long.length < 0.1) continue
    const nx = (long.b[1] - long.a[1]) / long.length, nz = (long.a[0] - long.b[0]) / long.length
    const offsets = outline.map(([x, z]) => x * nx + z * nz)
    const mid = (Math.min(...offsets) + Math.max(...offsets)) * 0.5
    const span = Math.max(...offsets) - mid
    const pitch = i % 4 === 1 ? 0 : Math.min(1.4, span * 0.29, building.height * 0.24)
    const eave = base + building.height - pitch
    const across = ([x, z]: V2) => x * nx + z * nz - mid
    const top = (p: V2) => eave + pitch * (1 - Math.abs(across(p)) / Math.max(span, 0.1))
    const p = ([x, z]: V2, y: number): Position => [x, y, z]
    const facade = facades[i % facades.length], roofing = roofs[(i * 7) % roofs.length]
    fascia.copy(roofing).multiplyScalar(0.72)
    for (const tri of THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      const original = tri.map((j) => outline[j])
      const halves = pitch ? [roofHalf(original, across, 1), roofHalf(original, across, -1)] : [original]
      for (const half of halves) for (let j = 1; j < half.length - 1; j++) {
        surface.triangle(p(half[0], top(half[0])), p(half[j + 1], top(half[j + 1])), p(half[j], top(half[j])), roofing)
      }
    }
    for (const { a, b, length } of walls) {
      if (length < 0.03) continue
      const divisions = Math.max(1, Math.ceil(length / (compact ? 3.1 : 2.4)))
      const ticks = Array.from({ length: divisions + 1 }, (_, j) => j / divisions)
      const u = across(a), v = across(b)
      if (pitch && u * v < 0) ticks.push(u / (u - v))
      ticks.sort((a, b) => a - b)
      for (let j = 1; j < ticks.length; j++) {
        const l = interpolate(a, b, ticks[j - 1]), r = interpolate(a, b, ticks[j])
        const ly = top(l), ry = top(r)
        surface.quad(p(l, height(...l) - 0.55), p(l, ly - 0.16), p(r, ry - 0.16), p(r, height(...r) - 0.55), facade)
        surface.quad(p(l, ly - 0.16), p(l, ly), p(r, ry), p(r, ry - 0.16), fascia)
      }
      if (length < 2.1 || Math.hypot(...centre) > (compact ? 52 : 82)) continue
      const floors = building.height > 5.4 ? 2 : 1
      const panels = Math.max(1, Math.floor(length / 2.5))
      const ox = (b[1] - a[1]) * 0.014 / length, oz = (a[0] - b[0]) * 0.014 / length
      const band = (l: number, r: number, low: number, high: number, c: THREE.Color, offset: number) => {
        const [lx, lz] = interpolate(a, b, l), [rx, rz] = interpolate(a, b, r)
        surface.quad([lx + ox * offset, low, lz + oz * offset], [lx + ox * offset, high, lz + oz * offset],
          [rx + ox * offset, high, rz + oz * offset], [rx + ox * offset, low, rz + oz * offset], c)
      }
      for (let floor = 0; floor < floors; floor++) {
        const y = eave - 0.54 - floor * 2.36
        for (let panel = 0; panel < panels; panel++) {
          const l = (panel + 0.17) / panels, r = (panel + 0.83) / panels, inset = 0.065 / length
          band(l, r, y - 0.94, y + 0.045, trim, 1)
          band(l + inset, r - inset, y - 0.84, y - 0.012, (i + panel) % 4 ? window : lightGlass, 2)
        }
      }
    }
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide })
  const mesh = surface.mesh('Neighbour roofs, façades and window bands', material)
  mesh.castShadow = true
  return mesh
}

interface FarCanopy { trees: Canopy[]; ground: GroundFn }

function planting(arrival: Arrival, frontage: Frontage, buildings: Outline[], height: GroundFn, compact: boolean, far?: FarCanopy) {
  const random = mulberry(90529)
  const group: THREE.Mesh[] = []
  const transform = new THREE.Object3D()
  const place = (x: number, z: number, scale: number) => ({
    x, z, y: height(x, z) - 0.015, rot: random() * 2 * Math.PI, scale,
  })
  const agaves: ReturnType<typeof place>[] = [], grasses: ReturnType<typeof place>[] = []
  const rosemary: ReturnType<typeof place>[] = []
  const olives: (ReturnType<typeof place> & { surveyed?: SurveyedTree })[] = []
  for (const { poly } of arrival.frontBeds) {
    const lx = poly[0][0], rx = poly[3][0]
    const pockets = Math.max(1, Math.round((rx - lx) / 0.73))
    for (let i = 0; i < pockets; i++) {
      const x = lerp(lx + 0.4, rx - 0.42, (i + 0.5) / pockets) + (random() - 0.5) * 0.19
      const z = frontage.back(x) - 0.55 - random() * 0.53
      if (!pointInPoly(x, z, poly)) continue
      if (i % 5 === 1 || pockets === 1) agaves.push(place(x, z, 0.68 + random() * 0.38))
      else if (i % 3 === 0) rosemary.push(place(x, z, 1.05 + random() * 0.18))
      else grasses.push(place(x, z, 0.64 + random() * 0.32))
    }
  }
  for (const x of [arrival.left - 2.6, arrival.right + 2.6]) {
    const z = frontage.back(x) - 0.63
    olives.push(place(x, z, 0.73 + random() * 0.15))
    for (const side of [-1, 1]) grasses.push(place(x + side * 0.52, z + 0.23, 0.69))
  }
  const padCentre = (arrival.left + arrival.right) / 2
  const neighbours = buildings.map(({ points }) => {
    const x = points.reduce((sum, p) => sum + p[0], 0) / points.length
    const z = points.reduce((sum, p) => sum + p[1], 0) / points.length
    return { points, x, z, distance: Math.hypot(x - padCentre, z) }
  }).filter(({ distance }) => distance < 52).sort((a, b) => a.distance - b.distance)
  for (const { points, x, z } of neighbours.slice(0, compact ? 4 : 7)) {
    const side = z < frontage.curb(x) ? 1 : -1
    const edge = side > 0 ? Math.max(...points.map((p) => p[1])) : Math.min(...points.map((p) => p[1]))
    const garden = edge + side * 1.75
    if (Math.abs(garden - frontage.curb(x)) < 2.65 || (x > arrival.left && x < arrival.right && side > 0)) continue
    for (const offset of [-1.05, 0.22, 1.35]) rosemary.push(place(x + offset, garden + random() * 0.35, 0.81 + random() * 0.4))
    if (!compact && olives.length < 4) olives.push(place(x + 2.1, garden, 0.62 + random() * 0.28))
  }

  const clump = makeGrassClump(379, { blades: compact ? 24 : 37, plumes: compact ? 5 : 8 })
  const agave = procVariants('agave', compact ? 'far' : 'mobile')[0][0].geometry.clone()
  const shrub = procVariants('rosemary', 'far')[0][0]
  for (const [name, geometry, placements, texture] of [
    ['Feather grasses', clump, grasses, undefined],
    ['Blue agaves', agave, agaves, undefined],
    ['Rosemary and neighbour gardens', shrub.geometry.clone(), rosemary, shrub.texture],
  ] as const) {
    const mesh = new THREE.InstancedMesh(geometry, procMaterial(texture, false), placements.length)
    placements.forEach((p, i) => {
      transform.position.set(p.x, p.y, p.z)
      transform.rotation.y = p.rot
      transform.scale.setScalar(p.scale)
      transform.updateMatrix()
      mesh.setMatrixAt(i, transform.matrix)
    })
    mesh.name = name
    mesh.receiveShadow = true
    group.push(mesh)
  }
  if (far?.trees.length) {
    const count = compact ? 3 : 5
    for (let i = 0; i < Math.min(count, far.trees.length); i++) {
      const { x, z, height, radius } = far.trees[Math.floor(i * far.trees.length / count)]
      olives.push({ ...place(x, z, 1), y: far.ground(x, z) - 0.16, surveyed: { height, radius } })
    }
  }
  const trees = instanceSpecimenTrees('olive', olives, compact ? 'forest' : 'mobile', false, random, undefined, true)
  for (const child of trees.children) {
    const mesh = child as THREE.InstancedMesh
    // Context trees share the specimen cache and stay out of the home's shadow passes.
    mesh.castShadow = false
    group.push(mesh)
  }
  return group
}

export function* buildParcelContext(roads: Street[], buildings: Outline[], pad: V2[], frontage: Frontage,
  arrival: Arrival, height: GroundFn, lib: MaterialLibrary, compact: boolean, far?: FarCanopy) {
  yield
  const road = yield* streetSurface(roads, height, compact)
  yield
  const hardscape = new ContextSurface()
  sidewalk(hardscape, frontage, arrival, height)
  retaining(hardscape, pad, height)
  const concrete = lib.m.concrete.clone()
  concrete.vertexColors = true
  concrete.color.setScalar(1)
  concrete.side = THREE.DoubleSide
  const paving = hardscape.mesh('Concrete curb, sidewalk and capped retaining walls', concrete)
  const neighbourhood = yield* houses(buildings, height, compact)
  yield
  return [road, paving, neighbourhood, ...planting(arrival, frontage, buildings, height, compact, far)]
}
