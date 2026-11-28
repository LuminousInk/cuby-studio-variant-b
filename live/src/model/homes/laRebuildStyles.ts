import type { InteriorPalette } from '../../engine/materials'
import type { FurnitureItem, HomeSpec } from '../spec'
import solvedLayouts from './laRebuildLayouts.json'

export const LA_DEFAULT_STYLE = 'california-modern'

type Params = NonNullable<FurnitureItem['p']>
interface Style {
  id: string
  palette: InteriorPalette
  description: string
  materials: [string, string, string, string]
  furniture: {
    sofa: Params; lounge: Params; table: Params; dining: Params; chair: Params; stool: Params
    bed: Params; guest: Params; wood: string; vanity: Params; upper: string
    pendant: Params; lamp: Params; floorLamp: Params; rug: Params
    art: [number, number, number, number]; frame: string; vase: Params
  }
}

export const LA_REBUILD_STYLES: Style[] = [
  {
    id: LA_DEFAULT_STYLE,
    palette: {
      label: 'California Modern', wall: '#f1ece2', ceiling: '#f5f2eb', floor: 'light_oak_floor', floorTint: '#faf1e4',
      cabinet: 'white_oak_veneer', cabinetTint: '#e8c59b', counter: 'travertine', counterTint: '#f9f1e3',
      tile: 'travertine', tileTint: '#ebd6bc', fabric: '#dfcfb9', fabricAccent: '#7d865c', metal: '#6f5939', rug: '#c5b8a0',
    },
    description: 'Honeyed oak, honed limestone tones and linen upholstery with olive accents.',
    materials: ['Warm chalk plaster', 'Natural white oak', 'Oak veneer', 'Honed limestone tones'],
    furniture: {
      sofa: { style: 'track', len: 2.38, seats: 2, arm: 'slope' }, lounge: { len: 0.72, depth: 0.76 },
      table: { shape: 'oval', material: 'stone', len: 1.08, wid: 0.58, staging: 2 }, dining: { len: 1.34, wid: 0.75, legs: 'trestle', procedural: true },
      chair: { style: 'rail', fabric: 'main', procedural: true }, stool: { dia: 0.36 }, bed: { style: 'wood', headH: 1.02 }, guest: { style: 'upholstered', channels: 3, headH: 0.91 },
      wood: 'oak', vanity: {}, upper: 'shelves', pendant: { style: 'cone', dia: 0.33 }, lamp: { h: 0.50 }, floorLamp: { boundShade: true, h: 1.48 },
      rug: { pattern: 'border' }, art: [65925, 64729, 64818, 65937], frame: 'oak', vase: { h: 0.19, branches: 3 },
    },
  },
  {
    id: 'japandi',
    palette: {
      label: 'Japandi', wall: '#ddd4c4', ceiling: '#efe8dc', floor: 'light_oak_floor', floorTint: '#c8b8a3',
      cabinet: 'ash_veneer', cabinetTint: '#ad9477', counter: 'concrete', counterTint: '#827e73',
      tile: 'concrete', tileTint: '#bdb2a0', fabric: '#c9b89d', fabricAccent: '#5e5d47', metal: '#50493d', rug: '#a2947c',
    },
    description: 'Low ash frames, ribbed paper lighting and quiet clay and charcoal finishes.',
    materials: ['Clay plaster', 'Muted oak boards', 'Smoked ash veneer', 'Charcoal mineral worktop'],
    furniture: {
      sofa: { style: 'platform', len: 2.24, depth: 0.87, seats: 2 }, lounge: { style: 'platform', procedural: true, len: 0.69, depth: 0.72 },
      table: { shape: 'rect', len: 1.03, wid: 0.55, h: 0.30, staging: 1 }, dining: { len: 1.31, wid: 0.72, legs: 'trestle', procedural: true },
      chair: { style: 'rail', procedural: true }, stool: { dia: 0.34, procedural: true },
      bed: { style: 'slatted', procedural: true, headH: 0.84, platform: 0.22 }, guest: { style: 'slatted', headH: 0.79, platform: 0.22 },
      wood: 'ash', vanity: { mirrorShape: 'round' }, upper: 'cabinets', pendant: { style: 'paper', dia: 0.42 },
      lamp: { style: 'paper', procedural: true }, floorLamp: { boundShade: true, h: 1.44 },
      rug: { pattern: 'stripe' }, art: [56905, 109926, 20530, 87088], frame: 'black', vase: { h: 0.22, branches: 2, procedural: true },
    },
  },
  {
    id: 'mid-century-modern',
    palette: {
      label: 'Mid-Century Modern', wall: '#eae1ce', ceiling: '#f0e9df', floor: 'oak_floor', floorTint: '#ad8665',
      cabinet: 'walnut_veneer', cabinetTint: '#e2c09b', counter: 'travertine_warm', counterTint: '#e7ceaf',
      tile: 'glazed_tile', tileTint: '#a69666', fabric: '#8f5f43', fabricAccent: '#b5853f', metal: '#af7d40', rug: '#c2a688',
    },
    description: 'Walnut cabinetry, a saddle-leather sofa, amber textiles and geometric art.',
    materials: ['Cream plaster', 'Smoked oak boards', 'Walnut veneer', 'Warm travertine'],
    furniture: {
      sofa: { style: 'midcentury', len: 2.33, depth: 0.86, material: 'leather', seats: 3 },
      lounge: { style: 'midcentury', material: 'leather', len: 0.74, depth: 0.76 },
      table: { shape: 'oval', material: 'walnut', legged: true, len: 1.16, wid: 0.60, staging: 0 },
      dining: { len: 1.40, wid: 0.73, wood: 'dark', procedural: true },
      chair: { style: 'shell', wood: 'dark', procedural: true }, stool: { dia: 0.35, seat: 'leather' },
      bed: { style: 'wood', procedural: true, headH: 0.98, woodFinish: 'walnut' }, guest: { style: 'wood', headH: 0.85, woodFinish: 'walnut' },
      wood: 'walnut', vanity: { mirrorShape: 'round' }, upper: 'cabinets', pendant: { style: 'globe', dia: 0.30 },
      lamp: { style: 'mushroom', procedural: true }, floorLamp: { arc: true },
      rug: { pattern: 'grid' }, art: [65920, 8980, 8987, 90207], frame: 'black', vase: { h: 0.18, branches: 0, procedural: true },
    },
  },
  {
    id: 'coastal',
    palette: {
      label: 'Coastal', wall: '#f0f2ef', ceiling: '#faf8f0', floor: 'light_oak_floor', floorTint: '#e2e2d6',
      cabinet: null, cabinetTint: '#9eadad', counter: 'marble', counterTint: '#ffffff',
      tile: 'glazed_tile', tileTint: '#d0dadd', fabric: '#f2e7d3', fabricAccent: '#63838a', metal: '#a8997d', rug: '#b3ae92',
    },
    description: 'Bleached oak, sea-glass cabinetry, woven details and harbor sketches.',
    materials: ['Shell white', 'Bleached oak', 'Sea-glass painted cabinetry', 'Pale marble'],
    furniture: {
      sofa: { style: 'track', len: 2.58, depth: 0.91, seats: 3 }, lounge: { style: 'platform', procedural: true, len: 0.78, depth: 0.80 },
      table: { shape: 'round', len: 0.83, wid: 0.83, staging: 1 }, dining: { len: 1.24, wid: 0.79, legs: 'trestle', procedural: true },
      chair: { style: 'ladder', procedural: true }, stool: { dia: 0.38 }, bed: { style: 'upholstered', headH: 1.08 },
      guest: { style: 'wood', headH: 0.77 }, wood: 'oak', vanity: {}, upper: 'shelves',
      pendant: { style: 'woven', dia: 0.43 }, lamp: { style: 'paper', procedural: true, h: 0.48 }, floorLamp: { boundShade: true },
      rug: { pattern: 'stripe', line: '#60808c' }, art: [16821, 14598, 14620, 16487], frame: 'oak', vase: { h: 0.20, branches: 4, procedural: true },
    },
  },
  {
    id: 'warm-minimal-organic',
    palette: {
      label: 'Warm Minimal/Organic', wall: '#e8d7c6', ceiling: '#f4e9dd', floor: 'oak_floor', floorTint: '#d5b49a',
      cabinet: null, cabinetTint: '#bb9a83', counter: 'travertine_warm', counterTint: '#eed6bc',
      tile: 'travertine_warm', tileTint: '#e2c5aa', fabric: '#dfc4a9', fabricAccent: '#a46b54', metal: '#8e644a', rug: '#d1b7a0',
    },
    description: 'Rounded upholstery, oat-toned plaster, pink travertine and sculptural ceramics.',
    materials: ['Oat plaster', 'Warm oak boards', 'Putty painted cabinetry', 'Rose-toned travertine'],
    furniture: {
      sofa: { style: 'cloud', len: 2.42, depth: 0.95, seats: 2 }, lounge: { style: 'cloud', procedural: true, len: 0.76, depth: 0.77 },
      table: { shape: 'round', material: 'stone', len: 0.87, wid: 0.87, h: 0.31, staging: 3 },
      dining: { len: 1.29, wid: 0.77, legs: 'pedestal', procedural: true }, chair: { style: 'shell', procedural: true, fabric: 'main' },
      stool: { dia: 0.39, procedural: true }, bed: { style: 'upholstered', procedural: true, channels: 1, headH: 1.05 },
      guest: { style: 'upholstered', channels: 1, headH: 0.85 }, wood: 'oak', vanity: { mirrorShape: 'round' }, upper: 'cabinets',
      pendant: { style: 'dome', dia: 0.37 }, lamp: { style: 'mushroom', procedural: true, h: 0.47 }, floorLamp: { arc: true, h: 1.51 },
      rug: { pattern: 'border', line: '#a27358' }, art: [90207, 16564, 14556, 100476], frame: 'none', vase: { h: 0.23, branches: 1, procedural: true },
    },
  },
]

export function laInteriorStyle(id: string): Style {
  // Map the old share-link finishes to the corresponding design direction.
  const canonical = id === 'walnut' ? 'mid-century-modern' : id === 'ash' ? 'japandi' : id
  return LA_REBUILD_STYLES.find((style) => style.id === canonical) ?? LA_REBUILD_STYLES[0]
}

const piece = (id: string, type: string, x: number, z: number, p?: Params, rot?: number, y?: FurnitureItem['y']): FurnitureItem =>
  ({ id, type, x, z, ...(p && { p }), ...(rot !== undefined && { rot }), ...(y !== undefined && { y }) })

export function laInteriorInventory(id: string): Record<string, FurnitureItem[]> {
  const { furniture: f } = laInteriorStyle(id)
  const art = (id: string, x: number, z: number, print: number, w: number, h: number) =>
    piece(id, 'art', x, z, { print, frame: f.frame, w, h }, 0, 1.65)
  const rug = (id: string, x: number, z: number, len: number, wid: number) =>
    piece(id, 'rug', x, z, { ...f.rug, len, wid })
  const lamp = (id: string, x: number, z: number, y = 0.97) => piece(id, 'tableLamp', x, z, f.lamp, 0, y)
  const pendant = (id: string, x: number, z: number, dia: number, table?: string) =>
    piece(id, 'pendant', x, z, { ...f.pendant, dia, ...(table && { table }) }, 0, 'ceiling')
  const storage = { woodFinish: f.wood === 'oak' ? 'light-oak' : f.wood, procedural: f.wood !== 'oak' }
  return {
    garage: [
      piece('shelves', 'shelving', 0.28, -1.52, { ...storage, len: 1.48, d: 0.34, h: 1.72 }, 90),
      piece('garage-bench', 'bench', 1.01, -2.62, { len: 1.08, d: 0.36 }, 0),
    ],
    great: [
      piece('kitchen-run', 'kitchenRun', 3.91, 0.67, { len: 3.74, sinkAt: -1.29, rangeAt: 0.09, uppers: f.upper }, 90),
      piece('peninsula', 'island', 5.79, 0.86, { len: 4.05, depth: 0.66, seats: 3 }, 90),
      ...[-0.33, 0.38, 1.09].map((z, i) => piece('stool-' + i, 'barStool', 6.34, z, f.stool, -90)),
      pendant('peninsula-pendant-1', 5.79, -0.18, Number(f.pendant.dia)),
      pendant('peninsula-pendant-2', 5.79, 1.45, Number(f.pendant.dia)),
      piece('fireplace', 'fireplace', 9.36, -2.63, { len: 1.66, h: 1.07 }, 0),
      piece('sofa', 'sofa', 9.23, 1.60, f.sofa, 180),
      piece('coffee', 'coffeeTable', 9.23, 0.34, f.table, 180),
      piece('lounge', 'armchair', 8.44, -0.95, f.lounge, 53),
      piece('living-lamp', 'floorLamp', 7.73, 1.39, f.floorLamp, f.floorLamp.arc ? 180 : 0),
      piece('dining-table', 'diningTable', 7.16, -1.93, f.dining),
      ...[[-0.81, 0, 90], [0.81, 0, -90], [0, -0.49, 0], [0, 0.49, 180]].map(([x, z, rot], i) =>
        piece('dining-chair-' + i, 'diningChair', 7.16 + x, -1.93 + z, f.chair, rot)),
      pendant('dining-pendant', 7.16, -1.93, Math.max(0.38, Number(f.pendant.dia)), 'dining-table'),
      rug('living-rug', 9.23, 0.35, 2.82, 1.92),
      art('living-art', 9.36, -2.85, f.art[0], 1.55, 0.93),
      piece('living-plant', 'plantPot', 7.02, 2.61, { h: 1.23, seed: f.art[0], procedural: true }),
      piece('dining-vessel', 'vase', 7.16, -1.93, f.vase, 0, 1.20),
    ],
    hall: [
      art('hall-art', 11.91, -1.06, f.art[1], 0.52, 0.64),
      rug('hall-runner', 12.59, -0.25, 1.72, 0.66),
    ],
    bath: [
      piece('shower', 'shower', 14.73, -1.57, { w: 1.19, d: 0.60 }, 0),
      piece('toilet', 'toilet', 15.08, -0.53, {}, -90),
      piece('vanity', 'vanity', 15.22, 0.36, { ...f.vanity, len: 0.60, depth: 0.37, sinks: 1 }, -90),
      rug('bath-mat', 14.53, -0.81, 0.60, 0.40),
    ],
    bedroom: [
      piece('guest-bed', 'bed', 14.22, 1.92, { size: 'twin', ...f.guest }, -90),
      piece('guest-nightstand', 'nightstand', 15.22, 1.15, { ...storage, w: 0.32 }, -90),
      lamp('guest-lamp', 15.22, 1.15),
      piece('guest-dresser', 'dresser', 11.76, 2.37, { ...storage, len: 0.78, d: 0.32 }, 90),
      rug('guest-rug', 13.45, 1.91, 1.78, 1.53),
      { ...art('guest-art', 15.41, 1.92, f.art[2], 0.82, 0.60), y: 1.86, rot: -90 },
    ],
    master: [
      piece('primary-bed', 'bed', 14.57, -4.75, { ...f.bed, size: 'full', procedural: true, platform: 0.22, headH: 0.71, lowProfile: true }, 0),
      piece('primary-nightstand', 'nightstand', 13.53, -5.67, { ...storage, w: 0.34, d: 0.29, h: 0.49 }),
      lamp('primary-lamp', 13.53, -5.67, 0.94),
      piece('primary-dresser', 'dresser', 14.79, -2.28, { ...storage, len: 1.06, d: 0.36 }, 180),
      rug('primary-rug', 14.03, -4.18, 2.41, 1.90),
      piece('primary-dresser-vase', 'vase', 15.00, -2.28, f.vase, 0, 1.23),
      { ...art('primary-art', 15.40, -4.46, f.art[3], 1.38, 0.77), y: 1.86, rot: -90 },
    ],
    closet: [
      piece('closet-storage', 'wardrobe', 11.95, -2.74, { len: 0.91, d: 0.245, h: 2.08 }, 0),
    ],
  }
}

export const laOutdoorFurniture: FurnitureItem[] = [
  piece('deck-sofa', 'outdoorSofa', 8.27, -6.03, { len: 2.02, depth: 0.77 }),
  piece('deck-chair', 'outdoorChair', 7.03, -4.72, {}, 110),
  piece('deck-coffee', 'outdoorCoffeeTable', 8.26, -4.92, { w: 0.93, d: 0.52 }),
  piece('deck-chair-east', 'outdoorChair', 9.82, -5.36, { len: 0.71, depth: 0.73 }, -90),
  piece('garden-table', 'outdoorCoffeeTable', 3.96, -6.11, { w: 0.57, d: 0.56 }),
  piece('deck-lantern', 'planterUrn', 6.36, -6.06, { h: 0.54, seed: 4 }),
  piece('deck-planter', 'lowPlanter', 10.69, -3.47),
  piece('entry-urn', 'planterUrn', 11.87, 4.19, { h: 0.67, seed: 12 }),
  piece('garden-bench', 'outdoorSofa', 4.83, -6.08, { len: 1.48, depth: 0.68 }, 90),
  piece('heat-pump', 'model:aircon', -0.98, -1.84, {}, 90),
]

type Pose = Pick<FurnitureItem, 'id' | 'x' | 'z' | 'rot' | 'y'> & { len?: number; wid?: number }
const layouts = solvedLayouts as Partial<Record<string, Pose[]>>

/** Full inventories share the shell and the outdoor pieces. Layouts are baked with relayoutRoom. */
export function laStyledFurniture(id: string): FurnitureItem[] {
  const inventory = Object.values(laInteriorInventory(id)).flat()
  const positions = new Map(layouts[laInteriorStyle(id).id]?.map((pose) => [pose.id, pose]))
  return [...inventory.map((item) => {
    const pose = positions.get(item.id)
    if (!pose) return item
    const { len, wid, ...placement } = pose
    return { ...item, ...placement, ...(len !== undefined && { p: { ...item.p, len, wid: wid! } }) }
  }), ...laOutdoorFurniture]
}

export function hasLaInteriors(home: HomeSpec): boolean {
  return home.id === 'la-rebuild'
}

/** Preserve furniture edits and added pieces when the authored plan is configured or reopened. */
export function laSpecWithInterior(home: HomeSpec, id: string): HomeSpec {
  const style = laInteriorStyle(id).id
  if (home.finishes.interior === style) return home
  const base = new Map(laStyledFurniture(home.finishes.interior).map((item) => [item.id, JSON.stringify(item)]))
  const next = new Map(laStyledFurniture(style).map((item) => [item.id, item]))
  const furniture = home.furniture?.map((item) =>
    JSON.stringify(item) === base.get(item.id) ? next.get(item.id) ?? item : item)
  return { ...home, furniture, finishes: { ...home.finishes, interior: style } }
}
