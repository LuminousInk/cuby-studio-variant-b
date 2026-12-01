import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import type { BuiltHome } from '../builder/buildHome'
import { pointInPoly } from '../builder/geo'
import { segmentDistance } from '../landscape/groundMaterial'
import type { HomeSpec, V2, ViewSpec } from '../model/spec'
import type { TourObstacle } from '../nav/tourPath'

export interface PanoramaStation {
  id: string
  name: string
  view?: string
  room?: string
  platform?: string
}

const eyeHeight = 1.55
const architectureMaterial = new MeshBasicMaterial({ side: DoubleSide })
const bearings = Array.from({ length: 8 }, (_, i) => {
  const angle = i * Math.PI / 4
  return new Vector3(Math.cos(angle), 0, Math.sin(angle))
})
const up = new Vector3(0, 1, 0)
const down = new Vector3(0, -1, 0)

function center(poly: V2[]): V2 {
  const sum = poly.reduce(([x, z], [a, b]) => [x + a, z + b], [0, 0])
  return [sum[0] / poly.length, sum[1] / poly.length]
}

export function panoramaStation(
  station: PanoramaStation, spec: HomeSpec, home: BuiltHome, furniture: TourObstacle[],
  floorAt: (x: number, z: number, maxY: number) => number | null,
): ViewSpec {
  const label = `${spec.id}/${station.id}`
  const authored = spec.views.find(({ id }) => id === station.view)
  const platform = spec.platforms?.find(({ id }) => id === station.platform)
  const authoredFloor = authored ? authored.pos[1] - (authored.eyeHeight ?? eyeHeight) : 0
  const rooms = home.rooms.filter((room) => station.room ? room.id === station.room : authored &&
    Math.abs(room.floorY - authoredFloor) < 0.3 && pointInPoly(authored.pos[0], authored.pos[2], room.poly))
  const room = rooms.sort((a, b) => Math.abs(a.floorY - authoredFloor) - Math.abs(b.floorY - authoredFloor))[0]
  const poly = platform?.poly ?? room?.poly
  const floor = platform?.top ?? room?.floorY ?? authoredFloor
  const middle = room?.center ?? (poly && center(poly))
  const origin: V2 | undefined = authored ? [authored.pos[0], authored.pos[2]] : middle
  if (!origin || (station.platform && !platform) || (station.room && !room) ||
      (station.view && authored?.mode !== 'walk')) throw new Error(`Invalid panorama station ${label}`)

  const local = new Vector3()
  const probe = new Vector3()
  function isClear(x: number, y: number, z: number, pad: number) {
    if (home.colliders.some(({ a, b, r, y0, y1 }) =>
      y > y0 && y < y1 && segmentDistance(x, z, a, b) < r + 0.26)) return false
    probe.set(x, y, z)
    return !furniture.some(({ inverse, bounds: { min, max }, baseY }) => {
      if (baseY + max.y < y - 1.1 || baseY + min.y > y + 0.16) return false
      local.copy(probe).applyMatrix4(inverse)
      return local.x > min.x - pad && local.x < max.x + pad && local.z > min.z - pad && local.z < max.z + pad
    })
  }

  // Check the actual shell too. Millwork and railings can extend past the walk colliders.
  home.root.updateWorldMatrix(true, true)
  const shell: Mesh[] = []
  home.root.traverse((object) => { if (object instanceof Mesh) shell.push(object) })
  const cast = new Raycaster()
  const surface = new Mesh(undefined, architectureMaterial)
  const hits: ReturnType<Raycaster['intersectObject']> = []
  const aim = new Vector3()
  function shellBlocks(direction: Vector3, distance: number) {
    cast.set(probe, direction)
    cast.far = distance
    for (const mesh of shell) {
      surface.geometry = mesh.geometry
      surface.matrixWorld.copy(mesh.matrixWorld)
      surface.raycast(cast, hits)
      if (hits.length) {
        hits.length = 0
        return true
      }
    }
    return false
  }

  const [cx, cz] = middle ?? origin
  function lookAt(x: number, y: number, z: number): ViewSpec['target'] {
    const target = authored?.target
    if (target && Math.hypot(target[0] - x, target[2] - z) >= 0.6) return target
    const [a, b] = Math.hypot(cx - x, cz - z) > 0.6 ? [cx, cz]
      : (poly ?? []).reduce((best, p) => Math.hypot(p[0] - x, p[1] - z) > Math.hypot(best[0] - x, best[1] - z) ? p : best, [x, z + 0.1])
    return [a, y - (platform ? 0.04 : 0.18), b]
  }

  // Prefer the authored composition. Room-centre stations can move into the aisle.
  const points = [origin]
  for (let r = 0.15; r <= 3; r += 0.15) {
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12
      points.push([origin[0] + r * Math.cos(angle), origin[1] + r * Math.sin(angle)])
    }
  }
  for (const pad of [0.6, 0.24]) {
    for (const [x, z] of points) {
      if (poly && !pointInPoly(x, z, poly)) continue
      if (!isClear(x, floor + eyeHeight, z, pad)) continue
      const support = floorAt(x, z, floor + 0.23)
      if (support === null || Math.abs(support - floor) >= 0.22) continue
      const y = support + eyeHeight
      const target = lookAt(x, y, z)
      probe.set(x, y, z)
      aim.set(...target).sub(probe).normalize()
      if (shellBlocks(aim, 0.34) || shellBlocks(up, 0.18) || shellBlocks(down, 0.24) ||
          bearings.some((direction) => shellBlocks(direction, 0.14))) continue
      return { id: `pano-${station.id}`, name: station.name, mode: 'walk', pos: [x, y, z], target, fov: 64, eyeHeight }
    }
  }
  throw new Error(`No clear floor for panorama station ${label}`)
}
