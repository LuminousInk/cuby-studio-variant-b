import { hasLaInteriors, laInteriorStyle } from '../model/homes/laRebuildStyles'
import { CatmullRomCurve3, CurvePath, LineCurve3, MathUtils, QuadraticBezierCurve3, Vector3 } from 'three'
import type { Box3, Matrix4 } from 'three'
import type { BuiltHome, Collider, RoomInfo } from '../builder/buildHome'
import { pointInPoly } from '../builder/geo'
import { normalizeSpec } from '../builder/normalize'
import { wallFrames } from '../builder/walls'
import type { GroundFn } from '../landscape/terrain'
import type { HomeSpec, OpeningSpec, PlatformSpec, V2, ViewSpec } from '../model/spec'

const EYE = 1.62
const GRID = 0.16
const CLEARANCE = 0.18

export interface TourPose {
  position: Vector3
  yaw: number
  pitch: number
  fov: number
  lensShift?: number
  mode: 'orbit' | 'walk'
}

export interface TourShot {
  title: string
  caption: string
  duration: number
  hold: number
  cut?: boolean
  end: TourPose
  sample: (progress: number, pose: TourPose) => void
}

export interface TourPlan {
  shots: TourShot[]
  hero: ViewSpec
}

export interface TourObstacle {
  inverse: Matrix4
  bounds: Box3
  baseY: number
}

interface Portal {
  opening: OpeningSpec
  center: Vector3
  outward: Vector3
  inside: RoomInfo
}

type Clear = (p: Vector3) => boolean

const smooth = (t: number) => t * t * (3 - 2 * t)

function poseAt(position: Vector3, target: Vector3, fov: number, mode: TourPose['mode']): TourPose {
  const d = target.clone().sub(position)
  return { position, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov, mode }
}

function fromView(view: ViewSpec): TourPose {
  const pose = poseAt(new Vector3(...view.pos), new Vector3(...view.target), view.fov ?? 50, view.mode === 'walk' ? 'walk' : 'orbit')
  return { ...pose, lensShift: view.lensShift }
}

function segmentDistanceSq(x: number, z: number, a: V2, b: V2): number {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const lengthSq = dx * dx + dz * dz
  const t = lengthSq ? MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / lengthSq, 0, 1) : 0
  return (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2
}

function lineClear(a: Vector3, b: Vector3, clear: Clear, point = new Vector3()): boolean {
  const count = Math.max(1, Math.ceil(a.distanceTo(b) / 0.065))
  for (let i = 0; i <= count; i++) if (!clear(point.lerpVectors(a, b, i / count))) return false
  return true
}

function curveClear(curve: CatmullRomCurve3 | QuadraticBezierCurve3, clear: Clear): boolean {
  const count = Math.max(2, Math.ceil(curve.getLength() / 0.065))
  const point = new Vector3()
  for (let i = 0; i <= count; i++) if (!clear(curve.getPointAt(i / count, point))) return false
  return true
}

/** One floor's room polygons define the walkable area. Jambs and door leaves come from the normalized wall graph. */
class WalkFloor {
  private readonly cells: Uint8Array
  private readonly cols: number
  private readonly rows: number
  private readonly x0: number
  private readonly z0: number
  readonly y: number
  readonly clear: Clear

  constructor(rooms: RoomInfo[], walls: Collider[], obstacles: TourObstacle[], floor: number, eyeOnly = false) {
    const points = rooms.flatMap((room) => room.poly)
    this.x0 = Math.min(...points.map(([x]) => x))
    this.z0 = Math.min(...points.map(([, z]) => z))
    this.cols = Math.ceil((Math.max(...points.map(([x]) => x)) - this.x0) / GRID) + 1
    this.rows = Math.ceil((Math.max(...points.map(([, z]) => z)) - this.z0) / GRID) + 1
    this.y = floor + EYE
    const colliders = walls.filter((wall) => this.y > wall.y0 && this.y < wall.y1)
    const lower = eyeOnly ? this.y - CLEARANCE : floor + 0.62
    const furniture = obstacles.filter(({ bounds, baseY }) =>
      baseY + bounds.max.y > lower && baseY + bounds.min.y < this.y + CLEARANCE)
    const local = new Vector3()
    this.clear = (p) => {
      if (!rooms.some((room) => pointInPoly(p.x, p.z, room.poly))) return false
      for (const wall of colliders) {
        if (segmentDistanceSq(p.x, p.z, wall.a, wall.b) < (wall.r + CLEARANCE) ** 2) return false
      }
      for (const item of furniture) {
        local.copy(p).applyMatrix4(item.inverse)
        const { min, max } = item.bounds
        if (local.x > min.x - CLEARANCE && local.x < max.x + CLEARANCE &&
            local.z > min.z - CLEARANCE && local.z < max.z + CLEARANCE) return false
      }
      return true
    }
    this.cells = new Uint8Array(this.cols * this.rows)
    const p = new Vector3()
    for (let i = 0; i < this.cells.length; i++) this.cells[i] = Number(this.clear(this.cell(i, p)))
  }

  private cell(index: number, p: Vector3): Vector3 {
    return p.set(this.x0 + (index % this.cols) * GRID, this.y, this.z0 + Math.floor(index / this.cols) * GRID)
  }

  private nearest(p: Vector3, maxDistance: number, visible = false): number {
    const col = Math.round((p.x - this.x0) / GRID), row = Math.round((p.z - this.z0) / GRID)
    const range = Math.ceil(maxDistance / GRID)
    let best = -1, distance = maxDistance ** 2
    const point = new Vector3()
    for (let z = Math.max(0, row - range); z <= Math.min(this.rows - 1, row + range); z++) {
      for (let x = Math.max(0, col - range); x <= Math.min(this.cols - 1, col + range); x++) {
        const index = z * this.cols + x
        if (!this.cells[index]) continue
        const d = this.cell(index, point).distanceToSquared(p)
        if (d < distance && (!visible || lineClear(p, point, this.clear))) { best = index; distance = d }
      }
    }
    return best
  }

  place(p: Vector3): Vector3 | null {
    p = p.clone().setY(this.y)
    if (this.clear(p)) return p
    const index = this.nearest(p, 1.65)
    return index < 0 ? null : this.cell(index, p)
  }

  route(from: Vector3, to: Vector3): Vector3[] | null {
    if (lineClear(from, to, this.clear)) return [from, to]
    const start = this.nearest(from, 0.48, true), finish = this.nearest(to, 0.48, true)
    if (start < 0 || finish < 0) return null
    const visited = new Int32Array(this.cells.length).fill(-1)
    const queue = new Int32Array(this.cells.length)
    const here = new Vector3(), neighbor = new Vector3(), sample = new Vector3()
    queue[0] = start
    visited[start] = start
    let tail = 1
    for (let head = 0; head < tail && visited[finish] < 0; head++) {
      const id = queue[head], x = id % this.cols, z = Math.floor(id / this.cols)
      this.cell(id, here)
      for (const [dx, dz] of NEIGHBORS) {
        const nx = x + dx, nz = z + dz
        if (nx < 0 || nx >= this.cols || nz < 0 || nz >= this.rows) continue
        const next = nz * this.cols + nx
        if (!this.cells[next] || visited[next] >= 0) continue
        if (!this.cells[z * this.cols + nx] || !this.cells[nz * this.cols + x]) continue
        if (!lineClear(here, this.cell(next, neighbor), this.clear, sample)) continue
        queue[tail++] = next
        visited[next] = id
      }
    }
    if (visited[finish] < 0) return null
    const points = [to]
    for (let id = finish; id !== start; id = visited[id]) points.push(this.cell(id, new Vector3()))
    points.push(this.cell(start, new Vector3()), from)
    points.reverse()

    // String-pull the grid route, keeping enough room to round corners without crossing jambs.
    const short = [from]
    let at = 0
    while (at < points.length - 1) {
      let next = points.length - 1
      while (next > at && !lineClear(points[at], points[next], this.clear)) next--
      if (next === at) return null
      short.push(points[next])
      at = next
    }
    return short
  }
}

const NEIGHBORS: V2[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]

function readOpenings(spec: HomeSpec, home: BuiltHome, floor: number): { portals: Portal[]; walls: Collider[] } {
  const portals: Portal[] = []
  const walls = [...home.colliders]
  for (const level of normalizeSpec(spec).levels) {
    if (Math.abs(level.elevation - floor) > 0.05) continue
    for (const wall of wallFrames(level, spec.roofs)) {
      for (const opening of wall.wall.openings ?? []) {
        if (opening.sill > 0.35) continue
        const { at, width, kind } = opening
        const x = wall.a[0] + wall.dir[0] * at, z = wall.a[1] + wall.dir[1] * at
        const center = new Vector3(x, floor + EYE, z)
        const [nx, nz] = wall.nOut ?? wall.nl
        const closed = kind !== 'opening' && ((wall.exterior && !opening.interior) || (kind !== 'door' && kind !== 'pivot'))
        const half = width / 2
        if (closed || opening.head < EYE + CLEARANCE) {
          walls.push({ a: [x - wall.dir[0] * half, z - wall.dir[1] * half], b: [x + wall.dir[0] * half, z + wall.dir[1] * half],
            r: wall.t / 2, y0: floor, y1: floor + level.ceiling })
        } else if (kind === 'door' || kind === 'pivot') {
          // Match the open leaf and its handle in buildOpening.
          const hand = opening.hinge === 'end' ? -1 : 1
          const side = opening.swing === 'out' ? -1 : 1
          const ax = x - hand * wall.dir[0] * (half - 0.08), az = z - hand * wall.dir[1] * (half - 0.08)
          const depth = width - 0.07
          walls.push({ a: [ax + side * nx * 0.05, az + side * nz * 0.05], b: [ax + side * nx * depth, az + side * nz * depth],
            r: 0.06, y0: floor, y1: floor + opening.head })
        }
        if (!wall.nOut || !['door', 'pivot', 'slider', 'opening'].includes(kind)) continue
        const across = Math.max(0.25, wall.t / 2 + 0.15)
        const indoors = (sign: number) => home.rooms.find((room) => room.level === level.id &&
          pointInPoly(x + sign * nx * across, z + sign * nz * across, room.poly))
        const inside = indoors(-1)
        if (inside && !indoors(1)) portals.push({ opening, center, outward: new Vector3(nx, 0, nz), inside })
      }
    }
  }
  return { portals, walls }
}

function routeCurve(points: Vector3[], clear: Clear): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>()
  let last = points[0]
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1]
    let rounded = false
    for (const radius of [0.65, 0.3, 0.12, 0.04]) {
      const start = b.clone().lerp(a, Math.min(0.45, radius / a.distanceTo(b)))
      const end = b.clone().lerp(c, Math.min(0.45, radius / c.distanceTo(b)))
      const bend = new QuadraticBezierCurve3(start, b, end)
      if (!curveClear(bend, clear)) continue
      path.add(new LineCurve3(last, start))
      path.add(bend)
      last = end
      rounded = true
      break
    }
    if (!rounded) {
      path.add(new LineCurve3(last, b))
      last = b
    }
  }
  path.add(new LineCurve3(last, points[points.length - 1]))
  return path
}

function shot(title: string, caption: string, from: TourPose, end: TourPose, opts: {
  duration?: number
  hold?: number
  cut?: boolean
  path?: (u: number, p: Vector3) => void
  aim?: { from: Vector3; to: Vector3 }
  follow?: boolean
} = {}): TourShot {
  const ahead = new Vector3()
  const angle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
  return {
    title, caption, duration: opts.duration ?? 2.75, hold: opts.hold ?? 0.95, cut: opts.cut, end,
    sample(t, pose) {
      const k = smooth(t)
      if (opts.path) opts.path(k, pose.position)
      else pose.position.lerpVectors(from.position, end.position, k)
      pose.mode = end.mode
      pose.fov = MathUtils.lerp(from.fov, end.fov, k)
      pose.lensShift = MathUtils.lerp(from.lensShift ?? 0, end.lensShift ?? 0, k)
      pose.yaw = angle(from.yaw, end.yaw, k)
      pose.pitch = MathUtils.lerp(from.pitch, end.pitch, k)
      if (opts.aim) {
        ahead.lerpVectors(opts.aim.from, opts.aim.to, MathUtils.smoothstep(k, 0.18, 0.88)).sub(pose.position)
        pose.yaw = Math.atan2(-ahead.x, -ahead.z)
        pose.pitch = Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z))
      } else if (opts.follow && opts.path && t > 0 && t < 1) {
        opts.path(Math.min(1, k + 0.17), ahead)
        ahead.sub(pose.position)
        const weight = MathUtils.smoothstep(t, 0.06, 0.32) * (1 - MathUtils.smoothstep(t, 0.64, 0.99))
        if (ahead.lengthSq() > 0.001) pose.yaw = angle(pose.yaw, Math.atan2(-ahead.x, -ahead.z), weight * 0.87)
      }
    },
  }
}

function deckFrame(platforms: PlatformSpec[], near: Vector3, rooms: RoomInfo[], heading: number): { eye: Vector3; aim: Vector3 } {
  const eye = near.clone()
  const direction = new Vector3(Math.sin(heading), 0, Math.cos(heading))
  const aim = near.clone().addScaledVector(direction, 12)
  let best = -Infinity
  const p = new Vector3()
  for (const { poly, top } of platforms) {
    const xs = poly.map(([x]) => x), zs = poly.map(([, z]) => z)
    for (let x = Math.min(...xs) + 0.45; x < Math.max(...xs); x += 0.55) {
      for (let z = Math.min(...zs) + 0.45; z < Math.max(...zs); z += 0.55) {
        if (!pointInPoly(x, z, poly) || poly.some((a, i) => segmentDistanceSq(x, z, a, poly[(i + 1) % poly.length]) < 0.35 ** 2)) continue
        const distance = near.distanceTo(p.set(x, top + EYE, z))
        for (const turn of [0, -0.35, 0.35, -0.7, 0.7]) {
          const yaw = heading + turn
          const dx = Math.sin(yaw), dz = Math.cos(yaw)
          const across = [-0.4, 0, 0.4].map((offset) => {
            const rx = Math.sin(yaw + offset), rz = Math.cos(yaw + offset)
            let look = 0.5
            while (look < 14 && !rooms.some((room) => pointInPoly(x + rx * look, z + rz * look, room.poly))) look += 0.5
            return look
          })
          const score = Math.min(...across) * 0.65 + across[1] * 0.35 - 2.5 * Math.abs(turn) - 0.25 * distance
          if (score <= best) continue
          best = score
          eye.copy(p)
          aim.set(x + 12 * dx, eye.y - 0.7, z + 12 * dz)
        }
      }
    }
  }
  return { eye, aim }
}

type Fit = (view: ViewSpec) => ViewSpec

export function buildTour(spec: HomeSpec, home: BuiltHome, fit: Fit, ground: GroundFn, obstacles: TourObstacle[] = []): TourPlan | null {
  const laRebuild = import.meta.env.CUBY_PUBLIC !== '1' && hasLaInteriors(spec)
  const interior = laRebuild ? laInteriorStyle(spec.finishes.interior) : undefined
  const entryCaption = laRebuild ? 'A paver walk crosses the drought-tolerant front garden to the recessed entry.'
    : 'A sheltered threshold before stepping inside.'
  const orbit = spec.views.filter((view) => view.mode === 'orbit')
  const pick = (...ids: string[]) => ids.map((id) => spec.views.find((view) => view.id === id)).find(Boolean)
  const hero = pick('hero', 'front') ?? orbit[0]
  const aerialView = pick('aerial')
  const greatView = pick('great', 'living') ?? spec.views.find((view) => view.mode === 'walk')
  if (!hero || !greatView || !home.rooms.length) return null
  const floor = home.rooms.reduce((y, room) => Math.abs(room.floorY + EYE - greatView.pos[1]) < Math.abs(y + EYE - greatView.pos[1]) ? room.floorY : y, home.rooms[0].floorY)
  const rooms = home.rooms.filter((room) => Math.abs(room.floorY - floor) < 0.05)
  const { portals, walls } = readOpenings(spec, home, floor)
  const walk = new WalkFloor(rooms, walls, obstacles, floor)
  let eyeLevel: WalkFloor | undefined
  const getEyeLevel = () => eyeLevel ??= new WalkFloor(rooms, walls, obstacles, floor, true)
  const place = (p: Vector3) => walk.place(p) ?? getEyeLevel().place(p)
  const route = (a: Vector3, b: Vector3) => {
    const points = walk.route(a, b)
    if (points) return { points, clear: walk.clear }
    const fallback = getEyeLevel()
    const eyes = fallback.route(a, b)
    return eyes && { points: eyes, clear: fallback.clear }
  }
  const roomPose = (view: ViewSpec | undefined): TourPose | null => {
    if (!view) return null
    const fitted = fit(view)
    if (Math.abs(fitted.pos[1] - walk.y) > 0.45) return null
    const p = place(new Vector3(...fitted.pos))
    if (!p) return null
    // Route at the common walking height and preserve the station's pitch.
    const aim = new Vector3(...fitted.target)
    aim.y += p.y - fitted.pos[1]
    return { ...poseAt(p, aim, fitted.fov ?? 62, 'walk'), lensShift: fitted.lensShift }
  }
  const great = roomPose(greatView)
  if (!great) return null
  const center = home.bounds.getCenter(new Vector3())
  const size = home.bounds.getSize(new Vector3())
  const wide = fromView(fit(hero))
  const aerial = aerialView ? fromView(fit(aerialView)) : poseAt(
    wide.position.clone().setY(home.bounds.max.y + Math.max(size.x, size.z) * 0.65), center, wide.fov, 'orbit')
  const platforms = (spec.platforms ?? []).filter((deck) => Math.abs(deck.top - floor) < 0.5)
  const findDeck = (p: Vector3) => platforms.find((deck) => pointInPoly(p.x, p.z, deck.poly))
  const outside = (portal: Portal, distance: number) => {
    const p = portal.center.clone().addScaledVector(portal.outward, distance)
    return p.setY((findDeck(p)?.top ?? ground(p.x, p.z)) + EYE)
  }
  const inside = (portal: Portal) => place(portal.center.clone().addScaledVector(portal.outward, -0.95))
  const front = fromView(fit(pick('front') ?? hero))
  const entry = portals.filter(({ opening, inside: room }) => /^(?:entry|d-front)$/.test(opening.id) || room.kind === 'living')
    .sort((a, b) => {
      const rank = (p: Portal) => (/^(?:entry|d-front)$/.test(p.opening.id) ? -100 : 0) +
        p.center.distanceTo(great.position) - 6 * p.outward.dot(front.position.clone().sub(p.center).normalize())
      return rank(a) - rank(b)
    }).find((portal) => {
      const p = inside(portal)
      return p && route(p, great.position)
    })

  const shots: TourShot[] = [shot(spec.name, spec.tagline, aerial, aerial, { duration: 0, hold: 1.8 })]
  let entryInside = great
  if (entry) {
    const near = outside(entry, 2.6)
    const entryTarget = entry.center.clone().setY(entry.center.y - 0.16)
    const approach = poseAt(near, entryTarget, 60, 'orbit')
    const apron = outside(entry, 7)
    const high = apron.clone().setY(Math.max(home.bounds.max.y + 2, apron.y + 4.5))
    const descent = new CatmullRomCurve3([aerial.position, high, apron, near])
    const p = inside(entry)!
    entryInside = poseAt(p, p.clone().addScaledVector(entry.outward, -4), great.fov, 'walk')
    shots.push(shot('Entry', entryCaption, aerial, approach, {
      duration: 3.5, hold: 0.7,
      path: (t, p) => { descent.getPointAt(t, p); p.y = Math.max(p.y, ground(p.x, p.z) + EYE) },
      aim: { from: aerialView ? new Vector3(...aerialView.target) : center, to: entryTarget },
    }))
  } else {
    shots.push(shot('Entry', entryCaption, front, front, { cut: true }))
  }

  const walkShot = (title: string, caption: string, from: TourPose, end: TourPose, cut = false): TourShot => {
    const routeToStop = route(from.position, end.position)
    if (!routeToStop) return shot(title, caption, end, end, { cut: true })
    const curve = routeCurve(routeToStop.points, routeToStop.clear)
    const length = curve.getLength()
    const turn = Math.acos(MathUtils.clamp(Math.cos(end.yaw - from.yaw), -1, 1))
    return shot(title, caption, from, end, {
      cut, duration: MathUtils.clamp(Math.max(length / 2.8, turn / 0.85), 2.65, 5.45),
      path: length > 0.001 ? (t, p) => { curve.getPoint(t, p) } : undefined,
      follow: length > 3.0,
    })
  }

  const greatShot = walkShot(greatView.name, interior ? `${interior.palette.label}. ${interior.description}`
    : 'Daylight draws the eye through the main living space.', entryInside, great, true)
  shots.push(greatShot)
  const kitchenView = pick('kitchen')
  const kitchen = roomPose(kitchenView)
  if (kitchen && kitchenView && !kitchenView.portrait) {
    const island = spec.furniture?.filter((item) => item.type === 'island')
      .sort((a, b) => Math.hypot(a.x - kitchenView.target[0], a.z - kitchenView.target[2]) -
        Math.hypot(b.x - kitchenView.target[0], b.z - kitchenView.target[2]))[0]
    if (island) {
      const aim = new Vector3(...kitchenView.target).lerp(new Vector3(island.x, walk.y - 0.45, island.z), 0.65)
      const framing = poseAt(kitchen.position, aim, kitchen.fov, 'walk')
      kitchen.yaw = framing.yaw
      kitchen.pitch = framing.pitch
    }
  }
  const kitchenShot = kitchen && walkShot('Kitchen', laRebuild ? 'A galley with a long breakfast peninsula opens into the living room.'
    : 'A place to cook with the conversation still in reach.', great, kitchen)
  if (kitchenShot) shots.push(kitchenShot)
  let lounge = kitchen ?? great
  const dining = laRebuild ? roomPose(pick('dining')) : null
  if (dining) {
    shots.push(walkShot('Dining', 'A four-seat table between the kitchen and the hearth.', lounge, dining))
    lounge = dining
  }
  const authoredDeck = pick('deckwalk')
  const deckView = authoredDeck && fit(authoredDeck)
  const deckPortal = portals.filter((portal) => portal.opening.kind === 'slider' && findDeck(outside(portal, 0.75)))
    .sort((a, b) => {
      const rank = (p: Portal) => deckView
        ? Math.hypot(deckView.pos[0] - p.center.x, deckView.pos[2] - p.center.z)
        : p.center.distanceTo(lounge.position) + (p.inside.kind === 'living' ? 0 : 15)
      return rank(a) - rank(b)
    })[0]
  const terraceView = pick('deckview', 'terrace', 'porch') ?? hero
  let deck = fromView(fit(terraceView))
  let deckFrom = deck
  if (deckPortal) {
    const authored = deckView ? new Vector3(...deckView.pos) : null
    const { eye: p, aim } = deckView && authored && findDeck(authored)
      ? { eye: authored, aim: new Vector3(...deckView.target) }
      : deckFrame(platforms, outside(deckPortal, 1.25), rooms, MathUtils.degToRad(spec.site.slope?.toward ?? 0))
    deck = { ...poseAt(p, aim, deckView?.fov ?? fit({ ...terraceView, mode: 'walk', fov: 62 }).fov ?? 62, 'walk'),
      lensShift: deckView?.lensShift }
    const shift = new Vector3(Math.cos(deck.yaw), 0, -Math.sin(deck.yaw)).multiplyScalar(0.68)
    const platform = findDeck(p)
    deckFrom = deck
    if (platform) {
      const onDeck = (pos: Vector3) => pointInPoly(pos.x, pos.z, platform.poly)
      for (const side of [-1, 1]) {
        const start = p.clone().addScaledVector(shift, side)
        if (!lineClear(start, p, onDeck)) continue
        deckFrom = { ...poseAt(start, aim, deck.fov, 'walk'), lensShift: deck.lensShift }
        break
      }
    }
  }
  const deckShot = laRebuild
    ? shot('Covered Deck', 'Six posts shelter an outdoor lounge beside the gravel garden paths.', deckFrom, deck, { cut: true })
    : shot('View Deck', 'Open air and a longer view.', deckFrom, deck, { cut: true })
  if (!laRebuild) shots.push(deckShot)

  const primaryView = pick('primary', 'master', 'bedroom')
  const primary = roomPose(primaryView)
  let primaryShot: TourShot | undefined
  if (primary) {
    const through = (portal: Portal) => {
      const p = inside(portal)
      return p && route(p, primary.position)
        ? poseAt(p, p.clone().addScaledVector(portal.outward, -4), primary.fov, 'walk')
        : null
    }
    // Some plans have a separate suite entrance on the terrace.
    const suitePortal = portals.find(({ inside: room }) =>
      room.kind === 'bed' && pointInPoly(primary.position.x, primary.position.z, room.poly))
    const from = (!laRebuild && deckPortal ? through(deckPortal) : null) ??
      (route(lounge.position, primary.position) ? lounge : null) ??
      (suitePortal && through(suitePortal)) ?? primary
    const start = spec.tour?.length ? lounge : from
    primaryShot = walkShot('Primary Suite', laRebuild ? 'A quiet bedroom with a walk-in closet and a slider to the covered deck.'
      : 'A quieter room set apart from the gathering spaces.', start, primary, true)
    shots.push(primaryShot)
  }
  if (spec.tour?.length) {
    const walkShots = new Map([
      [greatView.id, greatShot],
      [kitchenView?.id, kitchenShot],
      [primaryView?.id, primaryShot],
    ])
    const authored = spec.tour.flatMap(({ view, title, caption }) => {
      const camera = pick(view)
      if (!camera) return []
      const walk = walkShots.get(view)
      if (walk) return [{ ...walk, title, caption }]
      const pose = fromView(fit(camera))
      return [shot(title, caption, pose, pose, { cut: true, duration: 0, hold: 2.4 })]
    })
    if (authored.length) return { shots: authored, hero }
  }
  if (laRebuild) shots.push(deckShot)
  const pullBack = wide.position.clone().lerp(center, 0.04)
  const finale = poseAt(pullBack, new Vector3(...hero.target), wide.fov, 'orbit')
  shots.push(shot('Golden Hour', 'The last light settles on the house.', finale, wide, { cut: true, duration: 2.4, hold: 2.0 }))
  return { shots, hero }
}
