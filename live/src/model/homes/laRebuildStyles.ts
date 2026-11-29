import type { InteriorPalette } from '../../engine/materials'
import type { FurnitureItem, HomeSpec } from '../spec'
import { WALL_FINISHES, wallRoomKey } from '../wallFinish'
import type { PaintableFace, WallPaint } from '../wallFinish'
import solvedLayouts from './laRebuildLayouts.json'

export const LA_DEFAULT_STYLE = 'california-modern'

type Params = NonNullable<FurnitureItem['p']>
interface Style {
  id: string
  palette: InteriorPalette
  description: string
  materials: [string, string, string, string]
  details: string
  walls: { rooms: Record<string, string>; accents?: Record<string, string> }
  furniture: {
    sofa: Params; lounge: Params; table: Params; dining: Params; chair: Params; stool: Params
    bed: Params; guest: Params; vanity: Params; upper: string
    pendant: Params; lamp: Params; floorLamp: Params; rug: Params
    art: [number | string, number | string, number | string, number | string, number | string]; frame: string; vase: Params
    loungeType?: string; ceiling: Params; duvet: string; throwColor?: string
  }
}

export const LA_REBUILD_STYLES: Style[] = [
  {
    id: LA_DEFAULT_STYLE,
    palette: {
      label: 'California Modern', wall: '#f7eee0', ceiling: '#f7f3e9', floor: 'light_oak_floor', floorAlbedo: { color: '#d8bb90', tile: 2.0, grain: 0.85, roughness: 0.72 },
      cabinet: 'white_oak_veneer', cabinetTint: '#f8efe0', counter: 'travertine', counterTint: '#f9f1e3',
      tile: 'travertine', tileTint: '#ebd6bc', fabric: '#dfcfb9', fabricAccent: '#7d865c', metal: '#a8834f', rug: '#cfc3ab', linen: '#e6dccb',
    },
    description: 'Honeyed oak, honed limestone tones and linen and bouclé with olive and terracotta accents.',
    materials: ['Warm chalk plaster', 'Natural white oak', 'Oak veneer', 'Honed limestone tones'],
    details: 'Travertine, cane-backed oak chairs, sculptural plaster pendants and a potted olive tree.',
    walls: { rooms: { bath: 'venetian' }, accents: { 'w-back-living': 'limewash-chalk' } },
    furniture: {
      sofa: { style: 'track', len: 2.38, seats: 2, arm: 'slope', model: 'sofa_linen', stageThrow: true, throwTone: '#a7654f' }, lounge: { len: 0.72, depth: 0.76, style: 'cloud', procedural: true, upholstery: 'boucle' },
      table: { shape: 'organic', material: 'stone', procedural: true, len: 1.08, wid: 0.58, staging: 2 }, dining: { len: 1.34, wid: 0.75, legs: 'trestle', model: 'dining_table_trestle' },
      chair: { style: 'cane', fabric: 'accent', procedural: true }, stool: { dia: 0.36 }, bed: { style: 'wood', headH: 1.02, model: 'bed_oak_linen' }, guest: { style: 'upholstered', channels: 3, headH: 0.91 },
      vanity: {}, upper: 'shelves', pendant: { style: 'bell', finish: 'plaster', dia: 0.40 }, lamp: { h: 0.50, model: 'table_lamp_ceramic' }, floorLamp: { h: 1.48, model: 'floor_lamp_tripod' },
      rug: { pattern: 'border', border: 0.10 }, art: ['gen:california-arcs', 'gen:california-bands', 64818, 'gen:california-sun', 'gen:california-blocks'], frame: 'oak', vase: { h: 0.24, branches: 3, tone: '#b66f53', procedural: true },
      ceiling: { style: 'drum', dia: 0.40 }, duvet: '#e8e0cf', throwColor: '#9c5741',
    },
  },
  {
    id: 'japandi',
    palette: {
      label: 'Japandi', wall: '#ddd4c4', ceiling: '#efe8dc', floor: 'light_oak_floor', floorAlbedo: { color: '#b0a08a', tile: 1.38, grain: 0.42, roughness: 0.86 },
      cabinet: 'ash_veneer', cabinetTint: '#7b7b75', counter: 'concrete', counterTint: '#706b61',
      tile: 'concrete', tileTint: '#bdb2a0', fabric: '#c9b89d', fabricAccent: '#5e5d47', metal: '#50493d', rug: '#cdbb98', linen: '#efe8dc', wood: { tex: 'ash_veneer', tint: '#c2bdb0' },
    },
    description: 'Low ash frames, ribbed paper lighting and quiet clay and charcoal finishes.',
    materials: ['Clay plaster', 'Muted oak boards', 'Smoked ash veneer', 'Charcoal mineral worktop'],
    details: 'Low ash seating, woven cord, ribbed paper lanterns and Hiroshige woodblock prints.',
    walls: { rooms: { bath: 'microcement' }, accents: { 'w-master-back': 'oak-slats' } },
    furniture: {
      sofa: { style: 'platform', len: 2.24, depth: 0.87, seats: 2 }, lounge: { model: 'modern_arm_chair_01', len: 0.72, depth: 0.77, fabricFinish: 'linen' },
      table: { shape: 'rect', len: 1.03, wid: 0.55, h: 0.30, staging: 1 }, dining: { len: 1.31, wid: 0.72, legs: 'trestle', procedural: true },
      chair: { style: 'rail', seat: 'cord', procedural: true }, stool: { dia: 0.36, frame: 'wood', procedural: true },
      bed: { style: 'slatted', procedural: true, headH: 0.84, platform: 0.22 }, guest: { style: 'slatted', headH: 0.79, platform: 0.22 },
      vanity: { mirrorShape: 'round', sconce: 'paper' }, upper: 'cabinets', pendant: { style: 'paper', dia: 0.42 },
      lamp: { style: 'paper', procedural: true }, floorLamp: { procedural: true, shade: 'paper', base: 'wood', stem: 'wood', h: 1.44 },
      rug: { pattern: 'jute' }, art: [56905, 81574, 4374, 10926, 56905], frame: 'oak', vase: { h: 0.22, branches: 2, procedural: true },
      ceiling: { style: 'paper', dia: 0.47 }, duvet: '#787367', throwColor: '#a3906b',
    },
  },
  {
    id: 'mid-century-modern',
    palette: {
      label: 'Mid-Century Modern', wall: '#eae1ce', ceiling: '#f0e9df', floor: 'oak_floor', floorAlbedo: { color: '#8e603e', tile: 1.65, grain: 0.85, roughness: 0.59 },
      cabinet: 'walnut_veneer', cabinetTint: '#c99677', counter: 'travertine_warm', counterTint: '#e7ceaf',
      tile: 'glazed_tile', tileTint: '#a69666', fabric: '#8f5f43', fabricAccent: '#b5853f', metal: '#af7d40', rug: '#c2a688', linen: '#e4d7bd', leather: '#a76539',
    },
    description: 'Walnut cabinetry, a saddle-leather sofa, amber textiles and geometric art.',
    materials: ['Cream plaster', 'Smoked oak boards', 'Walnut veneer', 'Warm travertine'],
    details: 'Saddle leather, molded chairs, a geometric wool rug and opal globes.',
    walls: { rooms: { bath: 'zellige' }, accents: { 'w-east-master': 'fluted-walnut' } },
    furniture: {
      sofa: { style: 'midcentury', len: 2.33, depth: 0.86, material: 'leather', seats: 3 },
      loungeType: 'model:lounge_chair', lounge: { len: 0.80, depth: 0.82 },
      table: { shape: 'oval', material: 'walnut', legged: true, len: 1.16, wid: 0.60, staging: 0 },
      dining: { shape: 'round', len: 1.03, wid: 1.03, legs: 'pedestal', top: 'stone', wood: 'dark', procedural: true },
      chair: { style: 'molded', wood: 'dark', procedural: true }, stool: { dia: 0.35, seat: 'leather' },
      bed: { style: 'wood', procedural: true, headH: 0.98, woodFinish: 'walnut' }, guest: { style: 'wood', headH: 0.85, woodFinish: 'walnut' },
      vanity: { mirrorShape: 'round', sconce: 'globe' }, upper: 'cabinets', pendant: { style: 'globe', dia: 0.30 },
      lamp: { style: 'mushroom', procedural: true }, floorLamp: { arc: true },
      rug: { pattern: 'diamond' }, art: ['gen:arcs', 65920, 'gen:blocks', 'gen:bands', 'gen:blocks'], frame: 'black', vase: { h: 0.25, branches: 3, tone: '#835c3b', procedural: true },
      ceiling: { style: 'globe', dia: 0.32 }, duvet: '#d6bd8a', throwColor: '#a26842',
    },
  },
  {
    id: 'coastal',
    palette: {
      label: 'Coastal', wall: '#f0f2ef', ceiling: '#faf8f0', floor: 'light_oak_floor', floorAlbedo: { color: '#d6cbb8', tile: 2.3, grain: 0.35, roughness: 0.78 },
      cabinet: null, cabinetTint: '#88aaa5', counter: 'marble', counterTint: '#ffffff',
      tile: 'glazed_tile', tileTint: '#d0dadd', fabric: '#f2e7d3', fabricAccent: '#63838a', metal: '#a8997d', rug: '#ece7dc', wood: { tex: 'white_oak_veneer', tint: '#f6eee3', albedo: '#c9bba1' }, linen: '#f4f1ea',
    },
    description: 'Bleached oak, sea-glass cabinetry, woven details and harbor sketches.',
    materials: ['Shell white', 'Bleached oak', 'Sea-glass painted cabinetry', 'Pale marble'],
    details: 'Bleached timber, rattan seating, a striped rug and shell-white linen.',
    walls: { rooms: { bath: 'zellige', bedroom: 'wainscot' } },
    furniture: {
      sofa: { style: 'track', len: 2.58, depth: 0.91, seats: 3, model: 'sofa_beige' }, lounge: { style: 'rattan', procedural: true, len: 0.78, depth: 0.80 },
      table: { shape: 'round', material: 'wood', procedural: true, len: 0.83, wid: 0.83, staging: 1 }, dining: { len: 1.24, wid: 0.79, legs: 'trestle', procedural: true },
      chair: { style: 'ladder', seat: 'rush', procedural: true }, stool: { dia: 0.38, procedural: true, style: 'rattan' }, bed: { style: 'upholstered', headH: 1.08, procedural: true },
      guest: { style: 'wood', headH: 0.77 }, vanity: { sconce: 'woven' }, upper: 'shelves',
      pendant: { style: 'woven', dia: 0.43 }, lamp: { style: 'paper', procedural: true, h: 0.48 }, floorLamp: { boundShade: true },
      rug: { pattern: 'stripe', line: '#426b7f', lineW: 0.055 }, art: [16821, 14598, 14620, 16487, 14561], frame: 'oak', vase: { h: 0.20, branches: 4, procedural: true },
      ceiling: { style: 'woven', dia: 0.42 }, duvet: '#f2eee4', throwColor: '#698d9c',
    },
  },
  {
    id: 'warm-minimal-organic',
    palette: {
      label: 'Warm Minimal/Organic', wall: '#e8d7c6', ceiling: '#f4e9dd', floor: 'oak_floor', floorAlbedo: { color: '#bda487', tile: 1.85, grain: 0.38, roughness: 0.87 },
      cabinet: null, cabinetTint: '#b3a693', counter: 'travertine_warm', counterTint: '#eed6bc',
      tile: 'travertine_warm', tileTint: '#e2c5aa', fabric: '#dfc4a9', fabricAccent: '#a46b54', metal: '#8e644a', rug: '#dccab4', linen: '#ece3d6', ceramic: '#cdb39a', lampShade: '#efe5d6',
    },
    description: 'Rounded upholstery, oat-toned plaster, pink travertine and sculptural ceramics.',
    materials: ['Oat plaster', 'Warm oak boards', 'Putty painted cabinetry', 'Rose-toned travertine'],
    details: 'Rounded seating, a stone pedestal table, plaster lights and clay-toned art.',
    walls: { rooms: { bath: 'tadelakt', great: 'limewash-sand' } },
    furniture: {
      sofa: { style: 'cloud', len: 2.42, depth: 0.95, seats: 2 }, lounge: { style: 'cloud', procedural: true, len: 0.90, depth: 0.84 },
      table: { shape: 'round', material: 'stone', len: 0.87, wid: 0.87, h: 0.31, staging: 3 },
      dining: { shape: 'oval', len: 1.37, wid: 0.84, legs: 'pedestal', base: 'stone', procedural: true }, chair: { style: 'barrel', procedural: true, fabric: 'main' },
      stool: { dia: 0.39, frame: 'wood', procedural: true }, bed: { style: 'upholstered', procedural: true, channels: 1, headH: 1.05, crown: 'arch' },
      guest: { style: 'upholstered', channels: 1, headH: 0.85 }, vanity: { mirrorShape: 'round', sconce: 'alabaster' }, upper: 'cabinets',
      pendant: { style: 'dome', finish: 'plaster', dia: 0.44 }, lamp: { procedural: true, h: 0.47 }, floorLamp: { procedural: true, base: 'stone', stem: 'brass', h: 1.52 },
      rug: { pattern: 'border', border: 0.035 }, art: ['gen:clay-arcs', 'gen:clay-sun', 'gen:clay-bands', 'gen:clay-blocks', 'gen:clay-bands'], frame: 'none', vase: { h: 0.33, branches: 4, procedural: true },
      ceiling: { style: 'dome', finish: 'plaster', dia: 0.44 }, duvet: '#d9c3ab', throwColor: '#ddd0bb',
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
  const style = laInteriorStyle(id)
  const f = style.furniture
  const california = style.id === LA_DEFAULT_STYLE
  const coastal = style.id === 'coastal'
  id = style.id
  const art = (id: string, x: number, z: number, print: number | string, w: number, h: number) =>
    piece(id, 'art', x, z, { print, frame: f.frame, w, h }, 0, 1.65)
  const rug = (id: string, x: number, z: number, len: number, wid: number) =>
    piece(id, 'rug', x, z, { ...f.rug, len, wid, ...(coastal && id !== 'living-rug' && {
      pattern: id === 'primary-rug' ? 'stripe' : 'plain',
      field: id === 'guest-rug' ? '#b9c6c6' : '#e9e2d4',
    }) })
  const lamp = (id: string, x: number, z: number, y = 0.97) => piece(id, 'tableLamp', x, z, f.lamp, 0, y)
  const pendant = (id: string, x: number, z: number, dia: number, table?: string) =>
    piece(id, 'pendant', x, z, { ...f.pendant, dia, ...(table && { table }) }, 0, 'ceiling')
  const storage: Params = id === 'mid-century-modern' ? { woodFinish: 'walnut', procedural: true }
    : id === 'coastal' ? { procedural: true } : { procedural: false }
  const { fabric, linen, fabricAccent } = style.palette
  const wardrobe = { open: true, len: 1.55, d: 0.33, h: 2.30,
    garmentMain: fabric, garmentLinen: linen ?? '#f4eee4', garmentAccent: fabricAccent }
  const chairOffset = (key: 'len' | 'wid') => Number(f.dining[key]) / 2 + 0.105
  const treatment = (id: string, x: number, z: number, w: number, h: number, rot: number, shade?: number) =>
    piece(id, 'curtain', x, z, { w, h, ...(shade ? { kind: 'shade', shadeH: shade } : { open: 0.78 }),
      maxCols: 40 }, rot)
  const roman = id === 'japandi'
  const bedTextiles = { duvet: f.duvet, ...(f.throwColor ? { throwColor: f.throwColor } : {}), duvetDrop: 0.25,
    duvetWidth: 0.082, softThrow: id === 'warm-minimal-organic' }
  const bedroomPendant = (id: string, x: number, z: number) =>
    piece(id, 'pendant', x, z, { ...f.ceiling, drop: 0.22 }, 0, 'ceiling')
  return {
    garage: [
      piece('shelves', 'shelving', 0.28, -1.52, { len: 1.48, d: 0.34, h: 1.72, contents: 'bins' }, 90),
      piece('garage-bench', 'bench', 1.01, -2.62, { len: 1.08, d: 0.36, h: 0.78, utility: true }, 0),
    ],
    great: [
      piece('kitchen-run', 'kitchenRun', 3.91, 0.67, { len: 3.74, sinkAt: -1.29, rangeAt: 0.09, uppers: f.upper, hood: 'plaster', ...(coastal && { doors: 'shaker', backsplashH: 0.99 }) }, 90),
      piece('peninsula', 'island', 5.79, 0.86, { len: 4.05, depth: 0.66, seats: 3, ...(id === 'warm-minimal-organic' && { woodBase: true }) }, 90),
      ...[-0.33, 0.38, 1.09].map((z, i) => piece('stool-' + i, 'barStool', 6.34, z, f.stool, -90)),
      ...[-0.30, 0.86, 2.02].map((z, i) => pendant(`peninsula-pendant-${i + 1}`, 5.79, z, Number(f.pendant.dia))),
      piece('fireplace', 'fireplace', 9.36, -2.63, { len: 1.66, h: 1.23 }, 0),
      piece('sofa', 'sofa', 9.23, 1.60, f.sofa, 180),
      piece('coffee', 'coffeeTable', 9.23, 0.34, f.table, 180),
      piece('lounge', f.loungeType ?? 'armchair', 8.44, -0.95, f.lounge, 53),
      piece('living-lamp', 'floorLamp', 7.54, roman ? 1.07 : 2.20, f.floorLamp, 0),
      piece('dining-table', 'diningTable', 7.16, -1.93, f.dining),
      ...[[-chairOffset('len'), 0, 90], [chairOffset('len'), 0, -90], [0, -chairOffset('wid'), 0], [0, chairOffset('wid'), 180]].map(([x, z, rot], i) =>
        piece('dining-chair-' + i, 'diningChair', 7.16 + x, -1.93 + z, f.chair, rot)),
      pendant('dining-pendant', 7.16, -1.93, Math.max(id === 'warm-minimal-organic' ? 0.52 : 0.38, Number(f.pendant.dia)), 'dining-table'),
      rug('living-rug', 9.27, 0.15, 3.05, 2.44),
      { ...art('living-art', 9.36, -2.865, f.art[0], california ? 1.52 : 1.30, california ? 0.88 : 0.73), y: 1.85 },
      { ...art('dining-art', 6.85, -2.865, f.art[4], 1.10, 0.70), y: 1.67 },
      piece('living-plant', 'plantPot', 9.53, 2.55, { h: 1.47, seed: 173, procedural: true,
        ...((california || id === 'warm-minimal-organic') && { species: 'olive', leaves: 140, potTone: california ? '#ad7861' : '#b9a48c' }),
        ...(coastal && { pot: 'basket' }),
      }),
      piece('living-side-table', 'coffeeTable', 7.75, 1.55, { shape: 'round', len: 0.36, wid: 0.36, h: 0.49, procedural: true, undressed: true }),
      treatment('living-drape', 8.02, 2.86, roman ? 2.05 : 2.48, 2.43, 180, roman ? 0.43 : undefined),
      treatment('kitchen-shade', 4.56, 2.86, 1.04, 2.30, 180, 0.38),
      piece('dining-vessel', 'vase', 7.16, -1.93, f.vase, 0, 1.20),
    ],
    hall: [
      art('hall-art', 11.91, -1.06, f.art[1], 0.52, 0.64),
      rug('hall-runner', 12.59, -0.25, 1.72, 0.66),
    ],
    bath: [
      piece('shower', 'shower', 14.73, -1.57, { w: 1.19, d: 0.60, wallFlange: 0.027, riser: 0.19 }, 0),
      piece('toilet', 'toilet', 15.08, -0.53, {}, -90),
      piece('vanity', 'vanity', 15.22, 0.36, { ...f.vanity, len: 0.60, depth: 0.37, sinks: 1 }, -90),
      piece('bath-mat', 'rug', 14.53, -0.81, { kind: 'mat', len: 0.60, wid: 0.40 }),
    ],
    bedroom: [
      piece('guest-bed', 'bed', 14.22, 1.92, { size: 'twin', ...f.guest, ...bedTextiles, compactBedding: true, throwDepth: 0.34 }, -90),
      piece('guest-nightstand', 'nightstand', 15.22, 1.15, { ...storage, w: 0.32 }, -90),
      lamp('guest-lamp', 15.22, 1.15),
      piece('guest-dresser', 'dresser', 11.76, 2.37, { ...storage, len: 0.78, d: 0.32 }, 90),
      rug('guest-rug', 13.45, 1.91, 1.78, 1.53),
      treatment('guest-drape', 14.05, 2.86, roman ? 2.06 : 2.40, 2.45, 180, roman ? 0.45 : undefined),
      bedroomPendant('guest-ceiling', 13.10, 2.20),
      { ...art('guest-art', 15.41, 1.92, f.art[2], 0.82, 0.60), y: 1.86, rot: -90 },
    ],
    master: [
      piece('primary-bed', 'bed', 14.34, -4.69, { ...f.bed, ...bedTextiles, size: 'full', headH: 0.745, platform: 0.24, lowProfile: true }, 0),
      piece('primary-nightstand', 'nightstand', 13.04, -5.65, { ...storage, w: 0.35, d: 0.34, h: 0.52 }, 0),
      piece('primary-nightstand-2', 'nightstand', 15.27, -5.65, { ...storage, w: 0.3, d: 0.34, h: 0.52 }, 0),
      lamp('primary-lamp', 13.04, -5.65),
      lamp('primary-lamp-2', 15.27, -5.65),
      piece('primary-dresser', 'dresser', 14.79, -2.28, { ...storage, len: 1.06, d: 0.36 }, 180),
      rug('primary-rug', 14.03, -4.18, 2.41, 1.90),
      piece('primary-dresser-vase', 'vase', 15.00, -2.28, f.vase, 0, 1.23),
      { ...art('primary-art', 15.435, -4.30, f.art[3], 1.25, 0.68), y: 1.62, rot: -90 },
      treatment('primary-shade', 14.10, -5.76, 2.0, 2.25, 0, 0.43),
      treatment('primary-drape', 12.75, -4.42, 2.35, 2.33, 90, roman ? 0.38 : undefined),
      bedroomPendant('primary-ceiling', 14.02, -4.30),
    ],
    closet: [
      piece('closet-storage', 'wardrobe', 11.63, -2.07, wardrobe, 90),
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
  const style = laInteriorStyle(id).id
  const positions = new Map(layouts[style]?.map((pose) => [pose.id, pose]))
  const outdoor = laOutdoorFurniture.map((item) => {
    if (item.id === 'deck-chair' && style === 'warm-minimal-organic') {
      return { ...item, p: { ...item.p, procedural: true, len: 0.74, depth: 0.78 } }
    }
    if (item.id === 'deck-lantern' && style === LA_DEFAULT_STYLE) {
      return { ...item, type: 'plantPot', p: { h: 0.68, species: 'olive', leaves: 46, seed: 4, potTone: '#ad7861', procedural: true } }
    }
    return item
  })
  return [...inventory.map((item) => {
    const pose = positions.get(item.id)
    if (!pose) return item
    const { len, wid, ...placement } = pose
    return { ...item, ...placement, ...(len !== undefined && { p: { ...item.p, len, wid: wid! } }) }
  }), ...outdoor]
}

export function hasLaInteriors(home: HomeSpec): boolean {
  return home.id === 'la-rebuild' || home.interiorStyles === 'la-rebuild'
}

export function laStyleWallPaint(home: HomeSpec, id: string, faces: Iterable<PaintableFace>, paint: WallPaint): WallPaint {
  const style = laInteriorStyle(id)
  const level = home.levels.find(({ id }) => id === 'main')
  if (!level) return paint
  const index = (id: string) => WALL_FINISHES.findIndex((finish) => finish.id === id)
  const rooms = Object.fromEntries(level.rooms.flatMap((room) => {
    const finish = style.walls.rooms[room.id]
    return finish ? [[wallRoomKey(level.id, room.id), index(finish)]] : []
  }))
  const accents: WallPaint['faces'] = {}
  for (const face of faces) {
    if (!face.room || Object.hasOwn(paint.rooms, face.room)) continue
    const [levelId, wall] = JSON.parse(face.id) as [string, string]
    const finish = levelId === level.id ? style.walls.accents?.[wall] : undefined
    if (finish) accents[face.id] = index(finish)
  }
  return { rooms: { ...rooms, ...paint.rooms }, faces: { ...accents, ...paint.faces } }
}

export function laStyleWallDefault(id: string, room: string): string {
  const style = laInteriorStyle(id)
  const [, roomId] = JSON.parse(room) as [string, string]
  const finishId = style.walls.rooms[roomId]
  return WALL_FINISHES.find(({ id }) => id === finishId)?.label ?? style.materials[0]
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
