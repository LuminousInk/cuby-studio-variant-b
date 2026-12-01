import type { Finishes, HomeSpec, LevelSpec, RoofSpec, V2 } from './spec'

export const PLAN_FINISHES: Finishes = {
  siding: 'natural-cedar', metal: 'charcoal', stucco: 'chalk', roof: 'charcoal',
  trim: 'black', frames: 'black', door: 'black', interior: 'light-oak',
}

export function planHome(id: string, name: string, levels: LevelSpec[], finishes = PLAN_FINISHES): HomeSpec {
  const site: HomeSpec['site'] = { climate: 'palisades', ground: 'lawn', sky: 'day', sunAzimuth: 225, sunElevation: 42 }
  return updatePlanGeometry({
    id, name, collection: 'My homes', tagline: 'Custom plan', description: 'A home built from your own plan.',
    facts: { beds: 0, baths: 0, sqft: 0, width: '', depth: '', stories: levels.length },
    finishOptions: Object.keys(finishes) as (keyof Finishes)[], finishes: { ...finishes }, site, levels, roofs: [], views: [],
  }, true)
}

function bounds(points: V2[]) {
  if (!points.length) return { x0: -2.5, z0: -2.5, x1: 2.5, z1: 2.5 }
  return {
    x0: Math.min(...points.map((p) => p[0])), x1: Math.max(...points.map((p) => p[0])),
    z0: Math.min(...points.map((p) => p[1])), z1: Math.max(...points.map((p) => p[1])),
  }
}

export function planArea(poly: V2[]) {
  return Math.abs(poly.reduce((area, [x, z], i) => {
    const [u, v] = poly[(i + 1) % poly.length]
    return area + x * v - z * u
  }, 0)) / 2
}

export function insidePlan([x, z]: V2, poly: V2[]) {
  return poly.reduce((inside, [x0, z0], i) => {
    const [x1, z1] = poly[(i + 1) % poly.length]
    return (z0 > z) !== (z1 > z) && x < (x1 - x0) * (z - z0) / (z1 - z0) + x0 ? !inside : inside
  }, false)
}

function roofFor(id: string, elevation: number, x0: number, z0: number, x1: number, z1: number, overhang: number): RoofSpec {
  return {
    id, kind: 'flat', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0,
    eave: elevation, ridge: elevation, dir: 's', overhang: { n: overhang, s: overhang, e: overhang, w: overhang },
  }
}

function defaultRoofs(levels: LevelSpec[]): RoofSpec[] {
  const layers = levels.map((L) => L.rooms.map((r) => r.poly.map((id) => L.corners[id])))
  const points = layers.flat(2)
  const xs = [...new Set(points.map(([x]) => x))].sort((a, b) => a - b)
  const zs = [...new Set(points.map(([, z]) => z))].sort((a, b) => a - b)
  const orthogonal = xs.length * zs.length <= 4096 && layers.every((rooms) => rooms.every((poly) =>
    poly.every(([x, z], i) => x === poly[(i + 1) % poly.length][0] || z === poly[(i + 1) % poly.length][1])))
  if (orthogonal && points.length) {
    const rectangles: { level: number; x0: number; z0: number; x1: number; z1: number }[] = []
    let previous = new Map<string, (typeof rectangles)[number]>()
    for (let j = 1; j < zs.length; j++) {
      const row = xs.slice(1).map((x, i) =>
        layers.findLastIndex((rooms) => rooms.some((poly) => insidePlan([(xs[i] + x) / 2, (zs[j - 1] + zs[j]) / 2], poly))))
      const current = new Map<string, (typeof rectangles)[number]>()
      for (let i = 0, end = 0; i < row.length; i = end) {
        for (end = i + 1; end < row.length && row[end] === row[i]; end++) { /* contiguous roof span */ }
        const level = row[i]
        if (level < 0) continue
        const key = [level, i, end].join('/')
        const rect = previous.get(key) ?? { level, x0: xs[i], z0: zs[j - 1], x1: xs[end], z1: zs[j] }
        if (!previous.has(key)) rectangles.push(rect)
        rect.z1 = zs[j]
        current.set(key, rect)
      }
      previous = current
    }
    return rectangles.map(({ level, x0, z0, x1, z1 }, i) =>
      roofFor(`roof-${i + 1}`, levels[level].elevation + levels[level].ceiling, x0, z0, x1, z1, rectangles.length === 1 ? 0.24 : 0))
  }
  const top = levels.findLast((L) => L.walls.length || L.rooms.length)
  if (!top) return []
  const { x0, z0, x1, z1 } = bounds(Object.values(top.corners))
  return x1 > x0 && z1 > z0 ? [roofFor('roof', top.elevation + top.ceiling, x0, z0, x1, z1, 0.24)] : []
}

export function updatePlanGeometry(spec: HomeSpec, rebuildRoofs: boolean): HomeSpec {
  const points = spec.levels.flatMap((L) => Object.values(L.corners))
  const { x0, z0, x1, z1 } = bounds(points)
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2
  const w = x1 - x0, d = z1 - z0
  const span = Math.max(w, d, 5)
  const top = Math.max(...spec.levels.map((L) => L.elevation + L.ceiling))
  const rooms = spec.levels.flatMap((L) => L.rooms.map((r) => ({ kind: r.kind, area: r.floorVisible === false ? 0 : planArea(r.poly.map((id) => L.corners[id])) })))
  const measure = (m: number) => {
    const inches = Math.round(m / 0.0254)
    return `${Math.floor(inches / 12)}′-${inches % 12}″`
  }
  return {
    ...spec,
    facts: {
      beds: rooms.filter((r) => r.kind === 'bed').length, baths: rooms.filter((r) => r.kind === 'bath').length,
      sqft: Math.round(rooms.reduce((sum, r) => sum + r.area, 0) * 10.7639), stories: spec.levels.length,
      width: points.length ? measure(w) : '', depth: points.length ? measure(d) : '',
    },
    roofs: rebuildRoofs ? defaultRoofs([...spec.levels].sort((a, b) => a.elevation - b.elevation)) : spec.roofs,
    views: [
      { id: 'hero', name: 'Exterior', mode: 'orbit', pos: [x + span, top * 0.6 + span * 0.45, z + span * 1.2], target: [x, top * 0.35, z] },
      { id: 'aerial', name: 'Aerial', mode: 'orbit', pos: [x + span * 0.65, top + span * 1.1, z + span * 0.85], target: [x, 0, z] },
    ],
  }
}
