import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { blankPlan, addTracedRoom } from '../editor/drawingImport'
import { addOpening, addWall, updateOpening, updateRoom } from '../editor/ops'
import { HOMES } from '../model/homes/all'
import type { HomeSpec, V2 } from '../model/spec'
import { hasExportWalls } from './availability'
import { drawingSet, writePdf, writeSvg } from './drawings'
import { writeDxf } from './dxf'
import { elevations } from './elevations'
import { bounds, length, makeExportModel, openingLeaf, sub, wallFootprint, words } from './geometry'
import { inspectIfc, writeIfc } from './ifc'
import { planGeometry } from './plan'

const date = new Date('2026-12-01T00:00:00Z')
const original = HOMES[0]
const level = 'ground'

function drawnFromScratch() {
  const now = vi.spyOn(Date, 'now').mockReturnValue(date.getTime())
  try {
    let home: HomeSpec = {
      ...blankPlan(original), id: 'drawn-courtyard', name: 'Courtyard Sketch',
      site: { ...blankPlan(original).site, boundary: undefined, slope: undefined },
    }
    const a: V2 = [0, 0], b: V2 = [4.9, 0], c: V2 = [8.4, 0], d: V2 = [8.4, 5.6]
    const e: V2 = [4.9, 5.6], f: V2 = [4.9, 7.4], g: V2 = [0, 7.4]
    const perimeter = [a, b, c, d, e, f, g]
    for (const [i, p] of perimeter.entries()) {
      home = addWall(home, level, p, perimeter[(i + 1) % perimeter.length],
        { id: 'perimeter-' + (i + 1), outside: 'left', thickness: 0.24, cladding: i < 2 ? 'stucco' : 'siding' })
    }
    home = addWall(home, level, b, e, { id: 'partition' })
    const living = addTracedRoom(home, level, [a, b, e, f, g])!
    home = updateRoom(living.spec, level, living.id, { name: 'Living & dining', floor: 'wood' })
    const study = addTracedRoom(home, level, [b, c, d, e])!
    home = updateRoom(study.spec, level, study.id, { name: 'Study', kind: 'office', floor: 'tile' })
    const entry = addOpening(home, level, 'perimeter-6', 1.55, 'door')
    home = updateOpening(entry.spec, level, 'perimeter-6', entry.id, { width: 1.0, swing: 'in', hinge: 'end' })
    const door = addOpening(home, level, 'partition', 3.9, 'door')
    home = updateOpening(door.spec, level, 'partition', door.id, { swing: 'out' })
    home = addOpening(home, level, 'perimeter-1', 2.6, 'window').spec
    home = addOpening(home, level, 'perimeter-3', 2.5, 'window').spec
    home = addOpening(home, level, 'perimeter-7', 3.4, 'window').spec
    return { ...home, furniture: [
      { id: 'drawn-sofa', type: 'sofa', level, x: 1.25, z: 2.85, rot: 90, p: { len: 2.1 } },
      { id: 'drawn-desk', type: 'desk', level, x: 6.1, z: 1.1, imported: { name: "O’Neil's table #77", size: [1.5, 0.74, 0.68] } },
    ] }
  } finally {
    now.mockRestore()
  }
}

describe('architecture exports', () => {
  it('guards a blank or degenerate editor plan and derives a slab from closed wall strokes', () => {
    const empty = blankPlan(original)
    expect(hasExportWalls(empty)).toBe(false)
    expect(() => makeExportModel(empty)).toThrow('Add a wall')
    const partial = addWall(empty, level, [0, 0], [4, 0])
    expect(makeExportModel(partial).levels[0].floors).toHaveLength(0)
    const points: V2[] = [[0, 0], [4, 0], [4, 3], [0, 3]]
    const closed = points.reduce((home, from, i) => addWall(home, level, from, points[(i + 1) % points.length]), empty)
    expect(makeExportModel(closed).levels[0].floors).toHaveLength(1)
  })

  it('preserves wall miters, clear dimensions, openings and door handing', () => {
    const model = makeExportModel(drawnFromScratch(), { date })
    const [ground] = model.levels, { shapes, extents } = planGeometry(model, ground)
    expect(ground.rooms[0].area).toBeCloseTo(36.26, 6)
    expect(length(sub(...ground.rooms[1].dimensions[0]))).toBeCloseTo(3.26, 6)
    expect(extents.min[0]).toBeCloseTo(-0.12)
    expect(extents.max[0]).toBeCloseTo(8.52)
    const doors = ground.walls.flatMap(({ frame, openings }) => openings.flatMap((op) => openingLeaf(frame, op) ?? []))
    expect(doors).toHaveLength(2)
    expect(doors[0].open[1]).toBeLessThan(doors[0].hinge[1])
    expect(doors[1].open[0]).toBeGreaterThan(doors[1].hinge[0])
    expect(shapes.filter((p) => p.kind === 'arc')).toHaveLength(2)
    const north = elevations(model)[0]
    expect(north.segments.length).toBeGreaterThan(10)
    expect(north.bounds.max[0] - north.bounds.min[0]).toBeCloseTo(8.664, 6)
    expect(north.segments.filter(([a, b]) => Math.min(a[1], b[1]) < -2.901)).toHaveLength(0)
  })

  it('writes ASCII R2010 DXF in millimetres with real linework and arcs', () => {
    const dxf = writeDxf(makeExportModel(drawnFromScratch(), { date }))
    expect(dxf).toContain('$ACADVER\n1\nAC1024')
    expect(dxf).toContain('$INSUNITS\n70\n4')
    expect(dxf.match(/\nARC\n/g)).toHaveLength(2)
    expect(dxf).toContain('\n8640\n')
    expect(dxf).toContain('Living & dining')
    expect(dxf).not.toMatch(/[^\x00-\x7f]/)
    for (const layer of ['A-WALL', 'A-DOOR', 'A-GLAZ', 'A-STRS', 'A-ANNO-DIMS', 'A-ANNO-TEXT', 'A-AREA', 'A-FURN']) expect(dxf).toContain('\n' + layer + '\n')
  })

  it('writes an IFC4 hierarchy, openings, material/quantity sets and escaped STEP strings', () => {
    const file = writeIfc(makeExportModel(drawnFromScratch(), { date }))
    expect(inspectIfc(file)).toMatchObject({
      IFCPROJECT: 1, IFCSITE: 1, IFCBUILDING: 1, IFCBUILDINGSTOREY: 1, IFCSLAB: 1, IFCWALL: 8,
      IFCOPENINGELEMENT: 5, IFCRELVOIDSELEMENT: 5, IFCRELFILLSELEMENT: 5, IFCDOOR: 2, IFCWINDOW: 3,
      IFCSPACE: 2, IFCFURNISHINGELEMENT: 2, IFCUNITASSIGNMENT: 1,
    })
    expect(file).toContain("O\\X2\\2019\\X0\\Neil''s table #77")
    expect(file).toContain("'Pset_WallCommon'")
    expect(file).toContain("'Pset_DoorCommon'")
    expect(file).toContain("'GrossFloorArea'")
    expect(() => inspectIfc(file.replace(/IFCLOCALPLACEMENT\(\$,#[0-9]+\)/, 'IFCLOCALPLACEMENT($,#999999)'))).toThrow('Dangling')
    expect(() => inspectIfc(file.replace('IFCSIUNIT(*,.LENGTHUNIT.', 'IFCSIUNIT(*,.INVALID.'))).toThrow('measurement units')
  })

  it('draws vector A1 sheets, including escaped SVG labels', async () => {
    const model = makeExportModel(drawnFromScratch(), { date })
    const sheets = drawingSet(model)
    expect(sheets.map(({ id }) => id)).toEqual(['A101', 'A201', 'A601'])
    const svg = writeSvg(sheets[0])
    expect(svg).toContain('width="841mm" height="594mm"')
    expect(svg).toContain('Living &amp; dining')
    expect(svg).toContain('8640')
    expect(svg).toContain('1:20')
    const pdf = new TextDecoder().decode(await writePdf(sheets, model.home.name, model.date))
    expect(pdf).toMatch(/^%PDF/)
    expect(pdf).toContain('/Count 3')
    expect(pdf).not.toContain('/Subtype /Image')
  })
})

const output = process.env.CUBY_EXPORT_QA
it.runIf(!!output)('writes export QA fixtures from every available home and a blank editor plan', async () => {
  await import('../test/domStub')
  const [{ MaterialLibrary, interiorPalette }, { furnitureBounds }, { makeGround }] = await Promise.all([
    import('../engine/materials'), import('../editor/furnitureBounds'), import('../landscape/terrain'),
  ])
  const measure = furnitureBounds(new MaterialLibrary().furn())
  const homes = [...HOMES, drawnFromScratch()]
  for (const home of homes) {
    const ground = makeGround(home.site, home.site.boundary ? Object.values(home.levels[0].corners) : undefined)
    const palette = interiorPalette(home.finishes.interior)
    const model = makeExportModel(home, { date, measure, ground, floorFinishes: { wood: words(palette.floor), tile: words(palette.tile) } })
    const dir = join(output!, home.id)
    mkdirSync(dir, { recursive: true })
    const ifc = writeIfc(model), dxf = writeDxf(model), sheets = drawingSet(model)
    const pdf = await writePdf(sheets, home.name, model.date)
    expect(pdf.byteLength).toBeGreaterThan(5000)
    expect(sheets.length).toBeGreaterThanOrEqual(home.levels.length + 2)
    writeFileSync(join(dir, 'model.ifc'), ifc)
    writeFileSync(join(dir, 'plan.dxf'), dxf)
    const counts = inspectIfc(ifc)
    expect(counts.IFCBUILDINGSTOREY).toBe(home.levels.length)
    expect(counts.IFCWALL).toBe(model.levels.reduce((count, l) => count + l.walls.length, 0))
    expect(counts.IFCRELVOIDSELEMENT ?? 0).toBe(counts.IFCOPENINGELEMENT ?? 0)
    const geometry = model.levels.map((l) => ({
      elevation: l.spec.elevation, extents: planGeometry(model, l).extents,
      wallExtents: bounds(l.walls.flatMap(({ frame }) => wallFootprint(frame))),
      wallCount: l.walls.length, walls: l.walls.map(({ frame }) => [frame.wall.id, frame.len]),
      floorPolygons: l.floors.length,
    }))
    const doorArcs = model.levels.reduce((sum, level) => sum + planGeometry(model, level).shapes.filter(({ kind }) => kind === 'arc').length, 0)
    writeFileSync(join(dir, 'expected.json'), JSON.stringify({ name: home.name, counts, geometry, doorArcs }, null, 2))
    if (home.id === 'woodland-modern' || home.id === 'drawn-courtyard') {
      writeFileSync(join(dir, 'drawings.pdf'), Buffer.from(pdf))
      for (const sheet of sheets) writeFileSync(join(dir, sheet.id + '.svg'), writeSvg(sheet))
    }
  }
})
