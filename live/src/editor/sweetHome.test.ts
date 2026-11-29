import '../test/domStub'
import { Box3, Mesh } from 'three'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildHome } from '../builder/buildHome'
import { wallFrames } from '../builder/walls'
import { MaterialLibrary } from '../engine/materials'
import { makeObject } from '../furniture/catalog'
import { woodland } from '../model/homes/woodland'
import { sampleObj, sampleRoot, sampleSh3d, sampleXml } from '../test/fixtures/sweetHomeSample'
import { roomGeometry, visibleOpenings } from './planGeometry'
import { furnitureBounds } from './furnitureBounds'
import { exportSweetHome } from './sweetHomeExport'
import { importSweetHome } from './sweetHomeImport'

function importSample() {
  // Node has no DOMParser. The sample XML and its element tree share a single fixture.
  // Browser tests exercise the native parser through the editor file input.
  return importSweetHome(sampleSh3d, 'sample.sh3d', woodland, (xml) => {
    expect(xml).toBe(sampleXml)
    return sampleRoot
  })
}

describe('Sweet Home 3D interoperability', () => {
  it('imports both levels, room polygons, wall heights, arcs and bound openings from a ZIP', () => {
    const spec = importSample()
    expect(spec).toMatchObject({ name: 'Courtyard & Loft', collection: 'My homes', facts: { stories: 2 } })
    expect(spec.id).toMatch(/^my-home-/)
    const [ground, loft] = spec.levels
    expect([ground.elevation, loft.elevation, loft.floorThickness]).toEqual([0, 3, 0.24])
    expect(roomGeometry(ground)[0]).toMatchObject({ room: { name: 'Courtyard', ceiling: 'open' } })
    expect(roomGeometry(loft)[0]).toMatchObject({ room: { name: 'Office', kind: 'office' } })
    expect(ground.walls[0]).toMatchObject({ thickness: 0.22, top: 2.8, topEnd: 3 })
    const frames = wallFrames(ground, [])
    expect(frames[0].topAt(frames[0].len / 2)).toBeCloseTo(2.9)
    const arc = frames.filter(({ wall }) => wall.id.startsWith('wall-4-'))
    expect(arc.length).toBeGreaterThan(5)
    const windowFrame = arc.find((frame) => frame.wall.openings?.length)!
    expect(windowFrame.a[1]).toBeLessThan(arc[0].a[1])
    const openings = frames.flatMap(visibleOpenings)
    expect(openings.map(({ opening }) => opening)).toEqual([
      expect.objectContaining({ kind: 'door', width: 1, sill: 0, head: 2.1, hinge: 'end' }),
      expect.objectContaining({ kind: 'window', width: 1.3, head: 2.1 }),
    ])
    expect(openings[1].opening.sill).toBeCloseTo(0.9)
    expect(openings[1].end - openings[1].start).toBeCloseTo(1.3)
    expect(buildHome(spec, new MaterialLibrary(), () => -0.14).rooms.map(({ name }) => name)).toEqual(['Courtyard', 'Office'])
  })

  it('maps catalog IDs and names and preserves custom OBJ assets and plan dimensions', async () => {
    const spec = importSample()
    const [sofa, sculpture, desk] = spec.furniture!
    expect([sofa.type, sculpture.type, desk.type]).toEqual(['sofa', 'imported OBJ', 'desk'])
    expect([sofa.rot, sculpture.y, desk.y, desk.level]).toEqual([-90, 0.1, 3, spec.levels[1].id])
    expect(sculpture.imported?.mesh?.source).toBe(sampleObj)
    expect(sculpture.imported?.mesh?.materials[0].images['copper.png'].mime).toBe('image/png')
    const materials = new MaterialLibrary().furn()
    expect(furnitureBounds(materials)(sculpture)).toEqual({ min: [-0.325, 0, -0.25], max: [0.325, 1.1, 0.25] })
    const object = await makeObject(sculpture, materials)
    const mesh = object?.getObjectsByProperty('isMesh', true)[0]
    expect(mesh).toBeInstanceOf(Mesh)
    expect((mesh as Mesh).geometry.getAttribute('position').count).toBe(18)
    const bounds = new Box3().setFromObject(object!)
    expect(bounds.max.y).toBeCloseTo(1.1)
  })

  it('exports a self-contained archive with escaped XML, openings and OBJ proxies', () => {
    const spec = importSample()
    const archive = unzipSync(exportSweetHome(spec))
    const xml = strFromU8(archive['Home.xml'])
    expect(xml).toContain('name="Courtyard &amp; Loft"')
    expect(xml.match(/<level /g)).toHaveLength(2)
    expect(xml.match(/<room /g)).toHaveLength(2)
    expect(xml.match(/<pieceOfFurniture /g)).toHaveLength(3)
    expect(xml.match(/<doorOrWindow /g)).toHaveLength(2)
    expect(xml).toContain('width="196" height="85" depth="89"')
    expect(xml).toContain('thickness="22" height="280" heightAtEnd="300"')
    for (const [, path] of xml.matchAll(/model="([^"]+)"/g)) expect(strFromU8(archive[path])).toMatch(/\nf /)
  })

  it('reports invalid ZIPs and old Java-only archives', () => {
    expect(() => importSweetHome(strToU8('corrupt'), 'bad.sh3d', woodland)).toThrow(/not a readable/)
    expect(() => importSweetHome(zipSync({ Home: strToU8('serialized') }), 'old.sh3d', woodland)).toThrow(/Home.xml is missing/)
    expect(() => importSweetHome(zipSync({ 'Home.xml': strToU8('<!DOCTYPE home [<!ENTITY bad "x">]><home/>') }), 'bad.sh3d', woodland)).toThrow(/entity declarations/)
  })
})
