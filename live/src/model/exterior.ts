import type { CladdingZone, Finishes, HomeSpec } from './spec'

export type ExteriorSlot = 'primary' | 'secondary'
export interface ExteriorDesign {
  primary?: string
  secondary?: string
  walls?: Readonly<Record<string, string>>
}

export const EMPTY_EXTERIOR: ExteriorDesign = {}
export const EXTERIOR_SLOT_LABELS = { primary: 'Primary cladding', secondary: 'Secondary cladding' } as const

interface Tone {
  id: string
  name: string
  swatch: string
  tint: string
}
const tone = (id: string, name: string, swatch: string, tint = swatch): Tone => ({ id, name, swatch, tint })
const natural = (name: string, swatch: string) => tone('natural', name, swatch, '#fff')
const colors = [
  tone('chalk', 'Chalk', '#ece7dc'), tone('sand', 'Sand', '#d8c7aa'),
  tone('greige', 'Greige', '#bdb6aa'), tone('fog', 'Fog', '#c9ccc8'),
]
const paint = [
  tone('white', 'Oyster', '#e5e0d4'), tone('sage', 'Sage', '#819480'),
  tone('blue', 'Slate blue', '#576b7b'), tone('black', 'Soft black', '#454648'),
  tone('clay', 'Clay', '#b97d63'),
]
const metals = [
  tone('charcoal', 'Charcoal', '#383a3d'), tone('graphite', 'Graphite', '#4f555b'),
  tone('bronze', 'Dark bronze', '#54473e'), tone('sage', 'Sage', '#707b6f'),
  tone('white', 'Bone white', '#ddd9cf'),
]

interface Style {
  id: string
  name: string
  tones: readonly Tone[]
}

export const EXTERIOR_STYLES: readonly Style[] = [
  { id: 'cedar', name: 'Cedar', tones: [natural('Natural', '#ae754f'), tone('weathered', 'Weathered', '#8d8173', '#b9b4ab'), tone('smoked-oak', 'Smoked', '#655648', '#8d8478'), tone('charcoal', 'Charcoal stain', '#433c37', '#5f574f')] },
  { id: 'charred', name: 'Shou sugi ban', tones: [tone('carbon', 'Carbon', '#302c27', '#504d49'), tone('ember', 'Ember', '#4b3931', '#776860')] },
  { id: 'oak', name: 'White oak', tones: [natural('Pale oak', '#c5a77e'), tone('honey', 'Honey', '#b38b58', '#e5c693'), tone('smoked', 'Smoked', '#806950', '#aa9780')] },
  { id: 'ipe', name: 'Ipe', tones: [tone('oiled', 'Oiled', '#79513b', '#c99c77'), tone('weathered', 'Silvered', '#96928a', '#c1c4c4')] },
  { id: 'standing-seam', name: 'Standing seam', tones: metals },
  { id: 'galvalume', name: 'Galvalume', tones: [natural('Mill finish', '#b6bcc0'), tone('pewter', 'Pewter', '#818c95', '#b5bec5')] },
  { id: 'corten', name: 'Weathering steel', tones: [natural('Oxide', '#a75732'), tone('deep', 'Deep patina', '#704027', '#b18d78')] },
  { id: 'stucco', name: 'Smooth stucco', tones: colors },
  { id: 'limewash', name: 'Limewash', tones: [tone('shell', 'Shell', '#eee8db'), tone('putty', 'Putty', '#cabcaa'), tone('clay', 'Clay', '#c49c81')] },
  { id: 'batten', name: 'Board & batten', tones: paint },
  { id: 'shiplap', name: 'Painted shiplap', tones: paint },
  { id: 'white-brick', name: 'Whitewashed brick', tones: [natural('Whitewash', '#d5c7b8'), tone('cream', 'Cream', '#c8b39b', '#f7e5cb')] },
  { id: 'red-brick', name: 'Red brick', tones: [natural('Kiln red', '#a35540'), tone('umber', 'Umber', '#734c3e', '#ad978c')] },
  { id: 'ledgestone', name: 'Stacked ledgestone', tones: [natural('Natural', '#a19a8f'), tone('sand', 'Sand', '#aaa087', '#f0daba'), tone('slate', 'Slate', '#6d7375', '#a9b4bf')] },
  { id: 'ashlar', name: 'Limestone ashlar', tones: [natural('Ivory', '#c9c0a9'), tone('taupe', 'Taupe', '#a29785', '#d8cbbc')] },
  { id: 'concrete', name: 'Board-formed concrete', tones: [natural('Natural', '#aaa49b'), tone('warm', 'Warm grey', '#9a8d7e', '#dbccbb'), tone('charcoal', 'Basalt', '#696c6c', '#a4a9ac')] },
  { id: 'ribbed', name: 'Ribbed panels', tones: [tone('graphite', 'Graphite', '#5e5e60'), tone('pearl', 'Pearl', '#dfd8c9'), tone('bronze', 'Bronze', '#8b6b56')] },
]

export const styleRef = (style: Style, finish = style.tones[0]) => `${style.id}:${finish.id}`

export function exteriorStyle(value: string | undefined) {
  const style = EXTERIOR_STYLES.find((option) => option.tones.some((finish) => styleRef(option, finish) === value))
  return style && { style, tone: style.tones.find((finish) => styleRef(style, finish) === value)! }
}

const zones: readonly CladdingZone[] = ['siding', 'metal', 'stucco', 'stone', 'panel', 'board', 'batten', 'concrete']
export const authoredRef = (zone: CladdingZone) => `authored:${zone}`
export const authoredZone = (value: string) => zones.find((zone) => authoredRef(zone) === value)

export function authoredStyle(zone: CladdingZone, finishes: Finishes): string {
  switch (zone) {
    case 'siding':
    case 'board': return `cedar:${finishes.siding === 'natural-cedar' ? 'natural' : finishes.siding}`
    case 'batten': return 'batten:white'
    case 'metal':
    case 'panel': return finishes.metal === 'galvalume' ? 'galvalume:natural' : `standing-seam:${finishes.metal}`
    case 'stucco': return `stucco:${finishes.stucco}`
    case 'stone': return 'ledgestone:natural'
    case 'concrete': return 'concrete:natural'
  }
}

const homeZones: Record<string, [CladdingZone, CladdingZone]> = {
  'woodland-modern': ['metal', 'siding'],
  aspen: ['metal', 'siding'],
  ...(!import.meta.env.CUBY_PUBLIC && { 'la-rebuild': ['stucco', 'board'] as [CladdingZone, CladdingZone] }),
  'desert-694': ['stone', 'siding'],
  'desert-1118': ['stucco', 'stone'],
}

export function exteriorZones(home: HomeSpec): readonly [CladdingZone, CladdingZone] {
  if (Object.hasOwn(homeZones, home.id)) return homeZones[home.id]
  const lengths = new Map<CladdingZone, number>()
  for (const level of home.levels) {
    for (const wall of level.walls) {
      const a = level.corners[wall.a], b = level.corners[wall.b]
      if (!wall.outside || !a || !b) continue
      const zone = wall.cladding ?? 'siding'
      lengths.set(zone, (lengths.get(zone) ?? 0) + Math.hypot(a[0] - b[0], a[1] - b[1]))
    }
  }
  const [primary = 'siding', secondary = primary] = [...lengths.keys()].sort((a, b) => lengths.get(b)! - lengths.get(a)!)
  return [primary, secondary]
}

export const wallKey = (level: string, wall: string) => `${level}/${wall}`
