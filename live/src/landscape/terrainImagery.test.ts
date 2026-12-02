import { readFileSync } from 'node:fs'
import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { decodeTerrainImagery, registerTerrainImagery } from './terrainImagery'

const read = (name: string) => {
  const source = readFileSync(new URL(`../../public/assets/terrain/${name}-surface.bin`, import.meta.url))
  return Uint8Array.from(source).buffer
}

describe('offline terrain imagery', () => {
  it.each(['palisades', 'ranch', 'aspen', 'sonoran'])('has a usable derived surface for %s', (region) => {
    const file = read(region)
    expect(file.byteLength).toBeLessThan(240_000)
    const data = decodeTerrainImagery(file)
    expect(data.canopy.length).toBeGreaterThan(0)
    expect(data.masses.length).toBeGreaterThan(0)
    expect(data.canopy.every(({ height, radius }) => height >= 2.2 && height < 36 && radius >= 1.2 && radius <= 8)).toBe(true)
    const surface = registerTerrainImagery(data)
    const colour = new Color()
    expect(surface.sample(0, 0, colour)).toBeGreaterThan(0.9)
    expect(surface.sample(0, 0)).toBeGreaterThanOrEqual(0)
    expect(colour.g).toBeGreaterThan(0)
    expect(surface.sample(4000, 0, colour)).toBe(0)
  })

  it('maps vegetation, roofs and tint into the DEM coordinate frame', () => {
    const data = decodeTerrainImagery(read('palisades'))
    const northUp = registerTerrainImagery(data)
    const rotated = registerTerrainImagery(data, (x, z) => [z + 35, -x - 11])
    const source = northUp.canopy[0], tree = rotated.canopy[0]
    expect(tree.height).toBe(source.height)
    expect(tree.radius).toBe(source.radius)
    expect([tree.z + 35, -tree.x - 11]).toEqual([source.x, source.z])
    expect(rotated.masses[0].yaw).toBeCloseTo(northUp.masses[0].yaw - Math.PI / 2)
    const a = new Color(), b = new Color()
    expect(rotated.sample(tree.x, tree.z, a)).toBe(northUp.sample(source.x, source.z, b))
    expect(a.toArray()).toEqual(b.toArray())
  })
})
