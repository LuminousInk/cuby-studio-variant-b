// Floor-area QA uses the same snapped furniture bounds and wall geometry as the interior audit.
import { doorSwing, faceRect, inPoly, openingZones, overlap, rect } from '../model/lint'
import type { ItemBounds, P, Wall } from '../model/lint'
import type { FurnitureItem, HomeSpec, LevelSpec, RoomKind } from '../model/spec'

const GRID = 0.25
const HALF_LANE = 0.45
const BUFFER = 0.15
type Kind = RoomKind | 'outdoor'
type Footprint = { item: FurnitureItem; bounds: ItemBounds; floor: number; min: number; max: number }
type Surface = { id: string; name: string; kind: Kind; poly: P[]; top: number; excludes: P[][] }
type Endpoint = { id: string; points: P[]; approaches: P[][] }
type Route = { from: string; to: string; start: P; end: P; width: number; polygon: P[] }
type Rectangle = { x: number; z: number; width: number; depth: number; area: number }
type Extents = ReturnType<typeof extents>

function extents(poly: P[]) {
  const x = Math.floor(Math.min(...poly.map((p) => p[0])) / GRID)
  const z = Math.floor(Math.min(...poly.map((p) => p[1])) / GRID)
  return { x, z, cols: Math.ceil(Math.max(...poly.map((p) => p[0])) / GRID) - x,
    rows: Math.ceil(Math.max(...poly.map((p) => p[1])) / GRID) - z }
}

function strip(a: P, b: P, half: number): P[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (len < 1e-6) return [[a[0] - half, a[1] - half], [a[0] + half, a[1] - half],
    [a[0] + half, a[1] + half], [a[0] - half, a[1] + half]]
  const dx = (b[1] - a[1]) * half / len, dz = (a[0] - b[0]) * half / len
  return [[a[0] + dx, a[1] + dz], [b[0] + dx, b[1] + dz], [b[0] - dx, b[1] - dz], [a[0] - dx, a[1] - dz]]
}

function stairLanding(id: string, from: P, to: P): Endpoint {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
  const point = (distance: number): P => [from[0] + (from[0] - to[0]) / len * distance,
    from[1] + (from[1] - to[1]) / len * distance]
  return { id, points: [point(0.48)], approaches: [strip(point(0.03), point(0.95), HALF_LANE)] }
}

function clearRoutes(endpoints: Endpoint[], inside: (x: number, z: number) => boolean, obstacles: P[][]) {
  const clear = (poly: P[]) => {
    if (obstacles.some((obstacle) => overlap(poly, obstacle))) return false
    return poly.every(([x, z], i) => {
      const [a, b] = poly[(i + 1) % poly.length]
      const n = Math.max(1, Math.ceil(Math.hypot(a - x, b - z) / 0.10))
      for (let j = 0; j <= n; j++) if (!inside(x + (a - x) * j / n, z + (b - z) * j / n)) return false
      return true
    })
  }
  const usable = endpoints.map((e) => e.points.flatMap((point, i) => clear(e.approaches[i]) ? [{ point, approach: e.approaches[i] }] : []))
  const candidates: { a: number; b: number; distance: number; route: Route; approaches: P[][] }[] = []
  endpoints.forEach((from, a) => endpoints.slice(a + 1).forEach((to, offset) => {
    const b = a + offset + 1
    // A view window can be a destination, but a line connecting two windows is not circulation.
    if (from.id.startsWith('window:') && to.id.startsWith('window:')) return
    for (const start of usable[a]) for (const end of usable[b]) {
      const polygon = strip(start.point, end.point, HALF_LANE)
      if (clear(polygon)) candidates.push({ a, b, approaches: [start.approach, end.approach],
        distance: Math.hypot(start.point[0] - end.point[0], start.point[1] - end.point[1]),
        route: { from: from.id, to: to.id, start: start.point, end: end.point, width: HALF_LANE * 2, polygon } })
    }
  }))
  // Preserve only the shortest connecting paths. Every visible sightline would overstate circulation.
  const components = endpoints.map((_, i) => i)
  const routes: Route[] = []
  const polygons: P[][] = []
  const connected = new Set<number>()
  for (const { a, b, route, approaches } of candidates.sort((a, b) => a.distance - b.distance)) {
    if (components[a] === components[b]) continue
    const replaced = components[b]
    components.forEach((value, i) => { if (value === replaced) components[i] = components[a] })
    routes.push(route)
    polygons.push(route.polygon, ...approaches)
    connected.add(a)
    connected.add(b)
  }
  const approaches = endpoints.flatMap(({ id }, i) => connected.has(i) || !usable[i].length
    ? [] : [{ id, polygon: usable[i][Math.floor(usable[i].length / 2)].approach }])
  return { routes, approaches, unlinked: endpoints.filter((_, i) => !connected.has(i)).map(({ id }) => id),
    polygons: [...polygons, ...approaches.map(({ polygon }) => polygon)] }
}

function largestShapes(mask: Uint8Array, { x, z, cols, rows }: Extents) {
  let rectangle: Rectangle | null = null, square = 0
  // Intersect row spans for every possible top and bottom, including thin corridors.
  for (let first = 0; first < rows; first++) {
    const span = new Uint8Array(cols).fill(1)
    for (let last = first; last < rows; last++) {
      let run = 0
      for (let c = 0; c < cols; c++) {
        span[c] &= mask[last * cols + c]
        run = span[c] ? run + 1 : 0
        const depth = (last - first + 1) * GRID, width = run * GRID
        const area = width * depth
        if (run && area > (rectangle?.area ?? 0)) {
          rectangle = { x: (x + c + 1 - run / 2) * GRID, z: (z + (first + last + 1) / 2) * GRID, width, depth, area }
        }
        square = Math.max(square, Math.min(width, depth))
      }
      if (!span.some(Boolean)) break
    }
  }

  // Distance from each free cell centre to the nearest exposed edge of the raster.
  const edges: Array<[number, number, number, number]> = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!mask[r * cols + c]) continue
    if (!c || !mask[r * cols + c - 1]) edges.push([c, r, c, r + 1])
    if (c + 1 === cols || !mask[r * cols + c + 1]) edges.push([c + 1, r, c + 1, r + 1])
    if (!r || !mask[(r - 1) * cols + c]) edges.push([c, r, c + 1, r])
    if (r + 1 === rows || !mask[(r + 1) * cols + c]) edges.push([c, r + 1, c + 1, r + 1])
  }
  let circle: { x: number; z: number; radius: number } | null = null
  let best = 0
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!mask[r * cols + c]) continue
    const u = c + 0.5, v = r + 0.5
    let distance = Infinity
    for (const [a, b, d, e] of edges) {
      const dx = Math.max(a - u, u - d, 0), dz = Math.max(b - v, v - e, 0)
      distance = Math.min(distance, dx * dx + dz * dz)
      if (distance <= best) break
    }
    if (distance > best) {
      best = distance
      circle = { x: (x + u) * GRID, z: (z + v) * GRID, radius: Math.sqrt(best) * GRID }
    }
  }
  return { rectangle, circle, square }
}

const NON_OCCUPYING = new Set(['art', 'curtain', 'mirror', 'towelRail', 'downlight'])
const FLOOR_COVERINGS = new Set(['rug', 'outdoorRug'])
const COMMUNAL = new Set<Kind>(['living', 'dining'])

export function measureEmptyFloor(spec: Pick<HomeSpec, 'levels' | 'platforms'>, level: LevelSpec, W: Wall[], placed: Footprint[]) {
  const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id]) }))
  const platforms = spec.platforms?.filter((p) => (p.level ?? spec.levels[0].id) === level.id) ?? []
  const zones = openingZones(W, (x, z) => rooms.find(({ poly }) => inPoly(x, z, poly)))
  const index = spec.levels.indexOf(level)
  const stairs = (level.stairs ?? []).map((s) => ({ ...s, route: stairLanding(s.id, s.from, s.to) }))
  const arrivals = (spec.levels[index - 1]?.stairs ?? []).map((s) => ({ ...s, route: stairLanding(s.id, s.to, s.from) }))
  const surfaces: Surface[] = [
    ...rooms.filter(({ r }) => r.floorVisible !== false).map(({ r, poly }) =>
      ({ id: r.id, name: r.name, kind: r.kind, poly, top: level.elevation, excludes: [] })),
    ...platforms.map((p) => ({ id: p.id, name: p.id, kind: 'outdoor' as const, poly: p.poly,
      top: p.top, excludes: rooms.map(({ poly }) => poly) })),
  ]
  return surfaces.map(({ id, name, kind, poly, top, excludes }) => {
    const inside = (x: number, z: number) => inPoly(x, z, poly) && !excludes.some((p) => inPoly(x, z, p))
    const wallBands = W.map((w) => w.band)
    const stairBands = [...stairs, ...arrivals].map((s) => strip(s.from, s.to, s.width / 2))
    const fixtures = placed.filter(({ item, floor, min, max }) => !NON_OCCUPYING.has(item.type) && !FLOOR_COVERINGS.has(item.type) &&
      Math.abs(top - floor) < 0.12 && min < top + 1.9 && max > top + 0.06)
    const obstacles = fixtures.map(({ item, bounds }) => rect(item, bounds))
    const inflated = fixtures.map(({ item, bounds }) => rect(item, bounds, 0, BUFFER))
    const coverings = placed.filter(({ item, floor, min }) =>
      FLOOR_COVERINGS.has(item.type) && Math.abs(top - floor) < 0.12 && min <= top + 0.03)
      .map(({ item, bounds }) => rect(item, bounds))
    const endpoints: Endpoint[] = []
    const sweeps: P[][] = []
    for (const zone of zones) {
      const { X, o, side } = zone
      if (zone.kind === 'door' ? o.sill > 0.05 : o.kind !== 'window') continue
      if (kind !== 'outdoor' && zone.room?.r.id !== id || kind === 'outdoor' && zone.indoor) continue
      const depth = 0.92
      const inset = 0.02
      const width = HALF_LANE * 2
      const laneWidth = Math.min(width, o.width)
      const offset = o.width - laneWidth
      const lanes = Math.ceil(offset / 0.20)
      const points: P[] = [], approaches: P[][] = []
      for (let i = 0; i <= lanes; i++) {
        const along = o.at - offset / 2 + offset * i / Math.max(1, lanes)
        const off = (X.t / 2 + depth / 2) * side
        const point: P = [X.a[0] + X.u[0] * along + X.n[0] * off, X.a[1] + X.u[1] * along + X.n[1] * off]
        if (!inside(...point)) continue
        points.push(point)
        approaches.push(faceRect(X, along - width / 2, along + width / 2, side, depth, inset))
      }
      if (!points.length) continue
      endpoints.push({ id: zone.kind === 'window' ? 'window:' + o.id : o.id, points, approaches })
      const swing = doorSwing(zone)
      if (swing && !obstacles.some((p) => overlap(p, swing))) sweeps.push(swing)
    }
    const platform = platforms.find((p) => kind === 'outdoor' && p.id === id)
    const landings = [...stairs.map((s) => s.route), ...arrivals.map((s) => s.route),
      ...platform?.stairs?.map((s, i) => stairLanding(id + '-stair-' + (i + 1), s.from, s.to)) ?? []]
    endpoints.push(...landings.filter((e) => inside(...e.points[0])))
    const circulation = clearRoutes(endpoints, inside, [...obstacles, ...wallBands, ...stairBands])

    const grid = extents(poly)
    const free = new Uint8Array(grid.cols * grid.rows), bare = new Uint8Array(free.length)
    let cells = 0, open = 0, empty = 0, reserved = 0
    const hard = [...wallBands, ...stairBands], lanes = [...circulation.polygons, ...sweeps]
    for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) {
      const x = (grid.x + c + 0.5) * GRID, z = (grid.z + r + 0.5) * GRID
      if (!inside(x, z) || hard.some((p) => inPoly(x, z, p))) continue
      cells++
      if (inflated.some((p) => inPoly(x, z, p))) continue
      open++
      const at = r * grid.cols + c
      const route = lanes.some((p) => inPoly(x, z, p))
      if (route) reserved++
      if (coverings.some((p) => inPoly(x, z, p))) continue
      empty++
      free[at] = 1
      if (!route) bare[at] = 1
    }
    const freeFraction = cells ? empty / cells : 0
    const remaining = largestShapes(bare, grid)
    // Garages intentionally retain vehicle bays. The same measurements are reported.
    const threshold = kind === 'garage' ? 5.5 : kind === 'entry' || kind === 'hall' || kind === 'bath' ? 3 : 2.4
    const flags = [
      ...(remaining.square >= threshold ? ['bare square'] : []),
      ...(COMMUNAL.has(kind) && freeFraction > 0.55 ? ['free floor > 55%'] : []),
    ]
    return { id, name, kind, area: cells * GRID ** 2, freeFraction, walkableFraction: cells ? open / cells : 0, circulationArea: reserved * GRID ** 2,
      free: largestShapes(free, grid), bare: remaining, routes: circulation.routes, approaches: circulation.approaches,
      unlinked: circulation.unlinked, flags }
  })
}
