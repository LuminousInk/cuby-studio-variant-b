import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { studio } from './studio.mjs'
import { displayPath, readHome, userHomes, withHomeLock, writeHome } from './storage.mjs'

const { HOMES } = await studio('model/homes/index.ts')
const builtins = new Map(HOMES.filter((home) => home.id !== 'la-rebuild').map((home) => [home.id, home]))
const { archToHome, homeToArch } = await studio('model/arch.ts')
const { archExamples } = await studio('model/archExamples.ts')
const { planHome, updatePlanGeometry, insidePlan, planArea } = await studio('model/planHome.ts')
const { addTracedRoom } = await studio('editor/drawingImport.ts')
const { addWall, addFurniture, wallLength, uid, OPENING_DEFAULTS } = await studio('editor/ops.ts')
const { normalizeSpec } = await studio('builder/normalize.ts')
const { CATALOG, catalogItem, ITEM_FINISHES } = await studio('furniture/catalog.ts')
const { SIDING_FINISHES, METAL_FINISHES, STUCCO_FINISHES, TRIM_FINISHES, DOOR_FINISHES, INTERIOR_PALETTES } = await studio('engine/materials.ts')
const { lintHome } = await studio('model/lint.ts')
const { furnishRooms } = await studio('layout/furnish.ts')

export const openingKinds = Object.keys(OPENING_DEFAULTS)
export const furnitureTypes = CATALOG.map((entry) => entry.type)
export const planExamples = ['cottage', 'three-bed', 'courtyard']
const exampleByName = new Map(planExamples.map((name, i) => [name, archExamples[i].source]))
const finishes = {
  siding: Object.keys(SIDING_FINISHES), metal: Object.keys(METAL_FINISHES), stucco: Object.keys(STUCCO_FINISHES),
  roof: Object.keys(METAL_FINISHES), trim: Object.keys(TRIM_FINISHES), frames: ['black', 'bronze', 'white', 'wood'],
  door: Object.keys(DOOR_FINISHES), interior: Object.keys(INTERIOR_PALETTES),
}
export const materialFamilies = [...Object.keys(finishes), 'cladding', 'floor', 'fabric', 'wood']
const claddings = ['siding', 'board', 'batten', 'metal', 'stucco', 'stone', 'panel', 'concrete']
const floors = ['wood', 'tile', 'stone', 'concrete', 'carpet', 'deck']
export const roomKinds = ['living', 'kitchen', 'dining', 'bed', 'bath', 'hall', 'closet', 'garage', 'office', 'laundry', 'gym', 'entry']

const isNumber = (x) => typeof x === 'number' && Number.isFinite(x)
const isVector = (p, length) => Array.isArray(p) && p.length === length && p.every(isNumber)
const isPoint = (p) => isVector(p, 2)
const isRecord = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const idOf = (x) => isRecord(x) && typeof x.id === 'string' && !!x.id
const uniqueIds = (items) => Array.isArray(items) && items.every(idOf) && new Set(items.map(({ id }) => id)).size === items.length

function assertHome(home, id) {
  const bad = () => { throw new Error(`“${id}.json” needs valid Cuby HomeSpec geometry, finishes and views.`) }
  if (!isRecord(home) || home.id !== id || typeof home.name !== 'string' || !isRecord(home.finishes) || !isRecord(home.site) ||
    !isRecord(home.facts) || !Array.isArray(home.finishOptions) || !uniqueIds(home.views) || !home.views.length ||
    !uniqueIds(home.roofs) || !uniqueIds(home.levels) || !home.levels.length || home.levels.length > 12) bad()
  if (Object.keys(finishes).some((key) => typeof home.finishes[key] !== 'string') ||
    !home.views.every((v) => ['orbit', 'walk', 'plan'].includes(v.mode) && isVector(v.pos, 3) && isVector(v.target, 3)) ||
    !home.roofs.every((r) => ['flat', 'shed', 'gable'].includes(r.kind) && [r.x, r.z, r.w, r.d, r.eave, r.ridge].every(isNumber) &&
      r.w > 0 && r.d > 0 && isRecord(r.overhang) && ['n', 's', 'e', 'w'].every((key) => isNumber(r.overhang[key])))) bad()
  for (const L of home.levels) {
    if (!isRecord(L.corners) || !Object.values(L.corners).every(isPoint) || !isNumber(L.elevation) || !isNumber(L.ceiling) ||
      !uniqueIds(L.walls) || !uniqueIds(L.rooms) || typeof L.name !== 'string') bad()
    const hasCorner = (id) => typeof id === 'string' && Object.hasOwn(L.corners, id)
    for (const w of L.walls) {
      if (!hasCorner(w.a) || !hasCorner(w.b) || wallLength(L, w) < 0.01 || (w.openings !== undefined &&
        (!uniqueIds(w.openings) || !w.openings.every((o) => openingKinds.includes(o.kind) && [o.at, o.width, o.sill, o.head].every(isNumber))))) bad()
    }
    for (const r of L.rooms) if (typeof r.name !== 'string' || !roomKinds.includes(r.kind) ||
      !Array.isArray(r.poly) || r.poly.length < 3 || !r.poly.every(hasCorner)) bad()
    if (L.stairs !== undefined && (!uniqueIds(L.stairs) || !L.stairs.every((s) => isPoint(s.from) && isPoint(s.to) && isNumber(s.width)))) bad()
    if (L.dimensions !== undefined && (!Array.isArray(L.dimensions) || !L.dimensions.every((d) =>
      isRecord(d) && isPoint(d.a) && isPoint(d.b) && isNumber(d.offset) && (d.text === undefined || typeof d.text === 'string')))) bad()
  }
  const ids = new Set(home.levels.map((L) => L.id))
  if (home.furniture !== undefined && (!uniqueIds(home.furniture) ||
    !home.furniture.every((it) => typeof it.type === 'string' && isNumber(it.x) && isNumber(it.z) &&
      (it.level === undefined || ids.has(it.level)) && (it.y === undefined || it.y === 'ceiling' || isNumber(it.y)) &&
      (it.imported === undefined || (isRecord(it.imported) && Array.isArray(it.imported.size) &&
        it.imported.size.length === 3 && it.imported.size.every(isNumber)))))) bad()
}

export async function getHome(id) {
  if (builtins.has(id)) return { home: builtins.get(id) }
  const result = await readHome(id)
  assertHome(result.home, id)
  return result
}

export async function listHomes() {
  const summarize = ({ id, name, facts }) => ({ id, name, beds: facts.beds, baths: facts.baths, stories: facts.stories })
  const saved = []
  for (const id of await userHomes()) {
    if (builtins.has(id) || id === 'la-rebuild') continue
    try {
      const { home, path } = await getHome(id)
      saved.push({ ...summarize(home), path: displayPath(path) })
    } catch { saved.push({ id, error: 'This file is not a valid Cuby home.' }) }
  }
  return { collection: [...builtins.values()].map(summarize), userHomes: saved }
}

export function convertArch(arch, id) {
  const result = archToHome(arch, id)
  if (!result.home) return { ...result, why: 'Fix the marked line and validate the plan again.', failed: true }
  return { ...result, why: 'Converted millimetre centre-lines to metres and prepared roofs and views around the plan.' }
}

export async function exportArch(id) {
  const { home } = await getHome(id)
  return { ...homeToArch(home), why: 'Wrote the authored levels, room outlines, wall runs and hosted openings as editable text.' }
}

async function measureFurniture() {
  await studio('test/domStub.ts')
  const { furnitureBounds } = await studio('editor/furnitureBounds.ts')
  const require = createRequire(new URL('../../live/package.json', import.meta.url))
  const { MeshStandardMaterial } = await import(pathToFileURL(join(dirname(require.resolve('three')), 'three.module.js')))
  const material = new MeshStandardMaterial()
  return furnitureBounds(new Proxy({}, { get: () => material }))
}

const floorAt = (home, id, x, z) => {
  const surface = home.platforms?.find((p) => (!p.level || p.level === id) && insidePlan([x, z], p.poly))
  return surface?.top ?? home.levels.find((L) => L.id === id)?.elevation ?? 0
}

async function layoutLint(home, bounds) {
  const levels = home.levels.filter((L) => {
    const corners = Object.values(L.corners)
    if (!corners.length || !L.rooms.length) return false
    const xs = corners.map(([x]) => x), zs = corners.map(([, z]) => z)
    const area = (Math.max(...xs) - Math.min(...xs) + 2) * (Math.max(...zs) - Math.min(...zs) + 2)
    return area <= 2500 && L.rooms.length <= 100
  })
  const limited = home.levels.filter((L) => L.rooms.length && !levels.includes(L))
  const measure = bounds ?? await measureFurniture()
  const scan = limited.length ? { ...home, levels: home.levels.map((L) =>
    limited.includes(L) ? { ...L, rooms: [] } : L) } : home
  const layout = lintHome(normalizeSpec(scan), {
    bounds: measure,
    floorAt: (id, x, z) => floorAt(home, id, x, z),
    baseY: (it) => {
      if (isNumber(it.y)) return it.y
      const id = it.level ?? home.levels[0].id
      const L = home.levels.find((level) => level.id === id)
      const ground = floorAt(home, id, it.x, it.z)
      return it.y === 'ceiling' ? ground + (L?.ceiling ?? 2.65) - (measure(it)?.max[1] ?? 0) : ground
    },
  })
  return [...layout, ...limited.map((L) => ({ rule: 'scan-limit', level: L.id,
    msg: 'This level exceeds the detailed circulation scan size. Review clearances in the studio.' }))]
}

export async function validateHome(id) {
  const { home } = await getHome(id)
  const { diagnostics } = archToHome(homeToArch(home).arch, id)
  const layout = await layoutLint(home)
  return { valid: !diagnostics.some(({ severity }) => severity === 'error'), diagnostics, layout,
    why: 'Checked storey heights, wall hosts and openings, then measured furniture clearance and room access.' }
}

export async function createHome({ id, name, arch, example, template }) {
  if (builtins.has(id) || id === 'la-rebuild') throw new Error('Choose an ID different from the collection homes.')
  if ([arch, example, template].filter(Boolean).length > 1) throw new Error('Choose one of arch, example or template.')
  let home, diagnostics = []
  if (template) {
    const builtin = builtins.get(template)
    if (!builtin) throw new Error('Use list_homes to pick a public collection template.')
    home = { ...structuredClone(builtin), id, name: name ?? builtin.name, collection: 'My homes' }
  } else if (arch || example) {
    const result = convertArch(arch ?? exampleByName.get(example), id)
    if (result.failed) return result
    home = { ...result.home, name: name ?? result.home.name }
    diagnostics = result.diagnostics
  } else {
    const levels = [{ id: 'ground', name: 'Ground floor', elevation: 0.25, ceiling: 2.65, corners: {}, walls: [], rooms: [] }]
    home = planHome(id, name ?? 'New home', levels)
  }
  const path = await writeHome(id, home, true)
  return { id, name: home.name, path: displayPath(path), levels: home.levels.map(({ id }) => id), facts: home.facts, diagnostics,
    why: template ? 'Copied the template into an editable file.' : 'Saved the measured plan as HomeSpec JSON so the studio can open it.' }
}

const levelFor = (home, level) => {
  const L = level ? home.levels.find((L) => L.id === level) : home.levels[0]
  if (!L) throw new Error(`No level “${level}”. Use get_home to see the level IDs.`)
  return L
}
const selected = (items, id, kind) => {
  const item = items?.find((x) => x.id === id)
  if (!item) throw new Error(`No ${kind} “${id}” on this home or level.`)
  return item
}
const edit = (id, change) => {
  if (builtins.has(id) || id === 'la-rebuild') throw new Error('Collection homes are read-only. Use create_home with a template to make a copy.')
  return withHomeLock(id, async () => {
    const { home } = await getHome(id)
    const result = await change(home)
    const { home: next, ...data } = result
    if (next === home) return data
    const path = await writeHome(id, next)
    return { ...data, path: displayPath(path) }
  })
}
const editGeometry = (home, before) => updatePlanGeometry(home, !before.roofs.length || before.roofs.every((r) => /^roof(?:-\d+)?$/.test(r.id) && r.kind === 'flat'))

export const addRoom = ({ id, level, name, kind, polygon }) => edit(id, (home) => {
  const L = levelFor(home, level)
  const result = addTracedRoom(home, L.id, polygon)
  if (!result) throw new Error('A room needs a simple outline of at least 0.25 m² with corners at least 0.1 m apart.')
  const room = result.spec.levels.find((candidate) => candidate.id === L.id).rooms.at(-1)
  Object.assign(room, { name, kind })
  return { home: editGeometry(result.spec, home), level: L.id, room: room.id, areaM2: +planArea(polygon).toFixed(2),
    why: 'Marked the usable floor area and room purpose. Add its enclosing walls with add_wall where needed.' }
})

export const addHomeWall = ({ id, level, a, b, thickness, outside }) => edit(id, (home) => {
  const L = levelFor(home, level)
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) throw new Error('Wall ends must be at least 0.1 m apart.')
  const next = addWall(home, L.id, a, b, { ...(thickness ? { thickness } : {}), ...(outside ? { outside } : {}) })
  const levelAfter = next.levels.find((L2) => L2.id === L.id)
  const w = levelAfter.walls.at(-1)
  if (L.walls.length === levelAfter.walls.length) throw new Error('The wall snapped to a single point. Move an end farther away.')
  if (L.walls.some((v) => (v.a === w.a && v.b === w.b) || (v.a === w.b && v.b === w.a))) throw new Error('A wall already connects these two corners.')
  return { home: editGeometry(next, home), wall: w.id, level: L.id, lengthM: +wallLength(levelAfter, w).toFixed(3),
    why: `Added a ${outside ? 'perimeter wall with an exterior face' : 'partition'} following the supplied centre-line.` }
})

export const addHomeOpening = ({ id, level, wall, kind, at, width, sill, head, swing, hinge }) => edit(id, (home) => {
  const L = levelFor(home, level), w = selected(L.walls, wall, 'wall'), defaults = OPENING_DEFAULTS[kind], run = wallLength(L, w)
  const opening = { ...defaults, id: uid('opening'), at, width: width ?? defaults.width, sill: sill ?? defaults.sill,
    head: head ?? defaults.head, ...(swing ? { swing } : {}), ...(hinge ? { hinge } : {}) }
  if (at - opening.width / 2 < -1e-8 || at + opening.width / 2 > run + 1e-8)
    throw new Error(`This opening extends beyond the ${run.toFixed(2)} m wall. Reduce its width or move its centre.`)
  if (opening.head <= opening.sill || opening.head > (w.top ?? L.elevation + L.ceiling) - L.elevation + 1e-8)
    throw new Error('The head must be above the sill and within the wall height.')
  if (w.openings?.some((o) => Math.abs(o.at - at) + 1e-8 < (o.width + opening.width) / 2 && o.head > opening.sill && o.sill < opening.head))
    throw new Error('The opening overlaps another opening. Choose a clear part of the wall.')
  w.openings = [...(w.openings ?? []), opening]
  return { home: { ...home }, level: L.id, wall, opening: opening.id, widthM: opening.width,
    why: 'Fit the opening wholly inside the host wall and checked horizontal and vertical clearance.' }
})

export const placeFurniture = ({ id, level, type, x, z, rotation }) => edit(id, async (home) => {
  const L = levelFor(home, level)
  const surface = L.rooms.some((r) => r.floorVisible !== false && insidePlan([x, z], r.poly.map((id) => L.corners[id]))) ||
    home.platforms?.some((p) => (!p.level || p.level === L.id) && insidePlan([x, z], p.poly))
  if (!surface) throw new Error('Place the item on a room floor or deck on the chosen level.')
  const entry = CATALOG.find((item) => item.type === type)
  const { id: _temporary, ...item } = catalogItem(entry, [x, z], L.id, '')
  const next = addFurniture(home, { ...item, rot: rotation ?? 0, p: { ...item.p, wallSnap: false } })
  const bounds = await measureFurniture()
  const before = new Set((await layoutLint(home, bounds)).map((v) => JSON.stringify(v)))
  const added = (await layoutLint(next.spec, bounds)).filter((v) => !before.has(JSON.stringify(v)))
  if (added.length) throw new Error(added.slice(0, 3).map(({ msg }) => msg).join(' '))
  return { home: next.spec, level: L.id, item: next.id, why: 'Placed the catalog item at the measured position and checked clearance.' }
})

export const setMaterial = ({ id, level, family, finish, wall, room, item }) => edit(id, (home) => {
  if ([wall, room, item].filter(Boolean).length > 1) throw new Error('Choose one material target.')
  const check = (options) => {
    if (!options.includes(finish)) throw new Error(`Choose a ${family} finish from: ${options.join(', ')}.`)
  }
  if (wall) {
    if (family !== 'cladding') throw new Error('For a wall use the cladding family.')
    check(claddings)
    selected(levelFor(home, level).walls, wall, 'wall').cladding = finish
  } else if (room) {
    if (family !== 'floor') throw new Error('For a room use the floor family.')
    check(floors)
    selected(levelFor(home, level).rooms, room, 'room').floor = finish
  } else if (item) {
    if (!Object.hasOwn(ITEM_FINISHES, family)) throw new Error('For furniture use fabric, wood or metal.')
    check(Object.keys(ITEM_FINISHES[family]))
    const furniture = selected(home.furniture, item, 'furniture item')
    furniture.p = { ...furniture.p, [`${family}Finish`]: finish }
  } else {
    if (!Object.hasOwn(finishes, family)) throw new Error('A cladding, floor or furniture finish needs a target ID.')
    check(finishes[family])
    home.finishes[family] = finish
  }
  return { home: { ...home }, family, finish, why: `Applied “${finish}” using the studio’s ${family} palette.` }
})

export const furnish = ({ id }) => edit(id, async (home) => {
  const { home: next, added, rooms } = await furnishRooms(home, await measureFurniture())
  return { home: next, added, rooms, why: 'Measured empty rooms and used their clear floor, openings and interior palette to choose and position catalog pieces.' }
})
