// Run with Node 22.18+ to refresh the public marketing data from the app's HomeSpecs.
import { readFileSync, writeFileSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'

const source = new URL('../../live/src/', import.meta.url)
registerHooks({
  load(url, context, nextLoad) {
    // The shared materials module imports client-only palettes. The public
    // swatches come from its public catalogs, so skip the private module.
    if (url === new URL('model/homes/laRebuildStyles.ts', source).href) {
      return { format: 'module', shortCircuit: true, source: 'export const LA_REBUILD_STYLES = []' }
    }
    if (url.startsWith(source.href) && url.endsWith('/engine/materials.ts')) {
      const code = readFileSync(new URL(url), 'utf8')
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(code, { mode: 'transform' }) }
    }
    return nextLoad(url, context)
  },
  resolve(specifier, context, nextResolve) {
    // Vite resolves the app's extensionless TypeScript imports. Do the same for
    // the files read by this generator without including the app's home registry.
    if (context.parentURL?.startsWith(source.href) && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const { woodland } = await import(new URL('model/homes/woodland.ts', source))
const { modernFarmhouse } = await import(new URL('model/homes/modernFarmhouse.ts', source))
const { aspen } = await import(new URL('model/homes/aspen.ts', source))
const { desertOne } = await import(new URL('model/homes/desertOne.ts', source))
const { desertThree } = await import(new URL('model/homes/desertThree.ts', source))
const { SIDING_FINISHES, METAL_FINISHES, STUCCO_FINISHES, TRIM_FINISHES, DOOR_FINISHES, INTERIOR_PALETTES, FRAME_COLORS } =
  await import(new URL('engine/materials.ts', source))
const { DEFAULT_EXT_THICKNESS, DEFAULT_INT_THICKNESS } = await import(new URL('model/spec.ts', source))

const finishNames = {
  siding: 'Wood siding', metal: 'Metal panels', stucco: 'Stucco', roof: 'Roof',
  trim: 'Trim & posts', frames: 'Window frames', door: 'Front door', interior: 'Interior palette',
}
const catalogs = {
  siding: SIDING_FINISHES, metal: METAL_FINISHES, roof: METAL_FINISHES, stucco: STUCCO_FINISHES,
  trim: TRIM_FINISHES, door: DOOR_FINISHES, interior: INTERIOR_PALETTES,
  frames: Object.fromEntries(Object.entries(FRAME_COLORS).map(([id, color]) => [id, { label: id[0].toUpperCase() + id.slice(1), color }])),
}
const woodColors = {
  'natural-cedar': '#bd7d4a', 'smoked-oak': '#786b5c', charcoal: '#393735',
  weathered: '#a8a194', 'arctic-white': '#fbf9f3',
}
const round = value => Math.round(value * 1000) / 1000
const area = points => {
  const twice = points.reduce((sum, [x, z], index) => {
    const [nextX, nextZ] = points[(index + 1) % points.length]
    return sum + x * nextZ - nextX * z
  }, 0)
  return Math.abs(twice) / 2
}
const extent = values => Math.max(...values) - Math.min(...values)

// Find the tightest rotated rectangle for rooms such as Aspen's angled ADU.
function dimensions(points) {
  let best = [Infinity, Infinity]
  points.forEach(([x, z], index) => {
    const [nextX, nextZ] = points[(index + 1) % points.length]
    const angle = Math.atan2(nextZ - z, nextX - x)
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const width = extent(points.map(([px, pz]) => px * cos + pz * sin))
    const depth = extent(points.map(([px, pz]) => pz * cos - px * sin))
    if (width * depth < best[0] * best[1] - 1e-8) best = [width, depth]
  })
  return best.map(round)
}

function plan(level) {
  const rooms = level.rooms.filter(room => room.floorVisible !== false).map(room => {
    const points = room.poly.map(id => level.corners[id])
    return {
      id: room.id, name: room.name, kind: room.kind, points: points.map(point => point.map(round)),
      dimensions: dimensions(points), area: round(area(points)),
    }
  })
  const walls = level.walls.filter(wall => !wall.low).map(wall => {
    const a = level.corners[wall.a]
    const b = level.corners[wall.b]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const at = distance => a.map((start, axis) => round(start + (b[axis] - start) * Math.max(0, Math.min(1, distance / length))))
    return {
      a: a.map(round), b: b.map(round),
      thickness: wall.thickness ?? (wall.outside ? DEFAULT_EXT_THICKNESS : DEFAULT_INT_THICKNESS),
      openings: (wall.openings ?? []).map(opening => ({
        kind: opening.kind, a: at(opening.at - opening.width / 2), b: at(opening.at + opening.width / 2),
      })),
    }
  })
  return { id: level.id, name: level.name, elevation: level.elevation, rooms, walls }
}

function finishGroups(home) {
  return home.finishOptions.map(key => ({
    name: finishNames[key],
    options: Object.entries(catalogs[key]).map(([id, finish]) => ({
      name: finish.label,
      color: key === 'siding' ? woodColors[id]
        : key === 'interior' ? [finish.fabric, finish.cabinetTint, finish.wall]
        : key === 'door' && finish.wood ? '#bc9568' : finish.color,
      standard: id === home.finishes[key],
    })),
  }))
}

const collection = [
  [woodland, 'Canyon living'], [modernFarmhouse, 'Farmhouse'], [aspen, 'Hillside modern'],
  [desertOne, 'Compact living'], [desertThree, 'Desert modern'],
]
const data = collection.map(([home, style]) => ({
  id: home.id, name: home.name, style, tagline: home.tagline, description: home.description,
  area: home.facts.sqft, beds: home.facts.beds, baths: home.facts.baths, stories: home.facts.stories,
  features: home.facts.extra ?? [],
  levels: home.levels.map(plan),
  finishes: finishGroups(home),
  view: home.views.find(view => view.mode === 'orbit')?.id,
}))
writeFileSync(new URL('../../site/demo/public/studio/data/homes.json', import.meta.url), JSON.stringify(data) + '\n')
