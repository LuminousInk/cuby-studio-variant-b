import { expect, it } from 'vitest'
import type { FurnMats, Generator, Params } from '../furniture/kit'
import { golden, mockMats, stats } from './golden'

const KEYS = ['fabric', 'fabricAccent', 'linen', 'mattress', 'leather', 'wood', 'woodDark', 'cabinet', 'counter', 'tile', 'brass', 'chrome', 'blackMetal', 'porcelain', 'glass', 'mirror', 'ceramic', 'rug', 'glow', 'lampShade', 'leaf', 'soil', 'stainless'] as const

// parameter variants worth locking down besides the defaults
const VARIANTS: Record<string, Params[]> = {
  bed: [{ size: 'queen' }, { size: 'king' }, { size: 'twin' }],
  mediaConsole: [{ tv: true }],
  diningSet: [{ seats: 6 }],
  kitchenRun: [{ length: 3.6 }],
}

/** one golden file per module: every exported make* generator, defaults plus listed variants */
export function furnitureGolden(moduleName: string, mod: Record<string, unknown>): void {
  it(`${moduleName}: generated furniture geometry is unchanged`, () => {
    const m = mockMats(KEYS) as unknown as FurnMats
    const out: Record<string, unknown> = {}
    for (const [name, fn] of Object.entries(mod).sort(([a], [b]) => a.localeCompare(b))) {
      if (!name.startsWith('make') || typeof fn !== 'function') continue
      const type = name.slice(4, 5).toLowerCase() + name.slice(5)
      for (const p of [{}, ...(VARIANTS[type] ?? [])]) out[`${type}${Object.keys(p).length ? JSON.stringify(p) : ''}`] = stats((fn as Generator)(p, m))
    }
    expect(golden(`furniture-${moduleName}`, out)).toEqual([])
  })
}
