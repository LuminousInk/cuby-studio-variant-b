import * as THREE from 'three'
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh'
import type { FurnitureItem } from '../model/spec'
import type { LevelSpec } from '../model/spec'
import { doorSwing, faceRect, openingZones, overlap, rect, walls } from '../model/lint'
import { pointInPoly } from '../builder/geo'
import type { FurnMats } from './kit'
import { pillow, clothShell } from './cloth'
import { cushion, mergeByMaterial, metreUV, num, str, tinted } from './kit'
import { localPoint, worldPoint } from './snap'
import { stagingProp } from './stagingProps'
import type { LoadProp, Prop, Size } from './stagingProps'

export interface StageEntry {
  item: FurnitureItem
  object: THREE.Object3D
  bounds: THREE.Box3
  room: string | undefined
  level: string
  floor: number
}

type Point = [x: number, z: number]
interface Footprint { x: number; z: number; w: number; d: number }

const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
const supportRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
supportRay.firstHitOnly = true
function topAt(object: THREE.Object3D, x: number, z: number, from: number, material?: THREE.Material): number | undefined {
  ray.ray.origin.set(x, from, z)
  const hit = ray.intersectObject(object)[0]
  if (hit && (!material || (hit.object instanceof THREE.Mesh && hit.object.material === material))) return hit.point.y
}

/** Sample the original first hit, including fixtures that would obstruct a prop. */
function topSampler(object: THREE.Object3D) {
  const parts: { mesh: THREE.Mesh; box: THREE.Box3; accelerate: boolean }[] = []
  object.updateMatrixWorld(true)
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    const { geometry } = child
    const position = geometry.getAttribute('position')
    if (!position?.count) return
    const accelerate = !(child instanceof THREE.SkinnedMesh || child instanceof THREE.InstancedMesh || child.morphTargetInfluences?.length)
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (accelerate && !geometry.boundsTree && (geometry.index?.count ?? position.count) >= 512 * 3) {
      computeBoundsTree.call(geometry, { indirect: true })
    }
    const box = accelerate ? geometry.boundingBox!.clone().applyMatrix4(child.matrixWorld) : new THREE.Box3().setFromObject(child)
    parts.push({ mesh: child, box, accelerate })
  })
  const hits: THREE.Intersection[] = []
  return (x: number, z: number, from: number, material?: THREE.Material): number | undefined => {
    supportRay.ray.origin.set(x, from, z)
    hits.length = 0
    for (const { mesh, box, accelerate } of parts) {
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z || from < box.min.y) continue
      if (!mesh.layers.test(supportRay.layers)) continue
      if (accelerate) acceleratedRaycast.call(mesh, supportRay, hits)
      else mesh.raycast(supportRay, hits)
    }
    let nearest: THREE.Intersection | undefined
    for (const hit of hits) if (!nearest || hit.distance < nearest.distance) nearest = hit
    if (nearest && (!material || (nearest.object as THREE.Mesh).material === material)) return nearest.point.y
  }
}

const overlaps = (a: Footprint, b: Footprint) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 0.012 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + 0.012

/** Place full prop footprints on the rendered support, clear of openings, fixtures and existing props. */
async function dressSurface(entry: StageEntry, entries: StageEntry[], m: FurnMats, load: LoadProp, coffeeStyle: number,
  tonalAccessories: boolean): Promise<void> {
  const { item, object, bounds, floor, level } = entry
  const p = item.p ?? {}
  if (p.undressed) return
  const size = bounds.getSize(new THREE.Vector3())
  const occupied: Footprint[] = []
  const children: THREE.Object3D[] = []
  const h = item.type === 'island' || item.type === 'kitchenRun' ? 0.91
    : item.type === 'vanity' ? 0.86
      : item.type === 'desk' || item.type === 'diningSet' ? num(p, 'h', 0.75) : bounds.max.y
  const surfaceY = (typeof item.y === 'number' ? item.y : floor) + h
  const counter = item.type === 'island' || item.type === 'kitchenRun' || item.type === 'vanity' ? m.counter : undefined
  let sample: ReturnType<typeof topSampler> | undefined

  for (const other of entries) {
    const { item: q, bounds: b } = other
    if (other === entry || other.level !== level || typeof q.y !== 'number' || Math.abs(q.y - surfaceY) > 0.09) continue
    const [x, z] = localPoint(item, q.x, q.z)
    if (x < bounds.min.x - 0.03 || x > bounds.max.x + 0.03 || z < bounds.min.z - 0.03 || z > bounds.max.z + 0.03) continue
    const a = THREE.MathUtils.degToRad((q.rot ?? 0) - (item.rot ?? 0))
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z
    occupied.push({ x, z, w: w * c + d * s, d: w * s + d * c })
  }

  async function put(prop: Prop, dims: Size, candidates: Point[], angle = 0, tone?: string): Promise<THREE.Object3D | undefined> {
    const [w, ht, d] = dims
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
    const width = w * c + d * s, depth = w * s + d * c
    for (const [x, z] of candidates) {
      const area = { x, z, w: width, d: depth }
      if (occupied.some((a) => overlaps(a, area))) continue
      // The full base stays on the surface. A ray from above each sample also rejects intervening fixtures.
      const top = sample ??= topSampler(object)
      const heights = [-0.48, 0, 0.48].flatMap((dx) => [-0.48, 0, 0.48].map((dz) =>
        top(x + dx * width, z + dz * depth, h + ht + 0.015, counter)))
      if (heights.some((y) => y === undefined || Math.abs(y - h) > 0.0035)) continue
      const y = Math.max(...heights as number[])
      const model = await stagingProp(prop, dims, m, load, tone)
      model.position.set(x, y, z)
      model.rotation.y = angle
      // A little soft occlusion remains visible even in the low tier without screen-space AO.
      model.userData.tabletopContact = dims
      occupied.push(area)
      children.push(model)
      return model
    }
  }

  async function stackBooks(w: number, d: number, candidates: Point[], count = 2): Promise<void> {
    const book = await put('book', [w, 0.028, d], candidates, -0.1)
    if (!book || count === 1) return
    const second = await stagingProp('book', [w * 0.88, 0.024, d * 0.9], m, load)
    second.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material.name === 'book_encyclopedia_set_01_cover') node.material = tinted(m.linen, '#c4ad91')
    })
    second.position.set(-0.008, 0.028, 0.006)
    second.rotation.y = 0.18
    book.add(second)
  }

  async function lemons(candidates: Point[], diameter: number, tone?: string, orange = false): Promise<void> {
    const bowl = await put('bowl', [diameter, 0.075, diameter], candidates, 0, tone)
    if (!bowl) return
    // Work at bowl-local coordinates and sample the actual scanned interior.
    const surface = new THREE.Group().add(...[...bowl.children])
    surface.updateMatrixWorld(true)
    const count = diameter < 0.27 ? 4 : 5
    const fruit = await Promise.all(Array.from({ length: count }, async (_, i) => {
      const a = i * Math.PI * 2 / count
      const x = Math.cos(a) * diameter * 0.235, z = Math.sin(a) * diameter * 0.235
      const lemon = await stagingProp('lemon', orange ? [0.067, 0.063, 0.067] : [0.068, 0.058, 0.054], m, load, orange ? '#d8822d' : undefined)
      lemon.rotation.y = -a + 0.25 * i
      lemon.position.set(x, topAt(surface, x, z, 0.08) ?? 0.035, z)
      return lemon
    }))
    bowl.add(surface, ...fruit)
  }

  switch (item.type) {
    case 'coffeeTable': {
      const compact = size.x < 0.9
      const x = size.x * (compact ? 0.19 : 0.23)
      const positions: Point[] = [[x, -0.05], [x * 0.8, 0], [0, 0]]
      if (coffeeStyle === 0) {
        const trayHeight = compact ? 0.025 : 0.029
        const tray = await put('tray', [compact ? 0.22 : 0.35, trayHeight, compact ? 0.17 : 0.23], positions)
        if (tray) {
          const candle = await stagingProp('candle', [0.078, 0.082, 0.078], m, load)
          candle.position.set(0.03, trayHeight * 0.52, 0)
          tray.add(candle)
        }
      } else if (coffeeStyle === 1) {
        await put('bowl', [0.21, 0.068, 0.21], positions)
      } else if (coffeeStyle === 2) {
        await put('branchVase', [0.15, compact ? 0.27 : 0.36, 0.15], positions, 0.28)
      }
      await stackBooks(compact ? 0.21 : 0.29, compact ? 0.15 : 0.21,
        [[-x, 0.06], [-x, 0], [-x * 0.8, 0], [0, 0]], coffeeStyle === 1 ? 1 : 2)
      break
    }
    case 'diningSet':
    case 'diningTable':
      const vessel = p.curated && entries.some((other) => other.item.id === 'dining-vessel' && other.room === entry.room)
      if (!vessel) await put('vase', [0.155, 0.29, 0.155], [[0, 0]])
      await put('bowl', [0.23, 0.054, 0.23], [[0.27, 0.04], [-0.27, 0], [0, 0]])
      break
    case 'island': {
      const x = size.x * 0.27
      const positions: Point[] = [[x, 0.04], [-x, 0.05], [0, 0.15]]
      if (p.dressed) {
        const bowl = typeof p.bowl === 'string' ? p.bowl : undefined
        if (p.fruit) await lemons(positions, 0.32, bowl, p.fruit === 'orange')
        else await put('bowl', [0.28, 0.064, 0.28], positions, 0, bowl)
        if (typeof p.kettle === 'string') {
          await put('kettle', [0.25, 0.235, 0.19], [[-x, -0.035], [0, 0.13]], -0.18, p.kettle)
          await put('branchVase', [0.11, 0.30, 0.11], [[-x + 0.34, 0.04]], 0.20, bowl)
        } else if (!tonalAccessories) {
          await put('board', [0.32, 0.021, 0.20], [[-x, -0.07], [0, 0.14]], 0.12)
        }
        break
      }
      if (tonalAccessories) await put('bowl', [0.27, 0.055, 0.27], positions)
      else await lemons(positions, 0.32)
      await put('board', [0.34, 0.021, 0.23], [[-x, -0.13], [-x, 0.12], [0, 0.14]], 0.12)
      await put('kettle', [0.23, 0.24, 0.18], [[-x + 0.36, -0.11], [-x, 0.24], [0, -0.18]], -0.18)
      break
    }
    case 'kitchenRun': {
      // Leave clear prep space on wall runs when the kitchen already has a styled island.
      if (entries.some((q) => q.item.type === 'island' && q.level === level && Math.hypot(q.item.x - item.x, q.item.z - item.z) < 3.3)) break
      const stations: Point[] = [0.35, -0.35, 0.19, -0.19, 0.05, -0.05, -0.4, -0.28].flatMap((x) => [0.09, -0.13, 0.215].map((z): Point => [x * size.x, z]))
      await put('board', [0.26, 0.019, 0.16], stations, -0.08)
      await put('kettle', [0.21, 0.22, 0.14], stations)
      if (!tonalAccessories) await lemons(stations, 0.23)
      break
    }
    case 'vanity': {
      const x = num(p, 'len', 1.2) / 2
      if (p.listing) {
        await put('plant', [0.069, 0.21, 0.069], [[-x + 0.042, 0.012], [x - 0.042, 0.012]])
        await put('tray', [0.065, 0.018, 0.10], [[x - 0.04, -0.035], [-x + 0.04, -0.035]])
        break
      }
      await put(tonalAccessories ? 'vase' : 'plant', [0.104, 0.19, 0.104],
        [[x - 0.066, -0.035], [-x + 0.066, -0.035], [0, -0.145], [x - 0.066, -0.13]])
      const width = Math.min(0.37, x * 1.18)
      const basket = await stagingProp('basket', [width, 0.13, 0.27], m, load)
      const towels = await stagingProp('towels', [width * 0.73, 0.17, 0.17], m, load)
      basket.updateMatrixWorld(true)
      towels.position.y = topAt(basket, 0, 0, 0.125) ?? 0.018
      basket.add(towels)
      basket.position.set(-x * 0.22, floor - (typeof item.y === 'number' ? item.y : floor), 0.035)
      children.push(basket)
      break
    }
    case 'sideTable':
      await stackBooks(0.20, 0.145, [[0, 0]], 1)
      break
    case 'sideboard':
    case 'consoleTable': {
      const x = size.x * 0.27
      await put('tray', [0.25, 0.026, 0.155], [[x, 0], [0, 0]])
      await put('vase', [0.12, 0.25, 0.12], [[-x, 0], [0, 0]])
      break
    }
    case 'nightstand':
      await stackBooks(Math.min(0.2, size.x * 0.58), 0.105, [[0, size.z * 0.29], [-size.x * 0.16, size.z * 0.29], [0, size.z * 0.22]], size.x < 0.38 ? 1 : 2)
      break
    case 'desk':
      // The desk generator includes a black task light on the left rear corner.
      await stackBooks(0.25, 0.19, [[size.x * 0.27, -0.055], [0, 0.045]])
      break
  }
  if (children.length) object.add(...children)
}

const throwMaterials = new WeakMap<THREE.Material, THREE.Material>()
function dressSofa({ item, object, bounds }: StageEntry, m: FurnMats): void {
  // The imported upholstery already includes its own fitted cushions.
  if (item.p?.noThrow || (object.userData.asset && !item.p?.stageThrow)) return
  const { min, max } = bounds, w = max.x - min.x, d = max.z - min.z
  // Fit a folded throw to the actual seat, then drape it over the rounded front edge.
  const centre = w * 0.17, width = Math.min(0.45, w * 0.23)
  const start = min.z + d * 0.65
  const cloth = new THREE.PlaneGeometry(1, 1, 12, 20)
  const pos = cloth.getAttribute('position')
  const overhang = 0.15
  const sample = topSampler(object)
  const from = max.y + 0.02
  for (let ix = 0; ix <= 12; ix++) {
    const x = centre + (ix / 12 - 0.5) * width
    const flatY = sample(x, start, from)
    let edge = start
    let edgeY = flatY
    for (let z = start + d / 90; flatY !== undefined && z <= max.z; z += d / 90) {
      const y = sample(x, z, from)
      if (y === undefined) break
      edge = z
      edgeY = y
    }
    if (flatY === undefined || edge < start + 0.09) {
      cloth.dispose()
      return
    }
    for (let iz = 0; iz <= 20; iz++) {
      const u = iz / 20, fold = 0.009 * (1 + Math.cos(ix * 0.85 + u * 2))
      const z = THREE.MathUtils.lerp(start, edge + 0.014, Math.min(1, u / 0.65))
      const surface = u === 0 ? flatY : z >= edge || u > 0.65 ? edgeY ?? flatY : sample(x, z, from) ?? flatY
      const y = surface + 0.005 + fold - (u > 0.65 ? (u - 0.65) / 0.35 * overhang : 0)
      pos.setXYZ(iz * 13 + ix, x, y, z + (u > 0.65 ? fold * 0.6 : 0))
    }
  }
  cloth.computeVertexNormals()
  const textile = tinted(m.fabricAccent, str(item.p ?? {}, 'throwTone', '#a89a82'))
  let mesh: THREE.Mesh
  if (item.p?.tailored) {
    const geo = clothShell(12, 20, (u, v) => {
      const i = Math.round(v * 20) * 13 + Math.round(u * 12)
      const roll = v > 0.65 ? Math.sin(Math.PI * Math.min(1, (v - 0.65) * 3.8)) * 0.018 : 0
      return [pos.getX(i), pos.getY(i) + 0.003 * Math.sin(u * 16 - v * 4), pos.getZ(i) + roll]
    }, 0.007)
    mesh = new THREE.Mesh(metreUV(geo), textile)
    geo.dispose()
  } else {
    let throwMaterial = throwMaterials.get(textile)
    if (!throwMaterial) {
      throwMaterial = textile.clone()
      throwMaterial.side = THREE.DoubleSide
      throwMaterials.set(textile, throwMaterial)
    }
    mesh = new THREE.Mesh(metreUV(cloth), throwMaterial)
  }
  cloth.dispose()
  mesh.name = 'staging:throw'
  object.add(mesh)
  if (object.userData.asset && item.p?.stageThrow) {
    const samplePillows = topSampler(object)
    const size = Math.min(0.37, w * 0.17)
    const z = min.z + 0.59 * d
    const seatHeight = THREE.MathUtils.lerp(min.y, max.y, 0.47)
    const pillows = [-1, 1].map((sign) => {
      const x = sign * w * 0.285
      const seat = Math.min(seatHeight, samplePillows(x, start, from) ?? seatHeight)
      if (!item.p?.tailored) return cushion(size, size, 0.14, x, seat + size * 0.42, z, m.fabricAccent, 0.3, -sign * 0.22)
      const accent = pillow(size * 1.06, size, 0.14, m.fabricAccent, sign, 0.026)
      accent.geo.rotateZ(sign * 0.12).rotateX(-0.25).translate(x, seat + size * 0.42, z)
      return accent
    })
    if (item.p?.tailored) for (const sign of [-1, 1]) {
      const rust = pillow(size * 0.81, size * 0.83, 0.12, textile, sign + 3, 0.021)
      rust.geo.rotateZ(-sign * 0.22).rotateX(-0.34).translate(sign * w * 0.22, seatHeight + size * 0.35, z + 0.092)
      pillows.push(rust)
    }
    object.add(mergeByMaterial(pillows, 'staging:accent-pillows'))
  }
}

const SURFACES = new Set(['coffeeTable', 'diningTable', 'diningSet', 'island', 'kitchenRun', 'vanity', 'nightstand', 'desk', 'sideTable', 'sideboard', 'consoleTable'])

/** Support-local dressing follows authored furniture through wall snapping, layout and editor changes. */
export async function dressRooms(entries: StageEntry[], m: FurnMats, kitchen: FurnMats, load: LoadProp,
  lamp: () => THREE.Object3D | null | Promise<THREE.Object3D | null>,
  coffeeStyle: (item: FurnitureItem) => number = () => 0, tonalAccessories = false): Promise<void> {
  const indoors = entries.filter((e) => e.room && (e.room !== 'laundry' || e.item.type !== 'kitchenRun'))
  const bedside: { stand: StageEntry; lamp: StageEntry }[] = []
  for (const e of indoors) {
    if (e.item.type !== 'nightstand') continue
    const { item, bounds, floor } = e
    const w = bounds.max.x - bounds.min.x, d = bounds.max.z - bounds.min.z
    const y = (typeof item.y === 'number' ? item.y : floor) + bounds.max.y
    const existing = entries.find((q) => {
      if (q.level !== e.level || q.item.type !== 'tableLamp' || typeof q.item.y !== 'number' || Math.abs(q.item.y - y) > 0.09) return false
      const [x, z] = localPoint(item, q.item.x, q.item.z)
      return x > bounds.min.x && x < bounds.max.x && z > bounds.min.z && z < bounds.max.z
    })
    // Centered bedside lamps leave little room for a book. Slide them rearward on the top.
    const z = -d * 0.17
    if (existing) {
      const [x0, z0] = localPoint(item, existing.item.x, existing.item.z)
      if (Math.hypot(x0, z0) > 0.065) continue
      const b = existing.bounds
      const scale = Math.min(1, w * 0.82 / (b.max.x - b.min.x), d * 0.60 / (b.max.z - b.min.z))
      existing.object.scale.multiplyScalar(scale)
      b.min.multiplyScalar(scale)
      b.max.multiplyScalar(scale)
      const [x, worldZ] = worldPoint(item, 0, z)
      existing.item.x = x
      existing.item.z = worldZ
      existing.item.y = y - b.min.y
      existing.item.rot = item.rot
    } else {
      const light = await lamp()
      if (!light) continue
      const b = new THREE.Box3().setFromObject(light)
      const size = b.getSize(new THREE.Vector3())
      const scale = Math.min(0.39 / size.y, w * 0.82 / size.x, d * 0.60 / size.z)
      light.scale.multiplyScalar(scale)
      b.min.multiplyScalar(scale)
      b.max.multiplyScalar(scale)
      light.position.set(0, bounds.max.y, z)
      light.name = 'staging:bedside-lamp'
      const [x, worldZ] = worldPoint(item, 0, z)
      bedside.push({ stand: e, lamp: { ...e, item: { ...item, type: 'tableLamp', x, y, z: worldZ }, object: light, bounds: b } })
    }
  }
  const dressed = [...entries, ...bedside.map((b) => b.lamp)]
  await Promise.all(indoors.map((e) => {
    if (e.item.type === 'sofa') return dressSofa(e, m)
    if (SURFACES.has(e.item.type)) {
      const mats = e.item.type === 'island' || e.item.type === 'kitchenRun' ? kitchen : m
      return dressSurface(e, dressed, mats, load, e.item.type === 'coffeeTable' ? coffeeStyle(e.item) : 0, tonalAccessories)
    }
  }))
  for (const { stand, lamp: light } of bedside) stand.object.add(light.object)
}

/** Slide stools into the actual knee space while preserving the authored row spacing. */
export function tuckStools(entries: StageEntry[]): void {
  const islands = entries.filter(({ item }) => item.type === 'island')
  for (const { item, level, bounds } of entries.filter(({ item }) => item.type === 'barStool')) {
    for (const island of islands) {
      if (island.level !== level) continue
      const [x, z] = localPoint(island.item, item.x, item.z)
      const { min, max } = island.bounds
      const relative = THREE.MathUtils.degToRad((item.rot ?? 0) - (island.item.rot ?? 0))
      if (Math.cos(relative) > -0.98 || z < max.z - 0.04 || z > max.z + 0.45) continue
      const halfWidth = Math.max(-bounds.min.x, bounds.max.x) + Math.abs(Math.sin(relative)) * (bounds.max.z - bounds.min.z)
      if (x - halfWidth < min.x + 0.055 || x + halfWidth > max.x - 0.055 || bounds.max.y > 0.85) continue
      const body = island.object.userData.baseFootprint
      const tuck = (body?.maxZ ?? max.z - 0.3) + 0.03 + bounds.max.z + Math.abs(Math.sin(relative)) * halfWidth
      if (z <= tuck) continue
      const [worldX, worldZ] = worldPoint(island.item, x, tuck)
      item.x = worldX
      item.z = worldZ
      break
    }
  }
}

/** Keep tall plants in their authored room and clear solid walls, furniture and door approaches. */
export function clearPlantCorners(entries: StageEntry[], levels: LevelSpec[]): void {
  for (const level of levels) {
    const items = entries.filter((entry) => entry.level === level.id)
    const plants = items.filter(({ item, room }) => item.type === 'plantPot' && item.y === undefined && room)
    if (!plants.length) continue
    const W = walls(level)
    const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id]) }))
    const roomAt = (x: number, z: number) => rooms.find(({ poly }) => pointInPoly(x, z, poly))
    const passages = openingZones(W, roomAt).flatMap((zone) => {
      if (zone.kind !== 'door' || !zone.indoor) return []
      const { X, o, side } = zone
      const sweep = doorSwing(zone)
      const half = Math.min(o.width, 0.91) / 2
      return [faceRect(X, o.at - half, o.at + half, side, 0.91, 0.015), ...(sweep ? [sweep] : [])]
    })
    const shapes = new Map(items.filter(({ item }) => item.y === undefined && !['rug', 'curtain'].includes(item.type))
      .map(({ item, bounds }) => [item, rect(item, { min: bounds.min.toArray(), max: bounds.max.toArray() })]))
    for (const { item, bounds } of plants) {
      const room = roomAt(item.x, item.z)
      if (!room) continue
      const box = { min: bounds.min.toArray(), max: bounds.max.toArray() }
      const clear = (x: number, z: number) => {
        if (!pointInPoly(x, z, room.poly)) return false
        const fp = rect({ ...item, x, z }, box)
        return W.every(({ band }) => !overlap(fp, band)) &&
          passages.every((area) => !overlap(fp, area)) &&
          [...shapes].every(([other, area]) => other === item || !overlap(fp, area))
      }
      if (clear(item.x, item.z)) continue
      let found = false
      for (let radius = 0.10; radius <= 0.81 && !found; radius += 0.10) for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8
        const x = item.x + Math.cos(angle) * radius, z = item.z + Math.sin(angle) * radius
        if (!clear(x, z)) continue
        item.x = x
        item.z = z
        shapes.set(item, rect(item, box))
        found = true
        break
      }
    }
  }
}
