import { describe, expect, it } from 'vitest'
import { chromaAt, DESIGNER_CHIPS, fromHex, gamutMap, nearestChip, radiusAt, toHex, toRgb } from './luxuryColorMath'

describe('surface colour', () => {
  it('maps out-of-gamut colours by preserving hue and lightness and reducing chroma', () => {
    for (const l of [.18, .5, .95]) for (let h = 0; h < 360; h += 15) {
      const intent = { l, c: .4, h }
      const color = gamutMap(intent)
      expect(color).toMatchObject({ h, l })
      expect(color.c).toBeLessThan(intent.c)
      expect(toRgb(color).every((v) => v >= 0 && v <= 255)).toBe(true)
      expect(gamutMap(color)).toEqual(color)
    }
  })

  it('keeps the inner 88% muted and limits even the outer ring', () => {
    expect(chromaAt(.8, .95)).toBeLessThan(.023)
    for (const l of [.18, .49, .95]) {
      expect(chromaAt(0, l)).toBe(0)
      expect(chromaAt(.8, l)).toBeLessThan(.045)
      expect(chromaAt(.88, l)).toBeLessThanOrEqual(.045)
      expect(chromaAt(1, l)).toBeGreaterThan(chromaAt(.88, l))
      expect(chromaAt(1, l)).toBeLessThan(.127)
      for (const radius of [.12, .5, .88, .90, .98, 1])
        expect(radiusAt({ l, h: 70, c: chromaAt(radius, l) })).toBeCloseTo(radius)
    }
  })

  it('round trips both designer colours and sRGB boundary colours', () => {
    for (const hex of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#f6eddb', ...DESIGNER_CHIPS.map((chip) => chip.hex)])
      expect(toHex(fromHex(hex))).toBe(hex)
  })

  it('snaps in perceptual colour space and honors a collection filter', () => {
    for (const chip of DESIGNER_CHIPS) expect(nearestChip(chip.color)).toBe(chip)
    const color = fromHex('#a0ab92')
    expect(nearestChip(color, 'Coastal').name).toBe('Sage')
    expect(nearestChip(color, 'Earth').collection).toBe('Earth')
  })
})
