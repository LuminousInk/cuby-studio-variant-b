// CPU geometry audit for the QA CLI and Vitest. All measurements are in metres.
import * as THREE from 'three'
import { buildHome } from '../builder/buildHome'
import { GeoBuilder, pointInPoly } from '../builder/geo'
import { normalizeSpec } from '../builder/normalize'
import { buildOpening } from '../builder/openings'
import { makeGround } from '../landscape/terrain'
import { MaterialLibrary } from '../engine/materials'
import { HOMES } from '../model/homes/all'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import { interiorPackages, packageSpec } from './interiorPackages'
import { doorSwing, faceRect, openingZones, overlap, rect, walls, PASSAGE } from '../model/lint'
import type { ItemBounds, P, Wall } from '../model/lint'
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import { baseHeight, interiorDownlights, placeFurniture, resolvePendant } from './catalog'
import { num } from './kit'
import { localPoint, WALL_HUNG, worldPoint } from './snap'
import { measureEmptyFloor } from './emptyFloor'
import { pendantShadeDepth } from './procedural/dining'

const CONTACT = 0.02
const PENETRATION = 0.03
const EGRESS = 0.91
const TOPS = new Set(['nightstand', 'coffeeTable', 'diningTable', 'diningSet', 'island', 'kitchenRun', 'vanity', 'desk', 'dresser', 'mediaConsole', 'shelving', 'bench', 'sideTable', 'sideboard', 'consoleTable'])
const TABLETOP = new Set(['tableLamp', 'vase', 'books'])
const NON_SOLID = new Set(['curtain', 'art', 'rug', 'mirror', 'towelRail', 'downlight'])
type Category = 'FLOATING' | 'INTERPENETRATION' | 'SCALE' | 'ORIENTATION' | 'FIXTURES' | 'EMPTY FLOOR'
type Severity = 'error' | 'warning'
export interface Issue { category: Category; severity: Severity; level: string; item: string; detail: string }
interface Placed {
  item: FurnitureItem
  object: THREE.Object3D
  bounds: ItemBounds
  min: number
  max: number
  floor: number
  room?: string
}
type Report = (category: Category, item: string, detail: string, severity?: Severity) => void
const meters = (v: number) => `${Math.round(100 * v)} cm`

function itemBounds(box: THREE.Box3): ItemBounds {
  return { min: box.min.toArray(), max: box.max.toArray() }
}

function inside(item: Placed, x: number, z: number, extra = 0): boolean {
  const [u, v] = localPoint(item.item, x, z)
  const { min, max } = item.bounds
  return u >= min[0] - extra && u <= max[0] + extra && v >= min[2] - extra && v <= max[2] + extra
}

function wallContact(p: Placed, wall: Wall): { gap: number; along: number; side: number } {
  const [x, z] = worldPoint(p.item, (p.bounds.min[0] + p.bounds.max[0]) / 2, p.bounds.min[2])
  const nx = (x - wall.a[0]) * wall.n[0] + (z - wall.a[1]) * wall.n[1]
  return { gap: Math.abs(nx) - wall.t / 2, along: (x - wall.a[0]) * wall.u[0] + (z - wall.a[1]) * wall.u[1], side: Math.sign(nx) }
}

function fitsWall(p: Placed, wall: Wall, distance: number): boolean {
  const { gap, along, side } = wallContact(p, wall)
  const a = THREE.MathUtils.degToRad(p.item.rot ?? 0)
  return gap >= -PENETRATION && gap <= distance && along >= 0 && along <= wall.len
    && (Math.sin(a) * wall.n[0] + Math.cos(a) * wall.n[1]) * side > 0.9
}

function supportedAt(object: THREE.Object3D, x: number, y: number, z: number): boolean {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y + CONTACT + 0.0005, z), new THREE.Vector3(0, -1, 0), 0, CONTACT * 2 + 0.001)
  return ray.intersectObject(object, true).some(({ object: hit }) => {
    for (let node: THREE.Object3D | null = hit; node && node !== object; node = node.parent) {
      if (node.name.startsWith('staging:')) return false
    }
    return true
  })
}

export function visibleLampContinuity(object: THREE.Object3D, tolerance = CONTACT): boolean {
  const bands: [number, number][] = []
  object.updateWorldMatrix(true, true)
  object.traverseVisible((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return
    mesh.geometry.computeBoundingBox()
    const bounds = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld)
    if (!bounds.isEmpty()) bands.push([bounds.min.y, bounds.max.y])
  })
  bands.sort((a, b) => a[0] - b[0])
  let top = bands[0]?.[0] ?? Infinity
  return bands.length > 0 && bands.every(([low, high]) => {
    const connected = low <= top + tolerance
    top = Math.max(top, high)
    return connected
  })
}

function auditSupport(p: Placed, placed: Placed[], W: Wall[], report: Report): void {
  const { item: it } = p
  if (it.y === 'ceiling') {
    if (Math.abs(p.max - p.object.position.y) > CONTACT || !visibleLampContinuity(p.object)) {
      report('FLOATING', it.id, 'Ceiling mount and shade do not form a continuous assembly.')
    }
    return
  }
  if (WALL_HUNG.has(it.type) && !it.p?.lean || p.object.children[0].userData.wallHung || ['curtain', 'sconce', 'tv', 'wallShelf'].includes(it.type)) {
    const wall = W.find((wall) => fitsWall(p, wall, it.type === 'curtain' ? 0.12 : CONTACT))
    if (!wall) report('FLOATING', it.id, 'Back does not meet a wall face in the declared orientation.')
    if (wall && WALL_HUNG.has(it.type)) {
      const along = rect(it, p.bounds).map(([x, z]) => (x - wall.a[0]) * wall.u[0] + (z - wall.a[1]) * wall.u[1])
      for (const opening of wall.w.openings ?? []) {
        const width = Math.min(Math.max(...along), opening.at + opening.width / 2)
          - Math.max(Math.min(...along), opening.at - opening.width / 2)
        const height = Math.min(p.max - p.floor, opening.head) - Math.max(p.min - p.floor, opening.sill)
        if (width > PENETRATION && height > PENETRATION) {
          report('INTERPENETRATION', it.id, `Wall-mounted object covers opening ${opening.id}.`)
        }
      }
    }
    const center = (p.min + p.max) / 2 - p.floor
    if (it.type === 'art' && (center < 1.25 || center > 1.72)) report('ORIENTATION', it.id, `Art centre is ${meters(center)} high. Check sightline and mounting height.`, 'warning')
    if (it.type === 'sconce' && (center < 1.35 || center > 2.15)) report('FIXTURES', it.id, `Wall light centre is ${meters(center)} high.`)
    return
  }
  if (Math.abs(p.min - p.floor) <= CONTACT && !TABLETOP.has(it.type)) return
  if (p.min < p.floor - CONTACT) {
    report('INTERPENETRATION', it.id, `Base penetrates the floor by ${meters(p.floor - p.min)}.`)
    return
  }
  const center = worldPoint(it, (p.bounds.min[0] + p.bounds.max[0]) / 2, (p.bounds.min[2] + p.bounds.max[2]) / 2)
  if (placed.some((other) => other !== p && other.min < p.min - CONTACT && other.max >= p.min - CONTACT
      && inside(other, ...center) && supportedAt(other.object, center[0], p.min, center[1]))) return
  report('FLOATING', it.id, `Base is ${meters(p.min - p.floor)} above the floor without a supporting surface.`)
}

function auditFixture(p: Placed, placed: Placed[], spec: HomeSpec, report: Report): void {
  const { item: it } = p
  if (['floorLamp', 'tableLamp', 'pendant', 'chandelier'].includes(it.type) && !visibleLampContinuity(p.object)) {
    report('FIXTURES', it.id, 'Visible lamp parts have a vertical gap greater than 2 cm.')
  }
  if (it.type === 'pendant' || it.type === 'chandelier') {
    if (it.y !== 'ceiling') report('FIXTURES', it.id, 'Pendant must use a ceiling mount.')
    const resolved = resolvePendant(it, spec)
    const shade = pendantShadeDepth(resolved.p ?? {})
    const top = p.object.position.y - num(resolved.p ?? {}, 'drop', 0.9)
    const bottom = top - shade
    const support = placed.find((q) => {
      if (!['island', 'diningTable', 'diningSet'].includes(q.item.type)) return false
      const [x, z] = localPoint(q.item, it.x, it.z)
      const params = q.item.p ?? {}
      return Math.abs(x) <= num(params, 'len', q.item.type === 'island' ? 2.6 : 2.2) / 2 &&
        Math.abs(z) <= (q.item.type === 'island' ? num(params, 'depth', 1.05) : num(params, 'wid', 0.95)) / 2
    })
    if (support) {
      const model = support.object.children[0]
      const table = support.item.type === 'diningSet' ? model.children[0] : model
      const worktop = new THREE.Box3()
      for (const child of table.children) if (!child.name.startsWith('staging:')) worktop.expandByObject(child, true)
      const surface = support.item.type === 'island' ? support.object.position.y + model.userData.counterHeight : worktop.max.y
      const gap = bottom - surface
      if (gap < 0.759 || gap > 0.915) report('FIXTURES', it.id, `Pendant is ${meters(gap)} above the work surface. Expected 76–91 cm.`)
      const d = num(resolved.p ?? {}, 'dia', 0.4)
      if (support.item.type === 'island' && (d < 0.355 || d > 0.61)) report('SCALE', it.id, `Island shade is ${meters(d)} wide. Expected 36–61 cm.`)
    } else if (bottom - p.floor < 2.03) {
      report('FIXTURES', it.id, `Pendant without a table beneath it leaves ${meters(bottom - p.floor)} of headroom.`)
    }
    const model = p.object.children[0]
    const center = model.userData.lightSource as [number, number, number] | undefined
    if (!center || center[1] + p.object.position.y < bottom || center[1] + p.object.position.y > top) {
      report('FIXTURES', it.id, 'Light source is outside the shade.')
    }
    const mount = model.getObjectByName('pendant-mount')
    const mesh = model.getObjectByName('pendant-shade')
    if (!mount || !mesh || mount.children.length < 2 || !visibleLampContinuity(model)) {
      report('FIXTURES', it.id, 'Pendant is missing its canopy, stem or shade connection.')
    }
  }
  const fixture = p.object.children[0].userData
  const sink = fixture.sinkFixture
  if (sink && (Math.abs(sink.spout[0] - sink.center[0]) >= sink.width / 2 ||
      Math.abs(sink.spout[1] - sink.center[1]) >= sink.depth / 2 ||
      !supportedAt(p.object, ...p.object.localToWorld(new THREE.Vector3(...sink.mount as [number, number, number])).toArray()))) {
    report('FIXTURES', it.id, 'Faucet does not meet the countertop or discharge into its sink.')
  }
  const hood = fixture.rangeHood
  if (hood && (Math.abs(hood.hoodX - hood.rangeX) >= hood.width / 2 ||
      Math.abs(hood.hoodZ - hood.rangeZ) >= hood.depth / 2 || hood.clearance < 0.60 || hood.clearance > 0.90)) {
    report('FIXTURES', it.id, 'Hood does not adequately cover the cooking surface.')
  }
  if (it.type === 'mirror' && placed.some((q) => q.room === p.room && q.item.type === 'vanity')) {
    if (!placed.some((q) => q.room === p.room && q.item.type === 'vanity' &&
      (it.p?.sideMount ? Math.hypot(q.item.x - it.x, q.item.z - it.z) <= 1.15 : inside(q, it.x, it.z, 0.15)))) {
      report('FIXTURES', it.id, 'Bath mirror is out of reach of its vanity.')
    }
  }
}

function auditScale(p: Placed, report: Report): void {
  const { bounds: { min, max }, item: it } = p
  const w = max[0] - min[0], h = max[1] - min[1], d = max[2] - min[2]
  const range = (name: string, value: number, lo: number, hi: number) => {
    if (value < lo - 0.002 || value > hi + 0.002) report('SCALE', it.id, `${name} is ${meters(value)}. Expected ${meters(lo)}–${meters(hi)}.`)
  }
  if (it.type === 'sofa') {
    range('Sofa width', w, 1.80, 2.60)
    range('Sofa depth', d, 0.85, 1.05)
  }
  if (it.type === 'bed') {
    const size = it.p?.size
    range('Bed width including frame and linens', w, size === 'twin' ? 0.90 : size === 'king' ? 1.90 : 1.35,
      size === 'twin' ? 1.22 : size === 'king' ? 2.25 : 1.86)
    range('Bed length', d, 1.88, 2.55)
  }
  if (it.type === 'floorLamp') range('Floor lamp height', h, 1.2, 1.95)
  if (it.type === 'pendant') range('Shade diameter', w, 0.25, 0.60)
  if (it.type === 'tv') range('Screen diagonal', Math.hypot(w, h), 1.27, 1.905)
  if (it.type === 'diningChair') range('Chair seat height', num(it.p ?? {}, 'seatH', 0.46), 0.43, 0.48)
  if (it.type === 'barStool') range('Stool seat height', num(it.p ?? {}, 'seatH', 0.65), 0.60, 0.76)
  if (['island', 'kitchenRun'].includes(it.type)) {
    range('Counter height', p.object.children[0].userData.counterHeight, 0.90, 0.94)
  }
}

function auditOrientation(p: Placed, placed: Placed[], W: Wall[], report: Report): void {
  const { item: it } = p
  if (it.type === 'bed' && p.room && !W.some((w) => fitsWall(p, w, 0.30))) {
    report('ORIENTATION', it.id, 'Bed head is more than 30 cm from a wall or faces across it.')
  }
  const isStool = it.type === 'barStool'
  const isDining = it.type === 'diningChair'
  if (!isStool && !isDining && !['sofa', 'armchair', 'sectional'].includes(it.type)) return
  const targets = isStool ? ['island', 'kitchenRun'] : isDining ? ['diningTable', 'diningSet', 'desk'] : ['coffeeTable', 'fireplace', 'tv']
  const nearby = placed.filter((q) => q.room === p.room && targets.includes(q.item.type)
    && Math.hypot(q.item.x - it.x, q.item.z - it.z) <= (isStool ? 2.2 : isDining ? 2.25 : 4))
  if (!nearby.length) return
  const faces = nearby.some((q) => {
    const [x, z] = localPoint(q.item, it.x, it.z)
    const closest = worldPoint(q.item, THREE.MathUtils.clamp(x, q.bounds.min[0], q.bounds.max[0]), THREE.MathUtils.clamp(z, q.bounds.min[2], q.bounds.max[2]))
    const [dx, dz] = localPoint(it, ...closest)
    return dz >= Math.hypot(dx, dz) * (isStool || isDining ? 0.5 : 0.15)
  })
  if (!faces) report('ORIENTATION', it.id, `Seat faces away from its nearby ${isStool ? 'counter' : isDining ? 'table or desk' : 'seating group or focal point'}.`, isStool || isDining ? 'error' : 'warning')
}

function insetFoot(p: Placed, amount: number): P[] {
  const { min, max } = p.bounds
  return rect(p.item, p.bounds, Math.min(amount, (max[0] - min[0]) * 0.49, (max[2] - min[2]) * 0.49))
}

/** Vertical spans occupied by closed mesh surfaces at one plan coordinate. */
function solidSpans(p: Placed, x: number, z: number): [number, number][] {
  const cast = (y: number, dy: number) => new THREE.Raycaster(
    new THREE.Vector3(x, y, z), new THREE.Vector3(0, dy, 0),
  ).intersectObject(p.object.children[0], true).filter(({ object }) => {
    for (let node: THREE.Object3D | null = object; node && node !== p.object; node = node.parent) {
      if (node.name.startsWith('staging:')) return false
    }
    return true
  })
  const top = cast(p.max + 0.04, -1), bottom = cast(p.min - 0.04, 1)
  return bottom.flatMap((face): [number, number][] => {
    const ceiling = top.findLast((hit) => hit.object === face.object && hit.point.y > face.point.y + 0.002)
    return ceiling ? [[face.point.y, ceiling.point.y]] : []
  })
}

function confirmedOverlap(a: Placed, b: Placed): boolean {
  const ab = new THREE.Box3().setFromObject(a.object), bb = new THREE.Box3().setFromObject(b.object)
  const { min, max } = ab.intersect(bb)
  if (max.x - min.x <= PENETRATION || max.z - min.z <= PENETRATION) return false
  const samples: P[] = []
  for (const u of [0.23, 0.5, 0.77]) for (const v of [0.23, 0.5, 0.77]) {
    const x = THREE.MathUtils.lerp(min.x, max.x, u), z = THREE.MathUtils.lerp(min.z, max.z, v)
    if (!inside(a, x, z, -0.005) || !inside(b, x, z, -0.005)) continue
    const spans = solidSpans(a, x, z)
    if (!spans.length) continue
    const hit = solidSpans(b, x, z).some(([lo, hi]) =>
      spans.some(([bottom, top]) => Math.min(hi, top) - Math.max(lo, bottom) > PENETRATION))
    if (!hit) continue
    if (samples.some(([u, v]) => Math.hypot(x - u, z - v) >= PENETRATION)) return true
    samples.push([x, z])
  }
  return false
}

function confirmedWallOverlap(p: Placed, X: Wall, level: LevelSpec, coords: number[]): boolean {
  const from = Math.max(0, Math.min(...coords)), to = Math.min(X.len, Math.max(...coords))
  if (to - from <= PENETRATION) return false
  for (const fraction of [0.2, 0.5, 0.8]) {
    const along = THREE.MathUtils.lerp(from, to, fraction)
    const x = X.a[0] + X.u[0] * along, z = X.a[1] + X.u[1] * along
    if (!inside(p, x, z, -PENETRATION)) continue
    // Intersect with wall solids in elevation. An open doorway is clear.
    const o = X.w.openings?.find((o) => Math.abs(o.at - along) < o.width / 2)
    const base = level.elevation, top = X.w.top ?? base + level.ceiling
    const solids = o ? [[base, base + o.sill], [base + o.head, top]] : [[base, top]]
    if (p.item.type === 'rug') return solids.some(([lo, hi]) => hi > p.min && lo < p.max)
    if (solidSpans(p, x, z).some(([lo, hi]) => solids.some(([a, b]) => Math.min(hi, b) - Math.max(lo, a) > PENETRATION))) return true
  }
  return false
}

function auditCollisions(placed: Placed[], W: Wall[], level: LevelSpec, report: Report): void {
  for (const p of placed) {
    const fp = insetFoot(p, PENETRATION)
    for (const X of W) {
      if (!overlap(fp, X.band) || p.min >= (X.w.top ?? level.elevation + level.ceiling) - PENETRATION) continue
      const coords = fp.map(([x, z]) => (x - X.a[0]) * X.u[0] + (z - X.a[1]) * X.u[1])
      const opening = X.w.openings?.find((o) => Math.min(...coords) >= o.at - o.width / 2 && Math.max(...coords) <= o.at + o.width / 2
        && p.min >= level.elevation + o.sill - CONTACT && p.max <= level.elevation + o.head + CONTACT)
      if (opening?.kind === 'opening') continue
      const solid = confirmedWallOverlap(p, X, level, coords)
      report('INTERPENETRATION', p.item.id, `${solid ? 'Solid geometry' : 'Footprint'} enters ${opening?.kind ?? 'wall'} ${opening?.id ?? X.w.id}.`,
        solid ? 'error' : 'warning')
    }
  }

  const solids = placed.filter((p) => !NON_SOLID.has(p.item.type) && p.item.y !== 'ceiling')
  for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) {
    const depth = Math.min(a.max, b.max) - Math.max(a.min, b.min)
    if (!overlap(insetFoot(a, PENETRATION / 2), insetFoot(b, PENETRATION / 2))) continue
    if (a.item.type === b.item.type && ['art', 'rug'].includes(a.item.type)
      && (a.item.type === 'rug' ? Math.abs(a.max - b.max) < 0.002 : depth > PENETRATION && Math.abs((a.item.rot ?? 0) - (b.item.rot ?? 0)) < 1
        && Math.abs(localPoint(a.item, b.item.x, b.item.z)[1]) < 0.002)) {
      report('FIXTURES', a.item.id, `Overlapping ${a.item.type} with ${b.item.id} can z-fight.`)
    }
    if (depth <= PENETRATION || NON_SOLID.has(a.item.type) || NON_SOLID.has(b.item.type)) continue
    const [island, stool] = a.item.type === 'island' ? [a, b] : [b, a]
    if (island.item.type === 'island' && stool.item.type === 'barStool') {
      const carcass = island.object.children[0].userData.baseFootprint
      const underside = island.object.position.y + island.object.children[0].userData.counterHeight - 0.04
      if (carcass && stool.max < underside + PENETRATION && insetFoot(stool, PENETRATION).every(([x, z]) => {
        const [u, v] = localPoint(island.item, x, z)
        return v >= carcass.maxZ && u >= carcass.minX && u <= carcass.maxX
      })) continue
    }
    if (confirmedOverlap(a, b)) {
      report('INTERPENETRATION', a.item.id, `Solid geometry penetrates ${b.item.id} (${b.item.type}) by more than 3 cm.`)
    } else if (!([a.item.type, b.item.type].includes('diningChair') &&
      [a.item.type, b.item.type].some((type) => type === 'diningTable' || type === 'desk'))) {
      report('INTERPENETRATION', a.item.id, `Bounding volumes overlap ${b.item.id} (${b.item.type}) by more than 3 cm.`, 'warning')
    }
  }
  const rooms = level.rooms.map((r) => ({ r, poly: r.poly.map((id) => level.corners[id]) }))
  const openings = openingZones(W, (x, z) => rooms.find(({ poly }) => pointInPoly(x, z, poly)))
  const obstacles = solids.filter((p) => p.min - p.floor < 1.9 && p.max - p.floor > 0.11).map((p) => ({ p, foot: insetFoot(p, PENETRATION) }))
  for (const zone of openings) {
    if (!PASSAGE.includes(zone.o.kind) || zone.o.sill > 0.05) continue
    const { X, o, side } = zone
    const sweep = doorSwing(zone)
    const hits = (area: P[]) => obstacles.filter(({ foot }) => overlap(area, foot))
    if (sweep) for (const { p } of hits(sweep)) report('INTERPENETRATION', p.item.id, `Footprint enters swing of ${o.id}.`, 'warning')
    // When the opening itself is narrower than the staging target, check its entire clear width.
    const width = Math.min(o.width, EGRESS)
    const lanes = Math.ceil((o.width - width) / 0.10)
    const starts = Array.from({ length: lanes + 1 }, (_, i) =>
      o.at - o.width / 2 + (o.width - width) * i / Math.max(1, lanes))
    const choices = starts.map((start) => hits(faceRect(X, start, start + width, side, EGRESS, 0.01)))
    if (choices.every((items) => items.length)) {
      const tightest = choices.reduce((a, b) => a.length <= b.length ? a : b)
      const blockedThreshold = starts.every((start) => {
        const points = [0.25, 0.5, 0.75].map((fraction) => start + fraction * width)
        return points.every((s) => {
          const d = side * (X.t / 2 + 0.12)
          const x = X.a[0] + X.u[0] * s + X.n[0] * d, z = X.a[1] + X.u[1] * s + X.n[1] * d
          return tightest.some(({ p }) => inside(p, x, z) && solidSpans(p, x, z).some(([lo, hi]) => hi - lo > 0.10))
        })
      })
      report('INTERPENETRATION', o.id, `No ${meters(width)} clear approach. In the lane: ${tightest.map(({ p }) => p.item.id).join(', ')}.`,
        blockedThreshold ? 'error' : 'warning')
    }
  }
}

export async function auditInterior(authored: HomeSpec, tier: 'low' | 'high' = 'low') {
  const spec = normalizeSpec(authored)
  const ground = makeGround(spec.site, spec.site.boundary ? Object.values(spec.levels[0].corners) : undefined)
  const lib = new MaterialLibrary()
  lib.applyFinishes(spec.finishes)
  const home = buildHome(spec, lib, ground)
  const root = await placeFurniture(spec, lib, home, ground, { batch: false, configurableKitchen: true, tier })
  root.updateMatrixWorld(true)
  const issues: Issue[] = []
  const floor = []
  let objects = 0
  const layout = new Map(root.children.map((holder) => [holder.userData.item as string, holder]))
  try {
    for (const level of spec.levels) {
      const report: Report = (category, item, detail, severity = 'error') => issues.push({ category, severity, item, detail, level: level.id })
      const W = walls(level)
      const placed = [...spec.furniture ?? [], ...interiorDownlights(spec)]
        .filter((p) => (p.level ?? spec.levels[0].id) === level.id).flatMap((item): Placed[] => {
        const object = layout.get(item.id)
        if (!object) {
          report('FIXTURES', item.id, `No renderable geometry for ${item.type}.`)
          return []
        }
        const model = object.children[0]
        const furniture = model.children.filter((p) => !p.name.startsWith('staging:'))
        const box = new THREE.Box3()
        for (const child of furniture) box.union(new THREE.Box3().setFromObject(child))
        if (box.isEmpty()) {
          report('FIXTURES', item.id, 'Empty geometry.')
          return []
        }
        const rotation = new THREE.Quaternion()
        const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert()
        const local = new THREE.Box3()
        for (const child of furniture) {
          child.traverse((mesh) => {
            if (!(mesh instanceof THREE.Mesh)) return
            if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
            local.union(mesh.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)))
          })
        }
        // The holder supplies the final pose after support and wall snapping.
        object.getWorldQuaternion(rotation)
        const angle = THREE.MathUtils.radToDeg(2 * Math.atan2(rotation.y, rotation.w))
        const it = { ...item, x: object.position.x, z: object.position.z, rot: angle }
        const bounds = itemBounds(local)
        const room = home.rooms.find((r) => r.level === level.id && pointInPoly(it.x, it.z, r.poly))
        return [{ item: it, object, bounds, min: box.min.y, max: box.max.y,
          floor: baseHeight(spec, home, ground, it.x, it.z, level.id), room: room?.id }]
      })
      objects += placed.length
      for (const room of measureEmptyFloor(spec, level, W, placed)) {
        floor.push({ level: level.id, ...room })
        if (room.flags.length) report('EMPTY FLOOR', room.id,
          `${room.flags.join(', ')}. ${Math.round(room.freeFraction * 100)}% free floor, largest bare square ${room.bare.square.toFixed(2)} m.`, 'warning')
      }
      for (const p of placed) {
        auditSupport(p, placed, W, report)
        auditOrientation(p, placed, W, report)
        auditScale(p, report)
        auditFixture(p, placed, spec, report)
        p.object.traverse((node) => {
          if ((!node.userData.tabletopContact && node.name !== 'staging:bedside-lamp') || !(node instanceof THREE.Group)) return
          const box = new THREE.Box3().setFromObject(node)
          if (box.isEmpty()) return
          const c = box.getCenter(new THREE.Vector3())
          if (!supportedAt(p.object, c.x, box.min.y, c.z) && TOPS.has(p.item.type)) {
            report('FLOATING', p.item.id, `${node.name} has no support at its footprint centre.`, 'warning')
          }
        })
      }
      auditCollisions(placed, W, level, report)
      for (const frame of home.wallFrames.get(level.id) ?? []) for (const op of frame.wall.openings ?? []) {
        if (op.kind === 'opening') continue
        const geometry = new GeoBuilder()
        const exterior = frame.exterior && !op.interior
        buildOpening(geometry, frame, op, level.elevation, exterior)
        if (![...geometry.buckets].some(([name, bucket]) => /frame|baseboard|trim/.test(name) && bucket.vcount >= 24)) {
          report('FIXTURES', op.id, `${op.kind} has no trim or frame geometry.`)
        }
      }
    }
    return { home: spec.id, style: spec.finishes.interior, tier, levels: spec.levels.map(({ id }) => id), objects, issues, floor }
  } finally {
    home.dispose()
  }
}

/** Each selectable package has its own furniture geometry and must pass independently. */
export function interiorCases(publicOnly = false): HomeSpec[] {
  return HOMES.filter((home) => !publicOnly || !hasLaInteriors(home))
    .flatMap((home) => interiorPackages(home).map(({ id }) => packageSpec(home, id)))
}

export async function auditCollection(tier: 'low' | 'high' = 'low', publicOnly = false, home?: string) {
  const results: Awaited<ReturnType<typeof auditInterior>>[] = []
  for (const spec of interiorCases(publicOnly)) {
    if (home && spec.id !== home) continue
    results.push(await auditInterior(spec, tier))
  }
  return results
}
