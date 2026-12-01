import './domStub'
import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { buildHome } from '../builder/buildHome'
import { pointInPoly } from '../builder/geo'
import { MaterialLibrary } from '../engine/materials'
import { baseHeight, placeFurniture } from '../furniture/catalog'
import { clearWalkSpawn, fitWalkView, setWalkLensShift } from '../nav/walkSpawn'
import type { TourObstacle } from '../nav/tourPath'
import { makeGround } from './fixtures/ground'
import type { HomeSpec } from '../model/spec'
import { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } from '../model/spec'
import { normalizeSpec } from '../builder/normalize'
import { box } from './brief'

/**
 * Walk viewpoints must open on clear floor: for every walk view whose spot is inside / too close to furniture or a
 * wall, find the nearest spot (rings outward) that is inside a room of its level and ≥ 0.45 m from every floor item
 * and wall face. Returns the moves (x, z only; eye height and target stay as authored).
 */
export function viewMoves(authored: HomeSpec): { id: string; from: [number, number]; to: [number, number] }[] {
  const spec = normalizeSpec(authored)
  const moves: { id: string; from: [number, number]; to: [number, number] }[] = []
  const inPoly = (x: number, z: number, q: number[][]) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, zi] = q[i], [xj, zj] = q[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c } return c }
  for (const v of spec.views) {
    if (v.mode !== 'walk') continue
    const level = spec.levels.reduce((b, l) => (Math.abs(v.pos[1] - 1.62 - l.elevation) < Math.abs(v.pos[1] - 1.62 - b.elevation) ? l : b), spec.levels[0])
    const rooms = level.rooms.map((r) => r.poly.map((id) => level.corners[id]))
    const items = (spec.furniture ?? []).filter((it) => (it.level ?? spec.levels[0].id) === level.id && it.y !== 'ceiling' && it.type !== 'rug' && it.type !== 'art' && it.type !== 'curtain')
      .map((it) => ({ it, b: box(it.type, (it.p ?? {}) as Record<string, unknown>) })).filter((q): q is { it: typeof q.it; b: THREE.Box3 } => !!q.b)
    const clearance = (x: number, z: number): number => {
      let d = Infinity
      for (const { it, b } of items) {
        const t = ((it.rot ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), dx = x - it.x, dz = z - it.z
        const lx = dx * c - dz * s, lz = dx * s + dz * c
        d = Math.min(d, Math.hypot(Math.max(b.min.x - lx, 0, lx - b.max.x), Math.max(b.min.z - lz, 0, lz - b.max.z)))
      }
      for (const w of level.walls) {
        const a = level.corners[w.a], e = level.corners[w.b]
        const len = Math.hypot(e[0] - a[0], e[1] - a[1]); if (len < 1e-6) continue
        const ux = (e[0] - a[0]) / len, uz = (e[1] - a[1]) / len
        const sA = Math.max(0, Math.min(len, (x - a[0]) * ux + (z - a[1]) * uz))
        const t = (w.thickness ?? (w.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS)) / 2
        d = Math.min(d, Math.hypot(x - (a[0] + ux * sA), z - (a[1] + uz * sA)) - t)
      }
      return d
    }
    const [x0, , z0] = v.pos
    const room = rooms.find((poly) => inPoly(x0, z0, poly))
    if (!room) continue
    const ok = (x: number, z: number) => inPoly(x, z, room) && clearance(x, z) >= 0.45
    if (ok(x0, z0)) continue
    let found: [number, number] | null = null
    for (let r = 0.15; r <= 3 && !found; r += 0.15) for (let k = 0; k < 24 && !found; k++) {
      const a = (k / 24) * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r
      if (ok(x, z)) found = [Math.round(x * 100) / 100, Math.round(z * 100) / 100]
    }
    if (found) moves.push({ id: v.id, from: [x0, z0], to: found })
  }
  return moves
}

/** Run walk-camera composition checks against the shell and furniture at the runtime spawn pose. */
export async function walkViewFailures(spec: HomeSpec): Promise<string[]> {
  const lib = new MaterialLibrary()
  const ground = makeGround(spec.site)
  const home = buildHome(spec, lib, ground)
  const obstacles: TourObstacle[] = []
  const furniture = await placeFurniture(spec, lib, home, ground, {
    batch: false, tier: 'medium',
    onFurnitureBounds(holder, bounds) {
      holder.updateWorldMatrix(true, false)
      obstacles.push({ bounds, inverse: holder.matrixWorld.clone().invert(), baseY: holder.position.y })
    },
  })
  // Node doesn't decode streamed glTF views. Use their authored collision boxes for spawn clearance.
  for (const item of spec.furniture ?? []) {
    if (!item.type.startsWith('model:') || furniture.getObjectByName(`item:${item.id}`)) continue
    const bounds = box(item.type, item.p ?? {})
    if (!bounds) continue
    const baseY = typeof item.y === 'number' ? item.y : baseHeight(spec, home, ground, item.x, item.z, item.level)
    const matrix = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(item.rot ?? 0))
    matrix.setPosition(item.x, baseY, item.z)
    obstacles.push({ bounds, inverse: matrix.invert(), baseY })
  }
  home.root.updateMatrixWorld(true)
  furniture.updateMatrixWorld(true)
  const subjects: Record<string, Record<string, string>> = {
    'woodland-modern': { great: 'window-nook-art', kitchen: 'krun' },
    aspen: { kitchen: 'krun' },
    'la-rebuild': { kitchen: 'kitchen-run', master: 'primary-bed', bedroom: 'guest-bed', bath: 'shower', vanity: 'vanity', closet: 'closet-storage', garage: 'shelves' },
    'desert-694': { living: 'sofa', kitchen: 'krun', bedroom: 'bed' },
    'desert-1118': { great: 'living-sofa', kitchen: 'k-run' },
  }
  const opaque: THREE.Mesh[] = []
  const shell: THREE.Mesh[] = []
  const seating = new Set((spec.furniture ?? [])
    .filter(({ type }) => ['sofa', 'armchair', 'model:lounge_chair'].includes(type))
    .map(({ id }) => `item:${id}`))
  const seats = new Map<THREE.Mesh, THREE.Object3D>()
  for (const root of [home.root, furniture]) root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || [object.material].flat().some((m) => m.transparent || m.name === 'glass')) return
    opaque.push(object)
    if (root === home.root) shell.push(object)
    for (let node = object.parent; node && node !== root; node = node.parent) {
      if (seating.has(node.name)) { seats.set(object, node); break }
    }
    if (object.geometry.attributes.position.count >= 120) {
      object.geometry.boundsTree ??= new MeshBVH(object.geometry, { indirect: true })
      object.raycast = acceleratedRaycast
    }
  })
  const ray = new THREE.Raycaster()
  ray.firstHitOnly = true
  const greatWindows: Record<string, string> = { 'woodland-modern': 'c-kitchen-win', aspen: 'gr-slider', 'desert-1118': 'gw-front' }
  const localEye = new THREE.Vector3()
  const failures: string[] = []
  for (const authored of spec.views.filter((view) => view.mode === 'walk')) {
    for (const [format, aspect] of [['phone', 390 / 664], ['desktop', spec.interiorStyles === 'la-rebuild' ? 1600 / 1000 : 1280 / 760]] as const) {
      const view = fitWalkView(authored, aspect)
      const [x, y, z] = view.pos
      const height = view.eyeHeight ?? 1.62
      const floor = y - height
      const room = home.rooms.find((r) => Math.abs(r.floorY - floor) < 0.4 && pointInPoly(x, z, r.poly))
      const feet = room?.floorY ?? floor
      const authoredEye = new THREE.Vector3(x, feet + height, z)
      const listing = spec.interiorStyles === 'la-rebuild' && view.lensShift !== undefined
      const eye = listing ? authoredEye : clearWalkSpawn(authoredEye, feet, home, obstacles)
      const camera = new THREE.PerspectiveCamera(view.fov ?? 50, aspect, 0.05, 100)
      camera.position.copy(eye)
      camera.lookAt(new THREE.Vector3(...view.target))
      setWalkLensShift(camera, view.lensShift)
      camera.updateMatrixWorld(true)
      const screen = new THREE.Vector2()
      // The narrow closet and bath detail shots frame built-ins at closer range than the room views.
      const nearDistance = spec.id === 'la-rebuild' && ['closet', 'bath', 'vanity'].includes(view.id) ? 0.55 : 1
      let nearHits = 0
      const columns = 12, rows = 16
      const bottom = format === 'phone' ? -0.56 : -1
      const mid = (bottom + 1) / 2
      const near = new Map<THREE.Object3D, number>()
      const backs = new Map<THREE.Object3D, number>()
      let lowerSamples = 0
      ray.far = Infinity
      for (let j = 0; j < rows; j++) {
        const y = THREE.MathUtils.lerp(-1, 1, (j + 0.5) / rows)
        for (let i = 0; i < columns; i++) {
          screen.set(-1 + 2 * (i + 0.5) / columns, y)
          ray.setFromCamera(screen, camera)
          const hit = ray.intersectObjects(opaque, false)[0]
          if (hit && hit.distance < nearDistance) {
            near.set(hit.object, (near.get(hit.object) ?? 0) + 1)
            if (y < 0.2) nearHits++
          }
          if (y < bottom || y >= mid) continue
          lowerSamples++
          const seat = hit && seats.get(hit.object as THREE.Mesh)
          if (seat && seat.worldToLocal(localEye.copy(eye)).z < -0.2) {
            backs.set(seat, (backs.get(seat) ?? 0) + 1)
          }
        }
      }
      const label = `${view.id} on ${format}`
      if (nearHits > columns * 0.6 * rows * 0.1) failures.push(`${label}: lower frustum blocked within ${nearDistance} m (${nearHits} rays)`)
      for (const [mesh, hits] of near) {
        if (hits / (columns * rows) > 0.12) failures.push(`${label}: ${mesh.name || mesh.parent?.name} blocks ${hits}/${columns * rows} rays within ${nearDistance} m`)
      }
      for (const [seat, hits] of backs) {
        if (hits / lowerSamples > 0.30) failures.push(`${label}: ${seat.name} back covers ${hits}/${lowerSamples} lower-frame rays`)
      }

      if (spec.id === 'la-rebuild' && view.id === 'bath') {
        const toilet = furniture.getObjectByName('item:toilet')
        if (format === 'phone' && toilet) {
          const frustum = new THREE.Frustum().setFromProjectionMatrix(
            new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
          if (frustum.intersectsBox(new THREE.Box3().setFromObject(toilet))) failures.push(`${label}: toilet enters the portrait frame`)
        }
        const vanity = furniture.getObjectByName('item:vanity')
        if (vanity) {
          const mid = new THREE.Box3().setFromObject(vanity).getCenter(new THREE.Vector3()).project(camera)
          if (Math.abs(mid.x) >= 1 || Math.abs(mid.y) >= 1) failures.push(`${label}: vanity is outside the frustum`)
        }
      }
      // The portrait bath composes the vanity and keeps the shower at the left edge.
      const id = spec.id === 'la-rebuild' && view.id === 'bath' && format === 'phone'
        ? 'vanity' : subjects[spec.id]?.[view.id]
      const subject = id && furniture.getObjectByName(`item:${id}`)
      const bounds = subject ? new THREE.Box3().setFromObject(subject) : null
      const opening = view.id === 'great'
        ? home.daylightOpenings.find(({ id }) => id === greatWindows[spec.id]) : undefined
      const focal = opening ? new THREE.Box3().setFromCenterAndSize(opening.pos,
        new THREE.Vector3(
          Math.abs(opening.inward.z) * opening.width + Math.abs(opening.inward.x) * 0.05, opening.height,
          Math.abs(opening.inward.x) * opening.width + Math.abs(opening.inward.z) * 0.05,
        )) : bounds
      if (view.id === 'great' && focal) {
        const corners = [focal.min.x, focal.max.x].flatMap((x) =>
          [focal.min.y, focal.max.y].flatMap((y) => [focal.min.z, focal.max.z].map((z) =>
            new THREE.Vector3(x, y, z).project(camera))))
        if (corners.some(({ x, y, z }) => Math.abs(x) >= 1 || y <= bottom || y >= 1 || Math.abs(z) >= 1)) {
          failures.push(`${label}: ${opening?.id ?? id} is cut by a frame edge`)
        }
        if (subject && !opening) {
          const left = Math.min(...corners.map((p) => p.x)), right = Math.max(...corners.map((p) => p.x))
          const low = Math.min(...corners.map((p) => p.y)), high = Math.max(...corners.map((p) => p.y))
          let subjectRays = 0, clippedRays = 0
          for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
            screen.set(THREE.MathUtils.lerp(left, right, (i + 0.5) / 8), THREE.MathUtils.lerp(low, high, (j + 0.5) / 8))
            ray.far = Infinity
            ray.setFromCamera(screen, camera)
            const hit = ray.intersectObject(subject, true)[0]
            if (!hit) continue
            subjectRays++
            ray.far = hit.distance - 0.02
            if (ray.intersectObjects(shell, false).length) clippedRays++
          }
          if (clippedRays > subjectRays * 0.12) failures.push(`${label}: shell obscures ${clippedRays}/${subjectRays} rays to ${id}`)
        }
      }
      if (!bounds || !subject) continue
      const center = bounds.getCenter(new THREE.Vector3())
      const projected = center.clone().project(camera)
      if (Math.max(Math.abs(projected.x), Math.abs(projected.y), Math.abs(projected.z)) >= 1) {
        failures.push(`${label}: ${id} is outside the frustum`)
        continue
      }
      ray.far = center.distanceTo(eye)
      ray.set(eye, center.clone().sub(eye).normalize())
      const unrelated = opaque.filter((mesh) => {
        for (let node: THREE.Object3D | null = mesh; node; node = node.parent) if (node === subject) return false
        return true
      })
      const obstruction = ray.intersectObjects(unrelated, false)[0]
      if (obstruction) failures.push(`${label}: ${id} is occluded by ${obstruction.object.parent?.name || obstruction.object.name}`)
    }
  }
  home.dispose()
  return failures
}
