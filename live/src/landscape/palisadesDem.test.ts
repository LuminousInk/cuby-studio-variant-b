import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes/all'
import { makeCoast } from './coastalSite'
import { appendPalisadesGrid, decodePalisadesDem, makePalisadesBackdrop } from './palisadesDem'
import { makeGround, oceanLevel } from './terrain'

describe('Palisades backdrop', () => {
  it('loads the public DEM and protects each home’s foreground and sea datum', () => {
    const binary = readFileSync(new URL('../../public/assets/terrain/palisades-dem.bin', import.meta.url))
    const data = new Uint8Array(binary).buffer
    expect(data.byteLength).toBeLessThan(700_000)
    const dem = decodePalisadesDem(data)
    expect(dem.coastAndDrainage.some((flags) => flags >= 128)).toBe(true)
    expect(dem.slopes.some((slope) => slope > 175)).toBe(true)
    const ridges = new Set<string>()
    for (const { id, site } of HOMES) {
      const coast = makeCoast(site)
      if (!coast) continue
      const original = makeGround(site), sea = oceanLevel(site)
      const backdrop = makePalisadesBackdrop(dem, coast, sea, original, id)
      for (const u of [-185, -60, 0, 80, 185]) {
        const at = coast.point(u, coast.street(u))
        expect(backdrop.ground(...at)).toBe(original(...at))
      }
      for (const u of [-700, -80, 0, 140, 950]) {
        expect(backdrop.ground(...coast.point(u, coast.shore(u)))).toBeCloseTo(sea, 4)
        expect(backdrop.ground(...coast.point(u, coast.shore(u) + 20))).toBeLessThan(sea)
      }
      const upland = [-500, -750, -1100, -1850].map((v) => backdrop.ground(...coast.point(180, v)))
      expect(Math.max(...upland)).toBeGreaterThan(sea + 60)
      ridges.add(upland.join(','))
      const tint = new THREE.Color()
      const drainage = backdrop.colour(...coast.point(180, -1100), tint)
      expect(drainage).toBeGreaterThanOrEqual(0)
      expect(drainage).toBeLessThanOrEqual(1)
      expect(tint.r + tint.g + tint.b).toBeGreaterThan(0)
    }
    expect(ridges.size).toBe(HOMES.filter(({ site }) => makeCoast(site)).length)
  })

  it.each([true, false])('builds the requested grid with an open transition perimeter (low tier: %s)', (compact) => {
    const points: [number, number][] = [], indices: number[] = []
    const add = (x: number, z: number) => points.push([x, z]) - 1
    const builder = appendPalisadesGrid(compact, add, indices)
    let step = builder.next()
    while (!step.done) step = builder.next()
    const side = compact ? 65 : 129, hole = compact ? 14 : 24
    expect(points.length).toBe(side ** 2 - (hole - 1) ** 2)
    expect(indices.length).toBe(((side - 1) ** 2 - hole ** 2) * 6)
    expect(step.value.length).toBe(4 * hole)
    expect(step.value.every((i) => Math.max(...points[i].map(Math.abs)) === 220)).toBe(true)
    let facesUp = true
    for (let i = 0; i < indices.length; i += 3) {
      const [x, z] = points[indices[i]]
      const [b, c] = points[indices[i + 1]]
      const [d, e] = points[indices[i + 2]]
      facesUp &&= (c - z) * (d - x) - (b - x) * (e - z) > 0
    }
    expect(facesUp).toBe(true)
  })

  it('retains the stitching perimeter when the opaque ocean covers distant cells', () => {
    const points: [number, number][] = [], indices: number[] = []
    const add = (x: number, z: number) => points.push([x, z]) - 1
    const builder = appendPalisadesGrid(true, add, indices, (_, z) => z > 130)
    let step = builder.next()
    while (!step.done) step = builder.next()
    expect(step.value.length).toBe(56)
    expect(Math.max(...indices.map((i) => points[i][1]))).toBeLessThan(220)
    expect(indices.length).toBeLessThan(16000)
  })
})
