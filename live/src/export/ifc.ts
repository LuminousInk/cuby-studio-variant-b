import { signedArea } from '../builder/geo'
import type { WallFrame } from '../builder/walls'
import type { V2, V3 } from '../model/spec'
import { EPS, length, stairRun, sub, wallFootprint, wallPoint, words } from './geometry'
import type { ExportModel } from './geometry'
import { doorType } from './plan'

const nullValue = '$'
const list = (values: string[]) => '(' + values.join(',') + ')'
const num = (value: number) => {
  if (!Number.isFinite(value)) throw new Error('An IFC coordinate or quantity is invalid.')
  const rounded = value.toFixed(7).replace(/0+$/, '')
  return rounded === '-0.' ? '0.' : rounded
}
const str = (value: string) => "'" + value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/['\\]|[^\x20-\x7e]+/g, (match) => {
  if (match === "'") return "''"
  if (match === '\\') return '\\\\'
  return '\\X2\\' + match.split('').map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\'
}) + "'"
const label = (value: string) => str(value.slice(0, 255))
const bool = (value: boolean) => value ? '.T.' : '.F.'
const metres = (value: number) => 'IFCLENGTHMEASURE(' + num(value) + ')'
const stepXY = ([x, z]: V2) => [x, -z]
const stepXYZ = ([x, y, z]: V3) => [x, -z, y]
const roofType = { flat: '.FLAT_ROOF.', shed: '.SHED_ROOF.', gable: '.GABLE_ROOF.' }

const ifcAlphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'
const hashMask = (1n << 128n) - 1n
function guid(key: string) {
  // FNV-1a 128, encoded in the IFC GlobalId alphabet. Stable across repeat exports of the same element.
  let hash = 0x6c62272e07bb014262b821756295c58dn
  for (let i = 0; i < key.length; i++) hash = ((hash ^ BigInt(key.charCodeAt(i))) * 0x1000000000000000000013bn) & hashMask
  let text = ''
  for (let i = 0; i < 22; i++) {
    text = ifcAlphabet[Number(hash & 63n)] + text
    hash >>= 6n
  }
  return str(text)
}

class Step {
  private rows: string[] = []
  private usedKeys = new Map<string, number>()
  private materials = new Map<string, string[]>()
  private world = this.point([0, 0, 0])
  private axis = this.put('IFCAXIS2PLACEMENT3D', this.world, nullValue, nullValue)
  private up = this.put('IFCDIRECTION', '(0.,0.,1.)')
  private context = this.put('IFCGEOMETRICREPRESENTATIONCONTEXT', nullValue, str('Model'), '3', '0.00001', this.axis, nullValue)
  private body = this.put('IFCGEOMETRICREPRESENTATIONSUBCONTEXT', str('Body'), str('Model'), '*', '*', '*', '*', this.context, nullValue, '.MODEL_VIEW.', nullValue)

  constructor(private model: ExportModel) {}

  put(entity: string, ...attributes: string[]) {
    const id = '#' + (this.rows.length + 1)
    this.rows.push(id + '=' + entity + '(' + attributes.join(',') + ');')
    return id
  }

  root(entity: string, key: string, name: string | undefined, ...attributes: string[]) {
    const identity = entity + '/' + key
    const used = this.usedKeys.get(identity) ?? 0
    this.usedKeys.set(identity, used + 1)
    return this.put(entity, guid(this.model.home.id + '/' + JSON.stringify([identity, used])), nullValue,
      name === undefined ? nullValue : label(name), nullValue, ...attributes)
  }

  point(p: number[]) { return this.put('IFCCARTESIANPOINT', list(p.map(num))) }

  placement(parent: string, z = 0) {
    const axis = z ? this.put('IFCAXIS2PLACEMENT3D', this.point([0, 0, z]), nullValue, nullValue) : this.axis
    return this.put('IFCLOCALPLACEMENT', parent, axis)
  }

  originProject() {
    const units = ['LENGTHUNIT,.METRE.', 'AREAUNIT,.SQUARE_METRE.', 'VOLUMEUNIT,.CUBIC_METRE.', 'PLANEANGLEUNIT,.RADIAN.']
      .map((spec) => {
        const [type, unit] = spec.split(',')
        return this.put('IFCSIUNIT', '*', '.' + type + '.', nullValue, unit)
      })
    const assignment = this.put('IFCUNITASSIGNMENT', list(units))
    return this.root('IFCPROJECT', 'project', this.model.home.name, nullValue, nullValue, nullValue, list([this.context]), assignment)
  }

  extrusion(poly: V2[], depth: number) {
    const ordered = signedArea(poly) < 0 ? poly : [...poly].reverse()
    const points = ordered.map((p) => this.point(stepXY(p)))
    const curve = this.put('IFCPOLYLINE', list([...points, points[0]]))
    const profile = this.put('IFCARBITRARYCLOSEDPROFILEDEF', '.AREA.', nullValue, curve)
    return this.put('IFCEXTRUDEDAREASOLID', profile, this.axis, this.up, num(depth))
  }

  brep(base: V3[], top: V3[]) {
    // IFC X/Y/Z is east/north/up. Orient the two loops and all side faces outward.
    if (signedArea(base.map(([x, , z]) => [x, z])) > 0) {
      base = [...base].reverse()
      top = [...top].reverse()
    }
    return this.brepFaces([[...base].reverse(), top, ...base.map((p, i) => {
      const j = (i + 1) % base.length
      return [p, base[j], top[j], top[i]]
    })])
  }

  brepFaces(polygons: V3[][]) {
    const vertices = new Map<string, string>()
    const vertex = (point: V3) => {
      const key = point.map(num).join(',')
      const existing = vertices.get(key)
      if (existing) return existing
      const id = this.point(stepXYZ(point))
      vertices.set(key, id)
      return id
    }
    const faces = polygons.map((polygon) => {
      const loop = this.put('IFCPOLYLOOP', list(polygon.map(vertex)))
      const outer = this.put('IFCFACEOUTERBOUND', loop, '.T.')
      return this.put('IFCFACE', list([outer]))
    })
    const shell = this.put('IFCCLOSEDSHELL', list(faces))
    return this.put('IFCFACETEDBREP', shell)
  }

  shape(items: string[], type = 'SweptSolid') {
    if (!items.length) return nullValue
    const shape = this.put('IFCSHAPEREPRESENTATION', this.body, str('Body'), str(type), list(items))
    return this.put('IFCPRODUCTDEFINITIONSHAPE', nullValue, nullValue, list([shape]))
  }

  aggregate(key: string, parent: string, children: string[]) {
    if (children.length) this.root('IFCRELAGGREGATES', key, undefined, parent, list(children))
  }

  contain(key: string, storey: string, elements: string[]) {
    if (elements.length) this.root('IFCRELCONTAINEDINSPATIALSTRUCTURE', key, undefined, list(elements), storey)
  }

  material(name: string, product: string) {
    const existing = this.materials.get(name) ?? []
    existing.push(product)
    this.materials.set(name, existing)
  }

  props(key: string, entity: string, name: string, props: [string, string][]) {
    const values = props.map(([k, value]) => this.put('IFCPROPERTYSINGLEVALUE', label(k), nullValue, value, nullValue))
    const set = this.root('IFCPROPERTYSET', key + '/' + name, name, list(values))
    this.root('IFCRELDEFINESBYPROPERTIES', key + '/' + name, undefined, list([entity]), set)
  }

  quantities(key: string, entity: string, name: string, quantities: [string, 'LENGTH' | 'AREA', number][]) {
    const values = quantities.map(([k, type, value]) => this.put('IFCQUANTITY' + type, label(k), nullValue, nullValue, num(value), nullValue))
    const sets = this.root('IFCELEMENTQUANTITY', key + '/' + name, name, nullValue, list(values))
    this.root('IFCRELDEFINESBYPROPERTIES', key + '/' + name, undefined, list([entity]), sets)
  }

  finish() {
    for (const [name, elements] of this.materials) {
      const material = this.put('IFCMATERIAL', label(name), nullValue, nullValue)
      this.root('IFCRELASSOCIATESMATERIAL', name, undefined, list(elements), material)
    }
    return [
      'ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('Cuby Studio architecture exchange'),'2;1');",
      'FILE_NAME(' + str(this.model.home.id + '.ifc') + ',' + str(this.model.date + 'T00:00:00Z') +
        ",('Cuby Studio'),('Cuby Studio'),'Cuby Studio','Cuby Studio','');",
      "FILE_SCHEMA(('IFC4'));", 'ENDSEC;', 'DATA;', ...this.rows, 'ENDSEC;', 'END-ISO-10303-21;', '',
    ].join('\n')
  }
}

// One closed body per sloped wall, so every opening cuts its full host rather than separate roof-kink slices.
function slopedWall(step: Step, frame: WallFrame, stations: number[], heightAt: (s: number) => number) {
  const slices = stations.map((s, i) => {
    const [left, right] = i === 0 ? [frame.left[0], frame.right[0]]
      : i === stations.length - 1 ? [frame.left[1], frame.right[1]]
        : [wallPoint(frame, s, frame.t / 2), wallPoint(frame, s, -frame.t / 2)]
    const at = ([x, z]: V2, y: number): V3 => [x, y, z]
    return { left: at(left, 0), right: at(right, 0), topLeft: at(left, heightAt(s)), topRight: at(right, heightAt(s)) }
  })
  const first = slices[0], last = slices[slices.length - 1]
  const faces: V3[][] = [
    [first.left, first.right, first.topRight, first.topLeft],
    [last.right, last.left, last.topLeft, last.topRight],
  ]
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i - 1], b = slices[i]
    faces.push(
      [a.left, b.left, b.right, a.right],
      [b.left, a.left, a.topLeft, b.topLeft],
      [a.right, b.right, b.topRight, a.topRight],
      [a.topLeft, a.topRight, b.topRight], [a.topLeft, b.topRight, b.topLeft],
    )
  }
  return step.brepFaces(faces)
}

export function writeIfc(model: ExportModel) {
  const step = new Step(model)
  const home = model.home
  const project = step.originProject()
  const sitePlacement = step.placement(nullValue)
  const site = step.root('IFCSITE', 'site', 'Site', nullValue, sitePlacement, nullValue, nullValue, '.ELEMENT.',
    nullValue, nullValue, nullValue, nullValue, nullValue)
  const buildingPlacement = step.placement(sitePlacement)
  const building = step.root('IFCBUILDING', 'building', home.name, nullValue, buildingPlacement, nullValue, nullValue, '.ELEMENT.',
    nullValue, nullValue, nullValue)
  step.aggregate('site', project, [site])
  step.aggregate('building', site, [building])
  const storeys: string[] = []
  for (const [i, level] of model.levels.entries()) {
    const { elevation, id, name } = level.spec
    const storeyPlacement = step.placement(buildingPlacement, elevation)
    const storey = step.root('IFCBUILDINGSTOREY', id, name, nullValue, storeyPlacement, nullValue, nullValue, '.ELEMENT.', num(elevation))
    storeys.push(storey)
    const products: string[] = [], spaces: string[] = []
    for (const { frame, openings, material } of level.walls) {
      const { wall, len, t } = frame
      const key = id + '/' + wall.id
      const top = (s: number) => Math.max(0.02, frame.topAt(s) - elevation)
      const stations = [0, ...frame.kinks, len].sort((a, b) => a - b).filter((s, i, values) => !i || s - values[i - 1] > EPS)
      const height = Math.max(...stations.map(top))
      const flat = stations.every((s) => Math.abs(top(s) - height) < EPS)
      const shape = flat ? step.extrusion(wallFootprint(frame), height) : slopedWall(step, frame, stations, top)
      const place = step.placement(storeyPlacement)
      const product = step.root('IFCWALL', key, wall.id, nullValue, place, step.shape([shape], flat ? 'SweptSolid' : 'Brep'), label(wall.id), '.NOTDEFINED.')
      products.push(product)
      step.material(material, product)
      step.props(key, product, 'Pset_WallCommon', [['IsExternal', 'IFCBOOLEAN(' + bool(frame.exterior) + ')']])
      step.quantities(key, product, 'Qto_WallBaseQuantities', [['Length', 'LENGTH', len], ['Width', 'LENGTH', t], ['Height', 'LENGTH', height]])
      for (const op of openings) {
        const { spec, start, end, tag } = op
        const height = spec.head - spec.sill, openingKey = key + '/' + spec.id
        const profile = (depth: number) => [
          wallPoint(frame, start, depth / 2), wallPoint(frame, end, depth / 2),
          wallPoint(frame, end, -depth / 2), wallPoint(frame, start, -depth / 2),
        ]
        const placeOpening = step.placement(place, spec.sill)
        const subtract = step.shape([step.extrusion(profile(t + 0.02), height)])
        const opening = step.root('IFCOPENINGELEMENT', openingKey, tag + ' opening', nullValue, placeOpening, subtract, label(tag), '.OPENING.')
        step.root('IFCRELVOIDSELEMENT', openingKey, undefined, product, opening)
        if (spec.kind === 'opening') continue
        const isWindow = spec.kind === 'window', operation = spec.kind === 'slider' ? '.SLIDING_TO_LEFT.' : '.NOTDEFINED.'
        const filler = step.root(isWindow ? 'IFCWINDOW' : 'IFCDOOR', openingKey, tag + ' ' + doorType[spec.kind], nullValue,
          step.placement(placeOpening), step.shape([step.extrusion(profile(Math.min(t, isWindow ? 0.06 : 0.07)), height)]), label(tag),
          num(height), num(spec.width), isWindow ? '.WINDOW.' : spec.kind === 'garage' ? '.GATE.' : '.DOOR.',
          isWindow ? '.NOTDEFINED.' : operation, nullValue)
        products.push(filler)
        step.root('IFCRELFILLSELEMENT', openingKey, undefined, opening, filler)
        step.material(isWindow || spec.kind === 'slider' || spec.glazed ? 'Glazing / ' + (spec.frame ?? home.finishes.frames) + ' frame' : words(home.finishes.door), filler)
        step.props(openingKey, filler, isWindow ? 'Pset_WindowCommon' : 'Pset_DoorCommon', [
          ['Reference', 'IFCIDENTIFIER(' + label(tag) + ')'], ['IsExternal', 'IFCBOOLEAN(' + bool(frame.exterior && !spec.interior) + ')'],
        ])
        step.quantities(openingKey, filler, isWindow ? 'Qto_WindowBaseQuantities' : 'Qto_DoorBaseQuantities',
          [['Width', 'LENGTH', spec.width], ['Height', 'LENGTH', height], ['Area', 'AREA', spec.width * height]])
      }
    }
    const slabDepth = level.spec.floorThickness ?? 0.32
    const slab = step.root('IFCSLAB', id, name + ' slab', nullValue, step.placement(storeyPlacement, -slabDepth),
      step.shape(level.floors.map((poly) => step.extrusion(poly, slabDepth))), nullValue, '.FLOOR.')
    products.push(slab)
    step.material('Concrete slab', slab)
    for (const platform of level.platforms) {
      const depth = platform.thickness ?? 0.16
      const deck = step.root('IFCSLAB', id + '/platform/' + platform.id, platform.id, nullValue,
        step.placement(storeyPlacement, platform.top - elevation - depth), step.shape([step.extrusion(platform.poly, depth)]), label(platform.id), '.LANDING.')
      products.push(deck)
      step.material(platform.deckFinish === 'ipe' ? 'Ipe deck' : words(platform.material), deck)
    }
    for (const room of level.rooms) {
      const key = id + '/room/' + room.spec.id
      const height = room.spec.ceilingHeight ?? level.spec.ceiling
      const space = step.root('IFCSPACE', key, room.tag, nullValue, step.placement(storeyPlacement),
        step.shape([step.extrusion(room.poly, Math.max(0.02, height))]), label(room.spec.name), '.ELEMENT.', '.INTERNAL.', num(elevation))
      spaces.push(space)
      step.quantities(key, space, 'Qto_SpaceBaseQuantities', [['GrossFloorArea', 'AREA', room.area]])
      step.props(key, space, 'Cuby_SpaceFinishes', [
        ['FloorFinish', 'IFCLABEL(' + label(room.floor) + ')'], ['WallFinish', 'IFCLABEL(' + label(room.walls) + ')'],
        ['CeilingFinish', 'IFCLABEL(' + label(room.ceiling) + ')'],
      ])
    }
    for (const stair of level.stairs) {
      const { risers, at } = stairRun(stair), rise = (stair.top - stair.bottom) / risers
      const place = step.placement(storeyPlacement, stair.bottom - elevation)
      const solids = Array.from({ length: risers }, (_, j) => step.extrusion([at(j, -1), at(j + 1, -1), at(j + 1, 1), at(j, 1)], rise * (j + 1)))
      const key = id + '/stair/' + stair.id
      const product = step.root('IFCSTAIR', key, stair.id, nullValue, place, step.shape(solids), label(stair.id), '.STRAIGHT_RUN_STAIR.')
      products.push(product)
      step.props(key, product, 'Cuby_StairGeometry', [['Risers', 'IFCINTEGER(' + risers + ')'], ['RiserHeight', metres(rise)],
        ['TreadLength', metres(length(sub(stair.to, stair.from)) / risers)], ['Width', metres(stair.width)]])
    }
    for (const item of model.furniture.filter(({ level }) => level === id)) {
      if (Math.abs(signedArea(item.poly)) < EPS) continue
      products.push(step.root('IFCFURNISHINGELEMENT', id + '/' + item.id, item.name, nullValue,
        step.placement(storeyPlacement, item.bottom - elevation), step.shape([step.extrusion(item.poly, item.height)]), label(item.id)))
    }
    for (const { spec, parts, material } of model.roofs) {
      const next = model.levels[i + 1]
      if (!parts.length || (next && next.spec.elevation <= spec.eave) || (i && elevation > spec.eave)) continue
      const solids = parts.map(({ bottom, depth }) => {
        const points = bottom.map(([x, y, z]): V3 => [x, y - elevation, z])
        return step.brep(points, points.map(([x, y, z]) => [x, y + depth, z]))
      })
      const roof = step.root('IFCROOF', spec.id, spec.id, nullValue, step.placement(storeyPlacement), step.shape(solids, 'Brep'),
        label(spec.id), roofType[spec.kind])
      products.push(roof)
      step.material(material, roof)
    }
    step.aggregate(id + '/spaces', storey, spaces)
    step.contain(id, storey, products)
  }
  step.aggregate('storeys', building, storeys)
  const file = step.finish()
  inspectIfc(file)
  return file
}

/** Structural check of the SPF we emit, treating quoted strings as opaque. */
export function inspectIfc(file: string) {
  const counts: Record<string, number> = {}, ids = new Map<string, string>(), used = new Set<string>()
  const rows = file.split('\n')
  if (!rows.includes("FILE_SCHEMA(('IFC4'));") || rows[0] !== 'ISO-10303-21;' || !rows.includes('END-ISO-10303-21;')) {
    throw new Error('Invalid IFC4 exchange header.')
  }
  const start = rows.indexOf('DATA;'), end = rows.indexOf('ENDSEC;', start)
  if (start < 0 || end <= start) throw new Error('Missing IFC data section.')
  for (const row of rows.slice(start + 1, end)) {
    const match = /^(#\d+)=(IFC[A-Z0-9]+)\((.*)\);$/.exec(row)
    if (!match || ids.has(match[1])) throw new Error('Invalid or repeated IFC entity.')
    const [, id, entity, args] = match
    ids.set(id, entity)
    counts[entity] = (counts[entity] ?? 0) + 1
    const unquoted = args.replace(/'(?:[^']|'')*'/g, "''")
    for (const [ref] of unquoted.matchAll(/#\d+/g)) used.add(ref)
  }
  for (const ref of used) if (!ids.has(ref)) throw new Error('Dangling IFC reference ' + ref)
  const assignment = rows.slice(start + 1, end).find((row) => /=IFCUNITASSIGNMENT/.test(row))
  if (!assignment || !['LENGTHUNIT', 'AREAUNIT', 'VOLUMEUNIT', 'PLANEANGLEUNIT'].every((unit) =>
    rows.some((row) => new RegExp('^(#\\d+)=IFCSIUNIT\\(\\*,\\.' + unit + '\\.').test(row)
      && (assignment.match(/#\d+/g) ?? []).slice(1).includes(row.slice(0, row.indexOf('=')))))) {
    throw new Error('Missing declared IFC measurement units.')
  }
  return counts
}
