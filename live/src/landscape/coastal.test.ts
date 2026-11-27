import '../test/domStub'
import { CanvasTexture } from 'three'
import { describe, expect, it } from 'vitest'
import { procMaterial, procVariants } from './coastal'

describe('coastal planting', () => {
  it.each([
    { species: 'palm', bark: 'fan-bark', leaf: 'fan', budget: 3156 },
    { species: 'kingPalm', bark: 'king-bark', leaf: 'king', budget: 2285 },
  ] as const)('builds one textured trunk and an instanced crown within the $species mobile budget', ({ species, bark, leaf, budget }) => {
    const variants = procVariants(species, 'mobile')
    expect(procVariants(species, 'mobile')).toBe(variants)
    for (const parts of variants) {
      expect(parts.map((part) => part.texture)).toEqual([bark, leaf])
      const tris = parts.reduce((count, part) => count + part.geometry.index!.count / 3, 0)
      expect(tris).toBeLessThan(budget)
    }
    const mobile = procMaterial(leaf, false)
    expect(mobile.map).toBeInstanceOf(CanvasTexture)
    expect(mobile.alphaTest).toBeGreaterThan(0)
    expect(mobile.alphaToCoverage).toBe(false)
    expect(procMaterial(leaf, true).alphaToCoverage).toBe(true)
  })

  it('fits an entire scrub patch within the smallest old hillside shrub budget', () => {
    const largest = Math.max(...procVariants('chaparral', 'far').map(([part]) => part.geometry.index!.count / 3))
    expect(5 * largest).toBeLessThan(327)
  })
})
