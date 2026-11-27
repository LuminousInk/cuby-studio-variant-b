import './domStub'
import * as THREE from 'three'
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh'
import { buildHome } from '../builder/buildHome'
import { pointInPoly } from '../builder/geo'
import { MaterialLibrary } from '../engine/materials'
import { placeFurniture } from '../furniture/catalog'
import { clearWalkSpawn, walkViewFov } from '../nav/walkSpawn'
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
  home.root.updateMatrixWorld(true)
  furniture.updateMatrixWorld(true)
  const subjects: Record<string, Record<string, string>> = {
    'woodland-modern': { great: 'fire', kitchen: 'krun' },
    aspen: { great: 'fire', kitchen: 'krun' },
    'la-rebuild': { great: 'lfire', kitchen: 'krun' },
    'desert-694': { living: 'sofa', kitchen: 'krun', bedroom: 'bed' },
    'desert-1118': { great: 'living-sofa', kitchen: 'k-run' },
  }
  const opaque: THREE.Mesh[] = []
  for (const root of [home.root, furniture]) root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || [object.material].flat().some((m) => m.transparent || m.name === 'glass')) return
    opaque.push(object)
    if (object.geometry.attributes.position.count >= 120) {
      object.geometry.boundsTree ??= new MeshBVH(object.geometry, { indirect: true })
      object.raycast = acceleratedRaycast
    }
  })
  const ray = new THREE.Raycaster()
  ray.firstHitOnly = true
  const failures: string[] = []
  for (const view of spec.views.filter((view) => view.mode === 'walk')) {
    const [x, y, z] = view.pos
    const floor = y - 1.62
    const room = home.rooms.find((r) => Math.abs(r.floorY - floor) < 0.4 && pointInPoly(x, z, r.poly))
    const feet = room?.floorY ?? floor
    const eye = clearWalkSpawn(new THREE.Vector3(x, feet + 1.62, z), feet, home, obstacles)
    for (const [format, aspect] of [['phone', 390 / 664], ['desktop', 1280 / 760]] as const) {
      const camera = new THREE.PerspectiveCamera(walkViewFov(view.fov ?? 50, aspect), aspect, 0.05, 100)
      camera.position.copy(eye)
      camera.lookAt(new THREE.Vector3(...view.target))
      camera.updateMatrixWorld(true)
      const screen = new THREE.Vector2()
      let nearHits = 0
      ray.far = 1
      for (let j = 0; j < 6; j++) {
        for (let i = 0; i < 10; i++) {
          screen.set(-1 + (i + 0.5) * 0.2, -1 + (j + 0.5) * 0.2)
          ray.setFromCamera(screen, camera)
          if (ray.intersectObjects(opaque, false).length) nearHits++
        }
      }
      const label = `${view.id} on ${format}`
      if (nearHits > 6) failures.push(`${label}: ${nearHits}/60 lower-frustum rays hit geometry within 1 m`)

      const id = subjects[spec.id]?.[view.id]
      const subject = id && furniture.getObjectByName(`item:${id}`)
      if (!subject) continue
      const center = new THREE.Box3().setFromObject(subject).getCenter(new THREE.Vector3())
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
