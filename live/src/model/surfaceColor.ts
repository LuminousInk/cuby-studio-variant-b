export const PAINT_FINISHES = {
  matte: 'Matte',
  limewash: 'Limewash',
  venetian: 'Venetian plaster',
  stucco: 'Stucco',
  stain: 'Natural stain',
} as const

export type PaintFinish = keyof typeof PAINT_FINISHES
export type SurfaceColor = { hex: string; finish: PaintFinish }

export const EXTERIOR_COLORS = {
  siding: 'Siding', stucco: 'Stucco', trim: 'Trim', fascia: 'Fascia', doors: 'Doors', roof: 'Roof',
} as const
export const INTERIOR_COLORS = {
  walls: 'Walls', ceiling: 'Ceiling', baseboard: 'Interior trim', cabinetry: 'Cabinetry', feature: 'Feature wall',
} as const
export const COLOR_TARGETS = { ...EXTERIOR_COLORS, ...INTERIOR_COLORS }
export type ExteriorColorTarget = keyof typeof EXTERIOR_COLORS
export type InteriorColorTarget = keyof typeof INTERIOR_COLORS
export type ColorTarget = keyof typeof COLOR_TARGETS
export type SurfaceColors = Partial<Record<ColorTarget | `face:${string}`, SurfaceColor>>

export function readSurfaceColors(source: unknown): SurfaceColors | undefined {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return
  const result: SurfaceColors = {}
  for (const [key, value] of Object.entries(source)) {
    if (!Object.hasOwn(COLOR_TARGETS, key) && !isFaceColorKey(key)) continue
    if (typeof value?.hex !== 'string' || !/^#[a-f\d]{6}$/i.test(value.hex) || typeof value.finish !== 'string' || !Object.hasOwn(PAINT_FINISHES, value.finish)) continue
    result[key as keyof SurfaceColors] = { hex: value.hex.toLowerCase(), finish: value.finish }
  }
  return Object.keys(result).length ? result : undefined
}

function isFaceColorKey(key: string): boolean {
  if (!key.startsWith('face:')) return false
  try {
    const fields: unknown = JSON.parse(key.slice(5))
    return Array.isArray(fields) && fields.length === 3 &&
      typeof fields[0] === 'string' && typeof fields[1] === 'string' &&
      (fields[2] === 'left' || fields[2] === 'right')
  } catch { return false }
}

export const faceColorKey = (face: string): `face:${string}` => `face:${face}`

export interface SurfaceColorEditor {
  colors: SurfaceColors
  preview: (key: keyof SurfaceColors, value?: SurfaceColor) => void
  change: (key: keyof SurfaceColors, value?: SurfaceColor) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}
